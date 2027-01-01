import { z } from 'zod'

export const MAX_PAGES = 5_000
export const MAX_PDF_BYTES = 128 * 1024 * 1024
export const MAX_FLOW_BYTES = 16 * 1024 * 1024
export const MAX_TEXT = 262_144
export const MAX_RUNS = 16_384
export const MAX_BOXES = 128
export const MAX_QUOTE = 32_000
export const PDFJS_VERSION = '6.3.289'
/** Pinned digest prefix of the sorted offline binary tree; the packaging test verifies it. */
export const PDF_ASSET_VERSION = 'cmaps-fonts-wasm-f12ee329a6bace00'
export const PRIOR_PDF_PROJECTION = `pdfjs-${PDFJS_VERSION}/${PDF_ASSET_VERSION}/packed-strict-no-system-fonts/raw-eol-v1/fold-v1`
export const PDF_PROJECTION = `${PRIOR_PDF_PROJECTION}/signs-scan-v1`
export const FLOW_PROJECTION = 'utf16-bom-stripped/gfm-math-v1/fold-v1'

const offset = z.int().nonnegative()
const id = z.string().min(1).max(160)
const digest = z.string().regex(/^[a-f0-9]{64}$/u)
const fraction = z.number().min(0).max(1)
const rotation = z.literal([0, 90, 180, 270])
const page = z.int().min(1).max(MAX_PAGES)
export const UnitSchema = z.union([page, id])
export type Unit = z.infer<typeof UnitSchema>
export const RevSchema = z.strictObject({ documentId: z.uuid(), revision: digest, rendition: digest })
export type Rev = z.infer<typeof RevSchema>
export const EditionSchema = RevSchema.extend({
  schema: z.literal(2), title: z.string().min(1).max(512),
  format: z.enum(['pdf', 'markdown', 'text', 'docx', 'epub', 'html']),
  bytes: z.int().positive().max(MAX_PDF_BYTES), importedAt: offset,
  layout: z.enum(['fixed', 'flow']), pageCount: page.optional(), projectionId: id,
  outlineState: z.enum(['pending', 'embedded', 'derived', 'none']),
}).refine(e => e.layout === 'fixed'
  ? e.pageCount !== undefined && (e.format === 'pdf' || e.format === 'docx')
  : e.pageCount === undefined && e.bytes <= MAX_FLOW_BYTES && e.format !== 'pdf' && e.format !== 'docx')
export type Edition = z.infer<typeof EditionSchema>

const ordered = ([x, y, right, bottom]: number[]) => x! < right! && y! < bottom!
export const PdfViewSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]).refine(ordered)
export type PdfView = z.infer<typeof PdfViewSchema>
export const BoxSchema = z.tuple([fraction, fraction, fraction, fraction]).refine(ordered)
/** [left, top, right, bottom] in unrotated visible-page UV. */
export type Box = z.infer<typeof BoxSchema>
const span = { start: offset, end: offset }
export type Span = { start: number; end: number }
export const SourceSpanSchema = z.strictObject({ absoluteStart: offset, absoluteEnd: offset })
  .refine(s => s.absoluteStart < s.absoluteEnd)
