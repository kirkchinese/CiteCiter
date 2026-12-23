window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.surface.js", deps: ["./client.shared-teacher.js","./client.client-streams.js","./client.client-ui-buttons.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_addresses = require('./client.shared-teacher.js');
const require_streams = require('./client.client-streams.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/reader/client.ts
async function value(pending) {
	const result = await pending;
	if (!result.ok) throw result.error;
	return result.value;
}
function makeClient(ctx, host) {
	const service = ctx.remote.citeciter;
	function call(method, input, signal) {
		const invoke = service[method];
		return value(invoke.call(service, input, signal));
	}
	async function follow(method, input, signal, frame) {
		signal.throwIfAborted();
		const stream = ctx.remote.$stream({
			name: `citeciter ${method}`,
			open: (signal) => {
				return service[method].call(service, input, signal);
			},
			ended: () => require_streams.carrierLost("Reader stream ended")
		});
		const close = () => {
			stream.dispose();
		};
		signal.addEventListener("abort", close, { once: true });
		try {
			for await (const item of stream) {
				if (signal.aborted) break;
				if (item.value.type === "baseline" || item.value.type === "ready") item.accept();
				frame(item.value);
			}
		} finally {
			signal.removeEventListener("abort", close);
			await stream.dispose();
		}
	}
	async function draft(sourceId, validated, intent, fresh, signal, location) {
		const prepared = await value(service.prepare({
			sourceId,
			target: fresh ? "new" : "active",
			title: validated.title,
			evidence: {
				kind: "document",
				selectionId: validated.selectionId,
				intent
			}
		}, signal));
		if (!prepared.draft) throw new Error("Missing document draft");
		const { quote } = prepared.draft;
		if (!(await host.draft({
			sourceId,
			topicId: prepared.topicId,
			quote,
			summary: {
				title: validated.title,
				label: `${validated.title} · ${location}`,
				body: validated.excerpt || location
			}
		})).ok) throw new Error("Draft unavailable");
	}
	return {
		call,
		follow,
		draft
	};
}

//#endregion
//#region src/client/reader/locale.ts
const en = {
	library: "Library",
	title: "Reader",
	importFile: "Import",
	remove: "Delete",
	cancel: "Cancel",
	confirm: "Delete this copy? Topic citations will remain.",
	empty: "Import a PDF, Markdown document or text file to get started.",
	disclosure: "Importing saves a copy in the Citer library. The original stays unchanged.",
	text: "Plain text",
	loading: "Opening…",
	failed: "Could not open this document. It may have changed, been deleted or be unsupported.",
	failedAction: "This action could not be completed. Check the source and try again.",
	retry: "Retry",
	transient: "Workspace preview. Asking, quoting or highlighting saves this version to the library.",
	save: "Save copy",
	outline: "Contents",
	find: "Find",
	notes: "Annotations",
	back: "Back",
	next: "More results",
	none: "No matches",
	page: "Page or label",
	line: "Block",
	go: "Go",
	fit: "Fit width",
	rotate: "Rotate clockwise",
	area: "Select area",
	clear: "Dismiss",
	zoomIn: "Zoom in",
	zoomOut: "Zoom out",
	ask: "Ask Citer",
	quote: "Quote",
	highlight: "Highlight",
	note: "Note",
	current: "Recent Topic",
	fresh: "New Topic",
	excerpt: "Quote: send only the selected text",
	access: "Ask Citer: the model can read {where}",
	areaExcerpt: "Quote: send only the selected area",
	pageNumber: "Page {n}",
	blockNumber: "Paragraph {n}",
	lineNumber: "Line {n}",
	pageCount: "{n} pages",
	onePage: "1 page",
	scan: "{n} pages have no text. They may be scans. Select an area to ask about it.",
	oneScan: "1 page has no text. It may be a scan. Select an area to ask about it.",
	readNow: "Read just now",
	readMinutes: "Read {n} min ago",
	readHours: "Read {n} h ago",
	readDays: "Read {n} d ago",
	more: "More tools",
	to: "Send draft to",
	actual: "Actual size",
	previous: "Previous location",
	noNotes: "Select text or an area to add a highlight or note.",
	noOutline: "This document has no contents list.",
	opening: "Opening document…",
	indexing: "Indexing",
	searchBooks: "Search titles",
	searchText: "Search this document",
	emptyTitle: "Your library is empty",
	errorTitle: "Document unavailable",
	uploading: "Importing",
	addNote: "Add note",
	saveNote: "Save note",
	regionHint: "Drag on a page to select an area.",
	region: "Selected region",
	noText: "No usable text layer. Select an area instead.",
	unavailable: "Source unavailable",
	issue: "Could not insert a draft. Check the Topic before trying again.",
	close: "Close"
};
const zh = {
	library: "文库",
	title: "阅读器",
	importFile: "导入",
	remove: "删除",
	cancel: "取消",
	confirm: "删除这份文档？Topic 中的引用会保留。",
	empty: "导入 PDF、Markdown 或纯文本文件，开始阅读。",
	disclosure: "导入时会复制一份到 Citer 文库，原文件不变。",
	text: "纯文本",
	loading: "正在打开…",
	failed: "无法打开文档。文档可能已变更、被删除，或格式不受支持。",
	failedAction: "操作未完成，请检查来源后重试。",
	retry: "重试",
	transient: "工作区预览。提问、引用或高亮时会把当前版本保存到文档库。",
	save: "保存副本",
	outline: "目录",
	find: "查找",
	notes: "批注",
	back: "返回",
	next: "更多结果",
	none: "未找到匹配内容",
	page: "页码或标签",
	line: "段落",
	go: "跳转",
	fit: "适合宽度",
	rotate: "顺时针旋转",
	area: "框选",
	clear: "取消选择",
	zoomIn: "放大",
	zoomOut: "缩小",
	ask: "问 Citer",
	quote: "引用",
	highlight: "高亮",
	note: "笔记",
	current: "最近的 Topic",
	fresh: "新 Topic",
	excerpt: "引用：只发送选中的文字",
	access: "问 Citer：模型可以读{where}",
	areaExcerpt: "引用：只发送框选区域",
	pageNumber: "第 {n} 页",
	blockNumber: "第 {n} 段",
	lineNumber: "第 {n} 行",
	pageCount: "{n} 页",
	onePage: "1 页",
	scan: "{n} 页没有文字，可能是扫描页，可用框选提问。",
	oneScan: "1 页没有文字，可能是扫描页，可用框选提问。",
	readNow: "刚刚读过",
	readMinutes: "{n} 分钟前读过",
	readHours: "{n} 小时前读过",
	readDays: "{n} 天前读过",
	more: "更多工具",
	to: "草稿发送到",
	actual: "实际大小",
	previous: "返回上次位置",
	noNotes: "选中文字或框选区域，即可高亮或添加笔记。",
	noOutline: "这份文档没有目录。",
	opening: "正在打开文档…",
	indexing: "正在建立索引",
	searchBooks: "搜索文档标题",
	searchText: "在文档中查找",
	emptyTitle: "文库还是空的",
	errorTitle: "无法打开文档",
	uploading: "正在导入",
	addNote: "添加笔记",
	saveNote: "保存笔记",
	regionHint: "在页面上拖动以框选区域。",
	region: "框选区域",
	noText: "没有可用文字，请尝试框选。",
	unavailable: "原文不可用",
	issue: "草稿未能插入，请先核对 Topic 再重试。",
	close: "关闭"
};
const dictionaries = {
	en,
	zh
};

//#endregion
//#region src/client/reader/surface.tsx
const prefix = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/doc/`;
const Page = (0, react.lazy)(() => require.async("./client.page.js", { deps: ["./client.workspace-reader-src-model.js","./client.shared-ids.js","./client.workspace-reader-src-search.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-topic-icons.js"] }).then((n) => n.page_exports));
function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, t }) {
	const { tab } = useTabInfo();
	const portal = useDocumentPortal();
	const address = tab.contentId;
	(0, react.useEffect)(() => {
		const close = () => forget(address);
		tab.signal.addEventListener("abort", close, { once: true });
		return () => tab.signal.removeEventListener("abort", close);
	}, [
		address,
		tab.signal,
		forget
	]);
	if (!tab.visible) return null;
	const isLibrary = address === prefix + "library";
	const input = route(sessionId, address);
	if (!isLibrary && !input) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		children: t("failed")
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("loading") }),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, {
			sourceId: sessionId,
			client,
			entry,
			input,
			portal,
			title: (name) => setTitle(address, name),
			destination: destination(address),
			revision: tab.navigation.revision,
			t
		}, address)
	});
}
function Citations({ sessionId, messageId, useSessions, isTopic, client, entry, t }) {
	const topic = useSessions((state) => isTopic(state.byId[sessionId]));
	const parent = useSessions((state) => state.byId[sessionId]?.parentId);
	const [rows, setRows] = (0, react.useState)([]);
	(0, react.useEffect)(() => {
		if (!topic || !parent) return;
		const controller = new AbortController();
		client.call("readerCitations", {
			topicId: sessionId,
			messageId
		}, controller.signal).then((result) => {
			if (!controller.signal.aborted) setRows(result.citations);
		}).catch((_unavailableTopic) => void 0);
		return () => controller.abort();
	}, [
		client,
		topic,
		parent,
		sessionId,
		messageId
	]);
	if (!topic || !parent) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: rows.map(({ citationId, title, anchor }) => {
		const part = anchor.parts[0];
		const name = title.split(/[\\/]/u).at(-1) || title;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
			size: "sm",
			title: name,
			"data-citer-citation": citationId,
			onClick: () => entry.openDocument(parent, anchor.documentId, anchor.revision, anchor, name),
			children: [
				name.slice(0, 24),
				" · ",
				part.kind === "page" ? t("pageNumber", { n: part.page }) : t("lineNumber", { n: part.line ?? 1 })
			]
		}, citationId);
	}) });
}

//#endregion
exports.Citations = Citations;
exports.ReaderTab = ReaderTab;
exports.dictionaries = dictionaries;
exports.makeClient = makeClient;
return module.exports; } });
