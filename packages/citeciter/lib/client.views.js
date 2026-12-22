window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.views.js", deps: ["./client.client-ui-controls.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_controls = require('./client.client-ui-controls.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/migration/views.module.css.mjs
var views_module_css_default = { "row": "pJLqxG_row" };

//#endregion
//#region src/client/migration/views.tsx
function Card({ t, status, start }) {
	const run = (0, react.useRef)(void 0);
	const [state, set] = (0, react.useState)();
	(0, react.useEffect)(() => {
		const request = new AbortController();
		status(request.signal).then((reply) => {
			if (!request.signal.aborted && reply.ok && !reply.value.complete) set({
				text: t("migration.offer"),
				action: "start"
			});
		}).catch((_disconnected) => void 0);
		return () => {
			request.abort();
			run.current?.abort();
		};
	}, [status, t]);
	if (!state) return null;
	const click = async () => {
		if (run.current) {
			run.current.abort();
			set({
				text: t("migration.paused"),
				action: "retry"
			});
			return;
		}
		const controller = new AbortController();
		run.current = controller;
		set({
			text: t("migration.search"),
			action: "stop"
		});
		let warning = false, done = false;
		try {
			for await (const frame of start(controller.signal)) {
				if (controller.signal.aborted) break;
				if (frame.type === "item") {
					warning ||= !!frame.warning;
					set({
						text: t("migration.progress", {
							index: frame.index,
							total: frame.total
						}),
						action: "stop"
					});
				} else if (frame.type === "done") {
					done = true;
					const text = t("migration.done", {
						copied: frame.copied,
						already: frame.already,
						skipped: frame.quarantined
					});
					set({
						text: warning ? `${text} ${t("migration.warning")}` : text,
						action: frame.quarantined ? "retry" : "done"
					});
				}
			}
		} catch (_streamLost) {} finally {
			run.current = void 0;
			if (!done && !controller.signal.aborted) set({
				text: t("migration.failed"),
				action: "retry"
			});
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: views_module_css_default.row,
		"data-citeciter-migration": state.action,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "status",
			children: state.text
		}), state.action !== "done" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
			size: "sm",
			variant: "outline",
			onClick: () => {
				click();
			},
			children: t(`migration.${state.action}`)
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
			book && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
				size: "sm",
				title: book.title,
				onClick: () => open(sourceId, book.documentId, book.revision, book.anchor),
				children: t("migration.open")
			}),
			data.draft && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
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
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/migration/views.module.css": { text: (context) => `.pJLqxG_row{color:var(--dsw-text-secondary);flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px;font-size:13px;display:flex}.pJLqxG_row>span{flex:180px}` },
} }) });
