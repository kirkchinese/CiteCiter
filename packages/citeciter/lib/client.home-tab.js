window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.home-tab.js", deps: ["./client.shared-code.js","./client.workspace-reader-src-search.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.shared-board.js","./client.client-ui-controls.module.css.js","./client.client-voice.js","./client.client-home-focus.js","./client.client-settings-choices.js","./client.client-settings-values.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_code = require('./client.shared-code.js');
const require_reader = require('./client.workspace-reader-src-search.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_board = require('./client.shared-board.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_voice = require('./client.client-voice.js');
const require_topic_tab = require('./client.client-home-focus.js');
const require_choices = require('./client.client-settings-choices.js');
const require_values = require('./client.client-settings-values.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

function shadowable(entry) {
	return typeof entry.inject === "function" && (typeof entry.component === "function" || typeof entry.component === "object" && entry.component !== null);
}
function shadowEntry(typed, slot, match, wrap, changed) {
	const slots = typed;
	slots.inject(slot, () => {
		let mine;
		let syncing = false, again = false;
		const drop = () => {
			const dispose = mine?.dispose;
			mine = void 0;
			dispose?.();
			changed?.(void 0);
		};
		const sync = () => {
			if (syncing) {
				again = true;
				return;
			}
			syncing = true;
			let passes = 0;
			try {
				do {
					again = false;
					const entries = slots.entries(slot);
					const source = entries.find((entry) => shadowable(entry) && match(entry));
					if (mine !== void 0 && (mine.source !== source || !entries.some((entry) => entry.component === mine?.component))) drop();
					if (mine !== void 0 || source === void 0) continue;
					const component = wrap(source);
					const { id, key, order, label, priority } = source.options;
					try {
						mine = {
							source,
							component,
							dispose: slots.register({
								name: slot,
								priority: (priority ?? 0) - 1,
								inject: source.inject,
								...id === void 0 ? {} : { id },
								...key === void 0 ? {} : { key },
								...order === void 0 ? {} : { order },
								...label === void 0 ? {} : { label },
								...source.locale === void 0 ? {} : { locale: source.locale }
							}, component)
						};
						changed?.(source);
					} catch (_occupied) {}
				} while (again && ++passes < 4);
			} finally {
				syncing = false;
			}
		};
		const unsubscribe = slots.subscribe(slot, sync);
		sync();
		return () => {
			unsubscribe();
			drop();
		};
	});
}

const SLOT = "conversation.chat.reasoning.body";
const TRANSLATION_MODULE = "@deepseek-ai/dsh-experimental-client-ui-cot-translation";
function topicBody(Original, translate, topic) {
	return function TopicReasoningBody(props) {
		const view = (0, react.useContext)(topic);
		const topicId = view !== null && view.topicId === props.sessionId && typeof props.translate === "function" ? view.topicId : void 0;
		const own = (0, react.useMemo)(() => topicId === void 0 ? void 0 : (request, signal) => translate(topicId, request, signal), [topicId]);
		return (0, react.createElement)(Original, own === void 0 ? props : {
			...props,
			translate: own
		});
	};
}
function registerReasoning(slots, translate, topic) {
	shadowEntry(slots, SLOT, (entry) => entry.module === TRANSLATION_MODULE, (source) => topicBody(source.component, translate, topic));
}

function store(initial) {
	let state = initial;
	const listeners = /* @__PURE__ */ new Set();
	return {
		getSnapshot: () => state,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		set(next) {
			state = next;
			for (const listener of [...listeners]) listener();
		}
	};
}
const PASSING = /* @__PURE__ */ new Set([
	"rate-limited",
	"service-unavailable",
	"timeout",
	"service-error"
]);
const SLACK_MS = 20;
const same = (a, b) => a.sessionId === b.sessionId && a.messageId === b.messageId;
function failureOf(error) {
	const failure = typeof error === "object" && error !== null && error.isDSHRemoteError === true ? error : void 0;
	if (failure === void 0 || typeof failure.code !== "string") return {
		kind: "failed",
		passing: true
	};
	if (failure.code !== "readAloud/synthesis-failed") return {
		kind: "failed",
		passing: false
	};
	const code = failure.details?.code;
	return typeof code !== "string" ? {
		kind: "failed",
		passing: true
	} : {
		kind: code,
		passing: PASSING.has(code)
	};
}
function samples(base64) {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
	return bytes;
}
function createPcmPlayer(context = new AudioContext()) {
	const playing = /* @__PURE__ */ new Set();
	let end = 0;
	return {
		enqueue(pcm, sampleRate) {
			const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
			const buffer = context.createBuffer(1, pcm.byteLength >> 1, sampleRate);
			const channel = buffer.getChannelData(0);
			for (let index = 0; index < channel.length; index++) channel[index] = view.getInt16(index * 2, true) / 32768;
			const source = context.createBufferSource();
			source.buffer = buffer;
			source.connect(context.destination);
			const start = Math.max(end, context.currentTime + .03);
			source.start(start);
			end = start + buffer.duration;
			playing.add(source);
			source.addEventListener("ended", () => {
				playing.delete(source);
			}, { once: true });
		},
		bufferedSeconds: () => Math.max(0, end - context.currentTime),
		close() {
			for (const source of playing) source.stop();
			playing.clear();
			context.close();
		}
	};
}
var TopicReader = class {
	state = store({
		reading: null,
		notice: null,
		sample: null,
		sampleNotice: null
	});
	use = (select) => (0, react.useSyncExternalStore)(this.state.subscribe, () => select(this.state.getSnapshot()));
	current;
	kept;
	notices = 0;
	ports;
	constructor(ports) {
		this.ports = ports;
	}
	toggle(target) {
		const active = this.current?.target;
		this.stop();
		if (active !== void 0 && same(active, target)) return;
		const kept = this.kept !== void 0 && same(this.kept.target, target) ? this.kept : void 0;
		this.kept = void 0;
		const run = {
			target,
			abort: new AbortController(),
			player: this.ports.createPlayer()
		};
		this.current = run;
		this.state.set({
			...this.state.getSnapshot(),
			reading: {
				...target,
				phase: "loading"
			},
			notice: null
		});
		this.ports.speaking(true);
		this.read(run, kept);
	}
	leave(sessionId) {
		if (this.current?.target.sessionId === sessionId) this.stop();
		if (this.kept?.target.sessionId === sessionId) this.kept = void 0;
		const state = this.state.getSnapshot();
		if (state.notice?.sessionId === sessionId) this.state.set({
			...state,
			notice: null
		});
	}
	dismissNotice(seq) {
		const state = this.state.getSnapshot();
		if (state.notice?.seq === seq) this.state.set({
			...state,
			notice: null
		});
	}
	stop() {
		const run = this.current;
		if (run === void 0) return;
		this.release(run);
		this.state.set({
			...this.state.getSnapshot(),
			reading: null
		});
	}
	dispose() {
		this.stop();
		this.kept = void 0;
	}
	release(run) {
		this.current = void 0;
		run.abort.abort();
		clearTimeout(run.drain);
		run.player.close();
		this.ports.speaking(false);
	}
	async read(run, kept) {
		let plan = kept?.plan;
		let next = kept?.next ?? 0;
		let failure;
		try {
			plan ??= await this.ports.plan(run.target, run.abort.signal);
			if (plan.segments.length === 0) failure = "no-text";
			for (const segment of plan.segments.slice(next)) {
				await this.playedDownTo(run, plan.dispatchBelowMs);
				if (run !== this.current) return;
				const request = {
					...run.target,
					seq: plan.seq,
					voice: plan.voice,
					...segment
				};
				for await (const frame of this.ports.synthesize(request, run.abort.signal)) {
					if (run !== this.current) return;
					run.player.enqueue(samples(frame.pcm), plan.sampleRate);
					this.audible(run);
				}
				next++;
			}
		} catch (error) {
			if (run !== this.current) return;
			const { kind, passing } = failureOf(error);
			failure = kind;
			if (plan !== void 0 && passing) this.kept = {
				target: run.target,
				plan,
				next
			};
		}
		run.closing = true;
		await this.playedDownTo(run, 0);
		if (run !== this.current) return;
		this.release(run);
		this.state.set({
			...this.state.getSnapshot(),
			reading: null,
			notice: failure === void 0 ? null : {
				...run.target,
				seq: ++this.notices,
				kind: failure
			}
		});
	}
	async playedDownTo(run, ms) {
		for (;;) {
			const excess = run.player.bufferedSeconds() * 1e3 - ms;
			if (run !== this.current || excess <= 0) return;
			await new Promise((resolve) => {
				const wake = () => {
					clearTimeout(timer);
					run.abort.signal.removeEventListener("abort", wake);
					resolve();
				};
				const timer = setTimeout(wake, excess + SLACK_MS);
				run.abort.signal.addEventListener("abort", wake, { once: true });
			});
		}
	}
	audible(run) {
		this.phase(run, "playing");
		clearTimeout(run.drain);
		const check = () => {
			if (run !== this.current || run.closing === true) return;
			const left = run.player.bufferedSeconds() * 1e3;
			if (left <= 0) this.phase(run, "loading");
			else run.drain = setTimeout(check, left + SLACK_MS);
		};
		run.drain = setTimeout(check, run.player.bufferedSeconds() * 1e3 + SLACK_MS);
	}
	phase(run, phase) {
		const state = this.state.getSnapshot();
		if (state.reading?.phase !== phase) this.state.set({
			...state,
			reading: {
				...run.target,
				phase
			}
		});
	}
};

const READ_ALOUD_MODULE = "@deepseek-ai/dsh-client-ui-read-aloud";
const BUNDLE = "@deepseek-ai/dsh-read-aloud-bundle";
const ACTIONS = "conversation.chat.assistant-actions";
const OVERLAY = "conversation.input.overlay";
const SETTINGS = "plugins.bundle.config";
const isFunction = (value) => typeof value === "function";
function topicShadow(Original, topic, face, own) {
	return function TopicReadAloud(props) {
		const view = (0, react.useContext)(topic);
		if (view === null || view.topicId !== props.sessionId) return (0, react.createElement)(Original, props);
		if (!face.every((name) => isFunction(props[name]))) return null;
		const values = own(view.topicId), replaced = {};
		for (const name of face) if (name in values) replaced[name] = values[name];
		return (0, react.createElement)(Original, {
			...props,
			...replaced,
			key: "citer-topic"
		});
	};
}
function registerReadAloud(slots, ports, topic) {
	const reader = new TopicReader({
		...ports,
		createPlayer: () => createPcmPlayer(),
		speaking: (on) => {
			if (on) require_voice.claimVoice(reader, () => {
				reader.stop();
			});
			else require_voice.releaseVoice(reader);
		}
	});
	const verbs = /* @__PURE__ */ new Map();
	const of = (topicId) => {
		let found = verbs.get(topicId);
		if (found === void 0) {
			found = {
				useReader: reader.use,
				toggle: (messageId) => {
					reader.toggle({
						sessionId: topicId,
						messageId
					});
				},
				leave: () => {
					reader.leave(topicId);
				},
				dismissNotice: (seq) => {
					reader.dismissNotice(seq);
				}
			};
			verbs.set(topicId, found);
		}
		return found;
	};
	let action, notice;
	const outside = () => {
		if (action === void 0 || notice === void 0) {
			require_voice.setOutsideVoice(void 0);
			reader.dispose();
			return;
		}
		const verbsOf = (entry, ...args) => entry.inject(...args);
		const store = verbsOf(action, "").hooks?.reader;
		if (typeof store?.getSnapshot !== "function" || typeof store.subscribe !== "function") {
			require_voice.setOutsideVoice(void 0);
			return;
		}
		const noticeOf = notice;
		require_voice.setOutsideVoice({
			silence() {
				const { reading, sample } = store.getSnapshot();
				const sessionId = reading?.sessionId;
				if (typeof sessionId === "string") verbsOf(noticeOf, sessionId).leave?.();
				const settings = slots.entries(SETTINGS).find((entry) => entry.options.key === BUNDLE && entry.module === "@deepseek-ai/dsh-client-ui-read-aloud" && shadowable(entry));
				if (sample != null && settings !== void 0) verbsOf(settings).stopSample?.();
			},
			follow: (started) => store.subscribe(() => {
				const { reading, sample } = store.getSnapshot();
				if (reading != null || sample != null) started();
			})
		});
	};
	shadowEntry(slots, ACTIONS, (entry) => entry.module === "@deepseek-ai/dsh-client-ui-read-aloud" && entry.options.id === "read-aloud", (source) => topicShadow(source.component, topic, [
		"useReader",
		"useReadAloudStatus",
		"toggle"
	], of), (source) => {
		action = source;
		outside();
	});
	shadowEntry(slots, OVERLAY, (entry) => entry.module === "@deepseek-ai/dsh-client-ui-read-aloud" && entry.options.id === "read-aloud-notice", (source) => topicShadow(source.component, topic, [
		"useReader",
		"leave",
		"dismissNotice"
	], of), (source) => {
		notice = source;
		outside();
	});
}

var home_page_module_css_default = {
	"draft": "_3TrgJG_draft",
	"empty": "_3TrgJG_empty",
	"excerpt": "_3TrgJG_excerpt",
	"frame": "_3TrgJG_frame",
	"header": "_3TrgJG_header",
	"list": "_3TrgJG_list",
	"page": "_3TrgJG_page",
	"pending": "_3TrgJG_pending",
	"renaming": "_3TrgJG_renaming",
	"row": "_3TrgJG_row",
	"rowMain": "_3TrgJG_rowMain",
	"rowTitle": "_3TrgJG_rowTitle",
	"status": "_3TrgJG_status",
	"usage": "_3TrgJG_usage"
};

function RenameField({ topic, rename, setRenaming, t }) {
	const [value, setValue] = (0, react.useState)(topic.title);
	const commit = () => {
		setRenaming(void 0);
		const title = value.trim();
		if (title !== "" && title !== topic.title) rename(topic.topicId, title);
	};
	const keys = (event) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") commit();
		else if (event.key === "Escape") {
			event.stopPropagation();
			setRenaming(void 0);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
		className: home_page_module_css_default.renaming,
		"aria-label": t("home.renameLabel"),
		value,
		maxLength: 200,
		autoFocus: true,
		onChange: (event) => {
			setValue(event.target.value);
		},
		onKeyDown: keys,
		onBlur: commit
	});
}
function DeletionRow({ topic, retryDeletion, t }) {
	const [busy, setBusy] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: home_page_module_css_default.row,
		"data-citeciter-topic-row": topic.topicId,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.pending,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: home_page_module_css_default.rowTitle,
				children: topic.title.trim() || t("topic.untitled")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("home.deletionPending") })]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			disabled: busy,
			onClick: () => {
				setBusy(true);
				retryDeletion(topic.topicId).finally(() => {
					setBusy(false);
				});
			},
			children: t("home.retry")
		})]
	});
}
function TopicRow(props) {
	const { topic, sessionId, portal, useContextMenu, renderFactorySlot, openTopic, t } = props;
	const { getTriggerProps } = useContextMenu();
	const title = topic.title.trim() || t("topic.untitled");
	const target = {
		kind: "citeciterTopic",
		value: {
			topicId: topic.topicId,
			sourceId: sessionId,
			title: topic.title,
			archived: topic.archived,
			surface: "home"
		}
	};
	const excerpt = props.draft || topic.quote?.excerpt || topic.document?.title;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: home_page_module_css_default.row,
		"data-citeciter-topic-row": topic.topicId,
		children: [
			props.renaming === topic.topicId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RenameField, { ...props }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: home_page_module_css_default.rowMain,
				...getTriggerProps(target),
				onClick: () => {
					openTopic(topic.topicId);
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: home_page_module_css_default.rowTitle,
						children: [props.draft !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: home_page_module_css_default.draft,
							children: t("home.draft")
						}), title]
					}),
					excerpt !== void 0 && excerpt !== title && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: home_page_module_css_default.excerpt,
						children: excerpt
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_topic_tab.Activity, {
						row: topic,
						t
					})
				]
			}),
			topic.lecture !== void 0 && topic.lecture.beats > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
				portal,
				label: t("menu.board"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BoardIcon, {}),
				onClick: () => {
					props.openBoard(topic.topicId);
				}
			}),
			renderFactorySlot("contextMenu.button", {
				target,
				label: t("home.more", { title }),
				size: "row"
			})
		]
	});
}
function HomePage(props) {
	const { t, archived, query, HomeCard, profile } = props;
	const [renaming, setRenaming] = (0, react.useState)();
	const request = props.useRenameRequest((value) => value);
	const previous = (0, react.useRef)(request);
	(0, react.useEffect)(() => {
		if (request !== null && request !== previous.current) setRenaming(request.topicId);
		previous.current = request;
	}, [request]);
	const snapshot = props.useTopics((value) => value);
	const markers = (0, react.useSyncExternalStore)(props.drafts.state.subscribe, props.drafts.state.getSnapshot);
	const { tab } = props.useTabInfo();
	const own = require_topic_tab.besideConversation(snapshot.topics.topics);
	const topics = require_topic_tab.matchingTopics(own, archived, query);
	const usage = require_topic_tab.catalogTokens(own);
	const portal = props.useDocumentPortal();
	const content = () => {
		if (snapshot.failure !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			role: "alert",
			children: t("home.failed", { message: snapshot.failure })
		});
		if (!snapshot.topics.loaded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			children: t("home.loading")
		});
		if (topics.length !== 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: home_page_module_css_default.list,
			"aria-label": t(archived ? "home.archivedTab" : "home.active"),
			children: topics.map((topic) => topic.deletionPending ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DeletionRow, {
				topic,
				retryDeletion: props.retryDeletion,
				t
			}, topic.topicId) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicRow, {
				...props,
				topic,
				portal,
				draft: topic.turns === 0 && !topic.archived ? markers.get(topic.topicId) ?? void 0 : void 0,
				renaming,
				setRenaming
			}, topic.topicId))
		});
		if (query.trim() !== "") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.status,
			children: [
				t("home.noMatches"),
				" ",
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => {
						props.setQuery("");
					},
					children: t("home.clear")
				})
			]
		});
		if (archived) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			children: t("home.emptyArchived")
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.empty,
			"data-citeciter-empty": "",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.CiterIcon, { size: 28 }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("home.emptyTitle") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("home.empty") })
			]
		});
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: home_page_module_css_default.frame,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.page,
			"data-citeciter-home": "",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: home_page_module_css_default.header,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("home.active") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
							onClick: props.openLibrary,
							children: t("home.library")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							variant: "primary",
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
							onClick: props.newTopic,
							children: t("home.new")
						})
					]
				}),
				usage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: home_page_module_css_default.usage,
					children: t(usage.partial ? "home.knownTokens" : "home.totalTokens", { count: usage.total.toLocaleString() })
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_topic_tab.WorkspaceFocus, {
					profile,
					t,
					visible: tab.visible,
					landing: "list"
				}),
				HomeCard !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HomeCard, { sourceId: props.sessionId }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_topic_tab.TopicFilter, { ...props }),
				content()
			]
		})
	});
}

