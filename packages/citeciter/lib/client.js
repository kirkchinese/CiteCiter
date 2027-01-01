window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-ids.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let zod = require("zod");

const PACKAGE = "@kirkchinese/dsh-citeciter";
const SERVICE = "citeciter";
const sessionIdSchema = zod.z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u);

Object.defineProperty(exports, 'PACKAGE', {
  enumerable: true,
  get: function () {
    return PACKAGE;
  }
});
Object.defineProperty(exports, 'SERVICE', {
  enumerable: true,
  get: function () {
    return SERVICE;
  }
});
Object.defineProperty(exports, 'sessionIdSchema', {
  enumerable: true,
  get: function () {
    return sessionIdSchema;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-code.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

const count = zod.z.int().nonnegative();
const line = zod.z.int().positive();
const path = zod.z.string().min(1).max(4096);
const fileKey = zod.z.string().regex(/^f\d{1,4}$/u);
const hunkId = zod.z.string().regex(/^h\d{1,4}$/u);
const omitted = zod.z.enum([
	"binary",
	"oversized",
	"secret",
	"private",
	"link",
	"special",
	"missing",
	"protected",
	"generated",
	"unselected",
	"limit",
	"unavailable"
]);
const home = zod.z.string().min(1).max(4096).optional();
const requested = zod.z.discriminatedUnion("kind", [
	zod.z.strictObject({
		kind: zod.z.literal("turn"),
		seq: count
	}),
	zod.z.strictObject({ kind: zod.z.literal("uncommitted") }),
	zod.z.strictObject({ kind: zod.z.literal("commit") })
]);
const origin = zod.z.discriminatedUnion("kind", [
	zod.z.strictObject({
		kind: zod.z.literal("turn"),
		turn: line,
		seq: count,
		rebuilt: zod.z.literal(true).optional()
	}),
	zod.z.strictObject({ kind: zod.z.literal("uncommitted") }),
	zod.z.strictObject({
		kind: zod.z.literal("commit"),
		commit: zod.z.string().max(64),
		subject: zod.z.string().max(300)
	})
]);
const changesInput = zod.z.strictObject({
	sourceId: require_ids.sessionIdSchema,
	origin: requested
});
const changedFile = zod.z.strictObject({
	index: count,
	path,
	added: count,
	deleted: count,
	omitted: omitted.optional(),
	line: line.optional()
});
const changes = zod.z.discriminatedUnion("state", [zod.z.strictObject({
	state: zod.z.literal("ready"),
	origin,
	model: zod.z.strictObject({
		provider: zod.z.string(),
		model: zod.z.string()
	}).optional(),
	files: zod.z.array(changedFile).max(500),
	home,
	total: count,
	added: count,
	deleted: count
}), zod.z.strictObject({ state: zod.z.literal("gone") })]);
const explainResult = zod.z.discriminatedUnion("accepted", [zod.z.strictObject({
	accepted: zod.z.literal(true),
	topicId: require_ids.sessionIdSchema
}), zod.z.strictObject({
	accepted: zod.z.literal(false),
	topicId: require_ids.sessionIdSchema.optional(),
	reason: zod.z.enum([
		"gone",
		"changed",
		"nothing",
		"model-unavailable",
		"failed"
	]),
	omitted: omitted.optional()
})]);
const hunk = zod.z.strictObject({
	id: hunkId,
	old: zod.z.tuple([count, count]),
	new: zod.z.tuple([count, count])
});
const codeFile = zod.z.strictObject({
	key: fileKey,
	path,
	status: zod.z.enum([
		"added",
		"modified",
		"deleted",
		"renamed",
		"unchanged"
	]),
	from: path.optional(),
	added: count,
	deleted: count,
	lang: zod.z.string().max(40),
	body: zod.z.enum([
		"full",
		"hunks",
		"none"
	]),
	omitted: omitted.optional(),
	line: line.optional(),
	hunks: zod.z.array(hunk).max(2e3)
});
const material = zod.z.strictObject({
	id: zod.z.uuid(),
	origin,
	files: zod.z.array(codeFile).max(600),
	home,
	folders: zod.z.array(path).max(16).optional(),
	total: count,
	added: count,
	deleted: count
});
const codeRow = zod.z.strictObject({
	kind: zod.z.enum([
		"context",
		"add",
		"remove"
	]),
	old: line.optional(),
	new: line.optional(),
	text: zod.z.string().max(2e4),
	tokens: zod.z.array(count).max(8192).optional(),
	marks: zod.z.array(zod.z.tuple([count, count])).max(64).optional()
});
const fileBody = zod.z.strictObject({
	file: fileKey,
	rows: zod.z.array(codeRow).max(4e4)
});
const CODE_SCHEMAS = {
	CodeChangesInput: changesInput,
	CodeChanges: changes,
	CodeExplainInput: changesInput.extend({
		requestId: zod.z.uuid(),
		title: zod.z.string().trim().min(1).max(200).optional(),
		files: zod.z.array(count).min(1).max(500).optional(),
		rebuilt: zod.z.boolean().optional()
	}),
	CodeExplainResult: explainResult,
	CodeFileInput: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		file: fileKey
	}),
	CodeFileBody: fileBody
};
const CODE_METHODS = {
	codeChanges: {
		mode: "unary",
		input: "CodeChangesInput",
		result: "CodeChanges"
	},
	explainChanges: {
		mode: "unary",
		input: "CodeExplainInput",
		result: "CodeExplainResult"
	},
	codeFile: {
		mode: "unary",
		input: "CodeFileInput",
		result: "CodeFileBody"
	}
};
const codeMaterialSchema = material;
const codeOriginSchema = origin;
const CHANGES_CONFIRM = {
	files: 12,
	lines: 800
};
const CHANGES_LIMIT = {
	files: 40,
	lines: 1500
};
function preselect(files) {
	const open = files.filter((file) => file.omitted === void 0);
	const picked = [];
	let used = 0;
	for (const file of open) {
		const lines = file.added + file.deleted;
		if (picked.length < CHANGES_LIMIT.files && used + lines <= CHANGES_LIMIT.lines) {
			picked.push(file.index);
			used += lines;
		}
	}
	return picked.length || !open.length ? picked : [open[0].index];
}
const absolute = /^(?:[a-z]:)?\//iu;
function pathView(paths, home) {
	const tilde = (path) => home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path;
	if (!paths.length || !paths.every((path) => absolute.test(path))) return { short: (path) => absolute.test(path) ? tilde(path) : path };
	let common = paths[0].split("/").slice(0, -1);
	for (const path of paths) {
		const parts = path.split("/");
		let i = 0;
		while (i < common.length && i < parts.length - 1 && common[i] === parts[i]) i++;
		common = common.slice(0, i);
	}
	if (common.length < 2 || common.length === 2 && common[0] === "" && common[1] === "") return { short: tilde };
	const base = common.join("/");
	return {
		base: tilde(base),
		short: (path) => path.startsWith(`${base}/`) ? path.slice(base.length + 1) : tilde(path)
	};
}
const CODE_TOOL = "code_lecture";

Object.defineProperty(exports, 'CHANGES_CONFIRM', {
  enumerable: true,
  get: function () {
    return CHANGES_CONFIRM;
  }
});
Object.defineProperty(exports, 'CHANGES_LIMIT', {
  enumerable: true,
  get: function () {
    return CHANGES_LIMIT;
  }
});
Object.defineProperty(exports, 'CODE_METHODS', {
  enumerable: true,
  get: function () {
    return CODE_METHODS;
  }
});
Object.defineProperty(exports, 'CODE_SCHEMAS', {
  enumerable: true,
  get: function () {
    return CODE_SCHEMAS;
  }
});
Object.defineProperty(exports, 'CODE_TOOL', {
  enumerable: true,
  get: function () {
    return CODE_TOOL;
  }
});
Object.defineProperty(exports, 'codeMaterialSchema', {
  enumerable: true,
  get: function () {
    return codeMaterialSchema;
  }
});
Object.defineProperty(exports, 'codeOriginSchema', {
  enumerable: true,
  get: function () {
    return codeOriginSchema;
  }
});
Object.defineProperty(exports, 'codeRow', {
  enumerable: true,
  get: function () {
    return codeRow;
  }
});
Object.defineProperty(exports, 'pathView', {
  enumerable: true,
  get: function () {
    return pathView;
  }
});
Object.defineProperty(exports, 'preselect', {
  enumerable: true,
  get: function () {
    return preselect;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.workspace-reader-src-model.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let zod = require("zod");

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
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.workspace-reader-src-search.js", deps: ["./client.shared-ids.js","./client.workspace-reader-src-model.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
const require_model = require('./client.workspace-reader-src-model.js');
let zod = require("zod");

const scope = zod.z.union([
	zod.z.strictObject({
		first: zod.z.int().positive(),
		last: zod.z.int().positive().optional()
	}).refine((s) => s.first <= (s.last ?? s.first)),
	zod.z.strictObject({ section: zod.z.string().min(1).max(160) }),
	zod.z.strictObject({ unit: zod.z.string().min(1).max(160) })
]);
const QuerySchema = zod.z.strictObject({
	query: zod.z.string().min(1).max(160).refine((s) => s.isWellFormed() && !!s.trim()),
	within: scope.optional(),
	mode: zod.z.enum(["literal", "terms"]).optional(),
	limit: zod.z.int().min(1).max(10).optional()
});
const offset$1 = zod.z.int().nonnegative();
const LexiconSchema = zod.z.strictObject({
	version: zod.z.literal(1),
	unit: require_model.UnitSchema,
	textHash: zod.z.string().regex(/^[0-9a-f]{64}$/u),
	quality: require_model.QualitySchema,
	folded: zod.z.string().max(require_model.MAX_TEXT * 3),
	groups: zod.z.array(zod.z.strictObject({
		start: offset$1,
		end: offset$1,
		length: offset$1,
		terms: zod.z.array(zod.z.tuple([
			zod.z.string().min(1).max(320),
			zod.z.int().positive(),
			offset$1
		])).max(4096)
	})).max(2048)
});

const UPLOAD_CHUNK = 262144;
const BYTE_WINDOW = 1048576;
const READER_HANDLE_GONE = "Reader handle unavailable";
const id = zod.z.uuid();
const digest = zod.z.string().regex(/^[a-f0-9]{64}$/u);
const offset = zod.z.int().nonnegative();
const title = zod.z.string().trim().min(1).max(200);
const base64 = zod.z.string().max(4 * Math.ceil(2097152 / 3)).base64();
const format = zod.z.enum([
	"pdf",
	"markdown",
	"text"
]);
const handle = zod.z.strictObject({ handle: id });
const document = zod.z.strictObject({
	documentId: id,
	revision: digest
});
const documentPointerSchema = document.extend({ title });
const upload = zod.z.strictObject({ uploadId: id });
const span = zod.z.strictObject({
	start: offset,
	end: offset
});
const progress = zod.z.strictObject({
	indexed: offset,
	noText: offset,
	failed: offset,
	pending: offset,
	total: offset
});
const readerFolder = zod.z.string().trim().min(1).max(255).regex(/^[^\\/:\u0000-\u001f]+$/u);
const row = zod.z.strictObject({
	edition: require_model.EditionSchema,
	progress,
	folder: readerFolder.optional(),
	readAt: offset.optional(),
	page: zod.z.int().positive().optional(),
	cover: zod.z.literal(true).optional(),
	indexing: zod.z.literal(true).optional()
});
const entry = row.extend({
	handle: id,
	transient: zod.z.boolean(),
	place: require_model.ReadingPlaceSchema.optional(),
	notes: zod.z.array(require_model.AnnotationSchema)
});
const hit = zod.z.strictObject({
	unit: require_model.UnitSchema,
	match: span,
	snippet: span,
	quality: require_model.QualitySchema,
	text: zod.z.string().max(320),
	anchor: require_model.AnchorSchema.optional()
});
const citationId = zod.z.string().regex(/^C[a-zA-Z0-9_-]{1,64}$/u);
const readerCitationSchema = zod.z.strictObject({
	citationId,
	title,
	anchor: require_model.AnchorSchema
});
const documentEvidenceSchema = zod.z.strictObject({
	kind: zod.z.literal("document"),
	selectionId: id,
	intent: zod.z.enum(["ask", "quote"]),
	label: zod.z.string().max(200).optional()
});
const receiptLink = zod.z.strictObject({
	citationId: zod.z.string().regex(/^C[A-Za-z0-9_-]{16}$/u),
	hash: digest
});
const toolPlace = zod.z.strictObject({
	title,
	anchor: require_model.AnchorSchema
});
const readerCitationsMetaSchema = zod.z.strictObject({
	kind: zod.z.literal("reader-citations"),
	links: zod.z.array(receiptLink).max(10),
	place: toolPlace.optional()
});
const readerOpenMetaSchema = zod.z.strictObject({
	kind: zod.z.literal("reader-open"),
	link: receiptLink.optional(),
	doc: zod.z.string().regex(/^D[a-f0-9]{8}$/u).optional(),
	documentId: id,
	revision: digest,
	title,
	format: require_model.EditionSchema.shape.format,
	page: zod.z.int().positive().optional(),
	anchor: require_model.AnchorSchema.optional()
});
const READER_SCHEMAS = {
	ReaderEmpty: zod.z.strictObject({}),
	ReaderAck: zod.z.strictObject({ ok: zod.z.literal(true) }),
	ReaderBinary: zod.z.instanceof(Uint8Array),
	ReaderHandle: handle,
	ReaderLibraryFrame: zod.z.discriminatedUnion("type", [
		zod.z.strictObject({
			type: zod.z.literal("baseline"),
			documents: zod.z.array(row)
		}),
		zod.z.strictObject({
			type: zod.z.literal("upsert"),
			document: row
		}),
		document.extend({ type: zod.z.literal("remove") })
	]),
	ReaderBegin: zod.z.strictObject({
		name: title,
		size: zod.z.int().positive().max(require_model.MAX_PDF_BYTES),
		format,
		requestId: id
	}),
	ReaderUpload: upload,
	ReaderUploadState: upload.extend({
		nextByte: offset,
		maxChunk: zod.z.int().positive().max(UPLOAD_CHUNK)
	}),
	ReaderPut: upload.extend({
		offset,
		base64: zod.z.string().min(1).max(4 * Math.ceil(UPLOAD_CHUNK / 3)).base64()
	}),
	ReaderEdition: require_model.EditionSchema,
	ReaderOpen: zod.z.union([document.extend({ sourceId: require_ids.sessionIdSchema }), zod.z.strictObject({
		sourceId: require_ids.sessionIdSchema,
		path: zod.z.string().min(1).max(32768)
	})]),
	ReaderEntry: entry,
	ReaderDelete: document.extend({ confirm: id }),
	ReaderBytes: handle.extend({
		offset,
		length: zod.z.int().positive().max(BYTE_WINDOW)
	}),
	ReaderAsset: zod.z.union([zod.z.strictObject({
		kind: zod.z.enum([
			"cmaps",
			"standard_fonts",
			"wasm"
		]),
		filename: zod.z.string().max(128).regex(/^[A-Za-z0-9_-]+\.(?:bcmap|ttf|pfb|js|wasm)$/u)
	}), zod.z.strictObject({
		kind: zod.z.literal("worker"),
		filename: zod.z.literal("pdf.worker.min.mjs")
	})]),
	ReaderOutline: zod.z.strictObject({
		labels: zod.z.array(zod.z.string().max(128)).nullable(),
		outline: zod.z.array(require_model.OutlineNodeSchema)
	}),
	ReaderQuery: handle.extend({
		query: QuerySchema,
		cursor: zod.z.string().max(128).optional()
	}),
	ReaderResults: zod.z.strictObject({
		items: zod.z.array(hit).max(10),
		partial: zod.z.boolean(),
		coverage: progress,
		next: zod.z.string().max(128).optional()
	}),
	ReaderPlace: handle.extend({
		place: require_model.ReadingPlaceSchema,
		seq: offset
	}),
	ReaderSelection: handle.extend({
		anchor: require_model.AnchorSchema,
		png: base64.optional()
	}),
	ReaderValidated: zod.z.strictObject({
		selectionId: id,
		anchor: require_model.AnchorSchema,
		title,
		excerpt: zod.z.string().max(32e3)
	}),
	ReaderNote: handle.extend({
		expectedRev: offset,
		id,
		note: require_model.AnnotationSchema.nullable()
	}),
	ReaderNotes: zod.z.strictObject({ notes: zod.z.array(require_model.AnnotationSchema) }),
	ReaderCitations: zod.z.union([zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		messageId: zod.z.string().min(1).max(200)
	}), zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		citationIds: zod.z.array(citationId).min(1).max(10)
	})]),
	ReaderLinks: zod.z.strictObject({ citations: zod.z.array(readerCitationSchema.extend({ linked: zod.z.literal(true).optional() })).max(24) }),
	ReaderJob: zod.z.discriminatedUnion("type", [
		zod.z.strictObject({ type: zod.z.literal("ready") }),
		zod.z.strictObject({
			type: zod.z.literal("crop"),
			jobId: id,
			page: zod.z.int().positive(),
			box: require_model.BoxSchema,
			detail: zod.z.enum([
				"overview",
				"detail",
				"paper"
			])
		}),
		zod.z.strictObject({ type: zod.z.literal("deleted") })
	]),
	ReaderCrop: handle.extend({
		jobId: id,
		png: base64.nullable()
	}),
	ReaderDocument: document,
	ReaderCoverPut: document.extend({ base64: zod.z.string().min(1).max(4 * Math.ceil(262144 / 3)).base64() })
};
const READER_METHODS = {
	library: {
		mode: "stream",
		input: "ReaderEmpty",
		result: "ReaderLibraryFrame"
	},
	importBegin: {
		mode: "unary",
		input: "ReaderBegin",
		result: "ReaderUploadState"
	},
	importPut: {
		mode: "unary",
		input: "ReaderPut",
		result: "ReaderUploadState"
	},
	importFinish: {
		mode: "unary",
		input: "ReaderUpload",
		result: "ReaderEdition"
	},
	importCancel: {
		mode: "unary",
		input: "ReaderUpload",
		result: "ReaderAck"
	},
	readerOpen: {
		mode: "unary",
		input: "ReaderOpen",
		result: "ReaderEntry"
	},
	readerSave: {
		mode: "unary",
		input: "ReaderHandle",
		result: "ReaderEntry"
	},
	readerDelete: {
		mode: "unary",
		input: "ReaderDelete",
		result: "ReaderAck"
	},
	readerBytes: {
		mode: "unary",
		input: "ReaderBytes",
		result: "ReaderBinary",
		bytes: true
	},
	readerAsset: {
		mode: "unary",
		input: "ReaderAsset",
		result: "ReaderBinary",
		bytes: true
	},
	readerOutline: {
		mode: "unary",
		input: "ReaderHandle",
		result: "ReaderOutline"
	},
	readerFind: {
		mode: "unary",
		input: "ReaderQuery",
		result: "ReaderResults"
	},
	readerValidate: {
		mode: "unary",
		input: "ReaderSelection",
		result: "ReaderValidated"
	},
	readerPlace: {
		mode: "unary",
		input: "ReaderPlace",
		result: "ReaderAck"
	},
	readerNote: {
		mode: "unary",
		input: "ReaderNote",
		result: "ReaderNotes"
	},
	readerCitations: {
		mode: "unary",
		input: "ReaderCitations",
		result: "ReaderLinks"
	},
	readerFollow: {
		mode: "stream",
		input: "ReaderHandle",
		result: "ReaderJob"
	},
	readerCrop: {
		mode: "unary",
		input: "ReaderCrop",
		result: "ReaderAck"
	},
	readerClose: {
		mode: "unary",
		input: "ReaderHandle",
		result: "ReaderAck"
	},
	readerCover: {
		mode: "unary",
		input: "ReaderDocument",
		result: "ReaderBinary",
		bytes: true
	},
	readerCoverPut: {
		mode: "unary",
		input: "ReaderCoverPut",
		result: "ReaderAck"
	}
};
function readerFormat(name) {
	if (/\.pdf$/iu.test(name)) return "pdf";
	if (/\.md$|\.markdown$/iu.test(name)) return "markdown";
	if (/\.txt$/iu.test(name)) return "text";
}

