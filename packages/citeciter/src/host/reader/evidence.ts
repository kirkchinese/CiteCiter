import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { anchor as anchorOf, boundary, flowPart, textHash, type Anchor, type Unit } from '@citeciter/reader'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ContextFormed, UserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'
import { z } from 'zod'
import { documentEvidenceSchema, readerCitationSchema, readerOpenMetaSchema, type ReaderCitation } from '../../shared/reader.ts'
import { EVIDENCE_SOURCE, messageText, quotesOf } from '../evidence.ts'
import type { EvidenceClaim, EvidenceProvider, TopicHost, TopicLogFold } from '../feature.ts'
import { notice } from '../notices.ts'
import { atomic, directory, readJson, Serial } from './files.ts'
import type { ReaderBook } from './library.ts'
import { owner, pngOf, type ReaderViews } from './views.ts'

const code = z.string().regex(/^C[A-Za-z0-9_-]{16}$/u)
const digest = z.string().regex(/^[0-9a-f]{64}$/u)
const linkSchema = z.object({ citationId: code, hash: digest })
const grantSchema = linkSchema.extend({ kind: z.literal('document'), doc: z.string().regex(/^D[a-f0-9]{8}$/u),
  quoteHash: digest, quote: z.int().nonnegative(), bytes: z.int().nonnegative() })
const toolLinks = z.strictObject({ kind: z.literal('reader-citations'), links: z.array(linkSchema).max(10), place: z.unknown().optional() })
const receiptSchema = readerCitationSchema.extend({
  doc: z.string().regex(/^D[a-f0-9]{8}$/u), sourceId: z.string().min(1), topicId: z.string().min(1),
  kind: z.enum(['ask', 'quote', 'tool', 'open']), created: z.int().positive(), png: z.string().max(2_796_204).optional(),
})
export type Receipt = z.infer<typeof receiptSchema>
export type Link = z.infer<typeof linkSchema>

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'citeciter-document': { kind: 'citeciter-document' } & Beside & ContextFormed
  }
}
/** The document the user has beside the Topic; `doc` and `link` when the notice itself makes it known. */
const besideSchema = z.object({ documentId: z.uuid(), revision: digest, page: z.int().positive().optional(),
  doc: z.string().regex(/^D[a-f0-9]{8}$/u).optional(), link: linkSchema.optional() })
type Beside = z.infer<typeof besideSchema>
const besideKey = ({ documentId, revision, page }: Beside) => `${documentId}\n${revision}\n${page ?? ''}`

/** The first unit a receipt names: where reading starts when the model names no target. */
export function firstUnit(receipt: Receipt): Unit {
  const part = receipt.anchor.parts[0]!
  return part.kind === 'page' ? part.page : part.unit
}
/** A title or file name as the model may write it: no folder, no extension, case and width folded. */
const nameKey = (text: string) => text.split(/[\\/]/u).at(-1)!.replace(/\.(?:pdf|md|markdown|txt)$/iu, '').normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
function location(anchor: Anchor) {
  return [...new Set(anchor.parts.map(p => p.kind === 'page' ? `PDF ${p.page}` : `L${p.line ?? 1}`))].join(', ')
}
function bodyOf(record: Receipt) {
  return record.anchor.parts.map(p => p.quote?.exact ?? 'Selected region').join('\n').replace(/\r\n?/gu, '\n')
}
/** Whitespace does not count when a quote is matched: a drag often ends with the space after a word, and quoting drops it. */
const plain = (text: string) => text.replace(/\s+/gu, ' ').trim()
/** The quote of older drafts: id and alias in its first line. Still claimed, never drafted again. */
function legacyQuote(record: Receipt) {
  const body = record.anchor.parts.map(p => p.quote?.exact ?? 'Selected region').join('\n')
  return `[cite:${record.citationId}] doc="${record.doc}" · ${location(record.anchor)} · ${record.title.replace(/[\r\n]/gu, ' ')}\n${body}`.replace(/\r\n?/gu, '\n')
}
/** One readable line above the passage: the label the reader shows, else title and place. */
function labelOf(label: string | undefined, record: Pick<Receipt, 'title' | 'anchor'>) {
  const clean = label?.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/^[\s>]+/u, '').trim().slice(0, 200)
  return clean || `${record.title.replace(/[\r\n]/gu, ' ')} · ${location(record.anchor)}`
}
/**
 * The receipt of a quote is named by the hash of its kind, Topic and complete text, so the user's message needs no id:
 * `claim` computes the file name from the text it got and checks the passage against the receipt, both without regard to
 * whitespace.
 */
