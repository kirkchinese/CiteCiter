/** Reader-only Remote contracts. No library bytes or quoted text are broadcast as catalog events. */
import { z } from 'zod'
import { AnchorSchema, AnnotationSchema, BoxSchema, EditionSchema, MAX_PDF_BYTES, OutlineNodeSchema, QuerySchema,
  QualitySchema, ReadingPlaceSchema, UnitSchema } from '@citeciter/reader/wire'
import { sessionIdSchema as session } from './ids.ts'

export const UPLOAD_CHUNK = 256 * 1024
export const BYTE_WINDOW = 1024 * 1024
const id = z.uuid()
const digest = z.string().regex(/^[a-f0-9]{64}$/u)
const offset = z.int().nonnegative()
const title = z.string().trim().min(1).max(200)
const base64 = z.string().max(4 * Math.ceil(2 * 1024 * 1024 / 3)).base64()
const format = z.enum(['pdf', 'markdown', 'text'])
const handle = z.strictObject({ handle: id })
const document = z.strictObject({ documentId: id, revision: digest })
const upload = z.strictObject({ uploadId: id })
const span = z.strictObject({ start: offset, end: offset })
const progress = z.strictObject({ indexed: offset, noText: offset, failed: offset, pending: offset, total: offset })
export const readerFolder = z.string().trim().min(1).max(255).regex(/^[^\\/:\u0000-\u001f]+$/u)
const row = z.strictObject({ edition: EditionSchema, progress, folder: readerFolder.optional(), readAt: offset.optional() })
const entry = row.extend({ handle: id, transient: z.boolean(), place: ReadingPlaceSchema.optional(), notes: z.array(AnnotationSchema) })
const hit = z.strictObject({ unit: UnitSchema, match: span, snippet: span, quality: QualitySchema, text: z.string().max(320), anchor: AnchorSchema.optional() })
const citationId = z.string().regex(/^C[a-zA-Z0-9_-]{1,64}$/u)
export const readerCitationSchema = z.strictObject({ citationId, title, anchor: AnchorSchema })
export const documentEvidenceSchema = z.strictObject({ kind: z.literal('document'), selectionId: id, intent: z.enum(['ask', 'quote']) })
export type DocumentEvidenceInput = z.infer<typeof documentEvidenceSchema>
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
  ReaderCitations: z.strictObject({ topicId: session, messageId: z.string().min(1).max(200) }),
  ReaderLinks: z.strictObject({ citations: z.array(readerCitationSchema).max(24) }),
  ReaderJob: z.discriminatedUnion('type', [z.strictObject({ type: z.literal('ready') }),
    z.strictObject({ type: z.literal('crop'), jobId: id, page: z.int().positive(), box: BoxSchema, detail: z.enum(['overview', 'detail', 'paper']) }),
    z.strictObject({ type: z.literal('deleted') })]),
  ReaderCrop: handle.extend({ jobId: id, png: base64.nullable() }),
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
} as const
export type ReaderMethod = keyof typeof READER_METHODS
export type ReaderInput<M extends ReaderMethod> = z.infer<(typeof READER_SCHEMAS)[(typeof READER_METHODS)[M]['input']]>
export type ReaderResult<M extends ReaderMethod> = z.infer<(typeof READER_SCHEMAS)[(typeof READER_METHODS)[M]['result']]>

/** Limit workspace reading and local import to plain text and the two supported document families. */
export function readerFormat(name: string): ReaderFormat | undefined {
  if (/\.pdf$/iu.test(name)) return 'pdf'
  if (/\.md$|\.markdown$/iu.test(name)) return 'markdown'
  if (/\.txt$/iu.test(name)) return 'text'
  return undefined
}
