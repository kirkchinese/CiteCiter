import { B as renameInputSchema, D as BOARD_METHODS, Dt as SERVICE, Et as PACKAGE, F as deleteResultSchema, G as topicsFrameSchema, I as deliverInputSchema, J as TEACHER_SCHEMAS, K as topicsInputSchema, L as deliverResultSchema, M as archiveInputSchema, N as attachFrameSchema, O as BOARD_SCHEMAS, Ot as sessionIdSchema, P as deleteInputSchema, R as prepareInputSchema, U as topicInputSchema, W as topicResultSchema, X as READER_METHODS, Z as READER_SCHEMAS, b as PAPER_METHODS, bt as CODE_SCHEMAS, c as MIGRATION_METHODS, h as PROFILE_SCHEMAS, l as MIGRATION_SCHEMAS, m as PROFILE_METHODS, n as NOTES_SCHEMAS, q as TEACHER_METHODS, t as NOTES_METHODS, x as PAPER_SCHEMAS, yt as CODE_METHODS, z as prepareResultSchema } from "./host-notes.js";
import { z } from "zod";

//#region .build/host/shared/read-aloud.js
/** DSH's optional read-aloud inside a Topic: the plan and segment calls of the bundle's `readAloud` namespace, for Topics. */
const target = {
	sessionId: sessionIdSchema,
	messageId: z.string().min(1).max(200)
};
const offset = z.number().int().nonnegative();
const plan = z.object({
	seq: offset,
	segments: z.array(z.object({
		start: offset,
		end: offset
	})),
	dispatchBelowMs: z.number().nonnegative(),
	sampleRate: z.number().int().positive(),
	voice: z.string()
});
const segment = z.strictObject({
	...target,
	seq: offset,
	voice: z.string().min(1).max(200),
	start: offset,
	end: offset
});
const READ_ALOUD_SCHEMAS = {
	ReadAloudTarget: z.strictObject(target),
	ReadAloudPlan: plan,
	ReadAloudSegment: segment,
	ReadAloudFrame: z.object({ pcm: z.string() })
};
/** Same meaning as the bundle's `readAloud.plan` and `readAloud.synthesize`, for a Topic. */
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

//#endregion
//#region .build/host/shared/reasoning.js
/** DSH's optional reasoning translation inside a Topic: one fragment of a Topic's thinking, as the bundle's browser part asks for it. */
/** Language and provider names are short codes; the translator checks them and the text length itself. */
const code = z.string().min(1).max(64);
const translate = z.strictObject({
	topicId: sessionIdSchema,
	text: z.string().max(2e5),
	provider: code.optional(),
	targetLanguage: code,
	sourceLanguage: code.optional()
});
const translated = z.strictObject({ text: z.string() });
const REASONING_SCHEMAS = {
	TranslateReasoningInput: translate,
	TranslateReasoningResult: translated
};
/** Same meaning as the bundle's `cotTranslation.translate`, for a Topic that is open. */
const REASONING_METHODS = { translateReasoning: {
	mode: "unary",
	input: "TranslateReasoningInput",
	result: "TranslateReasoningResult"
} };

