window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.card.js", deps: ["./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
require('./client.client-ui-controls.module.css.js');
const require_board_model = require('./client.client-board-board-model.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/board/card.module.css.mjs
var card_module_css_default = {
	"card": "Q9T91G_card",
	"icon": "Q9T91G_icon",
	"play": "Q9T91G_play",
	"separator": "Q9T91G_separator",
	"summary": "Q9T91G_summary",
	"title": "Q9T91G_title"
};

//#endregion
//#region src/client/board/card.tsx
function textOf(content) {
	return content.flatMap((block) => block.type === "text" && typeof block.text === "string" ? [block.text] : []).join("\n");
}
function LectureCard(props) {
	const { sessionId, useSessions, useSettings, open, claimAutoOpen, isTopic, t } = props;
	const topic = useSessions((state) => isTopic(state.byId[sessionId]));
	const sourceId = useSessions((state) => state.byId[sessionId]?.parentId);
	const autoOpen = useSettings((settings) => settings.boardAutoOpen);
	const live = props.phase !== "result";
	const root = (0, react.useRef)(null);
	const anchor = () => {
		const rect = root.current?.getBoundingClientRect();
		return rect === void 0 || rect.width === 0 ? void 0 : {
			left: rect.left,
			width: rect.width
		};
	};
	(0, react.useEffect)(() => {
		if (!live || !topic || sourceId === void 0 || !autoOpen) return;
		if (claimAutoOpen(sessionId)) open(sourceId, sessionId, void 0, anchor());
	}, [
		live,
		topic,
		sourceId,
		autoOpen,
		sessionId,
		open,
		claimAutoOpen
	]);
	let model;
	if (props.phase === "result") {
		const block = props.block;
		model = require_board_model.lectureCardModel({
			text: textOf(block.content),
			isError: block.isError,
			interrupted: block.error?.code === "interrupted",
			meta: block.meta
		}, block.call?.argsRaw ?? "");
	} else model = {
		state: "writing",
		scene: "",
		accepted: 0,
		total: 0,
		message: ""
	};
	const scene = require_board_model.sceneTitle(model.scene) ?? t("untitled");
	const summary = model.state === "writing" ? t("cardWriting") : model.state === "stopped" ? t("cardStopped") : model.state === "error" ? t("cardFailed", { message: model.message }) : model.state === "partial" ? t("cardPartial", {
		scene,
		accepted: model.accepted,
		total: model.total
	}) : t("cardSteps", {
		scene,
		count: model.accepted
	});
	const playable = topic && sourceId !== void 0 && (model.state === "ok" || model.state === "partial" || model.state === "writing");
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: root,
		className: card_module_css_default.card,
		"data-tool": "board_lecture",
		"data-state": model.state,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: card_module_css_default.icon,
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BoardIcon, {})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: card_module_css_default.title,
				children: t("card")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: card_module_css_default.separator,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: card_module_css_default.summary,
				title: summary,
				children: summary.replace(/^ · /u, "")
			}),
			playable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				variant: "outline",
				size: "sm",
				className: card_module_css_default.play,
				onClick: () => {
					open(sourceId, sessionId, model.state === "writing" ? void 0 : props.callId, anchor());
				},
				children: t("cardPlay")
			})
		]
	});
}

//#endregion
exports.default = LectureCard;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/board/card.module.css": { text: (context) => `.Q9T91G_card{min-height:calc(24px + var(--dsh-content-font-delta,0px));min-width:0;color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(24px + var(--dsh-content-font-delta,0px));align-items:center;gap:6px;display:flex}.Q9T91G_icon{width:14px;height:14px;color:var(--dsw-alias-label-caption);flex:none;display:inline-flex}.Q9T91G_title{color:var(--dsw-alias-label-primary);flex:none;font-weight:500}.Q9T91G_separator{corner-shape:round;background:var(--dsw-alias-label-caption);border-radius:1px;flex:none;width:2px;height:2px;margin:0 2px}.Q9T91G_summary{text-overflow:ellipsis;white-space:nowrap;flex:auto;min-width:0;overflow:hidden}.Q9T91G_card[data-state=error] .Q9T91G_summary{color:var(--dsw-alias-state-error-primary)}.Q9T91G_card[data-state=stopped] .Q9T91G_summary{color:var(--dsw-alias-state-warn-label)}.Q9T91G_card[data-state=writing] .Q9T91G_summary{color:var(--dsw-alias-label-caption)}.Q9T91G_play{flex:none}` },
} }) });
