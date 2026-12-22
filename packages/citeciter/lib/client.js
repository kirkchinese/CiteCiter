window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-ids.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let zod = require("zod");

//#region src/shared/ids.ts
const PACKAGE = "@kirkchinese/dsh-citeciter";
const SERVICE = "citeciter";
const sessionIdSchema = zod.z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u);

//#endregion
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
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.workspace-reader-src-model.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let zod = require("zod");

//#region ../reader/src/model.ts
const MAX_PAGES = 2e3;
const MAX_PDF_BYTES = 134217728;
const MAX_FLOW_BYTES = 16777216;
const MAX_TEXT = 262144;
const MAX_RUNS = 16384;
const MAX_BOXES = 128;
const MAX_QUOTE = 32e3;
const PDFJS_VERSION = "6.3.289";
const PDF_ASSET_VERSION = "cmaps-fonts-wasm-f12ee329a6bace00";
const PDF_PROJECTION = `pdfjs-${PDFJS_VERSION}/${PDF_ASSET_VERSION}/packed-strict-no-system-fonts/raw-eol-v1/fold-v1`;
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
		eol: zod.z.boolean()
	})).max(MAX_RUNS)
}).refine((s) => s.runs.every((r, i) => r.start < r.end && r.end <= s.text.length && (!r.eol || s.text[r.end] === "\n") && (i === 0 || r.start >= s.runs[i - 1].end && r.item > s.runs[i - 1].item)));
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

//#region ../reader/src/search.ts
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

//#endregion
//#region src/shared/reader.ts
const UPLOAD_CHUNK = 262144;
const BYTE_WINDOW = 1048576;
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
	readAt: offset.optional()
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
	intent: zod.z.enum(["ask", "quote"])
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
	ReaderCitations: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		messageId: zod.z.string().min(1).max(200)
	}),
	ReaderLinks: zod.z.strictObject({ citations: zod.z.array(readerCitationSchema).max(24) }),
	ReaderJob: zod.z.discriminatedUnion("type", [
		zod.z.strictObject({ type: zod.z.literal("ready") }),
		zod.z.strictObject({
			type: zod.z.literal("crop"),
			jobId: id,
			page: zod.z.int().positive(),
			box: require_model.BoxSchema,
			detail: zod.z.enum(["overview", "detail"])
		}),
		zod.z.strictObject({ type: zod.z.literal("deleted") })
	]),
	ReaderCrop: handle.extend({
		jobId: id,
		png: base64.nullable()
	})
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
	}
};
function readerFormat(name) {
	if (/\.pdf$/iu.test(name)) return "pdf";
	if (/\.md$|\.markdown$/iu.test(name)) return "markdown";
	if (/\.txt$/iu.test(name)) return "text";
}

//#endregion
Object.defineProperty(exports, 'BYTE_WINDOW', {
  enumerable: true,
  get: function () {
    return BYTE_WINDOW;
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
Object.defineProperty(exports, 'readerFormat', {
  enumerable: true,
  get: function () {
    return readerFormat;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-teacher.js", deps: ["./client.shared-ids.js","./client.workspace-reader-src-search.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
const require_reader = require('./client.workspace-reader-src-search.js');
let zod = require("zod");

//#region src/shared/teacher.ts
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

//#endregion
//#region src/shared/protocol.ts
const titleSchema = zod.z.string().max(500);
const titleSourceSchema = zod.z.enum([
	"excerpt",
	"provider",
	"user"
]);
const topicFacts = {
	usedAt: zod.z.number().int().nonnegative().optional(),
	turns: zod.z.number().int().nonnegative().optional(),
	quote: zod.z.object({
		excerpt: zod.z.string().max(200),
		messageId: zod.z.string().min(1).max(200).optional(),
		seq: zod.z.number().int().nonnegative().optional()
	}).optional(),
	lecture: zod.z.object({
		scenes: zod.z.number().int().nonnegative(),
		beats: zod.z.number().int().nonnegative()
	}).optional()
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
	document: zod.z.object({
		documentId: zod.z.string().min(1).max(200),
		title: titleSchema
	}).optional(),
	...topicFacts
});
const topicsInputSchema = zod.z.object({
	sourceId: require_ids.sessionIdSchema,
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
	messageId: zod.z.string().min(1).max(200).optional()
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
	preset: presetIdSchema,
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

//#endregion
//#region src/shared/addresses.ts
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

//#endregion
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
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-drafts.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/drafts.ts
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

//#endregion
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
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-model.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/model.ts
const DEFAULT_SETTINGS = Object.freeze({
	topicModel: "",
	topicPermission: "read-only",
	presets: void 0,
	boardAutoOpen: true,
	boardCaptions: true,
	boardVoice: false,
	boardCheckTimeout: 30,
	boardSpeed: 1,
	boardMotion: "full",
	teacherMarkers: false,
	residencyGraceMs: 0
});
const BOARD_SPEEDS = [
	.75,
	1,
	1.25,
	1.5
];
const PRESET_ID = /^[a-z][a-z0-9-]{0,63}$/u;
const MAX_PRESETS = 12;
function field(source, key, accept, fallback) {
	const value = source[key];
	return accept(value) ? value : fallback;
}
const isString = (value) => typeof value === "string";
const isBoolean = (value) => typeof value === "boolean";
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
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
function readSettings(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return DEFAULT_SETTINGS;
	const source = value;
	const speed = field(source, "boardSpeed", isFiniteNumber, DEFAULT_SETTINGS.boardSpeed);
	const grace = field(source, "residencyGraceMs", isFiniteNumber, DEFAULT_SETTINGS.residencyGraceMs);
	return {
		topicModel: field(source, "topicModel", isString, DEFAULT_SETTINGS.topicModel).trim(),
		topicPermission: source.topicPermission === "inherit" ? "inherit" : "read-only",
		presets: readPresets(source.presets),
		boardAutoOpen: field(source, "boardAutoOpen", isBoolean, DEFAULT_SETTINGS.boardAutoOpen),
		boardCaptions: field(source, "boardCaptions", isBoolean, DEFAULT_SETTINGS.boardCaptions),
		boardVoice: field(source, "boardVoice", isBoolean, DEFAULT_SETTINGS.boardVoice),
		boardCheckTimeout: source.boardCheckTimeout === 0 || source.boardCheckTimeout === 15 || source.boardCheckTimeout === 60 ? source.boardCheckTimeout : DEFAULT_SETTINGS.boardCheckTimeout,
		boardSpeed: speed >= .5 && speed <= 2 ? speed : DEFAULT_SETTINGS.boardSpeed,
		boardMotion: source.boardMotion === "reduced" ? "reduced" : "full",
		teacherMarkers: field(source, "teacherMarkers", isBoolean, DEFAULT_SETTINGS.teacherMarkers),
		residencyGraceMs: grace >= 0 ? Math.round(grace) : DEFAULT_SETTINGS.residencyGraceMs
	};
}
function nextPresetId(presets) {
	const used = new Set(presets.map((preset) => preset.id));
	let index = presets.length + 1;
	while (used.has(`action-${String(index)}`)) index += 1;
	return `action-${String(index)}`;
}
function textOf(blocks) {
	if (!Array.isArray(blocks)) return void 0;
	const text = blocks.flatMap((block) => block.kind === "text" && typeof block.text === "string" ? [block.text] : []).join("");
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

//#endregion
Object.defineProperty(exports, 'BOARD_SPEEDS', {
  enumerable: true,
  get: function () {
    return BOARD_SPEEDS;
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
Object.defineProperty(exports, 'nextPresetId', {
  enumerable: true,
  get: function () {
    return nextPresetId;
  }
});
Object.defineProperty(exports, 'readPresets', {
  enumerable: true,
  get: function () {
    return readPresets;
  }
});
Object.defineProperty(exports, 'readSettings', {
  enumerable: true,
  get: function () {
    return readSettings;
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
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-streams.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/streams.ts
function carrierLost(message) {
	return Object.assign(new Error(message), { code: "gateway/carrier-lost" });
}
function failureText(error) {
	return error instanceof Error ? error.message : String(error);
}

//#endregion
Object.defineProperty(exports, 'carrierLost', {
  enumerable: true,
  get: function () {
    return carrierLost;
  }
});
Object.defineProperty(exports, 'failureText', {
  enumerable: true,
  get: function () {
    return failureText;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-icons.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/ui/icons.tsx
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

//#endregion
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
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-controls.module.css.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/ui/controls.module.css.mjs
var controls_module_css_default = {
	"button": "nfzfKW_button",
	"citer-fade-in": "nfzfKW_citer-fade-in",
	"danger": "nfzfKW_danger",
	"dialog": "nfzfKW_dialog",
	"dialogBody": "nfzfKW_dialogBody",
	"dialogFooter": "nfzfKW_dialogFooter",
	"dialogHeader": "nfzfKW_dialogHeader",
	"dialogRoot": "nfzfKW_dialogRoot",
	"dialogTitle": "nfzfKW_dialogTitle",
	"ghost": "nfzfKW_ghost",
	"glyph": "nfzfKW_glyph",
	"iconButton": "nfzfKW_iconButton",
	"indicator": "nfzfKW_indicator",
	"input": "nfzfKW_input",
	"mask": "nfzfKW_mask",
	"messageAction": "nfzfKW_messageAction",
	"multiline": "nfzfKW_multiline",
	"outline": "nfzfKW_outline",
	"primary": "nfzfKW_primary",
	"rowAction": "nfzfKW_rowAction",
	"segment": "nfzfKW_segment",
	"segments": "nfzfKW_segments",
	"small": "nfzfKW_small",
	"switch": "nfzfKW_switch",
	"thumb": "nfzfKW_thumb",
	"tooltip": "nfzfKW_tooltip"
};

//#endregion
//#region src/client/ui/controls.tsx
function classes(...names) {
	return names.filter((name) => typeof name === "string" && name !== "").join(" ");
}
const Button = (0, react.forwardRef)(function Button({ variant = "ghost", size = "md", icon, className, children, ...rest }, ref) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		ref,
		type: "button",
		className: classes(controls_module_css_default.button, controls_module_css_default[variant], size === "sm" && controls_module_css_default.small, className),
		...rest,
		children: [icon !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: controls_module_css_default.glyph,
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
		id,
		role: "tooltip",
		className: controls_module_css_default.tooltip,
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
		className: classes(controls_module_css_default.iconButton, look === "message" && controls_module_css_default.messageAction, look === "row" && controls_module_css_default.rowAction, className),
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
function Switch({ checked, onChange, label, disabled = false, describedBy }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		role: "switch",
		"aria-checked": checked,
		"aria-label": label,
		"aria-describedby": describedBy,
		disabled,
		className: controls_module_css_default.switch,
		onClick: () => {
			onChange(!checked);
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: controls_module_css_default.thumb })
	});
}
const TextInput = (0, react.forwardRef)(function TextInput({ className, style, ...rest }, ref) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: classes(controls_module_css_default.input, className),
		style,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			ref,
			...rest
		})
	});
});
function TextArea({ className, ...rest }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: classes(controls_module_css_default.input, controls_module_css_default.multiline, className),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", { ...rest })
	});
}
function Segmented({ value, options, onChange, label, disabled = false, className }) {
	const index = Math.max(0, options.findIndex((option) => option.value === value));
	const move = (event) => {
		const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
		if (step === 0 || options.length === 0) return;
		event.preventDefault();
		const next = options[(index + step + options.length) % options.length];
		if (next !== void 0) onChange(next.value);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		role: "radiogroup",
		"aria-label": label,
		className: classes(controls_module_css_default.segments, className),
		style: {
			"--citer-segment-count": options.length,
			"--citer-segment-index": index
		},
		onKeyDown: move,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: controls_module_css_default.indicator,
			"aria-hidden": "true"
		}), options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			role: "radio",
			"aria-checked": option.value === value,
			tabIndex: option.value === value ? 0 : -1,
			disabled,
			className: controls_module_css_default.segment,
			onClick: () => {
				onChange(option.value);
			},
			children: option.label
		}, option.value))]
	});
}
function Dialog({ open, title, closeLabel, onClose, portal: Portal, children, footer }) {
	const dialog = (0, react.useRef)(null);
	(0, react.useLayoutEffect)(() => {
		if (!open) return void 0;
		const previous = dialog.current?.ownerDocument.activeElement;
		(dialog.current?.querySelector("[data-dialog-autofocus]") ?? dialog.current)?.focus();
		return () => {
			if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
		};
	}, [open]);
	if (!open) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Portal, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: controls_module_css_default.dialogRoot,
		role: "presentation",
		onKeyDown: (event) => {
			if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
			event.preventDefault();
			event.stopPropagation();
			onClose();
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: controls_module_css_default.mask,
			"aria-hidden": "true",
			onClick: onClose
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			ref: dialog,
			className: controls_module_css_default.dialog,
			role: "dialog",
			"aria-modal": "true",
			"aria-label": title,
			tabIndex: -1,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: controls_module_css_default.dialogHeader,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: controls_module_css_default.dialogTitle,
						children: title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconButton, {
						label: closeLabel,
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseGlyph, {}),
						onClick: onClose
					})]
				}),
				children !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: controls_module_css_default.dialogBody,
					children
				}),
				footer !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: controls_module_css_default.dialogFooter,
					children: footer
				})
			]
		})]
	}) });
}
function CloseGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		fill: "none",
		"aria-hidden": "true",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
			d: "M4 4l8 8M12 4l-8 8",
			stroke: "currentColor",
			strokeWidth: "1.3",
			strokeLinecap: "round"
		})
	});
}

