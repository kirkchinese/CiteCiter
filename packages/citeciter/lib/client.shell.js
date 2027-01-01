window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shell.js", deps: ["./client.workspace-reader-src-search.js","./client.client-locale-loader.js","./client.client-streams.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-new-id.js","./client.client-home-focus.js","./client.client-topic-icons.js","./client.client-page-places.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_reader = require('./client.workspace-reader-src-search.js');
const require_profile = require('./client.client-locale-loader.js');
const require_streams = require('./client.client-streams.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_new_id = require('./client.client-new-id.js');
const require_topic_tab = require('./client.client-home-focus.js');
const require_icons$1 = require('./client.client-topic-icons.js');
const require_places = require('./client.client-page-places.js');
let react = require("react");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

const en = {
	"page.back": "Back to chat",
	"page.backTitle": "Back to {title}",
	"page.crumbs": "Where you are",
	"page.profile": "My profile",
	"page.profileNote": "Before each explanation Citer sends the model a few related points, so it knows what you know.",
	"page.from": "From “{title}”",
	"page.fromTitle": "Open the conversation “{title}”",
	"page.stage": "Show",
	"page.document": "Document",
	"page.board": "Board",
	"page.code": "Code",
	"page.conversation": "Conversation",
	"page.fold": "Fold the conversation",
	"page.unfold": "Show the conversation",
	"page.unread": "New answer",
	"page.openDocument": "Open a document",
	"page.emptyStage": "This Topic has no document or board yet. Ask in the conversation, or open a document.",
	"page.gone": "This Topic is no longer there.",
	"page.loading": "Loading…",
	"page.failed": "The page could not load: {message}",
	"page.retry": "Try again",
	"page.noConversation": "Start a session on the left first; a Topic takes its folder and model.",
	"page.stillLoading": "DSH did not answer in time. Try again in a few seconds.",
	"page.noSession": "DSH could not start a session for it: {message}",
	"page.notSent": "It is in the message box and not sent yet.",
	"page.chooseModel": "Choose a model below the message box, then send.",
	"page.importFailed": "This file cannot be read: {message}",
	"page.chips": "Next steps with this document",
	"page.chip.this": "Explain page {n}",
	"page.chip.thisPrompt": "Explain page {n}.",
	"page.chip.next": "Go on with page {n}",
	"page.chip.nextPrompt": "Go on with page {n}.",
	"page.chip.marks": "Mark pages {a}–{b}",
	"page.chip.marksOne": "Mark page {a}",
	"page.chip.marksPrompt": "Mark what matters on pages {a}–{b}.",
	"page.chip.marksOnePrompt": "Mark what matters on page {a}.",
	"page.chip.code": "Compare with the code",
	"page.chip.codePrompt": "Compare page {n} with the code."
};
const zh = {
	"page.back": "返回对话",
	"page.backTitle": "回到「{title}」",
	"page.crumbs": "当前位置",
	"page.profile": "我的档案",
	"page.profileNote": "讲解前会挑几条相关的发给模型，让它知道你会什么",
	"page.from": "来自对话「{title}」",
	"page.fromTitle": "打开对话「{title}」",
	"page.stage": "显示",
	"page.document": "文档",
	"page.board": "黑板",
	"page.code": "代码",
	"page.conversation": "对话",
	"page.fold": "收起对话",
	"page.unfold": "展开对话",
	"page.unread": "有新回答",
	"page.openDocument": "打开文档",
	"page.emptyStage": "这个 Topic 还没有文档或黑板。在对话里问，或者打开一篇文档。",
	"page.gone": "这个 Topic 已经不在了。",
	"page.loading": "正在加载…",
	"page.failed": "页面没能加载：{message}",
	"page.retry": "重试",
	"page.noConversation": "先在左边新建一个会话，Topic 要用它的文件夹和模型。",
	"page.stillLoading": "DSH 还没准备好，过几秒再试一次。",
	"page.noSession": "DSH 没能新建会话：{message}",
	"page.notSent": "已填进输入框，还没发送。",
	"page.chooseModel": "先在输入框下面选一个模型，再发送。",
	"page.importFailed": "这个文件读不了：{message}",
	"page.chips": "这篇文档接下来可以",
	"page.chip.this": "讲讲第 {n} 页",
	"page.chip.thisPrompt": "讲讲第 {n} 页。",
	"page.chip.next": "接着讲第 {n} 页",
	"page.chip.nextPrompt": "接着讲第 {n} 页。",
	"page.chip.marks": "标出 {a}–{b} 页重点",
	"page.chip.marksOne": "标出第 {a} 页重点",
	"page.chip.marksPrompt": "标出第 {a}–{b} 页的重点。",
	"page.chip.marksOnePrompt": "标出第 {a} 页的重点。",
	"page.chip.code": "和代码对照",
	"page.chip.codePrompt": "把第 {n} 页和代码对照一下。"
};
const dictionaries = {
	en,
	zh
};

async function base64(blob) {
	const data = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
	return btoa(binary);
}
function navigation(deps, t, origin, seat) {
	const { ctx, store, controller } = deps;
	const remote = ctx.remote.citeciter;
	const failed = (error) => {
		controller.notify(t("notice.actionFailed", { message: require_streams.failureReason(t, error) }));
	};
	const toast = (text) => {
		controller.notify(text);
	};
	const beside = async (sourceId, say = toast) => {
		const named = sourceId ?? origin();
		if (named) return { sourceId: named };
		try {
			const found = await seat();
			if ("id" in found) return {
				sourceId: found.id,
				standalone: true
			};
			say(t(found.missing === "loading" ? "page.stillLoading" : "page.noConversation"));
		} catch (error) {
			say(t("page.noSession", { message: require_streams.failureReason(t, error) }));
		}
	};
	const prepared = async (input) => {
		try {
			const result = await remote.prepare(input);
			if (result.ok) return result.value.topicId;
			failed(result.error);
		} catch (error) {
			failed(error);
		}
	};
	const show = (sourceId, topicId, extra) => {
		store.go({
			kind: "topic",
			sourceId,
			topicId,
			...extra
		});
		controller.openTopic(sourceId, topicId);
	};
	const pending = /* @__PURE__ */ new Map();
	const compose = (request, say) => {
		const { sourceId } = request;
		const key = JSON.stringify([
			sourceId,
			request.standalone,
			request.prompt,
			request.quote
		]);
		const running = pending.get(key);
		if (running !== void 0) return running;
		const { view: before } = store.getSnapshot();
		const run = controller.compose(request, say).then((topicId) => {
			const { view } = store.getSnapshot();
			if (topicId === void 0 && view !== before && view.kind === "topic" && view.sourceId === sourceId) store.go(before);
			return topicId;
		}).finally(() => {
			pending.delete(key);
		});
		pending.set(key, run);
		return run;
	};
	const nav = {
		navigate: (view) => {
			store.go(view);
		},
		openTopic: (sourceId, topicId, stage) => {
			show(sourceId, topicId, { stage });
		},
		async openDocument(sourceId, document, options) {
			const place = options.topicId === void 0 ? await beside(sourceId) : { sourceId };
			const topicId = options.topicId ?? (place && await prepared({
				...place,
				target: "active",
				document: {
					...document,
					title: options.title
				}
			}));
			if (place === void 0 || topicId === void 0) return;
			show(place.sourceId, topicId, {
				stage: "document",
				document
			});
			if (options.page !== void 0) store.ask({
				sourceId: place.sourceId,
				topicId,
				stage: "document",
				document,
				hint: { page: options.page }
			});
		},
		async importDocument(sourceId, file) {
			const format = require_reader.readerFormat(file.name);
			if (!format) {
				controller.notify(t("page.importFailed", { message: file.name }));
				return false;
			}
			let uploadId;
			try {
				const call = async (result) => {
					const settled = await result;
					if (!settled.ok) throw settled.error;
					return settled.value;
				};
				let state = await call(remote.importBegin({
					requestId: require_new_id.newId(),
					format,
					name: file.name,
					size: file.size
				}));
				uploadId = state.uploadId;
				while (state.nextByte < file.size) {
					const offset = state.nextByte;
					state = await call(remote.importPut({
						uploadId,
						offset,
						base64: await base64(file.slice(offset, offset + state.maxChunk))
					}));
					if (state.nextByte <= offset || state.nextByte > file.size) throw new Error("Invalid upload acknowledgement");
				}
				const edition = await call(remote.importFinish({ uploadId }));
				uploadId = void 0;
				await nav.openDocument(sourceId, {
					documentId: edition.documentId,
					revision: edition.revision
				}, { title: edition.title });
				return true;
			} catch (error) {
				if (uploadId !== void 0) await remote.importCancel({ uploadId }).catch((_disconnected) => void 0);
				controller.notify(t("page.importFailed", { message: require_streams.failureReason(t, error) }));
				return false;
			}
		},
		async prepareDraft(request) {
			const place = await beside(request.sourceId);
			if (place === void 0) return false;
			const title = request.title?.trim().slice(0, 200);
			return await compose({
				...place,
				title: title || void 0,
				prompt: request.prompt,
				quote: request.quote
			}) !== void 0;
		},
		async ask(sourceId, text) {
			let why;
			const say = (reason) => {
				why = reason;
			};
			const place = await beside(sourceId, say);
			const topicId = place && await compose({
				...place,
				prompt: text
			}, say);
			if (topicId === void 0) {
				why ??= t("notice.unavailable");
				if (store.getSnapshot().view.kind !== "home") toast(why);
				return why;
			}
			if (deps.feeds.get(place.sourceId).getSnapshot().topics.topics.find((topic) => topic.topicId === topicId)?.modelSelectionRequired) {
				toast(t("page.chooseModel"));
				return;
			}
			const binding = ctx.sessions.binding(topicId);
			if (binding === void 0) toast(t("page.notSent"));
			else ctx.conversation.input.for(binding.ctx).submit();
		},
		openConversation(sourceId) {
			deps.layout.selectPanel(null);
			ctx.get("uiWorkspace")?.openSession(sourceId);
		},
		back() {
			deps.layout.selectPanel(null);
		}
	};
	return nav;
}

const WAIT_MS = 2e4;
function loaded(deps, workspaces, signal) {
	return new Promise((resolve, reject) => {
		const stops = [];
		const settle = (end) => () => {
			signal.removeEventListener("abort", gaveUp);
			for (const stop of stops.splice(0)) stop();
			end();
		};
		const gaveUp = settle(() => {
			reject(signal.reason);
		});
		const ready = settle(resolve);
		const check = () => {
			if (deps.sessions.getSnapshot().phase !== "pending" && workspaces.list.getSnapshot().phase !== "pending") ready();
		};
		signal.addEventListener("abort", gaveUp, { once: true });
		stops.push(deps.sessions.subscribe(check), workspaces.list.subscribe(check));
		check();
	});
}
function within(work, signal) {
	return new Promise((resolve, reject) => {
		const gaveUp = () => {
			reject(signal.reason);
		};
		signal.addEventListener("abort", gaveUp, { once: true });
		work.then(resolve, reject).finally(() => {
			signal.removeEventListener("abort", gaveUp);
		});
	});
}
function createSeat(deps, waitMs = WAIT_MS) {
	let running;
	const make = async () => {
		const workspaces = deps.workspaces(), navigation = deps.navigation();
		if (workspaces === void 0 || navigation === void 0) return { missing: "folder" };
		const wait = new AbortController(), { signal } = wait;
		const timer = setTimeout(() => {
			wait.abort();
		}, waitMs);
		try {
			await loaded(deps, workspaces, signal);
			const found = deps.find();
			if (found !== void 0) return { id: found };
			const target = [...workspaces.list.getSnapshot().items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? await within(workspaces.initializeDefault(signal), signal);
			return target === void 0 ? { missing: "folder" } : { id: await within(navigation.connectWorkspace(target.workspaceId), signal) };
		} catch (error) {
			if (signal.aborted) return { missing: "loading" };
			throw error;
		} finally {
			clearTimeout(timer);
		}
	};
	return () => {
		const found = deps.find();
		if (found !== void 0) return Promise.resolve({ id: found });
		return running ??= make().finally(() => {
			running = void 0;
		});
	};
}

const KEY = "citeciter.page";
const HOME = { kind: "home" };
function readView(raw) {
	let value;
	try {
		value = JSON.parse(raw ?? "null");
	} catch (_corrupt) {
		return HOME;
	}
	if (typeof value !== "object" || value === null) return HOME;
	const v = value;
	if (v.kind === "profile") return { kind: "profile" };
	if (v.kind !== "topic" || typeof v.sourceId !== "string" || typeof v.topicId !== "string") return HOME;
	const stage = v.stage === "document" || v.stage === "board" || v.stage === "code" ? v.stage : void 0;
	const d = v.document;
	const document = typeof d?.documentId === "string" && typeof d.revision === "string" ? {
		documentId: d.documentId,
		revision: d.revision
	} : void 0;
	return {
		kind: "topic",
		sourceId: v.sourceId,
		topicId: v.topicId,
		stage,
		document
	};
}
function createPageStore(storage) {
	let read;
	try {
		read = storage?.getItem(KEY);
	} catch (_blocked) {
		read = void 0;
	}
	let place = {
		view: readView(read),
		request: void 0,
		talk: 0
	};
	let seq = 0;
	const listeners = /* @__PURE__ */ new Set();
	const set = (next) => {
		place = {
			...place,
			...next
		};
		for (const listener of [...listeners]) listener();
	};
	return {
		getSnapshot: () => place,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		go(view) {
			try {
				storage?.setItem(KEY, JSON.stringify(view));
			} catch (_full) {}
			set({ view });
		},
		ask(request) {
			set({ request: {
				...request,
				seq: ++seq
			} });
		},
		talk() {
			set({ talk: place.talk + 1 });
		}
	};
}
function wantedView(current, want) {
	const same = current.kind === "topic" && current.sourceId === want.sourceId ? current : void 0;
	const topicId = want.topicId ?? (want.stage !== void 0 ? same?.topicId : void 0);
	if (topicId === void 0) return want.stage === void 0 ? { kind: "home" } : void 0;
	if (want.stage === void 0) return same?.topicId === topicId ? void 0 : {
		kind: "topic",
		sourceId: want.sourceId,
		topicId
	};
	const document = want.document ?? (same?.topicId === topicId ? same.document : void 0);
	return {
		kind: "topic",
		sourceId: want.sourceId,
		topicId,
		stage: want.stage,
		document
	};
}

function boardStage(ctx, parts, host, loading) {
	const Body = (0, react.lazy)(async () => {
		const page = await require.async("./client.board-page.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.workspace-lecture-engine-src-version.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.client-streams.js","./client.client-voice.js","./client.workspace-lecture-engine-src-player-feed.js"] }).then((n) => n.board_page_exports);
		const t = parts.register(page.dictionaries);
		host.registerCode(page.codeDictionaries);
		const tCode = ctx.locale.bind("citeciterCode");
		return { default: (props) => {
			const settings = (0, react.useSyncExternalStore)(parts.settings.subscribe, parts.settings.getSnapshot);
			const request = (0, react.useSyncExternalStore)(parts.playRequests.subscribe, () => parts.playRequests.getSnapshot()[props.topicId]);
			return /* @__PURE__ */ (0, react.createElement)(page.default, {
				...props,
				key: props.topicId,
				t,
				tCode,
				SaveNote: parts.SaveNote,
				topicTitle: parts.title(props.topicId),
				settings,
				playRequest: request,
				client: parts.tab.client,
				scene: parts.tab.scene,
				expand: void 0,
				ask: parts.tab.ask,
				...parts.tab.host
			});
		} };
	});
	return function BoardStage(props) {
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: loading,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Body, { ...props })
		});
	};
}

