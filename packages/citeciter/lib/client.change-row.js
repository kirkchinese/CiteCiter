window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.change-row.js", deps: ["./client.shared-code.js","./client.client-follow-ups.js","./client.client-streams.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_code = require('./client.shared-code.js');
const require_model = require('./client.client-follow-ups.js');
const require_streams = require('./client.client-streams.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/entry/changes.ts
function recipient(setting, selection, directory) {
	const configured = typeof setting === "string" ? setting.trim() : "";
	const slash = configured.indexOf("/");
	if (slash > 0 && slash < configured.length - 1) return require_model.modelLabel({
		provider: configured.slice(0, slash).trim(),
		model: configured.slice(slash + 1).trim()
	}, directory?.groups);
	const next = directory?.current ?? selection?.next;
	return next?.provider && next.model ? require_model.modelLabel(next, directory?.groups) : void 0;
}
function selectable(file) {
	return file.omitted === void 0 || file.omitted === "generated";
}
function initialSelection(summary) {
	return summary.files.filter((file) => file.omitted === void 0).map((file) => file.index);
}
function selectedPaths(summary, indexes) {
	const selected = new Set(indexes);
	return new Set(summary?.files.filter((file) => selected.has(file.index)).map((file) => file.path));
}
function needsPicker(summary) {
	return summary.total >= require_code.CHANGES_CONFIRM.files || summary.added + summary.deleted >= require_code.CHANGES_CONFIRM.lines || !summary.files.some((file) => file.omitted === void 0);
}
function previousLecture(rows, seq) {
	let latest;
	for (const row of rows) {
		if (row.deletionPending || row.code?.kind !== "turn" || row.code.seq !== seq) continue;
		if (latest === void 0 || row.createdAt > latest.createdAt) latest = row;
	}
	return latest;
}
async function explainOnce(uncertain, key, explain, input) {
	uncertain.set(key, input);
	const result = await explain(input);
	if (uncertain.get(key) === input) uncertain.delete(key);
	return result;
}

//#endregion
//#region \0citeciter-css:src/client/entry/change-row.module.css.mjs
var change_row_module_css_default = {
	"card": "eHgLqa_card",
	"counts": "eHgLqa_counts",
	"detail": "eHgLqa_detail",
	"error": "eHgLqa_error",
	"file": "eHgLqa_file",
	"files": "eHgLqa_files",
	"footer": "eHgLqa_footer",
	"go": "eHgLqa_go",
	"gone": "eHgLqa_gone",
	"path": "eHgLqa_path",
	"pick": "eHgLqa_pick",
	"picker": "eHgLqa_picker",
	"reason": "eHgLqa_reason",
	"row": "eHgLqa_row"
};

//#endregion
//#region src/client/entry/change-row.tsx
function Picker({ summary, again, t, start, id, initial, groups, remember, escape }) {
	const [selected, setSelected] = (0, react.useState)(() => new Set(initial ?? initialSelection(summary)));
	const [active, setActive] = (0, react.useState)(0);
	const { files, model, total } = summary;
	const limited = total > 40 || summary.added + summary.deleted > 1500;
	const navigate = (event) => {
		if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const index = event.key === "ArrowDown" ? Math.min(active + 1, files.length - 1) : event.key === "ArrowUp" ? Math.max(active - 1, 0) : event.key === "Home" ? 0 : event.key === "End" ? files.length - 1 : void 0;
		if (index === void 0) return;
		event.preventDefault();
		event.stopPropagation();
		const row = event.currentTarget.children[index];
		if (index === active) row?.scrollIntoView({
			block: "nearest",
			inline: "nearest",
			behavior: "instant"
		});
		else row?.querySelector("input")?.focus({ preventScroll: true });
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: change_row_module_css_default.picker,
		id,
		onKeyDown: escape,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: change_row_module_css_default.files,
				role: "group",
				"aria-label": t("changes.pick"),
				onKeyDown: navigate,
				children: files.map((file, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					className: change_row_module_css_default.file,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							tabIndex: index === active ? 0 : -1,
							onFocus: (event) => {
								setActive(index);
								event.currentTarget.labels?.[0]?.scrollIntoView({
									block: "nearest",
									inline: "nearest",
									behavior: "instant"
								});
							},
							checked: selected.has(file.index),
							"aria-disabled": !selectable(file),
							onClick: (event) => {
								if (!selectable(file)) event.preventDefault();
							},
							onChange: (event) => {
								if (!selectable(file)) return;
								const next = new Set(selected);
								if (event.target.checked) next.add(file.index);
								else next.delete(file.index);
								setSelected(next);
								remember([...next]);
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: change_row_module_css_default.path,
							title: file.path,
							children: file.path
						}),
						file.omitted && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: change_row_module_css_default.reason,
							children: t(`changes.${file.omitted}`)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: change_row_module_css_default.counts,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["+", file.added] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["−", file.deleted] })]
						})
					]
				}, file.index))
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: change_row_module_css_default.detail,
				children: [
					summary.origin.kind === "turn" && summary.origin.rebuilt && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: t("changes.rebuilt") }),
					!files.some(selectable) ? t("changes.nothing") : !model ? t("changes.model-unavailable") : t("changes.send", { model: require_model.modelLabel(model, groups) }),
					selected.size < total && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" ", t("changes.names")] }),
					limited && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" ", t("changes.limitHint")] })
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: change_row_module_css_default.footer,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("changes.selected", {
					selected: selected.size,
					total
				}) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					variant: "primary",
					size: "sm",
					disabled: !model || selected.size === 0,
					onClick: () => start(files.filter((file) => selected.has(file.index)).map((file) => file.index)),
					children: t(again ? "changes.again" : "changes.start")
				})]
			})
		]
	});
}
function ChangeRow({ sessionId, changeSeq, summary, explain, uncertain, useTopics, useTopicModel, useProjection, useModels, useDocumentPortal, t, open }) {
	const id = (0, react.useId)();
	const trigger = (0, react.useRef)(null);
	const saved = (0, react.useRef)(void 0);
	const portal = useDocumentPortal();
	const directory = useModels((state) => state);
	const model = recipient(useTopicModel((value) => value), useProjection("modelSelection"), directory);
	const key = `${sessionId}:${changeSeq}`;
	const previous = useTopics((snapshot) => previousLecture(snapshot.topics.topics, changeSeq));
	const [state, set] = (0, react.useState)(() => uncertain.has(key) ? {
		phase: "failed",
		message: t("changes.uncertain"),
		pick: false
	} : { phase: "ready" });
	const busy = state.phase === "loading" || state.phase === "starting";
	const expanded = state.phase === "picker";
	const close = () => {
		set({ phase: "ready" });
		trigger.current?.focus();
	};
	const escape = (event) => {
		if (!expanded || event.key !== "Escape" || event.nativeEvent.isComposing) return;
		event.preventDefault();
		event.stopPropagation();
		close();
	};
	const origin = {
		kind: "turn",
		seq: changeSeq
	};
	const send = async (input, changes) => {
		set({ phase: "starting" });
		let result;
		try {
			result = await explainOnce(uncertain, key, explain, input);
		} catch (_unconfirmed) {
			set({
				phase: "failed",
				message: t("changes.uncertain"),
				pick: false
			});
			return;
		}
		if (!result.accepted) {
			if (result.reason === "gone") return set({ phase: "gone" });
			if (result.reason === "changed") return void load(true, selectedPaths(changes, input.files));
			const message = result.reason !== "nothing" || !result.omitted ? t(`changes.${result.reason}`) : result.omitted === "limit" ? t("changes.tooMany") : t("changes.excluded", { reason: t(`changes.${result.omitted}`) });
			if (result.reason === "nothing" && changes) set({
				phase: "picker",
				message,
				summary: changes,
				initial: input.files
			});
			else set({
				phase: "failed",
				message,
				manual: result.topicId,
				pick: input.files !== void 0
			});
			return;
		}
		saved.current = void 0;
		set({ phase: "ready" });
		open(result.topicId);
	};
	const start = (changes, files) => {
		if (changes.origin.kind !== "turn") return;
		send({
			sourceId: sessionId,
			origin,
			requestId: crypto.randomUUID(),
			title: t("changes.title", { turn: changes.origin.turn }),
			...files === void 0 ? {} : {
				files,
				rebuilt: changes.origin.rebuilt === true
			}
		}, changes);
	};
	const load = async (pick, preserve) => {
		set({ phase: "loading" });
		try {
			const changes = await summary({
				sourceId: sessionId,
				origin
			});
			const paths = preserve ?? saved.current;
			if (changes.state === "gone") set({ phase: "gone" });
			else if (changes.origin.kind !== "turn" || changes.origin.seq !== changeSeq) set({
				phase: "failed",
				message: t("changes.failed"),
				pick
			});
			else if (paths) set({
				phase: "picker",
				summary: changes,
				...preserve ? { message: t("changes.changed") } : {},
				initial: changes.files.filter((file) => selectable(file) && paths.has(file.path)).map((file) => file.index)
			});
			else if (pick || needsPicker(changes)) set({
				phase: "picker",
				summary: changes
			});
			else start(changes);
		} catch (error) {
			set({
				phase: "failed",
				message: t("notice.actionFailed", { message: require_streams.failureText(error) }),
				pick
			});
		}
	};
	const main = () => {
		if (state.phase === "failed") {
			if (state.manual) return open(state.manual);
			const retry = uncertain.get(key);
			retry ? send(retry) : load(state.pick);
			return;
		}
		if (previous) return open(previous.topicId);
		if (!expanded) load(false);
	};
	const label = state.phase === "failed" ? t(state.manual ? "changes.manual" : "home.retry") : state.phase === "loading" ? t("changes.loading") : state.phase === "starting" ? t("changes.starting") : previous ? t((previous.turns ?? 0) === 0 && !previous.running ? "changes.manual" : "changes.open") : t("changes.explain");
	const hint = model ? t("changes.recipient", { model }) : t("changes.unknown");
	const direct = !previous && state.phase === "ready";
	const button = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		type: "button",
		className: change_row_module_css_default.go,
		disabled: busy || expanded && !previous,
		onClick: main,
		"aria-description": direct ? hint : void 0,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.CiterIcon, { size: 22 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: label })]
	});
	if (state.phase === "gone") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: change_row_module_css_default.card,
		"data-citeciter-changes": changeSeq,
		children: [previous && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: change_row_module_css_default.row,
			children: button
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: change_row_module_css_default.gone,
			role: "status",
			children: t("changes.gone")
		})]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: change_row_module_css_default.card,
		"data-citeciter-changes": changeSeq,
		"aria-busy": busy,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: change_row_module_css_default.row,
				children: [direct ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
					label: hint,
					portal,
					side: "top",
					children: button
				}) : button, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					className: change_row_module_css_default.pick,
					ref: trigger,
					"aria-expanded": expanded,
					"aria-controls": expanded ? id : void 0,
					disabled: uncertain.has(key),
					"aria-disabled": busy,
					onKeyDown: escape,
					onClick: () => {
						if (busy) return;
						if (expanded) close();
						else load(true);
					},
					children: [t("changes.pick"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ChevronDownIcon, {})]
				})]
			}),
			"message" in state && state.message && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: change_row_module_css_default.error,
				role: "alert",
				children: state.message
			}),
			state.phase === "picker" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Picker, {
				id,
				summary: state.summary,
				groups: directory?.groups,
				initial: state.initial,
				again: !!previous,
				t,
				escape,
				remember: (indexes) => {
					saved.current = selectedPaths(state.summary, indexes);
				},
				start: (files) => start(state.summary, files)
			})
		]
	});
}