function TopicDialogBody({ dialog, useDocumentPortal, close, rename, remove, t }) {
	const portal = useDocumentPortal();
	const [title, setTitle] = (0, react.useState)(dialog.topic.title);
	const [busy, setBusy] = (0, react.useState)(false);
	const run = (work) => {
		setBusy(true);
		work().then((done) => {
			if (done) close();
			else setBusy(false);
		});
	};
	if (dialog.kind === "rename") {
		const submit = () => {
			const next = title.trim();
			if (next === "" || next === dialog.topic.title) {
				close();
				return;
			}
			run(() => rename(dialog.topic.topicId, next));
		};
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Dialog, {
			open: true,
			title: t("dialog.renameTitle"),
			closeLabel: t("dialog.close"),
			onClose: close,
			portal,
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "outline",
				onClick: close,
				children: t("dialog.cancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				disabled: busy || title.trim() === "",
				onClick: submit,
				children: t("dialog.renameConfirm")
			})] }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
				"data-dialog-autofocus": "",
				"aria-label": t("home.renameLabel"),
				value: title,
				maxLength: 200,
				onChange: (event) => {
					setTitle(event.target.value);
				},
				onKeyDown: (event) => {
					if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
				}
			})
		});
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_controls.Dialog, {
		open: true,
		title: t("dialog.deleteTitle"),
		closeLabel: t("dialog.close"),
		onClose: close,
		portal,
		footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			"data-dialog-autofocus": "",
			onClick: close,
			children: t("dialog.cancel")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "danger",
			disabled: busy,
			onClick: () => {
				run(() => remove(dialog.topic));
			},
			children: t("dialog.deleteConfirm")
		})] }),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.deleteBody") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.deleteId", { id: dialog.topic.topicId }) })]
	});
}

