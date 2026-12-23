window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.views.js", deps: ["./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-settings-settings.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_buttons = require('./client.client-ui-buttons.module.css.js');
require('./client.client-ui-controls.module.css.js');
const require_settings_module_css = require('./client.client-settings-settings.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/migration/views.module.css.mjs
var views_module_css_default = {
	"banner": "pJLqxG_banner",
	"path": "pJLqxG_path",
	"reason": "pJLqxG_reason",
	"row": "pJLqxG_row"
};

//#endregion
//#region src/client/migration/views.tsx
function useProgress(run, t) {
	const state = (0, react.useSyncExternalStore)(run.subscribe, run.snapshot);
	switch (state?.type) {
		case "discovering": return {
			action: "stop",
			text: t("migration.search")
		};
		case "item": return {
			action: "stop",
			text: t("migration.progress", {
				index: state.index,
				total: state.total
			})
		};
		case "paused": return {
			action: "retry",
			text: t("migration.paused")
		};
		case "failed": return {
			action: "retry",
			text: t("migration.failed")
		};
		case "done": return {
			action: "done",
			text: t("migration.done", {
				copied: state.copied,
				already: state.already,
				skipped: state.quarantined
			})
		};
		default: return;
	}
}
function Card({ t, client, sourceId }) {
	const state = useProgress(client.run, t);
	const [visible, show] = (0, react.useState)(false);
	const [paused, pause] = (0, react.useState)(false);
	const [failed, fail] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		const request = new AbortController();
		client.status(request.signal).then((reply) => {
			if (!request.signal.aborted && reply.ok) {
				show(!reply.value.complete && !reply.value.dismissed && !reply.value.empty);
				pause(!!reply.value.interrupted);
			}
		}).catch((_disconnected) => void 0);
		const unsubscribe = client.subscribe(() => {
			request.abort();
			show(false);
		});
		return () => {
			request.abort();
			unsubscribe();
		};
	}, [client]);
	if (!visible || state?.action === "done") return null;
	const dismiss = async () => {
		try {
			if ((await client.dismiss()).ok) client.changed();
			else fail(true);
		} catch (_disconnected) {
			fail(true);
		}
	};
	const action = state?.action ?? (paused ? "retry" : "start");
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: views_module_css_default.banner,
		"data-citeciter-migration": action,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				role: "status",
				children: state?.text ?? t(failed ? "migration.dismissFailed" : paused ? "migration.paused" : "migration.offer")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "outline",
				onClick: () => {
					if (action === "stop") client.run.stop();
					else client.run.start(sourceId);
				},
				children: t(`migration.${action}`)
			}),
			action !== "stop" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
				label: t("migration.dismiss"),
				title: t("migration.dismiss"),
				look: "row",
				onClick: () => {
					dismiss();
				},
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
					viewBox: "0 0 16 16",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "1.4",
					strokeLinecap: "round",
					"aria-hidden": "true",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m4 4 8 8M12 4l-8 8" })
				})
			})
		]
	});
}
function reason(issue, t) {
	if ("title" in issue) return t(`migration.warning.${issue.reason}`);
	switch (issue.reason) {
		case "Invalid Topic metadata, owner or session layout": return t("migration.invalidTopic");
		case "Invalid document metadata or content size": return t("migration.invalidDocument");
		case "Unreadable migration report": return t("migration.invalidReport");
		default: return issue.reason;
	}
}
function Report({ t, client }) {
	const state = useProgress(client.run, t);
	const lifetime = (0, react.useRef)(void 0);
	const [report, set] = (0, react.useState)();
	const [failed, fail] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		lifetime.current = new AbortController();
		let controller;
		const load = () => {
			controller?.abort();
			controller = new AbortController();
			const { signal } = controller;
			Promise.all([client.status(signal), client.issues(signal)]).then(([status, result]) => {
				if (signal.aborted) return;
				if (result.ok && status.ok) {
					set({
						...result.value,
						complete: status.value.complete,
						interrupted: !!status.value.interrupted,
						empty: !!status.value.empty
					});
					fail(false);
				} else fail(true);
			}).catch((_disconnected) => {
				if (!signal.aborted) fail(true);
			});
		};
		load();
		const unsubscribe = client.subscribe(load);
		return () => {
			unsubscribe();
			controller?.abort();
			lifetime.current?.abort();
		};
	}, [client]);
	const issues = report?.issues ?? [];
	const unresolved = issues.filter((issue) => !("title" in issue)).length;
	const click = () => {
		if (state?.action === "stop") client.run.stop();
		else if (lifetime.current) client.run.start(lifetime.current.signal);
	};
	const label = report?.interrupted ? t("migration.paused") : unresolved ? t("migration.unconverted", { count: unresolved }) : t(report?.complete ? "migration.complete" : "migration.offer");
	if (!failed && !state && (!report || report.empty)) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_settings_module_css.settings_module_css_default.row,
		"data-citeciter-migration-settings": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: require_settings_module_css.settings_module_css_default.groupTitle,
			children: t("migration.title")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			variant: "outline",
			size: "sm",
			onClick: click,
			disabled: !report,
			children: t("migration.again")
		})]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_settings_module_css.settings_module_css_default.group,
		"data-citeciter-migration-settings": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: require_settings_module_css.settings_module_css_default.groupTitle,
			children: t("migration.title")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: require_settings_module_css.settings_module_css_default.card,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: require_settings_module_css.settings_module_css_default.row,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: require_settings_module_css.settings_module_css_default.text,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						role: "status",
						className: require_settings_module_css.settings_module_css_default.label,
						children: failed ? t("migration.reportFailed") : state?.text ?? label
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: require_settings_module_css.settings_module_css_default.hint,
						children: t("migration.hint")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					variant: "outline",
					size: "sm",
					onClick: click,
					disabled: !report && !failed,
					children: t(state?.action === "stop" ? "migration.stop" : report?.interrupted ? "migration.retry" : unresolved ? "migration.retryIssues" : report?.complete ? "migration.again" : "migration.start")
				})]
			}), issues.map((issue) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: require_settings_module_css.settings_module_css_default.row,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: require_settings_module_css.settings_module_css_default.text,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: views_module_css_default.reason,
						children: "title" in issue ? issue.title || t("topic.untitled") : reason(issue, t)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: `${require_settings_module_css.settings_module_css_default.hint} ${views_module_css_default.path}`,
						children: "title" in issue ? reason(issue, t) : issue.path
					})]
				})
			}, `${issue.kind}:${issue.path}:${issue.reason}`))]
		})]
	});
}
function Notice({ topicId, sourceId, details, open, draft, t }) {
	const [data, set] = (0, react.useState)();
	const [failed, fail] = (0, react.useState)(false);
	const [busy, pending] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		const request = new AbortController();
		details(topicId, request.signal).then((reply) => {
			if (!request.signal.aborted && reply.ok) set(reply.value);
		}).catch((_disconnected) => void 0);
		return () => request.abort();
	}, [topicId, details]);
	if (!data?.draft && !data?.document) return null;
	const book = data.document;
	const restore = async () => {
		if (busy || !data.draft) return;
		pending(true);
		try {
			const result = await draft({
				sourceId,
				topicId,
				quote: "",
				prompt: data.draft
			});
			fail(!result.ok);
			if (result.ok) set({ document: book });
		} catch (_unavailableComposer) {
			fail(true);
		} finally {
			pending(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: views_module_css_default.row,
		children: [
			book && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				title: book.title,
				onClick: () => open(sourceId, book.documentId, book.revision, book.anchor),
				children: t("migration.open")
			}),
			data.draft && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				disabled: busy,
				onClick: () => {
					restore();
				},
				children: t("migration.draft")
			}),
			failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				role: "alert",
				children: t("migration.draftFailed")
			})
		]
	});
}

//#endregion
exports.Card = Card;
exports.Notice = Notice;
exports.Report = Report;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/migration/views.module.css": { text: (context) => `.pJLqxG_row,.pJLqxG_banner{color:var(--dsw-alias-label-secondary);flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px;font-size:13px;line-height:20px;display:flex}.pJLqxG_row>span{flex:180px}.pJLqxG_banner{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);flex-wrap:nowrap;gap:6px;min-width:0;padding:6px 4px 6px 10px}.pJLqxG_banner>span{overflow-wrap:anywhere;flex:1;min-width:0}.pJLqxG_banner>button{flex:none}.pJLqxG_path,.pJLqxG_reason{overflow-wrap:anywhere;user-select:text}.pJLqxG_reason{font-size:13px;line-height:20px}` },
} }) });