Object.defineProperty(exports, 'BYTE_WINDOW', {
  enumerable: true,
  get: function () {
    return BYTE_WINDOW;
  }
});
Object.defineProperty(exports, 'READER_HANDLE_GONE', {
  enumerable: true,
  get: function () {
    return READER_HANDLE_GONE;
  }
});
Object.defineProperty(exports, 'READER_METHODS', {
  enumerable: true,
  get: function () {
    return READER_METHODS;
  }
});
Object.defineProperty(exports, 'READER_SCHEMAS', {
  enumerable: true,
  get: function () {
    return READER_SCHEMAS;
  }
});
Object.defineProperty(exports, 'documentEvidenceSchema', {
  enumerable: true,
  get: function () {
    return documentEvidenceSchema;
  }
});
Object.defineProperty(exports, 'documentPointerSchema', {
  enumerable: true,
  get: function () {
    return documentPointerSchema;
  }
});
Object.defineProperty(exports, 'readerFormat', {
  enumerable: true,
  get: function () {
    return readerFormat;
  }
});
Object.defineProperty(exports, 'readerOpenMetaSchema', {
  enumerable: true,
  get: function () {
    return readerOpenMetaSchema;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-teacher.js", deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-reader-src-search.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
const require_code = require('./client.shared-code.js');
const require_reader = require('./client.workspace-reader-src-search.js');
let zod = require("zod");

const MARKER_LIMIT = 6;
const id = zod.z.string().regex(/^[a-f0-9]{16}$/u);
const marker = zod.z.strictObject({
	id,
	reason: zod.z.enum([
		"recovered",
		"revised",
		"corrected",
		"interface"
	]),
	subject: zod.z.string().max(512),
	seqs: zod.z.array(zod.z.int().nonnegative()).min(2).max(4),
	quote: zod.z.string().min(1).max(2048)
});
const teacherEvidenceSchema = zod.z.strictObject({
	kind: zod.z.literal("teacher"),
	markerId: id
});
const TEACHER_SCHEMAS = {
	TeacherInput: zod.z.strictObject({ sourceId: require_ids.sessionIdSchema }),
	TeacherFrame: zod.z.discriminatedUnion("type", [
		zod.z.strictObject({
			type: zod.z.literal("baseline"),
			markers: zod.z.array(marker).max(6)
		}),
		zod.z.strictObject({
			type: zod.z.literal("upsert"),
			marker
		}),
		zod.z.strictObject({
			type: zod.z.literal("remove"),
			id
		})
	])
};
const TEACHER_METHODS = { teacher: {
	mode: "stream",
	input: "TeacherInput",
	result: "TeacherFrame"
} };

const titleSchema = zod.z.string().max(500);
const titleSourceSchema = zod.z.enum([
	"excerpt",
	"provider",
	"user"
]);
const topicFacts = {
	usedAt: zod.z.number().int().nonnegative().optional(),
	tokens: zod.z.number().int().nonnegative().optional(),
	turns: zod.z.number().int().nonnegative().optional(),
	quote: zod.z.object({
		excerpt: zod.z.string().max(200),
		messageId: zod.z.string().min(1).max(200).optional(),
		seq: zod.z.number().int().nonnegative().optional()
	}).optional(),
	lecture: zod.z.object({
		scenes: zod.z.number().int().nonnegative(),
		beats: zod.z.number().int().nonnegative()
	}).optional(),
	standalone: zod.z.literal(true).optional()
};
const topicSummarySchema = zod.z.object({
	topicId: require_ids.sessionIdSchema,
	sourceId: require_ids.sessionIdSchema,
	title: titleSchema,
	titleSource: titleSourceSchema,
	archived: zod.z.boolean(),
	deletionPending: zod.z.literal(true).optional(),
	createdAt: zod.z.number().int().nonnegative(),
	updatedAt: zod.z.number().int().nonnegative(),
	running: zod.z.boolean(),
	attention: zod.z.boolean(),
	modelSelectionRequired: zod.z.boolean().optional(),
	code: require_code.codeOriginSchema.optional(),
	document: zod.z.object({
		documentId: zod.z.string().min(1).max(200),
		title: titleSchema,
		revision: zod.z.string().regex(/^[a-f0-9]{64}$/u).optional()
	}).optional(),
	...topicFacts
});
const topicsInputSchema = zod.z.object({
	sourceId: require_ids.sessionIdSchema.optional(),
	includeArchived: zod.z.boolean()
});
const topicsFrameSchema = zod.z.discriminatedUnion("type", [
	zod.z.object({
		type: zod.z.literal("baseline"),
		topics: zod.z.array(topicSummarySchema),
		activeTopicId: require_ids.sessionIdSchema.nullable()
	}),
	zod.z.object({
		type: zod.z.literal("upsert"),
		topic: topicSummarySchema
	}),
	zod.z.object({
		type: zod.z.literal("remove"),
		topicId: require_ids.sessionIdSchema
	}),
	zod.z.object({
		type: zod.z.literal("active"),
		topicId: require_ids.sessionIdSchema.nullable()
	})
]);
const chatEvidenceSchema = zod.z.object({
	kind: zod.z.literal("chat"),
	text: zod.z.string().min(1).max(2e4),
	messageId: zod.z.string().min(1).max(200).optional(),
	own: zod.z.literal(true).optional()
});
const evidenceInputSchema = zod.z.discriminatedUnion("kind", [
	chatEvidenceSchema,
	require_reader.documentEvidenceSchema,
	teacherEvidenceSchema
]);
const prepareInputSchema = zod.z.object({
	sourceId: require_ids.sessionIdSchema,
	target: zod.z.union([
		zod.z.literal("active"),
		zod.z.literal("new"),
		zod.z.object({ topicId: require_ids.sessionIdSchema })
	]),
	blankCandidate: require_ids.sessionIdSchema.optional(),
	standalone: zod.z.literal(true).optional(),
	document: require_reader.documentPointerSchema.optional(),
	evidence: evidenceInputSchema.optional(),
	title: titleSchema.optional()
});
const prepareResultSchema = zod.z.object({
	topicId: require_ids.sessionIdSchema,
	created: zod.z.boolean(),
	evidenceId: zod.z.string().min(1).max(200).optional(),
	draft: zod.z.object({
		quote: zod.z.string().min(1).max(2e4),
		summary: zod.z.string().max(500).optional()
	}).optional()
});
const topicInputSchema = zod.z.object({ topicId: require_ids.sessionIdSchema });
const attachFrameSchema = zod.z.discriminatedUnion("type", [zod.z.object({
	type: zod.z.literal("ready"),
	topicId: require_ids.sessionIdSchema,
	restored: zod.z.boolean()
}), zod.z.object({
	type: zod.z.literal("state"),
	residency: zod.z.enum(["resident", "running"])
})]);
const presetIdSchema = zod.z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/u);
const deliverInputSchema = zod.z.object({
	topicId: require_ids.sessionIdSchema,
	preset: presetIdSchema.optional(),
	prompt: zod.z.string().min(1).max(2e3).optional(),
	evidenceId: zod.z.string().min(1).max(200).optional(),
	text: zod.z.string().min(1).max(2e4).optional()
});
const deliverResultSchema = zod.z.discriminatedUnion("accepted", [zod.z.object({
	accepted: zod.z.literal(true),
	requestId: zod.z.string().min(1).max(200)
}), zod.z.object({
	accepted: zod.z.literal(false),
	reason: zod.z.enum([
		"running",
		"unavailable",
		"unknown-preset"
	])
})]);
const renameInputSchema = zod.z.object({
	topicId: require_ids.sessionIdSchema,
	title: titleSchema.regex(/\S/u)
});
const archiveInputSchema = zod.z.object({
	topicId: require_ids.sessionIdSchema,
	archived: zod.z.boolean()
});
const topicResultSchema = zod.z.object({ topic: topicSummarySchema });
const deleteInputSchema = zod.z.object({
	topicId: require_ids.sessionIdSchema,
	confirm: require_ids.sessionIdSchema
});
const deleteResultSchema = zod.z.discriminatedUnion("deleted", [zod.z.object({ deleted: zod.z.literal(true) }), zod.z.object({
	deleted: zod.z.literal(false),
	state: zod.z.enum(["intact", "pending"])
})]);

const HOME_TAB_KIND = "citeciter";
const TOPIC_TAB_KIND = "citeciter-topic";
const DOC_TAB_KIND = "citeciter-doc";
const RESOURCE_PROTOCOL = "citeciter";
const TOPIC_PREFIX = `dsh-resource://${RESOURCE_PROTOCOL}/topic/`;
function topicAddress(topicId) {
	return `${TOPIC_PREFIX}${encodeURIComponent(topicId)}`;
}
function parseTopicAddress(address) {
	if (!address.startsWith(TOPIC_PREFIX)) return void 0;
	const encoded = address.slice(TOPIC_PREFIX.length);
	if (encoded === "" || /[/?#]/u.test(encoded)) return void 0;
	let decoded;
	try {
		decoded = decodeURIComponent(encoded);
	} catch (_malformedEscape) {
		return;
	}
	return require_ids.sessionIdSchema.safeParse(decoded).success ? decoded : void 0;
}
const TOPIC_ADDRESS_PATTERN = `${TOPIC_PREFIX}**`;

Object.defineProperty(exports, 'DOC_TAB_KIND', {
  enumerable: true,
  get: function () {
    return DOC_TAB_KIND;
  }
});
Object.defineProperty(exports, 'HOME_TAB_KIND', {
  enumerable: true,
  get: function () {
    return HOME_TAB_KIND;
  }
});
Object.defineProperty(exports, 'RESOURCE_PROTOCOL', {
  enumerable: true,
  get: function () {
    return RESOURCE_PROTOCOL;
  }
});
Object.defineProperty(exports, 'TEACHER_METHODS', {
  enumerable: true,
  get: function () {
    return TEACHER_METHODS;
  }
});
Object.defineProperty(exports, 'TEACHER_SCHEMAS', {
  enumerable: true,
  get: function () {
    return TEACHER_SCHEMAS;
  }
});
Object.defineProperty(exports, 'TOPIC_ADDRESS_PATTERN', {
  enumerable: true,
  get: function () {
    return TOPIC_ADDRESS_PATTERN;
  }
});
Object.defineProperty(exports, 'TOPIC_TAB_KIND', {
  enumerable: true,
  get: function () {
    return TOPIC_TAB_KIND;
  }
});
Object.defineProperty(exports, 'archiveInputSchema', {
  enumerable: true,
  get: function () {
    return archiveInputSchema;
  }
});
Object.defineProperty(exports, 'attachFrameSchema', {
  enumerable: true,
  get: function () {
    return attachFrameSchema;
  }
});
Object.defineProperty(exports, 'deleteInputSchema', {
  enumerable: true,
  get: function () {
    return deleteInputSchema;
  }
});
Object.defineProperty(exports, 'deleteResultSchema', {
  enumerable: true,
  get: function () {
    return deleteResultSchema;
  }
});
Object.defineProperty(exports, 'deliverInputSchema', {
  enumerable: true,
  get: function () {
    return deliverInputSchema;
  }
});
Object.defineProperty(exports, 'deliverResultSchema', {
  enumerable: true,
  get: function () {
    return deliverResultSchema;
  }
});
Object.defineProperty(exports, 'parseTopicAddress', {
  enumerable: true,
  get: function () {
    return parseTopicAddress;
  }
});
Object.defineProperty(exports, 'prepareInputSchema', {
  enumerable: true,
  get: function () {
    return prepareInputSchema;
  }
});
Object.defineProperty(exports, 'prepareResultSchema', {
  enumerable: true,
  get: function () {
    return prepareResultSchema;
  }
});
Object.defineProperty(exports, 'renameInputSchema', {
  enumerable: true,
  get: function () {
    return renameInputSchema;
  }
});
Object.defineProperty(exports, 'topicAddress', {
  enumerable: true,
  get: function () {
    return topicAddress;
  }
});
Object.defineProperty(exports, 'topicInputSchema', {
  enumerable: true,
  get: function () {
    return topicInputSchema;
  }
});
Object.defineProperty(exports, 'topicResultSchema', {
  enumerable: true,
  get: function () {
    return topicResultSchema;
  }
});
Object.defineProperty(exports, 'topicsFrameSchema', {
  enumerable: true,
  get: function () {
    return topicsFrameSchema;
  }
});
Object.defineProperty(exports, 'topicsInputSchema', {
  enumerable: true,
  get: function () {
    return topicsInputSchema;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-follow-ups.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const FOLLOW_UPS = "citer-next";
function withoutFollowUps(text) {
	if (!/citer-next/iu.test(text)) return text;
	let fence;
	let hidden = false;
	const out = [];
	for (const line of text.split(/(?<=\n)/u)) {
		const match = /^(?: {0,3}>[ \t]?)* {0,3}(`{3,}|~{3,})([^\r\n]*)/u.exec(line);
		if (!match) {
			if (!hidden) out.push(line);
			continue;
		}
		const token = match[1];
		const info = match[2].trim();
		if (fence === void 0) {
			fence = token;
			hidden = /^citer-next(?:[^\w-]|$)/iu.test(info);
		} else if (!info && token.startsWith(fence)) {
			fence = void 0;
			if (hidden) {
				hidden = false;
				continue;
			}
		}
		if (!hidden) out.push(line);
	}
	const clean = out.join("");
	return clean === text ? text : clean.trimEnd();
}

function modelLabel(model, groups) {
	const group = groups?.find((entry) => entry.id === model.provider);
	const name = group?.models.find((entry) => entry.id === model.model)?.name;
	if (!name || !group) return `${model.provider}/${model.model}`;
	return groups?.some((entry) => entry.id !== model.provider && entry.models.some((other) => other.name === name || other.id === model.model)) ? `${name} (${group.name || group.id})` : name;
}
const PRESET_ID = /^[a-z][a-z0-9-]{0,63}$/u;
const MAX_PRESETS = 12;
function readPreset(value) {
	if (typeof value !== "object" || value === null) return void 0;
	const record = value;
	const id = record.id;
	const label = record.label;
	if (typeof id !== "string" || !PRESET_ID.test(id) || typeof label !== "string" || label.trim() === "") return void 0;
	const prompt = typeof record.prompt === "string" ? record.prompt : "";
	const delivery = record.delivery === "send" ? "send" : "draft";
	return {
		id,
		label: label.trim().slice(0, 40),
		prompt: prompt.slice(0, 2e3),
		delivery
	};
}
function readPresets(value) {
	if (!Array.isArray(value) || value.length === 0) return void 0;
	const seen = /* @__PURE__ */ new Set();
	const presets = [];
	for (const item of value) {
		const preset = readPreset(item);
		if (preset === void 0 || seen.has(preset.id)) continue;
		seen.add(preset.id);
		presets.push(preset);
		if (presets.length === MAX_PRESETS) break;
	}
	return presets.length === 0 ? void 0 : presets;
}
function textOf(blocks) {
	if (!Array.isArray(blocks)) return void 0;
	const text = withoutFollowUps(blocks.flatMap((block) => block.kind === "text" && typeof block.text === "string" ? [block.text] : []).join(""));
	return text.trim() === "" ? void 0 : text;
}
function replyText(nodes, messageId) {
	for (const node of nodes) {
		if (typeof node !== "object" || node === null) continue;
		const data = node.data;
		if (typeof data !== "object" || data === null) continue;
		const record = data;
		const closing = record.closing;
		if (closing?.finalNode?.messageId === messageId) {
			const text = textOf(closing.blocks);
			if (text !== void 0) return text;
		}
		const final = record.finalNode;
		if (final?.messageId === messageId) {
			const text = textOf(final.blocks) ?? textOf(record.blocks);
			if (text !== void 0) return text;
		}
	}
}
function attributedQuote(title, text, time) {
	const pad = (value) => String(value).padStart(2, "0");
	const date = `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}`;
	return `Citer · ${title.trim().replace(/\s+/gu, " ")} · ${date}\n${text}`;
}
function messageAt(nodes, seq) {
	for (const node of nodes) {
		const entry = node;
		const data = entry.data;
		const final = data?.closing?.finalNode ?? data?.finalNode;
		if (final?.seq === seq) return final.messageId;
		if (data?.messageId !== void 0 && (data.seq ?? entry.anchorSeq) === seq) return data.messageId;
	}
}
function topicStatus(topic) {
	if (topic.attention) return "attention";
	return topic.running ? "running" : "done";
}
function isTopicSession(summary) {
	return (summary?.retainedBy.citeciter ?? 0) > 0;
}
function askRoute(session, fresh) {
	if (!session.topic) return {
		sourceId: session.sessionId,
		target: fresh ? "new" : "active"
	};
	if (session.parentId === void 0) return void 0;
	return {
		sourceId: session.parentId,
		target: fresh ? "new" : { topicId: session.sessionId }
	};
}

Object.defineProperty(exports, 'FOLLOW_UPS', {
  enumerable: true,
  get: function () {
    return FOLLOW_UPS;
  }
});
Object.defineProperty(exports, 'askRoute', {
  enumerable: true,
  get: function () {
    return askRoute;
  }
});
Object.defineProperty(exports, 'attributedQuote', {
  enumerable: true,
  get: function () {
    return attributedQuote;
  }
});
Object.defineProperty(exports, 'isTopicSession', {
  enumerable: true,
  get: function () {
    return isTopicSession;
  }
});
Object.defineProperty(exports, 'messageAt', {
  enumerable: true,
  get: function () {
    return messageAt;
  }
});
Object.defineProperty(exports, 'modelLabel', {
  enumerable: true,
  get: function () {
    return modelLabel;
  }
});
Object.defineProperty(exports, 'readPresets', {
  enumerable: true,
  get: function () {
    return readPresets;
  }
});
Object.defineProperty(exports, 'replyText', {
  enumerable: true,
  get: function () {
    return replyText;
  }
});
Object.defineProperty(exports, 'topicStatus', {
  enumerable: true,
  get: function () {
    return topicStatus;
  }
});
Object.defineProperty(exports, 'withoutFollowUps', {
  enumerable: true,
  get: function () {
    return withoutFollowUps;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-drafts.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const KEY = "citeciter.draft.v1.";
const LIMIT = 128;
const PREVIEW = 80;
function draftMarker(input) {
	const text = input.draft.trim();
	if (text !== "") return text.slice(0, PREVIEW).replace(/[\uD800-\uDBFF]$/u, "").replace(/\s+/gu, " ");
	return input.attachmentIds.length === 0 && input.occurrences.length === 0 && input.phase === "plain" ? null : "";
}
function reusableTopic(rows, markers) {
	return rows.find((row) => row.topicId.startsWith("session-") && !row.archived && !row.attention && !row.running && row.turns === 0 && row.quote === void 0 && row.document === void 0 && row.lecture === void 0 && row.titleSource === "excerpt" && !row.title.trim() && markers.get(row.topicId) === null)?.topicId;
}
function createDraftIndex(storage) {
	const previews = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	const get = (id) => {
		if (!storage) return previews.get(id);
		try {
			const flag = storage.getItem(KEY + id);
			if (flag === "empty") return null;
			if (flag === "draft") return previews.get(id) ?? "";
		} catch (_storageUnavailable) {}
	};
	let reader = { get };
	return {
		state: {
			getSnapshot: () => reader,
			subscribe(listener) {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			}
		},
		note(topicId, marker) {
			if (marker !== void 0 && previews.get(topicId) === marker && get(topicId) === marker) return;
			previews.delete(topicId);
			if (marker !== void 0 && (!storage || marker !== null)) previews.set(topicId, marker);
			if (previews.size > LIMIT) previews.delete(previews.keys().next().value);
			try {
				if (marker === void 0) storage?.removeItem(KEY + topicId);
				else {
					const flag = marker === null ? "empty" : "draft";
					if (storage && storage.getItem(KEY + topicId) !== flag) storage.setItem(KEY + topicId, flag);
				}
			} catch (_storageUnavailable) {}
			reader = { get };
			for (const listener of listeners) listener();
		}
	};
}

Object.defineProperty(exports, 'createDraftIndex', {
  enumerable: true,
  get: function () {
    return createDraftIndex;
  }
});
Object.defineProperty(exports, 'draftMarker', {
  enumerable: true,
  get: function () {
    return draftMarker;
  }
});
Object.defineProperty(exports, 'reusableTopic', {
  enumerable: true,
  get: function () {
    return reusableTopic;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-buttons.module.css.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

var buttons_module_css_default = {
	"button": "_3dN5iW_button",
	"citer-fade-in": "_3dN5iW_citer-fade-in",
	"danger": "_3dN5iW_danger",
	"ghost": "_3dN5iW_ghost",
	"glyph": "_3dN5iW_glyph",
	"iconButton": "_3dN5iW_iconButton",
	"messageAction": "_3dN5iW_messageAction",
	"outline": "_3dN5iW_outline",
	"primary": "_3dN5iW_primary",
	"rowAction": "_3dN5iW_rowAction",
	"small": "_3dN5iW_small",
	"tooltip": "_3dN5iW_tooltip"
};

function classes(...names) {
	return names.filter((name) => typeof name === "string" && name !== "").join(" ");
}
const Button = (0, react.forwardRef)(function Button({ variant = "ghost", size = "md", icon, className, children, ...rest }, ref) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		ref,
		type: "button",
		className: classes(buttons_module_css_default.button, buttons_module_css_default[variant], size === "sm" && buttons_module_css_default.small, className),
		...rest,
		children: [icon !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: buttons_module_css_default.glyph,
			"aria-hidden": "true",
			children: icon
		}), children]
	});
});
const HOVER_DELAY_MS = 500;
function Tooltip({ label, portal: Portal, side = "bottom", children }) {
	const id = (0, react.useId)();
	const anchor = (0, react.useRef)(null);
	const timer = (0, react.useRef)(void 0);
	const [place, setPlace] = (0, react.useState)(void 0);
	const cancel = () => {
		if (timer.current !== void 0) clearTimeout(timer.current);
		timer.current = void 0;
	};
	const show = () => {
		cancel();
		const rect = anchor.current?.getBoundingClientRect();
		if (rect === void 0) return;
		setPlace({
			x: rect.left + rect.width / 2,
			y: side === "top" ? rect.top - 6 : rect.bottom + 6
		});
	};
	const hide = () => {
		cancel();
		setPlace(void 0);
	};
	(0, react.useEffect)(() => cancel, []);
	const keepInside = (bubble) => {
		if (bubble === null) return;
		bubble.style.marginLeft = "";
		const rect = bubble.getBoundingClientRect();
		const shift = Math.min(0, window.innerWidth - 8 - rect.right) || Math.max(0, 8 - rect.left);
		if (shift !== 0) bubble.style.marginLeft = `${shift}px`;
	};
	const own = children.props;
	const anchorRef = (element) => {
		anchor.current = element;
		const forwarded = own.ref;
		if (typeof forwarded === "function") forwarded(element);
		else if (forwarded !== void 0 && forwarded !== null) forwarded.current = element;
	};
	const anchorElement = (0, react.cloneElement)(children, {
		ref: anchorRef,
		"aria-describedby": place === void 0 ? own["aria-describedby"] : id,
		onPointerEnter: (event) => {
			own.onPointerEnter?.(event);
			if (event.pointerType !== "touch") {
				cancel();
				timer.current = setTimeout(show, HOVER_DELAY_MS);
			}
		},
		onPointerLeave: (event) => {
			own.onPointerLeave?.(event);
			hide();
		},
		onPointerDown: (event) => {
			own.onPointerDown?.(event);
			hide();
		},
		onFocus: (event) => {
			own.onFocus?.(event);
			if (event.currentTarget.matches(":focus-visible")) show();
		},
		onBlur: (event) => {
			own.onBlur?.(event);
			hide();
		}
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [anchorElement, place !== void 0 && label !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Portal, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		ref: keepInside,
		id,
		role: "tooltip",
		className: buttons_module_css_default.tooltip,
		"data-side": side,
		style: {
			left: place.x,
			top: place.y
		},
		children: label
	}) })] });
}
function IconButton({ label, icon, portal, look = "toolbar", tooltipSide = "bottom", className, ...rest }) {
	const button = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		"aria-label": label,
		className: classes(buttons_module_css_default.iconButton, look === "message" && buttons_module_css_default.messageAction, look === "row" && buttons_module_css_default.rowAction, className),
		...rest,
		children: icon
	});
	return portal === void 0 ? button : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tooltip, {
		label,
		portal,
		side: tooltipSide,
		children: button
	});
}

Object.defineProperty(exports, 'Button', {
  enumerable: true,
  get: function () {
    return Button;
  }
});
Object.defineProperty(exports, 'IconButton', {
  enumerable: true,
  get: function () {
    return IconButton;
  }
});
Object.defineProperty(exports, 'Tooltip', {
  enumerable: true,
  get: function () {
    return Tooltip;
  }
});
Object.defineProperty(exports, 'classes', {
  enumerable: true,
  get: function () {
    return classes;
  }
});
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/ui/buttons.module.css": { text: (context) => `._3dN5iW_button{box-sizing:border-box;border-radius:var(--dsw-radius-md);height:36px;color:var(--dsw-alias-label-primary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;gap:4px;padding:0 14px;font-size:14px;line-height:22px;display:inline-flex}._3dN5iW_button:disabled{cursor:not-allowed;opacity:.4}._3dN5iW_small{border-radius:var(--dsw-radius-sm);height:28px;padding:0 10px;font-size:12px;line-height:18px}._3dN5iW_primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}._3dN5iW_danger{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground)}._3dN5iW_outline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}._3dN5iW_ghost:active:not(:disabled),._3dN5iW_outline:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active)}@media (hover:hover){._3dN5iW_primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}._3dN5iW_ghost:hover:not(:disabled),._3dN5iW_outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}._3dN5iW_glyph{flex:none;justify-content:center;align-items:center;width:16px;height:16px;display:inline-flex}._3dN5iW_glyph>svg{width:16px;height:16px}._3dN5iW_iconButton{border-radius:var(--dsw-radius-sm);width:28px;height:28px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;flex:none;justify-content:center;align-items:center;padding:0;display:inline-flex}._3dN5iW_iconButton>svg{width:15px;height:15px}._3dN5iW_iconButton:disabled{cursor:not-allowed;opacity:.4}._3dN5iW_messageAction{width:calc(28px + var(--dsh-content-font-delta,0px));height:calc(28px + var(--dsh-content-font-delta,0px));color:var(--dsw-alias-label-tertiary);padding:6px}._3dN5iW_messageAction>svg{width:calc(15px + var(--dsh-content-font-delta,0px));height:calc(15px + var(--dsh-content-font-delta,0px))}._3dN5iW_rowAction{border-radius:var(--dsw-radius-xs);width:24px;height:24px;color:var(--dsw-alias-label-tertiary);margin:-4px}._3dN5iW_rowAction>svg{width:14px;height:14px}@media (hover:hover){._3dN5iW_iconButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}._3dN5iW_rowAction:hover:not(:disabled){background:0 0}}._3dN5iW_iconButton:focus-visible{outline-offset:-2px}._3dN5iW_tooltip{z-index:1100;box-sizing:border-box;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);width:max-content;max-width:min(320px,100vw - 24px);color:var(--dsw-alias-tooltip-label);overflow-wrap:break-word;pointer-events:none;padding:3px 7px;font-size:13px;line-height:20px;animation:.15s cubic-bezier(.4,0,.2,1) _3dN5iW_citer-fade-in;position:fixed;transform:translate(-50%)}._3dN5iW_tooltip[data-side=top]{transform:translate(-50%,-100%)}@keyframes _3dN5iW_citer-fade-in{0%{opacity:0}}@media (prefers-reduced-motion:reduce){._3dN5iW_tooltip{animation:none}}` },
} }) });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-profile.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

const PROFILE_BYTES = 4096;
const SUBJECT_BYTES = 8192;
const profileName = zod.z.string().min(1).max(64).regex(/^[^<>:"/\\|?*\u0000-\u001f]+$/u).refine((name) => name === name.trim() && !/^\.|\.$|^(?:con|aux|nul|prn|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name));
const entry = zod.z.strictObject({
	name: profileName,
	title: zod.z.string().max(160),
	id: zod.z.string().max(80),
	kind: zod.z.enum(["subject", "answers"]),
	count: zod.z.int().nonnegative(),
	updatedAt: zod.z.number().nonnegative()
});
const revision = zod.z.string().max(64);
const text = zod.z.string().max(SUBJECT_BYTES);
const file = zod.z.strictObject({ name: profileName });
const path = zod.z.string().max(1024);
const PROFILE_SCHEMAS = {
	ProfileEmpty: zod.z.strictObject({}),
	ProfileList: zod.z.strictObject({ files: zod.z.array(entry) }),
	ProfileVaults: zod.z.strictObject({ vaults: zod.z.array(path) }),
	ProfileVault: zod.z.strictObject({ folder: path }),
	ProfileFile: file,
	ProfileBody: file.extend({
		text,
		revision
	}),
	ProfileSave: file.extend({
		text: text.nullable(),
		revision
	}),
	ProfileAnswer: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		sceneId: zod.z.string().min(1).max(512),
		beatId: zod.z.string().min(1).max(512),
		question: zod.z.string().min(1).max(4096),
		answer: zod.z.string().min(1).max(4096),
		correct: zod.z.boolean().optional()
	}),
	ProfileAck: zod.z.strictObject({ ok: zod.z.literal(true) })
};
const PROFILE_METHODS = {
	profileList: {
		mode: "unary",
		input: "ProfileEmpty",
		result: "ProfileList"
	},
	profileVaults: {
		mode: "unary",
		input: "ProfileEmpty",
		result: "ProfileVaults"
	},
	profileValidateVault: {
		mode: "unary",
		input: "ProfileVault",
		result: "ProfileAck"
	},
	profileRead: {
		mode: "unary",
		input: "ProfileFile",
		result: "ProfileBody"
	},
	profileSave: {
		mode: "unary",
		input: "ProfileSave",
		result: "ProfileBody"
	},
	profileAnswer: {
		mode: "unary",
		input: "ProfileAnswer",
		result: "ProfileAck"
	}
};
const FOCUS = [
	"engineering",
	"learning",
	"balanced"
];
function readProfile(text) {
	const body = text.replace(/\r\n?/gu, "\n");
	const header = /^---\n[\s\S]*?\n---(?:\n|$)/u.exec(body)?.[0] ?? "";
	const value = /^  focus: (\w+)$/mu.exec(header)?.[1];
	return {
		focus: FOCUS.find((entry) => entry === value),
		background: body.slice(header.length).trim()
	};
}

Object.defineProperty(exports, 'FOCUS', {
  enumerable: true,
  get: function () {
    return FOCUS;
  }
});
Object.defineProperty(exports, 'PROFILE_BYTES', {
  enumerable: true,
  get: function () {
    return PROFILE_BYTES;
  }
});
Object.defineProperty(exports, 'PROFILE_METHODS', {
  enumerable: true,
  get: function () {
    return PROFILE_METHODS;
  }
});
Object.defineProperty(exports, 'PROFILE_SCHEMAS', {
  enumerable: true,
  get: function () {
    return PROFILE_SCHEMAS;
  }
});
Object.defineProperty(exports, 'SUBJECT_BYTES', {
  enumerable: true,
  get: function () {
    return SUBJECT_BYTES;
  }
});
Object.defineProperty(exports, 'readProfile', {
  enumerable: true,
  get: function () {
    return readProfile;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-locale-loader.js", deps: ["./client.client-ui-buttons.module.css.js","./client.shared-profile.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_profile = require('./client.shared-profile.js');
let react = require("react");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

function lazyLocale(ctx, name, parent) {
	let disposed = false;
	let translate;
	ctx.effect(() => () => {
		disposed = true;
	}, `${name}: locale lifetime`);
	return (dictionaries) => {
		if (disposed) throw new Error(`${name} was unloaded`);
		if (translate) return translate;
		ctx.effect(() => ctx.locale.register(name, dictionaries), `${name}: dictionary`);
		const common = ctx.locale.bind(parent ?? "citeciter");
		const local = ctx.locale.bind(name);
		const own = (key) => Object.hasOwn(dictionaries.en, key);
		translate = (key, params) => own(key) ? local(key, params) : common(key, params);
		return translate;
	};
}

function createProfile(ctx, config, draft) {
	const register = lazyLocale(ctx, "citeciterProfile");
	const Editor = (0, react.lazy)(async () => {
		const editor = await require.async("./client.profile-editor.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.shared-ids.js","./client.shared-profile.js","./client.client-ui-controls.module.css.js","./client.shared-profile-points.js"] });
		const t = register(editor.dictionaries);
		return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(editor.default, {
			...props,
			t
		}) };
	});
	const state = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
		editing: false,
		error: false
	});
	let latest = 0;
	let folder = () => "";
	let connect = (_path) => Promise.resolve(false);
	let setUpdates = (_enabled) => Promise.resolve(false);
	ctx.inject(["configForms"], (scope) => {
		const form = scope.configForms.get("citeciter");
		folder = () => {
			const value = form.getSnapshot().value?.obsidianVault;
			return typeof value === "string" ? value : "";
		};
		connect = (path) => form.set("obsidianVault", path);
		setUpdates = (enabled) => scope.configForms.get("citeciter").set("profileUpdates", enabled);
	});
	const read = async (name) => {
		const result = await ctx.remote.citeciter.profileRead({ name });
		if (!result.ok) throw new Error(result.error.message);
		return result.value;
	};
	const load = async () => {
		const request = ++latest;
		try {
			const main = await read("profile");
			if (request === latest) state.set({
				...state.getSnapshot(),
				main,
				error: false
			});
		} catch (_loadFailed) {
			if (request === latest) state.set({
				...state.getSnapshot(),
				error: true
			});
		}
	};
	return {
		state,
		read,
		load,
		Editor,
		updates: {
			getSnapshot: () => config.profileUpdates?.get() !== false,
			subscribe: (listener) => config.profileUpdates?.subscribe(listener) ?? (() => {})
		},
		setUpdates: (enabled) => setUpdates(enabled),
		notify: (text) => {
			ctx.contextMenus.notify(text, true);
		},
		async tidy(title, prompt) {
			const sourceId = ctx.sidebarRight.mounted?.getSnapshot();
			if (!sourceId || !draft) return false;
			const result = await ctx.remote.citeciter.prepare({
				sourceId,
				target: "new",
				title
			});
			if (!result.ok || ctx.sidebarRight.mounted?.getSnapshot() !== sourceId) return false;
			return (await draft({
				sourceId,
				topicId: result.value.topicId,
				quote: "",
				prompt
			})).ok;
		},
		open() {
			state.set({
				...state.getSnapshot(),
				editing: true
			});
			load();
		},
		close() {
			state.set({
				...state.getSnapshot(),
				editing: false
			});
		},
		async list() {
			const result = await ctx.remote.citeciter.profileList({});
			if (!result.ok) throw new Error(result.error.message);
			return result.value.files;
		},
		async save(file) {
			const result = await ctx.remote.citeciter.profileSave(file);
			if (!result.ok) throw new Error(result.error.message);
			if (file.name === "profile") {
				++latest;
				state.set({
					...state.getSnapshot(),
					main: result.value,
					error: false
				});
			} else await load();
			return result.value;
		},
		async vaults() {
			const result = await ctx.remote.citeciter.profileVaults({});
			return {
				choices: result.ok ? result.value.vaults : [],
				folder: folder()
			};
		},
		async connect(path) {
			if (path && !(await ctx.remote.citeciter.profileValidateVault({ folder: path })).ok) return false;
			return connect(path);
		}
	};
}
function Profile({ profile, t, settings, teaching, notes, running }) {
	const [keepFirst, keep] = (0, react.useState)(false);
	const state = (0, react.useSyncExternalStore)(profile.state.subscribe, profile.state.getSnapshot);
	(0, react.useEffect)(() => {
		profile.load();
	}, [profile]);
	if (state.error) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
		role: "alert",
		children: [
			t("profile.loadError"),
			" ",
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: () => {
					profile.load();
				},
				children: t("profile.retry")
			})
		]
	});
	if (!state.main) return null;
	const first = !settings && !state.editing;
	if (first && !keepFirst && require_profile.readProfile(state.main.text).focus) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(profile.Editor, {
			profile,
			main: state.main,
			first,
			settings,
			teaching,
			notes,
			running,
			keep
		})
	});
}
function FocusCard(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Profile, {
		...props,
		settings: false
	});
}
function ProfileSettings(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Profile, {
		...props,
		settings: true
	});
}

Object.defineProperty(exports, 'FocusCard', {
  enumerable: true,
  get: function () {
    return FocusCard;
  }
});
Object.defineProperty(exports, 'ProfileSettings', {
  enumerable: true,
  get: function () {
    return ProfileSettings;
  }
});
Object.defineProperty(exports, 'createProfile', {
  enumerable: true,
  get: function () {
    return createProfile;
  }
});
Object.defineProperty(exports, 'lazyLocale', {
  enumerable: true,
  get: function () {
    return lazyLocale;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-streams.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
function carrierLost(message) {
	return Object.assign(new Error(message), { code: "gateway/carrier-lost" });
}
function failureText(error) {
	return error instanceof Error ? error.message : String(error);
}
const unreachable = (error) => /^client api: \S+ (?:failed: |has no active Connection)/u.test(failureText(error));
function failureReason(t, error) {
	return unreachable(error) ? t("notice.unreachable") : failureText(error);
}

Object.defineProperty(exports, 'carrierLost', {
  enumerable: true,
  get: function () {
    return carrierLost;
  }
});
Object.defineProperty(exports, 'failureReason', {
  enumerable: true,
  get: function () {
    return failureReason;
  }
});
Object.defineProperty(exports, 'failureText', {
  enumerable: true,
  get: function () {
    return failureText;
  }
});
Object.defineProperty(exports, 'unreachable', {
  enumerable: true,
  get: function () {
    return unreachable;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-entries.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const ENTRY_KEYS = [
	"selection",
	"teach",
	"reply",
	"changes",
	"header",
	"panel",
	"file"
];
function entryEnabled(value, key) {
	if (typeof value !== "object" || value === null) return true;
	const stored = value[key];
	return key === "teach" && typeof stored !== "boolean" ? entryEnabled(value, "selection") : stored !== false;
}
function readEntries(value) {
	return Object.fromEntries(ENTRY_KEYS.map((key) => [key, entryEnabled(value, key)]));
}

Object.defineProperty(exports, 'ENTRY_KEYS', {
  enumerable: true,
  get: function () {
    return ENTRY_KEYS;
  }
});
Object.defineProperty(exports, 'entryEnabled', {
  enumerable: true,
  get: function () {
    return entryEnabled;
  }
});
Object.defineProperty(exports, 'readEntries', {
  enumerable: true,
  get: function () {
    return readEntries;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-topic-title.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
function topicTitle(row, untitled) {
	return row?.title.trim() || untitled;
}

Object.defineProperty(exports, 'topicTitle', {
  enumerable: true,
  get: function () {
    return topicTitle;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-icons.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react_jsx_runtime = require("react/jsx-runtime");

function Glyph({ children }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		width: "16",
		height: "16",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.3",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		focusable: "false",
		children
	});
}
function CiterIcon({ size = 16, className }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 24 24",
		width: size,
		height: size,
		className,
		"aria-hidden": "true",
		focusable: "false",
		fill: "var(--dsw-alias-state-business-primary)",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
			width: "24",
			height: "24",
			rx: "6.5",
			opacity: ".14"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5 8.8C5 7.8 5.8 7 6.8 7h2.5c1 0 1.8.8 1.8 1.8v2.7c0 3-1.8 5-4.5 5.8l-.8-1.7c1.8-.8 2.6-1.5 2.8-2.8H6.8c-1 0-1.8-.8-1.8-1.8zM13 8.8c0-1 .8-1.8 1.8-1.8h2.5c1 0 1.8.8 1.8 1.8v2.7c0 3-1.8 5-4.5 5.8l-.8-1.7c1.8-.8 2.6-1.5 2.8-2.8h-1.8c-1 0-1.8-.8-1.8-1.8z" })]
	});
}
function ExplainIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 3 1.8 6 8 9l6.2-3L8 3Z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4.4 7.3v3.1c0 .9 1.6 1.9 3.6 1.9s3.6-1 3.6-1.9V7.3M14.2 6v3.4" })] });
}
function SendBackIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M6 4.2 2.8 7.4 6 10.6" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 7.4h6.6a3.6 3.6 0 0 1 3.6 3.6v1" })] });
}
function ChevronDownIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m4.5 6.2 3.5 3.6 3.5-3.6" }) });
}
function PlusIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 3.2v9.6M3.2 8h9.6" }) });
}
function BookIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 4.4C6.8 3.5 5 3.1 2.6 3.2v8.9c2.4-.1 4.2.3 5.4 1.2 1.2-.9 3-1.3 5.4-1.2V3.2C11 3.1 9.2 3.5 8 4.4Z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 4.4v8.9" })] });
}
function BoardIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
		x: "2.2",
		y: "2.8",
		width: "11.6",
		height: "7.6",
		rx: "1.2"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 10.4v1.4M5.4 13.4 8 11.8l2.6 1.6" })] });
}

Object.defineProperty(exports, 'BoardIcon', {
  enumerable: true,
  get: function () {
    return BoardIcon;
  }
});
Object.defineProperty(exports, 'BookIcon', {
  enumerable: true,
  get: function () {
    return BookIcon;
  }
});
Object.defineProperty(exports, 'ChevronDownIcon', {
  enumerable: true,
  get: function () {
    return ChevronDownIcon;
  }
});
Object.defineProperty(exports, 'CiterIcon', {
  enumerable: true,
  get: function () {
    return CiterIcon;
  }
});
Object.defineProperty(exports, 'ExplainIcon', {
  enumerable: true,
  get: function () {
    return ExplainIcon;
  }
});
Object.defineProperty(exports, 'Glyph', {
  enumerable: true,
  get: function () {
    return Glyph;
  }
});
Object.defineProperty(exports, 'PlusIcon', {
  enumerable: true,
  get: function () {
    return PlusIcon;
  }
});
Object.defineProperty(exports, 'SendBackIcon', {
  enumerable: true,
  get: function () {
    return SendBackIcon;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-new-id.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
function newId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
	bytes[6] = bytes[6] & 15 | 64;
	bytes[8] = bytes[8] & 63 | 128;
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/u, "$1-$2-$3-$4-");
}

Object.defineProperty(exports, 'newId', {
  enumerable: true,
  get: function () {
    return newId;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-board.js", deps: ["./client.shared-ids.js","./client.shared-code.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
const require_code = require('./client.shared-code.js');
let zod = require("zod");

const callId = zod.z.string().min(1).max(200);
const record = zod.z.record(zod.z.string(), zod.z.unknown());
const turn = zod.z.int().nonnegative().optional();
const feedCall = zod.z.strictObject({
	callId,
	turn,
	args: record,
	meta: record
});
const legacyCall = zod.z.strictObject({
	callId,
	args: zod.z.unknown()
});
const liveBeat = zod.z.strictObject({
	callId,
	turn,
	scene: record.optional(),
	replaceFrom: zod.z.string().min(1).max(40).optional(),
	spec: record,
	resolved: record
});
const captureJob = zod.z.strictObject({
	jobId: zod.z.uuid(),
	at: zod.z.array(zod.z.number().nonnegative().max(864e5)).min(1).max(4),
	width: zod.z.int().min(320).max(1920),
	height: zod.z.int().min(180).max(1080)
});
const speaker = zod.z.enum([
	"here",
	"elsewhere",
	"available",
	"browser"
]);
const screenState = zod.z.enum([
	"closed",
	"opening",
	"connected",
	"disconnected",
	"expired"
]);
const screenOptions = zod.z.strictObject({
	codeView: zod.z.enum(["board", "editor"]).optional(),
	dark: zod.z.boolean().optional(),
	title: zod.z.string().max(200).optional(),
	language: zod.z.enum(["zh", "en"]),
	captions: zod.z.boolean(),
	speed: zod.z.number().min(.5).max(2),
	motion: zod.z.enum(["full", "reduced"]),
	countdown: zod.z.union([
		zod.z.literal(0),
		zod.z.literal(15),
		zod.z.literal(30),
		zod.z.literal(60)
	]),
	position: zod.z.strictObject({
		scene: zod.z.string().max(40),
		beat: zod.z.string().max(40),
		fraction: zod.z.number().min(0).max(1),
		round: turn,
		resume: zod.z.enum([
			"play",
			"follow",
			"question"
		]).optional()
	}).optional()
});
const overviewPreview = zod.z.strictObject({
	callId,
	title: zod.z.string().min(1).max(120),
	before: zod.z.string().min(1).max(300),
	after: zod.z.string().min(1).max(300),
	plan: zod.z.array(zod.z.string().min(1).max(120)).min(1).max(50)
});
const lectureFrame = zod.z.discriminatedUnion("type", [
	zod.z.strictObject({
		type: zod.z.literal("baseline"),
		material: require_code.codeMaterialSchema.optional(),
		preview: overviewPreview.optional(),
		calls: zod.z.array(feedCall).max(2e3),
		legacy: zod.z.array(legacyCall).max(2e3),
		live: zod.z.array(liveBeat).max(24),
		writing: zod.z.boolean(),
		speaker,
		screen: screenState.optional()
	}),
	zod.z.strictObject({
		type: zod.z.literal("screen"),
		screen: screenState
	}),
	zod.z.strictObject({
		type: zod.z.literal("material"),
		material: require_code.codeMaterialSchema
	}),
	zod.z.strictObject({
		type: zod.z.literal("preview"),
		preview: overviewPreview
	}),
	zod.z.strictObject({
		type: zod.z.literal("speaker"),
		speaker
	}),
	zod.z.strictObject({
		type: zod.z.literal("commit"),
		call: feedCall
	}),
	zod.z.strictObject({
		type: zod.z.literal("live"),
		beat: liveBeat
	}),
	zod.z.strictObject({
		type: zod.z.literal("abort"),
		callId
	}),
	zod.z.strictObject({
		type: zod.z.literal("held"),
		callId,
		reason: zod.z.string().max(1e3)
	}),
	zod.z.strictObject({
		type: zod.z.literal("writing"),
		active: zod.z.boolean()
	}),
	zod.z.strictObject({
		type: zod.z.literal("capture"),
		job: captureJob
	})
]);
const png = zod.z.string().min(1).max(4 * Math.ceil(2097152 / 3)).base64();
const speakInput = zod.z.strictObject({
	topicId: require_ids.sessionIdSchema,
	text: zod.z.string().min(1).max(400),
	voice: zod.z.string().min(1).max(100).optional()
});
const speakFrame = zod.z.discriminatedUnion("type", [
	zod.z.strictObject({
		type: zod.z.literal("format"),
		encoding: zod.z.literal("pcm-s16le"),
		sampleRate: zod.z.int().min(8e3).max(96e3)
	}),
	zod.z.strictObject({
		type: zod.z.literal("audio"),
		data: zod.z.string().max(262144).base64()
	}),
	zod.z.strictObject({
		type: zod.z.literal("failed"),
		code: zod.z.string().max(60),
		message: zod.z.string().max(500)
	})
]);
const speechInfo = zod.z.discriminatedUnion("available", [zod.z.strictObject({
	available: zod.z.literal(true),
	provider: zod.z.string().max(200),
	location: zod.z.enum(["host-local", "cloud"]),
	voices: zod.z.array(zod.z.string().max(100)).max(200)
}), zod.z.strictObject({
	available: zod.z.literal(false),
	reason: zod.z.enum([
		"no-service",
		"no-provider",
		"sign-in-required",
		"failed"
	])
})]);
const BOARD_SCHEMAS = {
	BoardTopicInput: zod.z.strictObject({ topicId: require_ids.sessionIdSchema }),
	BoardScreenInput: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		options: screenOptions.nullable()
	}),
	BoardScreenResult: zod.z.strictObject({ url: zod.z.string().regex(/^http:\/\/127\.0\.0\.1:\d{1,5}\/#[-\w]{43}$/u).nullable() }),
	BoardLectureFrame: lectureFrame,
	BoardCaptureReply: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		jobId: zod.z.uuid(),
		frames: zod.z.array(zod.z.strictObject({
			at: zod.z.number().nonnegative(),
			png
		})).max(4),
		failure: zod.z.string().max(500).optional()
	}),
	BoardCaptureResult: zod.z.strictObject({ ok: zod.z.boolean() }),
	BoardSpeakInput: speakInput,
	BoardSpeakFrame: speakFrame,
	BoardEmpty: zod.z.strictObject({}),
	BoardSpeechInfo: speechInfo
};
const BOARD_METHODS = {
	lecture: {
		mode: "stream",
		input: "BoardTopicInput",
		result: "BoardLectureFrame"
	},
	boardScreen: {
		mode: "unary",
		input: "BoardScreenInput",
		result: "BoardScreenResult"
	},
	claimVoice: {
		mode: "unary",
		input: "BoardTopicInput",
		result: "BoardCaptureResult"
	},
	captureReply: {
		mode: "unary",
		input: "BoardCaptureReply",
		result: "BoardCaptureResult"
	},
	speak: {
		mode: "stream",
		input: "BoardSpeakInput",
		result: "BoardSpeakFrame"
	},
	speechInfo: {
		mode: "unary",
		input: "BoardEmpty",
		result: "BoardSpeechInfo"
	}
};
const BOARD_TAB_KIND = "citeciter-board";
const BOARD_PREFIX = "dsh-resource://citeciter/board/";
const BOARD_ADDRESS_PATTERN = `${BOARD_PREFIX}**`;
function boardAddress(topicId) {
	return `${BOARD_PREFIX}${encodeURIComponent(topicId)}`;
}
function parseBoardAddress(address) {
	if (!address.startsWith(BOARD_PREFIX)) return void 0;
	const encoded = address.slice(31);
	if (encoded === "" || /[/?#]/u.test(encoded)) return void 0;
	let decoded;
	try {
		decoded = decodeURIComponent(encoded);
	} catch (_malformedEscape) {
		return;
	}
	return require_ids.sessionIdSchema.safeParse(decoded).success ? decoded : void 0;
}
const BOARD_TOOLS = {
	lecture: "board_lecture",
	inspect: "board_inspect"
};

Object.defineProperty(exports, 'BOARD_ADDRESS_PATTERN', {
  enumerable: true,
  get: function () {
    return BOARD_ADDRESS_PATTERN;
  }
});
Object.defineProperty(exports, 'BOARD_METHODS', {
  enumerable: true,
  get: function () {
    return BOARD_METHODS;
  }
});
Object.defineProperty(exports, 'BOARD_SCHEMAS', {
  enumerable: true,
  get: function () {
    return BOARD_SCHEMAS;
  }
});
Object.defineProperty(exports, 'BOARD_TAB_KIND', {
  enumerable: true,
  get: function () {
    return BOARD_TAB_KIND;
  }
});
Object.defineProperty(exports, 'BOARD_TOOLS', {
  enumerable: true,
  get: function () {
    return BOARD_TOOLS;
  }
});
Object.defineProperty(exports, 'boardAddress', {
  enumerable: true,
  get: function () {
    return boardAddress;
  }
});
Object.defineProperty(exports, 'parseBoardAddress', {
  enumerable: true,
  get: function () {
    return parseBoardAddress;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-board-board-placement.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const READABLE_BOARD_WIDTH = 640;
function openingPlacement(preference, alreadyOpen) {
	if (!alreadyOpen && preference === "float") return {
		destination: "float",
		adjust: false
	};
	return {
		preferNewPane: true,
		adjust: !alreadyOpen
	};
}
const CHROME_HEIGHT = 136;
const CODE_CHROME_HEIGHT = 346;
const PADDING = 24;
const MARGIN = 16;
const TOP = 56;
function readableFloatRect(viewport, columnLeft, code = false) {
	const widest = Math.max(320, viewport.width - 32);
	const room = columnLeft === void 0 ? 0 : columnLeft - 32;
	let width = Math.min(widest, Math.max(640, Math.round(viewport.width * .6)));
	const beside = room >= 640;
	if (beside) width = Math.min(width, room);
	const tallest = Math.max(240, viewport.height - TOP - MARGIN);
	if ((width - PADDING) * 9 / 16 + CHROME_HEIGHT > tallest) width = Math.max(320, Math.round((tallest - CHROME_HEIGHT) * 16 / 9 + PADDING));
	const height = Math.min(tallest, Math.round((width - PADDING) * 9 / 16 + (code ? CODE_CHROME_HEIGHT : CHROME_HEIGHT)));
	return {
		x: beside ? Math.max(MARGIN, columnLeft - MARGIN - width) : Math.max(MARGIN, Math.round((viewport.width - width) / 2)),
		y: TOP,
		width,
		height
	};
}

Object.defineProperty(exports, 'openingPlacement', {
  enumerable: true,
  get: function () {
    return openingPlacement;
  }
});
Object.defineProperty(exports, 'readableFloatRect', {
  enumerable: true,
  get: function () {
    return readableFloatRect;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-notes.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

const PICTURE_BYTES = 2097152;
const PICTURE_COUNT = 40;
function reservedName(name) {
	return /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/iu.test(name);
}
function validNotesFolder(value) {
	return value.length <= 200 && value.split(/[\\/]/u).every((part) => !!part && part === part.trim() && !/^[.]|[.]$|[:*?"<>|\p{Cc}]|~\d+(?:\.|$)/u.test(part) && !reservedName(part));
}
const saveId = zod.z.uuid();
const scene = zod.z.string().min(1).max(80);
const refused = zod.z.strictObject({ refused: zod.z.enum([
	"disabled",
	"vault",
	"folder",
	"full",
	"empty",
	"expired",
	"failed"
]) });
const begin = zod.z.strictObject({
	topicId: require_ids.sessionIdSchema,
	language: zod.z.enum(["zh", "en"]),
	offset: zod.z.int().min(-840).max(840)
});
const started = zod.z.strictObject({
	saveId,
	scenes: zod.z.array(zod.z.strictObject({
		key: scene,
		title: zod.z.string().max(512)
	})).max(40),
	earlier: zod.z.iso.date().optional()
});
const picture = zod.z.strictObject({
	saveId,
	scene,
	png: zod.z.string().min(1).max(4 * Math.ceil(PICTURE_BYTES / 3)).base64()
});
const finish = zod.z.strictObject({
	saveId,
	cancel: zod.z.boolean().optional()
});
const saved = zod.z.strictObject({
	path: zod.z.string().min(1).max(2048),
	omitted: zod.z.boolean()
});
const NOTES_SCHEMAS = {
	NotesBegin: begin,
	NotesStarted: zod.z.union([started, refused]),
	NotesPicture: picture,
	NotesReceived: zod.z.union([zod.z.strictObject({}), refused]),
	NotesFinish: finish,
	NotesSaved: zod.z.union([saved, refused])
};
const NOTES_METHODS = {
	notesBegin: {
		mode: "unary",
		input: "NotesBegin",
		result: "NotesStarted"
	},
	notesPicture: {
		mode: "unary",
		input: "NotesPicture",
		result: "NotesReceived"
	},
	notesFinish: {
		mode: "unary",
		input: "NotesFinish",
		result: "NotesSaved"
	}
};

Object.defineProperty(exports, 'NOTES_METHODS', {
  enumerable: true,
  get: function () {
    return NOTES_METHODS;
  }
});
Object.defineProperty(exports, 'NOTES_SCHEMAS', {
  enumerable: true,
  get: function () {
    return NOTES_SCHEMAS;
  }
});
Object.defineProperty(exports, 'PICTURE_BYTES', {
  enumerable: true,
  get: function () {
    return PICTURE_BYTES;
  }
});
Object.defineProperty(exports, 'validNotesFolder', {
  enumerable: true,
  get: function () {
    return validNotesFolder;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-follow-ups.js","./client.client-drafts.js","./client.client-locale-loader.js","./client.client-streams.js","./client.client-entries.js","./client.client-topic-title.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.shared-profile.js","./client.client-new-id.js","./client.shared-board.js","./client.client-board-board-placement.js","./client.shared-notes.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
const require_ids = require('./client.shared-ids.js');
const require_code = require('./client.shared-code.js');
const require_model = require('./client.workspace-reader-src-model.js');
const require_reader = require('./client.workspace-reader-src-search.js');
const require_addresses = require('./client.shared-teacher.js');
const require_model$1 = require('./client.client-follow-ups.js');
const require_drafts = require('./client.client-drafts.js');
const require_profile = require('./client.client-locale-loader.js');
const require_streams = require('./client.client-streams.js');
const require_entries = require('./client.client-entries.js');
const require_title = require('./client.client-topic-title.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_profile$1 = require('./client.shared-profile.js');
const require_new_id = require('./client.client-new-id.js');
const require_board = require('./client.shared-board.js');
const require_board_placement = require('./client.client-board-board-placement.js');
const require_notes = require('./client.shared-notes.js');
let react = require("react");
let zod = require("zod");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

var Selection = class {
	#listeners = /* @__PURE__ */ new Set();
	#held;
	getSnapshot = () => this.#held?.topicId;
	signal(topicId) {
		return this.#held?.topicId === topicId ? this.#held.owner.signal : void 0;
	}
	subscribe = (listener) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};
	select(topicId, pin) {
		if (this.#held?.topicId === topicId) return;
		const owner = new AbortController();
		pin(require_addresses.topicAddress(topicId), owner.signal);
		this.#held?.owner.abort();
		this.#held = {
			topicId,
			owner
		};
		for (const listener of this.#listeners) listener();
	}
	clear(only) {
		if (this.#held === void 0 || only !== void 0 && this.#held.topicId !== only) return;
		this.#held.owner.abort();
		this.#held = void 0;
		for (const listener of this.#listeners) listener();
	}
};
function createWorkspaces(ctx) {
	const selections = /* @__PURE__ */ new Map();
	const { openTabs } = ctx.sidebarRight;
	const isOpen = (sourceId) => openTabs.getSnapshot().some((tab) => tab.kind === "citeciter" && tab.sessionId === sourceId);
	const get = (sourceId) => {
		let selection = selections.get(sourceId);
		if (selection === void 0) selections.set(sourceId, selection = new Selection());
		return selection;
	};
	const select = (sourceId, topicId) => {
		get(sourceId).select(topicId, (address, signal) => {
			ctx.resources.pin(address, signal);
		});
	};
	ctx.effect(() => {
		const unsubscribe = openTabs.subscribe(() => {
			for (const [sourceId, selection] of selections) if (!isOpen(sourceId)) selection.clear();
		});
		return () => {
			unsubscribe();
			for (const selection of selections.values()) selection.clear();
			selections.clear();
		};
	}, "citeciter: workspace Topic pins");
	const workspaces = {
		seats: {},
		claims: (_sourceId, _topicId, _talk) => false,
		get,
		select,
		isOpen,
		show(sourceId, topicId, talk) {
			const source = sourceId;
			if (workspaces.claims(sourceId, topicId, talk)) {
				if (topicId !== void 0) select(source, topicId);
				return;
			}
			const existing = ctx.sidebarRight.tabsIn(source).find((tab) => tab.kind === require_addresses.HOME_TAB_KIND);
			if (existing !== void 0 && ctx.sidebarRight.mounted.getSnapshot() === source) {
				if (!ctx.sidebarRight.isExpanded()) ctx.sidebarRight.toggleExpanded();
				ctx.sidebarRight.focus(existing.id);
			} else ctx.sidebarRight.openTabIn(source, require_addresses.HOME_TAB_KIND);
			if (!ctx.sidebarRight.tabsIn(source).some((tab) => tab.kind === "citeciter")) return;
			if (topicId === void 0) get(source).clear();
			else select(source, topicId);
		}
	};
	return workspaces;
}

function placeOf(doc) {
	const selection = doc.getSelection();
	return {
		range: selection !== null && selection.rangeCount > 0 && !selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : void 0,
		active: doc.activeElement
	};
}
const same = (a, b) => a.startContainer === b.startContainer && a.startOffset === b.startOffset && a.endContainer === b.endContainer && a.endOffset === b.endOffset;
const editable = (element) => element !== null && (element.isContentEditable === true || element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT");
function busySince(before, now) {
	const selected = now.range !== void 0 && (before.range === void 0 || !same(before.range, now.range));
	const typing = editable(now.active) && now.active !== before.active;
	return selected || typing ? now : void 0;
}
function restorePlace(doc, place) {
	const active = place.active;
	if (active !== null && active !== doc.body) {
		if (doc.activeElement !== active) active.focus({ preventScroll: true });
	} else doc.activeElement?.blur?.();
	if (place.range === void 0) return;
	const selection = doc.getSelection();
	if (selection === null) return;
	selection.removeAllRanges();
	selection.addRange(place.range);
}

function resourceLive(ctx, address, signal) {
	if (signal.aborted) return Promise.resolve(false);
	const source = ctx.resources.source(address);
	return new Promise((resolve) => {
		let unsubscribe;
		let settled = false;
		const check = () => {
			const { status } = source.getSnapshot();
			if (settled || !signal.aborted && status === "loading") return;
			settled = true;
			signal.removeEventListener("abort", check);
			unsubscribe?.();
			resolve(!signal.aborted && status === "live");
		};
		signal.addEventListener("abort", check, { once: true });
		unsubscribe = source.subscribe(check);
		if (settled) unsubscribe();
		else check();
	});
}
function createController(ctx, t, config, catalog, drafts = require_drafts.createDraftIndex(), doc = globalThis.document) {
	const notify = (text, success = false) => {
		ctx.contextMenus.notify(text, success);
	};
	const failed = (error) => {
		notify(t("notice.actionFailed", { message: require_streams.failureReason(t, error) }));
	};
	const workspace = createWorkspaces(ctx);
	const handoffs = /* @__PURE__ */ new Map();
	const enqueue = (sourceId, action) => {
		const pending = (handoffs.get(sourceId) ?? Promise.resolve()).then(action).catch(failed);
		handoffs.set(sourceId, pending);
		return pending.finally(() => {
			if (handoffs.get(sourceId) === pending) handoffs.delete(sourceId);
		});
	};
	const rowOf = (sourceId, topicId) => catalog.get(sourceId).getSnapshot().topics.topics.find((row) => row.topicId === topicId);
	const observeDraft = (sourceId, topicId, marker, edited) => {
		const row = rowOf(sourceId, topicId);
		if (row === void 0) return;
		drafts.note(topicId, row.turns === 0 && !row.archived && !row.running ? marker : void 0);
		if (edited) activate(sourceId, topicId);
	};
	const bindTopic = async (sourceId, topicId, talk) => {
		workspace.show(sourceId, topicId, talk);
		const signal = workspace.get(sourceId).signal(topicId);
		if (signal === void 0 || !await resourceLive(ctx, require_addresses.topicAddress(topicId), signal) || signal.aborted) return void 0;
		return ctx.sessions.binding(topicId);
	};
	const appendPrompt = (binding, prompt) => {
		try {
			return ctx.conversation.input.requestDraftInitialization(binding, {
				prompt,
				whenDraftExists: "append"
			}) === "applied";
		} catch (_staleGeneration) {
			return false;
		}
	};
	const fill = (binding, request, before) => {
		const quote = request.quote;
		const quoted = quote.trim() !== "";
		const prompt = request.prompt?.trim() ?? "";
		const keep = before !== void 0 && doc !== void 0 ? busySince(before, placeOf(doc)) : void 0;
		const input = ctx.conversation.input.for(binding.ctx);
		if (quoted && !input.insertQuote(quote, request.summary)) return {
			ok: false,
			reason: "refused"
		};
		if (request.references !== void 0 && request.references.length > 0) input.addReferences(request.references.map(({ appearance, ...rest }) => appearance === void 0 ? rest : {
			...rest,
			appearance
		}));
		if (prompt !== "" && !appendPrompt(binding, prompt) && !quoted) return {
			ok: false,
			reason: "refused"
		};
		if (keep === void 0 || doc === void 0) input.focus();
		else {
			restorePlace(doc, keep);
			queueMicrotask(() => {
				restorePlace(doc, keep);
			});
		}
		return { ok: true };
	};
	const land = async (request, before) => {
		if (request.quote.trim() === "" && (request.prompt?.trim() ?? "") === "") return {
			ok: false,
			reason: "refused"
		};
		const binding = await bindTopic(request.sourceId, request.topicId, true);
		if (binding === void 0) return {
			ok: false,
			reason: "unavailable"
		};
		return fill(binding, request, before);
	};
	const draft = (request) => land(request, doc === void 0 ? void 0 : placeOf(doc));
	let words;
	const teach = (request) => require.async("./client.teach.js", { deps: ["./client.client-lessons.js"] }).then((module) => module.teach({
		ctx,
		config,
		notify,
		draft,
		t: (words ??= require_profile.lazyLocale(ctx, "citeciterTeach"))(module.dictionaries),
		open: async (sourceId, topicId) => await bindTopic(sourceId, topicId, true) !== void 0
	}, request)).catch((error) => {
		failed(error);
		return false;
	});
	const prepare = async (input, say = notify) => {
		try {
			const reuse = input.target === "new" && input.evidence === void 0 ? require_drafts.reusableTopic(catalog.get(input.sourceId).getSnapshot().topics.topics.filter((row) => row.standalone === input.standalone), drafts.state.getSnapshot()) : void 0;
			let blankCandidate;
			if (reuse !== void 0) {
				const binding = await bindTopic(input.sourceId, reuse);
				if (binding === void 0) {
					say(t("notice.unavailable"));
					return;
				}
				const marker = require_drafts.draftMarker(ctx.conversation.input.for(binding.ctx).state.getSnapshot());
				const row = rowOf(input.sourceId, reuse);
				if (marker !== null) observeDraft(input.sourceId, reuse, marker);
				else if (row && require_drafts.reusableTopic([row], drafts.state.getSnapshot()) === reuse) blankCandidate = reuse;
			}
			const result = await ctx.remote.citeciter.prepare(blankCandidate ? {
				...input,
				blankCandidate
			} : input);
			if (result.ok) return result.value;
			say(t("notice.prepareFailed", { message: require_streams.failureReason(t, result.error) }));
		} catch (error) {
			say(t("notice.prepareFailed", { message: require_streams.failureReason(t, error) }));
		}
	};
	const activating = /* @__PURE__ */ new Map();
	const activate = (sourceId, topicId) => {
		if (catalog.get(sourceId).getSnapshot().topics.activeTopicId === topicId || rowOf(sourceId, topicId)?.archived) return;
		activating.set(sourceId, topicId);
		ctx.remote.citeciter.prepare({
			sourceId,
			target: { topicId }
		}).catch((_withdrawn) => void 0).finally(() => {
			if (activating.get(sourceId) === topicId) activating.delete(sourceId);
		});
	};
	const defaults = () => [
		{
			id: "explain",
			label: t("preset.explain"),
			prompt: t("preset.explainPrompt"),
			delivery: "draft"
		},
		{
			id: "example",
			label: t("preset.example"),
			prompt: t("preset.examplePrompt"),
			delivery: "draft"
		},
		{
			id: "check",
			label: t("preset.check"),
			prompt: t("preset.checkPrompt"),
			delivery: "draft"
		}
	];
	const lent = {
		ctx,
		t,
		drafts,
		workspace,
		notify,
		failed,
		rowOf
	};
	const actions = () => require.async("./client.topic-actions.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-follow-ups.js","./client.client-topic-title.js"] });
	const unloaded = (error) => {
		failed(error);
		return false;
	};
	return {
		notify,
		workspace,
		drafts,
		observeDraft,
		openTopic(sourceId, topicId) {
			activate(sourceId, topicId);
			workspace.show(sourceId, topicId);
		},
		openHome(sourceId) {
			workspace.show(sourceId);
		},
		openSeparate(sourceId, topicId) {
			activate(sourceId, topicId);
			if (workspace.claims(sourceId, topicId)) return;
			ctx.sidebarRight.openResourceIn(sourceId, require_addresses.topicAddress(topicId), {
				kind: require_addresses.TOPIC_TAB_KIND,
				preferNewPane: true
			});
			workspace.get(sourceId).clear(topicId);
		},
		starter(topicId, prompt) {
			const binding = ctx.sessions.binding(topicId);
			if (binding === void 0) return notify(t("notice.unavailable"));
			if (!appendPrompt(binding, prompt)) return notify(t("notice.refused"));
			ctx.conversation.input.for(binding.ctx).focus();
		},
		draft,
		teach,
		async compose({ sourceId, standalone, prompt, title, quote = "" }, say = notify) {
			let done;
			await enqueue(sourceId, async () => {
				const prepared = await prepare({
					sourceId,
					target: "new",
					...title && { title },
					...standalone && { standalone }
				}, say);
				if (prepared === void 0) return;
				const outcome = await draft({
					sourceId,
					topicId: prepared.topicId,
					quote,
					prompt
				});
				if (outcome.ok) done = prepared.topicId;
				else say(t(outcome.reason === "refused" ? "notice.refused" : "notice.unavailable"));
			});
			return done;
		},
		async ask(request) {
			const text = require_model$1.withoutFollowUps(request.text);
			if (!text.trim()) return notify(t("notice.noReply"));
			const route = require_model$1.askRoute(request.origin, request.fresh === true || !request.origin.topic && config.askTarget?.get() === "new");
			if (route === void 0) {
				notify(t("notice.noSource"));
				return;
			}
			const before = doc === void 0 ? void 0 : placeOf(doc);
			const preset = request.preset;
			const own = request.origin.topic && typeof route.target === "object" && route.target.topicId === request.origin.sessionId;
			const evidence = {
				kind: "chat",
				text,
				...request.messageId === void 0 ? {} : { messageId: request.messageId },
				...own && { own: true }
			};
			const known = typeof route.target === "object" ? route.target.topicId : route.target === "active" ? activating.get(route.sourceId) ?? catalog.get(route.sourceId).getSnapshot().topics.activeTopicId ?? void 0 : void 0;
			const bound = known === void 0 ? void 0 : ctx.sessions.binding(known);
			if (known !== void 0 && bound !== void 0 && preset?.delivery !== "send" && !request.teach && !handoffs.has(route.sourceId) && !rowOf(route.sourceId, known)?.archived) {
				const topicId = known;
				await Promise.resolve();
				workspace.show(route.sourceId, topicId, true);
				const outcome = fill(bound, {
					sourceId: route.sourceId,
					topicId,
					quote: text,
					prompt: preset?.prompt
				}, void 0);
				if (!outcome.ok) return notify(t(outcome.reason === "refused" ? "notice.refused" : "notice.unavailable"));
				await prepare({
					sourceId: route.sourceId,
					target: { topicId },
					evidence
				});
				return;
			}
			return enqueue(route.sourceId, async () => {
				const prepared = await prepare({
					sourceId: route.sourceId,
					target: route.target,
					evidence
				});
				if (prepared === void 0) return;
				const { topicId } = prepared;
				if (request.teach) {
					await teach({
						sourceId: route.sourceId,
						topicId,
						quote: text
					});
					return;
				}
				if (preset?.delivery === "send") {
					workspace.show(route.sourceId, topicId);
					try {
						const result = await ctx.remote.citeciter.deliver({
							topicId,
							preset: preset.id,
							text
						});
						if (!result.ok) failed(result.error);
						else if (!result.value.accepted) notify(t("notice.deliverRefused"));
					} catch (error) {
						failed(error);
					}
					return;
				}
				const outcome = await land({
					sourceId: route.sourceId,
					topicId,
					quote: prepared.draft?.quote ?? text,
					prompt: preset?.prompt
				}, before);
				if (!outcome.ok) notify(t(outcome.reason === "refused" ? "notice.refused" : "notice.unavailable"));
			});
		},
		async openActive(sourceId, fresh) {
			return enqueue(sourceId, async () => {
				const prepared = await prepare({
					sourceId,
					target: fresh || config.askTarget?.get() === "new" ? "new" : "active"
				});
				if (prepared === void 0) return;
				const binding = await bindTopic(sourceId, prepared.topicId);
				if (binding === void 0) notify(t("notice.unavailable"));
				else ctx.conversation.input.for(binding.ctx).focus();
			});
		},
		sendBack: (...args) => actions().then((module) => module.sendBack(lent, ...args)).catch(failed),
		rename: (...args) => actions().then((module) => module.rename(lent, ...args)).catch(unloaded),
		setArchived: (...args) => actions().then((module) => module.setArchived(lent, ...args)).catch(failed),
		remove: (...args) => actions().then((module) => module.remove(lent, ...args)).catch(unloaded),
		presets() {
			return require_model$1.readPresets(config.presets?.get()) ?? defaults();
		}
	};
}

function editQueue(read, write) {
	let pending = Promise.resolve();
	return (change) => {
		const result = pending.then(() => write(change(read())));
		pending = result.then(() => void 0, () => void 0);
		return result;
	};
}

const workspaceStore = (0, _deepseek_ai_dsh_client_store.defineStore)({
	persist: "citeciter.workspace",
	init: () => ({
		tab: "",
		topic: null
	}),
	actions: { remember(state, tab, topic) {
		state.tab = tab;
		state.topic = topic;
	} }
});
let preparing;
let ready;
let words;
let slots;
let remote;
function setTopicWords(value, own, calls) {
	words = value;
	slots = own;
	remote = calls;
	if (ready !== void 0) start(ready);
}
const translate$1 = (module) => words(module.dictionaries);
const start = (module) => {
	translate$1(module);
	module.registerDock(slots);
	module.registerShadows(slots, remote);
};
const load = () => preparing ??= require.async("./client.home-tab.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.shared-board.js","./client.client-ui-controls.module.css.js","./client.client-voice.js","./client.shared-teacher.js","./client.client-drafts.js","./client.shared-profile.js","./client.client-locale-loader.js","./client.client-topic-title.js","./client.client-lessons.js","./client.client-topic-icons.js","./client.client-home-focus.js","./client.client-settings-choices.js","./client.client-follow-ups.js","./client.client-entries.js","./client.shared-notes.js","./client.client-settings-values.js"] }).then((module) => {
	start(module);
	return ready = module;
}).catch((error) => {
	preparing = void 0;
	throw error;
});
const topicOptions = (form) => load().then((module) => module.optionActions(form, translate$1(module)));
const topicWords = () => load().then(translate$1);
const callWatch = () => load().then((module) => module.citerCallWatch);
function preloadWorkspace() {
	load().catch((_unloaded) => void 0);
}
function seat(name) {
	return (0, react.lazy)(() => load().then((module) => ({ default: (props) => (0, react.createElement)(module[name], {
		...props,
		t: translate$1(module)
	}) })));
}
const Page = seat("HomeTab");
const Separate = seat("TopicTab");
const TopicDialogBody = seat("TopicDialogBody");
const loading = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
	"aria-busy": "true",
	style: { height: 40 }
});
function HomeTab(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: loading,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, { ...props })
	});
}
function TopicTab(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: loading,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Separate, { ...props })
	});
}
function TopicConversation(props) {
	return ready === void 0 ? loading : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ready.TopicConversation, { ...props });
}
function FollowUps(props) {
	return ready === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: props.children }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ready.FollowUps, { ...props });
}
function HomeTitle() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		style: {
			display: "inline-flex",
			gap: 6,
			alignItems: "center"
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.CiterIcon, {}), "Citer"]
	});
}
function TopicTitle({ useTabInfo, useTopics, t }) {
	const topicId = require_addresses.parseTopicAddress(useTabInfo().tab.contentId);
	const row = useTopics((snapshot) => snapshot.topics.topics.find((topic) => topic.topicId === topicId));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: require_title.topicTitle(row, t("topic.untitled")) });
}

var actions_module_css_default = {
	"jumpLabel": "GIZmgG_jumpLabel",
	"pillAction": "GIZmgG_pillAction",
	"pillChevron": "GIZmgG_pillChevron",
	"read": "GIZmgG_read",
	"replyAnchor": "GIZmgG_replyAnchor",
	"userAnchor": "GIZmgG_userAnchor"
};

const MAX_QUOTE = 2e4;
function quoted$1(text, cut) {
	if (text.length <= 2e4) return text;
	cut();
	return text.slice(0, MAX_QUOTE).replace(/[\uD800-\uDBFF]$/u, "");
}

const quoted = (text, notify, t) => quoted$1(text, () => notify(t("notice.quoteCut")));
function useSessionFacts(props) {
	const { sessionId, useSession, useSessions } = props;
	const subagent = useSession((session) => session.subagent !== null);
	const topic = useSessions((state) => require_model$1.isTopicSession(state.byId[sessionId]));
	const side = useSessions((state) => state.byId[sessionId]?.origin === "side");
	const parentId = useSessions((state) => state.byId[sessionId]?.parentId);
	return {
		visible: !subagent && (topic || !side),
		origin: {
			sessionId,
			topic,
			parentId
		}
	};
}
function AskAction(props) {
	const { readText, clearSelection, dismiss, ask, openAskMenu, notify, t } = props;
	const facts = useSessionFacts(props);
	const opener = (0, react.useId)();
	const portal = props.useDocumentPortal();
	const asks = props.useEntries((value) => require_entries.entryEnabled(value, "selection"));
	const teaches = props.useEntries((value) => require_entries.entryEnabled(value, "teach"));
	if (!facts.visible) return null;
	const read = () => {
		const text = readText();
		if (text === null || text.trim() === "") {
			dismiss();
			return;
		}
		return quoted(text, notify, t);
	};
	const keep = (event) => {
		event.preventDefault();
	};
	const button = (label, teach) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		className: actions_module_css_default.pillAction,
		onPointerEnter: preloadWorkspace,
		onFocus: preloadWorkspace,
		onPointerDown: keep,
		onClick: () => {
			const text = read();
			if (text === void 0) return;
			ask({
				origin: facts.origin,
				text,
				teach
			});
			clearSelection();
			dismiss();
		},
		children: label
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [asks && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [button(t("ask.button")), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		className: `${actions_module_css_default.pillAction} ${actions_module_css_default.pillChevron}`,
		"aria-label": t("ask.more"),
		"aria-haspopup": "menu",
		onPointerDown: keep,
		onClick: (event) => {
			const text = read();
			if (text === void 0) return;
			const rect = event.currentTarget.getBoundingClientRect();
			openAskMenu({
				origin: facts.origin,
				text,
				done: () => {
					clearSelection();
					dismiss();
				}
			}, {
				x: rect.left,
				y: rect.bottom + 4
			}, opener);
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ChevronDownIcon, {})
	})] }), teaches && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
		label: t("teach.tip"),
		portal,
		side: "top",
		children: button(t("teach.button"), true)
	})] });
}
function SendBackSelection(props) {
	const { readText, clearSelection, dismiss, sendBack, notify, sessionId, useSessions, t } = props;
	if (!useSessions((state) => require_model$1.isTopicSession(state.byId[sessionId]))) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		className: actions_module_css_default.pillAction,
		onPointerDown: (event) => {
			event.preventDefault();
		},
		onClick: () => {
			const text = readText();
			if (text === null || text.trim() === "") {
				dismiss();
				return;
			}
			sendBack(sessionId, quoted(text, notify, t));
			clearSelection();
			dismiss();
		},
		children: t("sendBack.button")
	});
}
function SourceAnchor({ sessionId, messageId, registerAnchor, children, t }) {
	const label = (0, react.useRef)(null);
	const user = children === void 0;
	const mount = (0, react.useMemo)(() => {
		let remove;
		let fade;
		return (node) => {
			remove?.();
			fade?.cancel();
			if (node === null) return;
			remove = registerAnchor(sessionId, messageId, (reason) => {
				node.scrollIntoView({
					block: "center",
					inline: "nearest",
					behavior: "instant"
				});
				node.focus({ preventScroll: true });
				const status = label.current;
				if (status === null) return;
				fade?.cancel();
				status.textContent = t(reason ? "source.reason" : user ? "source.question" : "source.answer");
				const reduced = node.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
				fade = status.animate([
					{ opacity: 1 },
					{
						opacity: 1,
						offset: .94
					},
					{ opacity: reduced ? 1 : 0 }
				], { duration: 3e3 });
				fade.onfinish = () => {
					status.textContent = "";
				};
			});
		};
	}, [
		sessionId,
		messageId,
		registerAnchor,
		user,
		t
	]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		ref: mount,
		tabIndex: -1,
		className: user ? actions_module_css_default.userAnchor : actions_module_css_default.replyAnchor,
		children: [children, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			ref: label,
			role: "status",
			"aria-atomic": "true",
			className: actions_module_css_default.jumpLabel
		})]
	});
}
function ReplyAction(props) {
	const { messageId, useChat, useDocumentPortal, ask, sendBack, explainPreset, notify, t } = props;
	const facts = useSessionFacts(props);
	const nodes = useChat((snapshot) => snapshot.nodes);
	const portal = useDocumentPortal();
	const enabled = props.useEntries((value) => require_entries.entryEnabled(value, "reply"));
	if (!facts.visible) return null;
	const text = () => {
		const found = require_model$1.replyText(nodes.values(), messageId);
		if (found === void 0) notify(t("notice.noReply"));
		return found === void 0 ? void 0 : quoted(found, notify, t);
	};
	if (facts.origin.topic) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
		look: "message",
		label: t("sendBack.action"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.SendBackIcon, {}),
		portal,
		tooltipSide: "top",
		onClick: () => {
			const found = text();
			if (found !== void 0) sendBack(facts.origin.sessionId, found);
		}
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SourceAnchor, {
		sessionId: props.sessionId,
		messageId,
		registerAnchor: props.registerAnchor,
		t,
		children: enabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
			look: "message",
			label: t("explain.action"),
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ExplainIcon, {}),
			portal,
			tooltipSide: "top",
			onPointerEnter: preloadWorkspace,
			onFocus: preloadWorkspace,
			onClick: () => {
				const found = text();
				if (found !== void 0) ask({
					origin: facts.origin,
					text: found,
					messageId,
					preset: explainPreset()
				});
			}
		})
	});
}
function HeaderButton({ sessionId, useSession, useSessions, useEntries, useDocumentPortal, openHome, t }) {
	const subagent = useSession((session) => session.subagent !== null);
	const topic = useSessions((state) => require_model$1.isTopicSession(state.byId[sessionId]));
	const portal = useDocumentPortal();
	const enabled = useEntries((value) => require_entries.entryEnabled(value, "header"));
	if (subagent || topic || !enabled) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
		label: t("header.open"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.CiterIcon, {}),
		portal,
		onPointerEnter: preloadWorkspace,
		onFocus: preloadWorkspace,
		onClick: () => {
			openHome(sessionId);
		}
	});
}
function ReadAction({ absolutePath, sessionId, useEntries, canRead, openWorkspace, t }) {
	if (!useEntries((value) => require_entries.entryEnabled(value, "file")) || !canRead(absolutePath)) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
		size: "sm",
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
		className: actions_module_css_default.read,
		onClick: () => {
			openWorkspace(sessionId, absolutePath);
		},
		children: t("reader.open")
	});
}

function sourceLinks(ctx, t) {
	const anchors = /* @__PURE__ */ new Map();
	const key = (sessionId, id) => `${sessionId}\n${id}`;
	return {
		register(sessionId, id, reveal) {
			const address = key(sessionId, id);
			anchors.set(address, reveal);
			return () => {
				if (anchors.get(address) === reveal) anchors.delete(address);
			};
		},
		async jump(sourceId, quote, reason = false) {
			const binding = ctx.sessions.binding(sourceId);
			const unavailable = () => {
				ctx.contextMenus.notify(t("notice.missingMessage"), false);
			};
			if (ctx.sidebarRight.mounted.getSnapshot() !== sourceId || binding === void 0) return unavailable();
			const find = () => {
				const id = quote.messageId ?? (quote.seq === void 0 ? void 0 : require_model$1.messageAt(ctx.uiConversation.binding(binding).target("chat").getSnapshot()?.nodes.values() ?? [], quote.seq));
				return id === void 0 ? void 0 : anchors.get(key(sourceId, id));
			};
			if (find() === void 0 && quote.seq !== void 0) try {
				await binding.session.loadThrough(quote.seq);
			} catch (_historyFailed) {
				return unavailable();
			}
			if (ctx.sidebarRight.mounted.getSnapshot() !== sourceId) return unavailable();
			if (ctx.sidebarRight.isFullscreen()) {
				ctx.sidebarRight.exitFullscreen();
				if (ctx.sidebarRight.isFullscreen()) ctx.sidebarRight.toggleExpanded();
			}
			requestAnimationFrame(() => {
				const reveal = find();
				if (reveal === void 0 || ctx.sidebarRight.mounted.getSnapshot() !== sourceId) unavailable();
				else reveal(reason);
			});
		}
	};
}

const LOCALE_NAMESPACE = "citeciter";
const en$1 = {
	"home.title": "Citer",
	"home.guide": "Topics of this conversation",
	"topic.context": "Context statistics",
	"topic.chat": "Back to chat",
	"home.library": "Library",
	"topic.untitled": "New Topic",
	"source.answer": "You quoted this answer",
	"source.question": "You quoted this message",
	"source.reason": "Reason for this change",
	"changes.explain": "Explain these changes",
	"menu.open": "Open",
	"menu.separate": "Open in new tab",
	"menu.rename": "Rename",
	"menu.archive": "Archive",
	"menu.restore": "Restore",
	"menu.delete": "Delete…",
	"menu.board": "Open board",
	"notes.save": "Save to Obsidian",
	"ask.button": "Ask Citer",
	"ask.more": "More ways to ask Citer",
	"ask.newTopic": "Ask in new Topic",
	"teach.button": "Teach me",
	"teach.tip": "Sends now for a board lecture",
	"explain.action": "Explain in Citer",
	"sendBack.action": "Send to main conversation",
	"sendBack.button": "Send to main",
	"header.open": "Citer",
	"reader.open": "Read with Citer",
	"reader.title": "Reader",
	"panel.title": "Citer Topics",
	"shortcut.open": "Open Citer",
	"shortcut.ask": "Ask Citer in the active Topic",
	"notice.prepareFailed": "Citer could not prepare the Topic: {message}",
	"notice.unavailable": "The Topic could not be opened.",
	"notice.refused": "The Topic is sending a message; try again when it finishes.",
	"notice.noReply": "This reply is not loaded; scroll to it and try again.",
	"notice.quoteCut": "Only the first 20,000 characters of this text are quoted.",
	"notice.sentBack": "Added to the main conversation’s input.",
	"notice.sendBackFailed": "The main conversation’s input is busy.",
	"notice.noSource": "The main conversation of this Topic is not open.",
	"notice.sourceArchived": "That conversation is archived. Restore it on the left first.",
	"notice.sourceClosed": "That conversation cannot be opened from here. Find it on the left.",
	"notice.missingMessage": "The quoted message is unavailable. Open Chat in the main conversation and try again.",
	"notice.archived": "Topic archived.",
	"notice.restored": "Topic restored.",
	"notice.undo": "Undo",
	"notice.deleted": "Topic deleted.",
	"notice.deletePending": "Deletion is incomplete. Retry from the Topic list.",
	"notice.deleteIntact": "Deletion could not start. The Topic and its files are unchanged.",
	"notice.actionFailed": "Citer could not finish: {message}",
	"notice.unreachable": "the connection to DSH is down. Try again once it is back.",
	"notice.deliverRefused": "Citer did not send: the Topic is busy or its model is unavailable.",
	"settings.title": "Citer",
	"preset.explain": "Explain",
	"preset.explainPrompt": "Explain this passage.",
	"preset.example": "Give an example",
	"preset.examplePrompt": "Give a concrete example of this.",
	"preset.check": "Check it",
	"preset.checkPrompt": "Is this correct? Check it against the conversation.",
	"profile.title": "My profile",
	"profile.loadError": "Could not open your profile.",
	"profile.retry": "Retry"
};
const zh$1 = {
	"home.title": "Citer",
	"home.guide": "当前对话的 Topic",
	"topic.context": "上下文统计",
	"topic.chat": "返回对话",
	"home.library": "文库",
	"topic.untitled": "新 Topic",
	"source.answer": "你引用的回答",
	"source.question": "你引用的提问",
	"source.reason": "这次改动的原因",
	"changes.explain": "讲讲这次改动",
	"menu.open": "打开",
	"menu.separate": "在新标签页中打开",
	"menu.rename": "重命名",
	"menu.archive": "归档",
	"menu.restore": "恢复",
	"menu.delete": "删除…",
	"menu.board": "打开黑板",
	"notes.save": "存进 Obsidian",
	"ask.button": "问 Citer",
	"ask.more": "更多提问方式",
	"ask.newTopic": "在新 Topic 中提问",
	"teach.button": "上黑板讲",
	"teach.tip": "直接发送，用黑板讲",
	"explain.action": "在 Citer 中讲解",
	"sendBack.action": "回传主对话",
	"sendBack.button": "回传主对话",
	"header.open": "Citer",
	"reader.open": "用 Citer 阅读",
	"reader.title": "阅读器",
	"panel.title": "Citer Topic",
	"shortcut.open": "打开 Citer",
	"shortcut.ask": "在当前 Topic 中问 Citer",
	"notice.prepareFailed": "Citer 无法准备 Topic：{message}",
	"notice.unavailable": "无法打开这个 Topic。",
	"notice.refused": "Topic 正在发送消息，请在完成后再试。",
	"notice.noReply": "这条回答尚未加载，请滚动到它再试。",
	"notice.quoteCut": "这段文字超过 2 万字，只引用了前 2 万字。",
	"notice.sentBack": "已放入主对话的输入框。",
	"notice.sendBackFailed": "主对话的输入框正忙。",
	"notice.noSource": "这个 Topic 的主对话没有打开。",
	"notice.sourceArchived": "那个对话已归档，先在左侧恢复它。",
	"notice.sourceClosed": "那个对话从这里打不开，请在左侧找到它。",
	"notice.missingMessage": "未能定位这条引用，请在主对话中打开聊天视图后重试。",
	"notice.archived": "Topic 已归档。",
	"notice.restored": "Topic 已恢复。",
	"notice.undo": "撤销",
	"notice.deleted": "Topic 已删除。",
	"notice.deletePending": "删除未完成，请在 Topic 列表中重试。",
	"notice.deleteIntact": "未能开始删除，Topic 和文件均保持原样。",
	"notice.actionFailed": "Citer 未能完成操作：{message}",
	"notice.unreachable": "和 DSH 的连接断了，连上后再试一次。",
	"notice.deliverRefused": "Citer 没有发送：Topic 正忙，或其模型不可用。",
	"settings.title": "Citer",
	"preset.explain": "讲解",
	"preset.explainPrompt": "请讲解这段内容。",
	"preset.example": "举个例子",
	"preset.examplePrompt": "请为这段内容举一个具体的例子。",
	"preset.check": "帮我核对",
	"preset.checkPrompt": "这段内容对吗？请对照对话核对。",
	"profile.title": "我的档案",
	"profile.loadError": "无法打开档案。",
	"profile.retry": "重试"
};
const DICTIONARIES = {
	en: en$1,
	zh: zh$1
};

const KNOWN_KINDS = /* @__PURE__ */ new Set([
	"topic",
	"board",
	"doc"
]);
const PREFIX = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/`;
const BOARD_TAB_KIND = "citeciter-board";
function resourceKindOf(address) {
	if (!address.startsWith(PREFIX)) return void 0;
	const rest = address.slice(PREFIX.length);
	const end = rest.indexOf("/");
	const kind = end < 0 ? rest : rest.slice(0, end);
	return KNOWN_KINDS.has(kind) ? kind : void 0;
}
async function resourceFailure(message) {
	const { RemoteError } = await require.async("./client.lib.js");
	return {
		ok: false,
		error: new RemoteError("gateway/internal", message, {})
	};
}
function createCiteciterResources() {
	const routes = /* @__PURE__ */ new Map();
	const waiters = /* @__PURE__ */ new Map();
	function routeOf(kind, signal) {
		const present = routes.get(kind);
		if (present !== void 0 || signal.aborted) return Promise.resolve(present);
		return new Promise((resolve) => {
			const waiting = waiters.get(kind) ?? /* @__PURE__ */ new Set();
			waiters.set(kind, waiting);
			const settle = () => {
				waiting.delete(settle);
				signal.removeEventListener("abort", settle);
				resolve(routes.get(kind));
			};
			waiting.add(settle);
			signal.addEventListener("abort", settle, { once: true });
		});
	}
	return {
		provider: {
			protocol: require_addresses.RESOURCE_PROTOCOL,
			async *open(address, ctx) {
				const kind = resourceKindOf(address);
				if (kind === void 0) {
					yield resourceFailure(`citeciter: unknown resource address "${address}"`);
					return;
				}
				const route = await routeOf(kind, ctx.signal);
				if (route === void 0 || ctx.signal.aborted) return;
				for await (const frame of route(address, ctx)) {
					yield frame.ok ? {
						ok: true,
						value: {
							kind,
							value: frame.value
						}
					} : frame;
					if (ctx.signal.aborted) return;
				}
			}
		},
		route(kind, open) {
			if (routes.has(kind)) throw new Error(`citeciter: resource kind "${kind}" already has a route`);
			const erased = open;
			routes.set(kind, erased);
			for (const settle of [...waiters.get(kind) ?? []]) settle();
			return () => {
				if (routes.get(kind) === erased) routes.delete(kind);
			};
		}
	};
}

function createMenuStores() {
	return {
		dialog: (0, _deepseek_ai_dsh_client_store.createSnapshotStore)(null),
		renameRequest: (0, _deepseek_ai_dsh_client_store.createSnapshotStore)(null)
	};
}
function registerMenus(ctx, deps) {
	const { t, controller, stores, feeds, reader, openBoard } = deps;
	let renameSeq = 0;
	const topicActions = (topic) => [
		...topic.surface === "home" || topic.surface === "tab" ? [{
			id: "citeciter.open",
			label: t("menu.open"),
			run: () => {
				controller.openTopic(topic.sourceId, topic.topicId);
			}
		}] : [],
		{
			id: "citeciter.rename",
			label: t("menu.rename"),
			run: () => {
				if (topic.surface === "home") stores.renameRequest.set({
					topicId: topic.topicId,
					seq: renameSeq += 1
				});
				else stores.dialog.set({
					kind: "rename",
					topic
				});
			}
		},
		{
			id: "citeciter.archive",
			label: t(topic.archived ? "menu.restore" : "menu.archive"),
			run: () => controller.setArchived(topic, !topic.archived)
		},
		...topic.surface === "separate" ? [] : [{
			id: "citeciter.separate",
			label: t("menu.separate"),
			run: () => {
				controller.openSeparate(topic.sourceId, topic.topicId);
			}
		}],
		...topic.surface === "workspace" || topic.surface === "separate" ? [
			...topic.toggleContext ? [{
				id: "citeciter.context",
				label: t(topic.context ? "topic.chat" : "topic.context"),
				run: topic.toggleContext
			}] : [],
			{
				id: "citeciter.library",
				label: t("home.library"),
				separatorBefore: true,
				run: () => {
					reader.openLibrary(topic.sourceId);
				}
			},
			{
				id: "citeciter.profile",
				label: t("profile.title"),
				run: deps.openProfile
			}
		] : [],
		{
			id: "citeciter.delete",
			label: t("menu.delete"),
			danger: true,
			separatorBefore: true,
			run: () => {
				stores.dialog.set({
					kind: "delete",
					topic
				});
			}
		}
	];
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.ask",
		target: "citeciterAsk",
		order: 0,
		observe: () => [deps.entries],
		resolve: (request) => !require_entries.entryEnabled(deps.entries.getSnapshot(), "selection") ? [] : [...controller.presets().map((preset) => ({
			id: `citeciter.preset.${preset.id}`,
			label: preset.label,
			run: () => {
				controller.ask({
					origin: request.origin,
					text: request.text,
					preset
				});
				request.done();
			}
		})), {
			id: "citeciter.ask.new",
			label: t("ask.newTopic"),
			separatorBefore: true,
			run: () => {
				controller.ask({
					origin: request.origin,
					text: request.text,
					fresh: true
				});
				request.done();
			}
		}]
	}), "citeciter: Ask menu");
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.topic",
		target: "citeciterTopic",
		order: 0,
		resolve: topicActions
	}), "citeciter: Topic menu");
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.tab",
		target: "tab",
		order: 50,
		resolve: ({ sessionId, tab }) => {
			if (tab.kind !== "citeciter-topic") return [];
			const topicId = require_addresses.parseTopicAddress(tab.contentId);
			if (topicId === void 0) return [];
			const row = feeds.get(sessionId).getSnapshot().topics.topics.find((topic) => topic.topicId === topicId);
			const target = {
				topicId,
				sourceId: sessionId,
				title: row?.title ?? "",
				archived: row?.archived ?? false,
				surface: "separate"
			};
			return [...row?.lecture === void 0 || ctx.sidebarRightTabs.get("citeciter-board") === void 0 ? [] : [{
				id: "citeciter.board",
				label: t("menu.board"),
				run: () => {
					openBoard(sessionId, topicId);
				}
			}], ...topicActions(target)];
		}
	}), "citeciter: Topic tab menu");
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.read",
		target: "file",
		order: 60,
		observe: () => [deps.entries],
		resolve: ({ sessionId, path }) => require_entries.entryEnabled(deps.entries.getSnapshot(), "file") && reader.canRead(path) ? [{
			id: "citeciter.read",
			label: t("reader.open"),
			run: () => {
				reader.openWorkspace(sessionId, path);
			}
		}] : []
	}), "citeciter: file menu");
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.header",
		target: "sessionHeader",
		order: 60,
		observe: () => [deps.entries],
		resolve: ({ sessionId }) => !require_entries.entryEnabled(deps.entries.getSnapshot(), "header") ? [] : [{
			id: "citeciter.open",
			label: t("shortcut.open"),
			run: () => {
				controller.openHome(sessionId);
			}
		}]
	}), "citeciter: header menu");
}
function DialogHost(props) {
	const dialog = props.useDialog((value) => value);
	if (dialog === null) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicDialogBody, {
			...props,
			dialog
		}, `${dialog.topic.topicId}:${dialog.kind}`)
	});
}

