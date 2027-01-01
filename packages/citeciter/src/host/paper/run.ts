import type { Context } from '@deepseek-ai/cordis'
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { ContentBlock, ContextFormed, TokenUsage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'
import { z } from 'zod'
import { paperRunRefSchema, type PaperNote, type PaperPair, type PaperRecord, type PaperRunRef } from '../../shared/paper.ts'
import { highlight } from '../code/highlight.ts'
import type { TopicAgentInfo } from '../feature.ts'
import { readerImage } from '../reader/tools.ts'
import type { ReaderViews } from '../reader/views.ts'
import { checkNotes, noteCall, pageBody, pageNumber, problems, type Lined } from './notes.ts'
import type { Delta } from './sets.ts'
import { checkPairs, codeCall, FileEvidence, type CodeOptions } from './code.ts'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    /** `run` is the whole record of a click run; the notices of releases up to alpha.3 carry only `requestId`. */
    'citeciter-paper': { kind: 'citeciter-paper'; requestId: string; run?: { readonly [key: string]: unknown } } & ContextFormed
  }
}

/** How to mark well; given with a click run's notice and with the first page a run reads by itself. */
export const PAPER_PROMPT = [
  'paper_page shows a page as numbered lines with its picture; paper_note marks it, paper_code pairs it with code. Work in any order, several pages at once.',
  'Mark what a reader must not miss: question, method, reasons, main results with numbers and limits; in a textbook definitions, theorems, conditions and likely mistakes. Two to five notes per page, fewer on simple pages; none:true for title pages, references, pure contents or a page without usable lines.',
  'Copy one short, continuous, verbatim quote from the numbered lines. Name its inclusive line range. Never insert ellipses, join separated passages or rewrite formulas in the quote.',
  'The title is what the reader should remember, a full statement in the user’s language (8 个头和 1 个头一样贵; 除以 √dₖ，避免 softmax 饱和), never the name of a thing (多头注意力公式; 关于缩放). At most 16 Chinese characters or 8 words. Use Unicode, not TeX, in the title.',
  'Explain symbols and the point to a first-time reader in one to three sentences; do not translate or repeat the passage. Write symbols and formulas as $…$ in the explanation.',
  'Say only what the page says; who does what to whom, and which condition belongs to what, exactly as printed. If you add something from outside the page, begin it with 补充： (in English: Note:).',
  'Keep the strength of the claim: predicts, is associated with or suggests is not causes or proves.',
  'Take numbers, signs, exponents and fractions from the picture when available. Letter and number mappings may be wrong. Write about the paper, never about lines, pictures or how you read them. Do not tell the reader to check numbers; the card does that.',
  'A refused item comes back with the reason and the real lines: correct it and send it again; accepted items stay, and a later item on the same passage replaces the earlier one. When all pages are done, reply with one sentence. Answer later questions normally, using the prior evidence.',
].join('\n')

/** Meta of a `paper_page` result: which document's page was read, for the row and the run fold. */
export const readMeta = z.strictObject({ kind: z.literal('paper-read'), page: pageNumber, documentId: z.uuid(), revision: z.string().regex(/^[a-f0-9]{64}$/u),
  run: paperRunRefSchema.optional() })
/** Meta of a submission of which nothing was accepted; `files` when every reason was an unreadable file. */
export const refusedMeta = z.strictObject({ kind: z.literal('paper-refused'), page: pageNumber, files: z.boolean(), run: paperRunRefSchema })
interface Output { body: unknown; image?: ImageAttachmentRef; update?: Delta | z.infer<typeof readMeta> | z.infer<typeof refusedMeta> }
export const output = {
  schema: { type: 'string' } as const,
  render(_args: unknown, value: string): ContentBlock[] {
    const { body, image } = JSON.parse(value) as Output
    const blocks: ContentBlock[] = [{ type: 'text', text: JSON.stringify(body) }]
    if (image) blocks.push({ type: 'image', attachment: image })
    return blocks
  },
  presentationMeta(_args: unknown, value: string) {
    return z.json().parse((JSON.parse(value) as Output).update ?? null)
  },
}