const SCOPE = "[data-citeciter-page-chat]";
const LIT = "background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent); border-radius: var(--dsw-radius-xs, 4px); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);";
function placeLinks(resolve) {
	const hot = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)(void 0);
	const known = /* @__PURE__ */ new Map();
	const asked = /* @__PURE__ */ new Set();
	let over;
	async function learn(ids) {
		const missing = ids.filter((id) => !known.has(id) && !asked.has(id));
		for (const id of missing) asked.add(id);
		const batches = [];
		for (let i = 0; i < missing.length; i += 10) batches.push(missing.slice(i, i + 10));
		try {
			for (const rows of await Promise.all(batches.map(resolve))) for (const row of rows) known.set(row.citationId, row.anchor);
		} catch (error) {
			for (const id of missing) asked.delete(id);
			throw error;
		}
	}
	const idOf = (target) => target instanceof Element ? require_places.citationIdOf(target.closest("a[href]")?.getAttribute("href") ?? null) : void 0;
	function enter(target) {
		const id = idOf(target);
		if (id === void 0 || id === over) return;
		over = id;
		learn([id]).then(() => {
			const anchor = known.get(id);
			if (over === id && anchor !== void 0) hot.set({
				anchor,
				from: "link",
				opened: false
			});
		}).catch((_unknownCitation) => void 0);
	}
	function leave(target, next) {
		const id = idOf(target);
		if (id === void 0 || idOf(next) === id) return;
		over = void 0;
		if (hot.getSnapshot()?.from === "link") hot.set(void 0);
	}
	return {
		hot,
		known,
		learn,
		report(anchor, opened) {
			if (anchor !== void 0) hot.set({
				anchor,
				from: "reader",
				opened
			});
			else if (hot.getSnapshot()?.from === "reader") hot.set(void 0);
		},
		events: {
			onPointerOver: (event) => {
				enter(event.target);
			},
			onPointerOut: (event) => {
				leave(event.target, event.relatedTarget);
			},
			onFocus: (event) => {
				enter(event.target);
			},
			onBlur: (event) => {
				leave(event.target, event.relatedTarget);
			}
		}
	};
}
function LitLinks({ places, root }) {
	const hot = (0, react.useSyncExternalStore)(places.hot.subscribe, places.hot.getSnapshot);
	const [ids, setIds] = (0, react.useState)([]);
	const present = (0, react.useRef)(void 0);
	(0, react.useEffect)(() => {
		const box = root.current;
		if (box === null) return;
		const observer = new MutationObserver(() => {
			present.current = void 0;
		});
		observer.observe(box, {
			childList: true,
			subtree: true,
			characterData: true
		});
		return () => {
			observer.disconnect();
		};
	}, [root]);
	(0, react.useEffect)(() => {
		const box = root.current;
		if (hot === void 0 || box === null) {
			setIds([]);
			return;
		}
		let live = true;
		const links = present.current ??= [...new Set([...box.querySelectorAll("a[href*=\"cite.invalid\"]")].flatMap((link) => require_places.citationIdOf(link.getAttribute("href")) ?? []))];
		places.learn(links).catch((_unavailable) => void 0).then(() => {
			if (!live) return;
			const lit = links.filter((id) => {
				const anchor = places.known.get(id);
				return anchor !== void 0 && require_places.samePlace(anchor, hot.anchor);
			});
			setIds(lit);
			if (hot.opened && lit[0] !== void 0) box.querySelector(`a[href$="cite.invalid/${lit[0]}" i]`)?.scrollIntoView({ block: "nearest" });
		});
		return () => {
			live = false;
		};
	}, [
		hot,
		places,
		root
	]);
	return ids.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: require_places.linkRule(SCOPE, ids, LIT) }) : null;
}

