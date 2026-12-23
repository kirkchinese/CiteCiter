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
//#region ../reader/src/model.ts
const MAX_PAGES = 2e3;
const MAX_PDF_BYTES = 134217728;
const MAX_FLOW_BYTES = 16777216;
const MAX_TEXT = 262144;
const MAX_RUNS = 16384;
const MAX_BOXES = 128;
const MAX_QUOTE = 32e3;
const PDFJS_VERSION = "6.3.289";
/** Pinned digest prefix of the sorted offline binary tree; the packaging test verifies it. */
const PDF_ASSET_VERSION = "cmaps-fonts-wasm-f12ee329a6bace00";
const PDF_PROJECTION = `pdfjs-${PDFJS_VERSION}/${PDF_ASSET_VERSION}/packed-strict-no-system-fonts/raw-eol-v1/fold-v1`;
const FLOW_PROJECTION = "utf16-bom-stripped/gfm-math-v1/fold-v1";
const offset$2 = z.int().nonnegative();
const id$2 = z.string().min(1).max(160);
const digest$1 = z.string().regex(/^[a-f0-9]{64}$/u);
const fraction = z.number().min(0).max(1);
const rotation = z.literal([
	0,
	90,
	180,
	270
]);
const page = z.int().min(1).max(MAX_PAGES);
const UnitSchema = z.union([page, id$2]);
const RevSchema = z.strictObject({
	documentId: z.uuid(),
	revision: digest$1,
	rendition: digest$1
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
	pageCount: page.optional(),
	projectionId: id$2,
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
	textHash: digest$1
}).refine((q) => q.end - q.start === q.exact.length);
const FixedSchema = z.strictObject({
	kind: z.literal("page"),
	page,
	label: z.string().max(128).optional(),
	boxes: z.array(BoxSchema).max(128),
	quote: QuoteSchema.optional(),
	items: z.array(offset$2).max(MAX_RUNS).optional()
}).refine((p) => p.quote ? p.boxes.length > 0 : p.items === void 0 && p.boxes.length <= 1);
const FlowSchema = z.strictObject({
	kind: z.literal("flow"),
	unit: id$2,
	quote: QuoteSchema,
	source: SourceSpanSchema.optional(),
	cfi: z.string().max(512).optional(),
	line: z.int().positive().optional()
});
const AnchorSchema = RevSchema.extend({
	projectionId: id$2,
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
	page,
	view: PdfViewSchema,
	userUnit: z.number().positive().max(75e3),
	rotate: rotation,
	text: z.string().max(MAX_TEXT),
	textHash: digest$1,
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
		eol: z.boolean()
	})).max(MAX_RUNS)
}).refine((s) => s.runs.every((r, i) => r.start < r.end && r.end <= s.text.length && (!r.eol || s.text[r.end] === "\n") && (i === 0 || r.start >= s.runs[i - 1].end && r.item > s.runs[i - 1].item)));
const FlowShardSchema = z.strictObject({
	unit: id$2,
	line: z.int().positive(),
	absoluteStart: offset$2,
	text: z.string().max(16384),
	textHash: digest$1
});
const OutlineNodeSchema = z.strictObject({
	id: id$2,
	parent: id$2.optional(),
	title: z.string().min(1).max(512),
	first: UnitSchema,
	last: UnitSchema.optional(),
	inferred: z.boolean()
}).refine((n) => n.last === void 0 || typeof n.first === typeof n.last && (typeof n.first !== "number" || typeof n.last === "number" && n.first <= n.last));
const PdfInfoSchema = z.strictObject({
	pageCount: page,
	labels: z.array(z.string().max(128)).max(MAX_PAGES).nullable(),
	outline: z.array(OutlineNodeSchema).max(4096)
}).refine((info) => !info.labels || info.labels.length === info.pageCount);
const AnnotationSchema = z.strictObject({
	id: id$2,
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
	assetId: id$2,
	attachmentId: id$2,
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
	citationId: id$2,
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
const id$1 = z.uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const offset = z.int().nonnegative();
const title = z.string().trim().min(1).max(200);
const base64 = z.string().max(4 * Math.ceil(2097152 / 3)).base64();
const format = z.enum([
	"pdf",
	"markdown",
	"text"
]);
const handle = z.strictObject({ handle: id$1 });
const document = z.strictObject({
	documentId: id$1,
	revision: digest
});
const upload = z.strictObject({ uploadId: id$1 });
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
const row = z.strictObject({
	edition: EditionSchema,
	progress,
	folder: readerFolder.optional(),
	readAt: offset.optional()
});
const entry$2 = row.extend({
	handle: id$1,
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
	title,
	anchor: AnchorSchema
});
const documentEvidenceSchema = z.strictObject({
	kind: z.literal("document"),
	selectionId: id$1,
	intent: z.enum(["ask", "quote"])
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
		name: title,
		size: z.int().positive().max(MAX_PDF_BYTES),
		format,
		requestId: id$1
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
	ReaderDelete: document.extend({ confirm: id$1 }),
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
		selectionId: id$1,
		anchor: AnchorSchema,
		title,
		excerpt: z.string().max(32e3)
	}),
	ReaderNote: handle.extend({
		expectedRev: offset,
		id: id$1,
		note: AnnotationSchema.nullable()
	}),
	ReaderNotes: z.strictObject({ notes: z.array(AnnotationSchema) }),
	ReaderCitations: z.strictObject({
		topicId: sessionIdSchema,
		messageId: z.string().min(1).max(200)
	}),
	ReaderLinks: z.strictObject({ citations: z.array(readerCitationSchema).max(24) }),
	ReaderJob: z.discriminatedUnion("type", [
		z.strictObject({ type: z.literal("ready") }),
		z.strictObject({
			type: z.literal("crop"),
			jobId: id$1,
			page: z.int().positive(),
			box: BoxSchema,
			detail: z.enum(["overview", "detail"])
		}),
		z.strictObject({ type: z.literal("deleted") })
	]),
	ReaderCrop: handle.extend({
		jobId: id$1,
		png: base64.nullable()
	})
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
	}
};
/** Limit workspace reading and local import to plain text and the two supported document families. */
function readerFormat(name) {
	if (/\.pdf$/iu.test(name)) return "pdf";
	if (/\.md$|\.markdown$/iu.test(name)) return "markdown";
	if (/\.txt$/iu.test(name)) return "text";
}