export function quoteId(kind: 'ask' | 'quote', topicId: string, text: string) {
  return `C${createHash('sha256').update(`${kind}\n${topicId}\n${plain(text)}`).digest('base64url').slice(0, 16)}`
}
function citeId() { return `C${randomBytes(12).toString('base64url')}` }

/** A citation the model copies into its answer: a Markdown link that never resolves and that Citer opens itself. */
export const CITE_ORIGIN = 'https://cite.invalid/'
export function citeLink(id: string, label: string) { return `[${label.replace(/[[\]\r\n]/gu, ' ')}](${CITE_ORIGIN}${id})` }
/** Citation ids in an answer, in both the link form and the older `[cite:…]` form. */
const citePattern = /\[cite:(C[A-Za-z0-9_-]{16})\]|\]\(https:\/\/cite\.invalid\/(C[A-Za-z0-9_-]{16})\)/gu

interface State {
  /** Reading calls of one Topic run one after another, so parallel calls never race on receipts. */
  readonly serial: Serial
  grants: Map<string, Link>
  links: Map<string, string>
  messages: Map<string, string[]>
  answers: Map<string, string[]>
  /** Per answer, the citations its text holds as links. */
  linked: Map<string, Set<string>>
  calls: Set<string>
  /** `citer_open` calls of this turn, and documents opened in the Topic by edition (`documentId\nrevision` → doc). */
  opening: Set<string>
  opened: Map<string, string>
  /** What the model last heard about the document beside the Topic, and where in the log. */
  beside?: { readonly seq: number; readonly key: string } | undefined
  /** The user's last message was Chinese: citation labels follow it. */
  zh: boolean
}

/**
 * A document becomes known to a Topic by a committed quote, question or `citer_open` result; a known document can be read
 * whole. A pending receipt alone makes nothing known.
 */
