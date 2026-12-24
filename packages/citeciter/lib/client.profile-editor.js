window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.profile-editor.js", deps: ["./client.client-ui-buttons.module.css.js","./client.shared-profile.js","./client.client-ui-controls.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_profile = require('./client.shared-profile.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/shared/profile-points.ts
const POINT_STATES = [
	"knows",
	"unsure",
	"prefers"
];
function today(now = /* @__PURE__ */ new Date()) {
	return (/* @__PURE__ */ new Date(now.getTime() - now.getTimezoneOffset() * 6e4)).toISOString().slice(0, 10);
}
const stamp = / \((?:(\d{4}-\d{2}-\d{2})(?:, )?)?(stated|demonstrated|answered|missed|explained)?(?:; (knows|unsure|prefers)(?: (\d{4}-\d{2}-\d{2}))?)?\)$/u;
function pointLine(id, state, text, basis, prior) {
	const previous = prior && prior.state !== state && prior.state !== "answers" ? prior : prior?.previous;
	const history = previous ? `; ${previous.state}${previous.date ? ` ${previous.date}` : ""}` : "";
	return `- [${id}] ${state}: ${text} (${today()}, ${basis}${history})`;
}
function pointsOf(text) {
	const points = [];
	const lines = text.split("\n");
	for (let line = 0; line < lines.length; line++) {
		const match = /^- \[([a-f0-9]{8}|[a-f0-9]{16})\] (?:(knows|unsure|prefers): )?(.+)$/u.exec(lines[line].trimEnd());
		if (!match) continue;
		const point = {
			id: match[1],
			state: match[2] ?? "answers",
			text: match[3],
			line
		};
		const meta = match[2] && stamp.exec(point.text);
		if (meta && meta.index && (meta[1] || meta[2])) {
			point.text = point.text.slice(0, meta.index);
			if (meta[1]) point.date = meta[1];
			if (meta[2]) point.basis = meta[2];
			if (meta[3]) point.previous = {
				state: meta[3],
				...meta[4] && { date: meta[4] }
			};
		}
		points.push(point);
	}
	return points;
}
function editPoint(body, point, change) {
	const lines = body.split("\n");
	if (change === null) lines.splice(point.line, 1);
	else {
		const original = lines[point.line];
		const text = change.text.trim().replace(/[\r\n]+/gu, " ");
		if (change.state === point.state || change.state === "answers") {
			const start = `- [${point.id}] ${point.state === "answers" ? "" : `${point.state}: `}`.length;
			lines[point.line] = original.slice(0, start) + text + original.slice(start + point.text.length);
		} else lines[point.line] = pointLine(point.id, change.state, text, "stated", point) + (original.endsWith("\r") ? "\r" : "");
	}
	return lines.join("\n");
}
function markdown(name, type, body, focus, id) {
	const description = {
		profile: "Learner background and subjects",
		subject: "Learning notes",
		answers: "Pending board answers"
	}[type];
	return [
		"---",
		`name: ${JSON.stringify(name)}`,
		`description: ${description}`,
		"metadata:",
		`  type: ${type}`,
		...id ? [`  id: ${id}`] : [],
		...focus ? [`  focus: ${focus}`] : [],
		"---",
		"",
		body.trim()
	].join("\n").trimEnd() + "\n";
}

//#endregion
//#region src/client/profile/preferences.ts
function personalNotes(text) {
	const { background } = require_profile.readProfile(text);
	const typed = new Set(pointsOf(background).filter((p) => p.state !== "answers").map((p) => p.line));
	const lines = background.split("\n");
	return {
		prose: lines.filter((_, i) => !typed.has(i)).join("\n").trim(),
		points: lines.filter((_, i) => typed.has(i)).join("\n")
	};
}
function backgroundChange(file, prose, focus) {
	const { points } = personalNotes(file.text);
	const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u.exec(file.text)?.[0];
	const body = [prose.trim(), points].filter(Boolean).join("\n\n");
	return header ? `${header.trimEnd()}\n\n${body}\n` : markdown("profile", "profile", body, focus);
}
function styleChange(file, focus) {
	const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u.exec(file.text)?.[0];
	const field = `  focus: ${focus}`;
	const changed = header && (/^  focus: .*$/mu.test(header) ? header.replace(/^  focus: .*$/mu, field) : /^metadata:\r?$/mu.test(header) ? header.replace(/^metadata:/mu, `metadata:\n${field}`) : header.replace(/\n---(\r?\n)?$/u, `\nmetadata:\n${field}\n---$1`));
	const text = changed && header ? changed + file.text.slice(header.length) : markdown("profile", "profile", file.text, focus);
	return {
		name: file.name,
		revision: file.revision,
		text
	};
}

//#endregion
//#region \0citeciter-css:src/client/profile/profile.module.css.mjs
var profile_module_css_default = {
	"actions": "AcPjZG_actions",
	"body": "AcPjZG_body",
	"choices": "AcPjZG_choices",
	"error": "AcPjZG_error",
	"extra": "AcPjZG_extra",
	"fact": "AcPjZG_fact",
	"first": "AcPjZG_first",
	"group": "AcPjZG_group",
	"groupTitle": "AcPjZG_groupTitle",
	"heading": "AcPjZG_heading",
	"hint": "AcPjZG_hint",
	"inline": "AcPjZG_inline",
	"point": "AcPjZG_point",
	"pointRow": "AcPjZG_pointRow",
	"select": "AcPjZG_select",
	"settings": "AcPjZG_settings",
	"subject": "AcPjZG_subject",
	"title": "AcPjZG_title",
	"vault": "AcPjZG_vault"
};

//#endregion
//#region src/client/profile/locale.ts
const profileEn = {
	"profile.locale": "en",
	"profile.me": "About me",
	"profile.memory": "Also use the main agent’s memory",
	"profile.noMemory": "No main agent memory found for this project.",
	"profile.memoryError": "Could not check for the main agent’s memory. Reopen this page to try again.",
	"profile.memoryFound": "Found the main agent’s memory for this project. Want to use it? ",
	"profile.memoryHint": "When on, matching user and feedback notes from each project go to its Topic model. This uses extra tokens. Citer cannot edit them.",
	"profile.tidy": "Review profile",
	"profile.tidyPrompt": "Review my learner profile. Suggest merging duplicates and flag contradictions. List the proposed changes first and wait for my confirmation before editing.",
	"profile.tidyHint": "Opens a draft in a new Topic. You decide when to send.",
	"profile.tidyReady": "Draft ready in Citer. Review it before sending.",
	"profile.tidyError": "Could not create the draft. Open a conversation and try again.",
	"profile.filter": "Filter by point or state",
	"profile.noMatch": "No matching points.",
	"profile.stated": "You said so",
	"profile.demonstrated": "You applied it",
	"profile.answered": "Answered right",
	"profile.missed": "Answered wrong",
	"profile.explained": "You explained it",
	"profile.first": "How would you like Citer to explain things?",
	"profile.focus": "Teaching style",
	"profile.engineering": "Engineering",
	"profile.learning": "Learning",
	"profile.balanced": "Balanced",
	"profile.engineeringHint": "Answer first. Skip the basics.",
	"profile.learningHint": "Start from scratch. Ask as we go.",
	"profile.balancedHint": "Adapt to the question.",
	"profile.background": "Add background (optional)",
	"profile.example": "e.g. I write Python and am learning statistics.",
	"profile.skip": "Skip",
	"profile.save": "Save",
	"profile.saved": "Saved",
	"profile.close": "Close",
	"profile.about": "Topics share this profile. Citer can update learning notes during a turn you start. Your preferences apply with your next message.",
	"profile.privacy": "Your background goes to the model with each Topic. Leave out secrets.",
	"profile.notes": "Subjects",
	"profile.count": "{count} points",
	"profile.single": "1 point",
	"profile.back": "Back to profile",
	"profile.edit": "Edit",
	"profile.removeSubject": "Delete subject",
	"profile.knows": "Understood",
	"profile.unsure": "Still unclear",
	"profile.prefers": "Preferences",
	"profile.empty": "No points yet.",
	"profile.nearLimit": "Nearly full · {used} / {limit} bytes",
	"profile.answers": "Pending answers",
	"profile.answerHint": "These answers go with your next message in that Topic. Delete them to cancel.",
	"profile.delete": "Delete",
	"profile.confirm": "Confirm deletion",
	"profile.retained": "Deleting does not remove information already sent in a Topic.",
	"profile.cancel": "Cancel",
	"profile.reset": "Delete background, style and personal points",
	"profile.error": "Could not save. Check the size and remove any secrets. Reopen to load newer edits.",
	"profile.vault": "Obsidian vault",
	"profile.vaultHint": "Optional. The model can search your notes but cannot edit them. Excerpts it reads are sent to your model provider.",
	"profile.path": "Absolute vault folder path",
	"profile.detected": "Choose a detected vault",
	"profile.disconnect": "Disconnect",
	"profile.vaultError": "Enter an absolute folder path and try saving again."
};
const profileZh = {
	"profile.locale": "zh-CN",
	"profile.me": "关于我",
	"profile.memory": "也参考主 Agent 的记忆",
	"profile.noMemory": "这个项目没有找到主 Agent 的记忆。",
	"profile.memoryError": "暂时无法检查主 Agent 的记忆，请重新打开这一页再试。",
	"profile.memoryFound": "找到了主 Agent 的记忆，要一起参考吗？",
	"profile.memoryHint": "开启后，每个项目中与问题相关的用户背景和反馈会发给该项目的 Topic 模型，额外消耗 token。Citer 只读，不修改。",
	"profile.tidy": "整理档案",
	"profile.tidyPrompt": "请整理我的学习档案：合并重复的，指出互相矛盾的。改之前先列出来给我看，等我确认。",
	"profile.tidyHint": "在新 Topic 中起草，由你发送。",
	"profile.tidyReady": "草稿已放进 Citer，请检查后再发送。",
	"profile.tidyError": "无法创建草稿。请先打开一个对话，再试一次。",
	"profile.filter": "筛选知识点或状态",
	"profile.noMatch": "没有匹配的知识点。",
	"profile.stated": "你说过",
	"profile.demonstrated": "你用对过",
	"profile.answered": "答对",
	"profile.missed": "答错",
	"profile.explained": "你讲清楚过",
	"profile.first": "你希望 Citer 怎么讲？",
	"profile.focus": "讲解方式",
	"profile.engineering": "工程",
	"profile.learning": "学习",
	"profile.balanced": "均衡",
	"profile.engineeringHint": "我有基础，先给结论，少提问",
	"profile.learningHint": "从头讲起，边讲边问我",
	"profile.balancedHint": "看问题调整",
	"profile.background": "补充背景（可选）",
	"profile.example": "例如：我会写 Python，正在学统计学。",
	"profile.skip": "跳过",
	"profile.save": "保存",
	"profile.saved": "已保存",
	"profile.close": "关闭",
	"profile.about": "所有 Topic 共享这份档案。Citer 可在你发起的对话中更新学科笔记。偏好更改从下一条消息起生效。",
	"profile.privacy": "背景会随 Topic 发给模型，请勿填写敏感信息。",
	"profile.notes": "学科笔记",
	"profile.count": "{count} 个知识点",
	"profile.single": "1 个知识点",
	"profile.back": "返回档案",
	"profile.edit": "编辑",
	"profile.removeSubject": "删除学科",
	"profile.knows": "已掌握",
	"profile.unsure": "仍困惑",
	"profile.prefers": "偏好",
	"profile.empty": "还没有知识点。",
	"profile.nearLimit": "接近上限 · {used} / {limit} 字节",
	"profile.answers": "待提交的回答",
	"profile.answerHint": "回答会随你在该 Topic 的下一条消息发给模型，删除即可取消。",
	"profile.delete": "删除",
	"profile.confirm": "确认删除",
	"profile.retained": "删除不会清除已发送到 Topic 的历史内容。",
	"profile.cancel": "取消",
	"profile.reset": "删除背景、讲解方式和个人知识点",
	"profile.error": "保存失败。请检查大小和敏感信息；如有其他修改，请重新打开。",
	"profile.vault": "Obsidian 笔记库",
	"profile.vaultHint": "选填。模型能搜索笔记，但不能修改。读到的摘录会发送给模型提供商。",
	"profile.path": "笔记库文件夹的绝对路径",
	"profile.detected": "选择本机检测到的笔记库",
	"profile.disconnect": "断开连接",
	"profile.vaultError": "请输入文件夹的绝对路径后重新保存。"
};
const dictionaries = {
	en: profileEn,
	zh: profileZh
};

//#endregion
//#region src/client/profile/profile-editor.tsx
function answerText(text) {
	return text.split(/(\$[^$\r\n]{1,200}\$)/gu).map((part, i) => {
		if (i % 2 === 0) return part;
		const formula = part.slice(1, -1);
		const simple = /^([A-Za-z])_\{?([A-Za-z0-9]+)\}?$/u.exec(formula);
		return simple ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [simple[1], /* @__PURE__ */ (0, react_jsx_runtime.jsx)("sub", { children: simple[2] })] }, i) : formula;
	});
}
function FirstUse({ profile, main, t, keep }) {
	const [background, change] = (0, react.useState)("");
	const [status, setStatus] = (0, react.useState)("idle");
	const busy = status === "busy";
	const current = require_profile.readProfile(main.text).focus;
	const save = async (focus, saveText = false) => {
		if (busy) return;
		setStatus("busy");
		try {
			if (saveText) await profile.save({
				...main,
				text: backgroundChange(main, background, current ?? "balanced")
			});
			else await profile.save(styleChange(main, focus ?? current ?? "balanced"));
			if (!focus || saveText) keep(false);
			setStatus("idle");
		} catch (_saveFailed) {
			setStatus("error");
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: `${profile_module_css_default.inline} ${profile_module_css_default.first}`,
		"data-citer-profile": "first",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.heading,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("profile.first") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					disabled: busy,
					onClick: () => {
						save();
					},
					children: t("profile.skip")
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: profile_module_css_default.choices,
				children: require_profile.FOCUS.map((value) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: busy,
					"data-focus": value,
					"aria-pressed": current === value,
					onClick: () => {
						save(value);
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t(`profile.${value}`) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: profile_module_css_default.hint,
						children: t(`profile.${value}Hint`)
					})]
				}, value))
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: profile_module_css_default.hint,
				children: t("settings.changeStyle")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				className: profile_module_css_default.extra,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("profile.background") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
						value: background,
						onChange: (e) => {
							change(e.target.value);
							keep(!!e.target.value);
						},
						maxLength: 160,
						disabled: busy,
						"aria-label": t("profile.background"),
						placeholder: t("profile.example")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: profile_module_css_default.hint,
						children: t("profile.privacy")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						variant: "primary",
						disabled: busy || !background.trim(),
						onClick: () => {
							save(void 0, true);
						},
						children: t("profile.save")
					})
				]
			}),
			status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: profile_module_css_default.error,
				role: "alert",
				children: t("profile.error")
			})
		]
	});
}
function Editor(props) {
	if (props.teaching) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Teaching, { ...props });
	return props.first ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FirstUse, { ...props }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProfileEditor, { ...props });
}
function Teaching(props) {
	const [revision, saved] = (0, react.useState)();
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
		className: profile_module_css_default.settings,
		"data-citer-profile": "teaching",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: profile_module_css_default.body,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Preferences, {
				...props,
				saved: revision === props.main.revision,
				changed: (file) => saved(file.revision)
			})
		})
	});
}
function ProfileUpdates({ profile, t }) {
	const on = (0, react.useSyncExternalStore)(profile.updates.subscribe, profile.updates.getSnapshot);
	const memory = (0, react.useSyncExternalStore)(profile.memory.subscribe, profile.memory.getSnapshot);
	const [available, found] = (0, react.useState)();
	const [offer, suggest] = (0, react.useState)(false);
	const [error, failed] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		let active = true;
		profile.memoryAvailable().then((ok) => {
			if (!active) return;
			found(ok);
			if (ok && !profile.memory.getSnapshot()) try {
				const key = "citeciter:memory-offered";
				if (!window.localStorage.getItem(key)) {
					window.localStorage.setItem(key, "1");
					suggest(true);
				}
			} catch (_storageBlocked) {}
		}, () => {
			if (active) found("error");
		});
		return () => {
			active = false;
		};
	}, [profile]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.heading,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("settings.profileUpdates") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
				checked: on,
				label: t("settings.profileUpdates"),
				onChange: (value) => {
					profile.setUpdates(value).then((ok) => failed(!ok), () => failed(true));
				}
			})]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("settings.profileUpdatesHint")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.heading,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("profile.memory") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
				disabled: available !== true && !memory,
				checked: memory,
				label: t("profile.memory"),
				onChange: (value) => {
					suggest(false);
					profile.setMemory(value).then((ok) => failed(!ok), () => failed(true));
				}
			})]
		}),
		available === false ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.noMemory")
		}) : available === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.error,
			role: "alert",
			children: t("profile.memoryError")
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
			className: profile_module_css_default.hint,
			children: [offer && t("profile.memoryFound"), t("profile.memoryHint")]
		}),
		error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.error,
			role: "alert",
			children: t("profile.error")
		})
	] });
}
function Tidy({ profile, t }) {
	const [status, set] = (0, react.useState)("idle");
	const tidy = async () => {
		set("busy");
		try {
			if (!await profile.tidy(t("profile.tidy"), t("profile.tidyPrompt"))) {
				set("error");
				return;
			}
			set("draft");
			profile.close();
		} catch (_draftUnavailable) {
			set("error");
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: profile_module_css_default.heading,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			disabled: status === "busy",
			onClick: () => {
				tidy();
			},
			children: t("profile.tidy")
		}), status === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "alert",
			className: profile_module_css_default.error,
			children: t("profile.tidyError")
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "status",
			className: profile_module_css_default.hint,
			children: t(status === "draft" ? "profile.tidyReady" : "profile.tidyHint")
		})]
	});
}
function ProfileEditor(props) {
	const { t, profile, main, settings } = props;
	const [file, setFile] = (0, react.useState)();
	const [rows, setRows] = (0, react.useState)([]);
	const [failure, setFailure] = (0, react.useState)(false);
	const [subject, select] = (0, react.useState)();
	const [update, refresh] = (0, react.useState)(0);
	const [saved, setSaved] = (0, react.useState)();
	(0, react.useEffect)(() => {
		let active = true;
		profile.list().then((files) => {
			if (active) setRows(files);
		}, () => {
			if (active) setFailure(true);
		});
		return () => {
			active = false;
		};
	}, [profile, update]);
	(0, react.useEffect)(() => {
		if (!subject) return;
		let active = true;
		setFailure(false);
		profile.read(subject.name).then((row) => {
			if (active) setFile(row);
		}, () => {
			if (active) setFailure(true);
		});
		return () => {
			active = false;
		};
	}, [profile, subject]);
	const back = () => {
		select(void 0);
		setFile(void 0);
		setFailure(false);
	};
	const changed = (next) => {
		if (!next.revision) back();
		else if (next.name !== "profile") setFile(next);
		setSaved(next.revision || void 0);
		refresh((n) => n + 1);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: settings ? profile_module_css_default.settings : profile_module_css_default.inline,
		"data-citer-profile": "editor",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.heading,
			children: [subject ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
				size: "sm",
				onClick: back,
				children: ["‹ ", t("profile.back")]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("profile.title") }), !settings && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: profile.close,
				children: t("profile.close")
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.body,
			children: [failure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: profile_module_css_default.error,
				role: "alert",
				children: t("profile.loadError")
			}), subject ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
					className: profile_module_css_default.title,
					children: subject.kind === "answers" ? answerText(subject.title) : subject.title
				}),
				subject.kind === "answers" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: profile_module_css_default.hint,
					children: t("profile.answerHint")
				}),
				file && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Points, {
					profile,
					t,
					file,
					changed
				}, file.name)
			] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: profile_module_css_default.hint,
					children: t("profile.about")
				}),
				!settings && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Preferences, {
					...props,
					saved: saved === main.revision,
					changed
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProfileUpdates, {
					profile,
					t
				}),
				(main.revision || rows.length > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tidy, {
					profile,
					t
				}),
				personalNotes(main.text).points && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
					className: profile_module_css_default.title,
					children: t("profile.me")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Points, {
					profile,
					t,
					file: main,
					changed
				}, main.name)] }),
				["subject", "answers"].map((kind) => {
					const entries = rows.filter((row) => row.kind === kind);
					return entries.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: profile_module_css_default.group,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
							className: profile_module_css_default.title,
							children: t(kind === "answers" ? "profile.answers" : "profile.notes")
						}), entries.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							"data-citer-subject": "",
							className: profile_module_css_default.subject,
							onClick: () => select(row),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: kind === "answers" ? answerText(row.title) : row.title }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: profile_module_css_default.hint,
									children: [
										kind === "answers" ? row.count === 1 ? t("settings.answersOne") : t("settings.answersCount", { count: row.count }) : row.count === 1 ? t("profile.single") : t("profile.count", { count: row.count }),
										" · ",
										new Date(row.updatedAt).toLocaleString(void 0, {
											dateStyle: "short",
											timeStyle: "short"
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									"aria-hidden": "true",
									children: "›"
								})
							]
						}, row.id))]
					}, kind);
				}),
				settings && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Vault, {
					profile,
					t
				}),
				settings && props.notes
			] })]
		})]
	});
}
function Preferences({ profile, t, main: file, changed, saved, teaching }) {
	const focus = require_profile.readProfile(file.text).focus ?? "balanced";
	const [draft, change] = (0, react.useState)();
	const { prose } = personalNotes(file.text);
	const content = draft ?? prose;
	const [confirm, ask] = (0, react.useState)(false);
	const [status, setStatus] = (0, react.useState)("idle");
	const body = backgroundChange(file, content, focus);
	const count = new TextEncoder().encode(body).length;
	const busy = status === "busy";
	const unchanged = content === prose;
	const edit = (text) => {
		change(text);
		ask(false);
	};
	const save = async (text, styleOnly = false) => {
		if (busy) return;
		setStatus("busy");
		try {
			changed(await profile.save({
				name: file.name,
				revision: file.revision,
				text
			}));
			if (!styleOnly) change(void 0);
			setStatus("idle");
			ask(false);
		} catch (_saveFailed) {
			setStatus("error");
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.heading,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
				className: profile_module_css_default.title,
				children: t("profile.focus")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
				label: t("profile.focus"),
				disabled: busy,
				value: focus,
				options: require_profile.FOCUS.map((value) => ({
					value,
					label: t(`profile.${value}`)
				})),
				onChange: (value) => {
					if (value !== focus) save(styleChange(file, value).text, true);
				}
			})]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t(`profile.${focus}Hint`)
		}),
		teaching,
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
			className: profile_module_css_default.title,
			children: t("profile.background")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
			value: content,
			disabled: busy,
			"aria-label": t("profile.background"),
			placeholder: t("profile.example"),
			rows: 2,
			onChange: (e) => edit(e.target.value)
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.privacy")
		}),
		count > 4096 * .85 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: count > 4096 ? profile_module_css_default.error : profile_module_css_default.hint,
			children: t("profile.nearLimit", {
				used: count,
				limit: 4096
			})
		}),
		status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: profile_module_css_default.error,
			children: t("profile.error")
		}),
		file.revision && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.retained")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.actions,
			children: [file.revision && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				disabled: busy,
				variant: confirm ? "danger" : "ghost",
				onClick: () => {
					if (confirm) save(null);
					else ask(true);
				},
				children: t(confirm ? "profile.confirm" : "profile.reset")
			}), confirm ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				disabled: busy,
				onClick: () => ask(false),
				children: t("profile.cancel")
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				disabled: busy || count > 4096 || unchanged,
				onClick: () => {
					save(body);
				},
				children: t(unchanged && saved ? "profile.saved" : "profile.save")
			})]
		})
	] });
}
function Points({ profile, t, file, changed }) {
	const [editing, edit] = (0, react.useState)();
	const [removal, confirm] = (0, react.useState)();
	const remove = removal?.id;
	const pending = editing ?? removal;
	const stale = !!pending && pending.revision !== file.revision;
	const [status, setStatus] = (0, react.useState)("idle");
	const [query, search] = (0, react.useState)("");
	const filter = (0, react.useRef)(null);
	const buttons = (0, react.useRef)(/* @__PURE__ */ new Map());
	const focusAfter = (0, react.useRef)([]);
	const personal = file.name === "profile";
	const all = pointsOf(file.text).filter((point) => !personal || point.state !== "answers");
	const term = query.trim().toLocaleLowerCase();
	const points = term ? all.filter((p) => `${p.text} ${t(`profile.${p.state}`)}`.toLocaleLowerCase().includes(term)) : all;
	const groups = [
		"unsure",
		"knows",
		"prefers",
		"answers"
	].map((state) => ({
		state,
		group: points.filter((p) => p.state === state)
	}));
	const details = (point) => {
		const date = point.date && /* @__PURE__ */ new Date(`${point.date}T12:00:00`);
		const stamp = date && Number.isFinite(date.getTime()) && date.toLocaleDateString(t("profile.locale"), {
			month: "short",
			day: "numeric",
			...date.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? {} : { year: "numeric" }
		});
		return [point.basis && t(`profile.${point.basis}`), stamp].filter(Boolean).join(" · ");
	};
	const busy = status === "busy";
	const bytes = new TextEncoder().encode(file.text).length;
	(0, react.useLayoutEffect)(() => {
		if (busy || !focusAfter.current.length) return;
		const target = focusAfter.current.map((id) => buttons.current.get(id)).find(Boolean) ?? filter.current;
		focusAfter.current = [];
		target?.focus({ preventScroll: true });
	}, [busy, pending]);
	const save = async (text) => {
		if (!pending || stale || busy) return;
		setStatus("busy");
		try {
			const next = await profile.save({
				...file,
				text
			});
			const order = groups.flatMap(({ group }) => group.map((p) => p.id));
			const at = order.indexOf(pending.id);
			if (at >= 0) focusAfter.current = [
				pending.id,
				order[at + 1],
				order[at - 1]
			].filter((id) => id !== void 0);
			changed(next);
			setStatus("idle");
			edit(void 0);
			confirm(void 0);
		} catch (_saveFailed) {
			setStatus("error");
		}
	};
	const deletion = (point) => {
		const key = point?.id ?? "all";
		if (key !== remove) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			disabled: busy,
			onClick: () => {
				edit(void 0);
				confirm({
					id: key,
					revision: file.revision
				});
			},
			children: t(!point && !file.name.startsWith("answers-") ? "profile.removeSubject" : "profile.delete")
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			disabled: busy,
			onClick: () => confirm(void 0),
			children: t("profile.cancel")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			disabled: busy || stale,
			variant: "danger",
			onClick: () => {
				save(point && (point.state !== "answers" || all.length > 1) ? editPoint(file.text, point, null) : null);
			},
			children: t("profile.confirm")
		})] });
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		(all.length > 20 || query) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
			ref: filter,
			type: "search",
			value: query,
			placeholder: t("profile.filter"),
			"aria-label": t("profile.filter"),
			onChange: (e) => {
				search(e.target.value);
				confirm(void 0);
			},
			disabled: busy || !!editing && !stale
		}),
		!points.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t(term ? "profile.noMatch" : "profile.empty")
		}),
		groups.map(({ state, group }) => {
			return group.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.group,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
					className: profile_module_css_default.groupTitle,
					children: [
						t(`profile.${state}`),
						" · ",
						group.length
					]
				}), group.map((point) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: profile_module_css_default.point,
					children: editing?.id === point.id ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						editing.state !== "answers" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
							label: t("profile.notes"),
							value: editing.state,
							disabled: busy,
							options: POINT_STATES.map((value) => ({
								value,
								label: t(`profile.${value}`)
							})),
							onChange: (value) => edit({
								...editing,
								state: value
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
							autoFocus: true,
							rows: 2,
							"aria-label": t("profile.edit"),
							disabled: busy,
							value: editing.text,
							onChange: (e) => edit({
								...editing,
								text: e.target.value
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: profile_module_css_default.actions,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								disabled: busy,
								onClick: () => edit(void 0),
								children: t("profile.cancel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								variant: "primary",
								disabled: busy || stale || !editing.text.trim(),
								onClick: () => {
									save(editPoint(file.text, point, editing));
								},
								children: t("profile.save")
							})]
						})
					] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: profile_module_css_default.pointRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: profile_module_css_default.fact,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: point.state === "answers" ? answerText(point.text) : point.text }), (point.date || point.basis) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: profile_module_css_default.hint,
								children: details(point)
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: profile_module_css_default.actions,
							children: [remove !== point.id && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								disabled: busy,
								ref: (node) => {
									if (node) buttons.current.set(point.id, node);
									else buttons.current.delete(point.id);
								},
								onClick: () => {
									confirm(void 0);
									edit({
										...point,
										revision: file.revision
									});
								},
								children: t("profile.edit")
							}), deletion(point)]
						})]
					}) })
				}, point.id))]
			}, state);
		}),
		bytes > 8192 * .85 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.nearLimit", {
				used: bytes,
				limit: 8192
			})
		}),
		(status === "error" || stale && !busy) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: profile_module_css_default.error,
			children: t("profile.error")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.retained")
		}),
		!personal && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: profile_module_css_default.actions,
			children: deletion()
		})
	] });
}
function Vault({ profile, t }) {
	const id = (0, react.useId)();
	const [choices, setChoices] = (0, react.useState)([]);
	const [folder, setFolder] = (0, react.useState)("");
	const [original, setOriginal] = (0, react.useState)();
	const [busy, setBusy] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		let active = true;
		profile.vaults().then((next) => {
			if (!active) return;
			setChoices(next.choices);
			setOriginal(next.folder);
			setFolder(next.folder);
		}, () => {
			if (active) setError(true);
		});
		return () => {
			active = false;
		};
	}, [profile]);
	const edit = (text) => {
		setFolder(text);
		setError(false);
	};
	const save = async (path) => {
		if (path && !/^(?:\/|[a-z]:[\\/]|\\\\)/iu.test(path)) {
			setError(true);
			return;
		}
		setBusy(true);
		try {
			if (await profile.connect(path)) {
				edit(path);
				setOriginal(path);
			} else setError(true);
		} catch (_writeFailed) {
			setError(true);
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: profile_module_css_default.vault,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
				htmlFor: id,
				children: t("profile.vault")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: profile_module_css_default.hint,
				children: t("profile.vaultHint")
			}),
			choices.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
				className: profile_module_css_default.select,
				"aria-label": t("profile.detected"),
				value: "",
				disabled: busy,
				onChange: (e) => edit(e.target.value),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value: "",
					disabled: true,
					children: t("profile.detected")
				}), choices.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value: path,
					children: path
				}, path))]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
				id,
				value: folder,
				placeholder: t("profile.path"),
				maxLength: 1024,
				disabled: busy || original === void 0,
				onChange: (e) => edit(e.target.value)
			}),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: profile_module_css_default.error,
				role: "alert",
				children: t("profile.vaultError")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.actions,
				children: [original && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					disabled: busy,
					onClick: () => {
						save("");
					},
					children: t("profile.disconnect")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "primary",
					disabled: busy || original === void 0 || original === folder.trim(),
					onClick: () => {
						save(folder.trim());
					},
					children: t("profile.save")
				})]
			})
		]
	});
}