//#endregion
//#region .build/host/shared/teacher.js
/** Local evidence, not a model verdict. The excerpt is the exact quote offered to the Topic composer. */
const MARKER_LIMIT = 6;
const id = z.string().regex(/^[a-f0-9]{16}$/u);
const marker = z.strictObject({
	id,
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
	markerId: id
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
	}).optional()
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
	document: z.object({
		documentId: z.string().min(1).max(200),
		title: titleSchema
	}).optional(),
	...topicFacts
});
/** `topics` input: the catalog of one source Session. */
const topicsInputSchema = z.object({
	sourceId: sessionIdSchema,
	includeArchived: z.boolean()
});
/** `topics` frames: one baseline per stream generation, then O(1) changes. */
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
/** Evidence quoted from the source conversation: the selected text and, when known, the message it came from. */
const chatEvidenceSchema = z.object({
	kind: z.literal("chat"),
	text: z.string().min(1).max(2e4),
	messageId: z.string().min(1).max(200).optional()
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
/** `deliver` input: an explicit preset action with direct-send delivery. */
const deliverInputSchema = z.object({
	topicId: sessionIdSchema,
	preset: presetIdSchema,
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
/** A committed `board_lecture` call: its arguments and the pinned resolution from its result meta. */
const feedCall = z.strictObject({
	callId,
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
		resume: z.enum([
			"play",
			"follow",
			"question"
		]).optional()
	}).optional()
});
/** `lecture` frames: one baseline per stream generation, then deltas. */
const lectureFrame = z.discriminatedUnion("type", [
	z.strictObject({
		type: z.literal("baseline"),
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
const entry$1 = z.union([migrationIssueSchema, migrationIssueSchema.extend({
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
	MigrationIssues: z.strictObject({ issues: z.array(entry$1) }),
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
//#region .build/host/shared/profile.js
/** A profile name is a Markdown stem, not a path. User saves carry a revision to protect concurrent Topic edits. */
const PROFILE_BYTES = 4096;
const SUBJECT_BYTES = 8192;
const profileName = z.string().min(1).max(64).regex(/^[^<>:"/\\|?*\u0000-\u001f]+$/u).refine((name) => name === name.trim() && !/^\.|\.$|^(?:con|aux|nul|prn|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name));
const entry = z.strictObject({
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
	ProfileList: z.strictObject({ files: z.array(entry) }),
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
/** Recognize Citer lines only; keep any user-written Markdown around them intact when editing. */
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
export { PACKAGE as $, topicResultSchema as A, readerFolder as B, deliverResultSchema as C, titleSourceSchema as D, renameInputSchema as E, READER_METHODS as F, BoxSchema as G, QuerySchema as H, READER_SCHEMAS as I, MAX_FLOW_BYTES as J, EditionSchema as K, UPLOAD_CHUNK as L, topicsInputSchema as M, TEACHER_METHODS as N, topicFacts as O, TEACHER_SCHEMAS as P, ReadingPlaceSchema as Q, documentEvidenceSchema as R, deliverInputSchema as S, prepareResultSchema as T, AnchorSchema as U, readerFormat as V, AnnotationSchema as W, OutlineNodeSchema as X, MAX_PDF_BYTES as Y, PDF_PROJECTION as Z, LEGACY_BOARD_TOOLS as _, markdown as a, deleteInputSchema as b, readProfile as c, migrationDetailsSchema as d, SERVICE as et, migrationIssueSchema as f, BOARD_TOOLS as g, BOARD_SCHEMAS as h, SUBJECT_BYTES as i, topicsFrameSchema as j, topicInputSchema as k, MIGRATION_METHODS as l, BOARD_METHODS as m, PROFILE_METHODS as n, pointsOf as o, migrationWarningSchema as p, FLOW_PROJECTION as q, PROFILE_SCHEMAS as r, profileName as s, PROFILE_BYTES as t, sessionIdSchema as tt, MIGRATION_SCHEMAS as u, archiveInputSchema as v, prepareInputSchema as w, deleteResultSchema as x, attachFrameSchema as y, readerCitationSchema as z };
