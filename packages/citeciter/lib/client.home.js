window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.home.js", deps: ["./client.client-streams.js","./client.client-ui-icons.js","./client.client-topic-icons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_streams = require('./client.client-streams.js');
const require_icons = require('./client.client-ui-icons.js');
const require_icons$1 = require('./client.client-topic-icons.js');
let react = require("react");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

function useFeed(services, name, open, initial, fold, visible) {
	const [feed, setFeed] = (0, react.useState)({
		state: initial,
		failure: void 0
	});
	(0, react.useEffect)(() => {
		if (!visible) return void 0;
		const stream = services.stream(name, open);
		let alive = true;
		(async () => {
			try {
				for await (const item of stream) {
					if (!alive) return;
					if (item.value.type === "baseline") item.accept();
					setFeed((current) => ({
						state: fold(current.state, item.value),
						failure: void 0
					}));
				}
			} catch (error) {
				if (alive) setFeed((current) => ({
					...current,
					failure: require_streams.failureText(error)
				}));
			}
		})();
		return () => {
			alive = false;
			stream.dispose();
		};
	}, [
		services,
		name,
		visible
	]);
	return feed;
}

function topicParts(topic) {
	const parts = [];
	if (topic.code !== void 0) parts.push("changes");
	else if (topic.document !== void 0) parts.push("document");
	if (topic.lecture !== void 0 && topic.lecture.beats > 0) parts.push("board");
	return parts.slice(0, 2);
}
function listedTopics(rows, query, archived = false) {
	const normalize = (value) => value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
	const needle = normalize(query);
	return rows.filter((row) => row.archived === archived && row.deletionPending !== true && (needle === "" || normalize(row.title).includes(needle)));
}
function compactNumber(tokens, locale) {
	return new Intl.NumberFormat(locale, {
		notation: "compact",
		maximumFractionDigits: tokens < 1e4 ? 1 : 0
	}).format(tokens);
}
function moment(now, then, locale) {
	if (now - then < 6e4) return { kind: "now" };
	const day = (at) => {
		const d = new Date(at);
		return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	};
	const days = Math.round((day(now) - day(then)) / 864e5);
	const date = new Date(then);
	if (days <= 0) return {
		kind: "time",
		text: date.toLocaleTimeString(locale, {
			hour: "2-digit",
			minute: "2-digit",
			hour12: false
		})
	};
	if (days === 1) return { kind: "yesterday" };
	const year = date.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" };
	return {
		kind: "date",
		text: date.toLocaleDateString(locale, {
			month: "short",
			day: "numeric",
			...year
		})
	};
}
function documentOrder(rows) {
	const at = (row) => row.readAt ?? row.edition.importedAt;
	return [...rows].sort((a, b) => at(b) - at(a) || (a.edition.documentId < b.edition.documentId ? -1 : 1));
}
function readerOf(topics, documentId, revision) {
	let best;
	for (const topic of topics) {
		if (topic.archived || topic.deletionPending === true || topic.code !== void 0) continue;
		if (topic.document?.documentId !== documentId || topic.document.revision !== revision) continue;
		if (best === void 0 || (topic.usedAt ?? topic.updatedAt) > (best.usedAt ?? best.updatedAt)) best = topic;
	}
	return best;
}
const NO_TOPICS = {
	loaded: false,
	topics: []
};
function byActivity(a, b) {
	return b.updatedAt - a.updatedAt || (a.topicId < b.topicId ? -1 : a.topicId > b.topicId ? 1 : 0);
}
function foldTopics(state, frame) {
	switch (frame.type) {
		case "baseline": return {
			loaded: true,
			topics: [...frame.topics].sort(byActivity)
		};
		case "upsert": return {
			...state,
			topics: [...state.topics.filter((t) => t.topicId !== frame.topic.topicId), frame.topic].sort(byActivity)
		};
		case "remove": return {
			...state,
			topics: state.topics.filter((t) => t.topicId !== frame.topicId)
		};
		case "active": return state;
	}
}

