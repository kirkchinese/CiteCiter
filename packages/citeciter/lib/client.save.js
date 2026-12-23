window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.save.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/notes/save.module.css.mjs
var save_module_css_default = { "row": "aEO2Kq_row" };

//#endregion
//#region src/client/notes/locale.ts
const en = {
	saving: "Saving note…",
	pictures: "Saving board image {current} of {total}…",
	saved: "Saved",
	open: "Open in Obsidian",
	copy: "Save another copy",
	earlier: "Saved on {date}.",
	omitted: "Some content was omitted. See the note for details.",
	retry: "Retry",
	disabled: "The save settings changed. Check the vault and turn on Save to Obsidian.",
	vault: "Vault not found. Reconnect it in Citer settings.",
	folder: "Cannot write to the notes folder. Check its name and permissions.",
	full: "Not enough disk space. Free up some space and try again.",
	empty: "No lecture or messages to save yet.",
	expired: "The connection was interrupted. Check the vault before retrying.",
	failed: "Could not save the note. Check the vault and try again.",
	busy: "Another note is being saved. Try again when it is done."
};
const zh = {
	saving: "正在保存笔记…",
	pictures: "正在保存板书（{current}/{total}）…",
	saved: "已存入",
	open: "在 Obsidian 中打开",
	copy: "再存一份",
	earlier: "{date}存过一次。",
	omitted: "有些内容未能保存，详见笔记。",
	retry: "重试",
	disabled: "保存设置已更改。请检查笔记库并开启“存进 Obsidian”。",
	vault: "找不到笔记库，请在 Citer 设置里重新连接。",
	folder: "无法写入笔记文件夹，请检查文件夹名称和写入权限。",
	full: "磁盘空间不足，请腾出空间再试。",
	empty: "这个 Topic 还没有可保存的讲解或消息。",
	expired: "连接中断，请先检查笔记库再重试。",
	failed: "未能保存笔记，请检查笔记库后重试。",
	busy: "正在保存另一份笔记，请稍后再试。"
};
const dictionaries = {
	en,
	zh
};

//#endregion
//#region src/client/notes/save.tsx
function url(path) {
	return `obsidian://open?path=${encodeURIComponent(path)}`;
}
function createNotes(ctx, t, enabled) {
	const remote = ctx.remote.citeciter;
	const notices = ctx.contextMenus;
	const locale = ctx.locale;
	const lifetime = new AbortController();
	const { signal } = lifetime;
	const listeners = /* @__PURE__ */ new Set();
	const states = /* @__PURE__ */ new Map();
	let busy = false;
	ctx.effect(() => () => {
		lifetime.abort();
		listeners.clear();
		states.clear();
	}, "citeciter: note export");
	function subscribe(change) {
		listeners.add(change);
		return () => {
			listeners.delete(change);
		};
	}
	async function start(topicId, menu, confirmed = false) {
		if (signal.aborted) return;
		if (busy) {
			notices.notify(t("busy"), false);
			return;
		}
		busy = true;
		function update(state) {
			if (signal.aborted) return;
			states.set(topicId, state);
			for (const change of listeners) change();
			if (!menu) return;
			const failureLabel = t("failed");
			switch (state.status) {
				case "saving":
					notices.notify(state.message, true);
					break;
				case "failed":
					notices.notify(t(state.error), false, {
						label: t("retry"),
						failureLabel,
						run: () => start(topicId, true)
					});
					break;
				case "confirm":
					notices.notify(state.message, true, {
						label: t("copy"),
						failureLabel,
						run: () => start(topicId, true, true)
					});
					break;
				case "saved": notices.notify(state.omitted ? `${t("saved")} · ${t("omitted")}` : t("saved"), true, {
					label: t("open"),
					failureLabel,
					run: () => {
						window.open(url(state.path), "_blank", "noopener,noreferrer");
					}
				});
			}
		}
		const failed = (error) => update({
			status: "failed",
			error
		});
		let pending;
		try {
			if (!enabled()) return failed("disabled");
			update({
				status: "saving",
				message: t("saving")
			});
			const language = locale.getSnapshot().active.startsWith("zh") ? "zh" : "en";
			const begin = await remote.notesBegin({
				topicId,
				language,
				offset: (/* @__PURE__ */ new Date()).getTimezoneOffset()
			}, signal);
			if (!begin.ok) return failed("expired");
			if ("refused" in begin.value) return failed(begin.value.refused);
			const { saveId, scenes, earlier } = begin.value;
			pending = saveId;
			if (earlier && !confirmed) return update({
				status: "confirm",
				message: t("earlier", { date: (/* @__PURE__ */ new Date(`${earlier}T12:00:00`)).toLocaleDateString(language, {
					month: "long",
					day: "numeric"
				}) })
			});
			if (scenes.length) {
				const progress = (current) => update({
					status: "saving",
					message: t("pictures", {
						current,
						total: scenes.length
					})
				});
				progress(1);
				try {
					const { pictures } = await require.async("./client.pictures.js", { deps: ["./client.shared-ids.js","./client.shared-notes.js","./client.workspace-lecture-engine-src-version.js","./client.client-streams.js","./client.workspace-lecture-engine-src-player-feed.js"] });
					for await (const { scene, png, index } of pictures(remote, topicId, scenes, signal)) {
						if (index) progress(index + 1);
						const sent = await remote.notesPicture({
							saveId,
							scene,
							png
						}, signal);
						if (!sent.ok || "refused" in sent.value) return failed("expired");
					}
				} catch (_rendererUnavailable) {
					signal.throwIfAborted();
				}
			}
			const finish = await remote.notesFinish({ saveId }, signal);
			pending = void 0;
			if (!finish.ok) return failed("expired");
			if ("refused" in finish.value) return failed(finish.value.refused);
			update({
				status: "saved",
				...finish.value
			});
		} catch (_connectionLost) {
			failed("expired");
		} finally {
			if (pending) remote.notesFinish({
				saveId: pending,
				cancel: true
			}).catch((_disconnected) => void 0);
			busy = false;
		}
	}
	function Button({ topicId }) {
		const state = (0, react.useSyncExternalStore)(subscribe, () => states.get(topicId));
		const save = (confirmed = false) => {
			start(topicId, false, confirmed);
		};
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: save_module_css_default.row,
			role: "status",
			children: [
				!state && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => save(),
					children: t("notes.save")
				}),
				state?.status === "saving" && state.message,
				state?.status === "failed" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t(state.error), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => save(),
					children: t("retry")
				})] }),
				state?.status === "confirm" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [state.message, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => save(true),
					children: t("copy")
				})] }),
				state?.status === "saved" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
						href: url(state.path),
						title: state.path,
						children: [
							t("saved"),
							" · ",
							t("open")
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => save(true),
						children: t("copy")
					}),
					state.omitted && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("omitted") })
				] })
			]
		});
	}
	return {
		Button,
		start
	};
}

//#endregion
exports.createNotes = createNotes;
exports.dictionaries = dictionaries;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/notes/save.module.css": { text: (context) => `.aEO2Kq_row{color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);overflow-wrap:anywhere;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 8px;display:flex}.aEO2Kq_row button,.aEO2Kq_row a{font:inherit;color:var(--dsw-alias-label-primary);border-radius:var(--dsw-radius-sm);border:1px solid var(--dsw-alias-border-l1);cursor:pointer;background:0 0;padding:4px 10px;text-decoration:none}.aEO2Kq_row button:hover,.aEO2Kq_row a:hover{background:var(--dsw-alias-interactive-bg-hover)}` },
} }) });