const pageInput = z.strictObject({ page: pageNumber })
/**
 * The tokens one step used, the same measure DSH shows under an answer (one number, one source): `totalTokens`, else
 * input, cache reads, cache writes and output together, because some providers never send the total.
 */
export function stepTokens(usage: TokenUsage | undefined): number {
  if (!usage) return 0
  const total = usage.totalTokens
  if (total !== undefined && Number.isSafeInteger(total) && total > 0) return total
  const parts = [usage.inputTokens, usage.outputTokens, usage.cacheWriteTokens ?? 0, usage.cacheReadTokens ?? 0]
  return parts.every(n => Number.isSafeInteger(n) && n >= 0) ? parts.reduce((sum, n) => sum + n, 0) : 0
}

/** The edition one call works on and the kind of its run. */
export interface WorkGrant {
  readonly kind: PaperRecord['kind']
  readonly documentId: string
  readonly revision: string
}
/** Where an accepted mark or pair stands, so a later one on the same passage takes its id and replaces it. */
function passageKey(item: PaperNote | PaperPair) {
  const part = item.place?.anchor.parts[0]
  return part?.kind === 'page' && part.quote ? `${part.page}:${part.quote.start}:${part.quote.end}` : 'page' in item && !item.place ? `extra:${item.page}:${item.title}` : undefined
}
const fail = (error: string, message: string) => JSON.stringify({ body: { error, message } })

/**
 * Reading and marking pages of one run, in any order and as often as the model likes. Citer checks facts only: every
 * accepted character comes from Host text, and a refusal names the reason and what is really there.
 */