var Conversion = class {
	#open;
	#changed;
	#tabs = /* @__PURE__ */ new Map();
	#listeners = /* @__PURE__ */ new Set();
	#current;
	#state;
	constructor(open, changed) {
		this.#open = open;
		this.#changed = changed;
	}
	bindTab(sourceId, signal) {
		this.#tabs.set(sourceId, signal);
		return () => {
			if (this.#tabs.get(sourceId) === signal) this.#tabs.delete(sourceId);
		};
	}
	snapshot = () => this.#state;
	subscribe = (listener) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};
	#set(state) {
		this.#state = state;
		for (const listener of this.#listeners) listener();
	}
	stop() {
		this.#current?.abort();
	}
	async start(owner) {
		if (this.#current) return;
		const lifetime = typeof owner === "string" ? this.#tabs.get(owner) : owner;
		if (!lifetime || lifetime.aborted) {
			this.#set({ type: "failed" });
			return;
		}
		this.#current = new AbortController();
		const signal = AbortSignal.any([lifetime, this.#current.signal]);
		this.#set({ type: "discovering" });
		try {
			for await (const frame of this.#open(signal)) {
				if (signal.aborted) break;
				this.#set(frame);
				if (frame.type === "done") {
					this.#changed();
					return;
				}
			}
		} catch (_streamLost) {} finally {
			this.#current = void 0;
		}
		this.#set({ type: signal.aborted ? "paused" : "failed" });
	}
};

function registerMigration(ctx, host, reader) {
	const register = require_profile.lazyLocale(ctx, "citeciterMigration");
	let translate;
	const t = (key, params) => translate(key, params);
	const views = async () => {
		const module = await require.async("./client.views.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-settings-settings.module.css.js"] });
		translate = register(module.dictionaries);
		return module;
	};
	const Card = (0, react.lazy)(() => views().then((module) => ({ default: module.Card })));
	const Report = (0, react.lazy)(() => views().then((module) => ({ default: module.Report })));
	const Notice = (0, react.lazy)(() => views().then((module) => ({ default: module.Notice })));
	const service = ctx.remote.citeciter;
	const listeners = /* @__PURE__ */ new Set();
	const changed = () => {
		for (const listener of listeners) listener();
	};
	const run = new Conversion((signal) => service.migration({ action: "copy" }, signal), changed);
	ctx.effect(() => () => {
		run.stop();
	}, "citeciter: migration progress");
	const client = {
		run,
		changed,
		status: (signal) => service.migrationStatus({}, signal),
		issues: (signal) => service.migrationIssues({}, signal),
		dismiss: () => service.migrationDismiss({}),
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
	const details = (topicId, signal) => service.migrationDetails({ topicId }, signal);
	return {
		Lifetime({ sourceId, signal }) {
			(0, react.useEffect)(() => run.bindTab(sourceId, signal), [sourceId, signal]);
			return null;
		},
		HomeCard: ({ sourceId }) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, {
				sourceId,
				t,
				client
			})
		}),
		Settings: () => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Report, {
				t,
				client
			})
		}),
		TopicNotice: ({ sourceId, topicId }) => !topicId.startsWith("citeciter-") ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Notice, {
				t,
				topicId,
				sourceId,
				details,
				open: reader.openDocument,
				draft: host.draft
			}, topicId)
		})
	};
}

