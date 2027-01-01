/** Reader-only Remote contracts. No library bytes or quoted text are broadcast as catalog events. */
import { z } from 'zod'
import { AnchorSchema, AnnotationSchema, BoxSchema, EditionSchema, MAX_PDF_BYTES, OutlineNodeSchema, QuerySchema,
  QualitySchema, ReadingPlaceSchema, UnitSchema } from '@citeciter/reader/wire'
import { sessionIdSchema as session } from './ids.ts'

export const UPLOAD_CHUNK = 256 * 1024
export const BYTE_WINDOW = 1024 * 1024
/** Message of a call on a handle the Host no longer holds, such as one closed with its peer's lost connection. */
export const READER_HANDLE_GONE = 'Reader handle unavailable'
const id = z.uuid()
const digest = z.string().regex(/^[a-f0-9]{64}$/u)
const offset = z.int().nonnegative()
const title = z.string().trim().min(1).max(200)
const base64 = z.string().max(4 * Math.ceil(2 * 1024 * 1024 / 3)).base64()
const format = z.enum(['pdf', 'markdown', 'text'])
const handle = z.strictObject({ handle: id })
const document = z.strictObject({ documentId: id, revision: digest })
/** A document edition with its title, as a new Topic takes it. */
export const documentPointerSchema = document.extend({ title })
const upload = z.strictObject({ uploadId: id })
const span = z.strictObject({ start: offset, end: offset })
const progress = z.strictObject({ indexed: offset, noText: offset, failed: offset, pending: offset, total: offset })
export const readerFolder = z.string().trim().min(1).max(255).regex(/^[^\\/:\u0000-\u001f]+$/u)
/**
 * `indexing`: pages are being indexed right now, because a reader has the document open; else the rest waits. `page`: the
 * page of the reading place in a fixed layout. `cover`: a reader drew the first page as a cover (`readerCover`).
 */
const row = z.strictObject({ edition: EditionSchema, progress, folder: readerFolder.optional(), readAt: offset.optional(),
  page: z.int().positive().optional(), cover: z.literal(true).optional(), indexing: z.literal(true).optional() })
const entry = row.extend({ handle: id, transient: z.boolean(), place: ReadingPlaceSchema.optional(), notes: z.array(AnnotationSchema) })
const hit = z.strictObject({ unit: UnitSchema, match: span, snippet: span, quality: QualitySchema, text: z.string().max(320), anchor: AnchorSchema.optional() })
const citationId = z.string().regex(/^C[a-zA-Z0-9_-]{1,64}$/u)
export const readerCitationSchema = z.strictObject({ citationId, title, anchor: AnchorSchema })
/** `label` is the readable first line of the quote, as the reader shows the place (`survey.pdf · 第 1 页`). */
export const documentEvidenceSchema = z.strictObject({ kind: z.literal('document'), selectionId: id, intent: z.enum(['ask', 'quote']),
  label: z.string().max(200).optional() })
const receiptLink = z.strictObject({ citationId: z.string().regex(/^C[A-Za-z0-9_-]{16}$/u), hash: digest })
/** The place a reading tool cited first, for the transcript row's link; the model never sees it. */
const toolPlace = z.strictObject({ title, anchor: AnchorSchema })
/** Presentation meta of `citer_read`, `citer_find` and `citer_image`. */
export const readerCitationsMetaSchema = z.strictObject({ kind: z.literal('reader-citations'), links: z.array(receiptLink).max(10),
  place: toolPlace.optional() })
/**
 * Presentation meta of `citer_open`. `link` and `doc` are present when a file or title was opened: the logged result is
 * the grant. Turning an open document (`doc` + `page`, or `cite`) carries `page` or `anchor` and grants nothing.
 */
export const readerOpenMetaSchema = z.strictObject({ kind: z.literal('reader-open'), link: receiptLink.optional(),
  doc: z.string().regex(/^D[a-f0-9]{8}$/u).optional(), documentId: id, revision: digest, title, format: EditionSchema.shape.format,
  page: z.int().positive().optional(), anchor: AnchorSchema.optional() })