//#endregion
Object.defineProperty(exports, 'Button', {
  enumerable: true,
  get: function () {
    return Button;
  }
});
Object.defineProperty(exports, 'Dialog', {
  enumerable: true,
  get: function () {
    return Dialog;
  }
});
Object.defineProperty(exports, 'IconButton', {
  enumerable: true,
  get: function () {
    return IconButton;
  }
});
Object.defineProperty(exports, 'Segmented', {
  enumerable: true,
  get: function () {
    return Segmented;
  }
});
Object.defineProperty(exports, 'Switch', {
  enumerable: true,
  get: function () {
    return Switch;
  }
});
Object.defineProperty(exports, 'TextArea', {
  enumerable: true,
  get: function () {
    return TextArea;
  }
});
Object.defineProperty(exports, 'TextInput', {
  enumerable: true,
  get: function () {
    return TextInput;
  }
});
Object.defineProperty(exports, 'Tooltip', {
  enumerable: true,
  get: function () {
    return Tooltip;
  }
});
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/ui/controls.module.css": { text: (context) => `.nfzfKW_button{box-sizing:border-box;border-radius:var(--dsw-radius-md);height:36px;color:var(--dsw-alias-label-primary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;gap:4px;padding:0 14px;font-size:14px;line-height:22px;display:inline-flex}.nfzfKW_button:disabled{cursor:not-allowed;opacity:.4}.nfzfKW_small{border-radius:var(--dsw-radius-sm);height:28px;padding:0 10px;font-size:12px;line-height:18px}.nfzfKW_primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}.nfzfKW_danger{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground)}.nfzfKW_outline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}.nfzfKW_ghost:active:not(:disabled),.nfzfKW_outline:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active)}@media (hover:hover){.nfzfKW_primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}.nfzfKW_ghost:hover:not(:disabled),.nfzfKW_outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}.nfzfKW_glyph{flex:none;justify-content:center;align-items:center;width:16px;height:16px;display:inline-flex}.nfzfKW_glyph>svg{width:16px;height:16px}.nfzfKW_iconButton{border-radius:var(--dsw-radius-sm);width:28px;height:28px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;flex:none;justify-content:center;align-items:center;padding:0;display:inline-flex}.nfzfKW_iconButton>svg{width:15px;height:15px}.nfzfKW_iconButton:disabled{cursor:not-allowed;opacity:.4}.nfzfKW_messageAction{width:calc(28px + var(--dsh-content-font-delta,0px));height:calc(28px + var(--dsh-content-font-delta,0px));color:var(--dsw-alias-label-tertiary);padding:6px}.nfzfKW_messageAction>svg{width:calc(15px + var(--dsh-content-font-delta,0px));height:calc(15px + var(--dsh-content-font-delta,0px))}.nfzfKW_rowAction{border-radius:var(--dsw-radius-xs);width:24px;height:24px;color:var(--dsw-alias-label-tertiary);margin:-4px}.nfzfKW_rowAction>svg{width:14px;height:14px}@media (hover:hover){.nfzfKW_iconButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.nfzfKW_rowAction:hover:not(:disabled){background:0 0}}.nfzfKW_iconButton:focus-visible,.nfzfKW_segment:focus-visible{outline-offset:-2px}.nfzfKW_input{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);align-items:center;min-width:0;height:32px;padding:0 8px;display:inline-flex}.nfzfKW_input:focus-within{border-color:var(--dsw-alias-state-business-primary)}.nfzfKW_input>input,.nfzfKW_input>textarea{min-width:0;color:var(--dsw-alias-label-primary);font:inherit;resize:none;background:0 0;border:none;outline:none;flex:1;padding:0;font-size:14px;line-height:22px}.nfzfKW_multiline{height:auto;padding:5px 8px}.nfzfKW_input>input::placeholder,.nfzfKW_input>textarea::placeholder{color:var(--dsw-alias-label-tertiary)}@media (pointer:coarse){.nfzfKW_input>input,.nfzfKW_input>textarea{font-size:16px}}.nfzfKW_switch{box-sizing:border-box;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer;border:0;border-radius:999px;flex:none;width:36px;height:20px;padding:2px;position:relative}.nfzfKW_switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}.nfzfKW_switch:disabled{cursor:default;opacity:.5}.nfzfKW_switch:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.nfzfKW_thumb{corner-shape:round;background:var(--dsw-alias-label-primary-foreground);border-radius:50%;width:16px;height:16px;transition:transform .12s;display:block}.nfzfKW_switch[aria-checked=false] .nfzfKW_thumb{background:var(--dsw-alias-switch-thumb)}.nfzfKW_switch[aria-checked=true] .nfzfKW_thumb{transform:translate(16px)}.nfzfKW_segments{border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover);grid-auto-columns:1fr;grid-auto-flow:column;gap:2px;padding:4px;display:inline-grid;position:relative}.nfzfKW_indicator{width:calc((100% - 8px - 2px * (var(--citer-segment-count) - 1)) / var(--citer-segment-count));border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);height:calc(100% - 8px);box-shadow:var(--dsw-elevation-soft);transform:translateX(calc(var(--citer-segment-index) * (100% + 2px)));pointer-events:none;transition:transform .16s;position:absolute;top:4px;left:4px}.nfzfKW_segment{box-sizing:border-box;z-index:1;border-radius:var(--dsw-radius-sm);height:28px;color:var(--dsw-alias-label-secondary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:0;padding:0 12px;font-size:13px;font-weight:500;line-height:20px;transition:color .12s;position:relative}.nfzfKW_segment[aria-checked=true]{color:var(--dsw-alias-label-primary)}@media (hover:hover){.nfzfKW_segment:hover:not(:disabled){color:var(--dsw-alias-label-primary)}}.nfzfKW_tooltip{z-index:1100;box-sizing:border-box;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);width:max-content;max-width:min(320px,100vw - 24px);color:var(--dsw-alias-tooltip-label);overflow-wrap:break-word;pointer-events:none;padding:3px 7px;font-size:13px;line-height:20px;animation:.15s cubic-bezier(.4,0,.2,1) nfzfKW_citer-fade-in;position:fixed;transform:translate(-50%)}.nfzfKW_tooltip[data-side=top]{transform:translate(-50%,-100%)}.nfzfKW_dialogRoot{pointer-events:auto;z-index:1000;padding:max(24px, var(--dsh-frame-overlay-top,24px)) 24px;justify-content:center;align-items:center;display:flex;position:fixed;inset:0}.nfzfKW_mask{inset:var(--dsh-frame-chrome-top,0px) 0 0;backdrop-filter:var(--dsw-mask-blur);position:absolute}.nfzfKW_mask:after{content:"";background:var(--dsw-alias-bg-mask-1);animation:.2s cubic-bezier(.4,0,.2,1) nfzfKW_citer-fade-in;position:absolute;inset:0}.nfzfKW_dialog{box-sizing:border-box;z-index:1;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);width:min(380px,100%);max-height:100%;box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);flex-direction:column;gap:20px;padding:0 0 24px;animation:.2s cubic-bezier(.4,0,.2,1) nfzfKW_citer-fade-in;display:flex;position:relative;overflow:auto}.nfzfKW_dialog:focus{outline:none}.nfzfKW_dialogHeader{justify-content:space-between;align-items:center;gap:8px;padding:22px 24px 0;display:flex}.nfzfKW_dialogTitle{margin:0;font-size:16px;font-weight:500;line-height:24px}.nfzfKW_dialogBody{flex-direction:column;gap:12px;min-width:0;padding:0 24px;font-size:14px;line-height:22px;display:flex}.nfzfKW_dialogBody p{margin:0}.nfzfKW_dialogFooter{justify-content:flex-end;align-items:center;gap:8px;padding:0 24px;display:flex}@keyframes nfzfKW_citer-fade-in{0%{opacity:0}}@media (prefers-reduced-motion:reduce){.nfzfKW_thumb,.nfzfKW_indicator,.nfzfKW_segment{transition:none}.nfzfKW_tooltip,.nfzfKW_mask:after,.nfzfKW_dialog{animation:none}}` },
} }) });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-profile.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

//#region src/shared/profile.ts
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
const POINT_STATES = [
	"knows",
	"unsure",
	"prefers"
];
function pointsOf(text) {
	const points = [];
	const lines = text.split("\n");
	for (let line = 0; line < lines.length; line++) {
		const match = /^- \[([a-f0-9]{8}|[a-f0-9]{16})\] (?:(knows|unsure|prefers): )?(.+)$/u.exec(lines[line].trimEnd());
		if (match) points.push({
			id: match[1],
			state: match[2] ?? "answers",
			text: match[3],
			line
		});
	}
	return points;
}
function editPoint(body, point, change) {
	const lines = body.split("\n");
	if (change === null) lines.splice(point.line, 1);
	else lines[point.line] = `- [${point.id}] ${change.state === "answers" ? "" : `${change.state}: `}${change.text.trim().replace(/[\r\n]+/gu, " ")}`;
	return lines.join("\n");
}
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
function markdown(name, type, body, focus, id) {
	const description = {
		profile: "Learner background and subjects",
		subject: "Learning notes",
		answers: "Pending board answers"
	}[type];
	return [
		"---",
		`name: ${JSON.stringify(name)}`,
		`description: ${description}`,
		"metadata:",
		`  type: ${type}`,
		...id ? [`  id: ${id}`] : [],
		...focus ? [`  focus: ${focus}`] : [],
		"---",
		"",
		body.trim()
	].join("\n").trimEnd() + "\n";
}