var page_module_css_default = {
	"bar": "BuG0dW_bar",
	"body": "BuG0dW_body",
	"chat": "BuG0dW_chat",
	"citer-page": "BuG0dW_citer-page",
	"crumb": "BuG0dW_crumb",
	"crumbs": "BuG0dW_crumbs",
	"dot": "BuG0dW_dot",
	"empty": "BuG0dW_empty",
	"fill": "BuG0dW_fill",
	"from": "BuG0dW_from",
	"grow": "BuG0dW_grow",
	"here": "BuG0dW_here",
	"link": "BuG0dW_link",
	"loading": "BuG0dW_loading",
	"menu": "BuG0dW_menu",
	"note": "BuG0dW_note",
	"page": "BuG0dW_page",
	"panes": "BuG0dW_panes",
	"seg": "BuG0dW_seg",
	"sep": "BuG0dW_sep",
	"slot": "BuG0dW_slot",
	"stage": "BuG0dW_stage",
	"strip": "BuG0dW_strip",
	"talk": "BuG0dW_talk",
	"title": "BuG0dW_title",
	"top": "BuG0dW_top",
	"topic": "BuG0dW_topic",
	"view": "BuG0dW_view"
};

function DocumentGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9.3 1.6H4A1.4 1.4 0 0 0 2.6 3v10A1.4 1.4 0 0 0 4 14.4h8a1.4 1.4 0 0 0 1.4-1.4V5.7zM9 2v4h4M5.5 8.5h5m-5 2.7h3.3" }) });
}
function CodeGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m5.6 4.6-3.4 3.4 3.4 3.4M10.4 4.6l3.4 3.4-3.4 3.4" }) });
}
function FoldGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_icons.Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
		x: "2",
		y: "2.6",
		width: "12",
		height: "10.8",
		rx: "1.6"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M10 2.6v10.8" })] });
}
const GLYPHS = {
	document: DocumentGlyph,
	board: require_icons.BoardIcon,
	code: CodeGlyph
};
function hookOf(store) {
	return (select) => select((0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot));
}
function topicView(deps, nav, t) {
	const { store, feeds } = deps;
	const memory = {
		folded: false,
		shown: /* @__PURE__ */ new Map(),
		handled: 0,
		talk: 0
	};
	const loading = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: page_module_css_default.loading,
		role: "status",
		children: t("page.loading")
	});
	const BoardStage = boardStage(deps.ctx, deps.board.parts, deps.host, loading);
	const ReaderBody = (0, react.lazy)(() => deps.reader.stage().then(({ surface, client, t: words, injected: { entry, setTitle, modelGroups, openFile, openTopic, feeds: topics } }) => ({ default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(surface.ReaderStage, {
		...props,
		client,
		t: words,
		entry,
		setTitle,
		modelGroups,
		openFile,
		openTopic,
		feeds: topics
	}) })));
	const ReaderStage = (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: loading,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderBody, { ...props })
	});
	function LitReader({ places, ...props }) {
		const hot = (0, react.useSyncExternalStore)(places.hot.subscribe, places.hot.getSnapshot);
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStage, {
			...props,
			highlight: hot?.from === "link" ? hot.anchor : void 0,
			onPlace: places.report
		});
	}
	const goStage = (view, stage) => {
		store.go({
			...view,
			stage
		});
	};
	function Body(props) {
		const { view, words } = props;
		const { sourceId, topicId } = view;
		const feed = feeds.get(sourceId);
		const row = (0, react.useSyncExternalStore)(feed.subscribe, () => feed.getSnapshot().topics.topics.find((topic) => topic.topicId === topicId));
		const loaded = (0, react.useSyncExternalStore)(feed.subscribe, () => feed.getSnapshot().topics.loaded);
		const [folded, setFolded] = (0, react.useState)(memory.folded);
		const [pane, setPane] = (0, react.useState)("stage");
		const [reading, setReading] = (0, react.useState)();
		const chat = (0, react.useRef)(null);
		const places = (0, react.useMemo)(() => placeLinks(async (ids) => {
			const { client } = await deps.reader.stage();
			return (await client.call("readerCitations", {
				topicId,
				citationIds: ids
			})).citations;
		}), [topicId]);
		const seenAt = (0, react.useRef)(row?.updatedAt ?? 0);
		const fold = (value) => {
			memory.folded = value;
			seenAt.current = row?.updatedAt ?? 0;
			setFolded(value);
		};
		const document = require_places.documentOf(row, view.document);
		const here = document && reading && `${document.documentId} ${reading.page}`;
		const running = row?.running === true;
		const answering = (0, react.useRef)(running);
		const [told, setTold] = (0, react.useState)();
		(0, react.useEffect)(() => {
			if (answering.current && !running) setTold(here);
			answering.current = running;
		}, [running]);
		const stages = require_places.stagesOf(row, view.document);
		const stage = require_places.stageOf(stages, view.stage);
		let shown = memory.shown.get(topicId);
		if (shown === void 0) memory.shown.set(topicId, shown = /* @__PURE__ */ new Set());
		if (stage !== void 0) shown.add(stage);
		const { request } = props;
		(0, react.useEffect)(() => {
			if (request === void 0 || request.seq <= memory.handled) return;
			memory.handled = request.seq;
			const target = request.topicId ?? topicId;
			store.go({
				kind: "topic",
				sourceId: request.sourceId,
				topicId: target,
				stage: request.stage,
				document: request.document ?? (target === topicId ? view.document : void 0)
			});
			setPane("stage");
		}, [
			request,
			topicId,
			view.document
		]);
		const showChat = () => {
			setPane("chat");
			if (folded) fold(false);
		};
		(0, react.useEffect)(() => {
			if (props.talk <= memory.talk) return;
			memory.talk = props.talk;
			showChat();
		}, [props.talk]);
		const asked = request !== void 0 && request.stage === "document" && (request.topicId ?? topicId) === topicId && request.hint !== void 0;
		if (asked && memory.destination?.seq !== request.seq) memory.destination = {
			seq: request.seq,
			topicId,
			...request.hint
		};
		const destination = asked ? memory.destination : void 0;
		const face = (0, react.useMemo)(() => deps.topic(sourceId), [sourceId]);
		const hasAnswer = (0, react.useSyncExternalStore)(deps.ctx.sessions.list.subscribe, () => deps.ctx.sessions.list.getSnapshot().byId[sourceId]?.blank === false) && !row?.standalone;
		const seat = {
			...face,
			useTopics: hookOf(face.hooks.topics),
			useFollowUps: hookOf(face.hooks.followUps),
			useContextView: hookOf(face.hooks.contextView),
			sessionId: sourceId,
			topicId,
			surface: "page",
			visible: props.visible,
			hasAnswer,
			t: words,
			useResource: props.useResource,
			useSessions: props.useSessions,
			useDocumentPortal: props.useDocumentPortal,
			renderFactorySlot: props.renderFactorySlot,
			SessionProvider: props.SessionProvider,
			openTopic: (id) => {
				nav.openTopic(sourceId, id);
			},
			openLibrary: () => {
				nav.navigate({ kind: "home" });
			},
			openBoard: () => {
				goStage(view, row?.code ? "code" : "board");
			},
			back: () => {
				nav.navigate({ kind: "home" });
			},
			jump: (...args) => {
				deps.layout.selectPanel(null);
				return face.jump(...args);
			},
			reader: {
				openDocument: (_source, documentId, revision, anchor, _title, hint) => {
					store.go({
						...view,
						stage: "document",
						document: {
							documentId,
							revision
						}
					});
					store.ask({
						sourceId,
						topicId,
						stage: "document",
						document: {
							documentId,
							revision
						},
						hint: {
							...hint,
							anchor
						}
					});
				},
				openCitation: face.reader.openCitation
			},
			children: props.renderSlot("citeciter.page.conversation", {}),
			chips: stage === "document" && reading !== void 0 && reading.pageCount > 0 ? {
				label: t("page.chips"),
				items: require_places.chipsOf(reading, t, told !== void 0 && told === here && !row?.attention)
			} : void 0,
			frame: (topic, body, capture) => frame(topic, body, capture)
		};
		const unread = folded && (row?.updatedAt ?? 0) > seenAt.current && row?.running !== true;
		const portal = props.useDocumentPortal();
		const switcher = stages.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: page_module_css_default.seg,
			role: "group",
			"aria-label": t("page.stage"),
			children: stages.map((kind) => {
				const Icon = GLYPHS[kind];
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					"aria-pressed": kind === stage,
					"aria-label": t(`page.${kind}`),
					onClick: () => {
						goStage(view, kind);
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(`page.${kind}`) })]
				}, kind);
			})
		});
		function frame(topic, body, capture) {
			const source = topic.source;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Header, {
					t,
					back: props.back,
					backTitle: props.backTitle,
					crumbs: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Crumb, {
							go: () => {
								nav.navigate({ kind: "home" });
							},
							children: "Citer"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: page_module_css_default.title,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_topic_tab.Switcher, { view: topic })
						}),
						!row?.standalone && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: page_module_css_default.from,
							title: t("page.fromTitle", { title: source }),
							onClick: () => {
								nav.openConversation(sourceId);
							},
							children: t("page.from", { title: source })
						})
					] }),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: page_module_css_default.menu,
						children: topic.menu
					})
				}),
				stage !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: page_module_css_default.panes,
					role: "group",
					"aria-label": t("page.stage"),
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": pane === "stage",
						onClick: () => {
							setPane("stage");
						},
						children: t(`page.${stage}`)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": pane === "chat",
						onClick: showChat,
						children: t("page.conversation")
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: page_module_css_default.body,
					"data-stage": stage ?? "none",
					"data-folded": folded,
					"data-pane": stage === void 0 ? "chat" : pane,
					children: [stage !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: page_module_css_default.stage,
						"aria-label": t(`page.${stage}`),
						children: [shown.has("document") && document !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: page_module_css_default.slot,
							hidden: stage !== "document",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LitReader, {
								sourceId,
								topicId,
								document,
								destination,
								places,
								visible: props.visible && stage === "document",
								portal,
								leading: switcher,
								onReading: setReading
							})
						}), (shown.has("board") || shown.has("code")) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: page_module_css_default.slot,
							hidden: stage === "document",
							children: [stages.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: page_module_css_default.bar,
								children: switcher
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: page_module_css_default.fill,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BoardStage, {
									sourceId,
									topicId,
									visible: props.visible && stage !== "document",
									portal,
									classMode: {
										active: folded,
										toggle: () => {
											fold(!folded);
										}
									}
								})
							})]
						})]
					}), folded && stage !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: page_module_css_default.strip,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							portal,
							label: t("page.unfold"),
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FoldGlyph, {}),
							onClick: () => {
								fold(false);
							},
							tooltipSide: "bottom"
						}), unread && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: page_module_css_default.dot,
							role: "status",
							"aria-label": t("page.unread")
						})]
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: page_module_css_default.chat,
						"aria-label": t("page.conversation"),
						"data-citeciter-page-chat": "",
						...capture,
						...places.events,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(LitLinks, {
								places,
								root: chat
							}),
							stage !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: page_module_css_default.bar,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("page.conversation") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
									portal,
									label: t("page.fold"),
									icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FoldGlyph, {}),
									onClick: () => {
										fold(true);
									}
								})]
							}),
							stage === void 0 && loaded && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: page_module_css_default.empty,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("page.emptyStage") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: page_module_css_default.link,
									onClick: () => {
										nav.navigate({ kind: "home" });
									},
									children: t("page.openDocument")
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								ref: chat,
								className: page_module_css_default.talk,
								children: body
							})
						]
					})]
				})
			] });
		}
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_topic_tab.TopicSeat, { ...seat }, topicId);
	}
	const Loaded = (0, react.lazy)(() => deps.topicWords().then((words) => ({ default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Body, {
		...props,
		words
	}, props.view.topicId) })));
	return function TopicView(props) {
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: page_module_css_default.loading,
				role: "status",
				children: t("page.loading")
			}),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Loaded, { ...props })
		});
	};
}

