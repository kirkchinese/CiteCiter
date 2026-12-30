import { randomUUID } from 'node:crypto'
import { isAbsolute, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { anchor, boundary, BoxSchema, citable, flowPart, pagePart, QuerySchema, type Anchor, type Box, type Shard, type Span, type Unit } from '@citeciter/reader'
import { z } from 'zod'
import { readerFormat, type ReaderOpenMeta } from '../../shared/reader.ts'
import { messageText, quotesOf } from '../evidence.ts'
import type { TopicAgentInfo, TopicFeature, TopicHost } from '../feature.ts'
import { withNotices } from '../notices.ts'
import { citeLink, firstUnit, ReaderEvidence, type Link, type Receipt } from './evidence.ts'
import { problems } from '../paper/notes.ts'
import { findDocuments, folderOf, sourceFacts, type Found } from './find.ts'
import type { ReaderBook } from './library.ts'
import { pngOf, ReaderViews } from './views.ts'
import { localRoot } from '../workspace-files.ts'

const instructions = [
  'Open a document the user wants to see, read or have explained (PDF, Markdown, text) with citer_open; it also finds one by words of its title.',
  'Explain a document here in the chat, in short paragraphs, and end each with the link of the passage it rests on, copied from the tool result, e.g. [第 7 页](https://cite.invalid/C…): the user clicks it to check you in the document.',
  'Use the blackboard for a document only when the user asks for a lecture or a drawing, or when a picture explains more than words, and then say so.',
  'Any document quoted, asked about or opened in this Topic can be read whole with citer_read, citer_find and citer_image.',
].join('\n')
const names = ['citer_open', 'citer_outline', 'citer_find', 'citer_read', 'citer_image'] as const
type Name = typeof names[number]
/**
 * Characters of one result, below the 50 000 DSH keeps inline: DSH cuts the middle out of a longer result and so breaks its JSON.
 * Counted in characters, not bytes, because a Chinese character is three bytes but one character of the model's context.
 */
const RESULT_CHARS = 45_000
/** PDF pages one read visits, so a run of scanned pages cannot keep one call busy; the cursor goes on. Text blocks cost no such wait. */
const UNITS_PER_CALL = 24
/** Cursors kept per Topic residency; the oldest goes first. */
const CURSORS = 64
const slice = { type: 'object', additionalProperties: false, properties: {
  first: { type: 'integer', description: 'First physical PDF page (1-based).' }, last: { type: 'integer', description: 'Last page; omit to go on until the result is full.' },
  unit: { type: 'string', description: 'Text block key (u…) to start at.' }, section: { type: 'string', description: 'Heading id from citer_outline to start at.' },
} } as const
const declarations = {
  citer_outline: { description: 'Headings of a document with their first page or block.',
    parameters: { parent: { type: 'string' }, limit: { type: 'integer' }, from: { type: 'integer', description: 'Index of the first heading, as the last result names.' } } },
  citer_find: { description: 'Find short citable matches in a document. Pages not indexed yet may be missing, so no hit is no proof of absence.',
    parameters: { query: { type: 'string', required: true }, within: slice, mode: { type: 'string', enum: ['literal', 'terms'] },
      limit: { type: 'integer' }, cursor: { type: 'string' } } },
  citer_read: { description: 'Read a document from target on (page range, block or heading; none: where the quote or document starts), around a citation, or from the cursor of the last result. ' +
    'A long read ends with the call for the rest: make it until you have what the question needs.',
    parameters: { target: slice, around: { type: 'string' }, cursor: { type: 'string' }, maxChars: { type: 'integer' } } },
  citer_image: { description: 'See a PDF page or an area of it; with doc alone, the region a quote selected.',
    parameters: { page: { type: 'integer' }, box: { type: 'array', items: { type: 'number' }, description: '[x0,y0,x1,y1] in unrotated top-left page UV.' },
      detail: { type: 'string', enum: ['overview', 'detail'] } } },
} as const
const openDescription = 'Open a document beside the conversation, find it by words of its title or file name, or turn it to a page. ' +
  'Call it first when the user names a document, e.g. "open the paper … and explain page 3", instead of searching files: query looks in the paths the source conversation names, the library, the working folder and the folders that conversation worked in.'
const openParameters = {
  query: { type: 'string', description: 'Words of the title or file name.' },
  file: { type: 'string', description: 'Path of a PDF/Markdown/text file or folder; absolute or relative to the working folder.' },
  doc: { type: 'string', description: 'A document of this Topic (alias, citation or title); with page, turn there.' },
  page: { type: 'integer', description: 'PDF page to open at, with query, file or doc.' },
  cite: { type: 'string', description: 'A citation ID to show.' },
} as const
interface Output { text: string; links: Link[]; image?: ImageAttachmentRef; place?: { title: string; anchor: Anchor }; open?: ReaderOpenMeta; found?: number }
/** Every refusal says what happened and what to do next: a bare code once sent a model into twenty retries of one call. */
const fail = (error: string, message: string): Output => ({ text: JSON.stringify({ error, message }), links: [] })
function thrown(error: unknown): Output {
  if (error instanceof z.ZodError) return fail('INVALID_ARGUMENT', problems(error))
  const message = error instanceof Error ? error.message : String(error)
  return fail('UNAVAILABLE', `The document could not be read (${message.slice(0, 160)}). Try once more; if it fails again, open it again with citer_open.`)
}
/** `place` is the first spot the call cited, for the transcript row's link; the model never sees it. */
const output = {
  schema: { type: 'string' } as const,
  render(_args: unknown, value: string): ContentBlock[] {
    const { text, image } = JSON.parse(value) as Output
    const blocks: ContentBlock[] = [{ type: 'text', text }]
    if (image) blocks.push({ type: 'image', attachment: image })
    return blocks
  },
  presentationMeta(_args: unknown, value: string) {
    const { links, place, open, found } = JSON.parse(value) as Output
    if (open) return z.json().parse(open)
    if (found !== undefined) return { kind: 'reader-found', count: found }
    return { kind: 'reader-citations', links, ...(place && { place: z.json().parse(place) }) }
  },
}
const targetSchema = z.union([
  z.strictObject({ first: z.int().positive(), last: z.int().positive().optional() }),
  z.strictObject({ unit: z.string().max(160) }), z.strictObject({ section: z.string().max(160) }),
])
/** A citation id, also inside a copied link. */
const citation = z.string().max(240).transform(value => /C[A-Za-z0-9_-]{16}/u.exec(value)?.[0] ?? value)
/** A wish outside what one result can hold is met as well as it can be, not refused. */
const resultSize = z.int().min(1).transform(value => Math.min(RESULT_CHARS, Math.max(1000, value))).optional()
/** `maxBytes` is the old name of `maxChars`, still in earlier Topics' calls. */
const readSchema = z.strictObject({ target: targetSchema.optional(), around: citation.optional(),
  cursor: z.string().max(128).optional(), maxChars: resultSize, maxBytes: resultSize })
const imageSchema = z.strictObject({ page: z.int().positive().optional(), box: BoxSchema.optional(), detail: z.enum(['overview', 'detail']).default('overview') })
const openSchema = z.strictObject({ query: z.string().trim().min(1).max(200).optional(), file: z.string().trim().min(1).max(4096).optional(),
  doc: z.string().trim().min(1).max(400).optional(), page: z.int().positive().optional(), cite: citation.optional() })
const nextUnit = (shard: Shard): Unit => 'page' in shard ? shard.page : shard.unit
/** At most this many characters of the cited text go into a row's link: enough to find the spot, small in the log. */
const PLACE_CHARS = 160

function warning(shard: Shard, span: Span) {
  if ('page' in shard && shard.runs.some(r => r.unreliable && r.start < span.end && r.end > span.start))
    return { warning: 'Unreliable PDF glyphs. Check signs and numbers against the page image.' }
  return {}
}

/** Quality matters to the model only where text is missing or recognized; a doubtful glyph carries its own warning. */
const qualityOf = (quality: string) => quality === 'text' || quality === 'suspect' ? {} : { quality }

/** A bounded read advances at a valid UTF-16 boundary and reports a resumable remainder; `budget` counts characters of the JSON. */
function readSpan(text: string, start: number, budget: number): Span | undefined {
  let end = Math.min(text.length, start + budget)
  while (end > start && (!boundary(text, end) || JSON.stringify(text.slice(start, end)).length > budget))
    end -= Math.max(1, Math.floor((end - start) / 8))
  if (end <= start) return undefined
  if (end < text.length) {
    const paragraph = text.lastIndexOf('\n', end - 1)
    if (paragraph > start + (end - start) / 2) end = paragraph + 1
  }
  return { start, end }
}

/** Pages as a short range list for a sentence: `1–6, 9`. */
function pageList(units: Iterable<Unit>) {
  const pages = [...units].filter((u): u is number => typeof u === 'number').sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < pages.length;) {
    let j = i
    while (j + 1 < pages.length && pages[j + 1] === pages[j]! + 1) j++
    parts.push(i === j ? `${pages[i]}` : `${pages[i]}–${pages[j]}`)
    i = j + 1
  }
  return parts.join(', ')
}

