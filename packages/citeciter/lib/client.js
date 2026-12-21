window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
let zod = require("zod");
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
require("@deepseek-ai/cordis");

//#region src/shared/protocol.ts
/**
* Wire contract between the Citer Host and its browser face: identities, Remote inputs, results and stream frames.
* Every Remote call is validated with these schemas at the wire boundary by the Typert strict codecs (see `typert.ts`).
*/
/** npm package that owns the Remote methods, the client bundle and the Typert type symbols. */
const PACKAGE = "@kirkchinese/dsh-citeciter";
/** Cordis service key and Remote namespace of the Citer Host. */
const SERVICE = "citeciter";
/** A DSH Session id (Topic or source) at the wire boundary: no path separators or control characters. */
const sessionIdSchema = zod.z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u);
/** Display text the Host stores for a Topic, such as its title. */
const titleSchema = zod.z.string().max(500);
/** Who chose a Topic title: the quoted excerpt, the host title service, or the user. */
const titleSourceSchema = zod.z.enum([
	"excerpt",
	"provider",
	"user"
]);
/** One Topic as catalog rows and the Topic list show it. Times are epoch milliseconds. */
const topicSummarySchema = zod.z.object({
	topicId: sessionIdSchema,
	sourceId: sessionIdSchema,
	title: titleSchema,
	titleSource: titleSourceSchema,
	archived: zod.z.boolean(),
	createdAt: zod.z.number().int().nonnegative(),
	updatedAt: zod.z.number().int().nonnegative(),
	running: zod.z.boolean(),
	attention: zod.z.boolean(),
	document: zod.z.object({
		documentId: zod.z.string().min(1).max(200),
		title: titleSchema
	}).optional(),
	lecture: zod.z.object({
		scenes: zod.z.number().int().nonnegative(),
		beats: zod.z.number().int().nonnegative()
	}).optional()
});
/** `topics` input: the catalog of one source Session. */
const topicsInputSchema = zod.z.object({
	sourceId: sessionIdSchema,
	includeArchived: zod.z.boolean()
});
/** `topics` frames: one baseline per stream generation, then O(1) changes. */
const topicsFrameSchema = zod.z.discriminatedUnion("type", [
	zod.z.object({
		type: zod.z.literal("baseline"),
		topics: zod.z.array(topicSummarySchema),
		activeTopicId: sessionIdSchema.nullable()
	}),
	zod.z.object({
		type: zod.z.literal("upsert"),
		topic: topicSummarySchema
	}),
	zod.z.object({
		type: zod.z.literal("remove"),
		topicId: sessionIdSchema
	}),
	zod.z.object({
		type: zod.z.literal("active"),
		topicId: sessionIdSchema.nullable()
	})
]);
/** Evidence quoted from the source conversation. Document evidence arrives with the reader integration. */
const evidenceInputSchema = zod.z.object({
	kind: zod.z.literal("chat"),
	text: zod.z.string().min(1).max(2e4),
	messageId: zod.z.string().min(1).max(200).optional()
});
/** `prepare` input: find or create the Topic a draft goes to. Never sends. */
const prepareInputSchema = zod.z.object({
	sourceId: sessionIdSchema,
	target: zod.z.union([
		zod.z.literal("active"),
		zod.z.literal("new"),
		zod.z.object({ topicId: sessionIdSchema })
	]),
	evidence: evidenceInputSchema.optional(),
	title: titleSchema.optional()
});
/** `prepare` result. */
const prepareResultSchema = zod.z.object({
	topicId: sessionIdSchema,
	created: zod.z.boolean(),
	evidenceId: zod.z.string().min(1).max(200).optional()
});
/** Input naming one Topic. */
const topicInputSchema = zod.z.object({ topicId: sessionIdSchema });
/** `attach` frames: `ready` once the Topic agent is resident for this lease, then residency changes. */
const attachFrameSchema = zod.z.discriminatedUnion("type", [zod.z.object({
	type: zod.z.literal("ready"),
	topicId: sessionIdSchema,
	restored: zod.z.boolean()
}), zod.z.object({
	type: zod.z.literal("state"),
	residency: zod.z.enum(["resident", "running"])
})]);
/** Preset action identity, such as `explain`. */
const presetIdSchema = zod.z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/u);
/** `deliver` input: an explicit preset action with direct-send delivery. */
const deliverInputSchema = zod.z.object({
	topicId: sessionIdSchema,
	preset: presetIdSchema,
	evidenceId: zod.z.string().min(1).max(200).optional(),
	text: zod.z.string().min(1).max(2e4).optional()
});
/** `deliver` result: accepted with the host request id, or a typed refusal. Never retried by the Host. */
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
/** `rename` input. */
const renameInputSchema = zod.z.object({
	topicId: sessionIdSchema,
	title: titleSchema.regex(/\S/u)
});
/** `archive` input. */
const archiveInputSchema = zod.z.object({
	topicId: sessionIdSchema,
	archived: zod.z.boolean()
});
/** Result of `rename` and `archive`: the updated catalog row. */
const topicResultSchema = zod.z.object({ topic: topicSummarySchema });
/** `delete` input: `confirm` must repeat the exact Topic id. */
const deleteInputSchema = zod.z.object({
	topicId: sessionIdSchema,
	confirm: sessionIdSchema
});
/** `delete` result. */
const deleteResultSchema = zod.z.object({ deleted: zod.z.literal(true) });