const NONE = [];
function services(deps) {
	const { ctx } = deps;
	let lastList;
	let lastArchived;
	let lastOrigin;
	let rows = {
		used: [],
		unused: void 0
	};
	const workspaces = () => ctx.get("workspaces")?.list.getSnapshot();
	const read = () => {
		const list = ctx.sessions.list.getSnapshot(), archived = workspaces()?.archivedSessionIds ?? NONE, origin = deps.origin();
		if (list !== lastList || archived !== lastArchived || origin !== lastOrigin) {
			lastList = list;
			lastArchived = archived;
			lastOrigin = origin;
			rows = require_places.conversationsOf(list, archived, origin);
		}
		return rows;
	};
	return {
		remote: ctx.remote.citeciter,
		stream: (name, open) => ctx.remote.$stream({
			name,
			open,
			ended: () => require_streams.carrierLost(`${name} stream ended`)
		}),
		profile: deps.profile,
		conversations: {
			getSnapshot: () => read().used,
			subscribe: (listener) => ctx.sessions.list.subscribe(listener)
		},
		unused: () => read().unused,
		topicMenu: (target, point) => {
			ctx.contextMenus.open({
				kind: "citeciterTopic",
				value: target
			}, point);
		},
		notify: (text, success) => {
			deps.controller.notify(text, success);
		}
	};
}
function useVisible() {
	return (0, react.useSyncExternalStore)((listener) => {
		document.addEventListener("visibilitychange", listener);
		return () => {
			document.removeEventListener("visibilitychange", listener);
		};
	}, () => document.visibilityState !== "hidden");
}
function Header({ t, crumbs, children, back, backTitle }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
		className: page_module_css_default.top,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
				className: page_module_css_default.crumbs,
				"aria-label": t("page.crumbs"),
				children: crumbs
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: page_module_css_default.grow }),
			children,
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				variant: "outline",
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.BackIcon, {}),
				onClick: back,
				title: backTitle,
				children: t("page.back")
			})
		]
	});
}
function Crumb({ children, go }) {
	return go ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		className: page_module_css_default.crumb,
		onClick: go,
		children
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: page_module_css_default.sep,
		"aria-hidden": "true",
		children: "/"
	})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
		className: page_module_css_default.here,
		"aria-current": "page",
		children
	});
}
function ProfileGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 16 16",
		width: "16",
		height: "16",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.3",
		strokeLinecap: "round",
		"aria-hidden": "true",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "8",
			cy: "5.4",
			r: "2.6"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 13.6c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" })]
	});
}
function shell(root) {
	const { ctx } = root;
	const store = createPageStore(window.localStorage);
	const deps = {
		...root,
		store
	};
	const t = require_profile.lazyLocale(ctx, "citeciterPage")(dictionaries);
	const face = services(deps);
	const listedOrigin = () => {
		const id = deps.origin();
		return id !== void 0 && face.conversations.getSnapshot().some((c) => c.id === id) ? id : void 0;
	};
	const nav = navigation(deps, t, listedOrigin, createSeat({
		find: () => face.unused() ?? face.conversations.getSnapshot()[0]?.id,
		sessions: ctx.sessions.list,
		workspaces: () => ctx.get("workspaces"),
		navigation: () => ctx.get("uiWorkspace")
	}));
	let handled = 0;
	const apply = () => {
		const want = deps.wants.getSnapshot();
		if (want === void 0 || want.seq <= handled) return;
		handled = want.seq;
		const { view: before } = store.getSnapshot();
		const next = wantedView(before, want);
		if (next !== void 0) store.go(next);
		else if (want.stage === "document" && want.document !== void 0 && !(before.kind === "topic" && before.sourceId === want.sourceId)) {
			nav.openDocument(want.sourceId, want.document, { title: want.title ?? t("page.document") });
			return;
		}
		if (want.talk) store.talk();
		const now = store.getSnapshot().view;
		if (want.stage === "document" && want.document !== void 0 && want.hint !== void 0 && now.kind === "topic") store.ask({
			sourceId: now.sourceId,
			topicId: now.topicId,
			stage: "document",
			document: want.document,
			hint: want.hint
		});
	};
	apply();
	ctx.effect(() => deps.wants.subscribe(apply), "citeciter: page wants");
	ctx.slots.inject("citeciter.page.conversation", () => ctx.slots.register({
		name: "citeciter.page.conversation",
		inject: deps.conversation
	}, deps.Conversation));
	const register = (module) => {
		if (module.namespace === void 0 || module.dictionaries === void 0) return module.default;
		const words = require_profile.lazyLocale(ctx, module.namespace)(module.dictionaries);
		return (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(module.default, {
			...props,
			t: words
		});
	};
	const views = {
		home: (0, react.lazy)(() => require.async("./client.home.js", { deps: ["./client.client-streams.js","./client.client-ui-icons.js","./client.client-topic-icons.js"] }).then((module) => ({ default: register(module) }))),
		profile: (0, react.lazy)(() => require.async("./client.profile.js", { deps: ["./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.shared-ids.js","./client.shared-profile.js","./client.client-new-id.js","./client.client-ui-controls.module.css.js","./client.client-topic-icons.js","./client.shared-profile-points.js"] }).then((module) => ({ default: register(module) })))
	};
	const Topic = topicView(deps, nav, t);
	const loading = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: page_module_css_default.loading,
		role: "status",
		children: t("page.loading")
	});
	return function Shell(props) {
		const place = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot);
		const visible = useVisible();
		const origin = deps.origin();
		const conversations = (0, react.useSyncExternalStore)(face.conversations.subscribe, face.conversations.getSnapshot);
		const viewOrigin = origin !== void 0 && conversations.some((c) => c.id === origin) ? origin : void 0;
		const backTitle = (0, react.useSyncExternalStore)(ctx.sessions.list.subscribe, () => origin === void 0 ? void 0 : ctx.sessions.list.getSnapshot().byId[origin]?.displayTitle);
		const header = {
			t,
			back: nav.back,
			backTitle: backTitle && t("page.backTitle", { title: backTitle })
		};
		const { view } = place;
		const shownSource = view.kind === "topic" ? view.sourceId : void 0, shownTopic = view.kind === "topic" ? view.topicId : void 0;
		(0, react.useEffect)(() => {
			if (shownSource === void 0 || shownTopic === void 0) return void 0;
			return () => {
				if (!deps.controller.workspace.isOpen(shownSource)) deps.controller.workspace.get(shownSource).clear(shownTopic);
			};
		}, [shownSource, shownTopic]);
		if (view.kind === "topic") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: page_module_css_default.page,
			"data-citeciter-page": "topic",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Topic, {
				...props,
				...header,
				view,
				request: place.request,
				talk: place.talk,
				visible
			})
		});
		const View = views[view.kind];
		const home = () => {
			nav.navigate({ kind: "home" });
		};
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: page_module_css_default.page,
			"data-citeciter-page": view.kind,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Header, {
				...header,
				crumbs: view.kind === "home" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Crumb, { children: "Citer" }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Crumb, {
						go: home,
						children: "Citer"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Crumb, { children: t("page.profile") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: page_module_css_default.note,
						children: t("page.profileNote")
					})
				] }),
				children: view.kind === "home" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProfileGlyph, {}),
					onClick: () => {
						nav.navigate({ kind: "profile" });
					},
					children: t("page.profile")
				})
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: page_module_css_default.view,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
					fallback: loading,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(View, {
						t,
						visible,
						origin: viewOrigin,
						services: face,
						...nav
					})
				})
			})]
		});
	};
}

