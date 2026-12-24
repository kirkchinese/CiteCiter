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
	function paper(method, input, signal) {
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
	async function draft(sourceId, validated, intent, target, signal, location, prompt) {
		const prepared = await value(service.prepare({
			sourceId,
			target: target === true ? "new" : target === false ? "active" : target,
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
			prompt,
			summary: {
				title: validated.title,
				label: `${validated.title} · ${location}`,
				body: validated.excerpt || location
			}
		})).ok) throw new Error("Draft unavailable");
	}
	async function removeTopic(topicId, signal) {
		if (!(await value(service.delete({
			topicId,
			confirm: topicId
		}, signal))).deleted) throw new Error("Topic not deleted");
	}
	return {
		call,
		paper,
		follow,
		draft,
		removeTopic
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
	close: "Close",
	PDF_PAGE_LIMIT: "This PDF has more than 5,000 pages, which Citer cannot open.",
	PDF_ENCRYPTED: "This PDF is password-protected. Remove the password and import it again.",
	PDF_DAMAGED: "This PDF is damaged and cannot be read.",
	PDF_COPY_RESTRICTED: "This PDF does not allow copying its text, so Citer cannot read it.",
	paperRun: "Key points",
	paperOriginal: "Page",
	paperMarks: "Marks",
	paperAgain: "Mark another part…",
	areaFull: "Select an area",
	libraryTitle: "Library · {title}",
	start_noWorkspace: "This conversation has no working folder Citer can read, so nothing was sent.",
	tokensLimit: "About {n} tokens expected. Stops by itself at {limit} and keeps the marks so far.",
	tokensLimitCode: "About {n} tokens expected. Stops by itself at {limit} and keeps the matches so far.",
	outcome_budget: "Stopped at {limit} tokens before finishing.",
	outcome_budgetAny: "Stopped at the usage limit before finishing.",
	keptNotes: "The marks so far are kept.",
	keptPairs: "The matches so far are kept.",
	outcome_smaller: "Try a smaller range",
	outcome_files: "None of the files the model asked for could be read, so nothing was matched.",
	outcome_folder: "Folder searched: {folder}",
	outcome_otherFolder: "Try another folder",
	outcome_noPairs: "No implementation of these pages was found.",
	outcome_searched: "Files checked ({n})",
	outcome_noMarks: "Nothing on these pages needed a mark.",
	outcome_otherRange: "Try other pages",
	groupsNotes: "Saved marks",
	groupsCode: "Saved comparisons",
	pageList: "pages {list}",
	groupNotes: "{n} marks",
	groupShow: "Show",
	groupHide: "Hide",
	groupShowing: "Showing",
	groupDeleteNotes: "Delete the {n} marks on {pages}? Its Topic and the questions in it are deleted too; the document stays unchanged.",
	groupDeleteCode: "Delete the {n} matches on {pages}? Its Topic and the questions in it are deleted too; the code and the document stay unchanged.",
	groupDeleteNotesEmpty: "Delete the run on {pages}? Its Topic and the questions in it are deleted too; the document stays unchanged.",
	groupDeleteCodeEmpty: "Delete the comparison of {pages}? Its Topic and the questions in it are deleted too; the code and the document stay unchanged.",
	kind_question: "Question",
	kind_method: "Method",
	kind_reason: "Reason",
	kind_detail: "Detail",
	kind_result: "Result",
	kind_limit: "Limit",
	kind_definition: "Definition",
	kind_theorem: "Theorem",
	kind_example: "Example",
	kind_pitfall: "Pitfall",
	kind_term: "Term",
	verify: "Check the numbers against the page",
	estimated: "Place estimated from the page image",
	askThis: "Ask about this",
	keepNote: "Save to my notes",
	keptNote: "In your notes",
	explainBoard: "Explain on the board",
	explainPrompt: "Explain this on the board: {title}",
	moreMarks: "{n} more",
	markLabel: "Mark {n}: {title}",
	runTitle: "Mark what matters",
	runPage: "This page",
	runSection: "This section",
	runAll: "Whole document",
	pageRange: "pages {a}–{b}",
	pageOne: "page {n}",
	tokens: "about {n} tokens",
	estimating: "Estimating…",
	noTextPages: "{n} pages have no text",
	noTextPage: "1 page has no text",
	modelName: "Model: {name}",
	noModel: "No model is available right now.",
	start: "Start",
	running: "Read {done} of {total} pages",
	stop: "Stop",
	stopped: "Stopped after {done} of {total} pages",
	runFailed: "Stopped by an error after {done} of {total} pages",
	noMarks: "Nothing to mark on these pages.",
	start_noText: "These pages have no text to read.",
	start_noModel: "The current model is unavailable.",
	start_failed: "Could not start. Try again.",
	previousMark: "Previous mark (K)",
	nextMark: "Next mark (J)",
	copy: "Copy",
	copied: "Copied",
	footnotes: "Footnotes",
	runPages: "Pages",
	fromPage: "From page",
	toPage: "To page",
	runLimit: "At most 40 pages per run.",
	language: "en",
	pageWaiting: "Not read yet",
	pageSkipped: "This page was not read",
	modeRead: "Read",
	modeCode: "Compare code",
	openFile: "Open",
	notInPaper: "Not in the paper",
	verdict_same: "Same",
	verdict_variant: "Written differently",
	verdict_differs: "Differs",
	verdict_missing: "Not found",
	verdict_extra: "Not in the paper",
	pairChecked: "Places and line numbers are checked; whether they match is the model’s judgement.",
	searched: "{n} files searched",
	codeSummary: "{n} matched",
	codeSummaryExtra: "{n} matched · {m} not in the paper",
	codeTitle: "Compare with code",
	codeStart: "Start comparing",
	codeFolder: "Folder",
	workspace: "Working folder",
	codeReads: "The model may read the code in the workspace, without changing it.",
	pickedCount: "{n} picked passages",
	clearPicked: "Clear picked",
	pickCode: "Compare code",
	picked: "{n} picked",
	codeEmpty: "Find the code that implements a passage, line by line, and say where it differs from the paper."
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
	close: "关闭",
	PDF_PAGE_LIMIT: "这份 PDF 超过 5,000 页，Citer 无法打开。",
	PDF_ENCRYPTED: "这份 PDF 有密码保护。去掉密码后再导入。",
	PDF_DAMAGED: "这份 PDF 已损坏，无法读取。",
	PDF_COPY_RESTRICTED: "这份 PDF 不允许复制文字，Citer 无法读取。",
	paperRun: "看重点",
	paperOriginal: "原文",
	paperMarks: "重点",
	paperAgain: "再标一段…",
	areaFull: "框选区域",
	libraryTitle: "返回文库 · {title}",
	start_noWorkspace: "读不到这个对话的工作目录，没有发出。",
	tokensLimit: "预计约 {n} token。用到 {limit}还没完成会自动停下，已标出的保留。",
	tokensLimitCode: "预计约 {n} token。用到 {limit}还没完成会自动停下，已对上的保留。",
	outcome_budget: "用到 {limit} token 还没完成，先停下了。",
	outcome_budgetAny: "用量到了这次的上限还没完成，先停下了。",
	keptNotes: "已标出的都保留。",
	keptPairs: "已对上的都保留。",
	outcome_smaller: "换小一点的范围",
	outcome_files: "模型要看的文件都读不到，所以没有对上。",
	outcome_folder: "搜索的文件夹：{folder}",
	outcome_otherFolder: "换个文件夹再试",
	outcome_noPairs: "这几页没有找到对应的实现。",
	outcome_searched: "查过这些文件（{n} 个）",
	outcome_noMarks: "这几页没有需要标出的重点。",
	outcome_otherRange: "换几页再试",
	groupsNotes: "已有的标记",
	groupsCode: "已有的对照",
	pageList: "第 {list} 页",
	groupNotes: "{n} 条标记",
	groupShow: "显示",
	groupHide: "隐藏",
	groupShowing: "正在显示",
	groupDeleteNotes: "删除{pages}的 {n} 条标记？对应的 Topic 及其中的问答也会删除，原文档不变。",
	groupDeleteCode: "删除{pages}的 {n} 处对照？对应的 Topic 及其中的问答也会删除，代码和原文档不变。",
	groupDeleteNotesEmpty: "删除{pages}的这次标记？对应的 Topic 及其中的问答也会删除，原文档不变。",
	groupDeleteCodeEmpty: "删除{pages}的这次对照？对应的 Topic 及其中的问答也会删除，代码和原文档不变。",
	kind_question: "问题",
	kind_method: "方法",
	kind_reason: "原因",
	kind_detail: "细节",
	kind_result: "结果",
	kind_limit: "局限",
	kind_definition: "定义",
	kind_theorem: "定理",
	kind_example: "例子",
	kind_pitfall: "易错",
	kind_term: "术语",
	verify: "数字请对照原文",
	estimated: "位置是按页面图片估计的",
	askThis: "问这个",
	keepNote: "收进我的笔记",
	keptNote: "已在笔记里",
	explainBoard: "用黑板讲",
	explainPrompt: "请用黑板讲讲这一段：{title}",
	moreMarks: "还有 {n} 处",
	markLabel: "第 {n} 处：{title}",
	runTitle: "标出重点",
	runPage: "这一页",
	runSection: "这一节",
	runAll: "整篇",
	pageRange: "第 {a}–{b} 页",
	pageOne: "第 {n} 页",
	tokens: "约 {n} tokens",
	estimating: "正在估计…",
	noTextPages: "{n} 页没有文字",
	noTextPage: "1 页没有文字",
	modelName: "模型：{name}",
	noModel: "当前没有可用的模型。",
	start: "开始",
	running: "已读 {done}/{total} 页",
	stop: "停止",
	stopped: "已停止，读了 {done}/{total} 页",
	runFailed: "出错停下了，读了 {done}/{total} 页",
	noMarks: "这些页没有需要标出的地方。",
	start_noText: "这些页没有文字，无法阅读。",
	start_noModel: "当前模型不可用。",
	start_failed: "没能开始，请重试。",
	previousMark: "上一处（K）",
	nextMark: "下一处（J）",
	copy: "复制",
	copied: "已复制",
	footnotes: "脚注",
	runPages: "指定页",
	fromPage: "起始页",
	toPage: "结束页",
	runLimit: "一次最多 40 页。",
	language: "zh",
	pageWaiting: "还没读到这一页",
	pageSkipped: "这一页没有读",
	modeRead: "阅读",
	modeCode: "对照代码",
	openFile: "打开",
	notInPaper: "论文没写",
	verdict_same: "一致",
	verdict_variant: "写法不同",
	verdict_differs: "不一致",
	verdict_missing: "没找到",
	verdict_extra: "论文没写",
	pairChecked: "位置和行号已核对，是否一致由模型判断。",
	searched: "查过 {n} 个文件",
	codeSummary: "{n} 处对应",
	codeSummaryExtra: "{n} 处对应 · {m} 处论文没写",
	codeTitle: "对照代码",
	codeStart: "开始对照",
	codeFolder: "文件夹",
	workspace: "工作目录",
	codeReads: "模型可以只读查看工作区里的代码。",
	pickedCount: "已选 {n} 处",
	clearPicked: "清除所选",
	pickCode: "对照代码",
	picked: "已选 {n} 处",
	codeEmpty: "找出实现这段文字的代码，逐行对上，并指出和论文不一样的地方。"
};
const dictionaries = {
	en,
	zh
};

//#endregion
//#region src/client/reader/surface.tsx
const prefix = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/doc/`;
const Page = (0, react.lazy)(() => require.async("./client.page.js", { deps: ["./client.workspace-reader-src-model.js","./client.shared-ids.js","./client.workspace-reader-src-search.js","./client.client-follow-ups.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.workspace-lecture-engine-src-version.js","./client.workspace-lecture-engine-src-code-types.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-topic-icons.js"] }).then((n) => n.page_exports));
function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, modelGroups, openFile, t }) {
	const { tab } = useTabInfo();
	const portal = useDocumentPortal();
	const address = tab.contentId;
	const models = (0, react.useMemo)(() => modelGroups(sessionId), [modelGroups, sessionId]);
	const groups = (0, react.useSyncExternalStore)(models.subscribe, models.getSnapshot)?.groups;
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
			t,
			groups,
			openFile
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