const en = {
	...require_choices.choiceEn,
	"home.loading": "Loading Topics…",
	"home.empty": "Select text in the conversation and choose “Ask Citer”, or start a Topic to ask in your own words.",
	"home.emptyTitle": "No Topics yet",
	"home.search": "Search titles and quotes",
	"home.clear": "Clear search",
	"home.noMatches": "No matching Topics.",
	"home.emptyArchived": "No archived Topics.",
	"home.failed": "Topics could not be loaded: {message}",
	"home.active": "Topics",
	"home.totalTokens": "All Topics · {count} tokens",
	"home.knownTokens": "Known usage · {count} tokens (some Topics have no count yet)",
	"home.archivedTab": "Archived",
	"home.new": "New Topic",
	"home.more": "More actions for {title}",
	"home.running": "Running",
	"home.attention": "Needs attention",
	"home.chooseModel": "Choose a model",
	"home.renameLabel": "Topic title",
	"time.now": "just now",
	"time.minutes": "{count} min ago",
	"time.hours": "{count} h ago",
	"time.days": "{count} d ago",
	"topic.back": "Back to Topics",
	"topic.switch": "Switch Topic",
	"topic.turns": "{count} turns",
	"topic.oneTurn": "1 turn",
	"topic.started": "Started {time}",
	"topic.duration": "Duration {time}",
	"topic.source": "From “{title}”",
	"topic.document": "Open “{title}” beside this Topic",
	"topic.main": "Main conversation",
	"changes.draft": "Explain the changes in this Topic using the saved code.",
	"home.draft": "Draft",
	"home.deletionPending": "Deletion incomplete",
	"home.retry": "Retry",
	"topic.usage": "{count} tokens",
	"topic.purpose": "What would you like to explore?",
	"topic.preparing": "Preparing the lesson. It usually starts in one to three minutes.",
	"topic.preparingOpens": "Preparing the lesson. It usually starts in one to three minutes; the board opens by itself.",
	"topic.filled": "It is in the message box and not sent yet. Edit it or send it as it is.",
	"topic.starter.explain": "Explain the latest answer",
	"topic.starter.board": "Teach it on the blackboard",
	"topic.starter.check": "Find potential problems",
	"topic.starter.quiz": "Quiz me",
	"topic.starter.document": "Find a document and walk me through it",
	"topic.prompt.explain": "Explain the latest answer in the main conversation. Walk me through the reasoning.",
	"topic.prompt.board": "Use the blackboard to walk me through the latest answer in the main conversation.",
	"topic.prompt.check": "Check the latest answer in the main conversation for potential problems, with evidence.",
	"topic.prompt.quiz": "Quiz me on the latest answer in the main conversation, one question at a time.",
	"topic.prompt.document": "Find this document, open it and walk me through it: ",
	"topic.loading": "Opening Topic…",
	"topic.failed": "This Topic could not be opened: {message}",
	"topic.elsewhere": "This Topic is open in another place on this page.",
	"topic.here": "Continue here",
	"topic.dropHere": "Drag to this side to add it to Citer: “{title}”",
	"topic.dropNow": "Release to add it to Citer: “{title}”",
	"menu.boardLabel": "Board",
	"dialog.cancel": "Cancel",
	"dialog.close": "Close",
	"dialog.renameTitle": "Rename Topic",
	"dialog.renameConfirm": "Rename",
	"dialog.deleteTitle": "Delete this Topic?",
	"dialog.deleteBody": "This deletes the Topic’s conversation, board, marks and citations. The main conversation and other Topics stay as they are. This cannot be undone.",
	"dialog.deleteId": "Topic ID: {id}",
	"dialog.deleteConfirm": "Delete",
	"starter.project": "What does this project do?",
	"starter.concept": "Teach a concept on the blackboard",
	"starter.library": "Open a PDF or notes",
	"starter.projectDraft": "What does this project do? Explain its main parts and where to start reading.",
	"starter.conceptDraft": "Use the blackboard to explain this concept: "
};
const zh = {
	...require_choices.choiceZh,
	"home.loading": "正在加载 Topic…",
	"home.empty": "在主对话中选中文字，点“问 Citer”，也可以新建 Topic 直接提问。",
	"home.emptyTitle": "还没有 Topic",
	"home.search": "搜索标题和引用",
	"home.clear": "清除搜索",
	"home.noMatches": "没有找到匹配的 Topic。",
	"home.emptyArchived": "没有已归档的 Topic。",
	"home.failed": "无法加载 Topic：{message}",
	"home.active": "Topic",
	"home.totalTokens": "本对话全部 Topic · {count} token",
	"home.knownTokens": "已统计 {count} token，部分 Topic 暂无用量",
	"home.archivedTab": "已归档",
	"home.new": "新 Topic",
	"home.more": "“{title}”的更多操作",
	"home.running": "运行中",
	"home.attention": "需要你处理",
	"home.chooseModel": "需选择模型",
	"home.renameLabel": "Topic 标题",
	"time.now": "刚刚",
	"time.minutes": "{count} 分钟前",
	"time.hours": "{count} 小时前",
	"time.days": "{count} 天前",
	"topic.back": "返回 Topic 列表",
	"topic.switch": "切换 Topic",
	"topic.turns": "{count} 轮",
	"topic.oneTurn": "1 轮",
	"topic.started": "{time}开始",
	"topic.duration": "时长 {time}",
	"topic.source": "来自「{title}」",
	"topic.document": "在旁边打开「{title}」",
	"topic.main": "主对话",
	"changes.draft": "请用这个 Topic 保存的代码讲讲这次改动。",
	"home.draft": "草稿",
	"home.deletionPending": "删除未完成",
	"home.retry": "重试",
	"topic.usage": "{count} token",
	"topic.purpose": "想深入了解哪一点？",
	"topic.preparing": "正在备课，一般一到三分钟后开讲。",
	"topic.preparingOpens": "正在备课，一般一到三分钟后开讲，黑板会自己打开。",
	"topic.filled": "已填进输入框，还没发送。可以先改再发。",
	"topic.starter.explain": "解释最近一轮回答",
	"topic.starter.board": "用黑板讲一遍",
	"topic.starter.check": "找出可能的问题",
	"topic.starter.quiz": "考考我",
	"topic.starter.document": "找一份文档，打开来讲",
	"topic.prompt.explain": "请解释主对话最近一轮回答，讲清楚其中的推理过程。",
	"topic.prompt.board": "请用黑板把主对话最近一轮回答讲一遍。",
	"topic.prompt.check": "请核对主对话最近一轮回答，找出可能的问题并给出依据。",
	"topic.prompt.quiz": "请围绕主对话最近一轮回答考考我，每次只问一个问题。",
	"topic.prompt.document": "请你找到这份文档，打开讲一讲：",
	"topic.loading": "正在打开 Topic…",
	"topic.failed": "无法打开这个 Topic：{message}",
	"topic.elsewhere": "这个 Topic 正在本页另一处打开。",
	"topic.here": "在这里继续",
	"topic.dropHere": "拖到这一侧，加到 Citer「{title}」",
	"topic.dropNow": "松开，加到 Citer「{title}」",
	"menu.boardLabel": "黑板",
	"dialog.cancel": "取消",
	"dialog.close": "关闭",
	"dialog.renameTitle": "重命名 Topic",
	"dialog.renameConfirm": "重命名",
	"dialog.deleteTitle": "删除这个 Topic？",
	"dialog.deleteBody": "会删除这个 Topic 的对话、黑板、标记和引用。主对话和其他 Topic 不变。删除后不能恢复。",
	"dialog.deleteId": "Topic ID：{id}",
	"dialog.deleteConfirm": "删除",
	"starter.project": "讲讲这个项目是做什么的",
	"starter.concept": "用黑板讲一个概念",
	"starter.library": "打开一份 PDF 或笔记",
	"starter.projectDraft": "请介绍这个项目的用途、主要组成部分，以及从哪里开始阅读。",
	"starter.conceptDraft": "请用黑板讲解这个概念："
};
const dictionaries = {
	en,
	zh
};

