window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.board-page.js", deps: ["./client.client-ui-buttons.module.css.js","./client.workspace-lecture-engine-src-version.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.workspace-lecture-engine-src-player-feed.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) {
		__defProp(target, name, {
			get: all[name],
			enumerable: true
		});
	}
	if (!no_symbols) {
		__defProp(target, Symbol.toStringTag, { value: "Module" });
	}
	return target;
};

const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_src = require('./client.workspace-lecture-engine-src-version.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_glue = require('./client.client-ui-glue.js');
const require_board_model = require('./client.client-board-board-model.js');
const require_session = require('./client.workspace-lecture-engine-src-player-feed.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

function codeOutline(scenes, writing) {
	const parts = [];
	const effects = [];
	let overview;
	let plan = [], count = 0;
	const planned = () => {
		while (count < plan.length) parts.push({
			kind: "change",
			title: plan[count],
			n: ++count,
			state: "planned"
		});
	};
	for (const [scene, { spec, beats }] of scenes.entries()) {
		const code = spec.code;
		if (!code) continue;
		if (code.kind === "overview") {
			overview = {
				before: code.before,
				after: code.after
			};
			plan = code.plan ?? [];
		}
		if (code.kind === "change") count = code.n ?? count + 1;
		if (code.kind === "effect") {
			planned();
			effects.push(...code.effects ?? []);
		}
		const first = beats.find((b) => b.spec.code)?.spec.code;
		const location = first?.look ?? first;
		parts.push({
			kind: code.kind,
			title: spec.title,
			scene,
			state: writing && scene === scenes.length - 1 ? "writing" : "ready",
			...code.n ? { n: code.n } : {},
			...code.reason ? { reason: code.reason } : {},
			...first && location ? { place: {
				file: first.file,
				line: location.from,
				...location.to > location.from ? { to: location.to } : {},
				...location.side === "old" ? { side: "old" } : {}
			} } : {}
		});
	}
	planned();
	return {
		parts,
		effects,
		...overview ? { overview } : {}
	};
}

function lineLabel(t, old, from, to = from) {
	const lines = to > from ? `${from}–${to}` : String(from);
	return old && t ? t("beforeLines", { lines }) : lines;
}

function fitChoices(row) {
	delete row.dataset.columns;
	const own = row.offsetHeight;
	const first = row.children[0], last = row.children[row.children.length - 1];
	if (first === void 0 || last === void 0 || last.offsetTop < first.offsetTop + first.offsetHeight) return;
	row.dataset.columns = "";
	if (row.offsetHeight > own) delete row.dataset.columns;
}

var board_page_module_css_default = {
	"ask": "aTi2Zq_ask",
	"board": "aTi2Zq_board",
	"canvas": "aTi2Zq_canvas",
	"caption": "aTi2Zq_caption",
	"choice": "aTi2Zq_choice",
	"choices": "aTi2Zq_choices",
	"container": "aTi2Zq_container",
	"editor": "aTi2Zq_editor",
	"empty": "aTi2Zq_empty",
	"expand": "aTi2Zq_expand",
	"explain": "aTi2Zq_explain",
	"frame": "aTi2Zq_frame",
	"glue": "aTi2Zq_glue",
	"header": "aTi2Zq_header",
	"hint": "aTi2Zq_hint",
	"layout": "aTi2Zq_layout",
	"lecture": "aTi2Zq_lecture",
	"line": "aTi2Zq_line",
	"outline": "aTi2Zq_outline",
	"parts": "aTi2Zq_parts",
	"place": "aTi2Zq_place",
	"question": "aTi2Zq_question",
	"readChoice": "aTi2Zq_readChoice",
	"remainder": "aTi2Zq_remainder",
	"result": "aTi2Zq_result",
	"root": "aTi2Zq_root",
	"scene": "aTi2Zq_scene",
	"scrub": "aTi2Zq_scrub",
	"seat": "aTi2Zq_seat",
	"seatActions": "aTi2Zq_seatActions",
	"seatHead": "aTi2Zq_seatHead",
	"seatLabel": "aTi2Zq_seatLabel",
	"seatSlot": "aTi2Zq_seatSlot",
	"seek": "aTi2Zq_seek",
	"segments": "aTi2Zq_segments",
	"speed": "aTi2Zq_speed",
	"stage": "aTi2Zq_stage",
	"start": "aTi2Zq_start",
	"startIcon": "aTi2Zq_startIcon",
	"startTime": "aTi2Zq_startTime",
	"startTitle": "aTi2Zq_startTitle",
	"status": "aTi2Zq_status",
	"step": "aTi2Zq_step",
	"switch": "aTi2Zq_switch",
	"time": "aTi2Zq_time",
	"timer": "aTi2Zq_timer",
	"transport": "aTi2Zq_transport",
	"upcoming": "aTi2Zq_upcoming",
	"voice": "aTi2Zq_voice",
	"voiceNote": "aTi2Zq_voiceNote",
	"words": "aTi2Zq_words"
};

const en$1 = {
	board: "Board",
	editor: "Editor",
	view: "Lecture view",
	viewFailed: "Could not save the view. Try again.",
	reason: "Why this change?",
	backFailed: "Could not open the conversation. Try again.",
	language: "en",
	openScreen: "Open in browser",
	closeScreen: "Stop sharing",
	launching: "Waiting for the browser…",
	launchFailed: "The browser did not connect. Allow pop-ups and make sure DSH is on this computer, not on another machine or behind a tunnel.",
	reloading: "Browser disconnected. Reload within 30 seconds to resume.",
	watching: "This board is open in your browser.",
	listening: "This board is open in your browser with narration.",
	inBrowser: "Narration is in your browser. Click to play here.",
	voiceInDSH: "Enable narration in DSH first, then click the speaker here to take over.",
	answerInDSH: "Answer in DSH. This window is for viewing only.",
	captions: "Captions",
	full: "Fullscreen",
	exitFull: "Exit fullscreen",
	replaced: "This board was opened in another browser window.",
	disconnected: "Disconnected from DSH. Reload within 30 seconds, or reopen the board from DSH.",
	closed: "This view was closed. Open the board in DSH and choose “Open in browser” again.",
	empty: "No lecture yet. Ask Citer to explain something on the board.",
	play: "Play",
	pause: "Pause",
	expand: "Open a larger floating board",
	teacher: "Waiting for the next step…",
	billing: "Speech synthesis is billed by character. Enable it for all boards?",
	enable: "Enable",
	cancel: "Cancel",
	dismiss: "Dismiss notice",
	renderFailed: "Could not draw the board. Reopen it to try again. {message}",
	mute: "Turn off narration",
	otherWindow: "Audio is playing in another window. Click to play here.",
	takeVoice: "Play audio in this window",
	unmute: "Turn on narration",
	preparing: "Preparing narration…",
	retry: "Retry",
	unlock: "Allow sound",
	voiceBlocked: "The browser paused audio. Click to allow narration.",
	voiceTimeout: "speech synthesis timed out",
	voiceInvalid: "the provider returned incomplete audio",
	voiceSaveFailed: "Could not save the narration setting. Try again.",
	previous: "Previous step",
	next: "Next step",
	continue: "Continue",
	replay: "Replay",
	seek: "Lecture position",
	speed: "Speed",
	speedFailed: "Could not save the playback speed. Try again.",
	outline: "Lecture outline",
	step: "Step {number}",
	ask: "Ask about this moment",
	asked: "The moment is quoted in the Topic composer.",
	askFailed: "The quote could not be placed in the Topic composer.",
	writing: "Writing…",
	held: "A step was rejected; the teacher will rewrite it.",
	ended: "End of lecture",
	check: "Question",
	answer: "Answer: {answer}.",
	answerLabel: "Your answer",
	answerPlaceholder: "Optional answer for your learning profile",
	answerFailed: "Your answer could not be saved.",
	reply: "Answer",
	think: "Continue when ready",
	countdown: "Continues in {seconds}s",
	frozen: "Paused · {seconds}s left",
	correct: "Correct.",
	wrong: "Not quite.",
	showHint: "Hint",
	hint: "Hint: {hint}",
	voiceFailed: "Narration voice is unavailable, so the lecture plays silently: {message}",
	quoteLabel: "Board {time}",
	quoteTitle: "Board · {scene}",
	quoteDetail: "Step {beat} · {time}",
	legacy: "Earlier board",
	classMode: "Class mode",
	classModeExit: "Leave class mode",
	voiceNoService: "this DSH has no speech synthesis (the Read Aloud bundle provides it)",
	voiceSignIn: "speech synthesis needs a DeepSeek sign-in or API key",
	voiceQuota: "the speech service is rate-limited or out of quota",
	voiceOff: "voice narration is off in Citer settings"
};
const zh$1 = {
	board: "黑板",
	editor: "编辑器",
	view: "讲解视图",
	viewFailed: "未能保存讲解视图，请重试。",
	reason: "为什么这么改",
	backFailed: "未能打开主对话，请重试。",
	language: "zh",
	openScreen: "在浏览器中打开",
	closeScreen: "停止共享",
	launching: "正在等待浏览器连接…",
	launchFailed: "浏览器未连接。请允许弹出窗口，并确认 DSH 运行在本机，没有通过隧道连接其他电脑。",
	reloading: "浏览器已断开，30 秒内刷新浏览器页面可恢复。",
	watching: "黑板已在浏览器中打开。",
	listening: "黑板已在浏览器中打开，声音在浏览器播放。",
	inBrowser: "声音在浏览器播放，点击切换到这里",
	voiceInDSH: "请先在 DSH 开启语音旁白，再点击这里的扬声器接管声音。",
	answerInDSH: "这里仅供观看，请在 DSH 中作答。",
	captions: "字幕",
	full: "全屏",
	exitFull: "退出全屏",
	replaced: "黑板已在另一个浏览器窗口中打开。",
	disconnected: "与 DSH 的连接已断开。请在 30 秒内刷新，或从 DSH 重新打开。",
	closed: "此页面已关闭。请回到 DSH 的黑板，重新选择“在浏览器中打开”。",
	empty: "还没有板书。可以请 Citer 用黑板讲解。",
	play: "播放",
	pause: "暂停",
	expand: "在悬浮窗中放大黑板",
	teacher: "正在等老师写下一步…",
	billing: "语音合成按字数计费。为所有黑板开启语音旁白？",
	enable: "开启",
	cancel: "取消",
	dismiss: "关闭提示",
	renderFailed: "板书绘制失败，请重开黑板后再试。{message}",
	mute: "关闭语音旁白",
	otherWindow: "正在另一个窗口播放声音，点击切换到这里",
	takeVoice: "在这个窗口播放声音",
	unmute: "开启语音旁白",
	preparing: "正在准备语音…",
	retry: "重试",
	unlock: "允许播放",
	voiceBlocked: "浏览器暂停了声音，点击后可播放语音旁白。",
	voiceTimeout: "语音合成超时",
	voiceInvalid: "语音服务返回的音频不完整",
	voiceSaveFailed: "语音设置保存失败，请重试。",
	previous: "上一步",
	next: "下一步",
	continue: "继续",
	replay: "重播",
	seek: "讲解进度",
	speed: "速度",
	speedFailed: "未能保存播放速度，请重试。",
	outline: "讲解提纲",
	step: "第 {number} 步",
	ask: "就此刻提问",
	asked: "已把此刻放入 Topic 输入框。",
	askFailed: "无法把引用放入 Topic 输入框。",
	writing: "正在板书…",
	held: "有一步未通过检查，老师会重写。",
	ended: "讲解结束",
	check: "小问题",
	answer: "答案是：{answer}。",
	answerLabel: "你的回答",
	answerPlaceholder: "可选，回答会记入学习档案",
	answerFailed: "回答未能保存。",
	reply: "回答",
	think: "想好了再继续",
	countdown: "{seconds} 秒后继续",
	frozen: "已暂停 · 剩 {seconds} 秒",
	correct: "答对了。",
	wrong: "这次答错了。",
	showHint: "提示",
	hint: "提示：{hint}",
	voiceFailed: "讲解语音不可用，改为静音播放：{message}",
	quoteLabel: "黑板 {time}",
	quoteTitle: "黑板 · {scene}",
	quoteDetail: "第 {beat} 步 · {time}",
	legacy: "旧版黑板",
	classMode: "上课模式",
	classModeExit: "退出上课模式",
	voiceNoService: "这个 DSH 没有语音合成（由“朗读”组件提供）",
	voiceSignIn: "语音合成需要登录 DeepSeek 账号或配置 API key",
	voiceQuota: "语音服务限流或额度不足",
	voiceOff: "Citer 设置中未开启语音旁白"
};
const dictionaries$1 = {
	en: en$1,
	zh: zh$1
};

const en = {
	explain: "Explain these changes",
	board: "Board",
	editor: "Editor",
	changes: "Changes",
	overview: "Overview",
	before: "Before",
	after: "Now",
	files: "{count} files",
	oneFile: "1 file",
	parts: "Walkthrough",
	effects: "Affected code",
	related: "Related files",
	check: "Check",
	ok: "No change needed",
	planned: "Planned",
	writing: "Writing…",
	sendBack: "Send back to main chat",
	diff: "Diff",
	hunks: "Changed sections only",
	part: "Change {n} of {count}",
	line: "Ln {line}",
	beforeLines: "{lines} (before)",
	next: "Next change (F8)",
	explorer: "Files and parts",
	reason: "Why this change?",
	ask: "Ask about this line",
	open: "Open file",
	lineRemoved: "Line removed",
	resume: "Back to lecture",
	minimap: "File overview",
	loading: "Loading code…",
	empty: "No lines to show.",
	failed: "Could not load the code.",
	retry: "Retry",
	binary: "Binary file. No source to display.",
	oversized: "This file was too large to include.",
	protected: "Protected file. Only the name was included.",
	secret: "Part of this change looks like a key. Only the name was included.",
	private: "Credentials file. Only the name was included.",
	link: "This path is a link to elsewhere. Only the name was included.",
	special: "Not a regular file. Only the name was included.",
	missing: "The file is gone and its change could not be rebuilt.",
	generated: "Generated file. Only the name was included.",
	unselected: "This file was not selected for the lecture.",
	limit: "This file exceeded the lecture size limit.",
	unavailable: "No code is available for this file."
};
const zh = {
	explain: "讲讲这次改动",
	board: "黑板",
	editor: "编辑器",
	changes: "这次改动",
	overview: "概览",
	before: "以前",
	after: "现在",
	files: "{count} 个文件",
	oneFile: "1 个文件",
	parts: "逐处讲",
	effects: "会影响到",
	related: "相关文件",
	check: "要确认",
	ok: "不用改",
	planned: "待讲",
	writing: "正在写…",
	sendBack: "回传主对话",
	diff: "改动对比",
	hunks: "仅显示改动片段",
	part: "第 {n} 处，共 {count} 处",
	line: "第 {line} 行",
	beforeLines: "{lines}（改前）",
	next: "下一处改动 (F8)",
	explorer: "文件和讲解目录",
	reason: "为什么这么改",
	ask: "问这一行",
	open: "打开文件",
	lineRemoved: "这一行已删除",
	resume: "回到讲解",
	minimap: "文件缩略图",
	loading: "正在加载代码…",
	empty: "没有可显示的代码行。",
	failed: "无法加载代码。",
	retry: "重试",
	binary: "这是二进制文件，无法显示源码。",
	oversized: "文件太大，未收录代码。",
	protected: "文件受保护，只收录了文件名。",
	secret: "改动里有像密钥的内容，只收录了文件名。",
	private: "这是凭据文件，只收录了文件名。",
	link: "这个路径链接到别处，只收录了文件名。",
	special: "不是普通文件，只收录了文件名。",
	missing: "文件已不在，改动无法还原。",
	generated: "自动生成的文件，只收录了文件名。",
	unselected: "讲解时未选中此文件。",
	limit: "超出本次讲解的容量限制，未收录代码。",
	unavailable: "此文件没有可用的代码。"
};
const dictionaries = {
	en,
	zh
};

var board_page_exports = /* @__PURE__ */ __exportAll({
	codeDictionaries: () => dictionaries,
	default: () => BoardPage,
	dictionaries: () => dictionaries$1
});
const Editor = (0, react.memo)((0, react.lazy)(() => require.async("./client.editor.js", { deps: ["./client.shared-ids.js","./client.shared-code.js","./client.workspace-lecture-engine-src-version.js","./client.workspace-lecture-engine-src-code-types.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.client-streams.js","./client.client-voice.js","./client.workspace-lecture-engine-src-player-feed.js","./client.board-page.js","./client.parts.js"] })));
const Parts = (0, react.memo)((0, react.lazy)(() => require.async("./client.parts.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.workspace-lecture-engine-src-version.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.client-streams.js","./client.client-voice.js","./client.workspace-lecture-engine-src-player-feed.js","./client.board-page.js"] })));
function Glyph({ d }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		width: "16",
		height: "16",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.3",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		focusable: "false",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d })
	});
}
const PLAY = "M5 3.5v9l7-4.5-7-4.5Z";
const PAUSE = "M5.5 3.5v9M10.5 3.5v9";
const PREVIOUS = "M4 3.5v9M12 3.5 6.5 8l5.5 4.5v-9Z";
const NEXT = "M12 3.5v9M4 3.5 9.5 8 4 12.5v-9Z";
const ENTER_CLASS = "M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10";
const LEAVE_CLASS = "M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5";
const OPEN_BROWSER = "M7 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9M9 2h5v5M14 2 7 9";
const SPEAKER = "M2 6h2.5L8 3v10l-3.5-3H2Z";
const VOICE_ICONS = {
	off: `${SPEAKER} M10.5 6.5l3 3m0-3-3 3`,
	elsewhere: `${SPEAKER} M10 5h4v6h-4Z`,
	on: `${SPEAKER} M10.5 6a3 3 0 0 1 0 4M12.5 4a6 6 0 0 1 0 8`,
	preparing: `${SPEAKER} M10 8h.1m2 0h.1m2 0h.1`,
	blocked: `${SPEAKER} M11 6v4m2.5-4v4`,
	failed: `${SPEAKER} M12 4v4.5m0 2.5v.1`
};
function BoardPage(props) {
	const { client, topicId } = props;
	const [session, setSession] = (0, react.useState)(null);
	(0, react.useEffect)(() => {
		const created = new require_session.BoardSession(client, topicId);
		created.start();
		setSession(created);
		return () => {
			created.dispose();
			setSession(null);
		};
	}, [client, topicId]);
	if (session === null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: board_page_module_css_default.status,
		children: props.t("loading")
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RenderSession.Provider, {
		value: session,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Board, {
			...props,
			session
		})
	});
}
const RenderSession = (0, react.createContext)(null);
function Formula({ tex }) {
	const session = (0, react.useContext)(RenderSession);
	const [layout, setLayout] = (0, react.useState)(null);
	(0, react.useEffect)(() => session?.formula(tex, setLayout), [session, tex]);
	const label = require_src.plainMath(tex);
	if (!layout?.width || !layout.glyphs.length) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: label });
	const height = layout.ascent + layout.descent;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		role: "img",
		"aria-label": label,
		viewBox: `0 ${-layout.ascent} ${layout.width} ${height}`,
		style: {
			width: `${layout.width}em`,
			height: `${height}em`,
			verticalAlign: `${-layout.descent}em`,
			maxWidth: "100%"
		},
		fill: "currentColor",
		children: layout.glyphs.map((g, i) => g.d ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: g.d }, i) : g.text && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("text", {
			x: g.box[0] + g.box[2] / 2,
			y: g.text.y,
			fontSize: g.text.size,
			textAnchor: "middle",
			fontWeight: g.text.bold ? "bold" : void 0,
			children: g.text.value
		}, i))
	});
}
function Rich({ text }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: require_src.parseRich(text).lines.map((line, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [i > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}), richLine(line)] }, i)) });
}
function richLine(line) {
	const head = line.map(() => 0), tail = line.map(() => 0);
	line.forEach((segment, j) => {
		if (segment.t !== "math") return;
		const before = line[j - 1], after = line[j + 1];
		if (before?.t === "text") tail[j - 1] = require_glue.touching(before.s, require_glue.OPENING, true);
		if (after?.t === "text") head[j + 1] = require_glue.touching(after.s, require_glue.CLOSING, false);
	});
	const piece = (j, from, to, key) => {
		const segment = line[j];
		if (segment?.t !== "text" || from >= to) return null;
		const s = segment.s.slice(from, to);
		return segment.bold ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: s }, key) : s;
	};
	return line.map((segment, j) => {
		if (segment.t === "text") return piece(j, head[j], segment.s.length - tail[j], `${j}`);
		const formula = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Formula, { tex: segment.tex }, `${j}:${segment.tex}`);
		const before = tail[j - 1] ?? 0, after = head[j + 1] ?? 0;
		if (!before && !after) return formula;
		const prev = line[j - 1];
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: board_page_module_css_default.glue,
			children: [
				piece(j - 1, prev?.t === "text" ? prev.s.length - before : 0, prev?.t === "text" ? prev.s.length : 0, "before"),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Formula, { tex: segment.tex }),
				piece(j + 1, 0, after, "after")
			]
		}, `${j}:${segment.tex}`);
	});
}
const plain = (text) => text.replace(/\$([^$]+)\$/gu, (_, tex) => require_src.plainMath(tex));
function Seat({ kind, motion, children }) {
	const ref = (0, react.useRef)(null);
	const height = (0, react.useRef)(void 0);
	(0, react.useLayoutEffect)(() => {
		const el = ref.current;
		if (el === null) return;
		const before = height.current;
		const after = el.offsetHeight;
		height.current = after;
		const observer = new ResizeObserver(() => {
			height.current = el.offsetHeight;
		});
		observer.observe(el);
		const animation = motion && before !== void 0 && before !== after && !matchMedia("(prefers-reduced-motion: reduce)").matches ? el.animate([{ height: `${before}px` }, { height: `${after}px` }], {
			duration: 200,
			easing: "cubic-bezier(0.4, 0, 0.2, 1)"
		}) : null;
		return () => {
			observer.disconnect();
			animation?.cancel();
		};
	}, [kind, motion]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: board_page_module_css_default.seatSlot,
		ref,
		children
	});
}
function Board(props) {
	const { session, settings, t } = props;
	const player = session.player;
	const snapshot = (0, react.useSyncExternalStore)((0, react.useCallback)((listener) => player.subscribe(listener), [player]), () => player.getSnapshot());
	const view = (0, react.useSyncExternalStore)(session.subscribe, session.getView);
	const frame = (0, react.useRef)(null);
	const [inView, setInView] = (0, react.useState)(true);
	const [pageVisible, setPageVisible] = (0, react.useState)(() => document.visibilityState === "visible");
	const [notice, setNotice] = (0, react.useState)(null);
	const [billing, setBilling] = (0, react.useState)(false);
	const [acknowledged, setAcknowledged] = (0, react.useState)(settings.boardVoice);
	const [saving, setSaving] = (0, react.useState)(false);
	const [savingSpeed, setSavingSpeed] = (0, react.useState)(false);
	const changeSpeed = async (rate) => {
		if (props.viewer) {
			player.setRate(rate);
			return;
		}
		if (savingSpeed) return;
		setSavingSpeed(true);
		if (await props.client.speed?.(rate).catch((_writeFailed) => false)) player.setRate(rate);
		else setNotice(t("speedFailed"));
		setSavingSpeed(false);
	};
	const [opening, setOpening] = (0, react.useState)(false);
	const [feedback, setFeedback] = (0, react.useState)(null);
	const board = (0, react.useRef)(null);
	const timeline = player.timeline();
	const fallback = t("untitled");
	const names = (0, react.useMemo)(() => require_board_model.sceneNames(timeline.scenes, fallback), [timeline.scenes, fallback]);
	const { material } = view;
	const [mode, setMode] = (0, react.useState)(settings.codeView);
	const [switching, setSwitching] = (0, react.useState)(false);
	(0, react.useEffect)(() => setMode(settings.codeView), [settings.codeView]);
	const changeView = async (next) => {
		if (next === mode || switching) return;
		setMode(next);
		if (props.viewer) return;
		setSwitching(true);
		if (!await props.client.codeView?.(next).catch(() => false)) {
			setMode(settings.codeView);
			setNotice(t("viewFailed"));
		}
		setSwitching(false);
	};
	const outline = (0, react.useMemo)(() => {
		if (view.preview && !timeline.scenes.length) {
			const { title, before, after, plan } = view.preview;
			return codeOutline([{
				spec: {
					title,
					code: {
						kind: "overview",
						before,
						after,
						plan
					}
				},
				beats: []
			}], true);
		}
		return codeOutline(timeline.scenes, !!timeline.scenes.at(-1)?.beats.some((b) => b.provisional));
	}, [timeline.scenes, view.preview]);
	const beatIndex = snapshot.beat?.index;
	const moment = (0, react.useMemo)(() => {
		if (beatIndex === void 0) return null;
		const beat = timeline.beats[beatIndex];
		if (!beat) return null;
		const part = outline.parts.findIndex((p) => p.scene === beat.scene);
		if (part < 0) return null;
		return {
			part,
			beat: beatIndex,
			text: beat.info.text,
			shot: timeline.scenes[beat.scene]?.beats[beat.local]?.spec.code
		};
	}, [
		beatIndex,
		outline,
		timeline
	]);
	const active = moment && outline.parts[moment.part];
	const lectureTitle = props.topicTitle ?? outline.parts.find((p) => p.kind === "overview")?.title ?? props.tCode?.("changes");
	const file = moment?.shot && material?.files.find((f) => f.key === moment.shot?.file);
	const locationRange = moment?.shot?.look ?? moment?.shot;
	const line = locationRange?.from;
	const old = file?.status === "deleted" || locationRange?.side === "old";
	const path = old ? file?.from ?? file?.path : file?.path;
	const { ask: askDraft, openFile, openReason, sendBack, sourceId, topicId, tCode } = props;
	const locationLabel = path && line ? `${path.split(/[/\\]/u).at(-1)}:${lineLabel(tCode, old, line, locationRange.to)}` : void 0;
	const actions = (0, react.useMemo)(() => ({
		seekPart(index) {
			const scene = outline.parts[index]?.scene;
			if (scene === void 0) return;
			player.pause();
			player.seek(timeline.sceneStart[scene]);
		},
		...openFile ? { openFile(path, line) {
			player.pause();
			openFile(sourceId, path, line);
		} } : {},
		...openReason ? { openReason(seq) {
			player.pause();
			openReason(sourceId, seq).catch(() => setNotice(t("backFailed")));
		} } : {},
		...askDraft ? { ask({ path, line, to, code, side }) {
			player.pause();
			const detail = lineLabel(tCode, side === "old", line, to);
			const label = `${path}:${detail}`;
			askDraft(sourceId, topicId, `${label}\n${code}`, {
				label,
				title: path,
				detail,
				body: code
			}).then((result) => setNotice(result.ok ? t("asked") : t("askFailed")), () => setNotice(t("askFailed")));
		} } : {},
		...sendBack ? { sendBack() {
			player.pause();
			const text = [
				outline.overview && `${outline.overview.before} → ${outline.overview.after}`,
				...outline.parts.flatMap((p) => {
					if (p.kind !== "change" || p.scene === void 0) return [];
					const note = timeline.scenes[p.scene]?.beats.findLast((b) => b.spec.code?.note)?.spec.code?.note;
					return [`${p.n}. ${p.title}${note ? ` · ${note}` : ""}`];
				}),
				...outline.effects.map((e) => `${tCode?.(e.verdict)} · ${e.path}:${e.line} · ${e.text}`)
			].filter(Boolean).join("\n");
			sendBack(topicId, text || outline.parts[0]?.title || fallback).catch(() => setNotice(t("backFailed")));
		} } : {}
	}), [
		player,
		outline,
		timeline,
		openFile,
		openReason,
		askDraft,
		sendBack,
		sourceId,
		topicId,
		tCode,
		t,
		fallback
	]);
	const code = material && tCode && outline.parts.length ? {
		material,
		moment,
		outline,
		actions,
		t: tCode
	} : null;
	const editor = !!code && mode === "editor";
	const pause = (0, react.useCallback)(() => player.pause(), [player]);
	const resume = (0, react.useCallback)(() => session.play(), [session]);
	(0, react.useEffect)(() => {
		session.setVoice(settings.boardVoice);
	}, [session, settings.boardVoice]);
	(0, react.useEffect)(() => {
		props.scene(props.topicId, require_board_model.sceneTitle(snapshot.scene?.title));
	}, [
		props.scene,
		props.topicId,
		snapshot.scene?.title
	]);
	(0, react.useEffect)(() => () => {
		props.scene(props.topicId, void 0);
	}, [props.scene, props.topicId]);
	(0, react.useEffect)(() => {
		player.setRate(settings.boardSpeed);
	}, [player, settings.boardSpeed]);
	(0, react.useEffect)(() => {
		player.setMotion(settings.boardMotion);
	}, [player, settings.boardMotion]);
	(0, react.useEffect)(() => {
		session.setVisible(props.visible && inView && pageVisible, editor);
	}, [
		session,
		props.visible,
		inView,
		pageVisible,
		editor
	]);
	(0, react.useEffect)(() => {
		if (props.playRequest !== void 0) session.playCall(props.playRequest);
	}, [session, props.playRequest]);
	(0, react.useEffect)(() => {
		const box = frame.current;
		if (box === null) return;
		const canvas = document.createElement("canvas");
		canvas.className = board_page_module_css_default.canvas ?? "";
		canvas.setAttribute("aria-hidden", "true");
		box.prepend(canvas);
		const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
		const rect = box.getBoundingClientRect();
		const detach = session.attach(canvas, Math.max(1, Math.round(rect.width * dpr)), Math.max(1, Math.round(rect.height * dpr)));
		const resize = new ResizeObserver((entries) => {
			const entry = entries[0];
			if (entry === void 0) return;
			if (props.viewer) board.current?.style.setProperty("--citer-canvas-width", `${entry.contentRect.width}px`);
			const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
			session.resize(Math.max(1, Math.round(entry.contentRect.width * ratio)), Math.max(1, Math.round(entry.contentRect.height * ratio)));
		});
		resize.observe(box);
		const intersection = new IntersectionObserver((entries) => {
			setInView(entries.some((entry) => entry.isIntersecting));
		});
		intersection.observe(board.current ?? box);
		const visibility = () => {
			setPageVisible(document.visibilityState === "visible");
		};
		document.addEventListener("visibilitychange", visibility);
		return () => {
			document.removeEventListener("visibilitychange", visibility);
			intersection.disconnect();
			resize.disconnect();
			detach();
			canvas.remove();
		};
	}, [session]);
	const playing = snapshot.state === "playing" || snapshot.state === "buffering" || snapshot.state === "waiting-teacher";
	const waiting = snapshot.state === "waiting-student";
	const timeout = snapshot.check === null && settings.boardCheckTimeout !== 0 ? 10 : settings.boardCheckTimeout;
	const respond = (answer, correct) => {
		const { scene, beat, check } = snapshot;
		if (!waiting || player.getSnapshot().state !== "waiting-student") return;
		if (check !== null && scene !== null && beat !== null) {
			const expected = check.answer === void 0 ? void 0 : check.choices?.[check.answer];
			const text = [
				correct === void 0 ? "" : correct ? t("correct") : t("wrong"),
				expected === void 0 || correct ? "" : t("answer", { answer: expected }),
				check.explain
			].filter(Boolean).join(" ");
			setFeedback(text ? {
				text,
				start: snapshot.t,
				end: snapshot.t + require_board_model.readingTime(plain(text)) * snapshot.rate,
				beat: beat.index,
				correct
			} : null);
			if (answer !== void 0 && props.client.answer) props.client.answer({
				topicId: props.topicId,
				sceneId: scene.id,
				beatId: beat.id,
				question: check.ask,
				answer,
				correct
			}).catch((_lost) => false).then((saved) => {
				if (!saved) setNotice(t("answerFailed"));
			});
		}
		if (board.current?.contains(document.activeElement)) board.current.focus({ preventScroll: true });
		session.continue();
	};
	const showFeedback = feedback !== null && snapshot.t >= feedback.start && snapshot.t < feedback.end && !waiting;
	(0, react.useEffect)(() => {
		if (feedback && !showFeedback && !waiting) setFeedback(null);
	}, [
		feedback,
		showFeedback,
		waiting
	]);
	const remoteVoice = settings.boardVoice && view.speaker !== "here";
	const voice = saving || snapshot.state === "buffering" ? "preparing" : remoteVoice ? "elsewhere" : view.voice.state;
	const voiceLabel = remoteVoice ? t(view.speaker === "browser" ? "inBrowser" : view.speaker === "elsewhere" ? "otherWindow" : "takeVoice") : settings.boardVoice ? t("mute") : t("unmute");
	const changeVoice = async (on) => {
		if (saving) return;
		if (!props.viewer && on && !settings.boardVoice && !acknowledged && !billing) {
			setBilling(true);
			return;
		}
		setBilling(false);
		setSaving(true);
		setNotice(null);
		if ((!on || await session.takeVoice()) && (on === settings.boardVoice || await props.client.voice(on).catch((_unavailable) => false))) setAcknowledged(true);
		else setNotice(t(props.viewer ? "voiceInDSH" : "voiceSaveFailed"));
		setSaving(false);
	};
	const ask = async () => {
		if (!props.ask) return;
		const moment = player.moment();
		if (moment === null) return;
		player.pause();
		const time = require_board_model.clock(moment.t);
		const beat = snapshot.beat === null ? moment.beat : String(snapshot.beat.index + 1);
		const name = require_board_model.sceneTitle(moment.sceneTitle);
		const title = name === void 0 ? names[player.getSnapshot().scene?.index ?? 0] ?? fallback : t("quoteTitle", { scene: name });
		const detail = t("quoteDetail", {
			beat,
			time
		});
		const visible = await player.describe();
		const body = [moment.narration, visible].filter((part) => part !== "").join("\n");
		const quote = `${title} · ${detail}\n${body}`.trim();
		const result = await props.ask(props.sourceId, props.topicId, quote, {
			label: t("quoteLabel", { time }),
			title,
			detail,
			body
		});
		setNotice(result.ok ? t("asked") : t("askFailed"));
	};
	const local = !props.viewer && [
		"localhost",
		"127.0.0.1",
		"[::1]"
	].includes(location.hostname);
	const screen = async (open) => {
		if (!local || !props.client.screen || opening) return;
		setOpening(true);
		try {
			const position = player.position(true);
			const url = await props.client.screen({
				topicId: props.topicId,
				options: open ? {
					speed: snapshot.rate,
					captions: settings.boardCaptions,
					countdown: settings.boardCheckTimeout,
					language: t("language") === "zh" ? "zh" : "en",
					motion: settings.boardMotion,
					...code ? {
						codeView: mode,
						title: lectureTitle?.slice(0, 200),
						dark: board.current?.ownerDocument.body.hasAttribute("data-ds-dark-theme") ?? false
					} : {},
					...position ? { position } : {}
				} : null
			});
			if (url && open) window.open(url, "_blank", "noopener,noreferrer");
		} catch (_unavailable) {
			setNotice(t("launchFailed"));
		} finally {
			setOpening(false);
		}
	};
	const onKey = (event) => {
		if (event.key === "Escape" && props.classMode.entered && !event.defaultPrevented && !event.nativeEvent.isComposing) {
			event.preventDefault();
			props.classMode.toggle();
			return;
		}
		if (event.target !== event.currentTarget) return;
		if (event.key === " ") {
			event.preventDefault();
			if (waiting) session.continue();
			else session.toggle();
		} else if (event.key === "ArrowRight") {
			event.preventDefault();
			player.next();
		} else if (event.key === "ArrowLeft") {
			event.preventDefault();
			player.previous();
		}
	};
	const blank = snapshot.state === "paused" && view.status === "ready" && !view.empty && !code ? timeline.sceneStart.lastIndexOf(snapshot.t) : -1;
	const atStart = blank >= 0 && !timeline.scenes[blank]?.legacy;
	const startTitle = require_board_model.sceneTitle(timeline.scenes[blank]?.title) ?? props.topicTitle ?? names[Math.max(0, blank)];
	const showsTitle = timeline.scenes[blank]?.drawnAtStart !== true;
	const status = statusLine(view, snapshot, t);
	const state = !code && status?.tone === "info" ? status.text : null;
	const caption = !editor && settings.boardCaptions && !(showFeedback && snapshot.beat?.index === feedback.beat);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: board_page_module_css_default.container,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: board_page_module_css_default.layout,
			"data-split": code && !editor || void 0,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: board,
				className: board_page_module_css_default.root,
				tabIndex: 0,
				onKeyDown: onKey,
				"aria-label": names[snapshot.scene?.index ?? 0] ?? t("title"),
				"data-citeciter-board": props.topicId,
				"data-viewer": props.viewer ? "" : void 0,
				"data-state": snapshot.state,
				"data-beats": snapshot.ticks.length,
				"data-live": snapshot.live ? "true" : "false",
				"data-connection": view.status,
				"data-code-view": code ? mode : void 0,
				children: [
					code && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.header,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
								title: lectureTitle,
								children: lectureTitle
							}),
							status?.tone === "info" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: board_page_module_css_default.status,
								role: "status",
								children: status.text
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								role: "group",
								"aria-label": t("view"),
								className: board_page_module_css_default.switch,
								children: ["board", "editor"].map((value) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-pressed": mode === value,
									disabled: switching,
									onClick: () => {
										changeView(value);
									},
									children: t(value)
								}, value))
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: board_page_module_css_default.stage,
						hidden: editor,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							ref: frame,
							className: board_page_module_css_default.frame,
							children: [
								view.status === "ready" && view.empty && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: board_page_module_css_default.empty,
									children: view.preview?.title ?? (view.writing ? t("writing") : t("empty"))
								}),
								props.expand && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
									label: t("expand"),
									portal: props.portal,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										"aria-label": t("expand"),
										className: board_page_module_css_default.expand,
										onClick: props.expand
									})
								}),
								atStart && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: board_page_module_css_default.start,
									"aria-label": `${t("play")} · ${startTitle}`,
									onClick: () => {
										board.current?.focus({ preventScroll: true });
										session.play();
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: board_page_module_css_default.startIcon,
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: PLAY })
										}),
										showsTitle && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: board_page_module_css_default.startTitle,
											children: startTitle
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: board_page_module_css_default.startTime,
											children: require_board_model.clock(snapshot.duration - snapshot.t)
										})
									]
								})
							]
						})
					}),
					code && editor && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: board_page_module_css_default.editor,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
							fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: board_page_module_css_default.status,
								children: t("loading")
							}),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Editor, {
								...code,
								file: session.file,
								playing,
								motion: settings.boardMotion,
								spoken: session.spoken,
								pause,
								resume,
								attachSketch: session.attachSketch
							})
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Seat, {
						kind: waiting ? "question" : showFeedback ? "feedback" : "caption",
						motion: settings.boardMotion === "full",
						children: waiting ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(QuestionSeat, {
							check: snapshot.check,
							seconds: timeout,
							viewer: !!props.viewer,
							hidden: !(props.visible && inView && pageVisible) && view.voice.state !== "on",
							done: respond,
							t
						}, `${snapshot.scene?.id}:${snapshot.beat?.id}`) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(showFeedback || caption || state !== null) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: board_page_module_css_default.line,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: board_page_module_css_default.words,
								children: [showFeedback && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: board_page_module_css_default.result,
									role: "status",
									children: [feedback.correct !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										"aria-hidden": "true",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: feedback.correct ? "M3 8l3.2 3.5L13 4" : "M4 4l8 8M12 4l-8 8" })
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: board_page_module_css_default.explain,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Rich, { text: feedback.text })
									})]
								}), caption && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Caption, { snapshot })]
							}), state !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: board_page_module_css_default.status,
								role: "status",
								children: state
							})]
						}), code && !editor && active && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: board_page_module_css_default.place,
							children: [active.reason?.quoted && active.reason.seq !== void 0 && actions.openReason && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								title: active.reason.text,
								onClick: () => actions.openReason?.(active.reason.seq),
								children: [t("reason"), " ↗"]
							}), path && line && (!old && actions.openFile ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								title: path,
								onClick: () => actions.openFile?.(path, line),
								children: [locationLabel, " ↗"]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								title: path,
								children: locationLabel
							}))]
						})] })
					}),
					local && view.screen !== "closed" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.voiceNote,
						role: "status",
						"data-screen": view.screen,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(view.screen === "expired" ? "launchFailed" : view.screen === "opening" ? "launching" : view.screen === "disconnected" ? "reloading" : view.speaker === "browser" ? "listening" : "watching") }), view.screen !== "expired" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							disabled: opening,
							onClick: () => {
								screen(false);
							},
							children: t("closeScreen")
						})]
					}),
					billing && !settings.boardVoice && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.voiceNote,
						role: "status",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("billing") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								onClick: () => {
									setBilling(false);
								},
								children: t("cancel")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								variant: "primary",
								size: "sm",
								onClick: () => {
									changeVoice(true);
								},
								children: t("enable")
							})
						]
					}),
					(view.voice.state === "blocked" || view.voice.state === "failed") && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.voiceNote,
						role: "status",
						"data-tone": "warn",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: view.voice.state === "failed" ? t("voiceFailed", { message: voiceReason(view.voice, t) }) : t("voiceBlocked") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								session.unlockVoice();
							},
							children: view.voice.state === "blocked" ? t("unlock") : t("retry")
						})]
					}),
					snapshot.renderFailure !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.voiceNote,
						role: "alert",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("renderFailed", { message: snapshot.renderFailure }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							label: t("dismiss"),
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: "M4 4l8 8M12 4l-8 8" }),
							onClick: () => {
								player.dismissRenderFailure();
							}
						})]
					}),
					notice && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.voiceNote,
						role: "status",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: notice }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							label: t("dismiss"),
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: "M4 4l8 8M12 4l-8 8" }),
							onClick: () => {
								setNotice(null);
							}
						})]
					}),
					status !== null && status.tone !== "info" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: board_page_module_css_default.status,
						"data-tone": status.tone,
						role: status.tone === "error" ? "alert" : void 0,
						children: status.text
					}),
					snapshot.state === "ended" && !view.empty && !view.writing && props.SaveNote && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(props.SaveNote, { topicId: props.topicId }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: board_page_module_css_default.transport,
						"data-board-transport": "",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								label: t("previous"),
								portal: props.portal,
								tooltipSide: "top",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: PREVIOUS }),
								onClick: () => {
									player.previous();
								}
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								label: playing ? t("pause") : waiting ? t("continue") : snapshot.state === "ended" ? t("replay") : t("play"),
								portal: props.portal,
								tooltipSide: "top",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: playing ? PAUSE : PLAY }),
								disabled: snapshot.duration <= 0,
								onClick: () => {
									if (waiting) session.continue();
									else session.toggle();
								}
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								label: t("next"),
								portal: props.portal,
								tooltipSide: "top",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: NEXT }),
								onClick: () => {
									player.next();
								}
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: board_page_module_css_default.scrub,
								"data-segments": code ? "" : void 0,
								children: [code && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: board_page_module_css_default.segments,
									"aria-hidden": "true",
									children: timeline.sceneStart.map((start, i) => {
										const length = Math.max(1, (timeline.sceneStart[i + 1] ?? snapshot.duration) - start);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: { flexGrow: length },
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { width: `${Math.max(0, Math.min(100, (snapshot.t - start) / length * 100))}%` } })
										}, i);
									})
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: board_page_module_css_default.seek,
									type: "range",
									"aria-label": t("seek"),
									min: 0,
									max: Math.max(1, Math.round(snapshot.duration)),
									step: 100,
									value: Math.round(snapshot.t),
									"aria-valuetext": `${require_board_model.clock(snapshot.t)} / ${require_board_model.clock(snapshot.duration)}`,
									onChange: (event) => {
										if (playing) player.pause();
										player.seek(Number(event.currentTarget.value));
									}
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: board_page_module_css_default.time,
								children: [
									require_board_model.clock(snapshot.t),
									" / ",
									require_board_model.clock(snapshot.duration)
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
								className: board_page_module_css_default.speed,
								"aria-label": t("speed"),
								disabled: savingSpeed,
								value: String(snapshot.rate),
								onChange: (event) => {
									changeSpeed(Number(event.currentTarget.value));
								},
								children: require_board_model.BOARD_SPEEDS.map((rate) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
									value: String(rate),
									children: [rate, "×"]
								}, rate))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								label: voiceLabel,
								tooltipSide: "top",
								portal: props.portal,
								"data-voice": voice,
								className: board_page_module_css_default.voice,
								disabled: saving || view.status !== "ready",
								"aria-pressed": settings.boardVoice && !remoteVoice,
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: VOICE_ICONS[voice] }),
								onClick: () => {
									changeVoice(remoteVoice || !settings.boardVoice);
								}
							}),
							props.ask && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								className: board_page_module_css_default.ask,
								disabled: snapshot.beat === null,
								onClick: () => {
									ask();
								},
								children: t("ask")
							}),
							local && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								label: t("openScreen"),
								tooltipSide: "top",
								portal: props.portal,
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: OPEN_BROWSER }),
								disabled: opening || view.status !== "ready",
								onClick: () => {
									screen(true);
								}
							}),
							props.viewer && !editor && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								"aria-pressed": settings.boardCaptions,
								onClick: props.viewer.toggleCaptions,
								children: t("captions")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								label: props.viewer ? t(props.classMode.active ? "exitFull" : "full") : t(props.classMode.active ? "classModeExit" : "classMode"),
								portal: props.portal,
								tooltipSide: "top",
								"aria-pressed": props.classMode.active,
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { d: props.classMode.active ? LEAVE_CLASS : ENTER_CLASS }),
								onClick: () => {
									props.classMode.toggle();
								}
							})
						]
					}),
					!view.empty && !code && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Outline, {
						player,
						timeline,
						names,
						current: snapshot.beat?.index,
						t
					})
				]
			}), code && !editor && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: board_page_module_css_default.parts,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
					fallback: null,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Parts, { ...code })
				})
			})]
		})
	});
}
const Outline = (0, react.memo)(function Outline({ player, timeline, names, current, t }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: board_page_module_css_default.remainder,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
			className: board_page_module_css_default.outline,
			"data-board-outline": "",
			"aria-label": t("outline"),
			children: timeline.beats.map((beat, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [beat.local === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
				className: board_page_module_css_default.scene,
				children: names[beat.scene]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				"aria-current": current === index ? "step" : void 0,
				className: board_page_module_css_default.step,
				onClick: () => {
					player.seekBeat(index);
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: require_board_model.clock(beat.start) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: plain(beat.info.text) || beat.chapter || t("step", { number: index + 1 }) })]
			})] }, `${beat.scene}:${beat.info.beat}`))
		})
	});
});
function statusLine(view, snapshot, t) {
	if (view.status === "failed") return {
		text: t("failed", { message: view.failure }),
		tone: "error"
	};
	if (view.held !== null) return {
		text: t("held"),
		tone: "warn"
	};
	if (snapshot.state === "buffering") return {
		text: t("preparing"),
		tone: "info"
	};
	if (snapshot.state === "waiting-teacher") return {
		text: t("teacher"),
		tone: "info"
	};
	if (view.writing || snapshot.live && snapshot.state !== "ended") return {
		text: t("writing"),
		tone: "info"
	};
	if (snapshot.state === "ended" && snapshot.duration > 0) return {
		text: t("ended"),
		tone: "info"
	};
	return null;
}
function voiceReason(failure, t) {
	if (failure.code === "service-unavailable" || failure.code === "no-service" || failure.code === "no-provider") return t("voiceNoService");
	if (failure.code === "sign-in-required" || failure.code === "api-key-invalid") return t("voiceSignIn");
	if (failure.code === "rate-limited" || failure.code === "quota-exceeded") return t("voiceQuota");
	if (failure.code === "disabled") return t("voiceOff");
	if (failure.code === "timeout") return t("voiceTimeout");
	if (failure.code === "invalid-audio") return t("voiceInvalid");
	return failure.message;
}
function Caption({ snapshot }) {
	const caption = snapshot.caption;
	if (caption === null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: board_page_module_css_default.caption,
		"aria-live": "off"
	});
	if (caption.text.includes("$")) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: board_page_module_css_default.caption,
		"aria-live": "off",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Rich, { text: caption.text })
	});
	const cut = Math.round(caption.text.length * caption.spoken);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
		className: board_page_module_css_default.caption,
		"aria-live": "off",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: caption.text.slice(0, cut) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: board_page_module_css_default.upcoming,
			children: caption.text.slice(cut)
		})]
	});
}
function Choices({ children }) {
	const row = (0, react.useRef)(null);
	(0, react.useLayoutEffect)(() => {
		const el = row.current;
		fitChoices(el);
		const observer = new ResizeObserver(() => {
			fitChoices(el);
		});
		for (const part of [el, ...el.children]) observer.observe(part);
		return () => {
			observer.disconnect();
		};
	}, []);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: board_page_module_css_default.choices,
		ref: row,
		children
	});
}
function QuestionSeat({ check, done, t, seconds, hidden, viewer }) {
	const [answer, setAnswer] = (0, react.useState)("");
	const [hover, setHover] = (0, react.useState)(false);
	const [focus, setFocus] = (0, react.useState)(false);
	const [left, setLeft] = (0, react.useState)(seconds);
	const [hinted, setHinted] = (0, react.useState)(false);
	const hint = (0, react.useRef)(null);
	(0, react.useLayoutEffect)(() => {
		if (hinted) hint.current?.focus({ preventScroll: true });
	}, [hinted]);
	const remaining = (0, react.useRef)(seconds * 1e3);
	const frozen = hover || focus || hidden;
	const finish = (0, react.useRef)(done);
	(0, react.useEffect)(() => {
		finish.current = done;
	}, [done]);
	(0, react.useEffect)(() => {
		remaining.current = seconds * 1e3;
		setLeft(seconds);
	}, [seconds]);
	(0, react.useEffect)(() => {
		if (frozen || seconds === 0) return;
		const deadline = performance.now() + remaining.current;
		let timer;
		const tick = () => {
			const ms = deadline - performance.now();
			if (ms <= 0) {
				finish.current();
				return;
			}
			const next = Math.ceil(ms / 1e3);
			setLeft(next);
			timer = setTimeout(tick, Math.ceil(ms - (next - 1) * 1e3));
		};
		tick();
		return () => {
			clearTimeout(timer);
			remaining.current = Math.max(0, deadline - performance.now());
		};
	}, [frozen, seconds]);
	const submit = () => {
		done(answer.trim() || void 0);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: board_page_module_css_default.seat,
		"aria-label": check ? t("check") : t("think"),
		"data-board-question": check ? "check" : "wait",
		onPointerEnter: (event) => {
			if (event.pointerType !== "touch") setHover(true);
		},
		onPointerLeave: () => {
			setHover(false);
		},
		onFocus: () => {
			setFocus(true);
		},
		onBlur: (event) => {
			if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false);
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: board_page_module_css_default.seatHead,
			children: [check ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: board_page_module_css_default.question,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Rich, { text: check.ask })
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: board_page_module_css_default.seatLabel,
				children: t("think")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: board_page_module_css_default.seatActions,
				children: [
					seconds !== 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: board_page_module_css_default.timer,
						role: "timer",
						children: t(frozen ? "frozen" : "countdown", { seconds: left })
					}),
					check?.hint !== void 0 && !hinted && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						variant: "outline",
						onClick: () => {
							setHinted(true);
						},
						children: t("showHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						variant: "outline",
						onClick: submit,
						children: answer.trim() ? t("reply") : t("continue")
					})
				]
			})]
		}), check !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [hinted && check.hint !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			ref: hint,
			tabIndex: -1,
			className: board_page_module_css_default.hint,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Rich, { text: t("hint", { hint: check.hint }) })
		}), check.choices !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Choices, { children: [check.choices.map((choice, i) => viewer ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: board_page_module_css_default.readChoice,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Rich, { text: choice })
		}, i) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			variant: "outline",
			size: "sm",
			className: board_page_module_css_default.choice,
			onClick: () => {
				done(choice, check.answer === void 0 ? void 0 : check.answer === i);
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Rich, { text: choice })
		}, i)), viewer && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: board_page_module_css_default.hint,
			children: t("answerInDSH")
		})] }) : viewer ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: board_page_module_css_default.hint,
			children: t("answerInDSH")
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
			"aria-label": t("answerLabel"),
			placeholder: t("answerPlaceholder"),
			value: answer,
			maxLength: 500,
			onChange: (event) => {
				setAnswer(event.currentTarget.value);
			},
			onKeyDown: (event) => {
				if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
			}
		})] })]
	});
}

