window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.surface.js", deps: ["./client.shared-teacher.js","./client.client-streams.js","./client.client-entries.js","./client.client-ui-buttons.module.css.js","./client.client-float-place.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_addresses = require('./client.shared-teacher.js');
const require_streams = require('./client.client-streams.js');
const require_entries = require('./client.client-entries.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_float_place = require('./client.client-float-place.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

const READABLE_READER_WIDTH = 560;
const WIDEST = 860;
const NARROWEST = 720;
const SMALLEST = 420;
const MARGIN = 16;
const TOP = 56;
function readerFloatRect(viewport, columnLeft) {
	const room = columnLeft - 32;
	const width = Math.min(WIDEST, Math.max(viewport.width - 32, SMALLEST), room >= NARROWEST ? room : Math.max(room, SMALLEST));
	return {
		x: Math.max(MARGIN, Math.min(columnLeft - MARGIN - width, viewport.width - MARGIN - width)),
		y: TOP,
		width,
		height: Math.max(240, viewport.height - TOP - MARGIN)
	};
}
function shouldFloat(paneWidth, floating, fullscreen) {
	return !floating && !fullscreen && paneWidth > 0 && paneWidth < 560;
}
const AUTO_OPEN_QUIET_MS = 6e5;
function autoOpen(input) {
	if (!input.enabled || !input.visible) return "skip";
	if (input.open) return "turn";
	return input.last !== void 0 && input.now - input.last < 6e5 ? "skip" : "open";
}

const KEY = "citeciter.reader.workspaces";
function read(store) {
	let raw;
	try {
		raw = JSON.parse(store.getItem(KEY) ?? "[]");
	} catch (_corrupt) {
		return [];
	}
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item) => {
		if (typeof item !== "object" || item === null) return [];
		const { address, sourceId, path } = item;
		return typeof address === "string" && typeof sourceId === "string" && typeof path === "string" ? [{
			address,
			sourceId,
			path
		}] : [];
	});
}
function rememberWorkspace(store, address, input) {
	if (!store) return;
	const kept = read(store).filter((item) => item.address !== address);
	kept.push({
		address,
		sourceId: input.sourceId,
		path: input.path
	});
	try {
		store.setItem(KEY, JSON.stringify(kept.slice(-24)));
	} catch (_quota) {}
}
function restoreWorkspace(store, address, sourceId) {
	const found = store && read(store).find((item) => item.address === address && item.sourceId === sourceId);
	return found ? {
		sourceId,
		path: found.path
	} : void 0;
}

async function bytesOf(value) {
	return value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : value;
}

