window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.teacher.js", deps: ["./client.shared-teacher.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-settings-values.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_addresses = require('./client.shared-teacher.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_values = require('./client.client-settings-values.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/teacher/locale.ts
const teacherEn = {
	"teacher.close": "Close",
	"teacher.review": "Review · {count}",
	"teacher.title": "Review the evidence",
	"teacher.recovered": "Command failed, then succeeded: {subject}",
	"teacher.revised": "Edited again: {subject}",
	"teacher.corrected": "The assistant signalled a correction",
	"teacher.interface": "Interface or configuration edit: {subject}",
	"teacher.prompt": "What changed here? Cite the source event numbers, separate evidence from assumptions, and suggest one test that could disprove the explanation.",
	"teacher.size": "Draft addition: {bytes} / {limit} UTF-8 bytes. Excludes Topic history and tools.",
	"teacher.dismiss": "Dismiss",
	"teacher.draft": "Add to Topic draft",
	"teacher.failed": "Could not add this review. Check the Topic draft and try again if needed.",
	"teacher.expired": "This marker expired. Choose another one."
};
const teacherZh = {
	"teacher.close": "关闭",
	"teacher.review": "复盘 · {count}",
	"teacher.title": "复盘证据",
	"teacher.recovered": "命令先失败，后成功：{subject}",
	"teacher.revised": "再次修改了同一文件：{subject}",
	"teacher.corrected": "助手明确更正了说法",
	"teacher.interface": "改动了接口或配置：{subject}",
	"teacher.prompt": "这里发生了什么变化？请引用来源事件编号，区分证据和推测，再给出一个能推翻这个解释的测试。",
	"teacher.size": "新增草稿：{bytes} / {limit} 字节（UTF-8）。不含 Topic 历史和工具。",
	"teacher.dismiss": "忽略这条",
	"teacher.draft": "加入 Topic 草稿",
	"teacher.failed": "未能加入复盘内容。请检查 Topic 草稿，必要时再试。",
	"teacher.expired": "这条标记已过期，请选择其他标记。"
};

//#endregion
//#region \0citeciter-css:src/client/teacher/teacher.module.css.mjs
var teacher_module_css_default = {
	"hint": "_2vcI9G_hint",
	"list": "_2vcI9G_list",
	"offer": "_2vcI9G_offer",
	"preview": "_2vcI9G_preview",
	"row": "_2vcI9G_row"
};

//#endregion
//#region src/client/teacher/index.tsx
const TAB_KINDS = /* @__PURE__ */ new Set([
	require_addresses.HOME_TAB_KIND,
	require_addresses.TOPIC_TAB_KIND,
	require_addresses.DOC_TAB_KIND,
	"citeciter-board"
]);
const BUDGET = 6144;
function TeacherDock(props) {
	const { useMounted, useSessions, sessionId } = props;
	const mounted = useMounted((id) => id === sessionId);
	const source = useSessions((state) => {
		const row = state.byId[sessionId];
		return !!row && row.origin !== "side" && row.origin !== "subagent";
	});
	return mounted && source ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SourceDock, { ...props }, sessionId) : null;
}
function SourceDock(props) {
	const { sessionId, useOpenTabs, useSettings, enabled } = props;
	const open = useOpenTabs((tabs) => tabs.some((tab) => tab.sessionId === sessionId && TAB_KINDS.has(tab.kind)));
	const on = useSettings((form) => form.status === "ready" ? require_values.readSettings(form.value).teacherMarkers : enabled());
	return open && on ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Review, { ...props }) : null;
}
function Review({ sessionId, useDocumentPortal, watch, draft, t }) {
	const portal = useDocumentPortal();
	const [markers, setMarkers] = (0, react.useState)([]);
	const [selected, select] = (0, react.useState)();
	const [pending, setPending] = (0, react.useState)(false);
	const [failed, setFailed] = (0, react.useState)(false);
	(0, react.useEffect)(() => watch(sessionId, (frame) => {
		if (frame.type === "baseline") {
			setMarkers(frame.markers);
			select(void 0);
		} else if (frame.type === "remove") setMarkers((old) => old.filter((item) => item.id !== frame.id));
		else setMarkers((old) => [frame.marker, ...old.filter((item) => item.id !== frame.marker.id)]);
	}), [sessionId, watch]);
	const newest = markers[0];
	if (!newest) return null;
	const marker = markers.find((item) => item.id === selected);
	const reason = (item) => t(`teacher.${item.reason}`, { subject: item.subject });
	const prompt = t("teacher.prompt");
	const preview = marker ? `${marker.quote.replace(/^/gmu, "> ")}\n\n${prompt}` : "";
	const bytes = new TextEncoder().encode(preview).length;
	const choose = (id) => {
		setFailed(false);
		select(id);
	};
	const dismiss = () => {
		choose(void 0);
		setMarkers((old) => old.filter((item) => item.id !== selected));
	};
	const add = async () => {
		if (!marker || pending || bytes > BUDGET) return;
		setPending(true);
		try {
			if (await draft(sessionId, marker, prompt, reason(marker))) dismiss();
			else setFailed(true);
		} catch (_draftFailed) {
			setFailed(true);
		} finally {
			setPending(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		className: teacher_module_css_default.offer,
		type: "button",
		"aria-haspopup": "dialog",
		"data-citeciter-review": "",
		onClick: () => choose(newest.id),
		children: t("teacher.review", { count: markers.length })
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_controls.Dialog, {
		open: selected !== void 0,
		portal,
		title: t("teacher.title"),
		closeLabel: t("teacher.close"),
		onClose: () => {
			if (!pending) choose();
		},
		footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			disabled: !marker || pending,
			onClick: dismiss,
			children: t("teacher.dismiss")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			variant: "primary",
			disabled: !marker || pending || bytes > BUDGET,
			onClick: () => {
				add();
			},
			children: t("teacher.draft")
		})] }),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: teacher_module_css_default.list,
				children: markers.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					"aria-pressed": item.id === selected,
					className: teacher_module_css_default.row,
					disabled: pending,
					onClick: () => choose(item.id),
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: reason(item) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: item.seqs.map((seq) => `#${seq}`).join(" · ") })]
				}, item.id))
			}),
			marker ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
				className: teacher_module_css_default.preview,
				"data-citeciter-review-preview": "",
				children: preview
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: teacher_module_css_default.hint,
				children: t("teacher.size", {
					bytes,
					limit: BUDGET
				})
			})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("teacher.expired") }),
			failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				children: t("teacher.failed")
			})
		]
	})] });
}
function registerTeacher(ctx, host, config) {
	ctx.effect(() => ctx.locale.register("citeciterTeacher", {
		zh: teacherZh,
		en: teacherEn
	}), "citeciter: teacher dictionary");
	ctx.inject(["configForms"], (scope) => {
		const { mounted, openTabs } = scope.sidebarRight;
		const injected = {
			hooks: {
				mounted,
				openTabs,
				settings: scope.configForms.get("citeciter")
			},
			enabled: () => config.teacherMarkers?.get() === true,
			watch(sourceId, receive) {
				const stream = scope.remote.$stream({
					name: `citeciter teacher ${sourceId}`,
					open: (signal) => scope.remote.citeciter.teacher({ sourceId }, signal),
					ended: () => /* @__PURE__ */ new Error("Teacher watch closed")
				});
				let active = true;
				const pump = async () => {
					try {
						for await (const item of stream) {
							if (!active) return;
							if (item.value.type === "baseline") item.accept();
							receive(item.value);
						}
					} catch (error) {
						if (active) scope.logger("citeciter").warn("teacher watch ended: %s", error);
					} finally {
						if (active) receive({
							type: "baseline",
							markers: []
						});
					}
				};
				pump();
				return () => {
					active = false;
					stream.dispose();
				};
			},
			async draft(sourceId, marker, prompt, title) {
				if (mounted.getSnapshot() !== sourceId) return false;
				const result = await scope.remote.citeciter.prepare({
					sourceId,
					target: "active",
					title: title.slice(0, 60),
					evidence: {
						kind: "teacher",
						markerId: marker.id
					}
				});
				if (!result.ok || result.value.draft?.quote !== marker.quote || mounted.getSnapshot() !== sourceId) return false;
				return (await host.draft({
					sourceId,
					topicId: result.value.topicId,
					quote: marker.quote,
					prompt
				})).ok;
			}
		};
		scope.slots.inject("conversation.composer.dock", () => scope.slots.register({
			name: "conversation.composer.dock",
			id: "citeciter.teacher",
			order: 2,
			locale: "citeciterTeacher",
			inject: () => injected
		}, TeacherDock));
	});
}

//#endregion
exports.registerTeacher = registerTeacher;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/teacher/teacher.module.css": { text: (context) => `._2vcI9G_offer,._2vcI9G_row{border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:0}._2vcI9G_offer{font-size:var(--dsh-content-font-size-secondary,12px);white-space:nowrap;padding:1px 6px;line-height:20px}._2vcI9G_offer:hover,._2vcI9G_row:hover{background:var(--dsw-alias-interactive-bg-hover)}._2vcI9G_list{grid-template-columns:minmax(0,1fr);max-height:20vh;display:grid;overflow:auto}._2vcI9G_row{text-align:start;gap:2px;padding:6px 8px;display:grid}._2vcI9G_row[aria-pressed=true]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-active)}._2vcI9G_row span{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}._2vcI9G_row small,._2vcI9G_hint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}._2vcI9G_preview{border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);white-space:pre-wrap;overflow-wrap:anywhere;max-height:32vh;font:inherit;font-size:var(--dsh-content-font-size,14px);user-select:text;margin:0;padding:10px;overflow:auto}` },
} }) });
