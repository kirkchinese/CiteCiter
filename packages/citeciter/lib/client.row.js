window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.row.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
let _deepseek_ai_dsh_client_ui_primitives_client = require("@deepseek-ai/dsh-client-ui-primitives/client");

const TOOL_ROWS = [
	"citer_outline",
	"citer_find",
	"citer_read",
	"citer_image",
	"citer_open",
	"paper_page",
	"paper_note",
	"paper_code",
	"read_source_session",
	"citer_profile",
	"board_inspect",
	"workspace_changes"
];
function record(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function parse(text) {
	if (text === void 0) return void 0;
	try {
		return JSON.parse(text);
	} catch (_notJson) {
		return;
	}
}
function page(value) {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : void 0;
}
function count(value) {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : void 0;
}
function words(value, max = 40) {
	if (typeof value !== "string") return void 0;
	const text = value.replace(/\s+/gu, " ").trim();
	return text === "" ? void 0 : text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
function where(...pages) {
	const list = [...new Set(pages.filter((value) => value !== void 0))].sort((a, b) => a - b);
	return list.length ? { pages: list } : void 0;
}
function range(first, last) {
	if (first === void 0) return void 0;
	const end = last ?? first;
	if (end < first || end - first > 100) return void 0;
	return where(...Array.from({ length: end - first + 1 }, (_, i) => first + i));
}
function pageList(pages, join) {
	const runs = [];
	for (let i = 0; i < pages.length; i++) {
		let j = i;
		while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
		runs.push(j > i ? `${pages[i]}–${pages[j]}` : String(pages[i]));
		i = j;
	}
	return runs.join(join);
}
function anchorOf(value) {
	const anchor = record(value);
	const ids = anchor && [
		"documentId",
		"revision",
		"rendition",
		"projectionId"
	].every((key) => typeof anchor[key] === "string" && anchor[key] !== "");
	const parts = Array.isArray(anchor?.parts) ? anchor.parts.map(record) : [];
	const placed = parts.length > 0 && parts.every((part) => part?.kind === "page" ? page(part.page) !== void 0 && Array.isArray(part.boxes) : part?.kind === "flow" && typeof part.unit === "string" && record(part.quote) !== void 0);
	return ids && placed ? anchor : void 0;
}
function documentAt(anchor, title) {
	return anchor && {
		kind: "document",
		documentId: anchor.documentId,
		revision: anchor.revision,
		anchor,
		...title && { title }
	};
}
const FAILURES = [
	["BUDGET_EXHAUSTED", "failBudget"],
	["DENIED", "failDenied"],
	["NO_PAGE", "failNoPage"],
	["NO_TEXT", "failNoText"],
	["STALE_PAGE", "failStalePage"],
	["STALE", "failStale"],
	["INVALID", "failTarget"],
	["NO_VISION", "failVision"],
	["RENDER_UNAVAILABLE", "failRender"],
	["NO_IMAGE", "failNoImage"],
	["PAGE_BUSY", "failBusy"],
	["PAGE_UNAVAILABLE", "failUnavailable"],
	["PAGE_DONE", "failDone"],
	["PAGE_CLOSED", "failClosed"],
	["NOT_FOUND", "failNotFound"],
	["Unavailable while marking", "failMarking"],
	["The user disabled profile updates", "failProfileOff"]
];
function readPages(value) {
	if (typeof value !== "string") return void 0;
	const pages = [];
	for (const part of value.split(",")) {
		const [first, last] = part.trim().split(/[–-]/u).map(Number);
		const run = range(page(first), last === void 0 ? void 0 : page(last));
		if (run === void 0) return void 0;
		pages.push(...run.pages);
	}
	return where(...pages);
}
function failureOf(facts, body) {
	const reported = typeof body?.error === "string" ? body.error : facts.isError ? (facts.text ?? "").replace(/^Error: /u, "") : FAILURES.some(([code]) => facts.text?.startsWith(code)) ? facts.text : void 0;
	if (reported === void 0) return void 0;
	const match = FAILURES.find(([code]) => reported.startsWith(code));
	const read = match?.[1] === "failBudget" ? readPages(body?.read) : void 0;
	return read ? {
		key: "failBudgetRead",
		params: { where: read }
	} : { key: match?.[1] ?? "failed" };
}
const said = (key, params) => params ? {
	key,
	params
} : { key };
const pick = (mode, running, asked, done) => mode === "running" ? running : mode === "asked" ? asked : done;
function readerPlace(stage) {
	const place = record(stage.meta?.place);
	return place && documentAt(anchorOf(place.anchor), words(place.title, 200));
}
const describe = {
	citer_read(stage) {
		const { args, body, mode } = stage;
		const target = record(args.target);
		const items = Array.isArray(body?.items) ? body.items.map(record) : [];
		const asked = range(page(target?.first), page(target?.last));
		const pages = (mode === "done" ? where(...items.map((item) => page(item?.at))) : void 0) ?? asked;
		const key = pages ? mode === "running" ? "reading" : "read" : mode === "running" ? "readingPart" : args.cursor !== void 0 ? "readOn" : args.around !== void 0 ? "readCited" : "readPart";
		const place = readerPlace(stage);
		return {
			icon: "read",
			title: said(key, pages && { where: pages }),
			...place && {
				place,
				action: "actionShow"
			}
		};
	},
	citer_find(stage) {
		const query = words(stage.args.query, 24);
		if (query === void 0) return stage.mode === "running" ? {
			icon: "search",
			title: said("findingAny")
		} : void 0;
		if (stage.mode !== "done") return {
			icon: "search",
			title: said(pick(stage.mode, "finding", "findAsked", "findAsked"), { query })
		};
		const found = Array.isArray(stage.body?.items) ? stage.body.items.length : 0;
		const key = found === 0 ? "findNone" : typeof stage.body?.next === "string" ? "findMore" : "find";
		const place = found ? readerPlace(stage) : void 0;
		return {
			icon: "search",
			title: said(key, {
				query,
				count: found
			}),
			...place && {
				place,
				action: "actionShow"
			}
		};
	},
	citer_outline(stage) {
		if (stage.mode !== "done") return {
			icon: "outline",
			title: said(pick(stage.mode, "outlining", "outlineAsked", "outlineAsked"))
		};
		const found = Array.isArray(stage.body?.items) ? stage.body.items.length : 0;
		return {
			icon: "outline",
			title: said(found ? "outline" : "outlineNone", { count: found })
		};
	},
	citer_image(stage) {
		const shown = where(page(stage.body?.page) ?? page(stage.args.page));
		const key = shown ? pick(stage.mode, "imaging", "imageAsked", "image") : pick(stage.mode, "imagingSelection", "imageSelectionAsked", "imageSelection");
		const place = readerPlace(stage);
		return {
			icon: "image",
			title: said(key, shown && { where: shown }),
			...place && {
				place,
				action: "actionShow"
			}
		};
	},
	citer_open({ args, body, meta, mode }) {
		if (mode !== "done") return {
			icon: "open",
			title: said(pick(mode, "opening", "openAsked", "openAsked"))
		};
		const found = count(meta?.count);
		if (meta?.kind === "reader-found" && found) return {
			icon: "open",
			title: said("openFound", { count: found })
		};
		if (meta?.kind !== "reader-open") return {
			icon: "open",
			title: said("openNot")
		};
		if (typeof meta.documentId !== "string" || typeof meta.revision !== "string" || typeof meta.title !== "string") return void 0;
		if (meta.anchor !== void 0 && anchorOf(meta.anchor) === void 0) return void 0;
		const title = words(meta.title, 60);
		const place = {
			kind: "open",
			meta
		};
		const turned = args.file === void 0 ? where(page(meta.page) ?? page(args.page)) : void 0;
		const pages = count(body?.pages);
		return {
			icon: "open",
			title: turned ? said("openTurn", { where: turned }) : title === void 0 ? said("openUntitled") : pages ? said("open", {
				title,
				pages
			}) : said("openTitle", { title }),
			place,
			action: "actionOpen"
		};
	},
	paper_page({ args, body, meta, mode }) {
		const at = page(body?.page) ?? page(args.page);
		const shown = where(at);
		if (shown === void 0) return mode === "running" ? {
			icon: "read",
			title: said("readingPart")
		} : void 0;
		const title = said(mode === "running" ? "reading" : "read", { where: shown });
		if (meta?.kind !== "paper-read" || typeof meta.documentId !== "string" || typeof meta.revision !== "string") return {
			icon: "read",
			title
		};
		return {
			icon: "read",
			title,
			place: {
				kind: "document",
				documentId: meta.documentId,
				revision: meta.revision,
				page: page(meta.page) ?? at
			},
			action: "actionShow"
		};
	},
	paper_note: paperMarks("mark"),
	paper_code: paperMarks("code"),
	read_source_session({ args, facts, mode }) {
		if (mode === "running") return {
			icon: "source",
			title: said("sourceReading")
		};
		const around = count(args.aroundSeq), from = count(args.fromSeq), through = count(args.throughSeq);
		const text = words(args.aroundText, 24);
		const title = around !== void 0 ? said("sourceAround", { seq: around }) : from !== void 0 && through !== void 0 ? said("sourceRange", {
			from,
			through
		}) : from !== void 0 ? said("sourceFrom", { seq: from }) : text !== void 0 ? said("sourceText", { text }) : said("sourceLatest");
		const shown = mode === "done" ? [...(facts.text ?? "").matchAll(/^### #(\d+) /gmu)].map((match) => Number(match[1])) : [];
		const goal = around ?? from;
		const seq = goal === void 0 ? text === void 0 ? shown.at(-1) : shown[0] : shown.reduce((best, value) => best === void 0 || Math.abs(value - goal) < Math.abs(best - goal) ? value : best, void 0);
		return {
			icon: "source",
			title,
			...seq !== void 0 && {
				place: {
					kind: "source",
					seq
				},
				action: "actionSource"
			}
		};
	},
	citer_profile({ args, mode }) {
		const subject = words(args.subject, 24);
		const named = subject !== void 0 && subject !== "me";
		switch (args.action) {
			case "list": return {
				icon: "profile",
				title: said(pick(mode, "profileWorking", "profileList", "profileList"))
			};
			case "read": return {
				icon: "profile",
				title: mode === "running" ? said("profileWorking") : named ? said("profileRead", { subject }) : said("profileList")
			};
			case "note": return {
				icon: "profile",
				title: mode === "done" ? named ? said("profileNoteSubject", { subject }) : said("profileNote") : said(pick(mode, "profileNoting", "profileNoteAsked", "profileNote"))
			};
			case "remove": return {
				icon: "profile",
				title: said(pick(mode, "profileRemoving", "profileRemoveAsked", "profileRemove"))
			};
			default: return mode === "running" ? {
				icon: "profile",
				title: said("profileWorking")
			} : void 0;
		}
	},
	board_inspect({ facts, mode }) {
		const pictures = mode === "done" ? facts.images ?? 0 : 0;
		return {
			icon: "board",
			title: pictures ? said("boardImages", { count: pictures }) : said(pick(mode, "boardWorking", "boardAsked", "board"))
		};
	},
	workspace_changes({ args, mode }) {
		const files = Array.isArray(args.paths) ? args.paths.length : 0;
		if (mode === "running") return {
			icon: "changes",
			title: said("changesWorking")
		};
		return {
			icon: "changes",
			title: files ? said(mode === "done" ? "changesFiles" : "changesFilesAsked", { count: files }) : said(mode === "done" ? "changes" : "changesAsked")
		};
	}
};
function paperMarks(icon) {
	return ({ args, body, meta, mode }) => {
		const shown = where(page(body?.page) ?? page(meta?.page) ?? page(args.page));
		const code = icon === "code";
		if (shown === void 0) return mode === "running" ? {
			icon,
			title: said(code ? "pairingAny" : "markingAny")
		} : void 0;
		if (mode !== "done") return {
			icon,
			title: said(code ? pick(mode, "pairing", "pairAsked", "pairAsked") : pick(mode, "marking", "markAsked", "markAsked"), { where: shown })
		};
		if (meta?.kind === "paper-files" || meta?.kind === "paper-refused" && meta.files === true) return {
			icon,
			title: said("pairFiles", { where: shown })
		};
		if (meta?.kind !== "paper-update") return Array.isArray(body?.refused) && body.refused.length > 0 ? {
			icon,
			title: said(code ? "pairRefused" : "markRefused", { where: shown })
		} : void 0;
		const items = code ? meta.pairs : meta.notes;
		const accepted = Array.isArray(items) ? items.map(record) : [];
		if (!accepted.length) return {
			icon,
			title: said(code ? "pairedNone" : "markedNone", { where: shown })
		};
		const at = documentAt(accepted.map((item) => anchorOf(record(item?.place)?.anchor)).find(Boolean));
		const place = at && code ? {
			...at,
			code: true
		} : at;
		const files = new Set(accepted.flatMap((item) => Array.isArray(item?.code) ? item.code.map((block) => record(block)?.path) : []).filter((path) => typeof path === "string")).size;
		return {
			icon,
			title: code ? files ? said("pairedFiles", {
				where: shown,
				count: accepted.length,
				files
			}) : said("paired", {
				where: shown,
				count: accepted.length
			}) : said("marked", {
				where: shown,
				count: accepted.length
			}),
			...place && {
				place,
				action: code ? "actionPairs" : "actionMarks"
			}
		};
	};
}
function rowModel(facts) {
	if (!TOOL_ROWS.includes(facts.name)) return void 0;
	const done = facts.phase === "result";
	const parsed = parse(facts.argsRaw);
	if (facts.argsRaw !== void 0 && record(parsed) === void 0) return void 0;
	const args = record(parsed) ?? {};
	const body = record(parse(facts.text));
	const stopped = done && (facts.errorCode === "interrupted" || facts.errorCode === "ABORTED");
	const failure = done && !stopped ? failureOf(facts, body) : void 0;
	const mode = !done ? "running" : stopped || failure ? "asked" : "done";
	const row = describe[facts.name]({
		facts,
		args,
		mode,
		body: mode === "done" ? body : void 0,
		meta: mode === "done" ? record(facts.meta) : void 0
	});
	if (row === void 0) return void 0;
	const state = facts.phase === "preparing" ? "preparing" : !done ? "running" : stopped ? "stopped" : failure ? "error" : "ok";
	return {
		...row,
		state,
		...failure && { failure }
	};
}

var row_module_css_default = {
	"accessory": "Lt1CrW_accessory",
	"body": "Lt1CrW_body",
	"divider": "Lt1CrW_divider",
	"error": "Lt1CrW_error",
	"hidden": "Lt1CrW_hidden",
	"io": "Lt1CrW_io",
	"label": "Lt1CrW_label",
	"leading": "Lt1CrW_leading",
	"link": "Lt1CrW_link",
	"root": "Lt1CrW_root",
	"section": "Lt1CrW_section",
	"sep": "Lt1CrW_sep",
	"stopped": "Lt1CrW_stopped",
	"summary": "Lt1CrW_summary",
	"text": "Lt1CrW_text",
	"title": "Lt1CrW_title"
};

const en = {
	page: "page {pages}",
	pages: "pages {pages}",
	pageJoin: ", ",
	read: "Read {where}",
	reading: "Reading {where}…",
	readingPart: "Reading the document…",
	readPart: "Read a passage",
	readOn: "Read on",
	readCited: "Read around a citation",
	find: "Searched the text for “{query}”: {count} found",
	findMore: "Searched the text for “{query}”: {count} or more",
	findNone: "Searched the text for “{query}”: nothing found",
	findAsked: "Search the text for “{query}”",
	finding: "Searching the text for “{query}”…",
	findingAny: "Searching the text…",
	outline: "Looked at the contents: {count} headings",
	outlineNone: "Looked at the contents: no headings",
	outlineAsked: "Look at the contents",
	outlining: "Looking at the contents…",
	image: "Looked at the picture of {where}",
	imageAsked: "Look at the picture of {where}",
	imaging: "Looking at {where}…",
	imageSelection: "Looked at the selected area",
	imageSelectionAsked: "Look at the selected area",
	imagingSelection: "Looking at the selected area…",
	open: "Opened “{title}”, {pages} pages",
	openTitle: "Opened “{title}”",
	openUntitled: "Opened a document",
	openTurn: "Turned to {where}",
	openNot: "Opened no document",
	openFound: "Found {count} documents, none opened yet",
	openAsked: "Open a document",
	opening: "Opening the document…",
	marked: "Marked {count} key points on {where}",
	markedNone: "Nothing to mark on {where}",
	markRefused: "The marks for {where} did not pass the check",
	markAsked: "Mark {where}",
	marking: "Marking {where}…",
	markingAny: "Marking…",
	paired: "Paired {count} passages of {where} with code",
	pairedFiles: "Paired {count} passages of {where} with code in {files} files",
	pairedNone: "No matching code for {where}",
	pairRefused: "The pairs for {where} did not pass the check",
	pairFiles: "The files for {where} could not be read",
	pairAsked: "Compare {where} with the code",
	pairing: "Comparing {where} with the code…",
	pairingAny: "Comparing with the code…",
	sourceAround: "Looked back at the main conversation near message {seq}",
	sourceRange: "Looked back at messages {from}–{through} of the main conversation",
	sourceFrom: "Looked back at the main conversation from message {seq}",
	sourceText: "Searched the main conversation for “{text}”",
	sourceLatest: "Looked back at the main conversation",
	sourceReading: "Looking back at the main conversation…",
	profileList: "Looked at your profile",
	profileRead: "Read “{subject}” in your profile",
	profileWorking: "Looking at your profile…",
	profileNote: "Noted a point in your profile",
	profileNoteSubject: "Noted a point under “{subject}” in your profile",
	profileNoteAsked: "Note a point in your profile",
	profileNoting: "Noting a point in your profile…",
	profileRemove: "Removed a point from your profile",
	profileRemoveAsked: "Remove a point from your profile",
	profileRemoving: "Removing a point from your profile…",
	board: "Checked the board",
	boardImages: "Checked the board with {count} pictures",
	boardAsked: "Check the board",
	boardWorking: "Checking the board…",
	changes: "Looked at the changes in the workspace",
	changesFiles: "Read the changes of {count} files",
	changesAsked: "Look at the changes in the workspace",
	changesFilesAsked: "Read the changes of {count} files",
	changesWorking: "Looking at the changes…",
	actionShow: "Show",
	actionOpen: "Open",
	actionSource: "Go there",
	actionMarks: "See the marks",
	actionPairs: "See the pairs",
	stopped: "Stopped",
	failBudget: "This turn’s reading allowance is used up",
	failBudgetRead: "This turn’s reading allowance is used up after {where}",
	failDenied: "This part is not open to reading here",
	failNoPage: "Page not found",
	failNoText: "No text there",
	failStale: "The document changed in the meantime",
	failStalePage: "The page changed before it was marked",
	failTarget: "That place does not exist in the document",
	failVision: "The current model cannot look at pictures",
	failRender: "The page could not be drawn",
	failNoImage: "There is no picture to look at here",
	failBusy: "The page is still being handled",
	failAlready: "This page was already read",
	failReadFirst: "The page has to be read first",
	failUnavailable: "The page could not be opened",
	failDone: "This page is already finished",
	failClosed: "This page did not pass the check several times and was set aside",
	failNotFound: "File not found",
	failMarking: "Not available while marking",
	failProfileOff: "Profile updates are turned off",
	failed: "It did not work"
};
const zh = {
	page: "第 {pages} 页",
	pages: "第 {pages} 页",
	pageJoin: "、",
	read: "读{where}",
	reading: "正在读{where}…",
	readingPart: "正在读文档…",
	readPart: "读一段原文",
	readOn: "接着往下读",
	readCited: "读引用的地方",
	find: "在文中找「{query}」，{count} 处",
	findMore: "在文中找「{query}」，至少 {count} 处",
	findNone: "在文中找「{query}」，没找到",
	findAsked: "在文中找「{query}」",
	finding: "正在文中找「{query}」…",
	findingAny: "正在文中找…",
	outline: "看了目录，{count} 条",
	outlineNone: "看了目录，没有标题",
	outlineAsked: "看目录",
	outlining: "正在看目录…",
	image: "看{where}的图",
	imageAsked: "看{where}的图",
	imaging: "正在看{where}…",
	imageSelection: "看选中的区域",
	imageSelectionAsked: "看选中的区域",
	imagingSelection: "正在看选中的区域…",
	open: "打开《{title}》，{pages} 页",
	openTitle: "打开《{title}》",
	openUntitled: "打开了一份文档",
	openTurn: "翻到{where}",
	openNot: "没有打开文档",
	openFound: "找到 {count} 份文档，还没打开",
	openAsked: "打开文档",
	opening: "正在打开文档…",
	marked: "{where}标了 {count} 处重点",
	markedNone: "{where}没有要标的",
	markRefused: "{where}的标注没通过核对",
	markAsked: "标{where}的重点",
	marking: "正在标{where}…",
	markingAny: "正在标重点…",
	paired: "{where}对出 {count} 处",
	pairedFiles: "{where}对出 {count} 处，涉及 {files} 个文件",
	pairedNone: "{where}没有对应的代码",
	pairRefused: "{where}的对照没通过核对",
	pairFiles: "{where}要用的文件读不到",
	pairAsked: "把{where}和代码对照",
	pairing: "正在把{where}和代码对照…",
	pairingAny: "正在和代码对照…",
	sourceAround: "回看主对话第 {seq} 条附近",
	sourceRange: "回看主对话第 {from}–{through} 条",
	sourceFrom: "回看主对话第 {seq} 条起",
	sourceText: "在主对话里找「{text}」",
	sourceLatest: "回看主对话",
	sourceReading: "正在回看主对话…",
	profileList: "看了我的档案",
	profileRead: "看了档案里的「{subject}」",
	profileWorking: "正在看我的档案…",
	profileNote: "记了一条到我的档案",
	profileNoteSubject: "在档案「{subject}」下记了一条",
	profileNoteAsked: "记一条到我的档案",
	profileNoting: "正在记到我的档案…",
	profileRemove: "从档案里删了一条",
	profileRemoveAsked: "从档案里删一条",
	profileRemoving: "正在从档案里删一条…",
	board: "检查了黑板",
	boardImages: "检查了黑板，截了 {count} 张图",
	boardAsked: "检查黑板",
	boardWorking: "正在检查黑板…",
	changes: "看了工作区的改动",
	changesFiles: "看了 {count} 个文件的改动",
	changesAsked: "看工作区的改动",
	changesFilesAsked: "看 {count} 个文件的改动",
	changesWorking: "正在看改动…",
	actionShow: "去看",
	actionOpen: "打开",
	actionSource: "去看",
	actionMarks: "看重点",
	actionPairs: "看对照",
	stopped: "已停止",
	failBudget: "这一轮能读的已用完",
	failBudgetRead: "这一轮能读的已用完，读到了{where}",
	failDenied: "这部分不在能读的范围内",
	failNoPage: "没找到这一页",
	failNoText: "这里没有文字",
	failStale: "文档在这期间变了",
	failStalePage: "这一页变了，没标成",
	failTarget: "文档里没有这个位置",
	failVision: "当前模型看不了图",
	failRender: "这一页画不出来",
	failNoImage: "这里没有可看的图",
	failBusy: "这一页还在处理",
	failAlready: "这一页已经读过",
	failReadFirst: "要先读这一页",
	failUnavailable: "这一页打不开",
	failDone: "这一页已经处理完了",
	failClosed: "这一页几次都没通过核对，先放下了",
	failNotFound: "没找到这个文件",
	failMarking: "标重点时不能用",
	failProfileOff: "档案更新已关闭",
	failed: "没有成功"
};
const dictionaries = {
	en,
	zh
};

const ICONS = {
	read: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconBrowseOutlineRegular, { size: 14 }),
	search: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconSearchOutlineRegular, { size: 14 }),
	outline: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFlatListOutlineRegular, { size: 14 }),
	image: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconScreenshotOutlineRegular, { size: 14 }),
	mark: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconEditOutlineRegular, { size: 14 }),
	code: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCodeOutlineRegular, { size: 14 }),
	source: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconQuoteOutlineRegular, { size: 14 }),
	profile: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconUserOutlineRegular, { size: 14 }),
	board: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconInspectOutlineRegular, { size: 14 }),
	changes: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFilesDiffOutlineRegular, { size: 14 }),
	open: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconFolderOpenOutlineRegular, { size: 14 })
};
const GENERIC_ICON = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconSparkleRegular, { size: 14 });
function factsOf(props) {
	if (props.phase === "preparing") return {
		name: props.toolName,
		phase: "preparing"
	};
	if (props.phase === "start") return {
		name: props.toolName,
		phase: "start",
		argsRaw: props.block.argsRaw
	};
	const { block } = props;
	const content = block.content;
	const text = content.flatMap((part) => part.type === "text" && typeof part.text === "string" ? [part.text] : []).join("\n");
	return {
		name: props.toolName,
		phase: "result",
		text,
		images: content.filter((part) => part.type === "image").length,
		isError: block.isError,
		meta: block.meta,
		...block.call && { argsRaw: block.call.argsRaw },
		...block.error && { errorCode: block.error.code }
	};
}
function outputOf(props, t) {
	if (props.phase !== "result") return null;
	const parts = props.block.content.map((part) => {
		if (part.type === "text") return part.text ?? "";
		const image = part.attachment;
		if (part.type === "image" && image && typeof image.width === "number" && typeof image.height === "number" && typeof image.bytes === "number") return `${String(image.name ?? image.attachmentId)} (${t("row.imageSize", {
			width: image.width,
			height: image.height,
			bytes: image.bytes
		})})`;
		return JSON.stringify(part, null, 2);
	});
	if (parts.length === 0 && props.block.error) parts.push(`${props.block.error.name}: ${props.block.error.code}`);
	return parts.join("\n") || null;
}
function inputOf(props) {
	const raw = props.phase === "start" ? props.block.argsRaw : props.phase === "result" ? props.block.call?.argsRaw : void 0;
	if (!raw) return null;
	try {
		return JSON.stringify(JSON.parse(raw), null, 2);
	} catch (_partialArguments) {
		return raw;
	}
}
function statusOf(state, t) {
	switch (state) {
		case "preparing": return t("row.preparing");
		case "running": return t("row.running");
		case "error": return t("row.failed");
		case "stopped": return t("row.stopped");
		default: return null;
	}
}
function CiterToolRow(props) {
	const { t, tr, toolName, useDisclosure, inspect, sessionId, reader, links } = props;
	const { expanded, toggle } = useDisclosure();
	const source = props.useSessions((state) => state.byId[sessionId]?.parentId ?? void 0);
	const root = (0, react.useRef)(null);
	const box = () => {
		const rect = (root.current?.closest("[data-citeciter-topic]") ?? root.current)?.getBoundingClientRect();
		return rect && {
			left: rect.left,
			width: rect.width
		};
	};
	const facts = factsOf(props);
	let model;
	try {
		model = rowModel(facts);
	} catch (_unexpectedData) {
		model = void 0;
	}
	const state = model?.state ?? (facts.phase === "preparing" ? "preparing" : facts.phase === "start" ? "running" : facts.errorCode === "interrupted" ? "stopped" : facts.isError ? "error" : "ok");
	const say = (text) => {
		const params = {};
		for (const [name, value] of Object.entries(text.params ?? {})) params[name] = typeof value === "object" ? tr(value.pages.length > 1 ? "pages" : "page", { pages: pageList(value.pages, tr("pageJoin")) }) : value;
		return tr(text.key, params);
	};
	const go = (place) => {
		if (place.kind === "source") return source === void 0 ? void 0 : () => {
			links.jump(source, { seq: place.seq });
		};
		if (place.kind === "open") return source === void 0 ? void 0 : () => {
			reader.openBeside(source, sessionId, place.meta, box(), true);
		};
		return () => {
			reader.openDocument(source ?? sessionId, place.documentId, place.revision, place.anchor, place.title, {
				...source !== void 0 && { topicId: sessionId },
				...place.code && { code: true },
				...place.page !== void 0 && { page: place.page }
			});
		};
	};
	const open = model?.state === "ok" && model.place ? go(model.place) : void 0;
	const title = model ? say(model.title) : t("tool.title.generic");
	const input = inputOf(props);
	const output = outputOf(props, t);
	const running = state === "running" || state === "preparing";
	const expandable = !running && (input !== null || output !== null);
	const shown = expanded && expandable;
	const content = model === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: row_module_css_default.sep,
		"data-shimmer-decoration": true,
		"aria-hidden": true
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: row_module_css_default.summary,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.TextShimmer, { children: toolName })
	})] }) : state === "error" || state === "stopped" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: row_module_css_default.sep,
		"data-shimmer-decoration": true,
		"aria-hidden": true
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: `${row_module_css_default.summary} ${state === "error" ? row_module_css_default.error : row_module_css_default.stopped}`,
		children: model.failure ? say(model.failure) : tr(state === "error" ? "failed" : "stopped")
	})] }) : null;
	const accessory = open && model?.action ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: row_module_css_default.accessory,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: row_module_css_default.sep,
			"aria-hidden": true
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: row_module_css_default.link,
			onClick: open,
			children: tr(model.action)
		})]
	}) : void 0;
	const body = (0, react.useMemo)(() => shown ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: row_module_css_default.body,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: row_module_css_default.io,
			children: [
				input !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: row_module_css_default.section,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: row_module_css_default.label,
						children: t("row.input")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: row_module_css_default.text,
						children: input
					})]
				}),
				input !== null && output !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: row_module_css_default.divider,
					"aria-hidden": true
				}),
				output !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: row_module_css_default.section,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: row_module_css_default.label,
						children: t("row.output")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: row_module_css_default.text,
						"data-error": state === "error" || void 0,
						children: output
					})]
				})
			]
		}), inspect !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.InspectButton, {
			label: t("row.inspect"),
			onClick: inspect
		})]
	}) : void 0, [
		shown,
		input,
		output,
		state,
		inspect,
		t
	]);
	const status = statusOf(state, t);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: root,
		className: row_module_css_default.root,
		"data-inspect-scope": true,
		"data-tool": toolName,
		"data-state": state,
		"data-citer-tool": model ? model.icon : "generic",
		children: [status !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: row_module_css_default.hidden,
			children: status
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.DisclosureRow, {
			leadingClassName: row_module_css_default.leading,
			titleClassName: row_module_css_default.title,
			icon: model ? ICONS[model.icon] : GENERIC_ICON,
			title,
			running,
			open: shown,
			expandable,
			expandOnRowClick: true,
			keepContentWhenOpen: true,
			onToggle: toggle,
			collapsedContent: content,
			headerAccessory: accessory,
			children: body
		})]
	});
}
function load(words, reader, links) {
	const tr = words(dictionaries);
	return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CiterToolRow, {
		...props,
		reader,
		links,
		tr
	}) };
}