//#endregion
exports.default = Editor;
exports.dictionaries = dictionaries;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/profile/profile.module.css": { text: (context) => `.AcPjZG_inline,.AcPjZG_settings,.AcPjZG_body,.AcPjZG_vault{min-width:0;color:var(--dsw-alias-label-primary);flex-direction:column;gap:8px;font-size:14px;line-height:22px;display:flex}.AcPjZG_inline,.AcPjZG_settings>.AcPjZG_body{box-sizing:border-box;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);padding:14px 16px}.AcPjZG_inline{flex:0 auto;max-height:min(45vh,440px);overflow:auto}.AcPjZG_first{gap:4px;padding:8px 12px;container-type:inline-size}.AcPjZG_choices{gap:4px;display:grid}.AcPjZG_choices button{min-width:0;font:inherit;text-align:start;color:inherit;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);cursor:pointer;background:0 0;align-items:center;gap:10px;padding:6px 8px;display:flex}.AcPjZG_choices button:hover,.AcPjZG_choices button:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}.AcPjZG_choices strong{flex:0 0 3em;font-weight:500}.AcPjZG_choices:lang(en) strong{flex-basis:6em}.AcPjZG_extra summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:24px}.AcPjZG_extra p{margin-top:4px}@container (width>=570px){.AcPjZG_choices{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.AcPjZG_choices button{flex-direction:column;align-items:start;gap:2px;padding:8px}.AcPjZG_choices strong,.AcPjZG_choices:lang(en) strong{flex-basis:auto}}.AcPjZG_heading,.AcPjZG_actions{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;display:flex}.AcPjZG_heading h3{font:inherit;margin:0;font-weight:500}.AcPjZG_settings .AcPjZG_heading h3{font-size:13px}.AcPjZG_actions{justify-content:flex-end}.AcPjZG_vault{border-top:.5px solid var(--dsw-alias-border-l2);margin-top:6px;padding-top:14px}.AcPjZG_hint,.AcPjZG_error{color:var(--dsw-alias-label-secondary);font:inherit;overflow-wrap:anywhere;margin:0;font-size:12px;line-height:18px}.AcPjZG_title{overflow-wrap:anywhere;font-weight:500}.AcPjZG_group,.AcPjZG_point{overflow-wrap:anywhere;border-top:.5px solid var(--dsw-alias-border-l2);grid-template-columns:minmax(0,1fr);gap:4px;padding-top:8px;display:grid}.AcPjZG_group>.AcPjZG_point:first-of-type{border-top:none;padding-top:0}.AcPjZG_groupTitle{color:var(--dsw-alias-label-secondary);font-size:13px;font-weight:500}.AcPjZG_pointRow{flex-wrap:wrap;align-items:start;gap:4px 8px;padding:4px 0;display:flex}.AcPjZG_fact{flex:190px;gap:2px;min-width:0;display:grid}.AcPjZG_pointRow>.AcPjZG_actions{margin-inline-start:auto}.AcPjZG_subject{border-radius:var(--dsw-radius-sm);text-align:start;color:inherit;font:inherit;cursor:pointer;background:0 0;border:0;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 8px;padding:6px 8px;display:grid}.AcPjZG_subject>span:last-child{color:var(--dsw-alias-label-secondary);grid-area:1/2/3;font-size:18px}.AcPjZG_subject:hover,.AcPjZG_subject:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}.AcPjZG_error{color:var(--dsw-alias-state-error-primary)}.AcPjZG_select{width:100%;min-width:0;min-height:32px;color:inherit;background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);font:inherit;padding:4px 8px}` },
} }) });
