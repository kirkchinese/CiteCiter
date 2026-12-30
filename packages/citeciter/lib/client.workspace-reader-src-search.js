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