function registerNotes(ctx, config) {
	const t = ctx.locale.bind("citeciter");
	const register = require_profile.lazyLocale(ctx, "citeciterNotes");
	const enabled = () => config.notesEnabled?.get() === true && !!config.obsidianVault?.get();
	const subscribe = (changed) => {
		const off = [config.notesEnabled, config.obsidianVault].map((field) => field?.subscribe(changed));
		return () => {
			for (const stop of off) stop?.();
		};
	};
	const create = () => require.async("./client.save.js").then((module) => module.createNotes(ctx, register(module.dictionaries), enabled));
	let instance;
	const load = () => instance ??= create();
	const Button = (0, react.lazy)(async () => ({ default: (await load()).Button }));
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.notes",
		target: "citeciterTopic",
		order: -2,
		resolve: (topic) => enabled() && (topic.surface === "workspace" || topic.surface === "separate") ? [{
			id: "citeciter.saveNote",
			label: t("notes.save"),
			run: () => {
				load().then((client) => client.start(topic.topicId, true)).catch((error) => {
					instance = void 0;
					ctx.contextMenus.notify(t("notice.actionFailed", { message: String(error) }), false);
				});
			}
		}] : []
	}), "citeciter: save a note");
	return function SaveNote({ topicId }) {
		return (0, react.useSyncExternalStore)(subscribe, enabled) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, { topicId })
		}) : null;
	};
}