var home_module_css_default = {
	"ask": "_88Bota_ask",
	"askBar": "_88Bota_askBar",
	"chip": "_88Bota_chip",
	"doc": "_88Bota_doc",
	"docTitle": "_88Bota_docTitle",
	"docs": "_88Bota_docs",
	"dot": "_88Bota_dot",
	"empty": "_88Bota_empty",
	"from": "_88Bota_from",
	"grow": "_88Bota_grow",
	"heading": "_88Bota_heading",
	"notice": "_88Bota_notice",
	"parts": "_88Bota_parts",
	"plain": "_88Bota_plain",
	"row": "_88Bota_row",
	"rows": "_88Bota_rows",
	"search": "_88Bota_search",
	"send": "_88Bota_send",
	"sentinel": "_88Bota_sentinel",
	"status": "_88Bota_status",
	"target": "_88Bota_target",
	"thumb": "_88Bota_thumb",
	"time": "_88Bota_time",
	"title": "_88Bota_title",
	"tokens": "_88Bota_tokens",
	"unsent": "_88Bota_unsent",
	"view": "_88Bota_view",
	"wrap": "_88Bota_wrap"
};

const homeEn = {
	"home.locale": "en",
	"home.askPlaceholder": "What do you want to understand? Ask, or drop a PDF here",
	"home.askLabel": "Ask Citer",
	"home.openDocument": "Open document",
	"home.askIn": "Ask in “{title}”",
	"home.askTarget": "Conversation of the new Topic",
	"home.send": "Send",
	"home.unsent": "Not sent. {reason}",
	"home.untitledConversation": "Untitled conversation",
	"home.alone": "Beside no conversation",
	"home.documents": "Documents",
	"home.documentCount": "{count}",
	"home.all": "All",
	"home.less": "Less",
	"home.noDocuments": "No documents yet. Drop a PDF on the field above or choose Open document.",
	"home.readTo": "Page {page} of {total}",
	"home.pages": "{total} pages",
	"home.onePage": "1 page",
	"home.readNow": "Read just now",
	"home.readYesterday": "Read yesterday",
	"home.readOn": "Read {date}",
	"home.readAtTime": "Read at {time}",
	"home.notRead": "Not opened yet",
	"home.format.markdown": "Markdown",
	"home.format.text": "Text",
	"home.topics": "Topics",
	"home.topicCount": "{count} across all conversations",
	"home.search": "Search titles",
	"home.archived": "Archived",
	"home.noArchived": "No archived Topics.",
	"home.noTopics": "No Topics yet. Select text in a conversation and ask Citer, or ask above.",
	"home.noMatch": "No Topic title matches.",
	"home.loading": "Loading…",
	"home.failed": "Could not load: {message}",
	"home.part.document": "Document",
	"home.part.board": "Board",
	"home.part.changes": "Changes",
	"home.now": "Just now",
	"home.yesterday": "Yesterday",
	"home.tokens": "{count} tokens",
	"home.untitled": "New Topic",
	"home.running": "Answering",
	"home.attention": "Waiting for you"
};
const homeZh = {
	"home.locale": "zh-CN",
	"home.askPlaceholder": "想弄懂什么？问一句，或者把 PDF 拖进来",
	"home.askLabel": "问 Citer",
	"home.openDocument": "打开文档",
	"home.askIn": "在「{title}」里提问",
	"home.askTarget": "新 Topic 属于哪个对话",
	"home.send": "发送",
	"home.unsent": "没有发送。{reason}",
	"home.untitledConversation": "未命名对话",
	"home.alone": "单独提问，不属于哪个对话",
	"home.documents": "文档",
	"home.documentCount": "{count} 篇",
	"home.all": "全部",
	"home.less": "收起",
	"home.noDocuments": "还没有文档。把 PDF 拖到上面的输入框，或点「打开文档」。",
	"home.readTo": "读到第 {page} 页，共 {total} 页",
	"home.pages": "共 {total} 页",
	"home.onePage": "共 1 页",
	"home.readNow": "刚刚读过",
	"home.readYesterday": "昨天读过",
	"home.readOn": "{date}读过",
	"home.readAtTime": "今天 {time} 读过",
	"home.notRead": "还没打开过",
	"home.format.markdown": "Markdown",
	"home.format.text": "纯文本",
	"home.topics": "Topic",
	"home.topicCount": "全部对话里的 {count} 个",
	"home.search": "搜标题",
	"home.archived": "已归档",
	"home.noArchived": "没有已归档的 Topic。",
	"home.noTopics": "还没有 Topic。在对话里选中一段文字问 Citer，或者在上面问一句。",
	"home.noMatch": "没有标题匹配的 Topic。",
	"home.loading": "正在加载…",
	"home.failed": "加载失败：{message}",
	"home.part.document": "文档",
	"home.part.board": "黑板",
	"home.part.changes": "改动",
	"home.now": "刚刚",
	"home.yesterday": "昨天",
	"home.tokens": "{count} token",
	"home.untitled": "新 Topic",
	"home.running": "正在回答",
	"home.attention": "等你处理"
};
const dictionaries = {
	en: homeEn,
	zh: homeZh
};