export class ReaderEvidence {
  readonly #host: TopicHost
  readonly #views: ReaderViews
  readonly #states = new Map<string, State>()
  constructor(host: TopicHost, views: ReaderViews) { this.#host = host; this.#views = views }
  #state(topicId: string): State {
    let state = this.#states.get(topicId)
    if (!state) {
      state = { serial: new Serial(), grants: new Map(), links: new Map(), messages: new Map(), answers: new Map(), linked: new Map(),
        calls: new Set(), opening: new Set(), opened: new Map(), zh: true }
      this.#states.set(topicId, state)
    }
    return state
  }
  serial(topicId: string) { return this.#state(topicId).serial }
  /** The words of a citation link for one unit, in the language the user writes. */
  label(topicId: string, unit: Unit, line?: number) {
    const zh = this.#states.get(topicId)?.zh ?? true
    if (typeof unit === 'number') return zh ? `第 ${unit} 页` : `p. ${unit}`
    return zh ? `第 ${line ?? 1} 行` : `line ${line ?? 1}`
  }
  /** Documents opened in a resident Topic, oldest first. */
  opened(topicId: string): { doc: string; documentId: string; revision: string }[] {
    return [...this.#states.get(topicId)?.opened ?? []].map(([key, doc]) => {
      const [documentId, revision] = key.split('\n') as [string, string]
      return { doc, documentId, revision }
    })
  }
  /**
   * The grant `citer_open` logs for a document: an `open` receipt, one per edition and Topic, so a second open keeps the
   * alias. Nothing is granted until the result is committed to the log.
   */
  async open(topicId: string, sourceId: string, book: ReaderBook, signal: AbortSignal): Promise<{ doc: string; link: Link }> {
    const { edition } = book
    const state = this.#state(topicId)
    const known = state.opened.get(`${edition.documentId}\n${edition.revision}`)
    const link = known && state.grants.get(known)
    if (known && link) return { doc: known, link }
    let anchor: Anchor
    if (edition.pageCount) anchor = anchorOf(edition, [{ kind: 'page', page: 1, boxes: [] }])
    else {
      const first = book.info.outline[0]?.first ?? 'u0'
      const shard = await book.read(first, signal)
      if ('page' in shard || !shard.text.trim()) throw new Error('NO_TEXT')
      let end = Math.min(shard.text.length, 64)
      while (end > 1 && !boundary(shard.text, end)) end--
      anchor = anchorOf(edition, [flowPart(shard, { start: 0, end })])
    }
    const record: Receipt = { kind: 'open', doc: `D${randomBytes(4).toString('hex')}`, topicId, sourceId, citationId: citeId(), created: Date.now(),
      title: edition.title.slice(0, 200), anchor }
    return { doc: record.doc, link: await this.#store(record) }
  }
  /** The documents this Topic knows, one row per edition with its first alias, for a sentence that lists them. */
  async documents(topicId: string): Promise<{ doc: string; title: string; receipt: Receipt }[]> {
    const rows = new Map<string, { doc: string; title: string; receipt: Receipt }>()
    for (const doc of this.#states.get(topicId)?.grants.keys() ?? []) {
      const receipt = await this.grant(topicId, doc).catch((_gone: unknown) => undefined)
      const key = receipt && `${receipt.anchor.documentId}\n${receipt.anchor.revision}`
      if (receipt && key && !rows.has(key)) rows.set(key, { doc, title: receipt.title, receipt })
    }
    return [...rows.values()]
  }
  /**
   * The receipt a model's `doc` names: an alias, a citation id or link of this Topic, or a title or file name that fits
   * exactly one known document. `undefined` when nothing or more than one document fits.
   */
  async resolve(topicId: string, name: string): Promise<Receipt | undefined> {
    const state = this.#states.get(topicId)
    if (!state) return undefined
    const alias = /\bD[a-f0-9]{8}\b/u.exec(name)?.[0]
    if (alias && state.grants.has(alias)) return this.grant(topicId, alias)
    const cited = /C[A-Za-z0-9_-]{16}/u.exec(name)?.[0]
    const hash = cited && state.links.get(cited)
    if (cited && hash) {
      const record = await this.#get(topicId, cited, hash).catch((_gone: unknown) => undefined)
      if (record && state.grants.has(record.doc)) return this.grant(topicId, record.doc)
    }
    const key = nameKey(name)
    if (!key) return undefined
    const fits = (await this.documents(topicId)).filter(row => nameKey(row.title) === key)
    const loose = fits.length ? fits : (await this.documents(topicId)).filter(row => nameKey(row.title).includes(key))
    return loose.length === 1 ? loose[0]!.receipt : undefined
  }
  #folder(topicId: string) { return join(this.#host.assetsDir(topicId), 'reader') }
  /**
   * The Topic's document as the user sees it now, for a message that quotes nothing: "this page" and "this paper" would
   * name nothing without it. Said again when he turned the page; nothing while no reader shows the document.
   */
  async beside(topicId: string, sourceId: string, signal: AbortSignal): Promise<UserMessage | undefined> {
    const document = this.#host.topic(topicId)?.document
    const book = document?.revision === undefined ? undefined : this.#views.showing(sourceId, document.documentId, document.revision)
    if (!book) return undefined
    const { documentId, revision, title, pageCount } = book.edition, { page } = book.row()
    const place = { documentId, revision, ...(page && { page }) }
    if (this.#states.get(topicId)?.beside?.key === besideKey(place)) return undefined
    const known = (await this.documents(topicId)).find(({ receipt: { anchor } }) => anchor.documentId === documentId && anchor.revision === revision)
    const grant = known ? undefined : await this.open(topicId, sourceId, book, signal)
    return notice({ kind: 'citeciter-document', form: 'notice', summary: 'Open document', ...place, ...grant },
      `The user has ${JSON.stringify(title.slice(0, 120))} open beside this conversation${page ? `, at page ${page} of ${pageCount}` : ''}: doc="${known?.doc ?? grant!.doc}". ` +
      '"This page" or "this document" means it; read it with citer_read.')
  }
  async #store(record: Receipt): Promise<Link> {
    const folder = await directory(this.#folder(record.topicId))
    const safe = receiptSchema.parse(record)
    await atomic(join(folder, `${safe.citationId}.json`), safe, 4 * 1024 * 1024)
    return { citationId: safe.citationId, hash: textHash(JSON.stringify(safe)) }
  }
  async #get(topicId: string, id: string, hash?: string): Promise<Receipt> {
    const record = await readJson(join(this.#folder(topicId), `${code.parse(id)}.json`), receiptSchema, 4 * 1024 * 1024)
    if (record.topicId !== topicId || record.citationId !== id || (hash && hash !== textHash(JSON.stringify(record))))
      throw new Error('Invalid citation receipt')
    return record
  }
  async grant(topicId: string, doc: string): Promise<Receipt | undefined> {
    const link = this.#states.get(topicId)?.grants.get(doc)
    if (!link) return
    return this.#get(topicId, link.citationId, link.hash)
  }
  async cite(receipt: Receipt, anchor: Anchor) {
    return this.#store({ topicId: receipt.topicId, sourceId: receipt.sourceId, title: receipt.title,
      doc: receipt.doc, anchor, kind: 'tool', citationId: citeId(), created: Date.now() })
  }
  async links(topicId: string, ids: string[]): Promise<ReaderCitation[]> {
    const result: ReaderCitation[] = []
    const state = this.#states.get(topicId)
    if (!state) return result
    for (const id of new Set(ids)) {
      const hash = state.links.get(id)
      if (!hash) continue
      const record = await this.#get(topicId, id, hash).catch((_missingReceipt: unknown) => undefined)
      if (record) result.push({ citationId: id, anchor: record.anchor, title: record.title })
    }
    return result
  }
  /** Only identifiers already committed before this answer, not later guesses. */
  async answer(topicId: string, messageId: string): Promise<(ReaderCitation & { linked?: true })[]> {
    const state = this.#states.get(topicId)
    const linked = state?.linked.get(messageId)
    return (await this.links(topicId, state?.answers.get(messageId) ?? [])).map(link => linked?.has(link.citationId) ? { ...link, linked: true as const } : link)
  }

  readonly provider: EvidenceProvider = {
    kind: 'document',
    prepare: async ({ topicId, sourceId, peer, input, signal }) => {
      const { intent, selectionId, label } = documentEvidenceSchema.parse(input)
      const selected = this.#views.take(owner(peer), sourceId, selectionId)
      const book = await this.#views.library.open(selected.anchor.documentId, selected.anchor.revision)
      const anchor = await book.validate(selected.anchor, signal)
      const draft: Receipt = { kind: intent, doc: `D${randomBytes(4).toString('hex')}`, topicId, sourceId,
        citationId: citeId(), created: Date.now(), title: book.edition.title, anchor, ...(selected.png && { png: selected.png }) }
      // A readable first line, then the passage; the id and alias stay in the evidence notice behind the message.
      const first = labelOf(label, draft)
      const quote = `${first}\n${bodyOf(draft)}`
      const citationId = quoteId(intent, topicId, quote)
      const known = await this.#get(topicId, citationId).catch((_none: unknown) => undefined)
      const record = known && known.kind === intent && known.sourceId === sourceId && bodyOf(known) === bodyOf(draft) ? known : { ...draft, citationId }
      if (record !== known) await this.#store(record)
      return { evidenceId: record.citationId, quote, summary: first }
    },
    claim: async ({ topicId, sourceId, message, quotes, claimed, signal }) => {
      const found: EvidenceClaim[] = []
      if (message.source.kind !== 'user') return found
      /** The receipt a quote names: by the id of the older form, else by the hash of its text; the whole text must match. */
      const receiptOf = async (text: string) => {
        const old = /^\[cite:(C[A-Za-z0-9_-]{16})\] /u.exec(text)?.[1]
        if (old) {
          const receipt = await this.#get(topicId, old).catch((_missing: unknown) => undefined)
          return receipt && receipt.kind !== 'tool' && plain(legacyQuote(receipt)) === plain(text) ? receipt : undefined
        }
        const cut = text.indexOf('\n')
        if (cut < 1) return undefined
        for (const kind of ['ask', 'quote'] as const) {
          const receipt = await this.#get(topicId, quoteId(kind, topicId, text)).catch((_missing: unknown) => undefined)
          if (receipt?.kind === kind && plain(bodyOf(receipt)) === plain(text.slice(cut + 1))) return receipt
        }
        return undefined
      }
      for (let i = 0; i < quotes.length && found.length < 8; i++) {
        if (claimed.has(i)) continue
        const text = quotes[i]!
        try {
          const receipt = await receiptOf(text)
          if (!receipt || this.#states.get(topicId)?.links.has(receipt.citationId)) continue
          if (receipt.sourceId !== sourceId) continue
          const id = receipt.citationId
          const { anchor, doc } = receipt
          const book = await this.#views.library.open(anchor.documentId, anchor.revision)
          await book.validate(anchor, signal)
          const unit = firstUnit(receipt), pages = book.edition.pageCount
          const where = typeof unit === 'number' ? `page ${unit}${pages ? ` of ${pages}` : ''}` : `block ${unit}`
          const title = receipt.title.replace(/[\r\n"]/gu, ' ').slice(0, 80)
          const picture = receipt.png ? ` The selected region: citer_image({"doc":"${doc}"}).` : ''
          found.push({ quote: i, record: { kind: 'document', citationId: id, doc, quoteHash: textHash(text),
            hash: textHash(JSON.stringify(receipt)), bytes: Buffer.byteLength(text) },
            ...(receipt.png && { picture: { data: pngOf(receipt.png).data, mediaType: 'image/png' as const, name: `page-${unit}.png` } }),
            location: `[cite:${id}] doc="${doc}" · "${title}" · ${where}. The whole document can be read with citer_read({"doc":"${doc}"}).${picture}` })
        } catch (unavailableSource) { signal.throwIfAborted() /* Preserve the submitted text, not an unverified grant. */ }
      }
      return found
    },
  }

  /** `live`: the event was just appended, not replayed; only then may it change the Topic's record. */
  #accept(topicId: string, event: SessionEvent, live: boolean) {
    const state = this.#state(topicId)
    const op = event.surfaceOp
    // Compaction took the notice out of the model's context, so it is said again.
    if (state.beside && op && op !== 'append' && op.startSeq <= state.beside.seq && state.beside.seq <= op.endSeq) state.beside = undefined
    if (event.type === 'turn/start') {
      state.messages.clear(); state.calls.clear(); state.opening.clear()
    } else if (event.type === 'turn/end') {
      state.messages.clear(); state.calls.clear(); state.opening.clear()
    } else if (event.type === 'user/message') {
      const source = event.data.source
      if (source.kind === 'user') {
        const text = messageText(event.data.content)
        const quotes = quotesOf(text)
        if (quotes.length) state.messages.set(event.data.id, quotes.map(textHash))
        const own = text.split('\n').filter(line => !line.startsWith('>')).join(' ')
        if (/\p{L}/u.test(own)) state.zh = /[\u3400-\u9fff]/u.test(own)
      } else if (source.kind === EVIDENCE_SOURCE) {
        const hashes = state.messages.get(source.messageId)
        if (!hashes) return
        for (const raw of source.records) {
          const parsed = grantSchema.safeParse(raw)
          if (!parsed.success || hashes[parsed.data.quote] !== parsed.data.quoteHash) continue
          const grant = parsed.data
          state.grants.set(grant.doc, grant); state.links.set(grant.citationId, grant.hash)
          // Asking about a selection makes it the Topic's document.
          if (live) void this.#get(topicId, grant.citationId, grant.hash).then(receipt => this.#host.noteDocument(topicId,
            { documentId: receipt.anchor.documentId, revision: receipt.anchor.revision, title: receipt.title })).catch((_gone: unknown) => undefined)
        }
        state.messages.delete(source.messageId)
      } else if (source.kind === 'citeciter-document') {
        const parsed = besideSchema.safeParse(source)
        if (!parsed.success) return
        const { documentId, revision, doc, link } = parsed.data
        state.beside = { seq: event.seq, key: besideKey(parsed.data) }
        if (doc && link) { state.grants.set(doc, link); state.opened.set(`${documentId}\n${revision}`, doc) }
      }
    } else if (event.type === 'tool/call' && event.data.name === 'citer_open') {
      state.opening.add(event.data.callId)
    } else if (event.type === 'tool/result' && state.opening.delete(event.data.message.toolCallId) && !event.data.message.isError) {
      const parsed = readerOpenMetaSchema.safeParse(event.data.meta)
      if (!parsed.success) return
      const { link, doc, documentId, revision, title } = parsed.data
      if (link && doc) { state.grants.set(doc, link); state.opened.set(`${documentId}\n${revision}`, doc) }
      if (live) this.#host.noteDocument(topicId, { documentId, revision, title })
    } else if (event.type === 'tool/call' && /^citer_(read|find|image)$/u.test(event.data.name)) {
      state.calls.add(event.data.callId)
    } else if (event.type === 'tool/result' && state.calls.delete(event.data.message.toolCallId) && !event.data.message.isError) {
      const parsed = toolLinks.safeParse(event.data.meta)
      if (parsed.success) for (const link of parsed.data.links) state.links.set(link.citationId, link.hash)
    } else if (event.type === 'assistant/message' && state.links.size) {
      const text = messageText(event.data.message.content)
      const links = new Set<string>(), linked = new Set<string>()
      let fence: string | undefined
      for (const line of text.split(/\r?\n/u)) {
        const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1]
        if (marker) {
          if (!fence) fence = marker
          else if (marker.startsWith(fence)) fence = undefined
          continue
        }
        if (fence) continue
        for (const m of line.replace(/`[^`]*`/gu, '').matchAll(citePattern)) {
          const id = m[1] ?? m[2]!
          if (links.size < 24 && state.links.has(id)) { links.add(id); if (m[2]) linked.add(id) }
        }
      }
      if (links.size) state.answers.set(event.data.message.id, [...links])
      if (linked.size) state.linked.set(event.data.message.id, linked)
    }
  }
  readonly fold: TopicLogFold = {
    restored: (topicId, events) => { this.#states.delete(topicId); for (const event of events) this.#accept(topicId, event, false) },
    appended: (topicId, event) => this.#accept(topicId, event, true),
    released: topicId => { this.#states.delete(topicId) },
  }
}