export class PageWork {
  /** Pages read with `paper_page`, and whether their picture was attached. */
  readonly reads = new Map<number, { picture: boolean }>()
  /** The last call on each page: calls on one page run one after another, other pages side by side. */
  readonly #calls = new Map<number, Promise<string>>()
  readonly done = new Set<number>()
  readonly files: FileEvidence
  /** Ids of accepted items by passage. */
  readonly #accepted = new Map<string, string>()
  code?: CodeOptions
  cwd?: string
  /** @param files - the files read and searched in the run's turn. */
  constructor(files = new FileEvidence()) { this.files = files }
  /**
   * @param ref - the run a result names in its meta.
   * @param waitMs - how long the first page picture may wait for a reader to open.
   */
  async execute(ctx: Context, topic: TopicAgentInfo, views: ReaderViews, grant: WorkGrant, action: 'read' | 'note' | 'code', args: unknown,
    request: AbortSignal, stop: AbortSignal, ref?: PaperRunRef, waitMs = 0): Promise<string> {
    if (action === 'code' && !this.code) return fail('WRONG_TOOL', 'This run marks pages: use paper_note.')
    if (action === 'note' && grant.kind !== 'notes') return fail('WRONG_TOOL', 'This run compares pages with code: use paper_code.')
    const parsed = action === 'read' ? pageInput.passthrough().safeParse(args) : action === 'code' ? codeCall.safeParse(args) : noteCall.safeParse(args)
    if (!parsed.success) return fail('INVALID_ARGUMENT', problems(parsed.error))
    const { page } = parsed.data
    const before = this.#calls.get(page)
    const call = (async () => {
      await before?.catch((_answered: unknown) => undefined)
      return this.#page(ctx, topic, views, grant, action, args, page, request, stop, ref, waitMs)
    })()
    this.#calls.set(page, call)
    try { return await call } finally { if (this.#calls.get(page) === call) this.#calls.delete(page) }
  }
  async #page(ctx: Context, topic: TopicAgentInfo, views: ReaderViews, grant: WorkGrant, action: 'read' | 'note' | 'code', args: unknown, page: number,
    request: AbortSignal, stop: AbortSignal, ref: PaperRunRef | undefined, waitMs: number): Promise<string> {
    try {
      const book = await views.library.open(grant.documentId, grant.revision)
      const pages = book.edition.pageCount ?? 0
      if (page > pages) return fail('NO_PAGE', `The document has ${pages} pages.`)
      const signal = AbortSignal.any([request, stop, book.stop.signal])
      signal.throwIfAborted()
      if (action === 'read') {
        const shard = await book.read(page, signal)
        if (!('page' in shard)) return fail('NO_PAGE', 'This document is text, not PDF pages.')
        const { body } = pageBody(shard)
        const known = this.reads.get(page)
        const result = known?.picture ? undefined : await readerImage(ctx, topic, views, book, page, [0, 0, 1, 1], 'paper', signal, { waitMs })
          .catch((_missingImage: unknown) => undefined)
        signal.throwIfAborted()
        const image = result && 'attachment' in result ? result.attachment : undefined
        this.reads.set(page, { picture: !!image || !!known?.picture })
        const update = ref && { kind: 'paper-read' as const, page, documentId: grant.documentId, revision: grant.revision, run: ref }
        const picture = image ? 'attached' : known?.picture ? 'see previous read' : result && 'message' in result ? `unavailable: ${result.message}` : 'unavailable'
        return JSON.stringify({ body: { ...body, picture }, image, ...(update && { update }) })
      }
      const lined = async (n: number): Promise<Lined | undefined> => {
        if (n < 1 || n > pages) return undefined
        const shard = await book.measure(n, signal)
        return { page: shard, rows: pageBody(shard).visible }
      }
      const here = (await lined(page))!
      const result = action === 'code'
        ? await checkPairs(this.cwd ?? topic.sourceCwd, this.code!, this.files, book.edition, here.page, here.rows, codeCall.parse(args).pairs ?? [], signal, highlight,
          unit => typeof unit === 'number' && unit >= 1 && unit <= pages ? book.read(unit, signal) : undefined, lined)
        : await checkNotes(book.edition, here.page, here.rows, !!this.reads.get(page)?.picture, noteCall.parse(args).notes ?? [], lined)
      const { refused } = result
      const keep = <T extends PaperNote | PaperPair>(items: T[]) => items.map(item => {
        const key = passageKey(item), id = key && this.#accepted.get(key)
        if (key && !id) this.#accepted.set(key, item.id)
        return id ? { ...item, id } : item
      })
      const notes = 'notes' in result ? keep(result.notes) : [], pairs = 'pairs' in result ? keep(result.pairs) : []
      const remark = action === 'code' ? codeCall.parse(args).remark : undefined
      const accepted = notes.length + pairs.length
      signal.throwIfAborted()
      const body = { page, accepted, refused, ...(refused.length && { next: 'Correct the refused items and send them again; accepted items stay.' }) }
      if (!accepted && refused.length) {
        const files = action === 'code' && refused.every(item => /^File not found|could not be read|cannot be shown|through a link|not a text file|too large to show/u.test(item.reason))
        return JSON.stringify({ body, ...(ref && { update: { kind: 'paper-refused', page, files, run: ref } }) })
      }
      this.done.add(page)
      const update: Delta = { kind: 'paper-update', page, notes, pairs, ...(remark && { remark }), ...(ref && { run: ref }) }
      return JSON.stringify({ body, update })
    } catch (error) {
      request.throwIfAborted()
      return fail('PAGE_UNAVAILABLE', `Page ${page} could not be read (${error instanceof Error ? error.message.slice(0, 160) : 'unknown'}). Try once more.`)
    }
  }
}

/** A notes or code tool call names its page and optionally its document. */
export const docField = { type: 'string', description: 'The document: alias, citation link or title; omit for the run\'s or the only document of this Topic.' } as const