//#endregion
Object.defineProperty(exports, 'FOCUS', {
  enumerable: true,
  get: function () {
    return FOCUS;
  }
});
Object.defineProperty(exports, 'POINT_STATES', {
  enumerable: true,
  get: function () {
    return POINT_STATES;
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
Object.defineProperty(exports, 'editPoint', {
  enumerable: true,
  get: function () {
    return editPoint;
  }
});
Object.defineProperty(exports, 'markdown', {
  enumerable: true,
  get: function () {
    return markdown;
  }
});
Object.defineProperty(exports, 'pointsOf', {
  enumerable: true,
  get: function () {
    return pointsOf;
  }
});
Object.defineProperty(exports, 'readProfile', {
  enumerable: true,
  get: function () {
    return readProfile;
  }
});
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-profile-index.js", deps: ["./client.client-ui-controls.module.css.js","./client.shared-profile.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_profile = require('./client.shared-profile.js');
let react = require("react");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/profile/index.tsx
function createProfile(ctx) {
	const state = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
		editing: false,
		error: false
	});
	let latest = 0;
	let folder = () => "";
	let connect = (_path) => Promise.resolve(false);
	ctx.inject(["configForms"], (scope) => {
		const form = scope.configForms.get("citeciter");
		folder = () => {
			const value = form.getSnapshot().value?.obsidianVault;
			return typeof value === "string" ? value : "";
		};
		connect = (path) => form.set("obsidianVault", path);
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
const Editor = (0, react.lazy)(() => require.async("./client.editor.js", { deps: ["./client.client-ui-controls.module.css.js","./client.shared-ids.js","./client.shared-profile.js"] }));
function Profile({ profile, t, settings }) {
	const state = (0, react.useSyncExternalStore)(profile.state.subscribe, profile.state.getSnapshot);
	(0, react.useEffect)(() => {
		profile.load();
	}, [profile]);
	if (state.error) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
		role: "alert",
		children: [
			t("profile.loadError"),
			" ",
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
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
	if (first && require_profile.readProfile(state.main.text).focus) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Editor, {
			profile,
			t,
			main: state.main,
			first,
			settings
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

//#endregion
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
return module.exports; } });
window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", deps: ["./client.shared-ids.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-drafts.js","./client.client-model.js","./client.client-streams.js","./client.client-ui-icons.js","./client.client-ui-controls.module.css.js","./client.shared-profile.js","./client.client-profile-index.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
const require_ids = require('./client.shared-ids.js');
const require_model = require('./client.workspace-reader-src-model.js');
const require_reader = require('./client.workspace-reader-src-search.js');
const require_addresses = require('./client.shared-teacher.js');
const require_drafts = require('./client.client-drafts.js');
const require_model$1 = require('./client.client-model.js');
const require_streams = require('./client.client-streams.js');
const require_icons = require('./client.client-ui-icons.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_profile = require('./client.shared-profile.js');
const require_profile$1 = require('./client.client-profile-index.js');
let zod = require("zod");
let react = require("react");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/workspace.ts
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
	return {
		get,
		select,
		isOpen,
		show(sourceId, topicId) {
			const source = sourceId;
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
}

//#endregion
//#region src/client/controller.ts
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
function releaseWhenShared(ctx, reference) {
	const info = ctx.sessions.retainInfo(reference.sessionId);
	const check = () => {
		if (info.getSnapshot().referenceCount < 2) return false;
		unsubscribe();
		reference.release();
		return true;
	};
	const unsubscribe = info.subscribe(() => {
		check();
	});
	check();
}
function createController(ctx, t, config, catalog, drafts = require_drafts.createDraftIndex()) {
	const notify = (text, success = false) => {
		ctx.contextMenus.notify(text, success);
	};
	const failed = (error) => {
		notify(t("notice.actionFailed", { message: require_streams.failureText(error) }));
	};
	const workspace = createWorkspaces(ctx);
	const rowOf = (sourceId, topicId) => catalog.get(sourceId).getSnapshot().topics.topics.find((row) => row.topicId === topicId);
	const observeDraft = (sourceId, topicId, marker, edited) => {
		const row = rowOf(sourceId, topicId);
		if (row === void 0) return;
		drafts.note(topicId, row.turns === 0 && !row.archived && !row.running ? marker : void 0);
		if (edited) activate(sourceId, topicId);
	};
	const bindTopic = async (sourceId, topicId) => {
		workspace.show(sourceId, topicId);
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
	const draft = async (request) => {
		const quoted = request.quote.trim() !== "";
		const prompt = request.prompt?.trim() ?? "";
		if (!quoted && prompt === "") return {
			ok: false,
			reason: "refused"
		};
		const binding = await bindTopic(request.sourceId, request.topicId);
		if (binding === void 0) return {
			ok: false,
			reason: "unavailable"
		};
		const input = ctx.conversation.input.for(binding.ctx);
		if (quoted && !input.insertQuote(request.quote, request.summary)) return {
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
		input.focus();
		return { ok: true };
	};
	const prepare = async (input) => {
		try {
			const reuse = input.target === "new" ? require_drafts.reusableTopic(catalog.get(input.sourceId).getSnapshot().topics.topics, drafts.state.getSnapshot()) : void 0;
			let target = input.target;
			if (reuse !== void 0) {
				const binding = await bindTopic(input.sourceId, reuse);
				if (binding === void 0) return void 0;
				const marker = require_drafts.draftMarker(ctx.conversation.input.for(binding.ctx).state.getSnapshot());
				const row = rowOf(input.sourceId, reuse);
				if (marker !== null) observeDraft(input.sourceId, reuse, marker);
				else if (row && require_drafts.reusableTopic([row], drafts.state.getSnapshot()) === reuse) target = { topicId: reuse };
			}
			const result = await ctx.remote.citeciter.prepare({
				...input,
				target
			});
			if (result.ok) return result.value;
			notify(t("notice.prepareFailed", { message: result.error.message }));
		} catch (error) {
			notify(t("notice.prepareFailed", { message: require_streams.failureText(error) }));
		}
	};
	const activate = (sourceId, topicId) => {
		if (catalog.get(sourceId).getSnapshot().topics.activeTopicId !== topicId && !rowOf(sourceId, topicId)?.archived) prepare({
			sourceId,
			target: { topicId }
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
		async ask(request) {
			const route = require_model$1.askRoute(request.origin, request.fresh === true);
			if (route === void 0) {
				notify(t("notice.noSource"));
				return;
			}
			const prepared = await prepare({
				sourceId: route.sourceId,
				target: route.target,
				evidence: {
					kind: "chat",
					text: request.text,
					...request.messageId === void 0 ? {} : { messageId: request.messageId }
				}
			});
			if (prepared === void 0) return;
			const { topicId } = prepared;
			const preset = request.preset;
			if (preset?.delivery === "send") {
				workspace.show(route.sourceId, topicId);
				try {
					const result = await ctx.remote.citeciter.deliver({
						topicId,
						preset: preset.id,
						text: request.text
					});
					if (!result.ok) failed(result.error);
					else if (!result.value.accepted) notify(t("notice.deliverRefused"));
				} catch (error) {
					failed(error);
				}
				return;
			}
			const outcome = await draft({
				sourceId: route.sourceId,
				topicId,
				quote: prepared.draft?.quote ?? request.text,
				prompt: preset?.prompt
			});
			if (!outcome.ok) notify(t(outcome.reason === "refused" ? "notice.refused" : "notice.unavailable"));
		},
		async openActive(sourceId, fresh) {
			const prepared = await prepare({
				sourceId,
				target: fresh ? "new" : "active"
			});
			if (prepared === void 0) return;
			const binding = await bindTopic(sourceId, prepared.topicId);
			if (binding === void 0) notify(t("notice.unavailable"));
			else ctx.conversation.input.for(binding.ctx).focus();
		},
		async sendBack(topicId, text) {
			const session = ctx.sessions.list.getSnapshot().byId[topicId];
			const sourceId = session?.parentId;
			if (sourceId === void 0) {
				notify(t("notice.noSource"));
				return;
			}
			let binding = ctx.sessions.binding(sourceId);
			let held;
			if (binding === void 0) {
				held = ctx.sessions.retain(sourceId, {
					source: "citeciterSource",
					connection: false
				});
				binding = held.binding;
			}
			const input = ctx.conversation.input.for(binding.ctx);
			const title = rowOf(sourceId, topicId)?.title.trim() || session?.title?.trim() || t("topic.untitled");
			const ok = input.insertQuote(require_model$1.attributedQuote(title, text, /* @__PURE__ */ new Date()));
			if (held !== void 0) {
				if (ok) releaseWhenShared(ctx, held);
				else held.release();
			}
			if (!ok) {
				notify(t("notice.sendBackFailed"));
				return;
			}
			if (held === void 0) input.focus();
			notify(t("notice.sentBack"), true);
		},
		async rename(topicId, title) {
			try {
				const result = await ctx.remote.citeciter.rename({
					topicId,
					title
				});
				if (result.ok) return true;
				failed(result.error);
			} catch (error) {
				failed(error);
			}
			return false;
		},
		async setArchived(topic, archived) {
			try {
				const result = await ctx.remote.citeciter.archive({
					topicId: topic.topicId,
					archived
				});
				if (!result.ok) {
					failed(result.error);
					return;
				}
				if (archived) drafts.note(topic.topicId, void 0);
				ctx.contextMenus.notify(t(archived ? "notice.archived" : "notice.restored"), true, archived ? {
					label: t("notice.undo"),
					failureLabel: t("notice.actionFailed", { message: "" }),
					run: async () => {
						const undo = await ctx.remote.citeciter.archive({
							topicId: topic.topicId,
							archived: false
						});
						if (!undo.ok) throw undo.error;
					}
				} : void 0);
			} catch (error) {
				failed(error);
			}
		},
		async remove(topic) {
			const selection = workspace.get(topic.sourceId);
			const selected = selection.getSnapshot() === topic.topicId;
			selection.clear(topic.topicId);
			let pending = false;
			try {
				const result = await ctx.remote.citeciter.delete({
					topicId: topic.topicId,
					confirm: topic.topicId
				});
				if (!result.ok) {
					failed(result.error);
					return false;
				}
				if (!result.value.deleted) {
					if (result.value.state === "intact") {
						if (selected && selection.getSnapshot() === void 0 && workspace.isOpen(topic.sourceId)) workspace.select(topic.sourceId, topic.topicId);
						notify(t("notice.deleteIntact"));
						return false;
					}
					pending = true;
				}
			} catch (error) {
				failed(error);
				return false;
			}
			const address = require_addresses.topicAddress(topic.topicId);
			drafts.note(topic.topicId, void 0);
			for (const tab of ctx.sidebarRight.tabsIn(topic.sourceId)) if (tab.contentId === address) ctx.sidebarRight.closeIn(topic.sourceId, tab.id);
			notify(t(pending ? "notice.deletePending" : "notice.deleted"), !pending);
			return true;
		},
		presets() {
			return require_model$1.readPresets(config.presets?.get()) ?? defaults();
		}
	};
}

//#endregion
//#region src/client/tabs.tsx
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
const load = () => preparing ??= require.async("./client.home-tab.js", { deps: ["./client.shared-ids.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-drafts.js","./client.client-ui-icons.js","./client.client-ui-controls.module.css.js","./client.shared-profile.js","./client.client-profile-index.js","./client.client-topic-icons.js"] }).then((module) => ready = module);
function preloadWorkspace() {
	if (preparing === void 0) load().catch(() => {
		preparing = void 0;
	});
}
const Page$1 = (0, react.lazy)(() => load().then((module) => ({ default: module.HomeTab })));
const Separate = (0, react.lazy)(() => load().then((module) => ({ default: module.TopicTab })));
const TopicDialogBody = (0, react.lazy)(() => load().then((module) => ({ default: module.TopicDialogBody })));
const loading = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
	"aria-busy": "true",
	style: { height: 40 }
});
function HomeTab(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: loading,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page$1, { ...props })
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
function TopicTitle({ useTabInfo, useTopics, useSessions, t }) {
	const topicId = require_addresses.parseTopicAddress(useTabInfo().tab.contentId);
	const catalog = useTopics((snapshot) => snapshot.topics.topics.find((topic) => topic.topicId === topicId)?.title);
	const session = useSessions((state) => topicId === void 0 ? void 0 : state.byId[topicId]?.title);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: catalog?.trim() || session?.trim() || t("topic.untitled") });
}

//#endregion
//#region \0citeciter-css:src/client/entry/actions.module.css.mjs
var actions_module_css_default = {
	"jumpLabel": "GIZmgG_jumpLabel",
	"pillAction": "GIZmgG_pillAction",
	"pillChevron": "GIZmgG_pillChevron",
	"replyAnchor": "GIZmgG_replyAnchor",
	"userAnchor": "GIZmgG_userAnchor"
};

//#endregion
//#region src/client/entry/actions.tsx
const MAX_QUOTE = 2e4;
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
	const { readText, clearSelection, dismiss, ask, openAskMenu, t } = props;
	const facts = useSessionFacts(props);
	const opener = (0, react.useId)();
	if (!facts.visible) return null;
	const read = () => {
		const text = readText();
		if (text === null || text.trim() === "") {
			dismiss();
			return;
		}
		return text.slice(0, MAX_QUOTE);
	};
	const keep = (event) => {
		event.preventDefault();
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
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
				text
			});
			clearSelection();
			dismiss();
		},
		children: t("ask.button")
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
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
	})] });
}
function SendBackSelection(props) {
	const { readText, clearSelection, dismiss, sendBack, sessionId, useSessions, t } = props;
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
			sendBack(sessionId, text.slice(0, MAX_QUOTE));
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
			remove = registerAnchor(sessionId, messageId, () => {
				node.scrollIntoView({
					block: "center",
					inline: "nearest",
					behavior: "instant"
				});
				node.focus({ preventScroll: true });
				const status = label.current;
				if (status === null) return;
				fade?.cancel();
				status.textContent = t(user ? "source.question" : "source.answer");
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
	if (!facts.visible) return null;
	const text = () => {
		const found = require_model$1.replyText(nodes.values(), messageId);
		if (found === void 0) notify(t("notice.noReply"));
		return found?.slice(0, MAX_QUOTE);
	};
	if (facts.origin.topic) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.IconButton, {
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
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.IconButton, {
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
function HeaderButton({ sessionId, useSession, useSessions, useDocumentPortal, openHome, t }) {
	const subagent = useSession((session) => session.subagent !== null);
	const topic = useSessions((state) => require_model$1.isTopicSession(state.byId[sessionId]));
	const portal = useDocumentPortal();
	if (subagent || topic) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.IconButton, {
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
function ReadAction({ absolutePath, sessionId, useDocumentPortal, canRead, openWorkspace, t }) {
	const portal = useDocumentPortal();
	if (!canRead(absolutePath)) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.IconButton, {
		label: t("reader.open"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
		portal,
		onClick: () => {
			openWorkspace(sessionId, absolutePath);
		}
	});
}

//#endregion
//#region src/client/entry/source-links.ts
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
		async jump(sourceId, quote, nodes) {
			const binding = ctx.sessions.binding(sourceId);
			const unavailable = () => {
				ctx.contextMenus.notify(t("notice.missingMessage"), false);
			};
			if (ctx.sidebarRight.mounted.getSnapshot() !== sourceId || binding === void 0) return unavailable();
			const find = () => {
				const id = quote.messageId ?? (quote.seq === void 0 ? void 0 : require_model$1.messageAt(nodes.values(), quote.seq));
				return id === void 0 ? void 0 : anchors.get(key(sourceId, id));
			};
			if (find() === void 0 && quote.seq !== void 0) try {
				await binding.session.loadThrough(quote.seq);
			} catch (_historyFailed) {
				return unavailable();
			}
			if (ctx.sidebarRight.mounted.getSnapshot() !== sourceId) return unavailable();
			if (ctx.sidebarRight.isFullscreen()) ctx.sidebarRight.toggleExpanded();
			requestAnimationFrame(() => {
				const reveal = find();
				if (reveal === void 0 || ctx.sidebarRight.mounted.getSnapshot() !== sourceId) unavailable();
				else reveal();
			});
		}
	};
}

//#endregion
//#region src/client/migration/locale.ts
const migrationEn = {
	"migration.offer": "Copy earlier Topics, boards and documents.",
	"migration.title": "Earlier Citer data",
	"migration.dismiss": "Dismiss. Conversion stays available in Citer settings.",
	"migration.dismissFailed": "Could not dismiss the notice. Try again.",
	"migration.reportFailed": "Could not load the conversion report.",
	"migration.complete": "Conversion complete",
	"migration.unconverted": "Items not converted: {count}",
	"migration.hint": "Original files stay unchanged. Retrying skips items already copied.",
	"migration.retryIssues": "Retry conversion",
	"migration.again": "Check and convert",
	"migration.invalidTopic": "Invalid Topic metadata, owner or session layout",
	"migration.invalidDocument": "Invalid document metadata or content size",
	"migration.invalidReport": "Unreadable migration report",
	"migration.start": "Start conversion",
	"migration.search": "Looking for earlier Citer data…",
	"migration.progress": "Converting {index} of {total}",
	"migration.stop": "Stop",
	"migration.retry": "Continue conversion",
	"migration.paused": "Conversion stopped. You can continue.",
	"migration.done": "Copied {copied} · Already copied {already} · Needs attention {skipped}",
	"migration.warning.draft": "Topic copied. The earlier draft, its references or its files could not be fully restored.",
	"migration.warning.citation": "Topic copied. The selected passage could not be located in the document.",
	"migration.warning.document": "Topic copied. The linked document was unavailable.",
	"migration.failed": "Conversion stopped. Check the data folder and try again.",
	"migration.draft": "Restore draft text",
	"migration.draftFailed": "Could not restore the draft. Check the composer.",
	"migration.open": "Open earlier citation"
};
const migrationZh = {
	"migration.offer": "复制旧版 Topic、黑板和文档",
	"migration.title": "旧版 Citer 数据",
	"migration.dismiss": "关闭提示，仍可在 Citer 设置中转换",
	"migration.dismissFailed": "未能关闭提示，请重试。",
	"migration.reportFailed": "未能读取转换记录。",
	"migration.complete": "转换完成",
	"migration.unconverted": "有 {count} 项未能转换",
	"migration.hint": "原文件不会改动。重试会跳过已转换的项目。",
	"migration.retryIssues": "重试转换",
	"migration.again": "检查并转换",
	"migration.invalidTopic": "Topic 元数据、所属会话或会话目录结构无效",
	"migration.invalidDocument": "文档元数据或内容大小无效",
	"migration.invalidReport": "无法读取转换记录",
	"migration.start": "开始转换",
	"migration.search": "正在查找旧版 Citer 数据…",
	"migration.progress": "正在转换 {index} / {total}",
	"migration.stop": "停止",
	"migration.retry": "继续转换",
	"migration.paused": "转换已停止，可继续。",
	"migration.done": "已转换 {copied} 项 · 此前已转换 {already} 项 · 需检查 {skipped} 项",
	"migration.warning.draft": "Topic 已转换，旧草稿、引用或附件未能完整恢复。",
	"migration.warning.citation": "Topic 已转换，未能在文档中定位原引用。",
	"migration.warning.document": "Topic 已转换，原先关联的文档不可用。",
	"migration.failed": "转换中断。请检查数据目录后重试。",
	"migration.draft": "恢复草稿文本",
	"migration.draftFailed": "未能恢复草稿，请检查输入框。",
	"migration.open": "打开旧版引用"
};

//#endregion
//#region src/client/profile/locale.ts
const profileEn = {
	"profile.title": "My profile",
	"profile.first": "How would you like Citer to explain things?",
	"profile.focus": "Teaching style",
	"profile.engineering": "Engineering",
	"profile.learning": "Learning",
	"profile.balanced": "Balanced",
	"profile.engineeringHint": "Answer first. Skip the basics.",
	"profile.learningHint": "Start from scratch. Ask as we go.",
	"profile.balancedHint": "Adapt to the question.",
	"profile.background": "Add background (optional)",
	"profile.example": "e.g. I write Python and am learning statistics.",
	"profile.skip": "Skip",
	"profile.save": "Save",
	"profile.saved": "Saved",
	"profile.close": "Close",
	"profile.about": "Topics share this profile. Citer can update learning notes during a turn you start. Your preferences apply with your next message.",
	"profile.privacy": "Your background goes to the model with each Topic. Leave out secrets.",
	"profile.notes": "Subjects",
	"profile.count": "{count} points",
	"profile.single": "1 point",
	"profile.back": "Back to profile",
	"profile.edit": "Edit",
	"profile.removeSubject": "Delete subject",
	"profile.knows": "Understood",
	"profile.unsure": "Still unclear",
	"profile.prefers": "Preferences",
	"profile.empty": "No points yet.",
	"profile.nearLimit": "Nearly full · {used} / {limit} bytes",
	"profile.answers": "Pending answers",
	"profile.answerHint": "These answers go with your next message in that Topic. Delete them to cancel.",
	"profile.delete": "Delete",
	"profile.confirm": "Confirm deletion",
	"profile.retained": "Deleting does not remove information already sent in a Topic.",
	"profile.cancel": "Cancel",
	"profile.reset": "Delete profile and focus",
	"profile.error": "Could not save. Check the size and remove any secrets. Reopen to load newer edits.",
	"profile.loadError": "Could not open your profile.",
	"profile.retry": "Retry",
	"profile.vault": "Obsidian vault",
	"profile.vaultHint": "Optional and read-only. The model can search these notes. Excerpts it reads are sent to your model provider.",
	"profile.path": "Absolute vault folder path",
	"profile.detected": "Choose a detected vault",
	"profile.disconnect": "Disconnect",
	"profile.vaultError": "Enter an absolute folder path and try saving again."
};
const profileZh = {
	"profile.title": "我的档案",
	"profile.first": "你希望 Citer 怎么讲？",
	"profile.focus": "讲解方式",
	"profile.engineering": "工程",
	"profile.learning": "学习",
	"profile.balanced": "均衡",
	"profile.engineeringHint": "我有基础，先给结论，少提问",
	"profile.learningHint": "从头讲起，边讲边问我",
	"profile.balancedHint": "看问题调整",
	"profile.background": "补充背景（可选）",
	"profile.example": "例如：我会写 Python，正在学统计学。",
	"profile.skip": "跳过",
	"profile.save": "保存",
	"profile.saved": "已保存",
	"profile.close": "关闭",
	"profile.about": "所有 Topic 共享这份档案。Citer 可在你发起的对话中更新学科笔记。偏好更改从下一条消息起生效。",
	"profile.privacy": "背景会随 Topic 发给模型，请勿填写敏感信息。",
	"profile.notes": "学科笔记",
	"profile.count": "{count} 个知识点",
	"profile.single": "1 个知识点",
	"profile.back": "返回档案",
	"profile.edit": "编辑",
	"profile.removeSubject": "删除学科",
	"profile.knows": "已掌握",
	"profile.unsure": "仍困惑",
	"profile.prefers": "偏好",
	"profile.empty": "还没有知识点。",
	"profile.nearLimit": "接近上限 · {used} / {limit} 字节",
	"profile.answers": "待提交的回答",
	"profile.answerHint": "回答会随你在该 Topic 的下一条消息发给模型，删除即可取消。",
	"profile.delete": "删除",
	"profile.confirm": "确认删除",
	"profile.retained": "删除不会清除已发送到 Topic 的历史内容。",
	"profile.cancel": "取消",
	"profile.reset": "删除背景和讲解方式",
	"profile.error": "保存失败。请检查大小和敏感信息；如有其他修改，请重新打开。",
	"profile.loadError": "无法打开档案。",
	"profile.retry": "重试",
	"profile.vault": "Obsidian 笔记库",
	"profile.vaultHint": "选填，只读。模型可以搜索这个笔记库，读到的摘录会发送给模型提供商。",
	"profile.path": "笔记库文件夹的绝对路径",
	"profile.detected": "选择本机检测到的笔记库",
	"profile.disconnect": "断开连接",
	"profile.vaultError": "请输入文件夹的绝对路径后重新保存。"
};

//#endregion
//#region src/client/i18n.ts
const LOCALE_NAMESPACE = "citeciter";
const en$2 = {
	"home.title": "Citer",
	"home.guide": "Topics of this conversation",
	"home.loading": "Loading Topics…",
	"home.empty": "Select text in the conversation and choose “Ask Citer”, or start a Topic to ask in your own words.",
	"home.emptyTitle": "No Topics yet",
	"home.search": "Search titles and quotes",
	"home.clear": "Clear search",
	"home.noMatches": "No matching Topics.",
	"home.emptyArchived": "No archived Topics.",
	"home.failed": "Topics could not be loaded: {message}",
	"home.active": "Topics",
	"home.archivedTab": "Archived",
	"home.new": "New Topic",
	"home.library": "Library",
	"home.more": "More actions for {title}",
	"home.running": "Running",
	"home.attention": "Needs attention",
	"home.chooseModel": "Choose a model",
	"home.renameLabel": "Topic title",
	"time.now": "just now",
	"time.minutes": "{count} min ago",
	"time.hours": "{count} h ago",
	"time.days": "{count} d ago",
	"topic.untitled": "New Topic",
	"topic.back": "Back to Topics",
	"topic.switch": "Switch Topic",
	"topic.turns": "{count} turns",
	"topic.oneTurn": "1 turn",
	"topic.started": "Started {time}",
	"topic.duration": "Duration {time}",
	"topic.source": "From “{title}”",
	"topic.main": "Main conversation",
	"source.answer": "You quoted this answer",
	"source.question": "You quoted this message",
	"home.draft": "Draft",
	"home.deletionPending": "Deletion incomplete",
	"home.retry": "Retry",
	"topic.usage": "{count} tokens",
	"topic.purpose": "What would you like to explore?",
	"topic.starter.explain": "Explain the latest answer",
	"topic.starter.board": "Teach it on the blackboard",
	"topic.starter.check": "Find potential problems",
	"topic.starter.quiz": "Quiz me",
	"topic.prompt.explain": "Explain the latest answer in the main conversation. Walk me through the reasoning.",
	"topic.prompt.board": "Use the blackboard to walk me through the latest answer in the main conversation.",
	"topic.prompt.check": "Check the latest answer in the main conversation for potential problems, with evidence.",
	"topic.prompt.quiz": "Quiz me on the latest answer in the main conversation, one question at a time.",
	"topic.loading": "Opening Topic…",
	"topic.failed": "This Topic could not be opened: {message}",
	"menu.open": "Open",
	"menu.separate": "Open in new tab",
	"menu.rename": "Rename",
	"menu.archive": "Archive",
	"menu.restore": "Restore",
	"menu.delete": "Delete…",
	"menu.board": "Open board",
	"menu.boardLabel": "Board",
	"ask.button": "Ask Citer",
	"ask.more": "More ways to ask Citer",
	"ask.newTopic": "Ask in new Topic",
	"explain.action": "Explain in Citer",
	"sendBack.action": "Send to main conversation",
	"sendBack.button": "Send to main",
	"header.open": "Citer",
	"reader.open": "Read with Citer",
	"panel.title": "Citer Topics",
	"shortcut.open": "Open Citer",
	"shortcut.ask": "Ask Citer in the active Topic",
	"notice.prepareFailed": "Citer could not prepare the Topic: {message}",
	"notice.unavailable": "The Topic could not be opened.",
	"notice.refused": "The Topic is sending a message; try again when it finishes.",
	"notice.noReply": "This reply is not loaded; scroll to it and try again.",
	"notice.sentBack": "Added to the main conversation’s input.",
	"notice.sendBackFailed": "The main conversation’s input is busy.",
	"notice.noSource": "The main conversation of this Topic is not open.",
	"notice.missingMessage": "The quoted message is unavailable. Open Chat in the main conversation and try again.",
	"notice.archived": "Topic archived.",
	"notice.restored": "Topic restored.",
	"notice.undo": "Undo",
	"notice.deleted": "Topic deleted.",
	"notice.deletePending": "Deletion is incomplete. Retry from the Topic list.",
	"notice.deleteIntact": "Deletion could not start. The Topic and its files are unchanged.",
	"notice.actionFailed": "Citer could not finish: {message}",
	"notice.deliverRefused": "Citer did not send: the Topic is busy or its model is unavailable.",
	"dialog.cancel": "Cancel",
	"dialog.close": "Close",
	"dialog.renameTitle": "Rename Topic",
	"dialog.renameConfirm": "Rename",
	"dialog.deleteTitle": "Delete this Topic?",
	"dialog.deleteBody": "Citer removes this Topic’s conversation and files from its own folder. The main conversation and other Topics stay unchanged. This cannot be undone.",
	"dialog.deleteId": "Topic ID: {id}",
	"dialog.deleteConfirm": "Delete",
	"settings.title": "Citer",
	"settings.topics": "Topics",
	"settings.model": "Default model",
	"settings.modelHint": "As provider/model, such as deepseek-official/deepseek-flash. Empty uses the model selected in the main conversation.",
	"settings.readOnly": "Start new Topics read-only",
	"settings.readOnlyHint": "Each Topic’s composer can still change its permission.",
	"settings.presets": "Selection actions",
	"settings.presetsHint": "Listed under Ask Citer. Draft only fills the Topic’s composer; Send asks the model at once.",
	"settings.presetLabel": "Name",
	"settings.presetPrompt": "Prompt",
	"settings.presetDelivery": "Delivery of {label}",
	"settings.deliveryDraft": "Draft",
	"settings.deliverySend": "Send",
	"settings.presetAdd": "Add action",
	"settings.presetRemove": "Remove {label}",
	"settings.presetNew": "New action",
	"settings.board": "Blackboard",
	"settings.autoOpen": "Open the board when a lecture starts",
	"settings.captions": "Captions",
	"settings.voice": "Voice narration",
	"settings.voiceHint": "Speech is billed per character by the speech service.",
	"settings.speed": "Playback speed",
	"settings.timeout": "Continue after a question",
	"settings.seconds": "{count} s",
	"settings.off": "Off",
	"settings.motion": "Board motion",
	"settings.motionFull": "Full",
	"settings.motionReduced": "Reduced",
	"settings.teacher": "Teacher mode",
	"settings.teacherMarkers": "Mark moments worth reviewing",
	"settings.teacherHint": "Keep the Citer tab open to mark new evidence. Runs locally and never calls the model.",
	"settings.advanced": "Advanced",
	"settings.grace": "Keep a closed Topic loaded (seconds)",
	"settings.loading": "Loading settings…",
	"settings.unavailable": "Settings are unavailable while Citer’s Host part is not running.",
	"settings.readOnlyDocument": "These settings are managed elsewhere and cannot be changed here.",
	"settings.saveFailed": "Could not save: {message}",
	"preset.explain": "Explain",
	"preset.explainPrompt": "Explain this passage.",
	"preset.example": "Give an example",
	"preset.examplePrompt": "Give a concrete example of this.",
	"preset.check": "Check it",
	"preset.checkPrompt": "Is this correct? Check it against the conversation.",
	...profileEn,
	...migrationEn
};
const zh$2 = {
	"home.title": "Citer",
	"home.guide": "当前对话的 Topic",
	"home.loading": "正在加载 Topic…",
	"home.empty": "在主对话中选中文字，点“问 Citer”，也可以新建 Topic 直接提问。",
	"home.emptyTitle": "还没有 Topic",
	"home.search": "搜索标题和引用",
	"home.clear": "清除搜索",
	"home.noMatches": "没有找到匹配的 Topic。",
	"home.emptyArchived": "没有已归档的 Topic。",
	"home.failed": "无法加载 Topic：{message}",
	"home.active": "Topic",
	"home.archivedTab": "已归档",
	"home.new": "新 Topic",
	"home.library": "文库",
	"home.more": "“{title}”的更多操作",
	"home.running": "运行中",
	"home.attention": "需要你处理",
	"home.chooseModel": "需选择模型",
	"home.renameLabel": "Topic 标题",
	"time.now": "刚刚",
	"time.minutes": "{count} 分钟前",
	"time.hours": "{count} 小时前",
	"time.days": "{count} 天前",
	"topic.untitled": "新 Topic",
	"topic.back": "返回 Topic 列表",
	"topic.switch": "切换 Topic",
	"topic.turns": "{count} 轮",
	"topic.oneTurn": "1 轮",
	"topic.started": "{time}开始",
	"topic.duration": "时长 {time}",
	"topic.source": "来自「{title}」",
	"topic.main": "主对话",
	"source.answer": "你引用的回答",
	"source.question": "你引用的提问",
	"home.draft": "草稿",
	"home.deletionPending": "删除未完成",
	"home.retry": "重试",
	"topic.usage": "{count} token",
	"topic.purpose": "想深入了解哪一点？",
	"topic.starter.explain": "解释最近一轮回答",
	"topic.starter.board": "用黑板讲一遍",
	"topic.starter.check": "找出可能的问题",
	"topic.starter.quiz": "考考我",
	"topic.prompt.explain": "请解释主对话最近一轮回答，讲清楚其中的推理过程。",
	"topic.prompt.board": "请用黑板把主对话最近一轮回答讲一遍。",
	"topic.prompt.check": "请核对主对话最近一轮回答，找出可能的问题并给出依据。",
	"topic.prompt.quiz": "请围绕主对话最近一轮回答考考我，每次只问一个问题。",
	"topic.loading": "正在打开 Topic…",
	"topic.failed": "无法打开这个 Topic：{message}",
	"menu.open": "打开",
	"menu.separate": "在新标签页中打开",
	"menu.rename": "重命名",
	"menu.archive": "归档",
	"menu.restore": "恢复",
	"menu.delete": "删除…",
	"menu.board": "打开黑板",
	"menu.boardLabel": "黑板",
	"ask.button": "问 Citer",
	"ask.more": "更多提问方式",
	"ask.newTopic": "在新 Topic 中提问",
	"explain.action": "在 Citer 中讲解",
	"sendBack.action": "回传主对话",
	"sendBack.button": "回传主对话",
	"header.open": "Citer",
	"reader.open": "用 Citer 阅读",
	"panel.title": "Citer Topic",
	"shortcut.open": "打开 Citer",
	"shortcut.ask": "在当前 Topic 中问 Citer",
	"notice.prepareFailed": "Citer 无法准备 Topic：{message}",
	"notice.unavailable": "无法打开这个 Topic。",
	"notice.refused": "Topic 正在发送消息，请在完成后再试。",
	"notice.noReply": "这条回答尚未加载，请滚动到它再试。",
	"notice.sentBack": "已放入主对话的输入框。",
	"notice.sendBackFailed": "主对话的输入框正忙。",
	"notice.noSource": "这个 Topic 的主对话没有打开。",
	"notice.missingMessage": "未能定位这条引用，请在主对话中打开聊天视图后重试。",
	"notice.archived": "Topic 已归档。",
	"notice.restored": "Topic 已恢复。",
	"notice.undo": "撤销",
	"notice.deleted": "Topic 已删除。",
	"notice.deletePending": "删除未完成，请在 Topic 列表中重试。",
	"notice.deleteIntact": "未能开始删除，Topic 和文件均保持原样。",
	"notice.actionFailed": "Citer 未能完成操作：{message}",
	"notice.deliverRefused": "Citer 没有发送：Topic 正忙，或其模型不可用。",
	"dialog.cancel": "取消",
	"dialog.close": "关闭",
	"dialog.renameTitle": "重命名 Topic",
	"dialog.renameConfirm": "重命名",
	"dialog.deleteTitle": "删除这个 Topic？",
	"dialog.deleteBody": "Citer 会从自己的目录中删除这个 Topic 的对话和文件。主对话和其他 Topic 不受影响。此操作无法撤销。",
	"dialog.deleteId": "Topic ID：{id}",
	"dialog.deleteConfirm": "删除",
	"settings.title": "Citer",
	"settings.topics": "Topic",
	"settings.model": "默认模型",
	"settings.modelHint": "格式为 provider/model，例如 deepseek-official/deepseek-flash。留空时使用主对话中选中的模型。",
	"settings.readOnly": "新 Topic 默认只读",
	"settings.readOnlyHint": "每个 Topic 仍可在输入框中切换权限。",
	"settings.presets": "选区动作",
	"settings.presetsHint": "显示在“问 Citer”菜单中。“草稿”只填入 Topic 输入框；“发送”会立即询问模型。",
	"settings.presetLabel": "名称",
	"settings.presetPrompt": "提示词",
	"settings.presetDelivery": "“{label}”的发送方式",
	"settings.deliveryDraft": "草稿",
	"settings.deliverySend": "发送",
	"settings.presetAdd": "添加动作",
	"settings.presetRemove": "删除“{label}”",
	"settings.presetNew": "新动作",
	"settings.board": "黑板",
	"settings.autoOpen": "开讲时自动打开黑板",
	"settings.captions": "字幕",
	"settings.voice": "语音旁白",
	"settings.voiceHint": "语音由语音服务按字数计费。",
	"settings.speed": "播放速度",
	"settings.timeout": "提问后自动继续",
	"settings.seconds": "{count} 秒",
	"settings.off": "关闭",
	"settings.motion": "黑板动效",
	"settings.motionFull": "完整",
	"settings.motionReduced": "减少",
	"settings.teacher": "教师模式",
	"settings.teacherMarkers": "标出值得回顾的时刻",
	"settings.teacherHint": "保持 Citer 标签页打开，才会标出新证据。只在本地运行，从不调用模型。",
	"settings.advanced": "高级",
	"settings.grace": "关闭后 Topic 保持加载（秒）",
	"settings.loading": "正在加载设置…",
	"settings.unavailable": "Citer 的 Host 部分未运行时无法修改设置。",
	"settings.readOnlyDocument": "这些设置由其他位置管理，无法在此修改。",
	"settings.saveFailed": "无法保存：{message}",
	"preset.explain": "讲解",
	"preset.explainPrompt": "请讲解这段内容。",
	"preset.example": "举个例子",
	"preset.examplePrompt": "请为这段内容举一个具体的例子。",
	"preset.check": "帮我核对",
	"preset.checkPrompt": "这段内容对吗？请对照对话核对。",
	...profileZh,
	...migrationZh
};
const DICTIONARIES = {
	en: en$2,
	zh: zh$2
};

//#endregion
//#region src/client/resources.ts
const KNOWN_KINDS = /* @__PURE__ */ new Set([
	"topic",
	"board",
	"doc"
]);
const PREFIX = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/`;
const BOARD_TAB_KIND$1 = "citeciter-board";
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

//#endregion
//#region src/client/menus.tsx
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
		...topic.surface === "workspace" || topic.surface === "separate" ? [{
			id: "citeciter.library",
			label: t("home.library"),
			separatorBefore: true,
			run: () => {
				reader.openLibrary(topic.sourceId);
			}
		}, {
			id: "citeciter.profile",
			label: t("profile.title"),
			run: deps.openProfile
		}] : [],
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
		resolve: (request) => [...controller.presets().map((preset) => ({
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
				title: row?.title ?? ctx.sessions.list.getSnapshot().byId[topicId]?.title ?? "",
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
		resolve: ({ sessionId, path }) => reader.canRead(path) ? [{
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
		resolve: ({ sessionId }) => [{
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

//#endregion
//#region src/client/migration/run.ts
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

//#endregion
//#region src/client/migration/index.tsx
const Card = (0, react.lazy)(() => require.async("./client.views.js", { deps: ["./client.client-ui-controls.module.css.js","./client.client-settings-settings.module.css.js"] }).then((module) => ({ default: module.Card })));
const Report = (0, react.lazy)(() => require.async("./client.views.js", { deps: ["./client.client-ui-controls.module.css.js","./client.client-settings-settings.module.css.js"] }).then((module) => ({ default: module.Report })));
const Notice = (0, react.lazy)(() => require.async("./client.views.js", { deps: ["./client.client-ui-controls.module.css.js","./client.client-settings-settings.module.css.js"] }).then((module) => ({ default: module.Notice })));
function registerMigration(ctx, host, reader) {
	const t = ctx.locale.bind(LOCALE_NAMESPACE);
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

//#endregion
//#region src/client/reader/locale.ts
const en$1 = {
	library: "Library",
	title: "Reader",
	importFile: "Import",
	remove: "Delete",
	cancel: "Cancel",
	confirm: "Delete this copy? Topic citations will remain.",
	empty: "Import a PDF, Markdown document or text file to get started.",
	disclosure: "Importing saves a copy in the Citer library. The original stays unchanged.",
	text: "Plain text",
	loading: "Opening…",
	failed: "Could not open this document. It may have changed, been deleted or be unsupported.",
	failedAction: "This action could not be completed. Check the source and try again.",
	retry: "Retry",
	transient: "Workspace preview. Asking, quoting or highlighting saves this version to the library.",
	save: "Save copy",
	outline: "Contents",
	find: "Find",
	notes: "Annotations",
	back: "Back",
	next: "More results",
	none: "No matches",
	page: "Page or label",
	line: "Block",
	go: "Go",
	fit: "Fit width",
	rotate: "Rotate clockwise",
	area: "Select area",
	clear: "Dismiss",
	zoomIn: "Zoom in",
	zoomOut: "Zoom out",
	ask: "Ask Citer",
	quote: "Quote",
	highlight: "Highlight",
	note: "Note",
	current: "Recent Topic",
	fresh: "New Topic",
	excerpt: "Quote: send only the selected text",
	access: "Ask Citer: the model can read {where}",
	areaExcerpt: "Quote: send only the selected area",
	pageNumber: "Page {n}",
	blockNumber: "Paragraph {n}",
	lineNumber: "Line {n}",
	pageCount: "{n} pages",
	onePage: "1 page",
	scan: "{n} pages have no text. They may be scans. Select an area to ask about it.",
	oneScan: "1 page has no text. It may be a scan. Select an area to ask about it.",
	readNow: "Read just now",
	readMinutes: "Read {n} min ago",
	readHours: "Read {n} h ago",
	readDays: "Read {n} d ago",
	more: "More tools",
	to: "Send draft to",
	actual: "Actual size",
	previous: "Previous location",
	noNotes: "Select text or an area to add a highlight or note.",
	noOutline: "This document has no contents list.",
	opening: "Opening document…",
	indexing: "Indexing",
	searchBooks: "Search titles",
	searchText: "Search this document",
	emptyTitle: "Your library is empty",
	errorTitle: "Document unavailable",
	uploading: "Importing",
	addNote: "Add note",
	saveNote: "Save note",
	regionHint: "Drag on a page to select an area.",
	region: "Selected region",
	noText: "No usable text layer. Select an area instead.",
	unavailable: "Source unavailable",
	issue: "Could not insert a draft. Check the Topic before trying again.",
	close: "Close"
};
const zh$1 = {
	library: "文库",
	title: "阅读器",
	importFile: "导入",
	remove: "删除",
	cancel: "取消",
	confirm: "删除这份文档？Topic 中的引用会保留。",
	empty: "导入 PDF、Markdown 或纯文本文件，开始阅读。",
	disclosure: "导入时会复制一份到 Citer 文库，原文件不变。",
	text: "纯文本",
	loading: "正在打开…",
	failed: "无法打开文档。文档可能已变更、被删除，或格式不受支持。",
	failedAction: "操作未完成，请检查来源后重试。",
	retry: "重试",
	transient: "工作区预览。提问、引用或高亮时会把当前版本保存到文档库。",
	save: "保存副本",
	outline: "目录",
	find: "查找",
	notes: "批注",
	back: "返回",
	next: "更多结果",
	none: "未找到匹配内容",
	page: "页码或标签",
	line: "段落",
	go: "跳转",
	fit: "适合宽度",
	rotate: "顺时针旋转",
	area: "框选",
	clear: "取消选择",
	zoomIn: "放大",
	zoomOut: "缩小",
	ask: "问 Citer",
	quote: "引用",
	highlight: "高亮",
	note: "笔记",
	current: "最近的 Topic",
	fresh: "新 Topic",
	excerpt: "引用：只发送选中的文字",
	access: "问 Citer：模型可以读{where}",
	areaExcerpt: "引用：只发送框选区域",
	pageNumber: "第 {n} 页",
	blockNumber: "第 {n} 段",
	lineNumber: "第 {n} 行",
	pageCount: "{n} 页",
	onePage: "1 页",
	scan: "{n} 页没有文字，可能是扫描页，可用框选提问。",
	oneScan: "1 页没有文字，可能是扫描页，可用框选提问。",
	readNow: "刚刚读过",
	readMinutes: "{n} 分钟前读过",
	readHours: "{n} 小时前读过",
	readDays: "{n} 天前读过",
	more: "更多工具",
	to: "草稿发送到",
	actual: "实际大小",
	previous: "返回上次位置",
	noNotes: "选中文字或框选区域，即可高亮或添加笔记。",
	noOutline: "这份文档没有目录。",
	opening: "正在打开文档…",
	indexing: "正在建立索引",
	searchBooks: "搜索文档标题",
	searchText: "在文档中查找",
	emptyTitle: "文库还是空的",
	errorTitle: "无法打开文档",
	uploading: "正在导入",
	addNote: "添加笔记",
	saveNote: "保存笔记",
	regionHint: "在页面上拖动以框选区域。",
	region: "框选区域",
	noText: "没有可用文字，请尝试框选。",
	unavailable: "原文不可用",
	issue: "草稿未能插入，请先核对 Topic 再重试。",
	close: "关闭"
};
const dictionaries$1 = {
	en: en$1,
	zh: zh$1
};

//#endregion
//#region src/client/reader/client.ts
async function value(pending) {
	const result = await pending;
	if (!result.ok) throw result.error;
	return result.value;
}
function makeClient(ctx, host) {
	const service = ctx.remote.citeciter;
	function call(method, input, signal) {
		const invoke = service[method];
		return value(invoke.call(service, input, signal));
	}
	async function follow(method, input, signal, frame) {
		signal.throwIfAborted();
		const stream = ctx.remote.$stream({
			name: `citeciter ${method}`,
			open: (signal) => {
				return service[method].call(service, input, signal);
			},
			ended: () => require_streams.carrierLost("Reader stream ended")
		});
		const close = () => {
			stream.dispose();
		};
		signal.addEventListener("abort", close, { once: true });
		try {
			for await (const item of stream) {
				if (signal.aborted) break;
				if (item.value.type === "baseline" || item.value.type === "ready") item.accept();
				frame(item.value);
			}
		} finally {
			signal.removeEventListener("abort", close);
			await stream.dispose();
		}
	}
	async function draft(sourceId, validated, intent, fresh, signal, location) {
		const prepared = await value(service.prepare({
			sourceId,
			target: fresh ? "new" : "active",
			title: validated.title,
			evidence: {
				kind: "document",
				selectionId: validated.selectionId,
				intent
			}
		}, signal));
		if (!prepared.draft) throw new Error("Missing document draft");
		const { quote } = prepared.draft;
		if (!(await host.draft({
			sourceId,
			topicId: prepared.topicId,
			quote,
			summary: {
				title: validated.title,
				label: `${validated.title} · ${location}`,
				body: validated.excerpt || location
			}
		})).ok) throw new Error("Draft unavailable");
	}
	return {
		call,
		follow,
		draft
	};
}

//#endregion
//#region src/client/reader/index.tsx
const prefix = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/doc/`;
const id = "@kirkchinese/dsh-citeciter/reader";
const Page = (0, react.lazy)(() => require.async("./client.page.js", { deps: ["./client.workspace-reader-src-model.js","./client.shared-ids.js","./client.workspace-reader-src-search.js","./client.client-ui-icons.js","./client.client-ui-controls.module.css.js","./client.client-topic-icons.js"] }).then((n) => n.page_exports));
function readerTitleKey(address) {
	return address === prefix + "library" ? "library" : "title";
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
function registerReader(ctx, host) {
	ctx.effect(() => ctx.locale.register("citeciterReader", dictionaries$1), "citeciter: reader dictionary");
	const t = ctx.locale.bind("citeciterReader");
	const client = makeClient(ctx, host);
	const workspaces = /* @__PURE__ */ new Map();
	const anchors = /* @__PURE__ */ new Map();
	const names = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	const titles = {
		getTitle: (address) => names.get(address),
		setTitle(address, title) {
			if (names.get(address) === title) return;
			names.set(address, title);
			for (const listener of listeners) listener();
		},
		subscribeTitle(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
	const open = (sourceId, address) => {
		ctx.sidebarRight.openResourceIn(sourceId, address, { kind: require_addresses.DOC_TAB_KIND });
	};
	const entry = {
		canRead: (path) => require_reader.readerFormat(path) !== void 0,
		openWorkspace(sourceId, path) {
			if (!entry.canRead(path)) return;
			const address = prefix + "workspace/" + crypto.randomUUID();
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
		openDocument(sourceId, documentId, revision, anchor, title) {
			const address = `${prefix}${documentId}/${revision}`;
			if (title) titles.setTitle(address, title);
			if (anchor) anchors.set(address, anchor);
			else anchors.delete(address);
			open(sourceId, address);
		}
	};
	ctx.effect(() => host.routeResources("doc", async function* (address) {
		if (!address.startsWith(prefix)) yield resourceFailure("Invalid reader address");
		else yield {
			ok: true,
			value: { address }
		};
	}), "citeciter: document resources");
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id,
		kind: require_addresses.DOC_TAB_KIND,
		patterns: [`${prefix}**`],
		title: (address) => titles.getTitle(address) ?? t(readerTitleKey(address))
	}), "citeciter: reader tab type");
	ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: id,
		locale: "citeciterReader",
		inject: () => titles
	}, ReaderTitle));
	const injected = {
		client,
		entry,
		isTopic: host.isTopicSession,
		setTitle: titles.setTitle,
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
		destination: (address) => anchors.get(address),
		forget(address) {
			names.delete(address);
			anchors.delete(address);
			workspaces.delete(address);
		}
	};
	ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: id,
		locale: "citeciterReader",
		inject: () => injected
	}, ReaderTab));
	ctx.slots.inject("conversation.chat.assistant-actions", () => ctx.slots.register({
		name: "conversation.chat.assistant-actions",
		id: "citeciter.citations",
		order: 32,
		locale: "citeciterReader",
		inject: () => injected
	}, Citations));
	return entry;
}
function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, t }) {
	const { tab } = useTabInfo();
	const portal = useDocumentPortal();
	const address = tab.contentId;
	(0, react.useEffect)(() => {
		const close = () => forget(address);
		tab.signal.addEventListener("abort", close, { once: true });
		return () => tab.signal.removeEventListener("abort", close);
	}, [
		address,
		tab.signal,
		forget
	]);
	if (!tab.visible) return null;
	const isLibrary = address === prefix + "library";
	const input = route(sessionId, address);
	if (!isLibrary && !input) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		children: t("failed")
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("loading") }),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, {
			sourceId: sessionId,
			client,
			entry,
			input,
			portal,
			title: (name) => setTitle(address, name),
			destination: destination(address),
			revision: tab.navigation.revision,
			t
		}, address)
	});
}
function Citations({ sessionId, messageId, useSessions, isTopic, client, entry, t }) {
	const topic = useSessions((state) => isTopic(state.byId[sessionId]));
	const parent = useSessions((state) => state.byId[sessionId]?.parentId);
	const [rows, setRows] = (0, react.useState)([]);
	(0, react.useEffect)(() => {
		if (!topic || !parent) return;
		const controller = new AbortController();
		client.call("readerCitations", {
			topicId: sessionId,
			messageId
		}, controller.signal).then((result) => {
			if (!controller.signal.aborted) setRows(result.citations);
		}).catch((_unavailableTopic) => void 0);
		return () => controller.abort();
	}, [
		client,
		topic,
		parent,
		sessionId,
		messageId
	]);
	if (!topic || !parent) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: rows.map(({ citationId, title, anchor }) => {
		const part = anchor.parts[0];
		const name = title.split(/[\\/]/u).at(-1) || title;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_controls.Button, {
			size: "sm",
			title: name,
			"data-citer-citation": citationId,
			onClick: () => entry.openDocument(parent, anchor.documentId, anchor.revision, anchor, name),
			children: [
				name.slice(0, 24),
				" · ",
				part.kind === "page" ? t("pageNumber", { n: part.page }) : t("lineNumber", { n: part.line ?? 1 })
			]
		}, citationId);
	}) });
}

