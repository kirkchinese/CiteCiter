window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.user-fold.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

const FOLD_LINES = 12;
const LINE_UNITS = 72;
function units(char) {
	return (char.codePointAt(0) ?? 0) >= 11904 ? 2 : 1;
}
const QUOTE_LINE = /^ {0,3}>/u;
function visualLines(text) {
	const lines = text.replace(/\r\n?/gu, "\n").split("\n");
	let total = 0;
	let quote = false;
	for (const line of lines) {
		if (QUOTE_LINE.test(line)) {
			if (!quote) total += 1;
			quote = true;
			continue;
		}
		if (line.trim() === "") {
			if (quote) continue;
			total += 1;
			continue;
		}
		quote = false;
		let width = 0;
		for (const char of line) width += units(char);
		total += Math.max(1, Math.ceil(width / LINE_UNITS));
	}
	return total;
}
function userText(nodes, messageId) {
	for (const node of nodes) {
		if (typeof node !== "object" || node === null) continue;
		const { kind, data } = node;
		if (kind !== "user" || typeof data !== "object" || data === null) continue;
		const record = data;
		if (record.messageId !== messageId || !Array.isArray(record.content)) continue;
		let text = "";
		for (const block of record.content) {
			const part = block;
			if (part?.type === "text" && typeof part.text === "string") text += part.text;
		}
		return text;
	}
}
function createFoldMemory() {
	const lengths = /* @__PURE__ */ new Map();
	const open = /* @__PURE__ */ new Set();
	return {
		long(key, read) {
			const known = lengths.get(key);
			if (known !== void 0) return known;
			const text = read();
			if (text === void 0) return void 0;
			const long = visualLines(text) > 12;
			lengths.set(key, long);
			return long;
		},
		opened: (key) => open.has(key),
		setOpened(key, value) {
			if (value) open.add(key);
			else open.delete(key);
		}
	};
}

var user_fold_module_css_default = { "toggle": "KpcLOq_toggle" };

const en = {
	"fold.expand": "Expand",
	"fold.collapse": "Collapse"
};
const zh = {
	"fold.expand": "展开",
	"fold.collapse": "收起"
};
const dictionaries = {
	en,
	zh
};
const memory = createFoldMemory();
function UserFold({ sessionId, messageId, useChat, locale }) {
	const t = locale(dictionaries);
	const nodes = useChat((snapshot) => snapshot.nodes);
	const key = `${sessionId}\n${messageId}`;
	const long = memory.long(key, () => userText(nodes.values(), messageId));
	const [open, setOpen] = (0, react.useState)(() => memory.opened(key));
	const button = (0, react.useRef)(null);
	const folded = (0, react.useRef)(false);
	(0, react.useLayoutEffect)(() => {
		if (!folded.current) return;
		folded.current = false;
		button.current?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	}, [open]);
	if (long !== true) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		ref: button,
		type: "button",
		className: user_fold_module_css_default.toggle,
		"aria-expanded": open,
		"data-citeciter-fold": open ? "open" : "folded",
		onClick: () => {
			memory.setOpened(key, !open);
			folded.current = open;
			setOpen(!open);
		},
		children: t(open ? "fold.collapse" : "fold.expand")
	});
}

exports.default = UserFold;
exports.dictionaries = dictionaries;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/entry/user-fold.module.css": { text: (context) => `.KpcLOq_toggle{height:calc(28px + var(--dsh-content-font-delta,0px));border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-tertiary);font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(24px + var(--dsh-content-font-delta,0px));white-space:nowrap;cursor:pointer;background:0 0;border:none;flex:none;padding:0 8px}.KpcLOq_toggle:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}@media (hover:hover){.KpcLOq_toggle:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}}:is([data-citeciter-topic],[data-citeciter-page-chat]) [data-chat-flow-kind=user]:has([data-citeciter-fold=folded]) [data-message-bubble]{box-sizing:border-box;max-height:calc(8 * (22px + var(--dsh-content-font-delta,0px)) + 20px);position:relative;overflow:hidden}:is([data-citeciter-topic],[data-citeciter-page-chat]) [data-chat-flow-kind=user]:has([data-citeciter-fold=folded]) :has([data-citeciter-fold=folded]){opacity:1}:is([data-citeciter-topic],[data-citeciter-page-chat]) [data-chat-flow-kind=user]:has([data-citeciter-fold=folded]) [data-message-bubble]:after{content:"";height:calc(2 * (22px + var(--dsh-content-font-delta,0px)) + 10px);background:linear-gradient(to bottom, transparent, var(--dsw-specific-bubble));pointer-events:none;position:absolute;inset:auto 0 0}` },
} }) });