export type ReaderOpenMeta = z.infer<typeof readerOpenMetaSchema>
export type ReaderRow = z.infer<typeof row>
export type ReaderEntryInfo = z.infer<typeof entry>
export type ReaderCitation = z.infer<typeof readerCitationSchema>
export type ReaderFormat = z.infer<typeof format>

export const READER_SCHEMAS = {
  ReaderEmpty: z.strictObject({}),
  ReaderAck: z.strictObject({ ok: z.literal(true) }),
  ReaderBinary: z.instanceof(Uint8Array),
  ReaderHandle: handle,
  ReaderLibraryFrame: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('baseline'), documents: z.array(row) }),
    z.strictObject({ type: z.literal('upsert'), document: row }),
    document.extend({ type: z.literal('remove') }),
  ]),
  ReaderBegin: z.strictObject({ name: title, size: z.int().positive().max(MAX_PDF_BYTES), format, requestId: id }),
  ReaderUpload: upload,
  ReaderUploadState: upload.extend({ nextByte: offset, maxChunk: z.int().positive().max(UPLOAD_CHUNK) }),
  ReaderPut: upload.extend({ offset, base64: z.string().min(1).max(4 * Math.ceil(UPLOAD_CHUNK / 3)).base64() }),
  ReaderEdition: EditionSchema,
  ReaderOpen: z.union([document.extend({ sourceId: session }), z.strictObject({ sourceId: session, path: z.string().min(1).max(32768) })]),
  ReaderEntry: entry,
  ReaderDelete: document.extend({ confirm: id }),
  ReaderBytes: handle.extend({ offset, length: z.int().positive().max(BYTE_WINDOW) }),
  ReaderAsset: z.union([
    z.strictObject({ kind: z.enum(['cmaps', 'standard_fonts', 'wasm']), filename: z.string().max(128).regex(/^[A-Za-z0-9_-]+\.(?:bcmap|ttf|pfb|js|wasm)$/u) }),
    z.strictObject({ kind: z.literal('worker'), filename: z.literal('pdf.worker.min.mjs') }),
  ]),
  ReaderOutline: z.strictObject({ labels: z.array(z.string().max(128)).nullable(), outline: z.array(OutlineNodeSchema) }),
  ReaderQuery: handle.extend({ query: QuerySchema, cursor: z.string().max(128).optional() }),
  ReaderResults: z.strictObject({ items: z.array(hit).max(10), partial: z.boolean(), coverage: progress, next: z.string().max(128).optional() }),
  ReaderPlace: handle.extend({ place: ReadingPlaceSchema, seq: offset }),
  ReaderSelection: handle.extend({ anchor: AnchorSchema, png: base64.optional() }),
  ReaderValidated: z.strictObject({ selectionId: id, anchor: AnchorSchema, title, excerpt: z.string().max(32_000) }),
  ReaderNote: handle.extend({ expectedRev: offset, id, note: AnnotationSchema.nullable() }),
  ReaderNotes: z.strictObject({ notes: z.array(AnnotationSchema) }),
  /** The citations of one answer, or the committed ones among some ids (a click on a link knows only its id). */
  ReaderCitations: z.union([z.strictObject({ topicId: session, messageId: z.string().min(1).max(200) }),
    z.strictObject({ topicId: session, citationIds: z.array(citationId).min(1).max(10) })]),
  /** `linked`: the answer's text holds this citation as a `https://cite.invalid/` link outside code. */
  ReaderLinks: z.strictObject({ citations: z.array(readerCitationSchema.extend({ linked: z.literal(true).optional() })).max(24) }),
  ReaderJob: z.discriminatedUnion('type', [z.strictObject({ type: z.literal('ready') }),
    z.strictObject({ type: z.literal('crop'), jobId: id, page: z.int().positive(), box: BoxSchema, detail: z.enum(['overview', 'detail', 'paper']) }),
    z.strictObject({ type: z.literal('deleted') })]),
  ReaderCrop: handle.extend({ jobId: id, png: base64.nullable() }),
  ReaderDocument: document,
  /** The first page drawn 240 px wide, PNG, at most 256 KB. */
  ReaderCoverPut: document.extend({ base64: z.string().min(1).max(4 * Math.ceil(256 * 1024 / 3)).base64() }),
} as const