export type SourceSpan = z.infer<typeof SourceSpanSchema>
const context = z.string().max(64).refine(s => s.isWellFormed())
export const QuoteSchema = z.strictObject({
  ...span, exact: z.string().min(1).max(MAX_QUOTE).refine(s => !!s.trim() && s.isWellFormed()),
  prefix: context, suffix: context, textHash: digest,
}).refine(q => q.end - q.start === q.exact.length)
export type Quote = z.infer<typeof QuoteSchema>
export const FixedSchema = z.strictObject({
  kind: z.literal('page'), page, label: z.string().max(128).optional(),
  boxes: z.array(BoxSchema).max(MAX_BOXES), quote: QuoteSchema.optional(),
  items: z.array(offset).max(MAX_RUNS).optional(),
}).refine(p => p.quote ? p.boxes.length > 0 : p.items === undefined && p.boxes.length <= 1)
export type Fixed = z.infer<typeof FixedSchema>
export const FlowSchema = z.strictObject({
  kind: z.literal('flow'), unit: id, quote: QuoteSchema,
  source: SourceSpanSchema.optional(), cfi: z.string().max(512).optional(), line: z.int().positive().optional(),
})
export type Flow = z.infer<typeof FlowSchema>
export const AnchorSchema = RevSchema.extend({
  projectionId: id, parts: z.array(z.discriminatedUnion('kind', [FixedSchema, FlowSchema])).min(1).max(32),
}).refine(({ parts }) => {
  let boxes = 0, chars = 0
  const first = parts[0]!
  for (const p of parts) {
    if (p.kind !== first.kind) return false
    chars += p.quote?.exact.length ?? 0
    if (p.kind === 'page' && first.kind === 'page') {
      if ((!p.quote && parts.length !== 1) || p.page < first.page || p.page > first.page + 1) return false
      boxes += p.boxes.length
    }
  }
  return boxes <= MAX_BOXES && chars <= MAX_QUOTE
})
export type Anchor = z.infer<typeof AnchorSchema>
export const QualitySchema = z.enum(['text', 'suspect', 'no-text', 'ocr', 'failed'])
export const PageShardSchema = z.strictObject({
  page, view: PdfViewSchema, userUnit: z.number().positive().max(75_000), rotate: rotation,
  text: z.string().max(MAX_TEXT), textHash: digest, quality: QualitySchema,
  runs: z.array(z.strictObject({ ...span, item: offset, box: BoxSchema, dir: z.enum(['ltr', 'rtl', 'ttb']), eol: z.boolean(),
    /** Normalized interior UTF-16 boundaries, only requested when locating passages. */
    advances: z.array(fraction).max(MAX_TEXT).optional(),
    unreliable: z.literal(true).optional(), original: z.string().length(1).optional() })).max(MAX_RUNS),
}).refine(s => s.runs.every((r, i) => r.start < r.end && r.end <= s.text.length && (!r.eol || s.text[r.end] === '\n') &&
  (!r.advances || (r.advances.length === r.end - r.start - 1 && r.advances.every((x, i, a) => !i || x >= a[i - 1]!))) &&
  (i === 0 || (r.start >= s.runs[i - 1]!.end && r.item > s.runs[i - 1]!.item))))
export type PageShard = z.infer<typeof PageShardSchema>
export type Run = PageShard['runs'][number]
export const FlowShardSchema = z.strictObject({
  unit: id, line: z.int().positive(), absoluteStart: offset, text: z.string().max(16_384), textHash: digest,
})
/** Flow quotes address original decoded source including Markdown, not its visual rendering. */
export type FlowShard = z.infer<typeof FlowShardSchema>
export type Shard = PageShard | FlowShard
export const OutlineNodeSchema = z.strictObject({
  id, parent: id.optional(), title: z.string().min(1).max(512), first: UnitSchema,
  last: UnitSchema.optional(), inferred: z.boolean(),
}).refine(n => n.last === undefined || (typeof n.first === typeof n.last &&
  (typeof n.first !== 'number' || (typeof n.last === 'number' && n.first <= n.last))))
export type OutlineNode = z.infer<typeof OutlineNodeSchema>
export const PdfInfoSchema = z.strictObject({
  pageCount: page, labels: z.array(z.string().max(128)).max(MAX_PAGES).nullable(),
  outline: z.array(OutlineNodeSchema).max(4_096),
}).refine(info => !info.labels || info.labels.length === info.pageCount)
export type PdfInfo = z.infer<typeof PdfInfoSchema>
export const AnnotationSchema = z.strictObject({
  id, anchor: AnchorSchema, kind: z.enum(['highlight', 'note', 'term']), body: z.string().max(MAX_QUOTE).optional(),
  rev: offset, updatedAt: offset,
})
export type Annotation = z.infer<typeof AnnotationSchema>
export const ReadingPlaceSchema = RevSchema.extend({
  unit: UnitSchema, offset: offset.optional(), yFraction: fraction,
  zoom: z.union([z.literal('fit'), z.number().min(0.25).max(5)]), rotation, updatedAt: offset,
})
export type ReadingPlace = z.infer<typeof ReadingPlaceSchema>
export const AffineSchema = z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()])
/** [a,b,c,d,e,f] maps image (u,v) to page (au+cv+e,bu+dv+f). */
export type Affine = z.infer<typeof AffineSchema>
export const LoggedImageSchema = z.strictObject({
  assetId: id, attachmentId: id, width: z.int().positive().max(1600), height: z.int().positive().max(1600),
  mediaType: z.enum(['image/png', 'image/jpeg', 'image/webp']), bytes: z.int().positive().max(2 * 1024 * 1024), toPage: AffineSchema,
}).refine(i => i.width * i.height <= 2_000_000)
export type LoggedImage = z.infer<typeof LoggedImageSchema>
export const EvidenceSchema = z.strictObject({
  citationId: id, anchor: AnchorSchema, title: z.string().min(1).max(512), excerpt: z.string().max(MAX_QUOTE).optional(),
  image: LoggedImageSchema.optional(), origin: z.enum(['user', 'tool']),
})
export type Evidence = z.infer<typeof EvidenceSchema>