//#endregion
exports.default = ChangeRow;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/entry/change-row.module.css": { text: (context) => `.eHgLqa_card{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);min-width:0;color:var(--dsw-alias-label-primary);font:13px/20px var(--dsw-font-family);overflow:hidden;container-type:inline-size}.eHgLqa_row,.eHgLqa_footer,.eHgLqa_go,.eHgLqa_pick,.eHgLqa_counts{align-items:center;display:flex}.eHgLqa_row{box-sizing:border-box;gap:6px;min-height:44px;padding:5px 7px}.eHgLqa_go,.eHgLqa_pick{min-width:0;min-height:32px;color:inherit;font:inherit;cursor:pointer;text-align:start;background:0 0;border:none;border-radius:8px;padding:4px 7px}.eHgLqa_go{flex:1;gap:9px;padding-inline-start:5px;font-weight:500}.eHgLqa_go svg,.eHgLqa_pick svg{flex:none}.eHgLqa_pick{color:var(--dsw-alias-label-secondary);gap:3px;font-size:12px}.eHgLqa_pick[aria-expanded=true] svg{transform:rotate(180deg)}.eHgLqa_go:disabled,.eHgLqa_pick:disabled{cursor:default}.eHgLqa_card[aria-busy=true] button{cursor:progress}.eHgLqa_go:focus-visible,.eHgLqa_pick:focus-visible,.eHgLqa_file:has(:focus-visible){outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}.eHgLqa_error{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere;padding:0 14px 10px}.eHgLqa_gone{color:var(--dsw-alias-label-secondary);padding:10px 14px}.eHgLqa_files{overscroll-behavior:contain;border-block:.5px solid var(--dsw-alias-border-l2);max-height:min(42vh,320px);overflow:auto}.eHgLqa_file{cursor:pointer;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:0 8px;padding:7px 14px;font-size:12px;display:grid}.eHgLqa_file input{accent-color:var(--dsw-alias-state-business-primary);margin:0}.eHgLqa_file input:focus-visible{outline:none}.eHgLqa_file:has([aria-disabled=true]){cursor:default;color:var(--dsw-alias-label-tertiary)}.eHgLqa_file input[aria-disabled=true]{opacity:.55}.eHgLqa_path{overflow-wrap:anywhere}.eHgLqa_reason{color:var(--dsw-alias-label-secondary);font-size:11px}.eHgLqa_counts{font:11px/18px var(--ds-font-family-code);grid-column:4;gap:6px}.eHgLqa_counts span:first-child{color:var(--dsw-alias-state-success-primary)}.eHgLqa_counts span:last-child{color:var(--dsw-alias-state-error-primary)}.eHgLqa_detail{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.eHgLqa_picker{gap:10px;padding-bottom:12px;display:grid}.eHgLqa_detail,.eHgLqa_footer{min-width:0;margin-inline:14px}.eHgLqa_footer{flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:12px}@media (hover:hover){.eHgLqa_go:hover:enabled,.eHgLqa_pick:hover:enabled,.eHgLqa_file:has([aria-disabled=false]):hover{background:var(--dsw-alias-interactive-bg-hover)}}@media (pointer:coarse){.eHgLqa_go,.eHgLqa_pick,.eHgLqa_file{box-sizing:border-box;min-height:44px}}@container (width<=380px){.eHgLqa_file{grid-template-columns:auto minmax(0,1fr) auto}.eHgLqa_reason{grid-area:2/2}.eHgLqa_counts{grid-area:1/3}.eHgLqa_go{gap:5px}.eHgLqa_row{gap:2px}.eHgLqa_pick{max-width:39%}}` },
} }) });