function optionActions(form, t) {
	const { value, status, writable } = form.getSnapshot();
	const { followUps, workspaceChanges, questions } = require_values.readSettings(value);
	const disabled = status !== "ready" || !writable;
	const item = (label, field, next, checked) => ({
		id: `citeciter.${field}.${next}`,
		label,
		disabled,
		...checked ? { icon: { key: "citeciter.checked" } } : {},
		failureLabel: t("settings.saveFailed", { message: label }),
		async run() {
			if (!await form.set(field, next)) throw new Error("Citer setting was not saved");
		}
	});
	return [
		item(t("settings.followUps"), "followUps", !followUps, followUps),
		{
			id: "citeciter.questions",
			label: t("settings.questions"),
			disabled,
			children: [
				"focus",
				"often",
				"few",
				"none"
			].map((mode) => item(t(`settings.${mode}`), "questions", mode, mode === questions))
		},
		{
			id: "citeciter.workspaceChanges",
			label: t("settings.workspaceChanges"),
			disabled,
			children: [
				"off",
				"files",
				"diffs"
			].map((mode) => item(t(`settings.${mode}`), "workspaceChanges", mode, mode === workspaceChanges))
		}
	];
}

const record = (value) => typeof value === "object" && value !== null ? value : void 0;
var TopicCalls = class {
	#tools;
	#open = /* @__PURE__ */ new Map();
	#seen;
	constructor(tools) {
		this.#tools = tools;
	}
	get started() {
		return this.#seen !== void 0;
	}
	start(window) {
		if (this.#seen !== void 0) return;
		let seen = 0;
		for (const entry of window.entries) {
			if (entry.type !== "event") continue;
			seen = Math.max(seen, entry.event.seq);
			this.#read(entry.event);
		}
		this.#seen = seen;
	}
	update(window) {
		if (this.#seen === void 0) return [];
		const { change } = window;
		let entries;
		if (change.kind === "append") entries = change.entries ?? [];
		else if (change.kind === "replace") {
			const all = window.entries;
			let from = all.length;
			while (from > 0 && (all[from - 1].type !== "event" || all[from - 1].event.seq > this.#seen)) from -= 1;
			entries = all.slice(from);
		} else return [];
		const out = [];
		for (const entry of entries) {
			if (entry.type !== "event" || entry.event.seq <= this.#seen) continue;
			this.#seen = entry.event.seq;
			const call = this.#read(entry.event);
			if (call !== void 0) out.push(call);
		}
		return out;
	}
	#read(event) {
		const data = record(event.data);
		if (data === void 0) return void 0;
		if (event.type === "tool/call") {
			const { callId, name } = data;
			if (typeof callId !== "string" || typeof name !== "string" || !this.#tools.has(name)) return void 0;
			this.#open.set(callId, name);
			return {
				stage: "call",
				callId,
				name
			};
		}
		if (event.type !== "tool/result") return void 0;
		const message = record(data["message"]);
		const callId = message?.["toolCallId"];
		const name = typeof callId === "string" ? this.#open.get(callId) : void 0;
		if (name === void 0) return void 0;
		this.#open.delete(callId);
		return {
			stage: "result",
			callId,
			name,
			isError: message?.["isError"] === true,
			meta: data["meta"]
		};
	}
};
function citerCallWatch(to) {
	return newCallWatch([
		require_board.BOARD_TOOLS.lecture,
		require_code.CODE_TOOL,
		"citer_open"
	], (topicId, call) => {
		const sourceId = to.list.getSnapshot().byId[topicId]?.parentId;
		if (typeof sourceId !== "string") return;
		if (call.name !== "citer_open") {
			to.board.autoOpen(sourceId, topicId, call.callId);
			return;
		}
		if (call.stage !== "result" || call.isError || !to.shown(topicId)) return;
		const meta = require_reader.readerOpenMetaSchema.safeParse(call.meta);
		if (meta.success) to.reader.openBeside(sourceId, topicId, meta.data, null);
	});
}
function newCallWatch(tools, found) {
	const names = new Set(tools);
	const watched = /* @__PURE__ */ new Map();
	return { watch(topicId, binding) {
		let entry = watched.get(topicId);
		if (entry === void 0) {
			const { session, eventSource } = binding;
			if (eventSource === void 0) return () => {};
			const calls = new TopicCalls(names);
			const check = () => {
				if (!calls.started && session.getSnapshot().openState === "open") calls.start(eventSource.getSnapshot());
			};
			check();
			const stopSession = session.subscribe(check);
			const stopEvents = eventSource.subscribe(() => {
				if (!calls.started) {
					check();
					return;
				}
				for (const call of calls.update(eventSource.getSnapshot())) found(topicId, call);
			});
			entry = {
				leases: 0,
				stop: () => {
					stopSession();
					stopEvents();
				}
			};
			watched.set(topicId, entry);
		}
		const held = entry;
		held.leases += 1;
		let released = false;
		return () => {
			if (released) return;
			released = true;
			held.leases -= 1;
			if (held.leases > 0 || watched.get(topicId) !== held) return;
			watched.delete(topicId);
			held.stop();
		};
	} };
}

function registerShadows(slots, remote) {
	registerReasoning(slots, async (topicId, { text, provider, targetLanguage, sourceLanguage }, signal) => {
		const result = await remote.translateReasoning({
			topicId,
			text,
			targetLanguage,
			...provider === void 0 ? {} : { provider },
			...sourceLanguage === void 0 ? {} : { sourceLanguage }
		}, signal);
		if (!result.ok) throw result.error;
		return result.value.text;
	}, require_topic_tab.TopicContext);
	registerReadAloud(slots, {
		plan: async (target, signal) => {
			const result = await remote.readAloudPlan(target, signal);
			if (!result.ok) throw result.error;
			return result.value;
		},
		synthesize: (request, signal) => remote.readAloudSynthesize(request, signal)
	}, require_topic_tab.TopicContext);
}
function HomeTab(props) {
	const topicId = props.useSelection((value) => value);
	const { tab } = props.useTabInfo();
	const saved = props.useStore((state) => state.tab === tab.id && typeof state.topic === "string" ? state.topic : null);
	const { topics: catalog, failure } = props.useTopics((snapshot) => snapshot);
	const [resuming, setResuming] = (0, react.useState)(topicId === void 0 && saved !== null);
	const { actions, restoreTopic } = props;
	(0, react.useEffect)(() => {
		if (resuming) {
			if (!catalog.loaded && failure === void 0 && topicId === void 0) return;
			setResuming(false);
			if (topicId === void 0 && saved !== null && catalog.topics.some((row) => row.topicId === saved && !row.deletionPending)) {
				restoreTopic(saved);
				return;
			}
		}
		if ((topicId ?? null) !== saved) actions.remember(tab.id, topicId ?? null);
	}, [
		actions,
		catalog,
		failure,
		resuming,
		saved,
		restoreTopic,
		tab.id,
		topicId
	]);
	const [query, setQuery] = (0, react.useState)("");
	const [archived, setArchived] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(props.MigrationLifetime, {
		sourceId: props.sessionId,
		signal: tab.signal
	}), topicId !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_topic_tab.TopicPanel, {
		...props,
		topicId,
		separate: false,
		children: props.renderSlot("citeciter.workspace.conversation", {})
	}, topicId) : resuming ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		"aria-busy": "true",
		style: { height: 40 }
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HomePage, {
		...props,
		query,
		setQuery,
		archived,
		setArchived
	})] });
}