//#endregion
//#region .build/host/shared/typert.js
/** Wire schemas of the Topic core. */
const TOPIC_SCHEMAS = {
	TopicsInput: topicsInputSchema,
	TopicsFrame: topicsFrameSchema,
	PrepareInput: prepareInputSchema,
	PrepareResult: prepareResultSchema,
	TopicInput: topicInputSchema,
	AttachFrame: attachFrameSchema,
	DeliverInput: deliverInputSchema,
	DeliverResult: deliverResultSchema,
	RenameInput: renameInputSchema,
	ArchiveInput: archiveInputSchema,
	TopicResult: topicResultSchema,
	DeleteInput: deleteInputSchema,
	DeleteResult: deleteResultSchema
};
/** Remote methods of the Topic core. */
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
/** Every wire schema by its Typert type name (`<package>#<name>`). */
const SCHEMAS = {
	...TOPIC_SCHEMAS,
	...READER_SCHEMAS,
	...BOARD_SCHEMAS,
	...TEACHER_SCHEMAS,
	...MIGRATION_SCHEMAS,
	...PROFILE_SCHEMAS,
	...CODE_SCHEMAS,
	...PAPER_SCHEMAS,
	...NOTES_SCHEMAS,
	...REASONING_SCHEMAS,
	...READ_ALOUD_SCHEMAS
};
/**
* The `citeciter` namespace. The Host class composed in `../host/remote.ts` decorates exactly these methods. A name
* must not collide with a member of the browser's Remote namespace service (`RESERVED_METHOD_NAMES`), or the client
* fails to mount the namespace.
*/
const METHODS = {
	...TOPIC_METHODS,
	...READER_METHODS,
	...BOARD_METHODS,
	...TEACHER_METHODS,
	...MIGRATION_METHODS,
	...PROFILE_METHODS,
	...CODE_METHODS,
	...PAPER_METHODS,
	...NOTES_METHODS,
	...REASONING_METHODS,
	...READ_ALOUD_METHODS
};
/**
* Members of `RemoteNamespaceService` and its Cordis `Service` base in `@deepseek-ai/dsh-api-gateway` 0.3.0-rc.4
* (`REMOTE_NAMESPACE_FIELDS` and the prototype), which a method name must avoid.
*/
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
/**
* Reject a name that two lists declare, because a later spread would silently replace the earlier entry.
* @param kind - `schema` or `method`, for the message.
* @param lists - the lists spread into one aggregate.
*/
function assertDisjoint(kind, lists) {
	const seen = /* @__PURE__ */ new Set();
	for (const name of lists.flatMap((list) => Object.keys(list))) {
		if (seen.has(name)) throw new Error(`citeciter: ${kind} "${name}" is declared twice`);
		seen.add(name);
	}
}
assertDisjoint("schema", [
	TOPIC_SCHEMAS,
	READER_SCHEMAS,
	BOARD_SCHEMAS,
	TEACHER_SCHEMAS,
	MIGRATION_SCHEMAS,
	PROFILE_SCHEMAS,
	CODE_SCHEMAS,
	PAPER_SCHEMAS,
	NOTES_SCHEMAS,
	REASONING_SCHEMAS,
	READ_ALOUD_SCHEMAS
]);
assertDisjoint("method", [
	TOPIC_METHODS,
	READER_METHODS,
	BOARD_METHODS,
	TEACHER_METHODS,
	MIGRATION_METHODS,
	PROFILE_METHODS,
	CODE_METHODS,
	PAPER_METHODS,
	NOTES_METHODS,
	REASONING_METHODS,
	READ_ALOUD_METHODS
]);
for (const name of Object.keys(METHODS)) if (RESERVED_METHOD_NAMES.includes(name)) throw new Error(`citeciter: method "${name}" collides with the Remote namespace service`);
/**
* Strict codec whose parser factory returns the named schema.
* @param name - registered schema name.
* @returns the codec descriptor field.
*/
function strictCodec(name) {
	return {
		mode: "strict",
		typeSymbol: `${PACKAGE}#${name}`,
		create: () => SCHEMAS[name]
	};
}
/**
* Result codec of one method. A `bytes` result travels as one Typert byte attachment under a `data` field: the
* rc.4 browser carrier cannot restore a placeholder at the result root.
* @param spec - the method.
* @returns the codec descriptor field.
*/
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
/**
* Build the invocation descriptor of one method.
* @param method - method name inside the namespace.
* @param spec - mode and schema names.
* @returns the descriptor the Typert registry and the browser contribution read.
*/
function describe(method, spec) {
	return {
		id: `${PACKAGE}#${SERVICE}/${method}`,
		service: SERVICE,
		namespace: SERVICE,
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
/** Descriptors of every method, in `METHODS` order. */
const DESCRIPTORS = Object.entries(METHODS).map(([method, spec]) => describe(method, spec));

//#endregion
//#region .build/host/host/typert.js
/** The strict Host contribution matching the `@Remote` methods of `CiteciterRemote`. */
const TYPERT = {
	package: PACKAGE,
	face: "host",
	schemas: Object.entries(SCHEMAS).map(([name, schema]) => ({
		name,
		create: () => schema
	})),
	model: {
		services: [],
		events: [],
		objects: []
	},
	invocations: DESCRIPTORS
};

//#endregion
export { TYPERT, TYPERT as default };