type Picture = { attachment: ImageAttachmentRef } | { error: string; message: string }
/**
 * The ordinary reader and the paper tools share modality, attachment and size checks.
 * @param options.open - the `citer_open` call that shows this page, named when no reader draws it.
 * @param options.waitMs - how long to wait for a reader of the edition to open, e.g. by a `citer_open` of the same step.
 */
export async function readerImage(ctx: Context, topic: TopicAgentInfo, views: ReaderViews, book: ReaderBook, requested: number,
  box: Box, detail: 'overview' | 'detail' | 'paper', signal: AbortSignal, options: { reuse?: string; waitMs?: number; open?: string } = {}): Promise<Picture> {
  const { agent } = topic
  const llm = ctx.get('llm'), attachments = ctx.get('attachments')
  const route = agent.session.requestHeader()?.config
  const model = route?.model ?? agent.options.model, provider = route?.provider ?? agent.options.provider
  if (!llm || !model || !provider || !(await llm.resolveModelInfo(provider, model, signal)).inputModalities?.includes('image'))
    return { error: 'NO_VISION', message: 'The model of this Topic cannot see pictures. Read the text with citer_read instead.' }
  if (!attachments) return { error: 'RENDER_UNAVAILABLE', message: 'DSH cannot attach pictures here. Read the text with citer_read instead.' }
  const waitMs = options.waitMs ?? 0
  const encoded = options.reuse || await views.render(book, requested, box, detail, signal, waitMs)
  if (!encoded) return { error: 'RENDER_UNAVAILABLE', message: `Pages are drawn by the reader beside the chat, and no reader showed this document${waitMs ? ` within ${Math.round(waitMs / 1000)} s` : ''}. ` +
    `${options.open ? `Open it with ${options.open}, then` : 'Open the document with citer_open, then'} call this again; or read the text with citer_read.` }
  const { data, width, height } = pngOf(encoded)
  const limits = attachments.imageLimits
  if (width * height > limits.maxImagePixels || Math.max(width, height) > limits.maxImageDimension ||
    (detail === 'paper' && Math.max(width, height) > 1568) || data.length > Math.min(limits.maxImageBytes, limits.maxMessageImageBytes))
    return { error: 'IMAGE_TOO_LARGE', message: 'This picture is larger than DSH accepts. Ask for a smaller area (box) or detail "overview".' }
  signal.throwIfAborted()
  const [attachment] = await attachments.saveImages([{ data, mediaType: 'image/png', name: `page-${requested}.png` }])
  if (!attachment) return { error: 'RENDER_UNAVAILABLE', message: 'DSH could not keep the picture. Try once more, or read the text with citer_read.' }
  return { attachment }
}