//#endregion
//#region src/shared/board.ts
const callId = zod.z.string().min(1).max(200);
const record = zod.z.record(zod.z.string(), zod.z.unknown());
const feedCall = zod.z.strictObject({
	callId,
	args: record,
	meta: record
});
const legacyCall = zod.z.strictObject({
	callId,
	args: zod.z.unknown()
});
const liveBeat = zod.z.strictObject({
	callId,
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
	"available"
]);
const lectureFrame = zod.z.discriminatedUnion("type", [
	zod.z.strictObject({
		type: zod.z.literal("baseline"),
		calls: zod.z.array(feedCall).max(2e3),
		legacy: zod.z.array(legacyCall).max(2e3),
		live: zod.z.array(liveBeat).max(24),
		writing: zod.z.boolean(),
		speaker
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

//#endregion
//#region src/client/board/board-client.ts
function boardClient(ctx) {
	let writeVoice;
	ctx.inject(["configForms"], (scope) => {
		const form = scope.configForms.get("citeciter");
		scope.effect(() => {
			writeVoice = (on) => form.set("boardVoice", on);
			return () => {
				writeVoice = void 0;
			};
		}, "citeciter: voice setting");
	});
	return {
		positions: /* @__PURE__ */ new Map(),
		played: /* @__PURE__ */ new Map(),
		voice: (on) => writeVoice?.(on) ?? Promise.resolve(false),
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

//#endregion
//#region src/client/board/board-placement.ts
const READABLE_BOARD_WIDTH = 640;
const CHROME_HEIGHT = 136;
const PADDING = 24;
const MARGIN = 16;
const TOP = 56;
function readableFloatRect(viewport, columnLeft) {
	const widest = Math.max(320, viewport.width - 32);
	const room = columnLeft === void 0 ? 0 : columnLeft - 32;
	let width = Math.min(widest, Math.max(640, Math.round(viewport.width * .6)));
	const beside = room >= 640;
	if (beside) width = Math.min(width, room);
	const tallest = Math.max(240, viewport.height - TOP - MARGIN);
	if ((width - PADDING) * 9 / 16 + CHROME_HEIGHT > tallest) width = Math.max(320, Math.round((tallest - CHROME_HEIGHT) * 16 / 9 + PADDING));
	const height = Math.min(tallest, Math.round((width - PADDING) * 9 / 16 + CHROME_HEIGHT));
	return {
		x: beside ? Math.max(MARGIN, columnLeft - MARGIN - width) : Math.max(MARGIN, Math.round((viewport.width - width) / 2)),
		y: TOP,
		width,
		height
	};
}

//#endregion
//#region src/client/board/locale.ts
const en = {
	title: "Board",
	titleOf: "Board · {title}",
	loading: "Preparing the board…",
	failed: "The board could not open: {message}",
	empty: "No lecture yet. Ask Citer to explain something on the board.",
	play: "Play",
	pause: "Pause",
	expand: "Open a larger floating board",
	teacher: "Waiting for the next step…",
	billing: "Speech synthesis is billed by character. Enable it for all boards?",
	enable: "Enable",
	cancel: "Cancel",
	dismiss: "Dismiss notice",
	renderFailed: "Could not draw the board. Reopen it to try again. {message}",
	mute: "Turn off narration",
	otherWindow: "Audio is playing in another window. Click to play here.",
	takeVoice: "Play audio in this window",
	unmute: "Turn on narration",
	preparing: "Preparing narration…",
	retry: "Retry",
	unlock: "Allow sound",
	voiceBlocked: "The browser paused audio. Click to allow narration.",
	voiceTimeout: "speech synthesis timed out",
	voiceInvalid: "the provider returned incomplete audio",
	voiceSaveFailed: "Could not save the narration setting. Try again.",
	previous: "Previous step",
	next: "Next step",
	continue: "Continue",
	replay: "Replay",
	seek: "Lecture position",
	speed: "Speed",
	outline: "Lecture outline",
	untitled: "Board",
	step: "Step {number}",
	ask: "Ask about this moment",
	asked: "The moment is quoted in the Topic composer.",
	askFailed: "The quote could not be placed in the Topic composer.",
	writing: "Writing…",
	held: "A step was rejected; the teacher will rewrite it.",
	ended: "End of lecture",
	check: "Question",
	answer: "Answer: {answer}.",
	answerLabel: "Your answer",
	answerPlaceholder: "Optional answer for your learning profile",
	answerFailed: "Your answer could not be saved.",
	reply: "Answer",
	think: "Continue when ready",
	countdown: "Continues in {seconds}s",
	frozen: "Paused · {seconds}s left",
	correct: "Correct.",
	wrong: "Not quite.",
	hint: "Hint: {hint}",
	voiceFailed: "Narration voice is unavailable, so the lecture plays silently: {message}",
	quoteLabel: "Board {time}",
	quoteTitle: "Board · {scene}",
	quoteDetail: "Step {beat} · {time}",
	card: "Board lecture",
	cardWriting: "Writing on the board…",
	cardSteps: "{scene} · {count} steps",
	cardPartial: "{scene} · {accepted} of {total} steps",
	cardFailed: "Rejected: {message}",
	cardStopped: "Stopped",
	cardPlay: "Play on the board",
	legacy: "Earlier board",
	classMode: "Class mode",
	classModeExit: "Leave class mode",
	voiceNoService: "this DSH has no speech synthesis (the Read Aloud bundle provides it)",
	voiceSignIn: "speech synthesis needs a DeepSeek sign-in or API key",
	voiceQuota: "the speech service is rate-limited or out of quota",
	voiceOff: "voice narration is off in Citer settings"
};
const zh = {
	title: "黑板",
	titleOf: "黑板 · {title}",
	loading: "正在准备黑板…",
	failed: "黑板无法打开：{message}",
	empty: "还没有板书。可以请 Citer 用黑板讲解。",
	play: "播放",
	pause: "暂停",
	expand: "在悬浮窗中放大黑板",
	teacher: "正在等老师写下一步…",
	billing: "语音合成按字数计费。为所有黑板开启语音旁白？",
	enable: "开启",
	cancel: "取消",
	dismiss: "关闭提示",
	renderFailed: "板书绘制失败，请重开黑板后再试。{message}",
	mute: "关闭语音旁白",
	otherWindow: "正在另一个窗口播放声音，点击切换到这里",
	takeVoice: "在这个窗口播放声音",
	unmute: "开启语音旁白",
	preparing: "正在准备语音…",
	retry: "重试",
	unlock: "允许播放",
	voiceBlocked: "浏览器暂停了声音，点击后可播放语音旁白。",
	voiceTimeout: "语音合成超时",
	voiceInvalid: "语音服务返回的音频不完整",
	voiceSaveFailed: "语音设置保存失败，请重试。",
	previous: "上一步",
	next: "下一步",
	continue: "继续",
	replay: "重播",
	seek: "讲解进度",
	speed: "速度",
	outline: "讲解提纲",
	untitled: "板书",
	step: "第 {number} 步",
	ask: "就此刻提问",
	asked: "已把此刻放入 Topic 输入框。",
	askFailed: "无法把引用放入 Topic 输入框。",
	writing: "正在板书…",
	held: "有一步未通过检查，老师会重写。",
	ended: "讲解结束",
	check: "小问题",
	answer: "答案是：{answer}。",
	answerLabel: "你的回答",
	answerPlaceholder: "可选，回答会记入学习档案",
	answerFailed: "回答未能保存。",
	reply: "回答",
	think: "想好了再继续",
	countdown: "{seconds} 秒后继续",
	frozen: "已暂停 · 剩 {seconds} 秒",
	correct: "答对了。",
	wrong: "这次答错了。",
	hint: "提示：{hint}",
	voiceFailed: "讲解语音不可用，改为静音播放：{message}",
	quoteLabel: "黑板 {time}",
	quoteTitle: "黑板 · {scene}",
	quoteDetail: "第 {beat} 步 · {time}",
	card: "黑板讲解",
	cardWriting: "正在板书…",
	cardSteps: "{scene} · {count} 步",
	cardPartial: "{scene} · {accepted}/{total} 步",
	cardFailed: "未采用：{message}",
	cardStopped: "已停止",
	cardPlay: "在黑板上播放",
	legacy: "旧版黑板",
	classMode: "上课模式",
	classModeExit: "退出上课模式",
	voiceNoService: "这个 DSH 没有语音合成（由“朗读”组件提供）",
	voiceSignIn: "语音合成需要登录 DeepSeek 账号或配置 API key",
	voiceQuota: "语音服务限流或额度不足",
	voiceOff: "Citer 设置中未开启语音旁白"
};
const dictionaries = {
	en,
	zh
};
const BOARD_LOCALE = "citeciterBoard";

//#endregion
//#region src/client/board/board-settings.ts
const DEFAULTS = Object.freeze({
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
	"boardCheckTimeout"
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

//#endregion
//#region src/client/board/index.tsx
const BOARD_TAB_ID = "@kirkchinese/dsh-citeciter/board";
const FLOAT_HEADER = 36;
const AUTO_OPEN_QUIET_MS = 6e5;
const BoardPage = (0, react.lazy)(() => require.async("./client.board-page.js", { deps: ["./client.client-streams.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js","./client.workspace-reader-src-model.js","./client.shared-ids.js","./client.workspace-reader-src-search.js","./client.client-ui-icons.js","./client.client-topic-icons.js","./client.page.js"] }).then((n) => n.board_page_exports));
const LectureCard = (0, react.lazy)(() => require.async("./client.card.js", { deps: ["./client.client-ui-icons.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js"] }));
function BoardTitle({ useTabInfo, useSceneTitles, useSessions, t }) {
	const id = parseBoardAddress(useTabInfo().tab.contentId);
	const scene = useSceneTitles((titles) => id === void 0 ? void 0 : titles[id]);
	const topic = useSessions((state) => id === void 0 ? void 0 : state.byId[id]?.title);
	const title = scene?.trim() || topic?.trim();
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: title ? t("titleOf", { title }) : t("title") });
}
function LectureCardRow(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LectureCard, { ...props })
	});
}
function BoardTab(props) {
	const { tab, panel, sidebar } = props.useTabInfo();
	const topicId = parseBoardAddress(tab.contentId);
	const settings = props.useSettings((value) => value);
	const request = props.usePlayRequests((requests) => topicId === void 0 ? void 0 : requests[topicId]);
	const portal = props.useDocumentPortal();
	const root = (0, react.useRef)(null);
	const { takePlacement, layout, sessionId, floatedBefore } = props;
	(0, react.useEffect)(() => {
		const element = root.current;
		if (topicId === void 0 || element === null) return;
		const anchor = takePlacement(sessionId, topicId);
		if (anchor === false || panel.isFloating || sidebar.fullscreen) return;
		const own = element.getBoundingClientRect();
		if (own.width >= 640) return;
		const view = element.ownerDocument.defaultView;
		if (view === null) return;
		const columnLeft = Math.min(own.left, anchor === null ? own.left - own.width : anchor.left);
		layout.float(tab.id, readableFloatRect({
			width: view.innerWidth,
			height: view.innerHeight
		}, Math.max(0, columnLeft)));
	}, [
		topicId,
		sessionId,
		tab.id,
		panel.isFloating,
		sidebar.fullscreen,
		takePlacement,
		layout
	]);
	if (topicId === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		children: props.t("failed", { message: tab.contentId })
	});
	const classMode = {
		active: sidebar.fullscreen && !panel.isFloating,
		toggle: () => {
			if (sidebar.fullscreen && !panel.isFloating) {
				layout.exitFullscreen();
				const key = `${sessionId} ${topicId}`;
				const restore = floatedBefore.get(key);
				floatedBefore.delete(key);
				if (restore !== void 0) layout.float(tab.id, restore);
				return;
			}
			if (panel.isFloating) {
				const own = root.current?.getBoundingClientRect();
				if (own !== void 0) floatedBefore.set(`${sessionId} ${topicId}`, {
					x: own.left,
					y: own.top - FLOAT_HEADER,
					width: own.width,
					height: own.height + FLOAT_HEADER
				});
				layout.dock(panel.id);
			}
			layout.enterFullscreen();
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: root,
		style: {
			minWidth: 0,
			minHeight: 0,
			height: "100%"
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: props.t("loading") }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BoardPage, {
				topicId,
				sourceId: props.sessionId,
				visible: tab.visible,
				settings,
				playRequest: request,
				client: props.client,
				scene: props.scene,
				expand: panel.isFloating ? void 0 : () => {
					const el = root.current;
					const win = el?.ownerDocument.defaultView;
					if (!el || !win) return;
					if (sidebar.fullscreen) layout.exitFullscreen();
					layout.float(tab.id, readableFloatRect({
						width: win.innerWidth,
						height: win.innerHeight
					}, el.getBoundingClientRect().left));
				},
				ask: props.ask,
				classMode,
				portal,
				t: props.t
			}, topicId)
		})
	});
}
function registerBoard(ctx, host, config) {
	ctx.effect(() => ctx.locale.register(BOARD_LOCALE, dictionaries), "citeciter: board dictionary");
	const t = ctx.locale.bind(BOARD_LOCALE);
	const settings = boardSettings(config);
	const client = boardClient(ctx);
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
	const entry = { open(sourceId, topicId, callId, anchor) {
		if (callId !== void 0) {
			seq += 1;
			requests = {
				...requests,
				[topicId]: {
					callId,
					seq
				}
			};
			for (const listener of [...requestListeners]) listener();
		}
		const address = boardAddress(topicId);
		if (!ctx.sidebarRight.openTabs.getSnapshot().some((tab) => tab.sessionId === sourceId && tab.contentId === address)) unplaced.set(`${sourceId} ${topicId}`, anchor ?? null);
		ctx.sidebarRight.openResourceIn(sourceId, address, {
			kind: BOARD_TAB_KIND,
			preferNewPane: true
		});
	} };
	ctx.effect(() => host.routeResources("board", async function* (address) {
		const topicId = parseBoardAddress(address);
		if (topicId === void 0) yield resourceFailure(`citeciter: invalid board address "${address}"`);
		else yield {
			ok: true,
			value: { topicId }
		};
	}), "citeciter: board resources");
	const topicTitle = (topicId) => {
		const title = ctx.sessions.list.getSnapshot().byId[topicId]?.title;
		return title !== void 0 && title.trim() !== "" ? title : void 0;
	};
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: BOARD_TAB_ID,
		kind: BOARD_TAB_KIND,
		keepMounted: true,
		patterns: [BOARD_ADDRESS_PATTERN],
		canOpen: (address) => parseBoardAddress(address) !== void 0,
		title: (address) => {
			const topicId = parseBoardAddress(address);
			const title = topicId === void 0 ? void 0 : topicTitle(topicId);
			return title === void 0 ? t("title") : t("titleOf", { title });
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
		topicTitle,
		takePlacement: (sourceId, topicId) => {
			const key = `${sourceId} ${topicId}`;
			if (!unplaced.has(key)) return false;
			const anchor = unplaced.get(key);
			unplaced.delete(key);
			return anchor;
		},
		floatedBefore: /* @__PURE__ */ new Map(),
		layout: {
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
			}
		}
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
		inject: () => ({ hooks: { sceneTitles } })
	}, BoardTitle));
	const autoOpened = /* @__PURE__ */ new Map();
	const cardInjected = {
		hooks: { settings },
		open: entry.open,
		claimAutoOpen(topicId) {
			const now = Date.now();
			const last = autoOpened.get(topicId);
			if (last !== void 0 && now - last < AUTO_OPEN_QUIET_MS) return false;
			autoOpened.set(topicId, now);
			return true;
		},
		isTopic: host.isTopicSession
	};
	ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
		name: "tool.call.toolview",
		key: BOARD_TOOLS.lecture,
		locale: BOARD_LOCALE,
		inject: () => cardInjected
	}, LectureCardRow));
	return entry;
}

