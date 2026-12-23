import { A as attachFrameSchema, B as topicInputSchema, F as prepareInputSchema, G as TEACHER_SCHEMAS, H as topicsFrameSchema, I as prepareResultSchema, K as READER_METHODS, L as renameInputSchema, M as deleteResultSchema, N as deliverInputSchema, P as deliverResultSchema, T as BOARD_SCHEMAS, U as topicsInputSchema, V as topicResultSchema, W as TEACHER_METHODS, _t as PACKAGE, b as MIGRATION_SCHEMAS, ft as CODE_METHODS, g as PAPER_SCHEMAS, h as PAPER_METHODS, j as deleteInputSchema, k as archiveInputSchema, l as PROFILE_METHODS, n as NOTES_SCHEMAS, pt as CODE_SCHEMAS, q as READER_SCHEMAS, t as NOTES_METHODS, u as PROFILE_SCHEMAS, vt as SERVICE, w as BOARD_METHODS, y as MIGRATION_METHODS } from "./host-notes.js";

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
	...NOTES_SCHEMAS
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
	...NOTES_METHODS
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
	NOTES_SCHEMAS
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
	NOTES_METHODS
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
		decode: (value) => schema.parse(value?.data)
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