exports.__exportAll = __exportAll;
Object.defineProperty(exports, 'board_page_exports', {
  enumerable: true,
  get: function () {
    return board_page_exports;
  }
});
exports.codeDictionaries = dictionaries;
exports.default = BoardPage;
exports.dictionaries = dictionaries$1;
exports.lineLabel = lineLabel;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/board/board-page.module.css": { text: (context) => `.aTi2Zq_container{min-width:0;height:100%;container:aTi2Zq_lecture/size}.aTi2Zq_layout{min-width:0;height:100%}.aTi2Zq_layout[data-split]{grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr) clamp(238px,21cqw,320px);display:grid}.aTi2Zq_parts{--dsh-content-font-size:14px;--dsh-content-font-size-secondary:13px;border-left:1px solid var(--dsw-alias-border-l1);min-width:0;min-height:0;padding:12px 8px 20px;overflow:hidden}@container aTi2Zq_lecture (width<900px){.aTi2Zq_layout[data-split]{grid-template-rows:minmax(0,min(56.25cqw + 209px,74cqh)) minmax(0,1fr);grid-template-columns:minmax(0,1fr)}.aTi2Zq_parts{border-left:0;border-top:1px solid var(--dsw-alias-border-l1)}}.aTi2Zq_root{box-sizing:border-box;min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);outline:none;flex-direction:column;padding:12px 12px 20px;display:flex;overflow:auto;container:aTi2Zq_board/size}.aTi2Zq_root>*{flex:none}.aTi2Zq_root>*+*{margin-top:8px}.aTi2Zq_root[data-viewer]:not([data-code-view])>:not(.aTi2Zq_stage){width:min(100%, max(520px, var(--citer-canvas-width,100%)));align-self:center}.aTi2Zq_root[data-viewer]>.aTi2Zq_seatSlot{margin-top:12px}.aTi2Zq_root:focus-visible{box-shadow:inset 0 0 0 var(--dsw-focus-ring-width,2px) var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));border-radius:var(--dsw-radius-md)}.aTi2Zq_root>.aTi2Zq_stage{flex:0 56.25cqw;place-items:center;min-height:48px;display:grid;container-type:size}.aTi2Zq_root>.aTi2Zq_stage[hidden]{display:none}.aTi2Zq_root>.aTi2Zq_editor{border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);flex:1 1 0;min-width:0;min-height:145px;overflow:hidden}.aTi2Zq_header,.aTi2Zq_place{align-items:center;gap:12px;min-width:0;display:flex}.aTi2Zq_header{font-size:var(--dsh-content-font-size,14px);justify-content:space-between}.aTi2Zq_header strong{font-weight:500}.aTi2Zq_header>.aTi2Zq_status{white-space:nowrap;text-overflow:ellipsis;margin-left:auto;overflow:hidden}.aTi2Zq_switch{border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover);flex:none;gap:2px;padding:2px;display:flex}.aTi2Zq_switch button,.aTi2Zq_place button{color:inherit;cursor:pointer;font:inherit;background:0 0;border:none}.aTi2Zq_switch button{border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-secondary);padding:4px 12px;font-size:13px}.aTi2Zq_switch button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 .5px var(--dsw-alias-border-l1)}.aTi2Zq_place{color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);margin-top:4px}.aTi2Zq_place button{padding:0}.aTi2Zq_place button:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}.aTi2Zq_place button:last-child{flex-shrink:0;max-width:58%}.aTi2Zq_header strong,.aTi2Zq_place>*{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.aTi2Zq_frame{aspect-ratio:16/9;border-radius:var(--dsw-radius-md);background:#1d2b27;width:min(100cqw,177.778cqh);position:relative;overflow:hidden}.aTi2Zq_canvas{width:100%;height:100%;display:block;position:absolute;inset:0}.aTi2Zq_empty{color:#f0eee6b8;font-size:var(--dsh-content-font-size,14px);text-align:center;justify-content:center;align-items:center;padding:16px;display:flex;position:absolute;inset:0}.aTi2Zq_expand{display:none}@container aTi2Zq_board (width<616px){.aTi2Zq_expand{cursor:zoom-in;background:0 0;border:none;display:block;position:absolute;inset:0}}.aTi2Zq_start{z-index:1;border-radius:var(--dsw-radius-lg);color:#f0eee6;width:max-content;max-width:84%;font:inherit;font-size:calc(var(--dsh-content-font-size,14px) + 2px);text-align:center;overflow-wrap:anywhere;cursor:pointer;background:0 0;border:none;flex-direction:column;align-items:center;gap:8px;padding:12px 16px;line-height:1.5;display:flex;position:absolute;top:50%;left:50%;translate:-50% -50%}.aTi2Zq_startIcon{corner-shape:round;border:1.5px solid;border-radius:50%;place-items:center;width:48px;height:48px;display:grid}.aTi2Zq_startIcon svg{width:24px;height:24px}.aTi2Zq_startTime{color:#f0eee6b8;font-variant-numeric:tabular-nums;font-size:12px}.aTi2Zq_start:hover .aTi2Zq_startIcon{background:#f0eee624}.aTi2Zq_start:focus-visible{outline:2px solid}@container (height<170px){.aTi2Zq_startTitle,.aTi2Zq_startTime{display:none}}.aTi2Zq_seatSlot{overflow:hidden}.aTi2Zq_seatSlot:empty{display:none}.aTi2Zq_line{flex-wrap:wrap;gap:0 12px;display:flex}.aTi2Zq_words{flex:14em;min-width:0}.aTi2Zq_line>.aTi2Zq_status{line-height:calc(22px + var(--dsh-content-font-delta,0px));margin-left:auto}.aTi2Zq_result{gap:8px;display:flex}.aTi2Zq_result>span{height:1lh;line-height:calc(22px + var(--dsh-content-font-delta,0px));align-items:center;display:flex}.aTi2Zq_explain{min-width:0;max-height:var(--seat-max);overflow-wrap:anywhere;font-size:var(--dsh-content-font-size,14px);line-height:calc(22px + var(--dsh-content-font-delta,0px));flex:1;margin:0;overflow:auto}.aTi2Zq_result+.aTi2Zq_caption{margin-top:4px}.aTi2Zq_seatSlot{--seat-max:max(40cqh, 100cqh - 56.25cqw - 110px)}.aTi2Zq_seat{box-sizing:border-box;max-height:var(--seat-max);border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);flex-direction:column;gap:6px;padding:8px 12px;display:flex;overflow:auto}.aTi2Zq_seatHead{flex-wrap:wrap;align-items:flex-start;gap:4px 12px;display:flex}.aTi2Zq_seatLabel{color:var(--dsw-alias-label-secondary);margin:6px 0;font-size:12px;line-height:16px}.aTi2Zq_question{min-width:0;font-size:var(--dsh-content-font-size,14px);font-weight:500;line-height:calc(22px + var(--dsh-content-font-delta,0px));overflow-wrap:anywhere;flex:18em;margin:3px 0}.aTi2Zq_choices{flex-wrap:wrap;gap:6px;display:flex}.aTi2Zq_choices[data-columns]{grid-template-columns:repeat(auto-fit,minmax(max(min(100%,18em),50% - 3px),1fr));display:grid}.aTi2Zq_readChoice{border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover);overflow-wrap:anywhere;padding:4px 10px}.aTi2Zq_choice{white-space:normal;text-align:start;justify-content:flex-start;max-width:100%;height:auto;min-height:28px;padding-block:4px}.aTi2Zq_hint{overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);margin:0;line-height:20px}.aTi2Zq_choices>.aTi2Zq_hint{align-self:center}.aTi2Zq_choices[data-columns]>.aTi2Zq_hint{grid-column:1/-1}.aTi2Zq_seatActions{align-items:center;gap:6px;margin-left:auto;display:flex}.aTi2Zq_seat>*{flex:none}.aTi2Zq_timer{text-align:end;font-variant-numeric:tabular-nums;min-width:8.5em;color:var(--dsw-alias-label-secondary);font-size:12px}.aTi2Zq_caption{min-height:1lh;max-height:2lh;font-size:var(--dsh-content-font-size,14px);line-height:calc(22px + var(--dsh-content-font-delta,0px));overflow-wrap:anywhere;margin:0;overflow:auto}.aTi2Zq_upcoming{color:var(--dsw-alias-label-secondary)}.aTi2Zq_status{overflow-wrap:anywhere;max-height:3lh;color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);margin:0;line-height:20px;overflow:auto}.aTi2Zq_status[data-tone=warn]{color:var(--dsw-alias-state-warn-label)}.aTi2Zq_status[data-tone=error]{color:var(--dsw-alias-state-error-primary)}.aTi2Zq_voiceNote{font-size:var(--dsh-content-font-size-secondary,13px);color:var(--dsw-alias-label-secondary);align-items:center;gap:6px;line-height:20px;display:flex}.aTi2Zq_voiceNote span:first-child{overflow-wrap:anywhere;flex:1;max-height:3lh;overflow:auto}.aTi2Zq_voice[data-voice=on]{color:var(--dsw-alias-state-business-primary)}.aTi2Zq_voice[data-voice=failed],.aTi2Zq_voice[data-voice=blocked]{color:var(--dsw-alias-state-warn-label)}.aTi2Zq_transport{flex-wrap:wrap;align-items:center;gap:4px;display:flex}.aTi2Zq_scrub{flex:140px;align-items:center;min-width:100px;display:flex;position:relative}.aTi2Zq_segments{pointer-events:none;gap:4px;height:5px;display:flex;position:absolute;inset-inline:4px}.aTi2Zq_segments>span{background:var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);overflow:hidden}.aTi2Zq_segments>span>span{background:var(--dsw-alias-state-business-primary);height:100%;display:block}.aTi2Zq_scrub[data-segments] .aTi2Zq_seek{opacity:0;cursor:pointer}.aTi2Zq_scrub[data-segments]:focus-within{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));border-radius:var(--dsw-radius-sm)}.aTi2Zq_seek{width:100%;min-width:0;accent-color:var(--dsw-alias-state-business-primary);border-radius:var(--dsw-radius-sm);outline:none}.aTi2Zq_seek:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.aTi2Zq_time{min-width:72px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;text-align:end;flex:none;font-size:12px}.aTi2Zq_speed{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);height:28px;color:inherit;font:inherit;background:0 0;flex:none;padding:0 4px;font-size:12px}.aTi2Zq_ask{flex:none}@container aTi2Zq_board (width<540px){.aTi2Zq_transport{justify-content:space-between}.aTi2Zq_scrub{flex-basis:calc(100% - 104px);order:1}.aTi2Zq_time{order:2}.aTi2Zq_choice,.aTi2Zq_readChoice{flex-grow:1}.aTi2Zq_line:has(.aTi2Zq_result)>.aTi2Zq_words{flex-basis:100%}}@container aTi2Zq_board (height<320px){.aTi2Zq_caption{max-height:1lh}}@container aTi2Zq_board (height<230px){.aTi2Zq_caption{display:none}}.aTi2Zq_root>.aTi2Zq_remainder{flex:1 0 0;min-height:0;margin-top:0;container:aTi2Zq_outline/size}.aTi2Zq_outline{box-sizing:border-box;overscroll-behavior:contain;height:100%;padding-top:12px;display:none;overflow:auto}@container aTi2Zq_outline (height>=92px){.aTi2Zq_outline{display:block}}.aTi2Zq_scene{border-top:.5px solid var(--dsw-alias-border-l1);font-size:var(--dsh-content-font-size,14px);overflow-wrap:anywhere;margin:0;padding:12px 8px 6px;font-weight:500}.aTi2Zq_step{border-radius:var(--dsw-radius-md);width:100%;font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);text-align:left;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;grid-template-columns:44px 1fr;gap:8px;padding:8px;line-height:1.55;display:grid}.aTi2Zq_step>:first-child{font-variant-numeric:tabular-nums}.aTi2Zq_step:hover{background:var(--dsw-alias-bg-layer-1)}.aTi2Zq_step[aria-current]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);font-weight:500}.aTi2Zq_step[aria-current]>:first-child{color:var(--dsw-alias-state-business-primary)}.aTi2Zq_glue{white-space:nowrap}` },
} }) });