exports.load = load;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/tools/row.module.css": { text: (context) => `.Lt1CrW_root{flex-direction:column;display:flex}.Lt1CrW_leading{flex-shrink:0}.Lt1CrW_title{text-overflow:ellipsis;white-space:nowrap;flex:0 auto;min-width:0;font-weight:400;display:block;overflow:hidden}.Lt1CrW_sep{background:var(--dsw-alias-label-caption);border-radius:1px;flex:none;width:2px;height:2px;margin:0 8px}.Lt1CrW_summary,.Lt1CrW_link{text-overflow:ellipsis;white-space:nowrap;min-width:0;font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(24px + var(--dsh-content-font-delta,0px));overflow:hidden}.Lt1CrW_summary{flex:1 1 0}.Lt1CrW_accessory{height:calc(24px + var(--dsh-content-font-delta,0px));flex:none;align-items:center;display:flex}.Lt1CrW_accessory .Lt1CrW_sep{margin:0 8px 0 0}.Lt1CrW_link{font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(24px + var(--dsh-content-font-delta,0px));color:var(--dsw-alias-label-tertiary);text-align:left;cursor:pointer;text-underline-offset:3px;background:0 0;border:none;flex:none;margin:0;padding:0;text-decoration:underline 1px dotted;transition:color .1s}@media (hover:hover){.Lt1CrW_link:hover{color:var(--dsw-alias-label-secondary)}}.Lt1CrW_link:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:2px}@media (prefers-reduced-motion:reduce){.Lt1CrW_link{transition:none}}.Lt1CrW_error{color:var(--dsw-alias-state-error-primary)}.Lt1CrW_stopped{color:var(--dsw-alias-state-warn-label)}.Lt1CrW_body{flex-direction:column;display:flex}.Lt1CrW_io{border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-markdown-code-block);font:var(--dsw-font-markdown-code-block-small);grid-template-columns:max-content minmax(0,1fr);column-gap:14px;margin:4px 0 4px 4px;display:grid}.Lt1CrW_section{grid-column:1/-1;grid-template-columns:subgrid;align-items:baseline;max-height:150px;padding:12px 16px;display:grid;overflow-y:auto}.Lt1CrW_label{color:var(--dsw-alias-label-caption);align-self:start;position:sticky;top:0}.Lt1CrW_divider{background:var(--dsw-alias-border-l2);grid-column:1/-1;height:.5px}.Lt1CrW_text{white-space:pre-wrap;word-break:break-word;min-width:0;color:var(--dsw-alias-label-secondary)}.Lt1CrW_text[data-error]{color:var(--dsw-alias-state-error-primary)}.Lt1CrW_hidden{clip:rect(0 0 0 0);white-space:nowrap;width:1px;height:1px;position:absolute;overflow:hidden}` },
} }) });