//#endregion
//#region src/shared/addresses.ts
/** Right-sidebar tab kinds and resource addresses of Citer. */
/** Tab kind of the Citer home page. */
const HOME_TAB_KIND = "citeciter";
/** Resource protocol Citer answers (`dsh-resource://citeciter/...`). */
const RESOURCE_PROTOCOL = "citeciter";
const TOPIC_PREFIX = `dsh-resource://${RESOURCE_PROTOCOL}/topic/`;
/**
* Read the Topic id of a Topic tab address.
* @param address - any resource address.
* @returns the validated Topic id, or `undefined` when the address names no Topic.
*/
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
	return sessionIdSchema.safeParse(decoded).success ? decoded : void 0;
}
/** Glob the Topic tab type registers for its addresses. */
const TOPIC_ADDRESS_PATTERN = `${TOPIC_PREFIX}**`;

//#endregion
//#region src/client/home/home-tab.tsx
/** Body of the Citer home tab: reads the Topic list through its injected hook and renders the lazy home page. */
/** The page body arrives in its own chunk the first time a home tab renders. */
const HomePage = (0, react.lazy)(() => require.async("./client.home-page.js"));
/**
* Home tab body.
* @param props - the injected Topic list hook and translator.
* @returns the tab content.
*/
function HomeTab({ useTopics, t }) {
	const snapshot = useTopics((value) => value);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HomePage, {
			snapshot,
			t
		})
	});
}

//#endregion
//#region src/client/i18n.ts
/** Dictionary namespace of every Citer string. */
const LOCALE_NAMESPACE = "citeciter";
const en = {
	"home.title": "Citer",
	"home.guide": "Topics of this conversation",
	"home.loading": "Loading Topics…",
	"home.empty": "No Topics in this conversation yet.",
	"home.archived": "Archived",
	"home.failed": "Topics could not be loaded: {message}"
};
const zh = {
	"home.title": "Citer",
	"home.guide": "当前对话的话题",
	"home.loading": "正在加载话题…",
	"home.empty": "这个对话还没有话题。",
	"home.archived": "已归档",
	"home.failed": "无法加载话题：{message}"
};
/** Dictionaries passed to `ctx.locale.register`. */
const DICTIONARIES = {
	en,
	zh
};

//#endregion
//#region src/shared/typert.ts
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
//#region src/client/remote.ts
/** Mounted by the Client plugin with `ctx.remote.$mount`. */
const TYPERT_REMOTE = {
	package: PACKAGE,
	descriptors: DESCRIPTORS
};

//#endregion
//#region src/client/streams.ts
/** Shared helpers for reconnecting Remote streams. */
/**
* Error that makes `ctx.remote.$stream` open a new generation instead of ending: a Citer stream only ends when the
* Host goes away (restart, plugin reload), and the consumer still wants the data afterwards.
* @param message - diagnostic text.
* @returns an error with the carrier-loss code.
*/
function carrierLost(message) {
	return Object.assign(new Error(message), { code: "gateway/carrier-lost" });
}
/**
* Readable text of a stream or call failure.
* @param error - thrown value.
* @returns its message.
*/
function failureText(error) {
	return error instanceof Error ? error.message : String(error);
}

