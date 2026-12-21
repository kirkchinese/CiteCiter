import { a as deleteInputSchema, c as deliverResultSchema, d as renameInputSchema, f as topicInputSchema, h as topicsInputSchema, i as attachFrameSchema, l as prepareInputSchema, m as topicsFrameSchema, n as SERVICE, o as deleteResultSchema, p as topicResultSchema, r as archiveInputSchema, s as deliverInputSchema, t as PACKAGE, u as prepareResultSchema } from "./host-protocol.js";

//#region .build/host/shared/typert.js
/** Every wire schema by its Typert type name (`<package>#<name>`). */
const SCHEMAS = {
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
/**
* The `citeciter` namespace. The Host class in `../host/remote.ts` decorates exactly these methods. A name must not
* collide with a member of the browser's Remote namespace service (`RESERVED_METHOD_NAMES`), or the client fails to
* mount the namespace.
*/
const METHODS = {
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
		result: strictCodec(spec.result)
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