async function value(pending) {
	const result = await pending;
	if (!result.ok) throw result.error;
	return result.value;
}
function topicLinks() {
	const links = /* @__PURE__ */ new Map();
	const lost = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	const changed = () => {
		for (const listener of [...listeners]) listener();
	};
	return {
		get: (sourceId, documentId) => links.get(`${sourceId} ${documentId}`),
		set(sourceId, documentId, topicId) {
			const key = `${sourceId} ${documentId}`;
			if (links.get(key) === topicId) return;
			links.delete(key);
			lost.delete(key);
			links.set(key, topicId);
			if (links.size > 200) links.delete(links.keys().next().value);
			changed();
		},
		forget(topicId) {
			let any = false;
			for (const [key, value] of links) if (value === topicId) {
				links.delete(key);
				lost.set(key, topicId);
				any = true;
			}
			while (lost.size > 200) lost.delete(lost.keys().next().value);
			if (any) changed();
		},
		lost: (sourceId, documentId) => lost.get(`${sourceId} ${documentId}`),
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
}
function makeClient(ctx, host, config) {
	const service = ctx.remote.citeciter;
	const links = topicLinks();
	const opened = /* @__PURE__ */ new Map();
	async function call(method, input, signal) {
		const invoke = service[method];
		const result = await value(invoke.call(service, input, signal));
		return result instanceof Blob ? await bytesOf(result) : result;
	}
	async function paper(method, input, signal) {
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
	async function prepare(sourceId, validated, intent, target, signal, location) {
		const label = `${validated.title.split(/[\\/]/u).at(-1) || validated.title} · ${location}`.slice(0, 200);
		const { documentId, revision } = validated.anchor;
		const prepared = await value(service.prepare({
			sourceId,
			target: target === true ? "new" : target,
			document: {
				documentId,
				revision,
				title: validated.title
			},
			evidence: {
				kind: "document",
				selectionId: validated.selectionId,
				intent,
				label
			}
		}, signal));
		if (!prepared.draft) throw new Error("Missing document draft");
		return {
			sourceId,
			topicId: prepared.topicId,
			quote: prepared.draft.quote,
			summary: {
				title: validated.title,
				label,
				body: validated.excerpt || location
			}
		};
	}
	async function draft(sourceId, validated, intent, target, signal, location, prompt) {
		const request = await prepare(sourceId, validated, intent, target, signal, location);
		if (!(await host.draft({
			...request,
			prompt
		})).ok) throw new Error("Draft unavailable");
		return request.topicId;
	}
	const teaching = {
		getSnapshot: () => require_entries.entryEnabled(config.entries?.get(), "teach"),
		subscribe: (listener) => config.entries?.subscribe(listener) ?? (() => {})
	};
	function beside(entry, sourceId, topicId, meta, anchor, explicit) {
		const address = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/doc/${meta.documentId}/${meta.revision}`;
		const open = ctx.sidebarRight.openTabs.getSnapshot().some((tab) => tab.sessionId === sourceId && tab.contentId === address);
		const key = `${topicId} ${meta.documentId}`;
		if (!explicit) {
			const setting = config.boardAutoOpen?.get();
			const now = Date.now();
			const decision = autoOpen({
				enabled: setting !== false,
				visible: anchor === null || !!anchor && anchor.width > 0,
				open,
				last: opened.get(key),
				now
			});
			if (decision === "skip") return;
			if (decision === "open") opened.set(key, now);
		}
		links.set(sourceId, meta.documentId, topicId);
		entry.openDocument(sourceId, meta.documentId, meta.revision, meta.anchor, meta.title, {
			page: meta.page,
			topicId,
			...!open && { beside: anchor && anchor.width > 0 ? anchor : null }
		});
	}
	const float = (tabId, rect) => {
		ctx.sidebarRight.float(tabId, rect);
	};
	async function citation(entry, sourceId, topicId, citationId, anchor) {
		let row;
		try {
			row = (await call("readerCitations", {
				topicId,
				citationIds: [citationId]
			})).citations.find((item) => item.citationId === citationId);
		} catch (_unavailable) {
			row = void 0;
		}
		if (!row) {
			ctx.contextMenus.notify(ctx.locale.bind("citeciterReader")("citationUnknown"), false);
			return;
		}
		const { documentId, revision } = row.anchor;
		const name = row.title.split(/[\\/]/u).at(-1) || row.title;
		const open = ctx.sidebarRight.openTabs.getSnapshot().some((tab) => tab.sessionId === sourceId && tab.contentId === `dsh-resource://${"citeciter"}/doc/${documentId}/${revision}`);
		links.set(sourceId, documentId, topicId);
		entry.openDocument(sourceId, documentId, revision, row.anchor, name, {
			topicId,
			...!open && { beside: anchor && anchor.width > 0 ? anchor : null }
		});
	}
	return {
		call,
		paper,
		follow,
		prepare,
		draft,
		teach: host.teach,
		teaching,
		links,
		beside,
		float,
		citation
	};
}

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
	teach: "Teach me",
	teachTip: "Sends now for a board lecture",
	quote: "Quote",
	highlight: "Highlight",
	note: "Note",
	fresh: "New Topic",
	selectionSends: "Ask and Quote send only the selected text; the model can read the whole document.",
	areaSends: "Ask and Quote send only the selected area; the model can read the whole document.",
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
	indexPart: "{n} of {total} pages indexed, the rest when you open it",
	searchBooks: "Search titles",
	searchText: "Search this document",
	emptyTitle: "Your library is empty",
	errorTitle: "Document unavailable",
	uploading: "Importing",
	addNote: "Add note",
	saveNote: "Save note",
	regionHint: "Drag on a page to select an area.",
	region: "Selected region",
	regionPreparing: "Taking a picture of this area…",
	noText: "No usable text layer. Select an area instead.",
	unavailable: "Source unavailable",
	unreachable: "the connection to DSH is down",
	issue: "Could not insert a draft. Check the Topic before trying again.",
	teachIssue: "Nothing was sent. Try again.",
	close: "Close",
	previewLost: "Citer no longer knows where the file of this tab is. Open the file again; if you asked about it or marked it, it is in the library.",
	openLibrary: "Open library",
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
	planNotes: "Uses {model} to read {pages}.",
	planCode: "Uses {model} to read {pages} and compare it with the code in “{folder}”.",
	remark: "The model on this folder: {text}",
	runWhere: "In “{title}”",
	runWhereNew: "In a new Topic",
	runUseNew: "Use a new Topic",
	runTopicBusy: "“{title}” is answering right now. Start when it is done.",
	start_running: "This Topic is answering right now, so nothing was sent. Start when it is done.",
	groupDeleteNotes: "Delete the {n} marks on {pages}? The conversation stays; the document stays unchanged.",
	groupDeleteCode: "Delete the {n} matches on {pages}? The conversation stays; the code and the document stay unchanged.",
	groupDeleteNotesEmpty: "Delete the run on {pages}? The conversation stays; the document stays unchanged.",
	groupDeleteCodeEmpty: "Delete the comparison of {pages}? The conversation stays; the code and the document stay unchanged.",
	topicGo: "Go to the conversation “{title}”",
	topicChange: "Topic of this document",
	untitledTopic: "New Topic",
	citationUnknown: "This place is not among the cited passages of this conversation.",
	topicNew: "Questions and runs start a new Topic",
	folderSource: "Working folder of this conversation",
	folderDocument: "Repository of the document",
	outcome_budget: "Stopped at {limit} tokens, without cached repeats, before finishing.",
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
	outcome_refusedPairs: "The model found code, but the places or line numbers it gave did not pass the check, so nothing is shown. What it found is in the conversation.",
	outcome_refusedNotes: "The marks the model wrote could not be found on the page, so nothing is shown. What it wrote is in the conversation.",
	outcome_again: "Try again",
	groupsNotes: "Saved marks",
	groupsCode: "Saved comparisons",
	pageList: "pages {list}",
	groupNotes: "{n} marks",
	groupShow: "Show",
	groupHide: "Hide",
	groupShowing: "Showing",
	groupCovered: "Covered by newer runs",
	groupHidden: "Hidden",
	groupAlone: "Shown alone",
	groupSolo: "Only this",
	groupAll: "Show all",
	groupFrom: "From “{title}”",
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
	estimating: "Preparing…",
	noTextPages: "{n} pages have no text",
	noTextPage: "1 page has no text",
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
	codeFolder: "Folder to search first",
	workspace: "Working folder",
	codeReads: "The model reads code without changing it; the code may also lie outside this folder.",
	pickedCount: "{n} picked passages",
	clearPicked: "Clear picked",
	pickCode: "Compare code",
	picked: "{n} picked",
	codeEmpty: "Find the code that implements a passage, line by line, and say where it differs from the paper.",
	runStarting: "Starting…",
	runReading: "Reading {pages}",
	runTokens: "{n} tokens used",
	openTopic: "Open conversation",
	groupTopic: "Chat",
	runResults: "{n} results",
	runBusy: "A comparison is running. Stop it or wait before starting another.",
	startLost: "It started, but this page cannot show it. Open the conversation to follow it.",
	start_archived: "This Topic was archived, so nothing was sent. Start again to use the Topic shown now.",
	start_gone: "This Topic was deleted, so nothing was sent. Start again to use the Topic shown now.",
	linkDeleted: "The earlier Topic was deleted; Citer now uses {next}.",
	linkArchived: "The earlier Topic is archived; until it is restored Citer uses {next}.",
	linkNext: "“{title}”",
	linkNextNew: "a new Topic",
	groupRemoveFailed: "Could not delete this run. Try again.",
	stageCode: "Code",
	codeAgain: "Compare another part…",
	stageMode: "What the page shows",
	runAbout: "The model reads the pages you choose and marks what matters on them, each with a line on why."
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
	transient: "工作区预览。提问、引用或高亮时会把当前版本保存到文库。",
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
	teach: "上黑板讲",
	teachTip: "直接发送，用黑板讲",
	quote: "引用",
	highlight: "高亮",
	note: "笔记",
	fresh: "新 Topic",
	selectionSends: "问 Citer 和引用都只发送选中的文字；模型可以读整份文档。",
	areaSends: "问 Citer 和引用都只发送框选区域；模型可以读整份文档。",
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
	indexPart: "已索引 {n}/{total} 页，打开后继续",
	searchBooks: "搜索文档标题",
	searchText: "在文档中查找",
	emptyTitle: "文库还是空的",
	errorTitle: "无法打开文档",
	uploading: "正在导入",
	addNote: "添加笔记",
	saveNote: "保存笔记",
	regionHint: "在页面上拖动以框选区域。",
	region: "框选区域",
	regionPreparing: "正在截取这块区域…",
	noText: "没有可用文字，请尝试框选。",
	unavailable: "原文不可用",
	unreachable: "和 DSH 的连接断了",
	issue: "草稿未能插入，请先核对 Topic 再重试。",
	teachIssue: "没有发送，请重试。",
	close: "关闭",
	previewLost: "这个标签没有记下文件在哪里。请重新打开那个文件；提问或标记过的，在文库里能找到。",
	openLibrary: "打开文库",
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
	planNotes: "会用 {model} 读{pages}。",
	planCode: "会用 {model} 读{pages}，对照「{folder}」里的代码。",
	remark: "模型对这个文件夹的看法：{text}",
	runWhere: "在「{title}」里进行",
	runWhereNew: "在新 Topic 里进行",
	runUseNew: "改用新 Topic",
	runTopicBusy: "「{title}」正在回答，等它答完再开始。",
	start_running: "这个 Topic 正在回答，没有发出。等它答完再开始。",
	groupDeleteNotes: "删除{pages}的 {n} 条标记？对话会留下，原文档不变。",
	groupDeleteCode: "删除{pages}的 {n} 处对照？对话会留下，代码和原文档不变。",
	groupDeleteNotesEmpty: "删除{pages}的这次标记？对话会留下，原文档不变。",
	groupDeleteCodeEmpty: "删除{pages}的这次对照？对话会留下，代码和原文档不变。",
	topicGo: "回到对话「{title}」",
	topicChange: "这份文档属于哪个 Topic",
	untitledTopic: "新 Topic",
	citationUnknown: "这处引用不在本对话引过的段落里。",
	topicNew: "提问和标记会开一个新 Topic",
	folderSource: "这个对话的工作目录",
	folderDocument: "文档所在的仓库",
	outcome_budget: "用到 {limit} token（不含缓存重读）还没完成，先停下了。",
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
	outcome_refusedPairs: "模型交来的对照没通过核对（位置或行号对不上），所以没有显示。它找到了什么，可以到对话里看。",
	outcome_refusedNotes: "模型写的标记在原文里都核对不上，所以没有显示。它写了什么，可以到对话里看。",
	outcome_again: "再试一次",
	groupsNotes: "已有的标记",
	groupsCode: "已有的对照",
	pageList: "第 {list} 页",
	groupNotes: "{n} 条标记",
	groupShow: "显示",
	groupHide: "隐藏",
	groupShowing: "正在显示",
	groupCovered: "被较新的一组盖住",
	groupHidden: "已隐藏",
	groupAlone: "单独显示",
	groupSolo: "只看这组",
	groupAll: "显示全部",
	groupFrom: "来自「{title}」",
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
	estimating: "正在准备…",
	noTextPages: "{n} 页没有文字",
	noTextPage: "1 页没有文字",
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
	codeFolder: "先找的文件夹",
	workspace: "工作目录",
	codeReads: "模型只读代码，不做改动；代码不在这个文件夹里也能找。",
	pickedCount: "已选 {n} 处",
	clearPicked: "清除所选",
	pickCode: "对照代码",
	picked: "已选 {n} 处",
	codeEmpty: "找出实现这段文字的代码，逐行对上，并指出和论文不一样的地方。",
	runStarting: "正在开始…",
	runReading: "正在读{pages}",
	runTokens: "已用 {n} token",
	openTopic: "在对话里看",
	groupTopic: "对话",
	runResults: "{n} 条结果",
	runBusy: "正在对照。停止它或等它结束，再开始下一次。",
	startLost: "已经开始了，但这一页显示不了。到对话里看进度。",
	start_archived: "这个 Topic 已归档，没有发出。再点一次会用现在显示的 Topic。",
	start_gone: "这个 Topic 已删除，没有发出。再点一次会用现在显示的 Topic。",
	linkDeleted: "原来的 Topic 已删除，接下来会用{next}。",
	linkArchived: "原来的 Topic 已归档，恢复它之前会用{next}。",
	linkNext: "「{title}」",
	linkNextNew: "新 Topic",
	groupRemoveFailed: "没能删掉这一组，请重试。",
	stageCode: "代码对照",
	codeAgain: "再对照一段…",
	stageMode: "页面显示什么",
	runAbout: "模型读你选的页，把要紧的地方标在页上，每处写一句为什么。"
};
const dictionaries = {
	en,
	zh
};

const prefix = `dsh-resource://${require_addresses.RESOURCE_PROTOCOL}/doc/`;
const Page = (0, react.lazy)(() => require.async("./client.page.js", { deps: ["./client.workspace-reader-src-model.js","./client.shared-ids.js","./client.workspace-reader-src-search.js","./client.client-follow-ups.js","./client.client-streams.js","./client.client-topic-title.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-new-id.js","./client.workspace-lecture-engine-src-version.js","./client.workspace-lecture-engine-src-code-types.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.client-voice.js","./client.workspace-lecture-engine-src-player-feed.js","./client.board-page.js","./client.client-topic-icons.js","./client.client-page-places.js"] }).then((n) => n.page_exports));
function storage() {
	try {
		return window.localStorage;
	} catch (_blocked) {
		return;
	}
}
function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, modelGroups, openFile, openTopic, feeds, floats, t }) {
	const { tab, panel, sidebar } = useTabInfo();
	const portal = useDocumentPortal();
	const address = tab.contentId;
	const root = (0, react.useRef)(null);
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
	(0, react.useLayoutEffect)(() => {
		floats.report(sessionId, tab.id, panel.isFloating ? () => {
			const box = root.current?.getBoundingClientRect();
			return box && require_float_place.panelOf(box);
		} : void 0);
		return () => floats.report(sessionId, tab.id, void 0);
	}, [
		floats,
		sessionId,
		tab.id,
		panel.id,
		panel.isFloating
	]);
	(0, react.useLayoutEffect)(() => {
		const hint = destination(address), element = root.current;
		if (hint?.beside === void 0 || element === null) return;
		const anchor = hint.beside;
		delete hint.beside;
		const own = element.getBoundingClientRect(), view = element.ownerDocument.defaultView;
		if (!view || !shouldFloat(own.width, panel.isFloating, sidebar.fullscreen)) return;
		const columnLeft = Math.min(own.left, anchor === null ? own.left - own.width : anchor.left);
		client.float(tab.id, require_float_place.belowTitles(readerFloatRect({
			width: view.innerWidth,
			height: view.innerHeight
		}, Math.max(0, columnLeft)), floats.taken(sessionId), view.innerHeight));
	}, [
		address,
		tab.navigation.revision,
		tab.visible
	]);
	const input = (0, react.useMemo)(() => {
		const routed = route(sessionId, address);
		if (routed && "path" in routed) rememberWorkspace(storage(), address, routed);
		return routed ?? restoreWorkspace(storage(), address, sessionId);
	}, [
		route,
		sessionId,
		address
	]);
	if (!tab.visible) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: root,
		style: {
			minWidth: 0,
			minHeight: 0,
			height: "100%"
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("loading") }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, {
				sourceId: sessionId,
				client,
				entry,
				input,
				lost: !input && address !== prefix + "library",
				portal,
				title: (name) => setTitle(address, name),
				destination: destination(address),
				revision: tab.navigation.revision,
				t,
				groups,
				openFile,
				openTopic,
				feeds
			}, address)
		})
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
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: rows.filter((row) => !row.linked).map(({ citationId, title, anchor }) => {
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
function ReaderStage({ sourceId, topicId, document, destination, portal, leading, onReading, highlight, onPlace, client, t, entry, setTitle, modelGroups, openFile, openTopic, feeds }) {
	const models = (0, react.useMemo)(() => modelGroups(topicId), [modelGroups, topicId]);
	const groups = (0, react.useSyncExternalStore)(models.subscribe, models.getSnapshot)?.groups;
	const input = (0, react.useMemo)(() => ({
		sourceId,
		documentId: document.documentId,
		revision: document.revision
	}), [
		sourceId,
		document.documentId,
		document.revision
	]);
	const address = `${prefix}${document.documentId}/${document.revision}`;
	const hint = (0, react.useMemo)(() => destination !== void 0 && !destination.used ? destination : { topicId }, [topicId, destination]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		style: {
			minWidth: 0,
			minHeight: 0,
			height: "100%"
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("loading") }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, {
				sourceId,
				client,
				entry,
				input,
				portal,
				title: (name) => setTitle(address, name),
				destination: hint,
				revision: destination?.seq ?? 0,
				t,
				groups,
				openFile,
				openTopic,
				feeds,
				leading,
				stage: true,
				onReading,
				highlight,
				onPlace
			}, address)
		})
	});
}

exports.Citations = Citations;
exports.ReaderStage = ReaderStage;
exports.ReaderTab = ReaderTab;
exports.dictionaries = dictionaries;
exports.makeClient = makeClient;
return module.exports; } });