//#endregion
//#region src/shared/topics-state.ts
/** State before any baseline. */
const EMPTY_TOPICS = Object.freeze({
	loaded: false,
	topics: Object.freeze([]),
	activeTopicId: null
});
function order(left, right) {
	if (left.updatedAt !== right.updatedAt) return right.updatedAt - left.updatedAt;
	return left.topicId < right.topicId ? -1 : left.topicId > right.topicId ? 1 : 0;
}
/**
* Apply one frame. A baseline replaces the whole state; every other frame changes one row or the active id.
* @param state - current state; never mutated.
* @param frame - validated stream frame.
* @returns the next state, or `state` itself when the frame changes nothing.
*/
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
/**
* Create the feed registry.
* @param open - open the reconnecting `topics` stream of one source.
* @returns the registry; dispose it with its owner.
*/
function createTopicFeeds(open) {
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
				}
			} catch (error) {
				if (stream === current) publish({
					...snapshot,
					failure: failureText(error)
				});
			}
		};
		/** Close the stream; the list returns to its initial state so a later subscriber waits for a fresh baseline. */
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
//#region node_modules/@deepseek-ai/dsh-error/lib/index.js
/**
* Harness error base with a stable machine-routable code and chained cause.
* Package errors extend it so tool results and replay can retain failure class.
* @module @deepseek-ai/dsh-error
*/
/**
* Base class for all harness errors. Carries a `code` (stable, programmatic —
* e.g. `NO_ADAPTER`, `INVALID_ARGS`) distinct from the
* human-readable `message`, and supports `cause` chaining via the standard
* `ErrorOptions`. `name` defaults to the subclass constructor name.
*/
var HarnessError = class extends Error {
	/** Stable machine-routable failure class (e.g. `RATE_LIMIT`); route on this, never by parsing `message`. */
	code;
	constructor(message, code, options) {
		super(message, options);
		this.code = code;
		this.name = new.target.name;
	}
};