const PAGE_ID = "citeciter";
function registerPage(ctx, deps, conversation) {
	const wants = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)(void 0);
	let layout;
	let origin;
	let seq = 0;
	const shown = () => layout?.panelInfo.getSnapshot().activePanelId === PAGE_ID;
	const want = (value) => shown() && (wants.set({
		...value,
		seq: ++seq
	}), true);
	ctx.effect(() => ctx.sidebarRight.mounted.subscribe(() => {
		origin = ctx.sidebarRight.mounted.getSnapshot() ?? origin;
	}));
	ctx.inject(["layout"], (scope) => {
		const own = layout = scope.get("layout");
		const Shell = (0, react.lazy)(() => require.async("./client.load.js").then((bridge) => bridge.loadShell()).then((module) => ({ default: module.shell({
			...deps(),
			wants,
			origin: () => origin,
			layout: own,
			conversation
		}) })));
		scope.slots.inject("main", () => scope.slots.register({
			name: "main",
			key: PAGE_ID,
			children: { "citeciter.page.conversation": {
				kind: "single",
				scope: "session"
			} },
			inject: () => ({})
		}, (props) => (0, react.createElement)(react.Suspense, null, (0, react.createElement)(Shell, props))));
		scope.slots.inject("sidebar.panellist", () => scope.slots.register({
			name: "sidebar.panellist",
			id: PAGE_ID,
			order: 40,
			label: "Citer"
		}, require_icons.CiterIcon));
	});
	return {
		shown,
		stage: want,
		topic: (sourceId, topicId, talk) => want({
			sourceId,
			topicId,
			talk
		}),
		leave() {
			if (shown()) layout.selectPanel(null);
		}
	};
}

