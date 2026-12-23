window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.workspace-reader-src-model.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let zod = require("zod");

//#region ../reader/src/model.ts
const MAX_PAGES = 5e3;
const MAX_PDF_BYTES = 134217728;
const MAX_FLOW_BYTES = 16777216;
const MAX_TEXT = 262144;
const MAX_RUNS = 16384;
const MAX_BOXES = 128;
const MAX_QUOTE = 32e3;
const PDFJS_VERSION = "6.3.289";
const PDF_ASSET_VERSION = "cmaps-fonts-wasm-f12ee329a6bace00";
const PRIOR_PDF_PROJECTION = `pdfjs-${PDFJS_VERSION}/${PDF_ASSET_VERSION}/packed-strict-no-system-fonts/raw-eol-v1/fold-v1`;
const PDF_PROJECTION = `${PRIOR_PDF_PROJECTION}/signs-scan-v1`;
const offset = zod.z.int().nonnegative();
const id = zod.z.string().min(1).max(160);
const digest = zod.z.string().regex(/^[a-f0-9]{64}$/u);
const fraction = zod.z.number().min(0).max(1);
const rotation = zod.z.literal([
	0,
	90,
	180,
	270
]);
const page = zod.z.int().min(1).max(MAX_PAGES);
const UnitSchema = zod.z.union([page, id]);
const RevSchema = zod.z.strictObject({
	documentId: zod.z.uuid(),
	revision: digest,
	rendition: digest
});
const EditionSchema = RevSchema.extend({
	schema: zod.z.literal(2),
	title: zod.z.string().min(1).max(512),
	format: zod.z.enum([
		"pdf",
		"markdown",
		"text",
		"docx",
		"epub",
		"html"
	]),
	bytes: zod.z.int().positive().max(MAX_PDF_BYTES),
	importedAt: offset,
	layout: zod.z.enum(["fixed", "flow"]),
	pageCount: page.optional(),
	projectionId: id,
	outlineState: zod.z.enum([
		"pending",
		"embedded",
		"derived",
		"none"
	])
}).refine((e) => e.layout === "fixed" ? e.pageCount !== void 0 && (e.format === "pdf" || e.format === "docx") : e.pageCount === void 0 && e.bytes <= 16777216 && e.format !== "pdf" && e.format !== "docx");
const ordered = ([x, y, right, bottom]) => x < right && y < bottom;
const PdfViewSchema = zod.z.tuple([
	zod.z.number(),
	zod.z.number(),
	zod.z.number(),
	zod.z.number()
]).refine(ordered);
const BoxSchema = zod.z.tuple([
	fraction,
	fraction,
	fraction,
	fraction
]).refine(ordered);
const span = {
	start: offset,
	end: offset
};
const SourceSpanSchema = zod.z.strictObject({
	absoluteStart: offset,
	absoluteEnd: offset
}).refine((s) => s.absoluteStart < s.absoluteEnd);
const context = zod.z.string().max(64).refine((s) => s.isWellFormed());
const QuoteSchema = zod.z.strictObject({
	...span,
	exact: zod.z.string().min(1).max(MAX_QUOTE).refine((s) => !!s.trim() && s.isWellFormed()),
	prefix: context,
	suffix: context,
	textHash: digest
}).refine((q) => q.end - q.start === q.exact.length);
const FixedSchema = zod.z.strictObject({
	kind: zod.z.literal("page"),
	page,
	label: zod.z.string().max(128).optional(),
	boxes: zod.z.array(BoxSchema).max(128),
	quote: QuoteSchema.optional(),
	items: zod.z.array(offset).max(MAX_RUNS).optional()
}).refine((p) => p.quote ? p.boxes.length > 0 : p.items === void 0 && p.boxes.length <= 1);
const FlowSchema = zod.z.strictObject({
	kind: zod.z.literal("flow"),
	unit: id,
	quote: QuoteSchema,
	source: SourceSpanSchema.optional(),
	cfi: zod.z.string().max(512).optional(),
	line: zod.z.int().positive().optional()
});
const AnchorSchema = RevSchema.extend({
	projectionId: id,
	parts: zod.z.array(zod.z.discriminatedUnion("kind", [FixedSchema, FlowSchema])).min(1).max(32)
}).refine(({ parts }) => {
	let boxes = 0, chars = 0;
	const first = parts[0];
	for (const p of parts) {
		if (p.kind !== first.kind) return false;
		chars += p.quote?.exact.length ?? 0;
		if (p.kind === "page" && first.kind === "page") {
			if (!p.quote && parts.length !== 1 || p.page < first.page || p.page > first.page + 1) return false;
			boxes += p.boxes.length;
		}
	}
	return boxes <= 128 && chars <= 32e3;
});
const QualitySchema = zod.z.enum([
	"text",
	"suspect",
	"no-text",
	"ocr",
	"failed"
]);
const PageShardSchema = zod.z.strictObject({
	page,
	view: PdfViewSchema,
	userUnit: zod.z.number().positive().max(75e3),
	rotate: rotation,
	text: zod.z.string().max(MAX_TEXT),
	textHash: digest,
	quality: QualitySchema,
	runs: zod.z.array(zod.z.strictObject({
		...span,
		item: offset,
		box: BoxSchema,
		dir: zod.z.enum([
			"ltr",
			"rtl",
			"ttb"
		]),
		eol: zod.z.boolean(),
		advances: zod.z.array(fraction).max(MAX_TEXT).optional(),
		unreliable: zod.z.literal(true).optional(),
		original: zod.z.string().length(1).optional()
	})).max(MAX_RUNS)
}).refine((s) => s.runs.every((r, i) => r.start < r.end && r.end <= s.text.length && (!r.eol || s.text[r.end] === "\n") && (!r.advances || r.advances.length === r.end - r.start - 1 && r.advances.every((x, i, a) => !i || x >= a[i - 1])) && (i === 0 || r.start >= s.runs[i - 1].end && r.item > s.runs[i - 1].item)));
const FlowShardSchema = zod.z.strictObject({
	unit: id,
	line: zod.z.int().positive(),
	absoluteStart: offset,
	text: zod.z.string().max(16384),
	textHash: digest
});
const OutlineNodeSchema = zod.z.strictObject({
	id,
	parent: id.optional(),
	title: zod.z.string().min(1).max(512),
	first: UnitSchema,
	last: UnitSchema.optional(),
	inferred: zod.z.boolean()
}).refine((n) => n.last === void 0 || typeof n.first === typeof n.last && (typeof n.first !== "number" || typeof n.last === "number" && n.first <= n.last));
const PdfInfoSchema = zod.z.strictObject({
	pageCount: page,
	labels: zod.z.array(zod.z.string().max(128)).max(MAX_PAGES).nullable(),
	outline: zod.z.array(OutlineNodeSchema).max(4096)
}).refine((info) => !info.labels || info.labels.length === info.pageCount);
const AnnotationSchema = zod.z.strictObject({
	id,
	anchor: AnchorSchema,
	kind: zod.z.enum([
		"highlight",
		"note",
		"term"
	]),
	body: zod.z.string().max(MAX_QUOTE).optional(),
	rev: offset,
	updatedAt: offset
});
const ReadingPlaceSchema = RevSchema.extend({
	unit: UnitSchema,
	offset: offset.optional(),
	yFraction: fraction,
	zoom: zod.z.union([zod.z.literal("fit"), zod.z.number().min(.25).max(5)]),
	rotation,
	updatedAt: offset
});
const AffineSchema = zod.z.tuple([
	zod.z.number(),
	zod.z.number(),
	zod.z.number(),
	zod.z.number(),
	zod.z.number(),
	zod.z.number()
]);
const LoggedImageSchema = zod.z.strictObject({
	assetId: id,
	attachmentId: id,
	width: zod.z.int().positive().max(1600),
	height: zod.z.int().positive().max(1600),
	mediaType: zod.z.enum([
		"image/png",
		"image/jpeg",
		"image/webp"
	]),
	bytes: zod.z.int().positive().max(2097152),
	toPage: AffineSchema
}).refine((i) => i.width * i.height <= 2e6);
const EvidenceSchema = zod.z.strictObject({
	citationId: id,
	anchor: AnchorSchema,
	title: zod.z.string().min(1).max(512),
	excerpt: zod.z.string().max(MAX_QUOTE).optional(),
	image: LoggedImageSchema.optional(),
	origin: zod.z.enum(["user", "tool"])
});