//#endregion
//#region src/shared/migration.ts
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

//#endregion
//#region src/shared/typert.ts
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
	...BOARD_SCHEMAS,
	...require_addresses.TEACHER_SCHEMAS,
	...MIGRATION_SCHEMAS,
	...require_profile.PROFILE_SCHEMAS
};
const METHODS = {
	...TOPIC_METHODS,
	...require_reader.READER_METHODS,
	...BOARD_METHODS,
	...require_addresses.TEACHER_METHODS,
	...MIGRATION_METHODS,
	...require_profile.PROFILE_METHODS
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
	BOARD_SCHEMAS,
	require_addresses.TEACHER_SCHEMAS,
	MIGRATION_SCHEMAS,
	require_profile.PROFILE_SCHEMAS
]);
assertDisjoint("method", [
	TOPIC_METHODS,
	require_reader.READER_METHODS,
	BOARD_METHODS,
	require_addresses.TEACHER_METHODS,
	MIGRATION_METHODS,
	require_profile.PROFILE_METHODS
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
		decode: (value) => schema.parse(value?.data)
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

//#endregion
//#region src/client/remote.ts
const TYPERT_REMOTE = {
	package: require_ids.PACKAGE,
	descriptors: DESCRIPTORS
};

//#endregion
//#region src/client/settings/settings-section.tsx
const SettingsPage = (0, react.lazy)(() => require.async("./client.settings-page.js", { deps: ["./client.client-model.js","./client.client-ui-icons.js","./client.client-ui-controls.module.css.js","./client.shared-ids.js","./client.shared-profile.js","./client.client-profile-index.js","./client.client-settings-settings.module.css.js"] }));
function SettingsSection(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SettingsPage, {
			useSettings: props.useSettings,
			write: props.write,
			defaultPresets: props.defaultPresets,
			t: props.t,
			MigrationSettings: props.MigrationSettings,
			profile: props.profile
		})
	});
}