exports.FollowUps = require_topic_tab.FollowUps;
exports.HomeTab = HomeTab;
exports.TopicConversation = require_topic_tab.TopicConversation;
exports.TopicDialogBody = TopicDialogBody;
exports.TopicTab = require_topic_tab.TopicTab;
exports.citerCallWatch = citerCallWatch;
exports.dictionaries = dictionaries;
exports.optionActions = optionActions;
exports.registerDock = require_topic_tab.registerDock;
exports.registerShadows = registerShadows;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/home/home-page.module.css": { text: (context) => `._3TrgJG_frame{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);width:100%;height:100%;min-height:0;overflow:auto;container-type:inline-size}._3TrgJG_page{box-sizing:border-box;max-width:760px;min-height:100%;color:var(--dsw-alias-label-primary);flex-direction:column;gap:16px;margin:0 auto;padding:20px;font-size:14px;display:flex}._3TrgJG_header{align-items:center;gap:4px;display:flex}._3TrgJG_header h2{flex:1;margin:0;font-size:18px;font-weight:500;line-height:28px}._3TrgJG_usage{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;margin-top:-8px;font-size:12px;line-height:18px}._3TrgJG_status{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}._3TrgJG_list{flex-direction:column;gap:2px;margin:-8px -8px 0;padding:0;list-style:none;display:flex}._3TrgJG_row{border-radius:var(--dsw-radius-sm);align-items:center;gap:12px;min-width:0;padding-right:12px;display:flex}._3TrgJG_row:focus-within{background:var(--dsw-alias-interactive-bg-hover)}@media (hover:hover){._3TrgJG_row:hover{background:var(--dsw-alias-interactive-bg-hover)}}._3TrgJG_rowMain{border-radius:var(--dsw-radius-md);min-width:0;color:inherit;font:inherit;text-align:start;cursor:pointer;background:0 0;border:0;flex-direction:column;flex:1;gap:3px;padding:10px 0 10px 8px;display:flex}._3TrgJG_rowMain:focus-visible{outline-offset:-2px}._3TrgJG_pending{flex-direction:column;flex:1;gap:3px;min-width:0;padding:10px 0 10px 8px;display:flex}._3TrgJG_pending>span:last-child{color:var(--dsw-alias-state-warn-primary);font-size:12px;line-height:18px}._3TrgJG_rowTitle,._3TrgJG_excerpt{text-overflow:ellipsis;white-space:nowrap;min-width:0;line-height:20px;overflow:hidden}._3TrgJG_rowTitle{font-size:14px;font-weight:500}._3TrgJG_draft{color:var(--dsw-alias-state-business-primary);margin-right:8px;font-size:12px}._3TrgJG_excerpt{border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(20px + var(--dsh-content-font-delta,0px));padding-left:8px}._3TrgJG_renaming{flex:1;margin:8px}._3TrgJG_empty{text-align:center;flex-direction:column;flex:1;justify-content:center;align-items:center;gap:8px;padding:24px 0 15%;display:flex}._3TrgJG_empty h3{margin:4px 0 0;font-size:15px;font-weight:500;line-height:22px}._3TrgJG_empty p{max-width:280px;color:var(--dsw-alias-label-secondary);text-wrap:balance;margin:0;font-size:13px;line-height:20px}@container (width<=400px){._3TrgJG_page{gap:12px;padding:16px 12px}}@container (width<=270px){._3TrgJG_header{flex-wrap:wrap}._3TrgJG_header h2{flex-basis:100%;font-size:16px}._3TrgJG_header button{padding-inline:6px}}` },
} }) });