//#endregion
//#region node_modules/@deepseek-ai/dsh-util-values/lib/index.js
/**
* Lazily scanned view of one JSON object's top-level fields, built from text
* that may still be streaming or from an already parsed object. Nothing is
* scanned until a reader asks; the view remembers every question it answered
* and reports changed answers when the owner refreshes for publication.
* Used for model tool-call arguments: a row reads the fields it
* cares about at whatever granularity it displays, at every stage of the call.
* @module @deepseek-ai/dsh-util-values/src/partial-json
*/
const SIMPLE_ESCAPES = {
	"\"": "\"",
	"\\": "\\",
	"/": "/",
	b: "\b",
	f: "\f",
	n: "\n",
	r: "\r",
	t: "	"
};
const CONTENT_ESCAPE = /[\\\u0000-\u001f]/u;
function isWhitespace(c) {
	return c === " " || c === "\n" || c === "\r" || c === "	";
}
function isHex(c) {
	return c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F";
}
/**
* The view. A streaming instance grows through {@link PartialArguments.append};
* {@link PartialArguments.fromText} and {@link PartialArguments.fromObject} build
* sealed instances over a finished call. Every reader is total: an absent or
* differently typed field answers `undefined` (or `false`), never throws.
*/
var PartialArguments = class PartialArguments {
	/** The view of a call with no arguments available. */
	static EMPTY = PartialArguments.fromObject({});
	/**
	* View finished argument text without scanning it until a reader asks.
	* @param text - the complete argument JSON text.
	* @returns a sealed view.
	*/
	static fromText(text) {
		const view = new PartialArguments();
		view.append(text);
		view.sealed = true;
		return view;
	}
	/**
	* View an already parsed argument payload, such as a PTC dispatch object.
	* @param value - the parsed argument value.
	* @returns a sealed view; a non-object payload has no fields.
	*/
	static fromObject(value) {
		const view = new PartialArguments();
		view.object = typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
		view.sealed = true;
		return view;
	}
	/**
	* The source: text so far or a parsed object, plus whether it can still grow.
	* These are the only enumerable fields, so two views over the same source
	* compare equal structurally however far each has been read.
	*/
	chunks = [];
	object;
	sealed = false;
	#ends = [];
	#size = 0;
	#consumed = 0;
	#mode = "root";
	#escape = false;
	#keyStart = 0;
	#keyEscaped = false;
	#key = "";
	#current = null;
	#nestedEnds = [];
	#nestedInString = false;
	#invalidAt;
	#invalidValue = false;
	#entries = /* @__PURE__ */ new Map();
	#order = [];
	#reads = /* @__PURE__ */ new Map();
	/** Whether this view rejects further appends; does not scan text or register reads. */
	get isSealed() {
		return this.sealed;
	}
	/** Whether indexing or a content read found invalid JSON; unread value contents are not validated. */
	get invalid() {
		this.scan();
		return this.#mode === "invalid" || this.#invalidValue;
	}
	/**
	* Retain streamed argument text without scanning or comparing observed answers.
	* @param fragment - the text following every fragment appended before.
	*/
	append(fragment) {
		if (this.sealed) throw new Error("PartialArguments: cannot append to a sealed view");
		if (fragment.length === 0) return;
		this.chunks.push(fragment);
		this.#size += fragment.length;
		this.#ends.push(this.#size);
	}
	/**
	* Reconcile a streamed prefix with authoritative complete text without joining the fragments.
	* @param text - the final argument text, which replaces missing or conflicting deltas.
	* @returns this view sealed with its caches retained when every character matches; otherwise a new sealed view.
	*/
	settle(text) {
		if (this.object !== void 0 || text.length !== this.#size) return PartialArguments.fromText(text);
		let offset = 0;
		for (const chunk of this.chunks) {
			if (!text.startsWith(chunk, offset)) return PartialArguments.fromText(text);
			offset += chunk.length;
		}
		this.chunks = text.length === 0 ? [] : [text];
		this.#ends = text.length === 0 ? [] : [text.length];
		this.sealed = true;
		return this;
	}
	/**
	* Compare observed answers and advance their publication baseline. Unread views remain unscanned.
	* @returns whether any observed answer changed since its first read or the preceding refresh.
	*/
	refresh() {
		if (this.#reads.size === 0) return false;
		this.scan();
		let changed = false;
		let completions = false;
		for (const read of this.#reads.values()) {
			if (read.completion) {
				completions = true;
				continue;
			}
			changed = this.refreshRead(read) || changed;
		}
		if (completions) {
			for (const read of this.#reads.values()) if (read.completion) changed = this.refreshRead(read) || changed;
		}
		if (this.sealed) this.#reads.clear();
		return changed;
	}
	refreshRead(read) {
		const now = read.answer();
		if (Object.is(now, read.last)) return false;
		read.last = now;
		return true;
	}
	/**
	* Check whether no further fields can arrive.
	* @returns whether the outer object closed, indexing failed, or the view is sealed; unread values are not validated.
	*/
	closed() {
		return this.remember("closed", "", () => this.closedNow());
	}
	/**
	* List discovered fields in first-appearance order.
	* @returns top-level keys seen so far, in first-appearance order.
	*/
	keys() {
		return this.remember("keys", "", () => this.keysNow(), (keys) => keys.length);
	}
	/**
	* Check whether a top-level field has appeared.
	* @param key - argument name.
	* @returns whether the field has appeared (a string opened or another value began).
	*/
	has(key) {
		return this.remember("has", key, () => this.hasNow(key));
	}
	/**
	* Check whether a field's closing delimiter has arrived, without validating its contents.
	* @param key - argument name.
	* @returns whether its delimiter arrived and no content reader has reported an error for this value.
	*/
	complete(key) {
		return this.remember("complete", key, () => this.completeNow(key));
	}
	/**
	* Read string length without materializing its text.
	* @param key - argument name.
	* @param options - change granularity for a streaming string.
	* @returns decoded UTF-16 length of the string field so far; undefined when absent or not a string.
	*/
	stringLength(key, options) {
		const step = Math.max(1, Math.floor(options?.step ?? 1));
		const offset = options?.offset ?? 0;
		return this.remember(`length:${step}:${offset}`, key, () => this.lengthNow(key), (length) => length === void 0 ? void 0 : Math.ceil((length + offset) / step));
	}
	/**
	* Check a string against a decoded UTF-16 length limit without materializing it.
	* @param key - argument name.
	* @param maxLength - decoded UTF-16 limit, floored to at least zero.
	* @returns whether the string is longer than the limit; false when absent or not a string.
	*/
	stringExceeds(key, maxLength) {
		const limit = Math.max(0, Math.floor(maxLength));
		return this.remember(`exceeds:${limit}`, key, () => (this.lengthNow(key, limit + 1) ?? 0) > limit);
	}
	/**
	* Read a decoded string, including a streaming prefix.
	* @param key - argument name.
	* @returns the string field's decoded text so far; undefined when absent or not a string.
	*/
	text(key) {
		return this.remember("text", key, () => this.textNow(key));
	}
	/**
	* Read at most the first decoded UTF-16 units of a string.
	* @param key - argument name.
	* @param maxLength - maximum decoded UTF-16 length, floored to at least one.
	* @returns the bounded string prefix; undefined when absent or not a string.
	*/
	textPrefix(key, maxLength) {
		const limit = Math.max(1, Math.floor(maxLength));
		return this.remember(`prefix:${limit}`, key, () => this.textPrefixNow(key, limit));
	}
	/**
	* Read a completed non-string argument.
	* @param key - argument name.
	* @returns the parsed non-string value once it closed; undefined while open, absent, or a string.
	*/
	value(key) {
		return this.remember("value", key, () => this.valueNow(key));
	}
	/** Answer a question and, on a streaming view, remember it for change detection. */
	remember(kind, key, read, comparison) {
		this.scan();
		const result = read();
		if (!this.sealed) {
			const id = `${kind}/${key}`;
			if (!this.#reads.has(id)) this.#reads.set(id, {
				completion: kind === "complete",
				answer: comparison === void 0 ? read : () => comparison(read()),
				last: comparison === void 0 ? result : comparison(result)
			});
		}
		return result;
	}
	closedNow() {
		return this.sealed || this.#mode === "closed" || this.#mode === "invalid";
	}
	keysNow() {
		return this.object === void 0 ? this.#order : Object.keys(this.object);
	}
	hasNow(key) {
		return this.object === void 0 ? this.#entries.has(key) : Object.hasOwn(this.object, key);
	}
	completeNow(key) {
		if (this.object !== void 0) return Object.hasOwn(this.object, key);
		const entry = this.#entries.get(key);
		return entry !== void 0 && entry.end >= 0 && (entry.kind === "string" ? entry.invalidAt === void 0 : !entry.invalid);
	}
	lengthNow(key, limit = Number.POSITIVE_INFINITY) {
		if (this.object !== void 0) {
			const field = Object.hasOwn(this.object, key) ? this.object[key] : void 0;
			return typeof field === "string" ? field.length : void 0;
		}
		const entry = this.#entries.get(key);
		if (entry?.kind !== "string") return void 0;
		if (entry.text !== void 0 && entry.text.at === entry.end) return entry.text.length;
		const read = entry.length ??= {
			at: entry.start,
			length: 0,
			text: ""
		};
		this.readString(entry, read, limit, false);
		return read.length;
	}
	textNow(key) {
		if (this.object !== void 0) {
			const field = Object.hasOwn(this.object, key) ? this.object[key] : void 0;
			return typeof field === "string" ? field : void 0;
		}
		const entry = this.#entries.get(key);
		if (entry?.kind !== "string") return void 0;
		if (entry.text === void 0 && entry.end >= 0 && entry.needsDecoding && entry.invalidAt === void 0) {
			let text;
			try {
				text = JSON.parse(`"${this.slice(entry.start, entry.end)}"`);
			} catch (_error) {}
			if (text !== void 0) entry.text = {
				at: entry.end,
				length: text.length,
				text
			};
		}
		const read = entry.text ??= {
			at: entry.start,
			length: 0,
			text: ""
		};
		this.readString(entry, read, Number.POSITIVE_INFINITY, true);
		return read.text;
	}
	textPrefixNow(key, maxLength) {
		if (this.object !== void 0) {
			const field = Object.hasOwn(this.object, key) ? this.object[key] : void 0;
			return typeof field === "string" ? field.slice(0, maxLength) : void 0;
		}
		const entry = this.#entries.get(key);
		if (entry?.kind !== "string") return void 0;
		const prefixes = entry.prefixes ??= /* @__PURE__ */ new Map();
		let read = prefixes.get(maxLength);
		if (read === void 0) {
			read = {
				at: entry.start,
				length: 0,
				text: ""
			};
			prefixes.set(maxLength, read);
		}
		this.readString(entry, read, maxLength, true);
		return read.text;
	}
	valueNow(key) {
		if (this.object !== void 0) {
			if (!Object.hasOwn(this.object, key)) return void 0;
			const field = this.object[key];
			return typeof field === "string" ? void 0 : field;
		}
		const entry = this.#entries.get(key);
		if (entry?.kind !== "value" || entry.end < 0 || entry.invalid) return void 0;
		if (entry.parsed === void 0) try {
			entry.parsed = JSON.parse(this.slice(entry.start, entry.end));
		} catch (_error) {
			entry.invalid = true;
			this.#invalidValue = true;
		}
		return entry.parsed;
	}
	chunkAt(at) {
		let low = 0;
		let high = this.#ends.length;
		while (low < high) {
			const mid = low + high >>> 1;
			if (this.#ends[mid] <= at) low = mid + 1;
			else high = mid;
		}
		return low;
	}
	/** Materialize only a requested range, never the cumulative source. */
	slice(start, end) {
		if (start >= end) return "";
		const first = this.chunkAt(start);
		const last = this.chunkAt(end - 1);
		const base = first === 0 ? 0 : this.#ends[first - 1];
		if (first === last) return this.chunks[first].slice(start - base, end - base);
		const parts = [this.chunks[first].slice(start - base)];
		for (let i = first + 1; i < last; i++) parts.push(this.chunks[i]);
		parts.push(this.chunks[last].slice(0, end - this.#ends[last - 1]));
		return parts.join("");
	}
	readString(entry, read, limit, materialize) {
		const end = Math.min(entry.end < 0 ? this.#consumed : entry.end, entry.invalidAt ?? Number.POSITIVE_INFINITY, this.#invalidAt ?? Number.POSITIVE_INFINITY);
		if (!entry.needsDecoding) {
			const length = Math.min(end - read.at, limit - read.length);
			if (length <= 0) return;
			if (materialize) read.text += this.slice(read.at, read.at + length);
			read.at += length;
			read.length += length;
			return;
		}
		let chunkIndex = this.chunkAt(read.at);
		while (read.at < end && read.length < limit) {
			const base = chunkIndex === 0 ? 0 : this.#ends[chunkIndex - 1];
			const chunk = this.chunks[chunkIndex];
			const remaining = chunk.slice(read.at - base, Math.min(chunk.length, end - base));
			const boundary = remaining.search(CONTENT_ESCAPE);
			const length = Math.min(boundary < 0 ? remaining.length : boundary, limit - read.length);
			if (length > 0) {
				if (materialize) read.text += remaining.slice(0, length);
				read.at += length;
				read.length += length;
				if (read.at === base + chunk.length) chunkIndex++;
				continue;
			}
			const type = remaining.length > 1 ? remaining[1] : read.at + 1 < end ? this.chunks[chunkIndex + 1][0] : void 0;
			let decoded;
			let width = 2;
			if (remaining[0] === "\\" && type === void 0 && entry.end < 0) return;
			if (remaining[0] === "\\" && type === "u") {
				const hex = this.slice(read.at + 2, Math.min(end, read.at + 6));
				let valid = true;
				for (let i = 0; i < hex.length; i++) if (!isHex(hex[i])) valid = false;
				if (valid) {
					if (hex.length < 4 && entry.end < 0) return;
					if (hex.length === 4) decoded = String.fromCharCode(Number.parseInt(hex, 16));
				}
				width = 6;
			} else if (remaining[0] === "\\" && type !== void 0) decoded = SIMPLE_ESCAPES[type];
			if (decoded === void 0) {
				entry.invalidAt = read.at;
				this.#invalidValue = true;
				return;
			}
			if (materialize) read.text += decoded;
			read.length++;
			read.at += width;
			while (chunkIndex < this.chunks.length && read.at >= this.#ends[chunkIndex]) chunkIndex++;
		}
	}
	/** Locate new field ranges without decoding or parsing their contents. */
	scan() {
		if (this.object !== void 0 || this.#consumed === this.#size) return;
		for (let i = this.chunkAt(this.#consumed); i < this.chunks.length && this.#invalidAt === void 0; i++) {
			const pending = this.chunks[i];
			const base = i === 0 ? 0 : this.#ends[i - 1];
			for (let index = this.#consumed - base; index < pending.length && this.#mode !== "invalid"; index++) {
				if (this.#mode === "string" || this.#mode === "nested" && this.#nestedInString) {
					const end = this.stringBoundary(pending, index);
					this.#consumed += end - index;
					index = end;
					if (index === pending.length) break;
				}
				this.step(pending[index], this.#consumed);
				this.#consumed++;
			}
		}
	}
	/** Only raw quotes and their preceding backslash runs can terminate a string. */
	stringBoundary(fragment, start) {
		let at = start;
		while (true) {
			const quote = fragment.indexOf("\"", at);
			const end = quote < 0 ? fragment.length : quote;
			if (this.#mode === "string") {
				const entry = this.#current;
				if (!entry.needsDecoding && CONTENT_ESCAPE.test(fragment.slice(at, end))) entry.needsDecoding = true;
			}
			let slashStart = end;
			while (slashStart > at && fragment[slashStart - 1] === "\\") slashStart--;
			const escaped = (end - slashStart) % 2 === 1 !== (slashStart === at && this.#escape);
			this.#escape = quote < 0 && escaped;
			if (quote < 0 || !escaped) return end;
			at = quote + 1;
		}
	}
	step(c, at) {
		switch (this.#mode) {
			case "root":
				if (isWhitespace(c)) return;
				if (c === "{") {
					this.#mode = "key-or-end";
					return;
				}
				this.fail();
				return;
			case "key-or-end":
				if (isWhitespace(c)) return;
				if (c === "}") {
					this.#mode = "closed";
					return;
				}
				if (c === "\"") {
					this.beginKey(at);
					return;
				}
				this.fail();
				return;
			case "key-only":
				if (isWhitespace(c)) return;
				if (c === "\"") {
					this.beginKey(at);
					return;
				}
				this.fail();
				return;
			case "key":
				this.stepKey(c, at);
				return;
			case "colon":
				if (isWhitespace(c)) return;
				if (c === ":") {
					this.#mode = "value";
					return;
				}
				this.fail();
				return;
			case "value":
				this.beginValue(c, at);
				return;
			case "string": {
				const entry = this.#current;
				entry.end = at;
				this.#current = null;
				this.#mode = "comma-or-end";
				return;
			}
			case "scalar":
				this.stepScalar(c, at);
				return;
			case "nested":
				this.stepNested(c, at);
				return;
			case "comma-or-end":
				if (isWhitespace(c)) return;
				if (c === ",") {
					this.#mode = "key-only";
					return;
				}
				if (c === "}") {
					this.#mode = "closed";
					return;
				}
				this.fail();
				return;
			case "closed":
				if (isWhitespace(c)) return;
				this.fail();
				return;
			/* v8 ignore next 2 -- scan() stops stepping once the view is invalid. */
			case "invalid": return;
			/* v8 ignore next 2 -- Every scanner mode has a handler above. */
			default: assertNever(this.#mode);
		}
	}
	fail() {
		this.#invalidAt = this.#consumed;
		this.#mode = "invalid";
		this.#current = null;
	}
	beginKey(at) {
		this.#mode = "key";
		this.#keyStart = at + 1;
		this.#keyEscaped = false;
		this.#escape = false;
	}
	stepKey(c, at) {
		if (c < " ") {
			this.fail();
			return;
		}
		if (this.#escape) {
			this.#escape = false;
			return;
		}
		if (c === "\\") {
			this.#escape = true;
			this.#keyEscaped = true;
			return;
		}
		if (c !== "\"") return;
		const raw = this.slice(this.#keyStart, at);
		if (this.#keyEscaped) try {
			this.#key = JSON.parse(`"${raw}"`);
		} catch (_error) {
			this.fail();
			return;
		}
		else this.#key = raw;
		this.#mode = "colon";
	}
	open(entry) {
		if (!this.#entries.has(this.#key)) this.#order.push(this.#key);
		this.#entries.set(this.#key, entry);
		this.#current = entry;
	}
	beginValue(c, at) {
		if (isWhitespace(c)) return;
		if (c === "\"") {
			this.open({
				kind: "string",
				start: at + 1,
				end: -1,
				needsDecoding: false,
				invalidAt: void 0,
				length: void 0,
				text: void 0,
				prefixes: void 0
			});
			this.#escape = false;
			this.#mode = "string";
			return;
		}
		if (c === "}" || c === "," || c === ":" || c === "]") {
			this.fail();
			return;
		}
		this.open({
			kind: "value",
			start: at,
			end: -1,
			parsed: void 0,
			invalid: false
		});
		if (c === "{" || c === "[") {
			this.#mode = "nested";
			this.#nestedEnds = [c === "{" ? "}" : "]"];
			this.#nestedInString = false;
			this.#escape = false;
			return;
		}
		this.#mode = "scalar";
	}
	stepScalar(c, at) {
		if (c !== "," && c !== "}" && !isWhitespace(c)) return;
		this.closeValue(at);
		this.#mode = c === "," ? "key-only" : c === "}" ? "closed" : "comma-or-end";
	}
	stepNested(c, at) {
		if (this.#nestedInString) {
			this.#nestedInString = false;
			return;
		}
		if (c === "\"") {
			this.#nestedInString = true;
			return;
		}
		if (c === "{" || c === "[") {
			this.#nestedEnds.push(c === "{" ? "}" : "]");
			return;
		}
		if (c === "}" || c === "]") {
			if (this.#nestedEnds.pop() !== c) {
				this.fail();
				return;
			}
			if (this.#nestedEnds.length === 0) {
				this.closeValue(at + 1);
				this.#mode = "comma-or-end";
			}
		}
	}
	closeValue(end) {
		const entry = this.#current;
		entry.end = end;
		this.#current = null;
	}
};
/** Duplicate-install-safe JSON and immutable-value helpers. @module @deepseek-ai/dsh-util-values */
/**
* Mark an unreachable closed-union branch.
* @param value - impossible value; an unhandled typed variant fails at the call site.
* @param context - optional switch-site label included in the failure message.
* @returns never; a runtime value that escaped its type always throws.
*/
function assertNever(value, context) {
	const rendered = JSON.stringify(value) ?? String(value);
	throw new Error(`unreachable variant${context ? ` in ${context}` : ""}: ${rendered}`);
}

//#endregion
//#region node_modules/@deepseek-ai/dsh-typert-protocol/lib/index.js
/** The one Remote failure class shared by owners, the Gateway, and consumers. */
/**
* One Remote call failure: a `HarnessError` carrying its stable code and typed
* details. Owners throw it at the failure point; the Host Gateway encodes it
* onto the wire unchanged; the Client face rebuilds an instance for the
* `RemoteResult` error branch, so `throw result.error` keeps throw semantics.
* A tool body that throws it records `name: 'RemoteError'` and its Remote code
* on `tool/result`. Discrimination is always by `code`, never by instanceof.
*/
var RemoteError = class extends HarnessError {
	code;
	details;
	/** Structural marker: cross-realm/bundle identification never uses instanceof. */
	isDSHRemoteError = true;
	/**
	* @param code - stable failure code declared in {@link RemoteErrorDetailsMap}.
	* @param message - human diagnostic carried across the wire.
	* @param details - structured payload typed by the code.
	* @param options - standard Error options (`cause` survives in-process only).
	*/
	constructor(code, message, details, options) {
		super(message, code, options);
		this.code = code;
		this.details = details;
		this.name = "RemoteError";
	}
};

//#endregion
//#region src/client/topic-lease.ts
function failure(message) {
	return {
		ok: false,
		error: new RemoteError("gateway/internal", message, {})
	};
}
/**
* Resolve once the Client Session list carries `id`, which `sessions.retain` requires.
* @param ctx - Client context injecting `sessions`.
* @param id - Topic Session id.
* @param signal - optional cancellation; resolves `false` on abort.
* @returns whether the Session is listed.
*/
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
/**
* Resource provider of Topic addresses.
* @param ctx - Client context injecting `remote.citeciter` and `sessions`.
* @returns the provider to register with `ctx.resources`.
*/
function topicResourceProvider(ctx) {
	return {
		protocol: RESOURCE_PROTOCOL,
		async *open(address, { signal }) {
			const topicId = parseTopicAddress(address);
			if (topicId === void 0) {
				yield failure(`citeciter: invalid Topic address "${address}"`);
				return;
			}
			if (signal.aborted) return;
			const id = topicId;
			const lease = ctx.remote.$stream({
				name: `citeciter lease ${topicId}`,
				open: (generationSignal) => ctx.remote.citeciter.attach({ topicId }, generationSignal),
				ended: () => carrierLost("citeciter lease ended")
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
					yield failure(`citeciter: Topic unavailable: ${failureText(error)}`);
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
				if (!signal.aborted) yield failure(`citeciter: Topic lease failed: ${failureText(error)}`);
			} finally {
				signal.removeEventListener("abort", onAbort);
				reference?.release();
				await lease.dispose();
			}
		}
	};
}

//#endregion
//#region src/client/index.tsx
/** Tab implementation identity: the key of the home body in `sidebar.right.pane.tab`. */
const HOME_TAB_ID = "@kirkchinese/dsh-citeciter/home";
/** Client services Citer registers into. */
const inject = [
	"remote",
	"sessions",
	"resources",
	"sidebarRightTabs",
	"slots",
	"locale"
];
/**
* Mount the Remote namespace, then register everything that calls it.
* @param root - Client plugin context.
*/
async function apply(root) {
	await root.remote.$mount(TYPERT_REMOTE);
	root.inject(["remote.citeciter"], (ctx) => {
		register(ctx);
	});
}
function register(ctx) {
	ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), "citeciter: dictionary");
	const t = ctx.locale.bind(LOCALE_NAMESPACE);
	const feeds = createTopicFeeds((sourceId) => ctx.remote.$stream({
		name: `citeciter topics ${sourceId}`,
		open: (signal) => ctx.remote.citeciter.topics({
			sourceId,
			includeArchived: false
		}, signal),
		ended: () => carrierLost("citeciter topics stream ended")
	}));
	ctx.effect(() => () => feeds.dispose(), "citeciter: Topic feeds");
	ctx.effect(() => ctx.resources.register(topicResourceProvider(ctx)), "citeciter: Topic resources");
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: HOME_TAB_ID,
		kind: HOME_TAB_KIND,
		title: () => t("home.title"),
		guide: [{
			id: "citeciter.home",
			order: 500,
			title: () => t("home.title"),
			description: () => t("home.guide")
		}]
	}), "citeciter: home tab type");
	ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: HOME_TAB_ID,
		locale: LOCALE_NAMESPACE,
		inject: (sessionId) => ({ hooks: { topics: feeds.get(sessionId) } })
	}, HomeTab));
}

//#endregion
exports.apply = apply;
exports.inject = inject;
return module.exports; } });
