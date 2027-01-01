import { z } from "zod";

//#region .build/host/shared/ids.js
/**
* Identities every wire module shares. Feature wire modules (`reader.ts`, `board*.ts`) import these and never
* `protocol.ts`, because `protocol.ts` imports their evidence schemas and the reverse import would be a cycle.
*/
/** npm package that owns the Remote methods, the client bundle and the Typert type symbols. */
const PACKAGE = "@kirkchinese/dsh-citeciter";
/** Cordis service key and Remote namespace of the Citer Host. */
const SERVICE = "citeciter";
/** A DSH Session id (Topic or source) at the wire boundary: no path separators or control characters. */
const sessionIdSchema = z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u);

//#endregion
//#region .build/host/shared/code.js
/**
* Code lecture contracts: the changes one turn of the source conversation made, the click that explains them, and the
* material a lecture shows. The material is Citer's own frozen copy, because DSH forgets a comparison when the source
* conversation is closed or the Host restarts.
*/
const count$2 = z.int().nonnegative();
const line = z.int().positive();
const path$1 = z.string().min(1).max(4096);
const fileKey = z.string().regex(/^f\d{1,4}$/u);
const hunkId = z.string().regex(/^h\d{1,4}$/u);
/**
* Why a file has no code in the material; only its name and counts are known, also to the model. `secret`: the change or
* file holds a credential; `private`: a credential file by name; `link`: a symbolic or hard link; `special`: not a regular
* file; `missing`: the file is gone and the change cannot be rebuilt. `protected` appears only in lectures saved before
* these reasons existed.
*/
const omitted = z.enum([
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
/** Host home in `/` form; present only when a path is absolute, so the browser can shorten it to `~`. */
const home = z.string().min(1).max(4096).optional();
/** What to explain: a turn by its latest `workspace/changes` event, or, for turns DSH has forgotten, the repository. */
const requested = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("turn"),
		seq: count$2
	}),
	z.strictObject({ kind: z.literal("uncommitted") }),
	z.strictObject({ kind: z.literal("commit") })
]);
/** The same, as found. */
const origin = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("turn"),
		turn: line,
		seq: count$2,
		/** DSH had forgotten the comparison; rebuilt from the edit calls in the log, so changes by commands are missing. */
		rebuilt: z.literal(true).optional()
	}),
	z.strictObject({ kind: z.literal("uncommitted") }),
	z.strictObject({
		kind: z.literal("commit"),
		commit: z.string().max(64),
		subject: z.string().max(300)
	})
]);
const changesInput = z.strictObject({
	sourceId: sessionIdSchema,
	origin: requested
});
const changedFile = z.strictObject({
	/** Position in the DSH summary, the identity `explainChanges` takes. */
	index: count$2,
	/** Relative inside the working folder, else absolute with `/` separators. */
	path: path$1,
	added: count$2,
	deleted: count$2,
	/** Set when the file is sent by name only, or is left out unless the user ticks it (`generated`). */
	omitted: omitted.optional(),
	/** For `secret`: the first line that looks like a credential, so that the user can judge it. */
	line: line.optional()
});
const changes = z.discriminatedUnion("state", [z.strictObject({
	state: z.literal("ready"),
	origin,
	model: z.strictObject({
		provider: z.string(),
		model: z.string()
	}).optional(),
	files: z.array(changedFile).max(500),
	home,
	/** Includes files beyond the list. */
	total: count$2,
	added: count$2,
	deleted: count$2
}), z.strictObject({ state: z.literal("gone") })]);
const explainResult = z.discriminatedUnion("accepted", [z.strictObject({
	accepted: z.literal(true),
	topicId: sessionIdSchema
}), z.strictObject({
	accepted: z.literal(false),
	/** The Topic that was prepared, when there is one: the user can send from there. */
	topicId: sessionIdSchema.optional(),
	reason: z.enum([
		"gone",
		"changed",
		"nothing",
		"model-unavailable",
		"failed"
	]),
	omitted: omitted.optional()
})]);
/** First line and number of lines on each side. */
const hunk = z.strictObject({
	id: hunkId,
	old: z.tuple([count$2, count$2]),
	new: z.tuple([count$2, count$2])
});
const codeFile = z.strictObject({
	key: fileKey,
	path: path$1,
	/** `unchanged`: loaded for a lecture that talks about code outside the change. */
	status: z.enum([
		"added",
		"modified",
		"deleted",
		"renamed",
		"unchanged"
	]),
	/** Former path only when a recorded move or a Git comparison proves the rename. */
	from: path$1.optional(),
	added: count$2,
	deleted: count$2,
	lang: z.string().max(40),
	/** `full`: the whole file. `hunks`: only the changed places, because the file has changed again since. */
	body: z.enum([
		"full",
		"hunks",
		"none"
	]),
	omitted: omitted.optional(),
	line: line.optional(),
	hunks: z.array(hunk).max(2e3)
});
const material = z.strictObject({
	id: z.uuid(),
	origin,
	/** Grows only when a lecture loads a file outside the change. */
	files: z.array(codeFile).max(600),
	home,
	/** Folders the lecture may read and search; absent: only the working folder. */
	folders: z.array(path$1).max(16).optional(),
	total: count$2,
	added: count$2,
	deleted: count$2
});
/** `CodeLine` of the lecture engine. */
const codeRow = z.strictObject({
	kind: z.enum([
		"context",
		"add",
		"remove"
	]),
	old: line.optional(),
	new: line.optional(),
	text: z.string().max(2e4),
	tokens: z.array(count$2).max(8192).optional(),
	marks: z.array(z.tuple([count$2, count$2])).max(64).optional()
});
const fileBody = z.strictObject({
	file: fileKey,
	rows: z.array(codeRow).max(4e4)
});
const CODE_SCHEMAS = {
	CodeChangesInput: changesInput,
	CodeChanges: changes,
	CodeExplainInput: changesInput.extend({
		/** One per click. A repeated request returns the Topic of the first one and never sends again. */
		requestId: z.uuid(),
		/** Localized Topic title supplied by the entry that initiated the lecture. */
		title: z.string().trim().min(1).max(200).optional(),
		/** Indexes of the listed files; omitted: everything the picker preselects. */
		files: z.array(count$2).min(1).max(500).optional(),
		/** Rebuilt lists may assign different indexes. Reopen the picker if its source has changed. */
		rebuilt: z.boolean().optional()
	}),
	CodeExplainResult: explainResult,
	CodeFileInput: z.strictObject({
		topicId: sessionIdSchema,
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
/** Travels in the `lecture` stream, so the second screen receives it the same way. */
const codeMaterialSchema = material;
const codeOriginSchema = origin;
/** One lecture holds at most this much, so that its notice stays readable. A single file always fits. */
const CHANGES_LIMIT = {
	files: 40,
	lines: 1500
};
/** Whether one more file of `lines` changed lines fits next to `taken` files with `used` lines. */
function fits(taken, used, lines) {
	return taken === 0 || taken < CHANGES_LIMIT.files && used + lines <= CHANGES_LIMIT.lines;
}
/**
* What a lecture takes when nobody chooses: in list order every file without an omission that still fits next to the
* smaller ones before it, so that one large file never crowds out the rest; a lone large file only when nothing else fits.
*/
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
/** Name of the tool that teaches with real code. */
const CODE_TOOL = "code_lecture";

//#endregion
//#region ../reader/src/model.ts
const MAX_PAGES = 5e3;
const MAX_PDF_BYTES = 134217728;
const MAX_FLOW_BYTES = 16777216;
const MAX_TEXT = 262144;
const MAX_RUNS = 16384;
const MAX_BOXES = 128;
const MAX_QUOTE = 32e3;
const PDFJS_VERSION = "6.3.289";
/** Pinned digest prefix of the sorted offline binary tree; the packaging test verifies it. */
const PDF_ASSET_VERSION = "cmaps-fonts-wasm-f12ee329a6bace00";
const PRIOR_PDF_PROJECTION = `pdfjs-${PDFJS_VERSION}/${PDF_ASSET_VERSION}/packed-strict-no-system-fonts/raw-eol-v1/fold-v1`;
const PDF_PROJECTION = `${PRIOR_PDF_PROJECTION}/signs-scan-v1`;
const FLOW_PROJECTION = "utf16-bom-stripped/gfm-math-v1/fold-v1";
const offset$2 = z.int().nonnegative();
const id$3 = z.string().min(1).max(160);
const digest$2 = z.string().regex(/^[a-f0-9]{64}$/u);
const fraction = z.number().min(0).max(1);
const rotation = z.literal([
	0,
	90,
	180,
	270
]);
const page$1 = z.int().min(1).max(MAX_PAGES);
const UnitSchema = z.union([page$1, id$3]);
const RevSchema = z.strictObject({
	documentId: z.uuid(),
	revision: digest$2,
	rendition: digest$2
});
const EditionSchema = RevSchema.extend({
	schema: z.literal(2),
	title: z.string().min(1).max(512),
	format: z.enum([
		"pdf",
		"markdown",
		"text",
		"docx",
		"epub",
		"html"
	]),
	bytes: z.int().positive().max(MAX_PDF_BYTES),
	importedAt: offset$2,
	layout: z.enum(["fixed", "flow"]),
	pageCount: page$1.optional(),
	projectionId: id$3,
	outlineState: z.enum([
		"pending",
		"embedded",
		"derived",
		"none"
	])
}).refine((e) => e.layout === "fixed" ? e.pageCount !== void 0 && (e.format === "pdf" || e.format === "docx") : e.pageCount === void 0 && e.bytes <= 16777216 && e.format !== "pdf" && e.format !== "docx");
const ordered = ([x, y, right, bottom]) => x < right && y < bottom;
const PdfViewSchema = z.tuple([
	z.number(),
	z.number(),
	z.number(),
	z.number()
]).refine(ordered);
const BoxSchema = z.tuple([
	fraction,
	fraction,
	fraction,
	fraction
]).refine(ordered);
const span$1 = {
	start: offset$2,
	end: offset$2
};
const SourceSpanSchema = z.strictObject({
	absoluteStart: offset$2,
	absoluteEnd: offset$2
}).refine((s) => s.absoluteStart < s.absoluteEnd);
const context = z.string().max(64).refine((s) => s.isWellFormed());
const QuoteSchema = z.strictObject({
	...span$1,
	exact: z.string().min(1).max(MAX_QUOTE).refine((s) => !!s.trim() && s.isWellFormed()),
	prefix: context,
	suffix: context,
	textHash: digest$2
}).refine((q) => q.end - q.start === q.exact.length);
const FixedSchema = z.strictObject({
	kind: z.literal("page"),
	page: page$1,
	label: z.string().max(128).optional(),
	boxes: z.array(BoxSchema).max(128),
	quote: QuoteSchema.optional(),
	items: z.array(offset$2).max(MAX_RUNS).optional()
}).refine((p) => p.quote ? p.boxes.length > 0 : p.items === void 0 && p.boxes.length <= 1);
const FlowSchema = z.strictObject({
	kind: z.literal("flow"),
	unit: id$3,
	quote: QuoteSchema,
	source: SourceSpanSchema.optional(),
	cfi: z.string().max(512).optional(),
	line: z.int().positive().optional()
});
const AnchorSchema = RevSchema.extend({
	projectionId: id$3,
	parts: z.array(z.discriminatedUnion("kind", [FixedSchema, FlowSchema])).min(1).max(32)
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
const QualitySchema = z.enum([
	"text",
	"suspect",
	"no-text",
	"ocr",
	"failed"
]);
const PageShardSchema = z.strictObject({
	page: page$1,
	view: PdfViewSchema,
	userUnit: z.number().positive().max(75e3),
	rotate: rotation,
	text: z.string().max(MAX_TEXT),
	textHash: digest$2,
	quality: QualitySchema,
	runs: z.array(z.strictObject({
		...span$1,
		item: offset$2,
		box: BoxSchema,
		dir: z.enum([
			"ltr",
			"rtl",
			"ttb"
		]),
		eol: z.boolean(),
		/** Normalized interior UTF-16 boundaries, only requested when locating passages. */
		advances: z.array(fraction).max(MAX_TEXT).optional(),
		unreliable: z.literal(true).optional(),
		original: z.string().length(1).optional()
	})).max(MAX_RUNS)
}).refine((s) => s.runs.every((r, i) => r.start < r.end && r.end <= s.text.length && (!r.eol || s.text[r.end] === "\n") && (!r.advances || r.advances.length === r.end - r.start - 1 && r.advances.every((x, i, a) => !i || x >= a[i - 1])) && (i === 0 || r.start >= s.runs[i - 1].end && r.item > s.runs[i - 1].item)));
const FlowShardSchema = z.strictObject({
	unit: id$3,
	line: z.int().positive(),
	absoluteStart: offset$2,
	text: z.string().max(16384),
	textHash: digest$2
});
const OutlineNodeSchema = z.strictObject({
	id: id$3,
	parent: id$3.optional(),
	title: z.string().min(1).max(512),
	first: UnitSchema,
	last: UnitSchema.optional(),
	inferred: z.boolean()
}).refine((n) => n.last === void 0 || typeof n.first === typeof n.last && (typeof n.first !== "number" || typeof n.last === "number" && n.first <= n.last));
const PdfInfoSchema = z.strictObject({
	pageCount: page$1,
	labels: z.array(z.string().max(128)).max(MAX_PAGES).nullable(),
	outline: z.array(OutlineNodeSchema).max(4096)
}).refine((info) => !info.labels || info.labels.length === info.pageCount);
const AnnotationSchema = z.strictObject({
	id: id$3,
	anchor: AnchorSchema,
	kind: z.enum([
		"highlight",
		"note",
		"term"
	]),
	body: z.string().max(MAX_QUOTE).optional(),
	rev: offset$2,
	updatedAt: offset$2
});
const ReadingPlaceSchema = RevSchema.extend({
	unit: UnitSchema,
	offset: offset$2.optional(),
	yFraction: fraction,
	zoom: z.union([z.literal("fit"), z.number().min(.25).max(5)]),
	rotation,
	updatedAt: offset$2
});
const AffineSchema = z.tuple([
	z.number(),
	z.number(),
	z.number(),
	z.number(),
	z.number(),
	z.number()
]);
const LoggedImageSchema = z.strictObject({
	assetId: id$3,
	attachmentId: id$3,
	width: z.int().positive().max(1600),
	height: z.int().positive().max(1600),
	mediaType: z.enum([
		"image/png",
		"image/jpeg",
		"image/webp"
	]),
	bytes: z.int().positive().max(2097152),
	toPage: AffineSchema
}).refine((i) => i.width * i.height <= 2e6);
const EvidenceSchema = z.strictObject({
	citationId: id$3,
	anchor: AnchorSchema,
	title: z.string().min(1).max(512),
	excerpt: z.string().max(MAX_QUOTE).optional(),
	image: LoggedImageSchema.optional(),
	origin: z.enum(["user", "tool"])
});

//#endregion
//#region ../reader/src/search.ts
const scope = z.union([
	z.strictObject({
		first: z.int().positive(),
		last: z.int().positive().optional()
	}).refine((s) => s.first <= (s.last ?? s.first)),
	z.strictObject({ section: z.string().min(1).max(160) }),
	z.strictObject({ unit: z.string().min(1).max(160) })
]);
const QuerySchema = z.strictObject({
	query: z.string().min(1).max(160).refine((s) => s.isWellFormed() && !!s.trim()),
	within: scope.optional(),
	mode: z.enum(["literal", "terms"]).optional(),
	limit: z.int().min(1).max(10).optional()
});
const offset$1 = z.int().nonnegative();
const LexiconSchema = z.strictObject({
	version: z.literal(1),
	unit: UnitSchema,
	textHash: z.string().regex(/^[0-9a-f]{64}$/u),
	quality: QualitySchema,
	folded: z.string().max(MAX_TEXT * 3),
	groups: z.array(z.strictObject({
		start: offset$1,
		end: offset$1,
		length: offset$1,
		terms: z.array(z.tuple([
			z.string().min(1).max(320),
			z.int().positive(),
			offset$1
		])).max(4096)
	})).max(2048)
});

//#endregion
//#region .build/host/shared/reader.js
/** Reader-only Remote contracts. No library bytes or quoted text are broadcast as catalog events. */
const UPLOAD_CHUNK = 262144;
const BYTE_WINDOW = 1048576;
/** Message of a call on a handle the Host no longer holds, such as one closed with its peer's lost connection. */
const READER_HANDLE_GONE = "Reader handle unavailable";
const id$2 = z.uuid();
const digest$1 = z.string().regex(/^[a-f0-9]{64}$/u);
const offset = z.int().nonnegative();
const title$1 = z.string().trim().min(1).max(200);
const base64 = z.string().max(4 * Math.ceil(2097152 / 3)).base64();
const format = z.enum([
	"pdf",
	"markdown",
	"text"
]);
const handle = z.strictObject({ handle: id$2 });
const document = z.strictObject({
	documentId: id$2,
	revision: digest$1
});
/** A document edition with its title, as a new Topic takes it. */
const documentPointerSchema = document.extend({ title: title$1 });
const upload = z.strictObject({ uploadId: id$2 });
const span = z.strictObject({
	start: offset,
	end: offset
});
const progress = z.strictObject({
	indexed: offset,
	noText: offset,
	failed: offset,
	pending: offset,
	total: offset
});
const readerFolder = z.string().trim().min(1).max(255).regex(/^[^\\/:\u0000-\u001f]+$/u);
/**
* `indexing`: pages are being indexed right now, because a reader has the document open; else the rest waits. `page`: the
* page of the reading place in a fixed layout. `cover`: a reader drew the first page as a cover (`readerCover`).
*/
const row = z.strictObject({
	edition: EditionSchema,
	progress,
	folder: readerFolder.optional(),
	readAt: offset.optional(),
	page: z.int().positive().optional(),
	cover: z.literal(true).optional(),
	indexing: z.literal(true).optional()
});
const entry$2 = row.extend({
	handle: id$2,
	transient: z.boolean(),
	place: ReadingPlaceSchema.optional(),
	notes: z.array(AnnotationSchema)
});
const hit = z.strictObject({
	unit: UnitSchema,
	match: span,
	snippet: span,
	quality: QualitySchema,
	text: z.string().max(320),
	anchor: AnchorSchema.optional()
});
const citationId = z.string().regex(/^C[a-zA-Z0-9_-]{1,64}$/u);
const readerCitationSchema = z.strictObject({
	citationId,
	title: title$1,
	anchor: AnchorSchema
});
/** `label` is the readable first line of the quote, as the reader shows the place (`survey.pdf · 第 1 页`). */
const documentEvidenceSchema = z.strictObject({
	kind: z.literal("document"),
	selectionId: id$2,
	intent: z.enum(["ask", "quote"]),
	label: z.string().max(200).optional()
});
const receiptLink = z.strictObject({
	citationId: z.string().regex(/^C[A-Za-z0-9_-]{16}$/u),
	hash: digest$1
});
/** The place a reading tool cited first, for the transcript row's link; the model never sees it. */
const toolPlace = z.strictObject({
	title: title$1,
	anchor: AnchorSchema
});
/** Presentation meta of `citer_read`, `citer_find` and `citer_image`. */
const readerCitationsMetaSchema = z.strictObject({
	kind: z.literal("reader-citations"),
	links: z.array(receiptLink).max(10),
	place: toolPlace.optional()
});
/**
* Presentation meta of `citer_open`. `link` and `doc` are present when a file or title was opened: the logged result is
* the grant. Turning an open document (`doc` + `page`, or `cite`) carries `page` or `anchor` and grants nothing.
*/
const readerOpenMetaSchema = z.strictObject({
	kind: z.literal("reader-open"),
	link: receiptLink.optional(),
	doc: z.string().regex(/^D[a-f0-9]{8}$/u).optional(),
	documentId: id$2,
	revision: digest$1,
	title: title$1,
	format: EditionSchema.shape.format,
	page: z.int().positive().optional(),
	anchor: AnchorSchema.optional()
});
const READER_SCHEMAS = {
	ReaderEmpty: z.strictObject({}),
	ReaderAck: z.strictObject({ ok: z.literal(true) }),
	ReaderBinary: z.instanceof(Uint8Array),
	ReaderHandle: handle,
	ReaderLibraryFrame: z.discriminatedUnion("type", [
		z.strictObject({
			type: z.literal("baseline"),
			documents: z.array(row)
		}),
		z.strictObject({
			type: z.literal("upsert"),
			document: row
		}),
		document.extend({ type: z.literal("remove") })
	]),
	ReaderBegin: z.strictObject({
		name: title$1,
		size: z.int().positive().max(MAX_PDF_BYTES),
		format,
		requestId: id$2
	}),
	ReaderUpload: upload,
	ReaderUploadState: upload.extend({
		nextByte: offset,
		maxChunk: z.int().positive().max(UPLOAD_CHUNK)
	}),
	ReaderPut: upload.extend({
		offset,
		base64: z.string().min(1).max(4 * Math.ceil(UPLOAD_CHUNK / 3)).base64()
	}),
	ReaderEdition: EditionSchema,
	ReaderOpen: z.union([document.extend({ sourceId: sessionIdSchema }), z.strictObject({
		sourceId: sessionIdSchema,
		path: z.string().min(1).max(32768)
	})]),
	ReaderEntry: entry$2,
	ReaderDelete: document.extend({ confirm: id$2 }),
	ReaderBytes: handle.extend({
		offset,
		length: z.int().positive().max(BYTE_WINDOW)
	}),
	ReaderAsset: z.union([z.strictObject({
		kind: z.enum([
			"cmaps",
			"standard_fonts",
			"wasm"
		]),
		filename: z.string().max(128).regex(/^[A-Za-z0-9_-]+\.(?:bcmap|ttf|pfb|js|wasm)$/u)
	}), z.strictObject({
		kind: z.literal("worker"),
		filename: z.literal("pdf.worker.min.mjs")
	})]),
	ReaderOutline: z.strictObject({
		labels: z.array(z.string().max(128)).nullable(),
		outline: z.array(OutlineNodeSchema)
	}),
	ReaderQuery: handle.extend({
		query: QuerySchema,
		cursor: z.string().max(128).optional()
	}),
	ReaderResults: z.strictObject({
		items: z.array(hit).max(10),
		partial: z.boolean(),
		coverage: progress,
		next: z.string().max(128).optional()
	}),
	ReaderPlace: handle.extend({
		place: ReadingPlaceSchema,
		seq: offset
	}),
	ReaderSelection: handle.extend({
		anchor: AnchorSchema,
		png: base64.optional()
	}),
	ReaderValidated: z.strictObject({
		selectionId: id$2,
		anchor: AnchorSchema,
		title: title$1,
		excerpt: z.string().max(32e3)
	}),
	ReaderNote: handle.extend({
		expectedRev: offset,
		id: id$2,
		note: AnnotationSchema.nullable()
	}),
	ReaderNotes: z.strictObject({ notes: z.array(AnnotationSchema) }),
	/** The citations of one answer, or the committed ones among some ids (a click on a link knows only its id). */
	ReaderCitations: z.union([z.strictObject({
		topicId: sessionIdSchema,
		messageId: z.string().min(1).max(200)
	}), z.strictObject({
		topicId: sessionIdSchema,
		citationIds: z.array(citationId).min(1).max(10)
	})]),
	/** `linked`: the answer's text holds this citation as a `https://cite.invalid/` link outside code. */
	ReaderLinks: z.strictObject({ citations: z.array(readerCitationSchema.extend({ linked: z.literal(true).optional() })).max(24) }),
	ReaderJob: z.discriminatedUnion("type", [
		z.strictObject({ type: z.literal("ready") }),
		z.strictObject({
			type: z.literal("crop"),
			jobId: id$2,
			page: z.int().positive(),
			box: BoxSchema,
			detail: z.enum([
				"overview",
				"detail",
				"paper"
			])
		}),
		z.strictObject({ type: z.literal("deleted") })
	]),
	ReaderCrop: handle.extend({
		jobId: id$2,
		png: base64.nullable()
	}),
	ReaderDocument: document,
	/** The first page drawn 240 px wide, PNG, at most 256 KB. */
	ReaderCoverPut: document.extend({ base64: z.string().min(1).max(4 * Math.ceil(262144 / 3)).base64() })
};
/** ReaderBinary is encoded with Typert's native unary byte framing by the aggregate descriptor. */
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
/** Limit workspace reading and local import to plain text and the two supported document families. */
function readerFormat(name) {
	if (/\.pdf$/iu.test(name)) return "pdf";
	if (/\.md$|\.markdown$/iu.test(name)) return "markdown";
	if (/\.txt$/iu.test(name)) return "text";
}
/** What a Topic about a document is called: the file name without its folder and extension. */
function documentName(title) {
	return (title.split(/[\\/]/u).at(-1) || title).replace(/\.(?:pdf|md|markdown|txt)$/iu, "").slice(0, 90);
}

//#endregion
//#region .build/host/shared/teacher.js
/** Local evidence, not a model verdict. The excerpt is the exact quote offered to the Topic composer. */
const MARKER_LIMIT = 6;
const id$1 = z.string().regex(/^[a-f0-9]{16}$/u);
const marker = z.strictObject({
	id: id$1,
	reason: z.enum([
		"recovered",
		"revised",
		"corrected",
		"interface"
	]),
	subject: z.string().max(512),
	seqs: z.array(z.int().nonnegative()).min(2).max(4),
	quote: z.string().min(1).max(2048)
});
const teacherEvidenceSchema = z.strictObject({
	kind: z.literal("teacher"),
	markerId: id$1
});
const TEACHER_SCHEMAS = {
	TeacherInput: z.strictObject({ sourceId: sessionIdSchema }),
	TeacherFrame: z.discriminatedUnion("type", [
		z.strictObject({
			type: z.literal("baseline"),
			markers: z.array(marker).max(6)
		}),
		z.strictObject({
			type: z.literal("upsert"),
			marker
		}),
		z.strictObject({
			type: z.literal("remove"),
			id: id$1
		})
	])
};
const TEACHER_METHODS = { teacher: {
	mode: "stream",
	input: "TeacherInput",
	result: "TeacherFrame"
} };

//#endregion
//#region .build/host/shared/protocol.js
/**
* Wire contract between the Citer Host and its browser face: identities, Remote inputs, results and stream frames.
* Every Remote call is validated with these schemas at the wire boundary by the Typert strict codecs (see `typert.ts`).
*/
/** Display text the Host stores for a Topic, such as its title. */
const titleSchema = z.string().max(500);
/** Who chose a Topic title: the quoted excerpt, the host title service, or the user. */
const titleSourceSchema = z.enum([
	"excerpt",
	"provider",
	"user"
]);
/** Cold-list facts. Older v1 records acquire these from the Topic's normal restore, never a catalog-wide log read. */
const topicFacts = {
	/** User intent, separate from background completion time. Older v1 rows fall back to `updatedAt`. */
	usedAt: z.number().int().nonnegative().optional(),
	/** Last committed DSH tokenUsage projection, absent until the first restore on older v1 Topics. */
	tokens: z.number().int().nonnegative().optional(),
	turns: z.number().int().nonnegative().optional(),
	quote: z.object({
		excerpt: z.string().max(200),
		messageId: z.string().min(1).max(200).optional(),
		seq: z.number().int().nonnegative().optional()
	}).optional(),
	lecture: z.object({
		scenes: z.number().int().nonnegative(),
		beats: z.number().int().nonnegative()
	}).optional(),
	/** Made on Citer's page beside no conversation; `sourceId` only gave its folder, model and permission. */
	standalone: z.literal(true).optional()
};
/** One Topic as catalog rows and the Topic list show it. Times are epoch milliseconds. */
const topicSummarySchema = z.object({
	topicId: sessionIdSchema,
	sourceId: sessionIdSchema,
	title: titleSchema,
	titleSource: titleSourceSchema,
	archived: z.boolean(),
	/** A durable deletion marker exists. Only a retry is safe; no ordinary operations remain. */
	deletionPending: z.literal(true).optional(),
	createdAt: z.number().int().nonnegative(),
	updatedAt: z.number().int().nonnegative(),
	running: z.boolean(),
	attention: z.boolean(),
	/** The Topic's model is unavailable; the user must pick one before sending. */
	modelSelectionRequired: z.boolean().optional(),
	code: codeOriginSchema.optional(),
	/** The document last opened, asked about or marked; `revision` is absent for migrated Topics with a numbered edition. */
	document: z.object({
		documentId: z.string().min(1).max(200),
		title: titleSchema,
		revision: z.string().regex(/^[a-f0-9]{64}$/u).optional()
	}).optional(),
	...topicFacts
});
/** `topics` input: the catalog of one source Session, or of all sources when `sourceId` is absent (the page's home). */
const topicsInputSchema = z.object({
	sourceId: sessionIdSchema.optional(),
	includeArchived: z.boolean()
});
/** `topics` frames: one baseline per stream generation, then O(1) changes. A stream of all sources has no active Topic. */
const topicsFrameSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("baseline"),
		topics: z.array(topicSummarySchema),
		activeTopicId: sessionIdSchema.nullable()
	}),
	z.object({
		type: z.literal("upsert"),
		topic: topicSummarySchema
	}),
	z.object({
		type: z.literal("remove"),
		topicId: sessionIdSchema
	}),
	z.object({
		type: z.literal("active"),
		topicId: sessionIdSchema.nullable()
	})
]);
/** Evidence quoted from the source conversation, or with `own` from the Topic itself: the selected text and, when known, the message it came from. */
const chatEvidenceSchema = z.object({
	kind: z.literal("chat"),
	text: z.string().min(1).max(2e4),
	messageId: z.string().min(1).max(200).optional(),
	own: z.literal(true).optional()
});
/** Evidence a draft quotes: chat text from the source, a document selection the reader validated, or a teacher marker. */
const evidenceInputSchema = z.discriminatedUnion("kind", [
	chatEvidenceSchema,
	documentEvidenceSchema,
	teacherEvidenceSchema
]);
/** `prepare` input: find or create the Topic a draft goes to. Never sends. */
const prepareInputSchema = z.object({
	sourceId: sessionIdSchema,
	target: z.union([
		z.literal("active"),
		z.literal("new"),
		z.object({ topicId: sessionIdSchema })
	]),
	/** Only for a manual empty New Topic. The Host verifies the live model, permissions and source again. */
	blankCandidate: sessionIdSchema.optional(),
	/** The Topic belongs to no conversation. DSH uses the unused session named as `sourceId` for his next conversation, whatever that is about. */
	standalone: z.literal(true).optional(),
	/**
	* The document this Topic is about. `active` then means the Topic of the source that used the document last, and a new
	* Topic is named after it (product rule 7).
	*/
	document: documentPointerSchema.optional(),
	evidence: evidenceInputSchema.optional(),
	title: titleSchema.optional()
});
/** `prepare` result. `draft` is the quote the client inserts when the Host computed it (document evidence). */
const prepareResultSchema = z.object({
	topicId: sessionIdSchema,
	created: z.boolean(),
	evidenceId: z.string().min(1).max(200).optional(),
	draft: z.object({
		quote: z.string().min(1).max(2e4),
		summary: z.string().max(500).optional()
	}).optional()
});
/** Input naming one Topic. */
const topicInputSchema = z.object({ topicId: sessionIdSchema });
/** `attach` frames: `ready` once the Topic agent is resident for this lease, then residency changes. */
const attachFrameSchema = z.discriminatedUnion("type", [z.object({
	type: z.literal("ready"),
	topicId: sessionIdSchema,
	restored: z.boolean()
}), z.object({
	type: z.literal("state"),
	residency: z.enum(["resident", "running"])
})]);
/** Preset action identity, such as `explain`. */
const presetIdSchema = z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/u);
/** `deliver` input: an explicit preset action with direct-send delivery, or with `prompt` the words of 上黑板讲. */
const deliverInputSchema = z.object({
	topicId: sessionIdSchema,
	preset: presetIdSchema.optional(),
	prompt: z.string().min(1).max(2e3).optional(),
	evidenceId: z.string().min(1).max(200).optional(),
	text: z.string().min(1).max(2e4).optional()
});
/** `deliver` result: accepted with the host request id, or a typed refusal. Never retried by the Host. */
const deliverResultSchema = z.discriminatedUnion("accepted", [z.object({
	accepted: z.literal(true),
	requestId: z.string().min(1).max(200)
}), z.object({
	accepted: z.literal(false),
	reason: z.enum([
		"running",
		"unavailable",
		"unknown-preset"
	])
})]);
/** `rename` input. */
const renameInputSchema = z.object({
	topicId: sessionIdSchema,
	title: titleSchema.regex(/\S/u)
});
/** `archive` input. */
const archiveInputSchema = z.object({
	topicId: sessionIdSchema,
	archived: z.boolean()
});
/** Result of `rename` and `archive`: the updated catalog row. */
const topicResultSchema = z.object({ topic: topicSummarySchema });
/** `delete` input: `confirm` must repeat the exact Topic id. */
const deleteInputSchema = z.object({
	topicId: sessionIdSchema,
	confirm: sessionIdSchema
});
/** `delete` result. */
const deleteResultSchema = z.discriminatedUnion("deleted", [z.object({ deleted: z.literal(true) }), z.object({
	deleted: z.literal(false),
	state: z.enum(["intact", "pending"])
})]);

