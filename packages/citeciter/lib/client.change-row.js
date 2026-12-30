window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.change-row.js", deps: ["./client.shared-code.js","./client.client-follow-ups.js","./client.client-streams.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-new-id.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_code = require('./client.shared-code.js');
const require_model = require('./client.client-follow-ups.js');
const require_streams = require('./client.client-streams.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_new_id = require('./client.client-new-id.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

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
	return require_code.preselect(summary.files);
}
function blockedReasons(files) {
	const counts = /* @__PURE__ */ new Map();
	for (const file of files) if (!selectable(file)) counts.set(file.omitted, (counts.get(file.omitted) ?? 0) + 1);
	return [...counts].sort((a, b) => b[1] - a[1]);
}
function load(files, selected) {
	const ticked = files.filter((file) => selected.has(file.index));
	const lines = ticked.reduce((sum, file) => sum + file.added + file.deleted, 0);
	return {
		lines,
		over: ticked.length > 1 && (ticked.length > require_code.CHANGES_LIMIT.files || lines > require_code.CHANGES_LIMIT.lines)
	};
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

var change_row_module_css_default = {
	"card": "eHgLqa_card",
	"counts": "eHgLqa_counts",
	"detail": "eHgLqa_detail",
	"error": "eHgLqa_error",
	"file": "eHgLqa_file",
	"files": "eHgLqa_files",
	"folder": "eHgLqa_folder",
	"footer": "eHgLqa_footer",
	"go": "eHgLqa_go",
	"gone": "eHgLqa_gone",
	"lines": "eHgLqa_lines",
	"over": "eHgLqa_over",
	"path": "eHgLqa_path",
	"pick": "eHgLqa_pick",
	"picker": "eHgLqa_picker",
	"reason": "eHgLqa_reason",
	"row": "eHgLqa_row"
};

const en = {
	"changes.recipient": "Start a new Topic and send the code to {model}.",
	"changes.unknown": "Start a new Topic and send the code to its model.",
	"changes.tooMany": "Over 1,500 changed lines. Select fewer files.",
	"changes.excluded": "No code to explain: {reason}. Select other files.",
	"changes.open": "Already explained · Open",
	"changes.pick": "Select files",
	"changes.start": "Start lecture",
	"changes.again": "Explain again",
	"changes.starting": "Starting…",
	"changes.loading": "Loading files…",
	"changes.title": "Changes in turn {turn}",
	"changes.selected": "Files selected: {selected} of {total}",
	"changes.lines": "{used} of {limit} changed lines",
	"changes.over": "Too much for one lecture: at most 40 files and 1,500 changed lines. Untick some files, or keep just one.",
	"changes.folder": "All in {folder}",
	"changes.send": "Sends the selected changes and excerpts from this turn to {model} in a new Topic, which uses tokens. The model may also read other files to find what is affected.",
	"changes.names": "Files you leave out are not explained. The list gives only their names and line counts.",
	"changes.limitHint": "More was changed than one lecture holds. The files that fit are ticked; swap them as you like.",
	"changes.binary": "Binary file",
	"changes.oversized": "Too large",
	"changes.secret": "Contains a key",
	"changes.secretLine": "Line {line} looks like a key",
	"changes.private": "Credentials file",
	"changes.link": "Link to elsewhere",
	"changes.special": "Not a regular file",
	"changes.missing": "File is gone",
	"changes.protected": "Protected",
	"changes.generated": "Generated",
	"changes.unselected": "Not selected",
	"changes.limit": "Over the limit",
	"changes.unavailable": "Cannot be read",
	"changes.count.binary": "{count} binary",
	"changes.count.oversized": "{count} too large",
	"changes.count.secret": "{count} with keys",
	"changes.count.private": "{count} credentials files",
	"changes.count.link": "{count} links to elsewhere",
	"changes.count.special": "{count} not regular files",
	"changes.count.missing": "{count} gone",
	"changes.count.protected": "{count} protected",
	"changes.count.unavailable": "{count} unreadable",
	"changes.skipped": "Left out: {reasons}.",
	"changes.separator": ", ",
	"changes.empty": "No file was selected.",
	"changes.none": "Nothing here can be sent to the model: {reasons}. To talk about these changes anyway, start a Topic and ask in your own words.",
	"changes.gone": "DSH no longer has this comparison, and the conversation log contains no recoverable file edits.",
	"changes.changed": "The file list changed. Choose again.",
	"changes.rebuilt": "Rebuilt from the conversation log. Changes made by shell commands are not included.",
	"changes.model-unavailable": "The Topic model is unavailable.",
	"changes.failed": "Could not start the lecture.",
	"changes.retry": "Retry",
	"changes.manual": "Open Topic to send manually",
	"changes.uncertain": "No confirmation received. Retry to check the same request."
};
const zh = {
	"changes.recipient": "在新 Topic 里讲解，代码会发给 {model}。",
	"changes.unknown": "在新 Topic 里讲解，代码会发给该 Topic 的模型。",
	"changes.tooMany": "改动超过 1,500 行，请选择更少的文件。",
	"changes.excluded": "没有可讲的代码：{reason}。请选择其他文件。",
	"changes.open": "讲过这次改动 · 打开",
	"changes.pick": "选择文件",
	"changes.start": "开始讲解",
	"changes.again": "重新讲",
	"changes.starting": "正在开讲…",
	"changes.loading": "正在读取文件清单…",
	"changes.title": "讲讲第 {turn} 轮改动",
	"changes.selected": "已选 {selected} / {total} 个文件",
	"changes.lines": "{used} / {limit} 行改动",
	"changes.over": "一次讲不下：最多 40 个文件、1,500 行改动。取消勾选一些文件，或只留一个。",
	"changes.folder": "都在 {folder} 里",
	"changes.send": "将在新 Topic 中把选中的改动和本轮对话摘录发送给 {model}，会消耗 token。模型还会查看其他文件，找出受影响的地方。",
	"changes.names": "没勾选的文件不讲，清单里只写文件名和增删行数。",
	"changes.limitHint": "改动比一次讲解放得下的多。已先勾选放得下的文件，可以换着选。",
	"changes.binary": "二进制文件",
	"changes.oversized": "太大",
	"changes.secret": "含有密钥",
	"changes.secretLine": "第 {line} 行像密钥",
	"changes.private": "凭据文件",
	"changes.link": "链接到别处",
	"changes.special": "不是普通文件",
	"changes.missing": "文件已不在",
	"changes.protected": "受保护",
	"changes.generated": "自动生成",
	"changes.unselected": "未选择",
	"changes.limit": "超出上限",
	"changes.unavailable": "读不到",
	"changes.count.binary": "{count} 个二进制文件",
	"changes.count.oversized": "{count} 个太大",
	"changes.count.secret": "{count} 个含有密钥",
	"changes.count.private": "{count} 个凭据文件",
	"changes.count.link": "{count} 个链接到别处",
	"changes.count.special": "{count} 个不是普通文件",
	"changes.count.missing": "{count} 个已不在",
	"changes.count.protected": "{count} 个受保护",
	"changes.count.unavailable": "{count} 个读不到",
	"changes.skipped": "不能讲的：{reasons}。",
	"changes.separator": "，",
	"changes.empty": "没有选中文件。",
	"changes.none": "这些文件都不能发给模型：{reasons}。想聊这次改动，可以开一个 Topic 用自己的话问。",
	"changes.gone": "DSH 已不再保留这次对比，对话记录中也没有能还原的文件改动。",
	"changes.changed": "文件列表变了，请重新选择。",
	"changes.rebuilt": "按对话记录还原，不含命令行做的改动。",
	"changes.model-unavailable": "当前 Topic 的模型不可用。",
	"changes.failed": "未能开始讲解。",
	"changes.retry": "重试",
	"changes.manual": "打开 Topic 手动发送",
	"changes.uncertain": "没有收到确认。重试会核对同一次请求。"
};
const dictionaries = {
	en,
	zh
};

function reason(t, file) {
	if (!file.omitted) return void 0;
	return file.omitted === "secret" && file.line ? t("changes.secretLine", { line: file.line }) : t(`changes.${file.omitted}`);
}
function Picker({ summary, again, t, start, id, initial, groups, remember, escape }) {
	const [selected, setSelected] = (0, react.useState)(() => new Set(initial ?? initialSelection(summary)));
	const [active, setActive] = (0, react.useState)(0);
	const { files, model, total } = summary;
	const view = require_code.pathView(files.map((file) => file.path), summary.home);
	const open = files.filter((file) => file.omitted === void 0);
	const crowded = require_code.preselect(files).length < open.length;
	const { lines, over } = load(files, selected);
	const blocked = blockedReasons(files);
	const reasons = blocked.map(([kind, count]) => t(`changes.count.${kind}`, { count })).join(t("changes.separator"));
	const number = (value) => value.toLocaleString();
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
			view.base && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: change_row_module_css_default.folder,
				title: view.base,
				children: t("changes.folder", { folder: view.base })
			}),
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
							children: view.short(file.path)
						}),
						file.omitted && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: change_row_module_css_default.reason,
							children: reason(t, file)
						}),
						(!file.omitted || file.added + file.deleted > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: change_row_module_css_default.counts,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["+", file.added] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["−", file.deleted] })]
						})
					]
				}, file.index))
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: change_row_module_css_default.detail,
				children: [summary.origin.kind === "turn" && summary.origin.rebuilt && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: t("changes.rebuilt") }), !files.some(selectable) ? t("changes.none", { reasons }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					blocked.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t("changes.skipped", { reasons }), " "] }),
					crowded && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t("changes.limitHint"), " "] }),
					!model ? t("changes.model-unavailable") : t("changes.send", { model: require_model.modelLabel(model, groups) }),
					selected.size < total && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" ", t("changes.names")] })
				] })]
			}),
			over && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: change_row_module_css_default.over,
				role: "status",
				children: t("changes.over")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: change_row_module_css_default.footer,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [t("changes.selected", {
					selected: selected.size,
					total
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: change_row_module_css_default.lines,
					"data-over": over || void 0,
					children: [" · ", t("changes.lines", {
						used: number(lines),
						limit: number(require_code.CHANGES_LIMIT.lines)
					})]
				})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					variant: "primary",
					size: "sm",
					disabled: !model || selected.size === 0 || over,
					onClick: () => start(files.filter((file) => selected.has(file.index)).map((file) => file.index)),
					children: t(again ? "changes.again" : "changes.start")
				})]
			})
		]
	});
}
function ChangeRow({ sessionId, changeSeq, summary, explain, uncertain, useTopics, useTopicModel, useProjection, useModels, useDocumentPortal, locale, open }) {
	const t = locale(dictionaries);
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
			const message = result.reason !== "nothing" ? t(`changes.${result.reason}`) : !result.omitted ? t("changes.empty") : result.omitted === "limit" ? t("changes.tooMany") : t("changes.excluded", { reason: t(`changes.${result.omitted}`) });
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
			requestId: require_new_id.newId(),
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
				message: t("notice.actionFailed", { message: require_streams.failureReason(t, error) }),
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
	const label = state.phase === "failed" ? t(state.manual ? "changes.manual" : "changes.retry") : state.phase === "loading" ? t("changes.loading") : state.phase === "starting" ? t("changes.starting") : previous ? t((previous.turns ?? 0) === 0 && !previous.running ? "changes.manual" : "changes.open") : t("changes.explain");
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

exports.default = ChangeRow;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/entry/change-row.module.css": { text: (context) => `.eHgLqa_card{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);min-width:0;color:var(--dsw-alias-label-primary);font:13px/20px var(--dsw-font-family);overflow:hidden;container-type:inline-size}.eHgLqa_row,.eHgLqa_footer,.eHgLqa_go,.eHgLqa_pick,.eHgLqa_counts{align-items:center;display:flex}.eHgLqa_row{box-sizing:border-box;gap:6px;min-height:44px;padding:5px 7px}.eHgLqa_go,.eHgLqa_pick{min-width:0;min-height:32px;color:inherit;font:inherit;cursor:pointer;text-align:start;background:0 0;border:none;border-radius:8px;padding:4px 7px}.eHgLqa_go{flex:1;gap:9px;padding-inline-start:5px;font-weight:500}.eHgLqa_go svg,.eHgLqa_pick svg{flex:none}.eHgLqa_pick{color:var(--dsw-alias-label-secondary);gap:3px;font-size:12px}.eHgLqa_pick[aria-expanded=true] svg{transform:rotate(180deg)}.eHgLqa_go:disabled,.eHgLqa_pick:disabled{cursor:default}.eHgLqa_card[aria-busy=true] button{cursor:progress}.eHgLqa_go:focus-visible,.eHgLqa_pick:focus-visible,.eHgLqa_file:has(:focus-visible){outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}.eHgLqa_error{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere;padding:0 14px 10px}.eHgLqa_gone{color:var(--dsw-alias-label-secondary);padding:10px 14px}.eHgLqa_files{overscroll-behavior:contain;border-block:.5px solid var(--dsw-alias-border-l2);max-height:min(42vh,320px);overflow:auto}.eHgLqa_file{cursor:pointer;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:0 8px;padding:7px 14px;font-size:12px;display:grid}.eHgLqa_file input{accent-color:var(--dsw-alias-state-business-primary);margin:0}.eHgLqa_file input:focus-visible{outline:none}.eHgLqa_file:has([aria-disabled=true]){cursor:default;color:var(--dsw-alias-label-tertiary)}.eHgLqa_file input[aria-disabled=true]{opacity:.55}.eHgLqa_path{overflow-wrap:anywhere}.eHgLqa_reason{color:var(--dsw-alias-label-secondary);font-size:11px}.eHgLqa_counts{font:11px/18px var(--ds-font-family-code);grid-column:4;gap:6px}.eHgLqa_counts span:first-child{color:var(--dsw-alias-state-success-primary)}.eHgLqa_counts span:last-child{color:var(--dsw-alias-state-error-primary)}.eHgLqa_detail{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.eHgLqa_folder{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;margin:10px 14px -4px;font-size:12px;line-height:18px}.eHgLqa_over{color:var(--dsw-alias-state-error-primary);margin-inline:14px;font-size:12px;line-height:18px}.eHgLqa_lines{white-space:nowrap}.eHgLqa_lines[data-over]{color:var(--dsw-alias-state-error-primary)}.eHgLqa_picker{gap:10px;padding-bottom:12px;display:grid}.eHgLqa_detail,.eHgLqa_footer{min-width:0;margin-inline:14px}.eHgLqa_footer{flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:12px}@media (hover:hover){.eHgLqa_go:hover:enabled,.eHgLqa_pick:hover:enabled,.eHgLqa_file:has([aria-disabled=false]):hover{background:var(--dsw-alias-interactive-bg-hover)}}@media (pointer:coarse){.eHgLqa_go,.eHgLqa_pick,.eHgLqa_file{box-sizing:border-box;min-height:44px}}@container (width<=380px){.eHgLqa_file{grid-template-columns:auto minmax(0,1fr) auto}.eHgLqa_reason{grid-area:2/2}.eHgLqa_counts{grid-area:1/3}.eHgLqa_go{gap:5px}.eHgLqa_row{gap:2px}.eHgLqa_pick{max-width:39%}}` },
} }) });
