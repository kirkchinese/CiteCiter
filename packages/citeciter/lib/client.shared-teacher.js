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