//#endregion
//#region .build/host/shared/board.js
/**
* Board Remote contracts: the lecture follow stream, capture replies for vision self-checks, and narration audio.
* These schemas check the envelope at the wire; the lazy board chunk checks lecture content with the engine
* (`checkMeta`, beat shapes) before the player sees it, which keeps the engine out of the initial client script.
*/
const callId = z.string().min(1).max(200);
const record = z.record(z.string(), z.unknown());
/** The Topic turn a call belongs to: a later turn is a new question, and its lecture plays from its own first step. */
const turn = z.int().nonnegative().optional();
/** A committed `board_lecture` call: its arguments and the pinned resolution from its result meta. */
const feedCall = z.strictObject({
	callId,
	turn,
	args: record,
	meta: record
});
/** A successful legacy `blackboard_apply` call (arguments only). */
const legacyCall = z.strictObject({
	callId,
	args: z.unknown()
});
/** A beat the live tap accepted while the model was still writing the call. */
const liveBeat = z.strictObject({
	callId,
	turn,
	scene: record.optional(),
	replaceFrom: z.string().min(1).max(40).optional(),
	spec: record,
	resolved: record
});
/** A request to render committed board moments for a vision-capable model's self-check. */
const captureJob = z.strictObject({
	jobId: z.uuid(),
	/** Global lecture times in ms, at most four. */
	at: z.array(z.number().nonnegative().max(864e5)).min(1).max(4),
	width: z.int().min(320).max(1920),
	height: z.int().min(180).max(1080)
});
const speaker = z.enum([
	"here",
	"elsewhere",
	"available",
	"browser"
]);
const screenState = z.enum([
	"closed",
	"opening",
	"connected",
	"disconnected",
	"expired"
]);
const screenOptions = z.strictObject({
	codeView: z.enum(["board", "editor"]).optional(),
	dark: z.boolean().optional(),
	title: z.string().max(200).optional(),
	language: z.enum(["zh", "en"]),
	captions: z.boolean(),
	speed: z.number().min(.5).max(2),
	motion: z.enum(["full", "reduced"]),
	countdown: z.union([
		z.literal(0),
		z.literal(15),
		z.literal(30),
		z.literal(60)
	]),
	position: z.strictObject({
		scene: z.string().max(40),
		beat: z.string().max(40),
		fraction: z.number().min(0).max(1),
		round: turn,
		resume: z.enum([
			"play",
			"follow",
			"question"
		]).optional()
	}).optional()
});
/** The plan is visible before the first beat, but never becomes a committed scene by itself. */
const overviewPreview = z.strictObject({
	callId,
	title: z.string().min(1).max(120),
	before: z.string().min(1).max(300),
	after: z.string().min(1).max(300),
	plan: z.array(z.string().min(1).max(120)).min(1).max(50)
});
/** `lecture` frames: one baseline per stream generation, then deltas. */
const lectureFrame = z.discriminatedUnion("type", [
	z.strictObject({
		type: z.literal("baseline"),
		material: codeMaterialSchema.optional(),
		preview: overviewPreview.optional(),
		calls: z.array(feedCall).max(2e3),
		legacy: z.array(legacyCall).max(2e3),
		live: z.array(liveBeat).max(24),
		/** The model is writing a `board_lecture` call right now. */
		writing: z.boolean(),
		speaker,
		screen: screenState.optional()
	}),
	z.strictObject({
		type: z.literal("screen"),
		screen: screenState
	}),
	z.strictObject({
		type: z.literal("material"),
		material: codeMaterialSchema
	}),
	z.strictObject({
		type: z.literal("preview"),
		preview: overviewPreview
	}),
	z.strictObject({
		type: z.literal("speaker"),
		speaker
	}),
	z.strictObject({
		type: z.literal("commit"),
		call: feedCall
	}),
	z.strictObject({
		type: z.literal("live"),
		beat: liveBeat
	}),
	z.strictObject({
		type: z.literal("abort"),
		callId
	}),
	z.strictObject({
		type: z.literal("held"),
		callId,
		reason: z.string().max(1e3)
	}),
	z.strictObject({
		type: z.literal("writing"),
		active: z.boolean()
	}),
	z.strictObject({
		type: z.literal("capture"),
		job: captureJob
	})
]);
/** PNG frames as base64; four 1280×720 frames stay well under 8 MiB. */
const png = z.string().min(1).max(4 * Math.ceil(2097152 / 3)).base64();
/** Speech of one narration: the Host speaks only text that a beat of this Topic's lecture says. */
const speakInput = z.strictObject({
	topicId: sessionIdSchema,
	text: z.string().min(1).max(400),
	voice: z.string().min(1).max(100).optional()
});
const speakFrame = z.discriminatedUnion("type", [
	z.strictObject({
		type: z.literal("format"),
		encoding: z.literal("pcm-s16le"),
		sampleRate: z.int().min(8e3).max(96e3)
	}),
	z.strictObject({
		type: z.literal("audio"),
		data: z.string().max(262144).base64()
	}),
	z.strictObject({
		type: z.literal("failed"),
		code: z.string().max(60),
		message: z.string().max(500)
	})
]);
const speechInfo = z.discriminatedUnion("available", [z.strictObject({
	available: z.literal(true),
	provider: z.string().max(200),
	location: z.enum(["host-local", "cloud"]),
	voices: z.array(z.string().max(100)).max(200)
}), z.strictObject({
	available: z.literal(false),
	reason: z.enum([
		"no-service",
		"no-provider",
		"sign-in-required",
		"failed"
	])
})]);
const BOARD_SCHEMAS = {
	BoardTopicInput: z.strictObject({ topicId: sessionIdSchema }),
	BoardScreenInput: z.strictObject({
		topicId: sessionIdSchema,
		options: screenOptions.nullable()
	}),
	BoardScreenResult: z.strictObject({ url: z.string().regex(/^http:\/\/127\.0\.0\.1:\d{1,5}\/#[-\w]{43}$/u).nullable() }),
	BoardLectureFrame: lectureFrame,
	BoardCaptureReply: z.strictObject({
		topicId: sessionIdSchema,
		jobId: z.uuid(),
		frames: z.array(z.strictObject({
			at: z.number().nonnegative(),
			png
		})).max(4),
		/** Why no frames were rendered, when `frames` is empty. */
		failure: z.string().max(500).optional()
	}),
	BoardCaptureResult: z.strictObject({ ok: z.boolean() }),
	BoardSpeakInput: speakInput,
	BoardSpeakFrame: speakFrame,
	BoardEmpty: z.strictObject({}),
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
const BOARD_PREFIX = "dsh-resource://citeciter/board/";
/** Glob the board tab type registers for its addresses. */
const BOARD_ADDRESS_PATTERN = `${BOARD_PREFIX}**`;
/** Names of the board's model tools. */
const BOARD_TOOLS = {
	lecture: "board_lecture",
	inspect: "board_inspect"
};
/** Tool names of the earlier Citer board (v4), kept readable in old Topics. */
const LEGACY_BOARD_TOOLS = [
	"blackboard_apply",
	"blackboard_animate",
	"blackboard_view"
];

//#endregion
//#region .build/host/shared/paper.js
/**
* Paper view contracts: what a model marked in a document, and which code implements a passage. A set of marks is one
* run: it belongs to one turn of one Topic and one edition of a document. The model names lines and quotes; the Host
* turns them into anchors. Releases up to alpha.3 made a Topic per run; the id of such a run is the Topic's.
*/
const count$1 = z.int().nonnegative();
const page = z.int().positive();
const id = z.string().min(1).max(64);
/** A run: a UUID, or the Topic id for the first run of an old paper Topic. */
const runId = z.string().min(1).max(200);
const title = z.string().trim().min(1).max(80);
const text$1 = z.string().trim().max(1200);
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
/** What a mark is about. The first six suit papers, the others textbooks. */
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
const place = z.strictObject({
	anchor: AnchorSchema,
	/**
	* `text`: located in the text layer, to the character. `snapped`: a box fitted to printed lines. `estimated`: where
	* the model saw it; the view says so.
	*/
	certainty: z.enum([
		"text",
		"snapped",
		"estimated"
	])
});
const note = z.strictObject({
	id,
	kind: z.enum(NOTE_KINDS),
	title,
	text: text$1,
	/** 1 is what the page is about; the view may hide 3 on a crowded page. */
	weight: z.union([
		z.literal(1),
		z.literal(2),
		z.literal(3)
	]),
	place,
	/**
	* The note states numbers or signs that the text layer cannot confirm, for example because a font maps a minus to a
	* digit. The view asks the reader to compare with the page.
	*/
	verify: z.boolean().optional()
});
/** One part of a formula or sentence, colored the same on the page and in the code. */
const part = z.strictObject({
	label: z.string().trim().min(1).max(40),
	/** Empty when the place of the part is not certain; then only the code shows it. */
	boxes: z.array(BoxSchema).max(8)
});
const codeBlock = z.strictObject({
	path: z.string().min(1).max(4096),
	lang: z.string().max(40),
	/** Real lines from the workspace, read by the Host. */
	rows: z.array(codeRow).min(1).max(120),
	/** `part` is an index into `parts`; without it the line has something the paper does not mention. */
	marks: z.array(z.strictObject({
		line: page,
		part: count$1.optional(),
		label: z.string().max(40)
	})).max(60)
});
const pair = z.strictObject({
	id,
	title,
	text: text$1,
	/**
	* `same`, `variant` (another way to the same effect), `differs`, `missing` (not found in the code), `extra` (in the
	* code, not in the paper). The verdict is the model's; only places and lines are checked.
	*/
	verdict: z.enum([
		"same",
		"variant",
		"differs",
		"missing",
		"extra"
	]),
	place: place.optional(),
	page,
	parts: z.array(part).max(8),
	code: z.array(codeBlock).max(4),
	/** For `missing`: files that were searched. */
	searched: z.array(z.string().max(4096)).max(40).optional()
});
const set = z.strictObject({
	id: runId,
	topicId: sessionIdSchema,
	kind: z.enum(["notes", "code"]),
	documentId: z.uuid(),
	revision: digest,
	createdAt: count$1,
	/** Pages the user asked for, and pages the model has finished. */
	pages: z.tuple([page, page]),
	/** Pages that are not one span: picked passages, pages a run added on its own, or a run the model started itself. */
	selectedPages: z.array(page).min(1).max(5e3).optional(),
	/**
	* Pages finished. A `ready` run holds every asked page, except a comparison without pairs: "nothing to pair" is an answer
	* for the pages it read, and the pages it never read are not covered by it.
	*/
	done: z.array(page).max(5e3),
	state: z.enum([
		"writing",
		"ready",
		"stopped",
		"failed"
	]),
	/** Why a run ended early: only unreadable files, or no submission passed the check; `budget` only in sets of older releases. */
	reason: z.enum([
		"budget",
		"files",
		"refused"
	]).optional(),
	/** The token limit of older releases; nothing writes it any more. */
	limit: count$1.optional(),
	folder: z.string().max(4096).optional(),
	/** For `code`: the folder `folder` is relative to; `document` is the repository the document lies in. */
	root: z.enum(["source", "document"]).optional(),
	/** Files actually inspected in a code comparison with no matches. */
	searched: z.array(z.string().max(4096)).max(40).optional(),
	/** For `code`: the model's sentence on whether the folder looks like the code of the document at all. */
	remark: z.string().max(300).optional(),
	/** While writing: pages the model has asked for and not yet finished. */
	reading: z.array(page).max(5e3).optional(),
	/** Tokens the run has used so far, as DSH counts them; older sets lack it. */
	tokens: count$1.optional(),
	/** Wire only: the conversation the run belongs to, so a reader opened anywhere can name it and go there. */
	origin: z.strictObject({
		sourceId: sessionIdSchema,
		title: z.string().max(500)
	}).optional(),
	notes: z.array(note).max(2e3),
	pairs: z.array(pair).max(400)
});
const paperSetSchema = set;
const header = set.omit({
	notes: true,
	pairs: true
});
/** One run in the index of a Topic (`TopicRecord.papers`); the set itself lies in the Topic's assets. */
const paperRunSchema = z.strictObject({
	id: z.uuid(),
	kind: set.shape.kind,
	documentId: set.shape.documentId,
	revision: set.shape.revision,
	pages: set.shape.pages,
	selectedPages: set.shape.selectedPages,
	createdAt: count$1
});
/** What a paper tool result names, so the transcript row and the log fold know the run it belongs to. */
const paperRunRefSchema = z.strictObject({
	id: runId,
	kind: set.shape.kind,
	documentId: set.shape.documentId,
	revision: digest
});
/** Presentation meta of an accepted `paper_note` or `paper_code`; `run` is absent in logs of releases up to alpha.3. */
const paperUpdateSchema = z.strictObject({
	kind: z.literal("paper-update"),
	page,
	notes: set.shape.notes.max(8),
	pairs: set.shape.pairs.max(8),
	remark: set.shape.remark,
	run: paperRunRefSchema.optional()
});
/** On the catalog record of a paper Topic of alpha.3 or earlier: the run it was made for. Nothing writes it any more. */
const paperRecordSchema = z.strictObject({
	requestId: z.uuid(),
	kind: set.shape.kind,
	documentId: set.shape.documentId,
	revision: set.shape.revision,
	pages: set.shape.pages,
	selectedPages: set.shape.selectedPages,
	/** Host estimate at admission; older Topics predate usage limits. */
	estimatedTokens: count$1.optional(),
	limit: count$1.optional(),
	folder: set.shape.folder
});
const target = z.union([z.strictObject({ topicId: sessionIdSchema }), z.literal("new")]);
/** `archived`: the target Topic is archived and hidden from the tab bar; `gone`: it was deleted. Either way nothing was sent. */
const refusal = z.enum([
	"running",
	"no-text",
	"model-unavailable",
	"failed",
	"workspace-unavailable",
	"archived",
	"gone"
]);
const runAddress = z.strictObject({
	topicId: sessionIdSchema,
	id: runId
});
const folderList = z.strictObject({
	root: z.string().nullable(),
	folders: z.array(z.string().max(4096)).max(300),
	code: z.boolean()
});
const PAPER_SCHEMAS = {
	/** `handle` is an open document of the reader. Every run of its edition is delivered, from any Topic and source. */
	PaperFollow: z.strictObject({
		handle: z.uuid(),
		sourceId: sessionIdSchema
	}),
	PaperFrame: z.discriminatedUnion("type", [
		z.strictObject({
			type: z.literal("baseline"),
			sets: z.array(set).max(50)
		}),
		z.strictObject({
			type: z.literal("set"),
			set: header
		}),
		z.strictObject({
			type: z.literal("notes"),
			id: runId,
			notes: z.array(note).max(24)
		}),
		z.strictObject({
			type: z.literal("pairs"),
			id: runId,
			pairs: z.array(pair).max(12)
		}),
		z.strictObject({
			type: z.literal("remove"),
			id: runId
		}),
		z.strictObject({
			type: z.literal("topic"),
			topic: z.strictObject({
				topicId: sessionIdSchema,
				title: z.string().max(500)
			}).nullable()
		})
	]),
	/**
	* The click is the explicit send: one message into `target` (a new Topic named after the document for `new`). A
	* repeated `requestId`, or a click while a run of the same kind on the same edition is going on, returns that run and
	* never sends again. While the target Topic is answering the click is refused with `running`; nothing is queued.
	*/
	PaperStart: z.strictObject({
		requestId: z.uuid(),
		language: z.enum(["zh", "en"]).optional(),
		handle: z.uuid(),
		sourceId: sessionIdSchema,
		target,
		kind: z.enum(["notes", "code"]),
		pages: z.tuple([page, page]),
		/** For `code`: passages the user picked, by validated selection; none: the model chooses. */
		selections: z.array(z.uuid()).max(12).optional(),
		/** For `code`: folder inside `root` (default `source`, the workspace of the source conversation). */
		folder: z.string().max(4096).optional(),
		root: set.shape.root
	}),
	PaperStarted: z.discriminatedUnion("accepted", [z.strictObject({
		accepted: z.literal(true),
		topicId: sessionIdSchema,
		id: runId,
		set: header.optional(),
		elsewhere: z.literal(true).optional()
	}), z.strictObject({
		accepted: z.literal(false),
		topicId: sessionIdSchema.optional(),
		reason: refusal
	})]),
	/** With `handle`, also the repository the document lies in, when that is not the source's folder. */
	PaperFolders: z.strictObject({
		sourceId: sessionIdSchema,
		handle: z.uuid().optional()
	}),
	PaperFolderList: folderList.extend({ document: folderList.extend({ root: z.string() }).optional() }),
	/** What a start would do, for the start card. `topicId` is the Topic shown next to the document, if any; the plan fails ("Topic archived", "Topic gone") when that Topic may not take a run, as the start would. */
	PaperPlan: z.strictObject({
		handle: z.uuid(),
		pages: z.tuple([page, page]),
		kind: set.shape.kind.optional(),
		selections: z.array(z.uuid()).max(12).optional(),
		folder: z.string().max(4096).optional(),
		root: set.shape.root,
		topicId: sessionIdSchema.optional()
	}),
	PaperPlanned: z.strictObject({
		/** Chosen pages without a text layer, among the first 40 of them. */
		pagesWithoutText: count$1,
		/** The model a start would use now, named on the panel; absent when none is available. */
		model: z.strictObject({
			provider: z.string(),
			model: z.string()
		}).optional(),
		/** The Topic a start with this target would write into; absent: a new Topic named after the document. */
		topic: z.strictObject({
			topicId: sessionIdSchema,
			title: z.string().max(500)
		}).optional()
	}),
	PaperStop: runAddress,
	/** `false` when no run was going on. The set keeps its marks and becomes `stopped`. */
	PaperStopped: z.strictObject({ stopped: z.boolean() }),
	/** Remove one run with its marks; the Topic stays. */
	PaperRemove: runAddress,
	PaperRemoved: z.strictObject({ removed: z.boolean() })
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

//#endregion
//#region .build/host/shared/profile.js
/** A profile name is a Markdown stem, not a path. User saves carry a revision to protect concurrent Topic edits. */
const PROFILE_BYTES = 4096;
const SUBJECT_BYTES = 8192;
const profileName = z.string().min(1).max(64).regex(/^[^<>:"/\\|?*\u0000-\u001f]+$/u).refine((name) => name === name.trim() && !/^\.|\.$|^(?:con|aux|nul|prn|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name));
const entry$1 = z.strictObject({
	name: profileName,
	title: z.string().max(160),
	id: z.string().max(80),
	kind: z.enum(["subject", "answers"]),
	count: z.int().nonnegative(),
	updatedAt: z.number().nonnegative()
});
const revision = z.string().max(64);
const text = z.string().max(SUBJECT_BYTES);
const file = z.strictObject({ name: profileName });
const path = z.string().max(1024);
const PROFILE_SCHEMAS = {
	ProfileEmpty: z.strictObject({}),
	ProfileList: z.strictObject({ files: z.array(entry$1) }),
	ProfileVaults: z.strictObject({ vaults: z.array(path) }),
	ProfileVault: z.strictObject({ folder: path }),
	ProfileFile: file,
	ProfileBody: file.extend({
		text,
		revision
	}),
	ProfileSave: file.extend({
		text: text.nullable(),
		revision
	}),
	ProfileAnswer: z.strictObject({
		topicId: sessionIdSchema,
		sceneId: z.string().min(1).max(512),
		beatId: z.string().min(1).max(512),
		question: z.string().min(1).max(4096),
		answer: z.string().min(1).max(4096),
		correct: z.boolean().optional()
	}),
	ProfileAck: z.strictObject({ ok: z.literal(true) })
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
/** Only parse our own frontmatter field; everything after it is the user's editable Markdown. */
function readProfile(text) {
	const body = text.replace(/\r\n?/gu, "\n");
	const header = /^---\n[\s\S]*?\n---(?:\n|$)/u.exec(body)?.[0] ?? "";
	const value = /^  focus: (\w+)$/mu.exec(header)?.[1];
	return {
		focus: FOCUS.find((entry) => entry === value),
		background: body.slice(header.length).trim()
	};
}

//#endregion
//#region .build/host/shared/migration.js
const count = z.int().nonnegative();
const kind = z.enum([
	"document",
	"topic",
	"source"
]);
const migrationWarningSchema = z.enum([
	"draft",
	"citation",
	"document"
]);
const input = z.strictObject({ action: z.enum(["plan", "copy"]) });
const frame = z.discriminatedUnion("type", [
	z.strictObject({ type: z.literal("discovering") }),
	z.strictObject({
		type: z.literal("item"),
		index: count,
		total: count,
		kind,
		id: z.string().max(240),
		status: z.enum([
			"pending",
			"copied",
			"already",
			"quarantined"
		]),
		events: count.optional(),
		warning: migrationWarningSchema.optional()
	}),
	z.strictObject({
		type: z.literal("done"),
		pending: count,
		copied: count,
		already: count,
		quarantined: count
	})
]);
const migrationDetailsSchema = z.strictObject({
	document: z.strictObject({
		documentId: z.uuid(),
		revision: z.string().regex(/^[a-f0-9]{64}$/u),
		title: z.string().max(512),
		anchor: AnchorSchema.optional()
	}).optional(),
	draft: z.string().max(11e3).optional()
});
const migrationIssueSchema = z.strictObject({
	kind,
	path: z.string().min(1).max(4096),
	reason: z.string().min(1).max(300)
});
const entry = z.union([migrationIssueSchema, migrationIssueSchema.extend({
	kind: z.literal("topic"),
	title: z.string().max(500),
	reason: migrationWarningSchema
})]);
/** No paths, event payloads or document contents in the discovery or progress stream. */
const MIGRATION_SCHEMAS = {
	MigrationInput: input,
	MigrationFrame: frame,
	MigrationEmpty: z.strictObject({}),
	MigrationStatus: z.strictObject({
		complete: z.boolean(),
		empty: z.literal(true).optional(),
		dismissed: z.literal(true).optional(),
		interrupted: z.literal(true).optional()
	}),
	MigrationIssues: z.strictObject({ issues: z.array(entry) }),
	MigrationTopic: z.strictObject({ topicId: sessionIdSchema }),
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
//#region .build/host/shared/notes.js
/** The browser supplies board images, never paths, file names or note text. */
const PICTURE_BYTES = 2097152;
const PICTURE_COUNT = 40;
const NOTE_BYTES = 2097152;
const TOTAL_BYTES = 41943040;
/** Windows interprets device names even with an extension or a space before it. */
function reservedName(name) {
	return /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/iu.test(name);
}
/** One visible relative folder, not a hidden Obsidian configuration path or a Windows short-name alias. */
function validNotesFolder(value) {
	return value.length <= 200 && value.split(/[\\/]/u).every((part) => !!part && part === part.trim() && !/^[.]|[.]$|[:*?"<>|\p{Cc}]|~\d+(?:\.|$)/u.test(part) && !reservedName(part));
}
const saveId = z.uuid();
const scene = z.string().min(1).max(80);
const refused = z.strictObject({ refused: z.enum([
	"disabled",
	"vault",
	"folder",
	"full",
	"empty",
	"expired",
	"failed"
]) });
const begin = z.strictObject({
	topicId: sessionIdSchema,
	language: z.enum(["zh", "en"]),
	/** Date.getTimezoneOffset() at the click, even when the Host is in another time zone. */
	offset: z.int().min(-840).max(840)
});
const started = z.strictObject({
	saveId,
	scenes: z.array(z.strictObject({
		key: scene,
		title: z.string().max(512)
	})).max(40),
	earlier: z.iso.date().optional()
});
const picture = z.strictObject({
	saveId,
	scene,
	png: z.string().min(1).max(4 * Math.ceil(PICTURE_BYTES / 3)).base64()
});
const finish = z.strictObject({
	saveId,
	cancel: z.boolean().optional()
});
const saved = z.strictObject({
	path: z.string().min(1).max(2048),
	omitted: z.boolean()
});
const NOTES_SCHEMAS = {
	NotesBegin: begin,
	NotesStarted: z.union([started, refused]),
	NotesPicture: picture,
	NotesReceived: z.union([z.strictObject({}), refused]),
	NotesFinish: finish,
	NotesSaved: z.union([saved, refused])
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

//#endregion
export { documentEvidenceSchema as $, LEGACY_BOARD_TOOLS as A, renameInputSchema as B, paperRunRefSchema as C, codeOriginSchema as Ct, BOARD_METHODS as D, SERVICE as Dt, paperUpdateSchema as E, PACKAGE as Et, deleteResultSchema as F, topicsFrameSchema as G, topicFacts as H, deliverInputSchema as I, TEACHER_SCHEMAS as J, topicsInputSchema as K, deliverResultSchema as L, archiveInputSchema as M, attachFrameSchema as N, BOARD_SCHEMAS as O, sessionIdSchema as Ot, deleteInputSchema as P, UPLOAD_CHUNK as Q, prepareInputSchema as R, paperRecordSchema as S, codeMaterialSchema as St, paperSetSchema as T, preselect as Tt, topicInputSchema as U, titleSourceSchema as V, topicResultSchema as W, READER_METHODS as X, READER_HANDLE_GONE as Y, READER_SCHEMAS as Z, profileName as _, PRIOR_PDF_PROJECTION as _t, TOTAL_BYTES as a, QuerySchema as at, PAPER_METHODS as b, CODE_SCHEMAS as bt, MIGRATION_METHODS as c, BoxSchema as ct, migrationIssueSchema as d, MAX_FLOW_BYTES as dt, documentName as et, migrationWarningSchema as f, MAX_PAGES as ft, SUBJECT_BYTES as g, PDF_PROJECTION as gt, PROFILE_SCHEMAS as h, OutlineNodeSchema as ht, PICTURE_BYTES as i, readerOpenMetaSchema as it, overviewPreview as j, BOARD_TOOLS as k, MIGRATION_SCHEMAS as l, EditionSchema as lt, PROFILE_METHODS as m, MAX_QUOTE as mt, NOTES_SCHEMAS as n, readerFolder as nt, reservedName as o, AnchorSchema as ot, PROFILE_BYTES as p, MAX_PDF_BYTES as pt, TEACHER_METHODS as q, NOTE_BYTES as r, readerFormat as rt, validNotesFolder as s, AnnotationSchema as st, NOTES_METHODS as t, readerCitationSchema as tt, migrationDetailsSchema as u, FLOW_PROJECTION as ut, readProfile as v, ReadingPlaceSchema as vt, paperRunSchema as w, fits as wt, PAPER_SCHEMAS as x, CODE_TOOL as xt, NOTE_KINDS as y, CODE_METHODS as yt, prepareResultSchema as z };