//#endregion
//#region src/client/teacher-loader.ts
function onTeacherEnabled(settings, fallback, load, install, failed) {
	let loading = false;
	let disposed = false;
	const enabled = () => {
		const form = settings.getSnapshot();
		return form.status === "ready" ? require_model$1.readSettings(form.value).teacherMarkers : fallback();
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

//#endregion
//#region src/shared/topics-state.ts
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

//#endregion
//#region src/client/topic-feed.ts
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

//#endregion
//#region src/client/topic-lease.ts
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
function topicRoute(ctx) {
	return async function* openTopic(address, { signal }) {
		const topicId = require_addresses.parseTopicAddress(address);
		if (topicId === void 0) {
			yield resourceFailure(`citeciter: invalid Topic address "${address}"`);
			return;
		}
		if (signal.aborted) return;
		const id = topicId;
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
			yield {
				ok: true,
				value: reference
			};
			for (;;) {
				const next = await frames.next();
				if (next.done === true || signal.aborted) break;
				next.value.accept();
			}
		} catch (error) {
			if (!signal.aborted) yield resourceFailure(`citeciter: Topic lease failed: ${require_streams.failureText(error)}`);
		} finally {
			signal.removeEventListener("abort", onAbort);
			reference?.release();
			await lease.dispose();
		}
	};
}

//#endregion
//#region src/client/index.tsx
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
function register(ctx, config) {
	ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), "citeciter: dictionary");
	const t = ctx.locale.bind(LOCALE_NAMESPACE);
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
	});
	ctx.effect(() => () => feeds.dispose(), "citeciter: Topic feeds");
	const controller = createController(ctx, t, config, feeds, drafts);
	const resources = createCiteciterResources();
	const host = {
		routeResources: resources.route,
		draft: controller.draft,
		isTopicSession: require_model$1.isTopicSession
	};
	ctx.effect(() => resources.route("topic", topicRoute(ctx)), "citeciter: Topic resources");
	const reader = registerReader(ctx, host);
	const board = registerBoard(ctx, host, config);
	const profile = require_profile$1.createProfile(ctx);
	const links = sourceLinks(ctx, t);
	const migration = registerMigration(ctx, host, reader);
	const extensions = {
		profile,
		board,
		links,
		HomeCard: migration.HomeCard,
		TopicNotice: migration.TopicNotice,
		MigrationLifetime: migration.Lifetime
	};
	ctx.effect(() => ctx.resources.register(resources.provider), "citeciter: resources");
	const stores = createMenuStores();
	registerMenus(ctx, {
		t,
		controller,
		stores,
		feeds,
		reader,
		openProfile: profile.open,
		openBoard: board.open
	});
	registerTabs(ctx, t, controller, feeds, stores.renameRequest, reader, extensions);
	registerEntries(ctx, controller, reader, links);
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
		scope.effect(() => onTeacherEnabled(scope.configForms.get(SETTINGS_ENTRY), () => config.teacherMarkers?.get() === true, () => require.async("./client.teacher.js", { deps: ["./client.shared-ids.js","./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.shared-teacher.js","./client.client-model.js","./client.client-ui-controls.module.css.js"] }), (module) => {
			module.registerTeacher(scope, host, config);
		}, (error) => {
			controller.notify(t("notice.actionFailed", { message: String(error) }));
		}), "citeciter: load teacher on opt-in");
	});
	ctx.inject(["shortcuts"], (scope) => {
		registerShortcuts(scope, t, controller);
	});
	ctx.inject(["sessionPanelActivities"], (scope) => {
		registerActivity(scope, t, controller, feeds);
	});
}
function registerTabs(ctx, t, controller, feeds, renameRequest, reader, extensions) {
	const topic = (sessionId) => ({
		hooks: { topics: feeds.get(sessionId) },
		TopicNotice: extensions.TopicNotice,
		profile: extensions.profile,
		drafts: controller.drafts,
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
				selection: controller.workspace.get(sessionId),
				renameRequest
			},
			restoreTopic: (topicId) => {
				controller.workspace.select(sessionId, topicId);
			},
			openLibrary: () => {
				reader.openLibrary(sessionId);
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
			const title = topicId === void 0 ? void 0 : ctx.sessions.list.getSnapshot().byId[topicId]?.title;
			return title !== void 0 && title.trim() !== "" ? title : t("topic.untitled");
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
}
function registerEntries(ctx, controller, reader, links) {
	const entry = {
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
	ctx.slots.inject("conversation.chat.user-actions", () => ctx.slots.register({
		name: "conversation.chat.user-actions",
		id: "citeciter.source",
		locale: LOCALE_NAMESPACE,
		inject: () => ({ registerAnchor: links.register })
	}, SourceAnchor));
	ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
		name: "conversation.session.header.utilities",
		id: "citeciter.open",
		order: -4,
		locale: LOCALE_NAMESPACE,
		inject: () => ({ openHome: (sourceId) => {
			controller.openHome(sourceId);
		} })
	}, HeaderButton));
	ctx.slots.inject("sidebar.right.tab.document.actions", () => ctx.slots.register({
		name: "sidebar.right.tab.document.actions",
		id: "citeciter.read",
		order: 50,
		locale: LOCALE_NAMESPACE,
		inject: () => ({
			canRead: (path) => reader.canRead(path),
			openWorkspace: (sourceId, path) => {
				reader.openWorkspace(sourceId, path);
			}
		})
	}, ReadAction));
}
function registerSettings(ctx, t, controller, MigrationSettings, profile) {
	const form = ctx.configForms.get(SETTINGS_ENTRY);
	const injected = {
		hooks: { settings: form },
		MigrationSettings,
		profile,
		write: (field, value) => form.set(field, value),
		defaultPresets: () => controller.presets()
	};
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
function registerActivity(ctx, t, controller, feeds) {
	const observed = /* @__PURE__ */ new Map();
	const observe = (sourceId, feed) => {
		let last;
		let items = [];
		return {
			getSnapshot: () => {
				const snapshot = feed.getSnapshot();
				if (snapshot === last) return items;
				last = snapshot;
				items = snapshot.topics.topics.filter((topic) => !topic.archived && !topic.deletionPending).map((topic) => ({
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
	ctx.effect(() => ctx.sessionPanelActivities.register({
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
	}), "citeciter: session panel activity");
	ctx.slots.inject("conversation.session.panel.activity.icon", () => ctx.slots.register({
		name: "conversation.session.panel.activity.icon",
		key: "citeciter"
	}, require_icons.CiterIcon));
}

//#endregion
exports.apply = apply;
exports.inject = inject;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/entry/actions.module.css": { text: (context) => `.GIZmgG_pillAction{color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13);white-space:nowrap;cursor:pointer;background:0 0;border:0;border-radius:0;align-items:center;gap:2px;padding:5px 10px;display:inline-flex}.GIZmgG_pillChevron{color:var(--dsw-alias-label-secondary);padding:5px 8px 5px 2px}.GIZmgG_pillChevron>svg{width:14px;height:14px}.GIZmgG_replyAnchor{border-radius:var(--dsw-radius-sm);display:inline-flex;position:relative}.GIZmgG_userAnchor{pointer-events:none;border-radius:var(--dsw-radius-sm);width:28px;height:28px;position:absolute}.GIZmgG_jumpLabel{z-index:1;pointer-events:none;white-space:nowrap;font:12px/18px var(--dsw-font-family);color:var(--dsw-alias-label-primary);border-radius:var(--dsw-radius-sm);position:absolute;top:50%;left:100%;transform:translateY(-50%)}.GIZmgG_userAnchor .GIZmgG_jumpLabel{left:auto;right:100%}.GIZmgG_jumpLabel:not(:empty){background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-soft);padding:4px 8px}.GIZmgG_pillAction:focus-visible{background:var(--dsw-alias-button-floating-hover)}@media (hover:hover){.GIZmgG_pillAction:hover{background:var(--dsw-alias-button-floating-hover)}}` },
} }) });