const namespace = "citeciterHome";
const PAGE = 50;
const DOC_MIN = 212;
const DOC_GAP = 16;
const DOC_MIN_NARROW = 150;
const DOC_GAP_NARROW = 12;
const NARROW = 536;
function foldLibrary(state, frame) {
	if (frame.type === "baseline") return new Map(frame.documents.map((row) => [row.edition.documentId, row]));
	const next = new Map(state);
	if (frame.type === "upsert") next.set(frame.document.edition.documentId, frame.document);
	else next.delete(frame.documentId);
	return next;
}
function FileIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_icons.Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 1.8h5l3 3v9.4H4z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9 1.8v3h3M6 8.4h4M6 10.8h4" })] });
}
function CodeIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m5.6 4.6-3.4 3.4 3.4 3.4M10.4 4.6l3.4 3.4-3.4 3.4" }) });
}
function SendIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		width: "16",
		height: "16",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.8",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		focusable: "false",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 13V3M3.8 7.2 8 3l4.2 4.2" })
	});
}
const PART_ICON = {
	document: FileIcon,
	board: require_icons.BoardIcon,
	changes: CodeIcon
};
function conversationTitle(conversation, t) {
	return conversation === void 0 ? "" : conversation.title.trim() || t("home.untitledConversation");
}
function isFileDrag(event) {
	return [...event.dataTransfer.types].includes("Files");
}
const asking = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
	text: "",
	busy: false
});
function Ask({ t, origin, ask, importDocument, conversations }) {
	const { text, busy, chosen, failure } = (0, react.useSyncExternalStore)(asking.subscribe, asking.getSnapshot);
	const [drop, setDrop] = (0, react.useState)(false);
	const picker = (0, react.useRef)(null);
	const listed = (id) => id !== void 0 && conversations.some((c) => c.id === id) ? id : void 0;
	const source = chosen === "" ? "" : listed(chosen) ?? listed(origin) ?? "";
	const current = conversations.find((c) => c.id === source);
	const write = (text) => {
		const { failure: _told, ...rest } = asking.getSnapshot();
		asking.set({
			...rest,
			text
		});
	};
	const send = async () => {
		const body = text.trim();
		if (asking.getSnapshot().busy || body === "") return;
		asking.set({
			text,
			busy: true,
			chosen: source
		});
		const failure = await ask(source, body).catch((error) => require_streams.failureText(error));
		const now = asking.getSnapshot();
		asking.set(failure !== void 0 ? {
			...now,
			busy: false,
			failure
		} : now.text === text ? {
			text: "",
			busy: false
		} : {
			...now,
			busy: false
		});
	};
	const open = async (file) => {
		if (file !== void 0) await importDocument(source, file);
	};
	const keys = (event) => {
		if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
		event.preventDefault();
		send();
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: home_module_css_default.ask,
		"data-drop": drop || void 0,
		"data-citeciter-home-ask": "",
		onDragOver: (event) => {
			if (!isFileDrag(event)) return;
			event.preventDefault();
			setDrop(true);
		},
		onDragLeave: (event) => {
			if (!event.currentTarget.contains(event.relatedTarget)) setDrop(false);
		},
		onDrop: (event) => {
			if (!isFileDrag(event)) return;
			event.preventDefault();
			setDrop(false);
			open(event.dataTransfer.files[0]);
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
				value: text,
				rows: 1,
				"aria-label": t("home.askLabel"),
				placeholder: t("home.askPlaceholder"),
				maxLength: 2e4,
				onChange: (event) => {
					write(event.target.value);
				},
				onKeyDown: keys
			}),
			failure !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: home_module_css_default.unsent,
				role: "alert",
				"data-citeciter-unsent": "",
				children: t("home.unsent", { reason: failure })
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: home_module_css_default.askBar,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: home_module_css_default.chip,
						onClick: () => {
							picker.current?.click();
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileIcon, {}), t("home.openDocument")]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						ref: picker,
						type: "file",
						hidden: true,
						accept: ".pdf,.md,.markdown,.txt",
						onChange: (event) => {
							const file = event.target.files?.[0];
							event.target.value = "";
							open(file);
						}
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: home_module_css_default.grow }),
					conversations.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: home_module_css_default.target,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: current === void 0 ? t("home.alone") : t("home.askIn", { title: conversationTitle(current, t) }) }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ChevronDownIcon, {}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
								"aria-label": t("home.askTarget"),
								value: source,
								onChange: (event) => {
									asking.set({
										...asking.getSnapshot(),
										chosen: event.target.value
									});
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "",
									children: t("home.alone")
								}), conversations.map((c) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: c.id,
									children: conversationTitle(c, t)
								}, c.id))]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: home_module_css_default.send,
						"aria-label": t("home.send"),
						disabled: busy || text.trim() === "",
						onClick: () => {
							send();
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SendIcon, {})
					})
				]
			})
		]
	});
}
function readLine(row, now, locale, t) {
	if (row.readAt === void 0) return t("home.notRead");
	const at = moment(now, row.readAt, locale);
	if (at.kind === "now") return t("home.readNow");
	if (at.kind === "yesterday") return t("home.readYesterday");
	return at.kind === "time" ? t("home.readAtTime", { time: at.text }) : t("home.readOn", { date: at.text });
}
const covers = /* @__PURE__ */ new Map();
function coverBlob(services, documentId, revision) {
	const key = `${documentId}:${revision}`;
	let blob = covers.get(key);
	if (blob === void 0) {
		blob = services.remote.readerCover({
			documentId,
			revision
		}).then((result) => {
			const cover = result.ok ? result.value : void 0;
			const size = cover instanceof Blob ? cover.size : cover?.byteLength ?? 0;
			return cover && size > 0 ? new Blob([cover], { type: "image/png" }) : void 0;
		});
		blob.then((found) => {
			if (found === void 0) covers.delete(key);
		}, (_unavailable) => {
			covers.delete(key);
		});
		covers.set(key, blob);
	}
	return blob;
}
function Cover({ services, row }) {
	const { documentId, revision } = row.edition;
	const [url, setUrl] = (0, react.useState)();
	(0, react.useEffect)(() => {
		if (row.cover !== true) return void 0;
		let active = true, made;
		coverBlob(services, documentId, revision).then((found) => {
			if (!active || found === void 0) return;
			made = URL.createObjectURL(found);
			setUrl(made);
		}, (_unavailable) => void 0);
		return () => {
			active = false;
			if (made !== void 0) URL.revokeObjectURL(made);
			setUrl(void 0);
		};
	}, [
		services,
		documentId,
		revision,
		row.cover
	]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: home_module_css_default.thumb,
		"aria-hidden": "true",
		children: url === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileIcon, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
			src: url,
			alt: "",
			draggable: false
		})
	});
}
function DocumentCard({ row, t, now, locale, open, services }) {
	const { edition } = row;
	const titleId = (0, react.useId)();
	const total = edition.pageCount;
	const first = total === void 0 ? row.folder ?? t(edition.format === "markdown" ? "home.format.markdown" : "home.format.text") : row.page !== void 0 ? t("home.readTo", {
		page: row.page,
		total
	}) : total === 1 ? t("home.onePage") : t("home.pages", { total });
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		type: "button",
		className: home_module_css_default.doc,
		"data-citeciter-home-document": edition.documentId,
		"aria-labelledby": titleId,
		"aria-describedby": `${titleId}-facts`,
		onClick: () => {
			open(row);
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cover, {
				services,
				row
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
				id: titleId,
				className: home_module_css_default.docTitle,
				children: edition.title
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				id: `${titleId}-facts`,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: first }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: readLine(row, now, locale, t) })]
			})
		]
	});
}
function useColumns() {
	const [columns, setColumns] = (0, react.useState)(4);
	const observer = (0, react.useRef)(void 0);
	return [(0, react.useCallback)((node) => {
		observer.current?.disconnect();
		observer.current = void 0;
		if (node === null) return;
		const measure = (width) => {
			const [min, gap] = width < NARROW ? [DOC_MIN_NARROW, DOC_GAP_NARROW] : [DOC_MIN, DOC_GAP];
			setColumns(Math.max(1, Math.floor((width + gap) / (min + gap))));
		};
		measure(node.clientWidth);
		observer.current = new ResizeObserver(([entry]) => {
			if (entry !== void 0) measure(entry.contentRect.width);
		});
		observer.current.observe(node);
	}, []), columns];
}
function Documents({ t, library, failure, topics, source, openDocument, now, services }) {
	const [expanded, expand] = (0, react.useState)(false);
	const [measure, columns] = useColumns();
	const rows = (0, react.useMemo)(() => documentOrder(library?.values() ?? []), [library]);
	const locale = t("home.locale");
	const open = (row) => {
		const reader = readerOf(topics, row.edition.documentId, row.edition.revision);
		openDocument(reader?.sourceId ?? source, {
			documentId: row.edition.documentId,
			revision: row.edition.revision
		}, {
			title: row.edition.title,
			topicId: reader?.topicId
		});
	};
	const shown = expanded ? rows : rows.slice(0, columns);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		"aria-labelledby": "citeciter-home-documents",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_module_css_default.heading,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					id: "citeciter-home-documents",
					children: t("home.documents")
				}),
				rows.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t("home.documentCount", { count: rows.length }) }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: home_module_css_default.grow }),
				rows.length > columns && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: home_module_css_default.plain,
					"aria-expanded": expanded,
					onClick: () => {
						expand(!expanded);
					},
					children: t(expanded ? "home.less" : "home.all")
				})
			]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			ref: measure,
			children: failure !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: home_module_css_default.status,
				role: "alert",
				children: t("home.failed", { message: failure })
			}) : library === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: home_module_css_default.status,
				children: t("home.loading")
			}) : rows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: home_module_css_default.empty,
				children: t("home.noDocuments")
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: home_module_css_default.docs,
				children: shown.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DocumentCard, {
					row,
					t,
					now,
					locale,
					open,
					services
				}) }, row.edition.documentId))
			})
		})]
	});
}
function timeText(now, then, locale, t) {
	const at = moment(now, then, locale);
	return at.kind === "now" ? t("home.now") : at.kind === "yesterday" ? t("home.yesterday") : at.text;
}
function TopicRow({ topic, t, now, locale, from, services, openTopic }) {
	const title = topic.title.trim() || t("home.untitled");
	const menu = (element, point) => {
		services.topicMenu({
			topicId: topic.topicId,
			sourceId: topic.sourceId,
			title: topic.title,
			archived: topic.archived,
			surface: "tab"
		}, point, element);
	};
	const context = (event) => {
		event.preventDefault();
		menu(event.currentTarget, {
			x: event.clientX,
			y: event.clientY
		});
	};
	const keys = (event) => {
		if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
		event.preventDefault();
		const rect = event.currentTarget.getBoundingClientRect();
		menu(event.currentTarget, {
			x: rect.left + 16,
			y: rect.bottom
		});
	};
	const state = topic.running ? t("home.running") : topic.attention ? t("home.attention") : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		type: "button",
		className: home_module_css_default.row,
		"data-citeciter-home-topic": topic.topicId,
		onClick: () => {
			openTopic(topic.sourceId, topic.topicId);
		},
		onContextMenu: context,
		onKeyDown: keys,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: home_module_css_default.title,
				children: [state !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
					className: home_module_css_default.dot,
					"data-attention": !topic.running || void 0,
					role: "img",
					"aria-label": state,
					title: state
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: title })]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: home_module_css_default.parts,
				children: topicParts(topic).map((part) => {
					const Icon = PART_ICON[part];
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {}), t(`home.part.${part}`)] }, part);
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
				className: home_module_css_default.from,
				children: from
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
				className: home_module_css_default.tokens,
				title: topic.tokens === void 0 ? void 0 : t("home.tokens", { count: topic.tokens.toLocaleString(locale) }),
				children: topic.tokens === void 0 ? "" : compactNumber(topic.tokens, locale)
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
				className: home_module_css_default.time,
				children: timeText(now, topic.updatedAt, locale, t)
			})
		]
	}) });
}
function Topics({ t, feed, conversations, services, openTopic, now }) {
	const [query, setQuery] = (0, react.useState)("");
	const [limit, setLimit] = (0, react.useState)(PAGE);
	const [archived, setArchived] = (0, react.useState)(false);
	const sentinel = (0, react.useRef)(null);
	const all = (0, react.useMemo)(() => listedTopics(feed.state.topics, "", archived), [feed.state.topics, archived]);
	const rows = (0, react.useMemo)(() => query.trim() === "" ? all : listedTopics(all, query, archived), [
		all,
		query,
		archived
	]);
	const hasArchived = (0, react.useMemo)(() => feed.state.topics.some((row) => row.archived && row.deletionPending !== true), [feed.state.topics]);
	const names = (0, react.useMemo)(() => new Map(conversations.map((c) => [c.id, conversationTitle(c, t)])), [conversations, t]);
	const locale = t("home.locale");
	const more = rows.length > limit;
	(0, react.useEffect)(() => {
		setLimit(PAGE);
	}, [query, archived]);
	(0, react.useLayoutEffect)(() => {
		const node = sentinel.current;
		if (!more || node === null) return void 0;
		const observer = new IntersectionObserver(([entry]) => {
			if (entry?.isIntersecting === true) setLimit((n) => n + PAGE);
		}, { rootMargin: "400px" });
		observer.observe(node);
		return () => {
			observer.disconnect();
		};
	}, [more, limit]);
	const body = () => {
		if (feed.failure !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_module_css_default.status,
			role: "alert",
			children: t("home.failed", { message: feed.failure })
		});
		if (!feed.state.loaded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_module_css_default.status,
			children: t("home.loading")
		});
		if (all.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_module_css_default.empty,
			children: t(archived ? "home.noArchived" : "home.noTopics")
		});
		if (rows.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_module_css_default.empty,
			children: t("home.noMatch")
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: home_module_css_default.rows,
			children: rows.slice(0, limit).map((topic) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicRow, {
				topic,
				t,
				now,
				locale,
				from: topic.standalone ? "" : names.get(topic.sourceId) ?? "",
				services,
				openTopic
			}, topic.topicId))
		}), more && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			ref: sentinel,
			className: home_module_css_default.sentinel
		})] });
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		"aria-labelledby": "citeciter-home-topics",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_module_css_default.heading,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					id: "citeciter-home-topics",
					children: t("home.topics")
				}),
				feed.state.loaded && all.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t("home.topicCount", { count: all.length }) }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: home_module_css_default.grow }),
				(hasArchived || archived) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: home_module_css_default.plain,
					"aria-pressed": archived,
					"data-citeciter-home-archived": "",
					onClick: () => {
						setArchived(!archived);
					},
					children: t("home.archived")
				}),
				all.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					className: home_module_css_default.search,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						type: "search",
						value: query,
						placeholder: t("home.search"),
						"aria-label": t("home.search"),
						onChange: (event) => {
							setQuery(event.target.value);
						}
					})]
				})
			]
		}), body()]
	});
}
function HomeView(props) {
	const { t, services, visible, origin } = props;
	const conversations = (0, react.useSyncExternalStore)(services.conversations.subscribe, services.conversations.getSnapshot);
	const topics = useFeed(services, "citeciter page topics", (signal) => services.remote.topics({ includeArchived: true }, signal), NO_TOPICS, foldTopics, visible);
	const library = useFeed(services, "citeciter page library", (signal) => services.remote.library({}, signal), void 0, (state, frame) => foldLibrary(state ?? /* @__PURE__ */ new Map(), frame), visible);
	const now = Date.now();
	const source = origin !== void 0 && conversations.some((c) => c.id === origin) ? origin : "";
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: home_module_css_default.view,
		"data-citeciter-page-home": "",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_module_css_default.wrap,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Ask, {
					...props,
					conversations
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Documents, {
					t,
					library: library.state,
					failure: library.failure,
					topics: topics.state.topics,
					source,
					openDocument: props.openDocument,
					now,
					services
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Topics, {
					t,
					feed: topics,
					conversations,
					services,
					openTopic: props.openTopic,
					now
				})
			]
		})
	});
}