/** ReaderBinary is encoded with Typert's native unary byte framing by the aggregate descriptor. */
export const READER_METHODS = {
  library: { mode: 'stream', input: 'ReaderEmpty', result: 'ReaderLibraryFrame' },
  importBegin: { mode: 'unary', input: 'ReaderBegin', result: 'ReaderUploadState' },
  importPut: { mode: 'unary', input: 'ReaderPut', result: 'ReaderUploadState' },
  importFinish: { mode: 'unary', input: 'ReaderUpload', result: 'ReaderEdition' },
  importCancel: { mode: 'unary', input: 'ReaderUpload', result: 'ReaderAck' },
  readerOpen: { mode: 'unary', input: 'ReaderOpen', result: 'ReaderEntry' },
  readerSave: { mode: 'unary', input: 'ReaderHandle', result: 'ReaderEntry' },
  readerDelete: { mode: 'unary', input: 'ReaderDelete', result: 'ReaderAck' },
  readerBytes: { mode: 'unary', input: 'ReaderBytes', result: 'ReaderBinary', bytes: true },
  readerAsset: { mode: 'unary', input: 'ReaderAsset', result: 'ReaderBinary', bytes: true },
  readerOutline: { mode: 'unary', input: 'ReaderHandle', result: 'ReaderOutline' },
  readerFind: { mode: 'unary', input: 'ReaderQuery', result: 'ReaderResults' },
  readerValidate: { mode: 'unary', input: 'ReaderSelection', result: 'ReaderValidated' },
  readerPlace: { mode: 'unary', input: 'ReaderPlace', result: 'ReaderAck' },
  readerNote: { mode: 'unary', input: 'ReaderNote', result: 'ReaderNotes' },
  readerCitations: { mode: 'unary', input: 'ReaderCitations', result: 'ReaderLinks' },
  readerFollow: { mode: 'stream', input: 'ReaderHandle', result: 'ReaderJob' },
  readerCrop: { mode: 'unary', input: 'ReaderCrop', result: 'ReaderAck' },
  readerClose: { mode: 'unary', input: 'ReaderHandle', result: 'ReaderAck' },
  readerCover: { mode: 'unary', input: 'ReaderDocument', result: 'ReaderBinary', bytes: true },
  readerCoverPut: { mode: 'unary', input: 'ReaderCoverPut', result: 'ReaderAck' },
} as const
export type ReaderMethod = keyof typeof READER_METHODS
export type ReaderInput<M extends ReaderMethod> = z.infer<(typeof READER_SCHEMAS)[(typeof READER_METHODS)[M]['input']]>
export type ReaderResult<M extends ReaderMethod> = z.infer<(typeof READER_SCHEMAS)[(typeof READER_METHODS)[M]['result']]>
/** One row of `readerCitations`: a committed citation, `linked` when the answer's text links it. */
export type ReaderLink = ReaderResult<'readerCitations'>['citations'][number]

/** Limit workspace reading and local import to plain text and the two supported document families. */
export function readerFormat(name: string): ReaderFormat | undefined {
  if (/\.pdf$/iu.test(name)) return 'pdf'
  if (/\.md$|\.markdown$/iu.test(name)) return 'markdown'
  if (/\.txt$/iu.test(name)) return 'text'
  return undefined
}

/** What a Topic about a document is called: the file name without its folder and extension. */
export function documentName(title: string): string {
  return (title.split(/[\\/]/u).at(-1) || title).replace(/\.(?:pdf|md|markdown|txt)$/iu, '').slice(0, 90)
}
