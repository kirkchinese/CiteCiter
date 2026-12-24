window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.parts.js", deps: ["./client.board-page.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_board_page = require('./client.board-page.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/code/parts.module.css.mjs
var parts_module_css_default = {
	"back": "P5q6Uq_back",
	"counts": "P5q6Uq_counts",
	"item": "P5q6Uq_item",
	"label": "P5q6Uq_label",
	"list": "P5q6Uq_list",
	"marker": "P5q6Uq_marker",
	"parts": "P5q6Uq_parts",
	"path": "P5q6Uq_path",
	"scroll": "P5q6Uq_scroll",
	"section": "P5q6Uq_section",
	"summary": "P5q6Uq_summary",
	"tag": "P5q6Uq_tag"
};

//#endregion
//#region src/client/code/parts.tsx
function basename(path) {
	return path.split(/[\\/]/u).at(-1);
}
function Counts({ added, deleted }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: parts_module_css_default.counts,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["+", added] }),
			" ",
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["−", deleted] })
		]
	});
}
function PartLocation({ t, place, file, className }) {
	if (!place || !file) return null;
	const old = place.side === "old" || file.status === "deleted";
	const path = old ? file.from ?? file.path : file.path;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className,
		title: path,
		children: [
			basename(path),
			":",
			require_board_page.lineLabel(t, old, place.line, place.to)
		]
	});
}
function Outline({ outline, moment, material, actions, t, explore }) {
	const current = moment?.part;
	const active = (0, react.useRef)(null);
	(0, react.useLayoutEffect)(() => {
		active.current?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	}, [current]);
	const effectsPart = outline.parts.findIndex((part) => part.kind === "effect" && part.state !== "planned");
	const files = new Map(material.files.map((file) => [file.key, file]));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("nav", {
		"aria-label": t("parts"),
		className: parts_module_css_default.list,
		"data-editor": explore ? "" : void 0,
		children: [
			explore && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: parts_module_css_default.section,
				children: t("parts")
			}),
			outline.parts.map((part, i) => {
				const done = current !== void 0 && current > i && part.state === "ready";
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					className: parts_module_css_default.item,
					ref: i === current ? active : void 0,
					"aria-current": i === current ? "step" : void 0,
					disabled: part.state === "planned",
					onClick: () => {
						actions.seekPart(i);
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: parts_module_css_default.marker,
							"data-done": done || void 0,
							"aria-hidden": "true",
							children: done ? "✓" : part.n ?? (part.kind === "overview" ? "◎" : "→")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: parts_module_css_default.label,
							children: [part.title, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PartLocation, {
								t,
								className: parts_module_css_default.path,
								place: part.place,
								file: part.place && files.get(part.place.file)
							})]
						}),
						part.state !== "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: parts_module_css_default.tag,
							children: t(part.state)
						})
					]
				}, i);
			}),
			!!outline.effects.length && effectsPart < 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: parts_module_css_default.section,
				children: t("effects")
			}),
			outline.effects.map((effect, i) => {
				const check = effect.verdict === "check";
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					className: parts_module_css_default.item,
					title: effect.name ?? effect.path,
					disabled: !explore && !actions.openFile && effectsPart < 0,
					onClick: () => {
						if (explore) explore(effect);
						else if (actions.openFile) actions.openFile(effect.path, effect.line);
						else if (effectsPart >= 0) actions.seekPart(effectsPart);
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: parts_module_css_default.marker,
							"data-check": check || void 0,
							"aria-label": t(effect.verdict),
							children: check ? "!" : "–"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: parts_module_css_default.label,
							children: [effect.text, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: parts_module_css_default.path,
								title: effect.path,
								children: [
									basename(effect.path),
									":",
									effect.line
								]
							})]
						}),
						check && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: parts_module_css_default.tag,
							"data-check": "",
							children: t("check")
						})
					]
				}, i);
			})
		]
	});
}
function Parts(props) {
	const { actions, material, t } = props;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
		className: parts_module_css_default.parts,
		"data-code-parts": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: parts_module_css_default.scroll,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: parts_module_css_default.summary,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("changes") }),
					material.total === 1 ? t("oneFile") : t("files", { count: material.total }),
					" · ",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Counts, { ...material })
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Outline, { ...props })]
		}), actions.sendBack && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: parts_module_css_default.back,
			onClick: actions.sendBack,
			children: t("sendBack")
		})]
	});
}