exports.default = HomeView;
exports.dictionaries = dictionaries;
exports.namespace = namespace;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/page/home/home.module.css": { text: (context) => `._88Bota_view,._88Bota_view *{box-sizing:border-box}._88Bota_view{height:100%;min-height:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;overflow-y:auto;container-type:inline-size}._88Bota_wrap{max-width:1240px;margin:0 auto;padding:36px 32px 48px}._88Bota_ask{background:var(--dsw-alias-bg-layer-1);box-shadow:0 0 0 .5px var(--dsw-alias-border-l2), 0 6px 24px #0000000d;border-radius:20px;padding:17px 18px 12px}._88Bota_ask[data-drop]{box-shadow:0 0 0 1.5px var(--dsw-alias-state-business-primary), 0 6px 24px #0000000d}._88Bota_ask textarea{resize:none;width:100%;min-height:24px;max-height:240px;color:inherit;font:inherit;field-sizing:content;background:0 0;border:0;outline:0;margin:0 0 20px;padding:0;font-size:16px;line-height:24px;display:block}._88Bota_ask textarea::placeholder{color:var(--dsw-alias-label-tertiary)}._88Bota_unsent{color:var(--dsw-alias-state-error-primary);margin:-8px 0 12px;font-size:13px;line-height:20px}._88Bota_askBar{color:var(--dsw-alias-label-secondary);align-items:center;gap:8px;font-size:13px;display:flex}._88Bota_chip{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);height:32px;color:var(--dsw-alias-label-secondary);font:inherit;white-space:nowrap;cursor:pointer;border-radius:10px;align-items:center;gap:6px;padding:0 12px;font-size:13px;display:inline-flex}._88Bota_chip:hover{background:var(--dsw-alias-interactive-bg-hover)}._88Bota_grow{flex:1}._88Bota_target{min-width:0;height:32px;color:var(--dsw-alias-label-secondary);border-radius:8px;align-items:center;gap:4px;padding:0 6px;display:inline-flex;position:relative}._88Bota_target:hover{background:var(--dsw-alias-interactive-bg-hover)}._88Bota_target span{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}._88Bota_target select{opacity:0;cursor:pointer;width:100%;font:inherit;position:absolute;inset:0}._88Bota_target:has(select:focus-visible){outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}._88Bota_send{corner-shape:round;background:var(--dsw-alias-state-business-primary);width:32px;height:32px;color:var(--dsw-alias-label-on-color,#fff);cursor:pointer;border:0;border-radius:50%;flex:none;place-items:center;display:grid}._88Bota_send:disabled{opacity:.4;cursor:default}._88Bota_notice{color:var(--dsw-alias-label-secondary);margin:8px 2px 0;font-size:13px}._88Bota_heading{align-items:center;gap:10px;min-height:32px;margin:32px 0 12px;display:flex}._88Bota_heading h2{margin:0;font-size:16px;font-weight:600;line-height:24px}._88Bota_heading small{color:var(--dsw-alias-label-tertiary);font-size:13px}._88Bota_plain{height:32px;color:inherit;font:inherit;cursor:pointer;background:0 0;border:0;border-radius:10px;padding:0 12px;font-size:13px}._88Bota_plain:hover{background:var(--dsw-alias-interactive-bg-hover)}._88Bota_plain[aria-pressed=true]{background:var(--dsw-alias-interactive-bg-active)}._88Bota_search{border:.5px solid var(--dsw-alias-border-l2);width:260px;max-width:50%;height:32px;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-1);border-radius:10px;align-items:center;gap:8px;padding:0 10px;display:flex}._88Bota_search:focus-within{border-color:var(--dsw-alias-state-business-primary)}._88Bota_search input{min-width:0;color:var(--dsw-alias-label-primary);font:inherit;background:0 0;border:0;outline:0;flex:1;font-size:13px}._88Bota_search input::placeholder{color:var(--dsw-alias-label-tertiary)}._88Bota_docs{grid-template-columns:repeat(auto-fill,minmax(212px,1fr));gap:16px;margin:0;padding:0;list-style:none;display:grid}._88Bota_doc{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);width:100%;height:100%;color:inherit;font:inherit;text-align:start;cursor:pointer;border-radius:14px;padding:0;display:block;overflow:hidden}._88Bota_doc:hover{border-color:var(--dsw-alias-border-l3)}._88Bota_thumb{border-bottom:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-interactive-bg-hover);height:168px;color:var(--dsw-alias-label-tertiary);place-items:center;display:grid;overflow:hidden}._88Bota_thumb img{object-fit:cover;object-position:top;background:#fff;width:100%;height:100%}._88Bota_docTitle{-webkit-line-clamp:2;overflow-wrap:anywhere;-webkit-box-orient:vertical;min-height:40px;margin:10px 12px 2px;font-size:14px;font-weight:500;line-height:20px;display:-webkit-box;overflow:hidden}._88Bota_doc small{color:var(--dsw-alias-label-secondary);white-space:nowrap;text-overflow:ellipsis;margin:0 12px;font-size:12px;line-height:18px;display:block;overflow:hidden}._88Bota_doc small:last-child{margin-bottom:12px}._88Bota_empty{border:.5px dashed var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);border-radius:14px;margin:0;padding:18px 16px;font-size:13px}._88Bota_status{color:var(--dsw-alias-label-secondary);margin:0;font-size:13px}._88Bota_rows{border:.5px solid var(--dsw-alias-border-l2);border-radius:14px;margin:0;padding:0;list-style:none;overflow:hidden}._88Bota_rows li+li{border-top:.5px solid var(--dsw-alias-border-l2)}._88Bota_row{width:100%;min-height:46px;color:inherit;font:inherit;text-align:start;cursor:pointer;background:0 0;border:0;grid-template-columns:minmax(0,1.5fr) 210px minmax(0,1fr) 96px 84px;align-items:center;gap:16px;padding:0 16px;display:grid}._88Bota_row:hover{background:var(--dsw-alias-interactive-bg-hover)}._88Bota_row>*{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}._88Bota_row small{color:var(--dsw-alias-label-secondary);font-size:13px}._88Bota_title{align-items:center;gap:8px;display:flex}._88Bota_title>span{text-overflow:ellipsis;overflow:hidden}._88Bota_dot{corner-shape:round;background:var(--dsw-alias-state-business-primary);border-radius:50%;flex:none;width:6px;height:6px}._88Bota_dot[data-attention]{background:var(--dsw-alias-state-warn-primary)}._88Bota_parts{color:var(--dsw-alias-label-secondary);gap:12px;font-size:13px;display:flex}._88Bota_parts span{align-items:center;gap:4px;display:inline-flex}._88Bota_parts svg{width:14px;height:14px}._88Bota_sentinel{height:1px}._88Bota_view :focus-visible:not(input,textarea,select){outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}@container (width<=900px){._88Bota_wrap{padding:24px 20px 40px}._88Bota_row{grid-template-columns:minmax(0,1fr) minmax(0,160px) 72px;gap:12px}._88Bota_row ._88Bota_parts{display:none}}@container (width<=560px){._88Bota_wrap{padding:16px 12px 32px}._88Bota_docs{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}._88Bota_thumb{height:120px}._88Bota_row{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"_88Bota_title _88Bota_time""_88Bota_from _88Bota_time";row-gap:0;padding:8px 14px}._88Bota_row ._88Bota_title{grid-area:_88Bota_title}._88Bota_row ._88Bota_from{grid-area:_88Bota_from}._88Bota_row ._88Bota_tokens{display:none}._88Bota_row ._88Bota_time{grid-area:_88Bota_time}._88Bota_askBar{flex-wrap:wrap}._88Bota_search{flex:1;width:auto;max-width:none}}` },
} }) });