/** A failure of opening a file, as a sentence the model can pass on. */
function openFailure(error: unknown, file: string): string {
  const message = error instanceof Error ? error.message : ''
  const code = (error as { code?: unknown } | undefined)?.code
  if (code === 'ENOENT' || /not[- ]found|ENOENT/iu.test(message) || /workspace-file\/not-found/u.test(String(code))) return `No file at ${file}.`
  if (/format or size|too large|Empty/iu.test(message)) return `${file} is too large or not a PDF, Markdown or text file.`
  if (/password|encrypt/iu.test(message)) return `${file} is encrypted.`
  if (/denied|permission|EACCES|EPERM|outside/iu.test(message)) return `This conversation may not read ${file} (${message.slice(0, 120)}).`
  return `${file} could not be read (damaged, encrypted or still being written).`
}

function install(ctx: Context, topic: TopicAgentInfo, views: ReaderViews, evidence: ReaderEvidence, host: TopicHost | undefined) {
  /** Where a read stopped, valid while this Topic stays loaded. */
  const cursors = new Map<string, { documentId: string; revision: string; units: Unit[]; offset: number }>()
  const { topicId } = topic
  const keep = (book: ReaderBook, units: Unit[], offset: number) => {
    const key = randomUUID()
    cursors.set(key, { documentId: book.edition.documentId, revision: book.edition.revision, units, offset })
    if (cursors.size > CURSORS) cursors.delete(cursors.keys().next().value!)
    return key
  }

  /** The document a model's `doc` names, or the list of the Topic's documents when none fits. */
  async function known(name: string): Promise<{ receipt: Receipt; book: ReaderBook } | Output> {
    const receipt = await evidence.resolve(topicId, name)
    if (receipt && receipt.sourceId === topic.sourceId) return { receipt, book: await views.library.open(receipt.anchor.documentId, receipt.anchor.revision) }
    const rows = (await evidence.documents(topicId)).filter(row => row.receipt.sourceId === topic.sourceId)
    return fail('UNKNOWN_DOC', rows.length
      ? `No single document of this Topic fits ${JSON.stringify(name.slice(0, 120))}. Its documents: ${rows.map(row => `${row.doc} ${JSON.stringify(row.title)}`).join('; ')}. Pass one of these aliases.`
      : 'No document is known in this Topic yet. Open one with citer_open (query or file).')
  }

  async function opened(book: ReaderBook, signal: AbortSignal, wanted?: number): Promise<Output> {
    const { doc, link } = await evidence.open(topicId, topic.sourceId, book, signal)
    const { edition } = book
    const page = wanted && wanted <= (edition.pageCount ?? 0) ? wanted : undefined
    const progress = book.row().progress
    const top = book.info.outline.filter(node => !node.parent)
    const outline = top.slice(0, 24).map(node => ({ title: node.title, ...(typeof node.first === 'number' && { page: node.first }) }))
    const start = edition.pageCount ? `citer_read({"doc":"${doc}","target":{"first":${page ?? 1}}})` : `citer_read({"doc":"${doc}"})`
    const body = { doc, title: edition.title, ...(edition.pageCount && { pages: edition.pageCount }), ...(page && { page }),
      ...(wanted && !page && { note: edition.pageCount ? `There is no page ${wanted}.` : 'This document is text without pages.' }),
      ...(edition.pageCount && progress.noText === progress.total && progress.pending === 0 && { textless: true }), outline,
      ...(top.length > outline.length && { outlineMore: `${top.length - outline.length} more headings: citer_outline({"doc":"${doc}"}).` }),
      next: `Read with ${start} and go on with the cursor of each result; explain in short paragraphs, each ending with the link of its passage from the result.` }
    return { text: JSON.stringify(body), links: [], open: { kind: 'reader-open', link, doc, documentId: edition.documentId, revision: edition.revision,
      title: edition.title.slice(0, 200), format: edition.format, ...(page && { page }) } }
  }

  /** Open by file, folder or words; list candidates when no single one is clearly meant. */
  async function openDocument(args: z.infer<typeof openSchema>, signal: AbortSignal): Promise<Output> {
    const api = views.workspace
    const scope = api && await api.scopeOf(SessionId(topicId), signal).catch((_gone: unknown) => undefined)
    const root = scope ? localRoot(scope) : undefined
    let folder: string | undefined
    if (args.file) {
      const full = isAbsolute(args.file) || !root ? args.file : resolve(root, args.file)
      folder = isAbsolute(full) ? await folderOf(full) : undefined
      if (!folder && readerFormat(args.file) && !args.query) {
        try { return await opened((await views.importFile(topicId, args.file, signal)).book, signal, args.page) }
        catch (error) {
          signal.throwIfAborted()
          const sentence = openFailure(error, args.file)
          if (!sentence.startsWith('No file')) return fail('UNREADABLE', sentence)
        }
      }
    }
    let source
    if (!folder && host) {
      const log = await host.openSource(topic.sourceId, signal).catch((_gone: unknown) => undefined)
      try { source = log && await sourceFacts(log.log, signal) } finally { log?.release() }
    }
    const query = args.query ?? (folder ? undefined : args.file?.split(/[\\/]/u).at(-1)?.replace(/\.(?:pdf|md|markdown|txt)$/iu, ''))
    const result = await findDocuments({ query, folder, library: await views.library.documents(), workspace: root, source }, signal)
    const row = (hit: Found) => ({ title: hit.title, ...(hit.path && { path: hit.path }), ...(hit.library?.pages && { pages: hit.library.pages }),
      size: hit.size, date: new Date(hit.date).toISOString().slice(0, 10), ...(hit.same.length && { sameAs: hit.same.slice(0, 3) }) })
    if (result.best) {
      const best = result.best
      try {
        const book = best.library ? await views.library.open(best.library.documentId, best.library.revision)
          : (await views.importFile(topicId, best.path!, signal)).book
        const out = await opened(book, signal, args.page)
        const others = result.hits.filter(hit => hit !== best).slice(0, 3).map(row)
        return others.length ? { ...out, text: JSON.stringify({ ...JSON.parse(out.text), alsoFound: others }) } : out
      } catch (error) {
        signal.throwIfAborted()
        return fail('UNREADABLE', openFailure(error, best.path ?? best.title))
      }
    }
    if (result.hits.length) return { found: result.hits.length, links: [], text: JSON.stringify({ matches: result.hits.map(row),
      next: 'Call citer_open again with file set to one path (or query naming one title), or ask the user which one.' }) }
    return { ...fail('NOT_FOUND', `No ${query ? `document matching "${query}"` : 'document'} in: ${result.looked.join('; ')}.` +
      (result.cut ? ' The folder search was cut short at its limit.' : '') + ' Give file with a path, or ask the user where the file is.'), found: 0 }
  }

  /** Turn a document of this Topic to a page or a citation; a document not opened yet opens there. */
  async function turn(args: z.infer<typeof openSchema>, signal: AbortSignal): Promise<Output> {
    if (args.cite) {
      const [hit] = await evidence.links(topicId, [args.cite])
      if (!hit) return fail('UNKNOWN_CITATION', 'This citation is not one of this Topic; use a link a tool returned here.')
      const book = await views.library.open(hit.anchor.documentId, hit.anchor.revision)
      const part = hit.anchor.parts[0]
      return { text: JSON.stringify({ title: hit.title, ...(part?.kind === 'page' && { page: part.page }) }), links: [],
        open: { kind: 'reader-open', documentId: book.edition.documentId, revision: book.edition.revision, title: hit.title, format: book.edition.format,
          anchor: hit.anchor, ...(part?.kind === 'page' && { page: part.page }) } }
    }
    const found = await known(args.doc!)
    if (!('receipt' in found)) return found
    const { receipt, book } = found
    const pages = book.edition.pageCount
    if (args.page && (!pages || args.page > pages))
      return fail('NO_PAGE', pages ? `The document has ${pages} pages.` : 'This document is text without pages; open it without page.')
    if (!evidence.opened(topicId).some(row => row.documentId === book.edition.documentId && row.revision === book.edition.revision))
      return opened(book, signal, args.page)
    return { text: JSON.stringify({ doc: receipt.doc, title: receipt.title, ...(args.page && { page: args.page }) }), links: [],
      open: { kind: 'reader-open', documentId: book.edition.documentId, revision: book.edition.revision, title: receipt.title, format: book.edition.format,
        ...(args.page && { page: args.page }) } }
  }

  /** The units a target names, from its start on; a refusal says what the document has instead. */
  async function targetUnits(book: ReaderBook, receipt: Receipt, target: z.infer<typeof targetSchema> | undefined, signal: AbortSignal): Promise<Unit[] | Output> {
    const pages = book.edition.pageCount
    const all = pages ?? book.info.total
    if (!target) return book.following(firstUnit(receipt), all, signal)
    if ('section' in target) {
      const at = book.info.outline.findIndex(row => row.id === target.section)
      const node = book.info.outline[at]
      if (!node) return fail('NO_SECTION', 'No heading has this id; take ids from citer_outline.')
      const after = book.info.outline.slice(at + 1).find(row => typeof row.first === 'number' && typeof node.first === 'number' && row.first > node.first)
      const end = typeof node.first === 'number' && typeof after?.first === 'number' ? after.first - node.first : all
      return book.following(node.first, Math.max(1, end), signal)
    }
    if ('unit' in target) {
      if (pages) return fail('INVALID_ARGUMENT', 'This is a PDF: give target {first, last} with page numbers.')
      return book.following(target.unit, all, signal).catch((_unknown: unknown) =>
        fail('NO_UNIT', 'No text block has this key; take keys from citer_outline or citer_find, or omit target to read from the start.'))
    }
    if (!pages) return fail('INVALID_ARGUMENT', 'This document is text without pages: give target {unit} or {section}, or omit target.')
    if (target.first > pages) return fail('NO_PAGE', `The document has ${pages} pages.`)
    const last = Math.min(target.last ?? pages, pages)
    if (last < target.first) return fail('INVALID_ARGUMENT', 'last is before first.')
    return book.following(target.first, last - target.first + 1, signal)
  }

  async function execute(name: Exclude<Name, 'citer_open'>, docName: string, input: unknown, signal: AbortSignal): Promise<Output> {
    const found = await known(docName)
    if (!('receipt' in found)) return found
    const { receipt, book } = found
    const { doc } = receipt
    const pages = book.edition.pageCount
    const links: Link[] = []
    let place: Anchor | undefined
    const cite = async (shard: Shard, span: Span) => {
      const cited = citable(shard, span)
      const part = 'page' in shard ? pagePart(shard, cited) : flowPart(shard, cited)
      const link = await evidence.cite(receipt, anchor(book.edition, [part]))
      links.push(link)
      if (!place) {
        let end = Math.min(span.end, span.start + PLACE_CHARS)
        while (end > span.start + 1 && !boundary(shard.text, end)) end--
        const short = { start: span.start, end }
        try { place = anchor(book.edition, ['page' in shard ? pagePart(shard, short) : flowPart(shard, short)]) }
        catch (_blankQuote) { place = undefined /* A row without a link is better than a failed read. */ }
      }
      return link.citationId
    }
    /** The link the model copies into its answer, with words in the user's language; a text block names the quote's own line. */
    const linkOf = (shard: Shard, id: string, start: number) => citeLink(id, evidence.label(topicId, nextUnit(shard),
      'page' in shard ? undefined : shard.line + (shard.text.slice(0, start).match(/\r\n?|\n/gu)?.length ?? 0)))
    const finish = (body: unknown, attachment?: ImageAttachmentRef): Output => {
      signal.throwIfAborted(); book.stop.signal.throwIfAborted()
      return { text: JSON.stringify(body), links, ...(attachment && { image: attachment }), ...(place && { place: { title: receipt.title, anchor: place } }) }
    }
    if (name === 'citer_image') {
      const args = imageSchema.parse(input)
      if (!pages) return fail('NO_IMAGE', 'This document is text, not PDF pages; read it with citer_read.')
      const selected = receipt.anchor.parts[0]
      const requested = args.page ?? (selected?.kind === 'page' ? selected.page : 1)
      if (requested > pages) return fail('NO_PAGE', `The document has ${pages} pages.`)
      const reuse = !args.page && !args.box && receipt.png
      const box: Box = (reuse && selected?.kind === 'page' && selected.boxes[0]) || args.box || [0, 0, 1, 1]
      const result = await readerImage(ctx, topic, views, book, requested, box, args.detail, signal,
        { ...(reuse && { reuse }), waitMs: 8000, open: `citer_open({"doc":"${doc}","page":${requested}})` })
      if ('error' in result) return fail(result.error, result.message)
      place = anchor(book.edition, [{ kind: 'page', page: requested, boxes: [box] }])
      const link = await evidence.cite(receipt, place)
      links.push(link)
      return finish({ page: requested, cite: link.citationId, link: citeLink(link.citationId, evidence.label(topicId, requested)), box }, result.attachment)
    }
    if (name === 'citer_outline') {
      const args = z.strictObject({ parent: z.string().max(160).optional(), limit: z.int().min(1).optional(), from: z.int().min(0).default(0) }).parse(input)
      const all = book.info.outline.filter(n => !args.parent || args.parent === n.parent)
      const items = []
      let size = 0
      for (const { id, title, first } of all.slice(args.from, args.limit === undefined ? undefined : args.from + args.limit)) {
        const item = { id, title, first }
        size += JSON.stringify(item).length + 1
        if (items.length && size > RESULT_CHARS - 1024) break
        items.push(item)
      }
      const after = args.from + items.length, left = all.length - after
      return finish({ title: receipt.title, ...(pages && { pages }), items,
        ...(!book.info.outline.length && { note: 'This document has no headings; read it with citer_read.' }),
        ...(left > 0 && { more: `${left} more headings: citer_outline(${JSON.stringify({ doc, ...(args.parent && { parent: args.parent }), from: after })}).` }) })
    }
    if (name === 'citer_find') {
      // A model asking for more hits than one page holds gets the page, not an error it would retry.
      const raw = input as { limit?: unknown }
      const limited = typeof raw.limit === 'number' && raw.limit > 10 ? { ...raw, limit: 10 } : input
      const { cursor, ...args } = QuerySchema.extend({ cursor: z.string().max(128).optional() }).parse(limited)
      let scoped: Unit[] | undefined
      if (args.within) {
        const units = await targetUnits(book, receipt, args.within, signal)
        if (!Array.isArray(units)) return units
        scoped = units
        // Pages of a short range are read first, so a search there does not depend on background indexing.
        if (units.length <= UNITS_PER_CALL) for (const unit of units) if (typeof unit === 'number') await book.read(unit, signal)
      }
      const result = await book.find({ ...args, within: undefined }, cursor, signal, scoped)
      const items = []
      for (const hit of result.items) {
        const shard = await book.read(hit.unit, signal)
        const id = await cite(shard, hit.match)
        items.push({ at: hit.unit, cite: id, link: linkOf(shard, id, hit.match.start), text: hit.text, ...qualityOf(hit.quality), ...warning(shard, hit.snippet) })
      }
      const more = result.next && `More hits: citer_find(${JSON.stringify({ doc, ...input as object, cursor: result.next })}).`
      return finish({ ...result, items, ...(more && { more }), ...(items.length && { around: `The text around a hit: citer_read({"doc":"${doc}","around":"<cite>"}).` }) })
    }
    const args = readSchema.parse(input)
    if ([args.target, args.cursor, args.around].filter(Boolean).length > 1) return fail('INVALID_ARGUMENT', 'Give one of target, around or cursor.')
    let requested: Unit[], offset = 0
    if (args.cursor) {
      const cursor = cursors.get(args.cursor)
      if (!cursor) return fail('UNKNOWN_CURSOR', 'This cursor is not known any more (the Topic was reloaded). Go on with target, e.g. the page after the last one read.')
      if (cursor.documentId !== book.edition.documentId || cursor.revision !== book.edition.revision)
        return fail('UNKNOWN_CURSOR', 'This cursor belongs to another document: pass the doc it came with.')
      requested = cursor.units; offset = cursor.offset
    } else if (args.around) {
      const [hit] = await evidence.links(topicId, [args.around])
      const part = hit?.anchor.parts[0]
      if (!hit || !part) return fail('UNKNOWN_CITATION', 'This citation is not one of this Topic; use a link a tool returned here.')
      if (hit.anchor.documentId !== book.edition.documentId) return fail('UNKNOWN_CITATION', `This citation belongs to another document, ${JSON.stringify(hit.title.slice(0, 80))}: pass that document as doc.`)
      requested = await book.following(part.kind === 'page' ? part.page : part.unit, pages ?? book.info.total, signal)
      offset = Math.max(0, (part.quote?.start ?? 0) - 680)
    } else {
      const units = await targetUnits(book, receipt, args.target, signal)
      if (!Array.isArray(units)) return units
      requested = units
    }
    // Room for the last item's link and the sentence with the call for the rest.
    let available = (args.maxChars ?? args.maxBytes ?? RESULT_CHARS) - 400
    const items = [], textless: Unit[] = []
    let next: string | undefined
    for (let i = 0; i < requested.length; i++) {
      if (pages && i >= UNITS_PER_CALL) { next = keep(book, requested.slice(i), 0); break }
      const shard = await book.read(requested[i]!, signal)
      if ('page' in shard && shard.quality === 'no-text') { offset = 0; textless.push(shard.page); continue }
      const span = readSpan(shard.text, offset, available - 120)
      const text = span ? shard.text.slice(span.start, span.end) : ''
      if (span && text.trim()) {
        const id = await cite(shard, span)
        const item = { at: nextUnit(shard), cite: id, link: linkOf(shard, id, span.start), text, ...'page' in shard ? qualityOf(shard.quality) : {}, ...warning(shard, span) }
        items.push(item); available -= JSON.stringify(item).length
      }
      if (shard.text.length && (!span || span.end < shard.text.length)) {
        if (!items.length) return fail('INVALID_ARGUMENT', 'maxChars is too small for the first line; raise it or omit it.')
        next = keep(book, requested.slice(i), span?.end ?? offset)
        break
      }
      offset = 0
    }
    const scans = textless.length ? { noText: pageList(textless), hint: `These pages have no text layer; see them with citer_image({"doc":"${doc}","page":${textless[0]}}).` } : {}
    if (!items.length && !next) return fail('NO_TEXT', textless.length ? `Pages ${pageList(textless)} have no text layer (scans). See them with citer_image({"doc":"${doc}","page":${textless[0]}}).`
      : 'Nothing to read there: the target lies past the end of the document.')
    return finish({ items, ...scans, ...(next && { next, more: `The rest: citer_read({"doc":"${doc}","cursor":"${next}"}).` }) })
  }

  const elsewhere = JSON.stringify(fail('WRONG_TOPIC', 'This tool belongs to another Topic and cannot run here.'))
  withNotices(ctx, async (messages, signal) => {
    // A quote already names its document and page.
    if (messages.some(message => message.source.kind === 'user' && quotesOf(messageText(message.content)).length)) return []
    try {
      const beside = await evidence.beside(topicId, topic.sourceId, signal)
      return beside ? [beside] : []
    } catch (error) {
      signal.throwIfAborted()
      ctx.logger.warn('Could not name the document beside Topic %s: %s', topicId, error)
      return []
    }
  })
  ctx.tools.register(defineTool({ name: 'citer_open', description: openDescription, host: 'independent', parameters: openParameters, output,
    async execute(args, exec) {
      if (exec.agent?.session.id !== topicId) return elsewhere
      try {
        const input = openSchema.parse(args)
        const turning = !!(input.doc || input.cite), finding = !!(input.file || input.query)
        if (turning === finding || (input.doc && input.cite)) return JSON.stringify(fail('INVALID_ARGUMENT',
          'Give query and/or file to open or find a document, or doc with page, or cite, to turn a document of this Topic.'))
        return JSON.stringify(await evidence.serial(topicId).run(() => turning ? turn(input, exec.signal) : openDocument(input, exec.signal)))
      } catch (error) {
        exec.signal.throwIfAborted()
        return JSON.stringify(thrown(error))
      }
    },
  }))
  for (const name of names) {
    if (name === 'citer_open') continue
    const declaration = declarations[name]
    ctx.tools.register(defineTool({ name, description: declaration.description, host: 'independent',
      parameters: { doc: { type: 'string', required: true, description: 'Alias (D…), citation link from this Topic, or title or file name.' }, ...declaration.parameters },
      output,
      async execute(args, exec) {
        if (exec.agent?.session.id !== topicId) return elsewhere
        const { doc, ...input } = args
        try { return JSON.stringify(await evidence.serial(topicId).run(() => execute(name, doc, input, exec.signal))) }
        catch (error) {
          exec.signal.throwIfAborted()
          return JSON.stringify(thrown(error))
        }
      },
    }))
  }
}

/** Only this Topic's agent receives the tools and the submission-bound evidence fold. */
export function readerFeature(views: ReaderViews, evidence: ReaderEvidence, host?: TopicHost): TopicFeature {
  return { name: 'reader', prompt: instructions, evidence: evidence.provider, fold: evidence.fold,
    setup: (ctx, topic) => install(ctx, topic, views, evidence, host) }
}