//#endregion
exports.Counts = Counts;
exports.Outline = Outline;
exports.PartLocation = PartLocation;
exports.basename = basename;
exports.default = Parts;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/code/parts.module.css": { text: (context) => `.P5q6Uq_parts{min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size,14px);flex-direction:column;gap:12px;display:flex}.P5q6Uq_scroll{flex:auto;min-height:0;overflow:auto}.P5q6Uq_summary{font-size:var(--dsh-content-font-size-secondary,13px);color:var(--dsw-alias-label-secondary);padding:4px 8px 12px}.P5q6Uq_summary strong{font-size:var(--dsh-content-font-size,14px);color:var(--dsw-alias-label-primary);line-height:1.65;display:block}.P5q6Uq_counts{font-variant-numeric:tabular-nums;white-space:nowrap}.P5q6Uq_counts>:first-child{color:var(--added-ink,var(--dsw-alias-state-success-primary,#328752))}.P5q6Uq_counts>:last-child{color:var(--removed-ink,var(--dsw-alias-state-error-primary))}.P5q6Uq_list{--muted:var(--dsw-alias-label-tertiary);--accent:var(--dsw-alias-state-business-primary);--warn:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary));--edge:var(--dsw-alias-border-l2);--tint:var(--dsw-alias-interactive-bg-hover);--active:var(--dsw-alias-interactive-bg-active)}.P5q6Uq_list[data-editor]{--muted:var(--subtle);--warn:var(--warning);--accent:var(--blue);--edge:var(--border-strong);--tint:var(--hover);--active:var(--selected)}.P5q6Uq_section{color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);margin-top:12px;padding:8px}[data-editor]>.P5q6Uq_section{text-transform:uppercase;color:inherit;padding-inline:16px;font-size:11px;font-weight:600}.P5q6Uq_back,.P5q6Uq_item{box-sizing:border-box;font:inherit;color:inherit;cursor:pointer;text-align:left;border-radius:var(--dsw-radius-sm,8px);background:0 0;border:none;line-height:1.5;display:flex}.P5q6Uq_item{align-items:flex-start;gap:10px;width:100%;padding:8px}.P5q6Uq_item:hover:not(:disabled),.P5q6Uq_back:hover{background:var(--tint,var(--dsw-alias-interactive-bg-hover))}.P5q6Uq_item[aria-current]{background:var(--active)}.P5q6Uq_item[aria-current] .P5q6Uq_label{font-weight:600}.P5q6Uq_item:disabled{cursor:default;color:var(--muted)}.P5q6Uq_item:focus-visible,.P5q6Uq_back:focus-visible{outline:2px solid var(--accent,var(--dsw-alias-state-business-primary));outline-offset:-2px}.P5q6Uq_marker{box-sizing:border-box;border:1px solid var(--edge);width:18px;height:18px;color:var(--muted);corner-shape:round;border-radius:50%;flex:none;place-items:center;margin-top:calc(.75em - 9px);line-height:1;display:grid}.P5q6Uq_marker,.P5q6Uq_tag{font-size:12px}.P5q6Uq_marker[data-done]{color:var(--accent);border-color:currentColor}.P5q6Uq_item[aria-current] .P5q6Uq_marker{background:var(--accent);color:var(--dsw-alias-label-on-color,white);border-color:#0000}.P5q6Uq_label{overflow-wrap:anywhere;flex:1;min-width:0}.P5q6Uq_path{color:var(--muted);font:12px/18px var(--ds-font-family-code,monospace);display:block}.P5q6Uq_tag{color:var(--muted);flex:none}.P5q6Uq_marker[data-check]{color:var(--warn);border-color:currentColor}.P5q6Uq_tag[data-check]{color:var(--warn);background:color-mix(in srgb, currentColor 10%, transparent);corner-shape:round;border-radius:99px;padding:1px 7px}[data-editor]>.P5q6Uq_item{border-radius:0;padding:7px 16px}[data-editor]>.P5q6Uq_item[aria-current] .P5q6Uq_path{color:inherit}[data-editor]>.P5q6Uq_item[aria-current] .P5q6Uq_label{font-weight:500}[data-editor] .P5q6Uq_tag[data-check]{background:0 0;padding:0}.P5q6Uq_back{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);align-self:flex-start;align-items:center;min-height:28px;margin-inline:8px;padding:0 10px;font-size:12px}` },
} }) });