exports.Crumb = Crumb;
exports.Header = Header;
exports.shell = shell;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/page/page.module.css": { text: (context) => `.BuG0dW_page{--line:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);--chat:460px;min-width:0;height:100%;min-height:0;padding-top:var(--dsh-frame-top-clearance,0px);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);flex-direction:column;font-size:14px;line-height:22px;display:flex;container:BuG0dW_citer-page/inline-size}.BuG0dW_top{border-bottom:var(--line);flex:none;align-items:center;gap:8px;height:52px;padding:0 16px 0 20px;display:flex}.BuG0dW_crumbs{align-items:center;gap:4px;min-width:0;font-size:15px;display:flex}.BuG0dW_crumb{color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:0;border-radius:8px;flex:none;padding:4px 6px}.BuG0dW_crumb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.BuG0dW_crumb:focus-visible,.BuG0dW_from:focus-visible,.BuG0dW_link:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.BuG0dW_sep{color:var(--dsw-alias-label-tertiary);flex:none}.BuG0dW_here{white-space:nowrap;flex:none;padding:4px 6px;font-weight:600}.BuG0dW_note,.BuG0dW_from{min-width:0;color:var(--dsw-alias-label-tertiary);white-space:nowrap;text-overflow:ellipsis;font-size:13px;overflow:hidden}.BuG0dW_note{margin-left:10px}.BuG0dW_from{cursor:pointer;background:0 0;border:0;border-radius:8px;flex:0 auto;margin-left:8px;padding:4px 6px;font-family:inherit}.BuG0dW_from:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}.BuG0dW_title{min-width:0;font-weight:600;display:flex}.BuG0dW_title>button{max-width:420px;height:30px;font-size:15px;font-weight:600}.BuG0dW_menu{flex:none;display:flex}.BuG0dW_grow{flex:1}.BuG0dW_view{flex:1;min-height:0}.BuG0dW_loading{color:var(--dsw-alias-label-tertiary);margin:0;padding:24px;font-size:13px}.BuG0dW_body{grid-template-columns:minmax(0, 1fr) var(--chat);flex:1;min-height:0;display:grid}.BuG0dW_body[data-folded=true]{grid-template-columns:minmax(0,1fr) 44px}.BuG0dW_body[data-stage=none]{grid-template-columns:minmax(0,880px);justify-content:center}.BuG0dW_stage{border-right:var(--line);min-width:0;min-height:0;position:relative}.BuG0dW_slot{flex-direction:column;min-width:0;min-height:0;display:flex;position:absolute;inset:0}.BuG0dW_slot[hidden]{display:none}.BuG0dW_fill{flex:1;min-height:0}.BuG0dW_bar{border-bottom:var(--line);flex:none;align-items:center;gap:8px;height:48px;padding:0 12px 0 16px;display:flex}.BuG0dW_chat .BuG0dW_bar{justify-content:space-between}.BuG0dW_chat .BuG0dW_bar strong{font-weight:600}.BuG0dW_seg{background:var(--dsw-alias-interactive-bg-hover);border-radius:10px;flex:none;padding:2px;display:inline-flex}.BuG0dW_seg button,.BuG0dW_panes button{height:28px;color:var(--dsw-alias-label-secondary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:0;border-radius:8px;align-items:center;gap:6px;padding:0 12px;font-size:13px;display:inline-flex}.BuG0dW_seg button[aria-pressed=true],.BuG0dW_panes button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-weight:500;box-shadow:0 1px 2px #0002}body[data-ds-dark-theme] .BuG0dW_seg button[aria-pressed=true],body[data-ds-dark-theme] .BuG0dW_panes button[aria-pressed=true]{background:color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent)}.BuG0dW_seg button:focus-visible,.BuG0dW_panes button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}[data-icons] .BuG0dW_seg button{padding:0 9px}[data-icons] .BuG0dW_seg button>span{display:none}.BuG0dW_chat{flex-direction:column;min-width:0;min-height:0;display:flex}.BuG0dW_talk{flex-direction:column;flex:1;min-width:0;min-height:0;display:flex;container:BuG0dW_topic/size}.BuG0dW_talk>*{min-height:0}.BuG0dW_empty{color:var(--dsw-alias-label-secondary);flex:none;padding:20px 20px 0;font-size:13px}.BuG0dW_empty p{margin:0 0 6px}.BuG0dW_link{color:var(--dsw-alias-state-business-primary);font:inherit;cursor:pointer;background:0 0;border:0;padding:0}.BuG0dW_strip{flex-direction:column;align-items:center;gap:8px;padding-top:8px;display:flex}.BuG0dW_dot{corner-shape:round;background:var(--dsw-alias-state-business-primary);border-radius:50%;width:8px;height:8px}.BuG0dW_panes{background:var(--dsw-alias-interactive-bg-hover);border-radius:10px;flex:none;gap:2px;margin:8px 16px 0;padding:2px;display:none}.BuG0dW_panes button{flex:1;justify-content:center}@container BuG0dW_citer-page (width<=1499px){.BuG0dW_page{--chat:400px}}@container BuG0dW_citer-page (width<=899px){.BuG0dW_panes{display:flex}.BuG0dW_body,.BuG0dW_body[data-folded=true]{grid-template-columns:minmax(0,1fr)}.BuG0dW_body>*{grid-area:1/1}.BuG0dW_body[data-pane=stage]>:not(.BuG0dW_stage),.BuG0dW_body[data-pane=chat]>.BuG0dW_stage{visibility:hidden}.BuG0dW_body[data-pane=chat]>.BuG0dW_stage{content-visibility:hidden}.BuG0dW_chat>.BuG0dW_bar{display:none}.BuG0dW_stage{border-right:0}.BuG0dW_note,.BuG0dW_from{display:none}}` },
} }) });