//#endregion
Object.defineProperty(exports, 'AnchorSchema', {
  enumerable: true,
  get: function () {
    return AnchorSchema;
  }
});
Object.defineProperty(exports, 'AnnotationSchema', {
  enumerable: true,
  get: function () {
    return AnnotationSchema;
  }
});
Object.defineProperty(exports, 'BoxSchema', {
  enumerable: true,
  get: function () {
    return BoxSchema;
  }
});
Object.defineProperty(exports, 'EditionSchema', {
  enumerable: true,
  get: function () {
    return EditionSchema;
  }
});
Object.defineProperty(exports, 'MAX_FLOW_BYTES', {
  enumerable: true,
  get: function () {
    return MAX_FLOW_BYTES;
  }
});
Object.defineProperty(exports, 'MAX_PAGES', {
  enumerable: true,
  get: function () {
    return MAX_PAGES;
  }
});
Object.defineProperty(exports, 'MAX_PDF_BYTES', {
  enumerable: true,
  get: function () {
    return MAX_PDF_BYTES;
  }
});
Object.defineProperty(exports, 'MAX_RUNS', {
  enumerable: true,
  get: function () {
    return MAX_RUNS;
  }
});
Object.defineProperty(exports, 'MAX_TEXT', {
  enumerable: true,
  get: function () {
    return MAX_TEXT;
  }
});
Object.defineProperty(exports, 'OutlineNodeSchema', {
  enumerable: true,
  get: function () {
    return OutlineNodeSchema;
  }
});
Object.defineProperty(exports, 'PDFJS_VERSION', {
  enumerable: true,
  get: function () {
    return PDFJS_VERSION;
  }
});
Object.defineProperty(exports, 'PDF_ASSET_VERSION', {
  enumerable: true,
  get: function () {
    return PDF_ASSET_VERSION;
  }
});
Object.defineProperty(exports, 'PDF_PROJECTION', {
  enumerable: true,
  get: function () {
    return PDF_PROJECTION;
  }
});
Object.defineProperty(exports, 'PRIOR_PDF_PROJECTION', {
  enumerable: true,
  get: function () {
    return PRIOR_PDF_PROJECTION;
  }
});
Object.defineProperty(exports, 'PageShardSchema', {
  enumerable: true,
  get: function () {
    return PageShardSchema;
  }
});
Object.defineProperty(exports, 'PdfInfoSchema', {
  enumerable: true,
  get: function () {
    return PdfInfoSchema;
  }
});
Object.defineProperty(exports, 'QualitySchema', {
  enumerable: true,
  get: function () {
    return QualitySchema;
  }
});
Object.defineProperty(exports, 'ReadingPlaceSchema', {
  enumerable: true,
  get: function () {
    return ReadingPlaceSchema;
  }
});
Object.defineProperty(exports, 'UnitSchema', {
  enumerable: true,
  get: function () {
    return UnitSchema;
  }
});
return module.exports; } });