const KEY = "citeciter.reader.names";
function storage() {
	try {
		return window.localStorage;
	} catch (_blocked) {
		return;
	}
}
function storedNames(store) {
	try {
		const rows = JSON.parse(store?.getItem(KEY) ?? "[]");
		return new Map(Array.isArray(rows) ? rows.filter((row) => typeof row?.[0] === "string" && typeof row[1] === "string") : []);
	} catch (_corrupt) {
		return /* @__PURE__ */ new Map();
	}
}
function storeName(store, address, title) {
	const names = storedNames(store);
	names.delete(address);
	if (title) names.set(address, title);
	try {
		store?.setItem(KEY, JSON.stringify([...names].slice(-60)));
	} catch (_quota) {}
}

const prefix = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/doc/`;
const id$1 = "@kirkchinese/dsh-citeciter/reader";
function readerTitleKey(address) {
	return address === prefix + "library" ? "home.library" : "reader.title";
}
function ReaderTitle({ useTabInfo, t, subscribeTitle, getTitle }) {
	const { tab } = useTabInfo();
	const value = (0, react.useSyncExternalStore)(subscribeTitle, () => getTitle(tab.contentId)) ?? t(readerTitleKey(tab.contentId));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		title: value,
		"data-citer-doc-title": "",
		style: {
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap"
		},
		children: value
	});
}
function registerReader(ctx, host, config, feeds, floats) {
	const t = ctx.locale.bind(LOCALE_NAMESPACE);
	const workspaces = /* @__PURE__ */ new Map();
	const hints = /* @__PURE__ */ new Map();
	const names = storedNames(storage());
	const listeners = /* @__PURE__ */ new Set();
	const titles = {
		getTitle: (address) => names.get(address),
		setTitle(address, title) {
			if (names.get(address) === title) return;
			names.set(address, title);
			storeName(storage(), address, title);
			for (const listener of listeners) listener();
		},
		subscribeTitle(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
	const open = (sourceId, address, beside) => {
		ctx.sidebarRight.openResourceIn(sourceId, address, {
			kind: require_addresses.DOC_TAB_KIND,
			...beside !== void 0 && { preferNewPane: true }
		});
	};
	const entry = {
		canRead: (path) => require_reader.readerFormat(path) !== void 0,
		openWorkspace(sourceId, path) {
			if (!entry.canRead(path)) return;
			const address = prefix + "workspace/" + require_new_id.newId();
			workspaces.set(address, {
				sourceId,
				path
			});
			titles.setTitle(address, path.split(/[\\/]/u).at(-1));
			open(sourceId, address);
		},
		openLibrary(sourceId) {
			open(sourceId, prefix + "library");
		},
		openDocument(sourceId, documentId, revision, anchor, title, hint) {
			const address = `${prefix}${documentId}/${revision}`;
			if (title) titles.setTitle(address, title);
			if (host.stage?.({
				sourceId,
				...hint?.topicId && { topicId: hint.topicId },
				stage: "document",
				document: {
					documentId,
					revision
				},
				title: title ?? titles.getTitle(address),
				hint: {
					anchor,
					...hint
				}
			})) return;
			hints.set(address, {
				anchor,
				...hint
			});
			open(sourceId, address, hint?.beside);
		},
		openBeside(...args) {
			reader().then((loaded) => loaded.client.beside(entry, ...args)).catch((_unloaded) => void 0);
		},
		openCitation(...args) {
			reader().then((loaded) => loaded.client.citation(entry, ...args)).catch((_unloaded) => void 0);
		},
		forgetTopic(topicId) {
			loaded?.then((value) => value.client.links.forget(topicId)).catch((_unloaded) => void 0);
		},
		stage: () => reader().then((value) => ({
			...value,
			injected
		}))
	};
	ctx.effect(() => host.routeResources("doc", async function* (address) {
		if (!address.startsWith(prefix)) yield resourceFailure("Invalid reader address");
		else yield {
			ok: true,
			value: { address }
		};
	}), "citeciter: document resources");
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: id$1,
		kind: require_addresses.DOC_TAB_KIND,
		patterns: [`${prefix}**`],
		title: (address) => titles.getTitle(address) ?? t(readerTitleKey(address))
	}), "citeciter: reader tab type");
	ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: id$1,
		locale: LOCALE_NAMESPACE,
		inject: () => titles
	}, ReaderTitle));
	const injected = {
		feeds,
		floats,
		entry,
		isTopic: host.isTopicSession,
		setTitle: titles.setTitle,
		modelGroups: host.modelGroups,
		openFile: host.openFile,
		openTopic: host.openTopic,
		route(sourceId, address) {
			const workspace = workspaces.get(address);
			if (workspace?.sourceId === sourceId) return {
				sourceId,
				path: workspace.path
			};
			const [documentId, revision] = address.slice(prefix.length).split("/");
			if (!documentId || !revision || documentId === "workspace") return void 0;
			return {
				sourceId,
				documentId,
				revision
			};
		},
		destination: (address) => hints.get(address),
		forget(address) {
			names.delete(address);
			storeName(storage(), address);
			hints.delete(address);
			workspaces.delete(address);
		}
	};
	let disposed = false;
	ctx.effect(() => () => {
		disposed = true;
	}, "citeciter: reader lifetime");
	const load = async () => {
		const surface = await require.async("./client.surface.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-streams.js","./client.client-entries.js","./client.client-ui-buttons.module.css.js","./client.client-float-place.js"] });
		if (disposed) throw new Error("Reader was unloaded");
		ctx.effect(() => ctx.locale.register("citeciterReader", surface.dictionaries), "citeciter: reader dictionary");
		return {
			surface,
			client: surface.makeClient(ctx, host, config),
			t: ctx.locale.bind("citeciterReader")
		};
	};
	let loaded;
	const reader = () => loaded ??= load();
	const Tab = (0, react.lazy)(async () => {
		const { surface, client, t } = await reader();
		return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(surface.ReaderTab, {
			...props,
			client,
			t
		}) };
	});
	const Links = (0, react.lazy)(async () => {
		const { surface, client, t } = await reader();
		return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(surface.Citations, {
			...props,
			client,
			t
		}) };
	});
	function ReaderTab(props) {
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tab, { ...props })
		});
	}
	function Citations(props) {
		return props.useSessions((state) => props.isTopic(state.byId[props.sessionId])) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Links, { ...props })
		}) : null;
	}
	ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: id$1,
		locale: LOCALE_NAMESPACE,
		inject: () => injected
	}, ReaderTab));
	ctx.slots.inject("conversation.chat.assistant-actions", () => ctx.slots.register({
		name: "conversation.chat.assistant-actions",
		id: "citeciter.citations",
		order: 32,
		locale: LOCALE_NAMESPACE,
		inject: () => injected
	}, Citations));
	return entry;
}

function createFloats() {
	const panels = /* @__PURE__ */ new Map();
	return {
		taken: (sessionId) => [...panels.values()].filter((panel) => panel.sessionId === sessionId).map((panel) => panel.measure()).filter((rect) => rect !== void 0 && rect.width > 0),
		report(sessionId, tabId, measure) {
			if (measure === void 0) panels.delete(`${sessionId} ${tabId}`);
			else panels.set(`${sessionId} ${tabId}`, {
				sessionId,
				measure
			});
		}
	};
}

function boardClient(ctx) {
	let writeVoice;
	let writeSpeed;
	let writeView;
	ctx.inject(["configForms"], (scope) => {
		const form = scope.configForms.get("citeciter");
		scope.effect(() => {
			writeVoice = (on) => form.set("boardVoice", on);
			writeSpeed = (rate) => form.set("boardSpeed", rate);
			writeView = (view) => form.set("codeView", view);
			return () => {
				writeVoice = void 0;
				writeSpeed = void 0;
				writeView = void 0;
			};
		}, "citeciter: voice setting");
	});
	return {
		async screen(input) {
			const result = await ctx.remote.citeciter.boardScreen(input);
			if (!result.ok) throw new Error(result.error.message);
			return result.value.url;
		},
		positions: /* @__PURE__ */ new Map(),
		codeView: (view) => writeView?.(view) ?? Promise.resolve(false),
		async file(topicId, file, signal) {
			const result = await ctx.remote.citeciter.codeFile({
				topicId,
				file
			}, signal);
			if (!result.ok) throw new Error(result.error.message);
			return result.value;
		},
		played: /* @__PURE__ */ new Map(),
		boards: /* @__PURE__ */ new Set(),
		voice: (on) => writeVoice?.(on) ?? Promise.resolve(false),
		speed: (rate) => writeSpeed?.(rate) ?? Promise.resolve(false),
		async claimVoice(topicId) {
			const result = await ctx.remote.citeciter.claimVoice({ topicId });
			return result.ok && result.value.ok;
		},
		answer: async (input) => (await ctx.remote.citeciter.profileAnswer(input)).ok,
		lecture: (topicId) => ctx.remote.$stream({
			name: `citeciter lecture ${topicId}`,
			open: (signal) => ctx.remote.citeciter.lecture({ topicId }, signal),
			ended: () => require_streams.carrierLost("citeciter lecture stream ended")
		}),
		async captureReply(input, signal) {
			const result = await ctx.remote.citeciter.captureReply(input, signal);
			if (!result.ok) throw new Error(result.error.message);
		},
		speak: (input, signal) => ctx.remote.citeciter.speak(input, signal)
	};
}

const en = {
	title: "Board",
	titleOf: "Board · {title}",
	loading: "Preparing the board…",
	failed: "The board could not open: {message}",
	untitled: "Board",
	card: "Board lecture",
	cardWriting: "Writing on the board…",
	cardSteps: "{scene} · {count} steps",
	cardPartial: "{scene} · {accepted} of {total} steps",
	cardFailed: "This part did not pass the check and is not on the board",
	cardStopped: "Stopped",
	cardPlay: "Play on the board"
};
const zh = {
	title: "黑板",
	titleOf: "黑板 · {title}",
	loading: "正在准备黑板…",
	failed: "黑板无法打开：{message}",
	untitled: "板书",
	card: "黑板讲解",
	cardWriting: "正在板书…",
	cardSteps: "{scene} · {count} 步",
	cardPartial: "{scene} · {accepted}/{total} 步",
	cardFailed: "这一段没通过检查，没有上黑板",
	cardStopped: "已停止",
	cardPlay: "在黑板上播放"
};
const dictionaries = {
	en,
	zh
};
const BOARD_LOCALE = "citeciterBoard";

const DEFAULTS = Object.freeze({
	codeView: "board",
	boardAutoOpen: true,
	boardCaptions: true,
	boardVoice: false,
	boardSpeed: 1,
	boardMotion: "full",
	boardCheckTimeout: 30
});
const FIELDS = [
	"boardAutoOpen",
	"boardCaptions",
	"boardVoice",
	"boardSpeed",
	"boardMotion",
	"boardCheckTimeout",
	"codeView"
];
function boardSettings(config) {
	let last = DEFAULTS;
	const flag = (name) => {
		const value = config[name]?.get();
		return typeof value === "boolean" ? value : DEFAULTS[name];
	};
	return {
		getSnapshot() {
			const speed = config.boardSpeed?.get();
			const timeout = config.boardCheckTimeout?.get();
			const next = {
				codeView: config.codeView?.get() === "editor" ? "editor" : "board",
				boardAutoOpen: flag("boardAutoOpen"),
				boardCaptions: flag("boardCaptions"),
				boardVoice: flag("boardVoice"),
				boardCheckTimeout: timeout === 0 || timeout === 15 || timeout === 60 ? timeout : 30,
				boardSpeed: typeof speed === "number" && speed >= .5 && speed <= 2 ? speed : DEFAULTS.boardSpeed,
				boardMotion: config.boardMotion?.get() === "reduced" ? "reduced" : "full"
			};
			if (FIELDS.some((key) => next[key] !== last[key])) last = next;
			return last;
		},
		subscribe(listener) {
			const offs = FIELDS.flatMap((name) => {
				const ref = config[name];
				return ref === void 0 ? [] : [ref.subscribe(listener)];
			});
			return () => {
				for (const off of offs) off();
			};
		}
	};
}

const BOARD_TAB_ID = "@kirkchinese/dsh-citeciter/board";
const LectureCard = (0, react.lazy)(() => require.async("./client.card.js", { deps: ["./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js"] }));
function BoardTitle({ useTabInfo, useSceneTitles, useTopics, untitled, t }) {
	const id = require_board.parseBoardAddress(useTabInfo().tab.contentId);
	const scene = useSceneTitles((titles) => id === void 0 ? void 0 : titles[id]);
	const row = useTopics((snapshot) => snapshot.topics.topics.find((topic) => topic.topicId === id));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: t("titleOf", { title: scene?.trim() || require_title.topicTitle(row, untitled()) }) });
}
function LectureCardRow(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LectureCard, { ...props })
	});
}
function registerBoard(ctx, host, config, topics, SaveNote) {
	ctx.effect(() => ctx.locale.register(BOARD_LOCALE, dictionaries), "citeciter: board dictionary");
	const t = ctx.locale.bind(BOARD_LOCALE);
	const settings = boardSettings(config);
	const client = boardClient(ctx);
	let modes;
	const register = require_profile.lazyLocale(ctx, "citeciterBoardPage", BOARD_LOCALE);
	const Tab = (0, react.lazy)(async () => {
		const [tab, page] = await Promise.all([require.async("./client.board-tab.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.shared-board.js","./client.client-board-board-placement.js","./client.client-float-place.js"] }), require.async("./client.board-page.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.workspace-lecture-engine-src-version.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.client-streams.js","./client.client-voice.js","./client.workspace-lecture-engine-src-player-feed.js"] }).then((n) => n.board_page_exports)]);
		const t = register(page.dictionaries);
		host.registerCode(page.codeDictionaries);
		const tCode = ctx.locale.bind("citeciterCode");
		const Page = (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(page.default, {
			...props,
			t,
			SaveNote,
			tCode
		});
		const classModes = modes ??= tab.classModes({
			mounted: () => ctx.sidebarRight.mounted.getSnapshot(),
			float: (tabId, rect) => {
				ctx.sidebarRight.float(tabId, rect);
			},
			dock: (paneId) => {
				ctx.sidebarRight.dock(paneId);
			},
			enterFullscreen: () => {
				ctx.sidebarRight.enterFullscreen();
			},
			exitFullscreen: () => {
				ctx.sidebarRight.exitFullscreen();
			},
			collapse: () => {
				if (ctx.sidebarRight.isExpanded()) ctx.sidebarRight.toggleExpanded();
			}
		});
		return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(tab.default, {
			...props,
			Page,
			classModes
		}) };
	});
	const BoardTab = (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: props.t("loading") }),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tab, { ...props })
	});
	let titles = {};
	const titleListeners = /* @__PURE__ */ new Set();
	const sceneTitles = {
		getSnapshot: () => titles,
		subscribe(listener) {
			titleListeners.add(listener);
			return () => {
				titleListeners.delete(listener);
			};
		}
	};
	let requests = {};
	let seq = 0;
	const requestListeners = /* @__PURE__ */ new Set();
	const playRequests = {
		getSnapshot: () => requests,
		subscribe(listener) {
			requestListeners.add(listener);
			return () => {
				requestListeners.delete(listener);
			};
		}
	};
	const unplaced = /* @__PURE__ */ new Map();
	const request = (topicId, callId, fresh) => {
		seq += 1;
		requests = {
			...requests,
			[topicId]: {
				callId,
				seq,
				fresh: fresh || void 0
			}
		};
		for (const listener of [...requestListeners]) listener();
	};
	const seat = {
		claimed: /* @__PURE__ */ new Set(),
		opened: /* @__PURE__ */ new Map(),
		settings,
		client,
		topics,
		request,
		place
	};
	const entry = {
		open(sourceId, topicId, callId, anchor) {
			if (callId !== void 0) request(topicId, callId, false);
			place(sourceId, topicId, anchor);
		},
		autoOpen: (...args) => {
			require.async("./client.auto-open.js", { deps: ["./client.client-lessons.js"] }).then((module) => module.autoOpenBoard(seat, ...args)).catch((_unloaded) => void 0);
		}
	};
	function place(sourceId, topicId, anchor) {
		if (host.stage?.({
			sourceId,
			topicId,
			stage: "board"
		})) return;
		const address = require_board.boardAddress(topicId);
		const open = ctx.sidebarRight.openTabs.getSnapshot().some((tab) => tab.sessionId === sourceId && tab.contentId === address);
		const { adjust, ...placement } = require_board_placement.openingPlacement(config.boardPlacement?.get(), open);
		if (adjust) unplaced.set(`${sourceId} ${topicId}`, anchor ?? null);
		ctx.sidebarRight.openResourceIn(sourceId, address, {
			kind: require_board.BOARD_TAB_KIND,
			...placement
		});
	}
	ctx.effect(() => host.routeResources("board", async function* (address) {
		const topicId = require_board.parseBoardAddress(address);
		if (topicId === void 0) yield resourceFailure(`citeciter: invalid board address "${address}"`);
		else yield {
			ok: true,
			value: { topicId }
		};
	}), "citeciter: board resources");
	const rowOf = (topicId) => {
		const sourceId = ctx.sessions.list.getSnapshot().byId[topicId]?.parentId;
		return sourceId === void 0 ? void 0 : topics.feeds.get(sourceId).getSnapshot().topics.topics.find((row) => row.topicId === topicId);
	};
	const titleOfTopic = (topicId) => rowOf(topicId)?.title.trim() || void 0;
	ctx.effect(() => ctx.sidebarRight.openTabs.subscribe(() => {
		if (modes === void 0) return;
		const open = ctx.sidebarRight.openTabs.getSnapshot();
		for (const [key, board] of [...modes.tabs()]) if (!open.some((tab) => tab.sessionId === board.sessionId && tab.tabId === board.tabId)) modes.closed(key);
	}), "citeciter: class mode of closed boards");
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: BOARD_TAB_ID,
		kind: require_board.BOARD_TAB_KIND,
		keepMounted: true,
		patterns: [require_board.BOARD_ADDRESS_PATTERN],
		canOpen: (address) => require_board.parseBoardAddress(address) !== void 0,
		title: (address) => {
			const topicId = require_board.parseBoardAddress(address);
			return topicId === void 0 ? t("title") : t("titleOf", { title: require_title.topicTitle(rowOf(topicId), topics.untitled()) });
		}
	}), "citeciter: board tab type");
	const tabInjected = {
		hooks: {
			settings,
			playRequests
		},
		client,
		scene(topicId, title) {
			if (title === titles[topicId]) return;
			const next = { ...titles };
			if (title) next[topicId] = title;
			else delete next[topicId];
			titles = next;
			for (const listener of titleListeners) listener();
		},
		ask: (sourceId, topicId, quote, summary) => host.draft({
			sourceId,
			topicId,
			quote,
			summary
		}),
		topicTitle: titleOfTopic,
		isCode: (topicId) => rowOf(topicId)?.code !== void 0,
		takePlacement: (sourceId, topicId) => {
			const key = `${sourceId} ${topicId}`;
			if (!unplaced.has(key)) return false;
			const anchor = unplaced.get(key);
			unplaced.delete(key);
			return anchor;
		},
		host: {
			openFile: host.openFile,
			openReason: host.openReason,
			sendBack: host.sendBack
		},
		layout: {
			float: (tabId, rect) => {
				ctx.sidebarRight.float(tabId, rect);
			},
			enterFullscreen: () => {
				ctx.sidebarRight.enterFullscreen();
			},
			exitFullscreen: () => {
				ctx.sidebarRight.exitFullscreen();
			}
		},
		floats: topics.floats
	};
	ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: BOARD_TAB_ID,
		locale: BOARD_LOCALE,
		inject: () => tabInjected
	}, BoardTab));
	ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: BOARD_TAB_ID,
		locale: BOARD_LOCALE,
		inject: (sessionId) => ({
			hooks: {
				sceneTitles,
				topics: topics.feeds.get(sessionId)
			},
			untitled: topics.untitled
		})
	}, BoardTitle));
	const cardInjected = {
		open: entry.open,
		autoOpen: entry.autoOpen,
		isTopic: host.isTopicSession
	};
	for (const key of [require_board.BOARD_TOOLS.lecture, require_code.CODE_TOOL]) ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
		name: "tool.call.toolview",
		key,
		locale: BOARD_LOCALE,
		inject: () => ({
			...cardInjected,
			tool: key
		})
	}, LectureCardRow));
	return {
		...entry,
		parts: {
			register,
			settings,
			playRequests,
			tab: tabInjected,
			SaveNote,
			title: titleOfTopic
		}
	};
}

const count$1 = zod.z.int().nonnegative();
const page = zod.z.int().positive();
const id = zod.z.string().min(1).max(64);
const runId = zod.z.string().min(1).max(200);
const title = zod.z.string().trim().min(1).max(80);
const text = zod.z.string().trim().max(1200);
const digest = zod.z.string().regex(/^[a-f0-9]{64}$/u);
const NOTE_KINDS = [
	"question",
	"method",
	"reason",
	"detail",
	"result",
	"limit",
	"definition",
	"theorem",
	"example",
	"pitfall",
	"term"
];
const place = zod.z.strictObject({
	anchor: require_model.AnchorSchema,
	certainty: zod.z.enum([
		"text",
		"snapped",
		"estimated"
	])
});
const note = zod.z.strictObject({
	id,
	kind: zod.z.enum(NOTE_KINDS),
	title,
	text,
	weight: zod.z.union([
		zod.z.literal(1),
		zod.z.literal(2),
		zod.z.literal(3)
	]),
	place,
	verify: zod.z.boolean().optional()
});
const part = zod.z.strictObject({
	label: zod.z.string().trim().min(1).max(40),
	boxes: zod.z.array(require_model.BoxSchema).max(8)
});
const codeBlock = zod.z.strictObject({
	path: zod.z.string().min(1).max(4096),
	lang: zod.z.string().max(40),
	rows: zod.z.array(require_code.codeRow).min(1).max(120),
	marks: zod.z.array(zod.z.strictObject({
		line: page,
		part: count$1.optional(),
		label: zod.z.string().max(40)
	})).max(60)
});
const pair = zod.z.strictObject({
	id,
	title,
	text,
	verdict: zod.z.enum([
		"same",
		"variant",
		"differs",
		"missing",
		"extra"
	]),
	place: place.optional(),
	page,
	parts: zod.z.array(part).max(8),
	code: zod.z.array(codeBlock).max(4),
	searched: zod.z.array(zod.z.string().max(4096)).max(40).optional()
});
const set = zod.z.strictObject({
	id: runId,
	topicId: require_ids.sessionIdSchema,
	kind: zod.z.enum(["notes", "code"]),
	documentId: zod.z.uuid(),
	revision: digest,
	createdAt: count$1,
	pages: zod.z.tuple([page, page]),
	selectedPages: zod.z.array(page).min(1).max(5e3).optional(),
	done: zod.z.array(page).max(5e3),
	state: zod.z.enum([
		"writing",
		"ready",
		"stopped",
		"failed"
	]),
	reason: zod.z.enum([
		"budget",
		"files",
		"refused"
	]).optional(),
	limit: count$1.optional(),
	folder: zod.z.string().max(4096).optional(),
	root: zod.z.enum(["source", "document"]).optional(),
	searched: zod.z.array(zod.z.string().max(4096)).max(40).optional(),
	remark: zod.z.string().max(300).optional(),
	reading: zod.z.array(page).max(5e3).optional(),
	tokens: count$1.optional(),
	origin: zod.z.strictObject({
		sourceId: require_ids.sessionIdSchema,
		title: zod.z.string().max(500)
	}).optional(),
	notes: zod.z.array(note).max(2e3),
	pairs: zod.z.array(pair).max(400)
});
const header = set.omit({
	notes: true,
	pairs: true
});
const paperRunSchema = zod.z.strictObject({
	id: zod.z.uuid(),
	kind: set.shape.kind,
	documentId: set.shape.documentId,
	revision: set.shape.revision,
	pages: set.shape.pages,
	selectedPages: set.shape.selectedPages,
	createdAt: count$1
});
const paperRunRefSchema = zod.z.strictObject({
	id: runId,
	kind: set.shape.kind,
	documentId: set.shape.documentId,
	revision: digest
});
const paperUpdateSchema = zod.z.strictObject({
	kind: zod.z.literal("paper-update"),
	page,
	notes: set.shape.notes.max(8),
	pairs: set.shape.pairs.max(8),
	remark: set.shape.remark,
	run: paperRunRefSchema.optional()
});
const paperRecordSchema = zod.z.strictObject({
	requestId: zod.z.uuid(),
	kind: set.shape.kind,
	documentId: set.shape.documentId,
	revision: set.shape.revision,
	pages: set.shape.pages,
	selectedPages: set.shape.selectedPages,
	estimatedTokens: count$1.optional(),
	limit: count$1.optional(),
	folder: set.shape.folder
});
const target$1 = zod.z.union([zod.z.strictObject({ topicId: require_ids.sessionIdSchema }), zod.z.literal("new")]);
const refusal = zod.z.enum([
	"running",
	"no-text",
	"model-unavailable",
	"failed",
	"workspace-unavailable",
	"archived",
	"gone"
]);
const runAddress = zod.z.strictObject({
	topicId: require_ids.sessionIdSchema,
	id: runId
});
const folderList = zod.z.strictObject({
	root: zod.z.string().nullable(),
	folders: zod.z.array(zod.z.string().max(4096)).max(300),
	code: zod.z.boolean()
});
const PAPER_SCHEMAS = {
	PaperFollow: zod.z.strictObject({
		handle: zod.z.uuid(),
		sourceId: require_ids.sessionIdSchema
	}),
	PaperFrame: zod.z.discriminatedUnion("type", [
		zod.z.strictObject({
			type: zod.z.literal("baseline"),
			sets: zod.z.array(set).max(50)
		}),
		zod.z.strictObject({
			type: zod.z.literal("set"),
			set: header
		}),
		zod.z.strictObject({
			type: zod.z.literal("notes"),
			id: runId,
			notes: zod.z.array(note).max(24)
		}),
		zod.z.strictObject({
			type: zod.z.literal("pairs"),
			id: runId,
			pairs: zod.z.array(pair).max(12)
		}),
		zod.z.strictObject({
			type: zod.z.literal("remove"),
			id: runId
		}),
		zod.z.strictObject({
			type: zod.z.literal("topic"),
			topic: zod.z.strictObject({
				topicId: require_ids.sessionIdSchema,
				title: zod.z.string().max(500)
			}).nullable()
		})
	]),
	PaperStart: zod.z.strictObject({
		requestId: zod.z.uuid(),
		language: zod.z.enum(["zh", "en"]).optional(),
		handle: zod.z.uuid(),
		sourceId: require_ids.sessionIdSchema,
		target: target$1,
		kind: zod.z.enum(["notes", "code"]),
		pages: zod.z.tuple([page, page]),
		selections: zod.z.array(zod.z.uuid()).max(12).optional(),
		folder: zod.z.string().max(4096).optional(),
		root: set.shape.root
	}),
	PaperStarted: zod.z.discriminatedUnion("accepted", [zod.z.strictObject({
		accepted: zod.z.literal(true),
		topicId: require_ids.sessionIdSchema,
		id: runId,
		set: header.optional(),
		elsewhere: zod.z.literal(true).optional()
	}), zod.z.strictObject({
		accepted: zod.z.literal(false),
		topicId: require_ids.sessionIdSchema.optional(),
		reason: refusal
	})]),
	PaperFolders: zod.z.strictObject({
		sourceId: require_ids.sessionIdSchema,
		handle: zod.z.uuid().optional()
	}),
	PaperFolderList: folderList.extend({ document: folderList.extend({ root: zod.z.string() }).optional() }),
	PaperPlan: zod.z.strictObject({
		handle: zod.z.uuid(),
		pages: zod.z.tuple([page, page]),
		kind: set.shape.kind.optional(),
		selections: zod.z.array(zod.z.uuid()).max(12).optional(),
		folder: zod.z.string().max(4096).optional(),
		root: set.shape.root,
		topicId: require_ids.sessionIdSchema.optional()
	}),
	PaperPlanned: zod.z.strictObject({
		pagesWithoutText: count$1,
		model: zod.z.strictObject({
			provider: zod.z.string(),
			model: zod.z.string()
		}).optional(),
		topic: zod.z.strictObject({
			topicId: require_ids.sessionIdSchema,
			title: zod.z.string().max(500)
		}).optional()
	}),
	PaperStop: runAddress,
	PaperStopped: zod.z.strictObject({ stopped: zod.z.boolean() }),
	PaperRemove: runAddress,
	PaperRemoved: zod.z.strictObject({ removed: zod.z.boolean() })
};
const PAPER_METHODS = {
	paperFollow: {
		mode: "stream",
		input: "PaperFollow",
		result: "PaperFrame"
	},
	paperStart: {
		mode: "unary",
		input: "PaperStart",
		result: "PaperStarted"
	},
	paperFolders: {
		mode: "unary",
		input: "PaperFolders",
		result: "PaperFolderList"
	},
	paperPlan: {
		mode: "unary",
		input: "PaperPlan",
		result: "PaperPlanned"
	},
	paperStop: {
		mode: "unary",
		input: "PaperStop",
		result: "PaperStopped"
	},
	paperRemove: {
		mode: "unary",
		input: "PaperRemove",
		result: "PaperRemoved"
	}
};

const target = {
	sessionId: require_ids.sessionIdSchema,
	messageId: zod.z.string().min(1).max(200)
};
const offset = zod.z.number().int().nonnegative();
const plan = zod.z.object({
	seq: offset,
	segments: zod.z.array(zod.z.object({
		start: offset,
		end: offset
	})),
	dispatchBelowMs: zod.z.number().nonnegative(),
	sampleRate: zod.z.number().int().positive(),
	voice: zod.z.string()
});
const segment = zod.z.strictObject({
	...target,
	seq: offset,
	voice: zod.z.string().min(1).max(200),
	start: offset,
	end: offset
});
const READ_ALOUD_SCHEMAS = {
	ReadAloudTarget: zod.z.strictObject(target),
	ReadAloudPlan: plan,
	ReadAloudSegment: segment,
	ReadAloudFrame: zod.z.object({ pcm: zod.z.string() })
};
const READ_ALOUD_METHODS = {
	readAloudPlan: {
		mode: "unary",
		input: "ReadAloudTarget",
		result: "ReadAloudPlan"
	},
	readAloudSynthesize: {
		mode: "stream",
		input: "ReadAloudSegment",
		result: "ReadAloudFrame"
	}
};

const code = zod.z.string().min(1).max(64);
const translate = zod.z.strictObject({
	topicId: require_ids.sessionIdSchema,
	text: zod.z.string().max(2e5),
	provider: code.optional(),
	targetLanguage: code,
	sourceLanguage: code.optional()
});
const translated = zod.z.strictObject({ text: zod.z.string() });
const REASONING_SCHEMAS = {
	TranslateReasoningInput: translate,
	TranslateReasoningResult: translated
};
const REASONING_METHODS = { translateReasoning: {
	mode: "unary",
	input: "TranslateReasoningInput",
	result: "TranslateReasoningResult"
} };

const count = zod.z.int().nonnegative();
const kind = zod.z.enum([
	"document",
	"topic",
	"source"
]);
const migrationWarningSchema = zod.z.enum([
	"draft",
	"citation",
	"document"
]);
const input = zod.z.strictObject({ action: zod.z.enum(["plan", "copy"]) });
const frame = zod.z.discriminatedUnion("type", [
	zod.z.strictObject({ type: zod.z.literal("discovering") }),
	zod.z.strictObject({
		type: zod.z.literal("item"),
		index: count,
		total: count,
		kind,
		id: zod.z.string().max(240),
		status: zod.z.enum([
			"pending",
			"copied",
			"already",
			"quarantined"
		]),
		events: count.optional(),
		warning: migrationWarningSchema.optional()
	}),
	zod.z.strictObject({
		type: zod.z.literal("done"),
		pending: count,
		copied: count,
		already: count,
		quarantined: count
	})
]);
const migrationDetailsSchema = zod.z.strictObject({
	document: zod.z.strictObject({
		documentId: zod.z.uuid(),
		revision: zod.z.string().regex(/^[a-f0-9]{64}$/u),
		title: zod.z.string().max(512),
		anchor: require_model.AnchorSchema.optional()
	}).optional(),
	draft: zod.z.string().max(11e3).optional()
});
const migrationIssueSchema = zod.z.strictObject({
	kind,
	path: zod.z.string().min(1).max(4096),
	reason: zod.z.string().min(1).max(300)
});
const entry = zod.z.union([migrationIssueSchema, migrationIssueSchema.extend({
	kind: zod.z.literal("topic"),
	title: zod.z.string().max(500),
	reason: migrationWarningSchema
})]);
const MIGRATION_SCHEMAS = {
	MigrationInput: input,
	MigrationFrame: frame,
	MigrationEmpty: zod.z.strictObject({}),
	MigrationStatus: zod.z.strictObject({
		complete: zod.z.boolean(),
		empty: zod.z.literal(true).optional(),
		dismissed: zod.z.literal(true).optional(),
		interrupted: zod.z.literal(true).optional()
	}),
	MigrationIssues: zod.z.strictObject({ issues: zod.z.array(entry) }),
	MigrationTopic: zod.z.strictObject({ topicId: require_ids.sessionIdSchema }),
	MigrationDetails: migrationDetailsSchema
};
const MIGRATION_METHODS = {
	migrationStatus: {
		mode: "unary",
		input: "MigrationEmpty",
		result: "MigrationStatus"
	},
	migrationDismiss: {
		mode: "unary",
		input: "MigrationEmpty",
		result: "MigrationStatus"
	},
	migrationIssues: {
		mode: "unary",
		input: "MigrationEmpty",
		result: "MigrationIssues"
	},
	migration: {
		mode: "stream",
		input: "MigrationInput",
		result: "MigrationFrame"
	},
	migrationDetails: {
		mode: "unary",
		input: "MigrationTopic",
		result: "MigrationDetails"
	}
};

const TOPIC_SCHEMAS = {
	TopicsInput: require_addresses.topicsInputSchema,
	TopicsFrame: require_addresses.topicsFrameSchema,
	PrepareInput: require_addresses.prepareInputSchema,
	PrepareResult: require_addresses.prepareResultSchema,
	TopicInput: require_addresses.topicInputSchema,
	AttachFrame: require_addresses.attachFrameSchema,
	DeliverInput: require_addresses.deliverInputSchema,
	DeliverResult: require_addresses.deliverResultSchema,
	RenameInput: require_addresses.renameInputSchema,
	ArchiveInput: require_addresses.archiveInputSchema,
	TopicResult: require_addresses.topicResultSchema,
	DeleteInput: require_addresses.deleteInputSchema,
	DeleteResult: require_addresses.deleteResultSchema
};
const TOPIC_METHODS = {
	topics: {
		mode: "stream",
		input: "TopicsInput",
		result: "TopicsFrame"
	},
	prepare: {
		mode: "unary",
		input: "PrepareInput",
		result: "PrepareResult"
	},
	attach: {
		mode: "stream",
		input: "TopicInput",
		result: "AttachFrame"
	},
	deliver: {
		mode: "unary",
		input: "DeliverInput",
		result: "DeliverResult"
	},
	rename: {
		mode: "unary",
		input: "RenameInput",
		result: "TopicResult"
	},
	archive: {
		mode: "unary",
		input: "ArchiveInput",
		result: "TopicResult"
	},
	delete: {
		mode: "unary",
		input: "DeleteInput",
		result: "DeleteResult"
	}
};
const SCHEMAS = {
	...TOPIC_SCHEMAS,
	...require_reader.READER_SCHEMAS,
	...require_board.BOARD_SCHEMAS,
	...require_addresses.TEACHER_SCHEMAS,
	...MIGRATION_SCHEMAS,
	...require_profile$1.PROFILE_SCHEMAS,
	...require_code.CODE_SCHEMAS,
	...PAPER_SCHEMAS,
	...require_notes.NOTES_SCHEMAS,
	...REASONING_SCHEMAS,
	...READ_ALOUD_SCHEMAS
};
const METHODS = {
	...TOPIC_METHODS,
	...require_reader.READER_METHODS,
	...require_board.BOARD_METHODS,
	...require_addresses.TEACHER_METHODS,
	...MIGRATION_METHODS,
	...require_profile$1.PROFILE_METHODS,
	...require_code.CODE_METHODS,
	...PAPER_METHODS,
	...require_notes.NOTES_METHODS,
	...REASONING_METHODS,
	...READ_ALOUD_METHODS
};
const RESERVED_METHOD_NAMES = [
	"ctx",
	"empty",
	"invokeRemote",
	"methods",
	"name",
	"namespace",
	"has",
	"install",
	"installDirect",
	"installScoped",
	"remove",
	"assertMethodAvailable",
	"constructor",
	"start",
	"stop",
	"fork",
	"extend",
	"config"
];
function assertDisjoint(kind, lists) {
	const seen = /* @__PURE__ */ new Set();
	for (const name of lists.flatMap((list) => Object.keys(list))) {
		if (seen.has(name)) throw new Error(`citeciter: ${kind} "${name}" is declared twice`);
		seen.add(name);
	}
}
assertDisjoint("schema", [
	TOPIC_SCHEMAS,
	require_reader.READER_SCHEMAS,
	require_board.BOARD_SCHEMAS,
	require_addresses.TEACHER_SCHEMAS,
	MIGRATION_SCHEMAS,
	require_profile$1.PROFILE_SCHEMAS,
	require_code.CODE_SCHEMAS,
	PAPER_SCHEMAS,
	require_notes.NOTES_SCHEMAS,
	REASONING_SCHEMAS,
	READ_ALOUD_SCHEMAS
]);
assertDisjoint("method", [
	TOPIC_METHODS,
	require_reader.READER_METHODS,
	require_board.BOARD_METHODS,
	require_addresses.TEACHER_METHODS,
	MIGRATION_METHODS,
	require_profile$1.PROFILE_METHODS,
	require_code.CODE_METHODS,
	PAPER_METHODS,
	require_notes.NOTES_METHODS,
	REASONING_METHODS,
	READ_ALOUD_METHODS
]);
for (const name of Object.keys(METHODS)) if (RESERVED_METHOD_NAMES.includes(name)) throw new Error(`citeciter: method "${name}" collides with the Remote namespace service`);
function strictCodec(name) {
	return {
		mode: "strict",
		typeSymbol: `${require_ids.PACKAGE}#${name}`,
		create: () => SCHEMAS[name]
	};
}
function resultCodec(spec) {
	const codec = strictCodec(spec.result);
	if (spec.bytes !== true) return codec;
	const schema = SCHEMAS[spec.result];
	return {
		...codec,
		encode: (value, writeBytes) => ({ data: writeBytes(schema.parse(value), ["data"]) }),
		decode: (value) => {
			const data = value?.data;
			return typeof Blob !== "undefined" && data instanceof Blob ? data : schema.parse(data);
		}
	};
}
function describe(method, spec) {
	return {
		id: `${require_ids.PACKAGE}#${require_ids.SERVICE}/${method}`,
		service: require_ids.SERVICE,
		namespace: require_ids.SERVICE,
		method,
		...spec.mode === "stream" ? { mode: "stream" } : {},
		invocation: { kind: "direct" },
		parameters: [{
			name: "input",
			wire: "input",
			source: "json",
			codec: strictCodec(spec.input)
		}],
		cancellation: { parameter: "signal" },
		result: resultCodec(spec)
	};
}
const DESCRIPTORS = Object.entries(METHODS).map(([method, spec]) => describe(method, spec));

const TYPERT_REMOTE = {
	package: require_ids.PACKAGE,
	descriptors: DESCRIPTORS
};

function settingsSection(ctx) {
	const register = require_profile.lazyLocale(ctx, "citeciterSettings");
	const Page = (0, react.lazy)(async () => {
		const page = await require.async("./client.settings-page.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.shared-ids.js","./client.shared-profile.js","./client.client-locale-loader.js","./client.client-entries.js","./client.client-ui-icons.js","./client.shared-notes.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js","./client.client-settings-choices.js","./client.client-follow-ups.js","./client.client-settings-values.js","./client.client-settings-settings.module.css.js"] });
		const t = register(page.dictionaries);
		return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(page.default, {
			...props,
			t
		}) };
	});
	return function SettingsSection(props) {
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, { ...props })
		});
	};
}

function onTeacherEnabled(settings, fallback, load, install, failed) {
	let loading = false;
	let disposed = false;
	const enabled = () => {
		const form = settings.getSnapshot();
		return form.status === "ready" ? form.value?.teacherMarkers === true : fallback();
	};
	const check = () => {
		if (disposed || loading || !enabled()) return;
		loading = true;
		load().then((module) => {
			if (disposed) return;
			if (!enabled()) {
				loading = false;
				return;
			}
			install(module);
			stop();
		}).catch((error) => {
			loading = false;
			if (!disposed) failed(error);
		});
	};
	const unsubscribe = settings.subscribe(check);
	const stop = () => {
		if (!disposed) unsubscribe();
		disposed = true;
	};
	check();
	return stop;
}

function openable(id, sessions, workspaces) {
	if (!workspaces || workspaces.state === "error" || sessions.phase === "pending" || workspaces.phase === "pending") return "no";
	if (workspaces.archivedSessionIds.includes(id)) return "archived";
	return sessions.ids.includes(id) ? "ok" : "no";
}

const EMPTY_TOPICS = Object.freeze({
	loaded: false,
	topics: Object.freeze([]),
	activeTopicId: null
});
function order(left, right) {
	if (left.updatedAt !== right.updatedAt) return right.updatedAt - left.updatedAt;
	return left.topicId < right.topicId ? -1 : left.topicId > right.topicId ? 1 : 0;
}
function applyTopicsFrame(state, frame) {
	switch (frame.type) {
		case "baseline": return {
			loaded: true,
			topics: [...frame.topics].sort(order),
			activeTopicId: frame.activeTopicId
		};
		case "upsert": {
			const rest = state.topics.filter((topic) => topic.topicId !== frame.topic.topicId);
			return {
				...state,
				topics: [...rest, frame.topic].sort(order)
			};
		}
		case "remove":
			if (!state.topics.some((topic) => topic.topicId === frame.topicId)) return state;
			return {
				...state,
				topics: state.topics.filter((topic) => topic.topicId !== frame.topicId),
				activeTopicId: state.activeTopicId === frame.topicId ? null : state.activeTopicId
			};
		case "active": return state.activeTopicId === frame.topicId ? state : {
			...state,
			activeTopicId: frame.topicId
		};
	}
}

const INITIAL = Object.freeze({
	topics: EMPTY_TOPICS,
	failure: void 0
});
function createTopicFeeds(open, removed) {
	const entries = /* @__PURE__ */ new Map();
	const closing = /* @__PURE__ */ new Set();
	let disposed = false;
	function create(sourceId) {
		const listeners = /* @__PURE__ */ new Set();
		let snapshot = INITIAL;
		let stream;
		const publish = (next) => {
			if (next === snapshot) return;
			snapshot = next;
			for (const listener of [...listeners]) listener();
		};
		const pump = async (current) => {
			try {
				for await (const item of current) {
					if (stream !== current) return;
					if (item.value.type === "baseline") item.accept();
					const topics = applyTopicsFrame(snapshot.topics, item.value);
					if (topics !== snapshot.topics || snapshot.failure !== void 0) publish({
						topics,
						failure: void 0
					});
					if (item.value.type === "remove") removed?.(sourceId, item.value.topicId);
				}
			} catch (error) {
				if (stream === current) publish({
					...snapshot,
					failure: require_streams.failureText(error)
				});
			}
		};
		const close = () => {
			const current = stream;
			if (current === void 0) return;
			stream = void 0;
			snapshot = INITIAL;
			const done = current.dispose().finally(() => {
				closing.delete(done);
			});
			closing.add(done);
		};
		return {
			feed: {
				getSnapshot: () => snapshot,
				subscribe(listener) {
					listeners.add(listener);
					if (stream === void 0 && !disposed) {
						const current = open(sourceId);
						stream = current;
						pump(current);
					}
					return () => {
						if (listeners.delete(listener) && listeners.size === 0) close();
					};
				}
			},
			close
		};
	}
	return {
		get(sourceId) {
			let entry = entries.get(sourceId);
			if (entry === void 0) {
				entry = create(sourceId);
				entries.set(sourceId, entry);
			}
			return entry.feed;
		},
		async dispose() {
			disposed = true;
			for (const entry of entries.values()) entry.close();
			await Promise.all([...closing]);
		}
	};
}

function sessionListed(ctx, id, signal) {
	const { list } = ctx.sessions;
	if (list.getSnapshot().byId[id] !== void 0) return Promise.resolve(true);
	return new Promise((resolve) => {
		const finish = (value) => {
			unsubscribe();
			signal?.removeEventListener("abort", aborted);
			resolve(value);
		};
		const aborted = () => {
			finish(false);
		};
		const unsubscribe = list.subscribe(() => {
			if (list.getSnapshot().byId[id] !== void 0) finish(true);
		});
		signal?.addEventListener("abort", aborted, { once: true });
	});
}
function followKeeper(ctx, reference, signal) {
	const session = reference.binding.session;
	let generation = 0;
	let tried = -1;
	const reopen = () => {
		const { openState, openError } = session.getSnapshot();
		if (signal.aborted || openState !== "error" || openError?.code !== "session/not-found" || tried === generation) return;
		tried = generation;
		ctx.sessions.using(reference.sessionId, {
			source: "citeciter",
			facets: { conversation: true },
			signal
		}, (held) => held.ready).catch((_reopenFailed) => {});
	};
	return {
		generation() {
			generation++;
			reopen();
		},
		dispose: session.subscribe(reopen)
	};
}
function topicRoute(ctx, calls) {
	return async function* openTopic(address, { signal }) {
		const topicId = require_addresses.parseTopicAddress(address);
		if (topicId === void 0) {
			yield resourceFailure(`citeciter: invalid Topic address "${address}"`);
			return;
		}
		if (signal.aborted) return;
		const id = topicId;
		const watcher = calls?.();
		const lease = ctx.remote.$stream({
			name: `citeciter lease ${topicId}`,
			open: (generationSignal) => ctx.remote.citeciter.attach({ topicId }, generationSignal),
			ended: () => require_streams.carrierLost("citeciter lease ended")
		});
		const onAbort = () => {
			lease.dispose();
		};
		signal.addEventListener("abort", onAbort, { once: true });
		const frames = lease[Symbol.asyncIterator]();
		let reference;
		let keeper;
		let unwatch;
		let ended = false;
		try {
			let first;
			try {
				first = await frames.next();
			} catch (error) {
				yield resourceFailure(`citeciter: Topic unavailable: ${require_streams.failureText(error)}`);
				return;
			}
			if (first.done === true || signal.aborted) return;
			first.value.accept();
			if (!await sessionListed(ctx, id, signal)) return;
			reference = ctx.sessions.retain(id, {
				source: "citeciter",
				facets: { conversation: true },
				signal
			});
			keeper = followKeeper(ctx, reference, signal);
			const { binding } = reference;
			watcher?.then((watch) => {
				if (!ended) unwatch = watch.watch(topicId, binding);
			}).catch((_unloaded) => {});
			yield {
				ok: true,
				value: reference
			};
			for (;;) {
				const next = await frames.next();
				if (next.done === true || signal.aborted) break;
				next.value.accept();
				keeper.generation();
			}
		} catch (error) {
			if (!signal.aborted) yield resourceFailure(`citeciter: Topic lease failed: ${require_streams.failureText(error)}`);
		} finally {
			ended = true;
			signal.removeEventListener("abort", onAbort);
			unwatch?.();
			keeper?.dispose();
			reference?.release();
			await lease.dispose();
		}
	};
}

const HOME_TAB_ID = "@kirkchinese/dsh-citeciter/home";
const TOPIC_TAB_ID = "@kirkchinese/dsh-citeciter/topic";
const SETTINGS_ENTRY = "citeciter";
const inject = [
	"remote",
	"sessions",
	"resources",
	"sidebarRight",
	"sidebarRightTabs",
	"slots",
	"locale",
	"conversation",
	"uiConversation",
	"contextMenus"
];
async function apply(root, config = {}) {
	await root.remote.$mount(TYPERT_REMOTE);
	root.inject(["remote.citeciter"], (ctx) => {
		register(ctx, config);
	});
}
function topicsStream(ctx, removed) {
	return createTopicFeeds((sourceId) => ctx.remote.$stream({
		name: `citeciter topics ${sourceId}`,
		open: (signal) => ctx.remote.citeciter.topics({
			sourceId,
			includeArchived: true
		}, signal),
		ended: () => require_streams.carrierLost("citeciter topics stream ended")
	}), removed);
}
function workspaceUi(ctx) {
	return ctx.get("uiWorkspace");
}
function register(ctx, config) {
	ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), "citeciter: dictionary");
	const t = ctx.locale.bind(LOCALE_NAMESPACE);
	setTopicWords(require_profile.lazyLocale(ctx, "citeciterTopics"), ctx.slots, ctx.remote.citeciter);
	const drafts = require_drafts.createDraftIndex({
		getItem: (key) => window.localStorage.getItem(key),
		setItem: (key, value) => {
			window.localStorage.setItem(key, value);
		},
		removeItem: (key) => {
			window.localStorage.removeItem(key);
		}
	});
	const feeds = topicsStream(ctx, (sourceId, topicId) => {
		drafts.note(topicId, void 0);
		controller.workspace.get(sourceId).clear(topicId);
		reader.forgetTopic(topicId);
	});
	ctx.effect(() => () => feeds.dispose(), "citeciter: Topic feeds");
	const controller = createController(ctx, t, config, feeds, drafts);
	const resources = createCiteciterResources();
	const links = sourceLinks(ctx, t);
	const models = ctx.get("modelDirectories");
	const directory = (id) => {
		try {
			return models?.directoryFor(id).store;
		} catch (_notOpen) {
			return;
		}
	};
	let waiting;
	let page;
	const host = {
		routeResources: resources.route,
		draft: controller.draft,
		teach: controller.teach,
		isTopicSession: require_model$1.isTopicSession,
		sendBack: controller.sendBack,
		modelGroups: (id) => ({
			getSnapshot: () => directory(id)?.getSnapshot(),
			subscribe(listener) {
				let store = directory(id), off = store?.subscribe(listener);
				const sessions = ctx.sessions.list.subscribe(() => {
					const now = directory(id);
					if (now === store) return;
					off?.();
					store = now;
					off = store?.subscribe(listener);
					listener();
				});
				return () => {
					off?.();
					sessions();
				};
			}
		}),
		registerCode: require_profile.lazyLocale(ctx, "citeciterCode"),
		openReason: (source, seq) => {
			page.leave();
			return links.jump(source, { seq }, true);
		},
		openTopic: (source, topic) => {
			const { mounted } = ctx.sidebarRight, ui = workspaceUi(ctx);
			waiting?.();
			waiting = void 0;
			if (page.shown() || mounted.getSnapshot() === source) return controller.openTopic(source, topic);
			const state = ui && openable(source, ctx.sessions.list.getSnapshot(), ctx.get("workspaces")?.list.getSnapshot());
			if (state !== "ok") return controller.notify(t(state === "archived" ? "notice.sourceArchived" : "notice.sourceClosed"));
			const before = mounted.getSnapshot();
			ui.openSession(source);
			if (mounted.getSnapshot() === source) return controller.openTopic(source, topic);
			const stop = ctx.effect(() => mounted.subscribe(() => {
				const now = mounted.getSnapshot();
				if (now === void 0 || now === before) return;
				stop();
				waiting = void 0;
				if (now === source) controller.openTopic(source, topic);
			}), "citeciter: open a Topic of another conversation");
			waiting = stop;
		},
		openFile(source, path, line) {
			page.leave();
			require.async("./client.open-file.js").then((module) => module.openFile(ctx, source, path, line)).catch((error) => controller.notify(t("notice.actionFailed", { message: String(error) })));
		}
	};
	let watching;
	const calls = () => watching ??= callWatch().then((watch) => watch({
		list: ctx.sessions.list,
		board,
		reader,
		shown
	})).catch((error) => {
		watching = void 0;
		throw error;
	});
	const shown = (topicId) => controller.workspace.seats.current?.shown(topicId) === true;
	ctx.effect(() => resources.route("topic", topicRoute(ctx, calls)), "citeciter: Topic resources");
	const floats = createFloats();
	const reader = registerReader(ctx, host, config, feeds, floats);
	const tr = require_profile.lazyLocale(ctx, "citeciterTools");
	const Row = (0, react.lazy)(async () => (await require.async("./client.row.js")).load(tr, reader, links));
	for (const key of "citer_outline citer_find citer_read citer_image citer_open paper_page paper_note paper_code read_source_session citer_profile board_inspect workspace_changes".split(" ")) ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
		name: "tool.call.toolview",
		key,
		locale: "conversation"
	}, (p) => (0, react.createElement)(react.Suspense, null, (0, react.createElement)(Row, p))));
	const board = registerBoard(ctx, host, config, {
		feeds,
		untitled: () => t("topic.untitled"),
		floats,
		shown
	}, registerNotes(ctx, config));
	const profile = require_profile.createProfile(ctx, config, controller.draft);
	const migration = registerMigration(ctx, host, reader);
	const extensions = {
		profile,
		board,
		links,
		followUps: {
			getSnapshot: () => config.followUps?.get() === true,
			subscribe: (listener) => config.followUps?.subscribe(listener) ?? (() => {})
		},
		HomeCard: migration.HomeCard,
		TopicNotice: migration.TopicNotice,
		MigrationLifetime: migration.Lifetime
	};
	ctx.effect(() => ctx.resources.register(resources.provider), "citeciter: resources");
	const stores = createMenuStores();
	const field = (key) => ({
		getSnapshot: () => config[key]?.get(),
		subscribe: (listener) => config[key]?.subscribe(listener) ?? (() => {})
	});
	const entries = field("entries");
	registerMenus(ctx, {
		t,
		controller,
		stores,
		feeds,
		reader,
		entries,
		openProfile: profile.open,
		openBoard: board.open
	});
	const tabs = registerTabs(ctx, t, controller, feeds, stores.renameRequest, reader, extensions);
	page = registerPage(ctx, () => ({
		ctx,
		feeds,
		controller,
		topic: tabs.topic,
		reader,
		board,
		profile,
		host,
		topicWords,
		Conversation: TopicConversation
	}), tabs.conversation);
	host.stage = page.stage;
	controller.workspace.claims = page.topic;
	registerEntries(ctx, controller, reader, links, entries, feeds, field("topicModel"), host.modelGroups);
	const dialogs = {
		hooks: { dialog: stores.dialog },
		close: () => {
			stores.dialog.set(null);
		},
		rename: (topicId, title) => controller.rename(topicId, title),
		remove: (topic) => controller.remove(topic)
	};
	ctx.slots.inject("shell.overlay", () => ctx.slots.register({
		name: "shell.overlay",
		id: "citeciter.dialogs",
		locale: LOCALE_NAMESPACE,
		inject: () => dialogs
	}, DialogHost));
	ctx.inject(["configForms"], (scope) => {
		registerSettings(scope, t, controller, migration.Settings, profile);
		scope.effect(() => onTeacherEnabled(scope.configForms.get(SETTINGS_ENTRY), () => config.teacherMarkers?.get() === true, () => require.async("./client.teacher.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-follow-ups.js","./client.client-entries.js","./client.shared-notes.js","./client.client-settings-values.js"] }), (module) => {
			module.registerTeacher(scope, host, config);
		}, (error) => {
			controller.notify(t("notice.actionFailed", { message: String(error) }));
		}), "citeciter: load teacher on opt-in");
	});
	ctx.inject(["shortcuts"], (scope) => {
		registerShortcuts(scope, t, controller);
	});
	ctx.inject(["sessionPanelActivities"], (scope) => {
		registerActivity(scope, t, controller, feeds, entries);
	});
}
function registerTabs(ctx, t, controller, feeds, renameRequest, reader, extensions) {
	const contextTopics = /* @__PURE__ */ new Set();
	const contextView = {
		getSnapshot: () => ctx.slots.entries("conversation.view").some((entry) => entry.options.id === "context"),
		subscribe: (listener) => ctx.slots.subscribe("conversation.view", listener)
	};
	const topic = (sessionId) => ({
		hooks: {
			topics: feeds.get(sessionId),
			followUps: extensions.followUps,
			contextView
		},
		contextTopics,
		TopicNotice: extensions.TopicNotice,
		profile: extensions.profile,
		openLibrary: () => {
			reader.openLibrary(sessionId);
		},
		reader,
		drafts: controller.drafts,
		seats: controller.workspace.seats,
		blocks: ctx.conversation.blocks,
		observeDraft: (topicId, marker, edited) => {
			controller.observeDraft(sessionId, topicId, marker, edited);
		},
		jump: extensions.links.jump,
		openBoard: (topicId, anchor) => {
			extensions.board.open(sessionId, topicId, void 0, anchor);
		},
		openTopic: (topicId) => {
			controller.openTopic(sessionId, topicId);
		},
		starter: controller.starter,
		newTopic: () => {
			controller.openActive(sessionId, true);
		},
		back: () => {
			controller.openHome(sessionId);
		}
	});
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: HOME_TAB_ID,
		kind: require_addresses.HOME_TAB_KIND,
		keepMounted: true,
		title: () => t("home.title"),
		guide: [{
			id: "citeciter.home",
			order: 500,
			title: () => t("home.title"),
			description: () => t("home.guide"),
			icon: require_icons.CiterIcon
		}]
	}), "citeciter: home tab type");
	ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: HOME_TAB_ID,
		locale: LOCALE_NAMESPACE,
		store: workspaceStore,
		children: { "citeciter.workspace.conversation": {
			kind: "single",
			scope: "session"
		} },
		inject: (sessionId) => ({
			...topic(sessionId),
			hooks: {
				topics: feeds.get(sessionId),
				followUps: extensions.followUps,
				contextView,
				selection: controller.workspace.get(sessionId),
				renameRequest
			},
			restoreTopic: (topicId) => {
				controller.workspace.select(sessionId, topicId);
			},
			retryDeletion: (topicId) => controller.remove({
				sourceId: sessionId,
				topicId
			}),
			rename: (topicId, title) => controller.rename(topicId, title),
			HomeCard: extensions.HomeCard,
			MigrationLifetime: extensions.MigrationLifetime
		})
	}, HomeTab));
	const conversation = (id) => ({ hooks: { tokenUsage: ctx.sessions.binding(id).session.projections.faceOf("tokenUsage") } });
	ctx.slots.inject("conversation.chat.markdown.fence", () => ctx.slots.register({
		name: "conversation.chat.markdown.fence",
		key: require_model$1.FOLLOW_UPS,
		id: "citeciter.follow-ups"
	}, FollowUps));
	ctx.slots.inject("citeciter.workspace.conversation", () => ctx.slots.register({
		name: "citeciter.workspace.conversation",
		inject: conversation
	}, TopicConversation));
	ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: HOME_TAB_ID
	}, HomeTitle));
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: TOPIC_TAB_ID,
		kind: require_addresses.TOPIC_TAB_KIND,
		patterns: [require_addresses.TOPIC_ADDRESS_PATTERN],
		canOpen: (address) => require_addresses.parseTopicAddress(address) !== void 0,
		title: (address) => {
			const topicId = require_addresses.parseTopicAddress(address);
			const sourceId = topicId === void 0 ? void 0 : ctx.sessions.list.getSnapshot().byId[topicId]?.parentId;
			const row = sourceId === void 0 ? void 0 : feeds.get(sourceId).getSnapshot().topics.topics.find((topic) => topic.topicId === topicId);
			return require_title.topicTitle(row, t("topic.untitled"));
		}
	}), "citeciter: Topic tab type");
	ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: TOPIC_TAB_ID,
		locale: LOCALE_NAMESPACE,
		inject: topic,
		children: { "citeciter.topic.conversation": {
			kind: "single",
			scope: "session"
		} }
	}, TopicTab));
	ctx.slots.inject("citeciter.topic.conversation", () => ctx.slots.register({
		name: "citeciter.topic.conversation",
		inject: conversation
	}, TopicConversation));
	ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: TOPIC_TAB_ID,
		locale: LOCALE_NAMESPACE,
		inject: (sessionId) => ({ hooks: { topics: feeds.get(sessionId) } })
	}, TopicTitle));
	return {
		topic,
		conversation
	};
}
const ChangeRow = (0, react.lazy)(() => require.async("./client.change-row.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.client-follow-ups.js","./client.client-streams.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-new-id.js"] }));
function ChangeEntry(props) {
	const change = props.turn.data.get("deliverables")?.changes;
	return change ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChangeSource, {
		...props,
		changeSeq: change.seq
	}) : null;
}
function ChangeSource(props) {
	const enabled = props.useEntries((value) => require_entries.entryEnabled(value, "changes"));
	const main = props.useSessions((snapshot) => {
		const row = snapshot.byId[props.sessionId];
		return row && row.origin !== "side" && row.origin !== "subagent" && !require_model$1.isTopicSession(row);
	});
	const subagent = props.useSession((session) => session.subagent !== null);
	return enabled && main && !subagent ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChangeRow, { ...props }, `${props.sessionId}:${props.changeSeq}`)
	}) : null;
}
const UserFold = (0, react.lazy)(() => require.async("./client.user-fold.js"));
function UserFoldEntry(props) {
	return props.useSessions((state) => require_model$1.isTopicSession(state.byId[props.sessionId])) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UserFold, { ...props })
	}) : null;
}
function registerEntries(ctx, controller, reader, links, entries, feeds, topicModel, modelGroups) {
	const entry = {
		hooks: { entries },
		registerAnchor: links.register,
		ask: (request) => {
			controller.ask(request);
		},
		openAskMenu: (request, point, opener) => {
			ctx.contextMenus.open({
				kind: "citeciterAsk",
				value: request
			}, point, { opener });
		},
		sendBack: (topicId, text) => {
			controller.sendBack(topicId, text);
		},
		explainPreset: () => controller.presets().find((preset) => preset.id === "explain"),
		notify: (text) => {
			controller.notify(text);
		}
	};
	ctx.slots.inject("conversation.chat.selection-actions", () => ctx.slots.register({
		name: "conversation.chat.selection-actions",
		id: "citeciter.ask",
		order: 10,
		locale: LOCALE_NAMESPACE,
		inject: () => entry
	}, AskAction));
	ctx.slots.inject("conversation.chat.selection-actions", () => ctx.slots.register({
		name: "conversation.chat.selection-actions",
		id: "citeciter.send-back",
		order: 20,
		locale: LOCALE_NAMESPACE,
		inject: () => entry
	}, SendBackSelection));
	ctx.slots.inject("conversation.chat.assistant-actions", () => ctx.slots.register({
		name: "conversation.chat.assistant-actions",
		id: "citeciter.reply",
		order: 30,
		locale: LOCALE_NAMESPACE,
		inject: () => entry
	}, ReplyAction));
	const uncertain = /* @__PURE__ */ new Map();
	const changeLocale = require_profile.lazyLocale(ctx, "citeciterChanges");
	ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
		name: "conversation.chat.turnTail",
		id: "citeciter.changes",
		order: 10,
		locale: LOCALE_NAMESPACE,
		inject: (source) => ({
			hooks: {
				topics: feeds.get(source),
				entries,
				topicModel,
				models: modelGroups(source)
			},
			uncertain,
			locale: changeLocale,
			async summary(input) {
				const result = await ctx.remote.citeciter.codeChanges(input);
				if (!result.ok) throw result.error;
				return result.value;
			},
			async explain(input) {
				const result = await ctx.remote.citeciter.explainChanges(input);
				if (!result.ok) throw result.error;
				return result.value;
			},
			open: (topic) => controller.openTopic(source, topic)
		})
	}, ChangeEntry));
	ctx.slots.inject("conversation.chat.user-actions", () => ctx.slots.register({
		name: "conversation.chat.user-actions",
		id: "citeciter.source",
		locale: LOCALE_NAMESPACE,
		inject: () => ({ registerAnchor: links.register })
	}, SourceAnchor));
	const foldLocale = require_profile.lazyLocale(ctx, "citeciterFold");
	ctx.slots.inject("conversation.chat.user-actions", () => ctx.slots.register({
		name: "conversation.chat.user-actions",
		id: "citeciter.fold",
		order: 20,
		inject: () => ({ locale: foldLocale })
	}, UserFoldEntry));
	ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
		name: "conversation.session.header.utilities",
		id: "citeciter.open",
		order: -4,
		locale: LOCALE_NAMESPACE,
		inject: () => ({
			hooks: { entries },
			openHome: (sourceId) => {
				controller.openHome(sourceId);
			}
		})
	}, HeaderButton));
	ctx.slots.inject("sidebar.right.tab.document.actions", () => ctx.slots.register({
		name: "sidebar.right.tab.document.actions",
		id: "citeciter.read",
		order: 50,
		locale: LOCALE_NAMESPACE,
		inject: () => ({
			hooks: { entries },
			canRead: (path) => reader.canRead(path),
			openWorkspace: (sourceId, path) => {
				reader.openWorkspace(sourceId, path);
			}
		})
	}, ReadAction));
}
function registerSettings(ctx, t, controller, MigrationSettings, profile) {
	const form = ctx.configForms.get(SETTINGS_ENTRY);
	let catalog = () => Promise.reject(/* @__PURE__ */ new Error("Model catalog unavailable"));
	ctx.inject(["remote.models"], (scope) => {
		const models = scope.remote.models;
		catalog = async () => {
			const result = await models.catalog();
			if (!result.ok) throw new Error("Model catalog unavailable");
			return result.value;
		};
	});
	ctx.effect(() => ctx.contextMenus.register({
		id: "citeciter.options",
		target: "citeciterTopic",
		order: -1,
		observe: () => [form],
		resolve: async (target) => target.surface === "workspace" || target.surface === "separate" ? await topicOptions(form) : []
	}), "citeciter: Topic options");
	ctx.slots.inject("contextMenu.icon", () => ctx.slots.register({
		name: "contextMenu.icon",
		key: "citeciter.checked"
	}, MenuCheck));
	const fields = () => form.getSnapshot().value;
	const updateEntries = editQueue(() => require_entries.readEntries(fields()?.entries), (entries) => form.set("entries", entries));
	const editPresets = editQueue(() => require_model$1.readPresets(fields()?.presets) ?? controller.presets(), (presets) => form.set("presets", presets));
	const injected = {
		hooks: { settings: form },
		catalog: () => catalog(),
		MigrationSettings,
		profile,
		write: (field, value) => form.set(field, value),
		writeEntry: (key, value) => updateEntries((current) => ({
			...current,
			[key]: value
		})),
		editPresets,
		defaultPresets: () => controller.presets()
	};
	const SettingsSection = settingsSection(ctx);
	ctx.slots.inject("settings.section", () => ctx.slots.register({
		name: "settings.section",
		id: SETTINGS_ENTRY,
		order: 900,
		label: () => t("settings.title"),
		locale: LOCALE_NAMESPACE,
		inject: () => injected
	}, SettingsSection));
	ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
		name: "settings.section.icon",
		id: SETTINGS_ENTRY
	}, require_icons.CiterIcon));
}
function MenuCheck() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		width: "16",
		height: "16",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.3",
		"aria-hidden": "true",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m2.6 8 3.5 3.5 7.2-7.2" })
	});
}
function registerShortcut(ctx, command) {
	try {
		return ctx.shortcuts.register(command);
	} catch (conflict) {
		ctx.logger("citeciter").warn("shortcut %s keeps no default keys: %s", command.id, conflict);
		return ctx.shortcuts.register({
			...command,
			defaults: {}
		});
	}
}
function defaultsOf(desktop, web, linuxCode) {
	return {
		"desktop:macos": desktop,
		"desktop:windows": desktop,
		"desktop:linux": {
			...desktop,
			code: linuxCode
		},
		"web:macos": web,
		"web:windows": web
	};
}
function registerShortcuts(ctx, t, controller) {
	const mounted = () => ctx.sidebarRight.mounted.getSnapshot();
	const command = (id, label, defaults, run) => ({
		id,
		label,
		aliases: ["citer", "citeciter"],
		defaults,
		regions: ["page", "editable"],
		modals: [],
		resolve: () => {
			const sourceId = mounted();
			if (sourceId === void 0) return {
				status: "blocked",
				reason: t("notice.noSource")
			};
			return {
				status: "handled",
				run: () => {
					run(sourceId);
				}
			};
		}
	});
	ctx.effect(() => registerShortcut(ctx, command("citeciter.open", () => t("shortcut.open"), defaultsOf({
		code: "KeyC",
		modifiers: ["primary", "alt"]
	}, {
		code: "KeyE",
		modifiers: ["primary", "shift"]
	}, "KeyE"), (sourceId) => {
		controller.openHome(sourceId);
	})), "citeciter: open shortcut");
	ctx.effect(() => registerShortcut(ctx, command("citeciter.ask", () => t("shortcut.ask"), defaultsOf({
		code: "KeyQ",
		modifiers: ["primary", "alt"]
	}, {
		code: "KeyQ",
		modifiers: ["primary", "alt"]
	}, "KeyI"), (sourceId) => {
		controller.openActive(sourceId, false);
	})), "citeciter: ask shortcut");
}
function registerActivity(ctx, t, controller, feeds, entries) {
	const observed = /* @__PURE__ */ new Map();
	const observe = (sourceId, feed) => {
		let last;
		let items = [];
		return {
			getSnapshot: () => {
				const snapshot = feed.getSnapshot();
				if (snapshot === last) return items;
				last = snapshot;
				items = snapshot.topics.topics.filter((topic) => !topic.archived && !topic.deletionPending && !topic.standalone).map((topic) => ({
					id: topic.topicId,
					status: require_model$1.topicStatus(topic),
					text: topic.title.trim() === "" ? t("topic.untitled") : topic.title,
					time: topic.updatedAt,
					action: {
						kind: "goto",
						onClick: () => {
							controller.openTopic(sourceId, topic.topicId);
						}
					},
					contextMenu: {
						kind: "citeciterTopic",
						value: {
							topicId: topic.topicId,
							sourceId,
							title: topic.title,
							archived: false,
							surface: "tab"
						}
					}
				}));
				return items;
			},
			subscribe: (listener) => feed.subscribe(listener)
		};
	};
	const register = () => ctx.sessionPanelActivities.register({
		id: "citeciter",
		title: () => t("panel.title"),
		order: 230,
		observe: (sessionId) => {
			let source = observed.get(sessionId);
			if (source === void 0) {
				source = observe(sessionId, feeds.get(sessionId));
				observed.set(sessionId, source);
			}
			return source;
		}
	});
	ctx.effect(() => {
		let release;
		const update = () => {
			if (require_entries.entryEnabled(entries.getSnapshot(), "panel")) release ??= register();
			else {
				release?.();
				release = void 0;
			}
		};
		update();
		const unsubscribe = entries.subscribe(update);
		return () => {
			unsubscribe();
			release?.();
		};
	}, "citeciter: session panel activity");
	ctx.slots.inject("conversation.session.panel.activity.icon", () => ctx.slots.register({
		name: "conversation.session.panel.activity.icon",
		key: "citeciter"
	}, require_icons.CiterIcon));
}

exports.apply = apply;
exports.inject = inject;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/entry/actions.module.css": { text: (context) => `.GIZmgG_pillAction{color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13);white-space:nowrap;cursor:pointer;background:0 0;border:0;border-radius:0;align-items:center;gap:2px;padding:5px 10px;display:inline-flex}.GIZmgG_pillChevron{color:var(--dsw-alias-label-secondary);padding:5px 8px 5px 2px}.GIZmgG_pillChevron>svg{width:14px;height:14px}.GIZmgG_replyAnchor{border-radius:var(--dsw-radius-sm);display:inline-flex;position:relative}.GIZmgG_read{white-space:nowrap;flex:none}.GIZmgG_userAnchor{pointer-events:none;border-radius:var(--dsw-radius-sm);width:28px;height:28px;position:absolute}.GIZmgG_jumpLabel{z-index:1;pointer-events:none;white-space:nowrap;font:12px/18px var(--dsw-font-family);color:var(--dsw-alias-label-primary);border-radius:var(--dsw-radius-sm);position:absolute;top:50%;left:100%;transform:translateY(-50%)}.GIZmgG_userAnchor .GIZmgG_jumpLabel{left:auto;right:100%}.GIZmgG_jumpLabel:not(:empty){background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-soft);padding:4px 8px}.GIZmgG_pillAction:focus-visible{background:var(--dsw-alias-button-floating-hover)}@media (hover:hover){.GIZmgG_pillAction:hover{background:var(--dsw-alias-button-floating-hover)}}` },
} }) });
