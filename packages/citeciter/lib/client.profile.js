window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.profile.js", deps: ["./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.shared-profile.js","./client.client-new-id.js","./client.client-ui-controls.module.css.js","./client.client-topic-icons.js","./client.shared-profile-points.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_profile = require('./client.shared-profile.js');
const require_new_id = require('./client.client-new-id.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_icons$1 = require('./client.client-topic-icons.js');
const require_preferences = require('./client.shared-profile-points.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

const RANK = {
	unsure: 0,
	knows: 1,
	prefers: 2,
	answers: 3
};
function ordered(points) {
	return [...points].sort((a, b) => RANK[a.state] - RANK[b.state] || (b.date ?? "").localeCompare(a.date ?? "") || a.line - b.line);
}
function card(name, kind, title, file, points, updatedAt) {
	return {
		name,
		kind,
		title,
		file,
		points: ordered(points),
		unsure: points.filter((p) => p.state === "unsure").length,
		total: points.length,
		updatedAt
	};
}
function cardsOf(main, subjects) {
	const cards = subjects.filter((s) => s.entry.kind === "subject").map((s) => card(s.entry.name, "subject", s.entry.title, s.file, require_preferences.pointsOf(s.file.text).filter((p) => p.state !== "answers"), s.entry.updatedAt)).sort((a, b) => b.unsure - a.unsure || b.updatedAt - a.updatedAt);
	const general = require_preferences.pointsOf(main.text).filter((p) => p.state !== "answers");
	if (general.length > 0) cards.push(card(main.name, "general", "", main, general, 0));
	for (const s of subjects) {
		if (s.entry.kind !== "answers") continue;
		const answers = require_preferences.pointsOf(s.file.text).filter((p) => p.state === "answers");
		if (answers.length > 0) cards.push(card(s.entry.name, "answers", s.entry.title, s.file, answers, s.entry.updatedAt));
	}
	return cards;
}
function counts(cards) {
	const result = {
		all: 0,
		unsure: 0,
		knows: 0,
		prefers: 0
	};
	for (const c of cards) for (const p of c.points) {
		if (p.state === "answers") continue;
		result.all++;
		result[p.state]++;
	}
	return result;
}
function narrowed(cards, filter, query) {
	const normalize = (value) => value.normalize("NFKC").trim().toLocaleLowerCase();
	const needle = normalize(query);
	const result = [];
	for (const c of cards) {
		const titleMatch = needle !== "" && normalize(c.title).includes(needle);
		const points = c.points.filter((p) => (filter === "all" || p.state === filter) && (needle === "" || titleMatch || normalize(p.text).includes(needle)));
		if (points.length > 0) result.push({
			...c,
			points
		});
	}
	return result;
}
function withPoint(file, state, text, id) {
	const line = require_preferences.pointLine(id, state, text.trim().replace(/[\r\n]+/gu, " "), "stated");
	if (file.text.trim() === "") return require_preferences.markdown("profile", "profile", line);
	return `${file.text.trimEnd()}\n${line}\n`;
}
function pointId() {
	return require_new_id.newId().replace(/-/gu, "").slice(0, 8);
}

var profile_module_css_default = {
	"about": "pAMkQq_about",
	"actions": "pAMkQq_actions",
	"add": "pAMkQq_add",
	"again": "pAMkQq_again",
	"bar": "pAMkQq_bar",
	"block": "pAMkQq_block",
	"card": "pAMkQq_card",
	"cards": "pAMkQq_cards",
	"dot": "pAMkQq_dot",
	"editor": "pAMkQq_editor",
	"empty": "pAMkQq_empty",
	"error": "pAMkQq_error",
	"faint": "pAMkQq_faint",
	"field": "pAMkQq_field",
	"filters": "pAMkQq_filters",
	"grow": "pAMkQq_grow",
	"layout": "pAMkQq_layout",
	"main": "pAMkQq_main",
	"now": "pAMkQq_now",
	"path": "pAMkQq_path",
	"point": "pAMkQq_point",
	"search": "pAMkQq_search",
	"select": "pAMkQq_select",
	"side": "pAMkQq_side",
	"status": "pAMkQq_status",
	"switch": "pAMkQq_switch",
	"text": "pAMkQq_text",
	"tools": "pAMkQq_tools",
	"view": "pAMkQq_view",
	"wide": "pAMkQq_wide"
};

const profileViewEn = {
	"pv.locale": "en",
	"pv.focus": "How to teach me",
	"pv.engineering": "Engineering",
	"pv.balanced": "Balanced",
	"pv.learning": "Learning",
	"pv.engineeringHint": "Answer first, assume the basics, no quizzes unless asked.",
	"pv.balancedHint": "Adapts to each question.",
	"pv.learningHint": "Starts from scratch and asks as it goes.",
	"pv.about": "About me",
	"pv.aboutPlaceholder": "e.g. I write Python and am learning statistics. Intuition before formulas.",
	"pv.aboutHint": "Goes to the model with every Topic. Leave out secrets.",
	"pv.save": "Save",
	"pv.cancel": "Cancel",
	"pv.who": "Who may change this profile",
	"pv.updates": "The model may note a point while it explains",
	"pv.updatesHint": "Every note shows in the conversation. Turning this off keeps what is there.",
	"pv.vault": "Knowledge base",
	"pv.noVault": "No Obsidian vault connected yet",
	"pv.connect": "Connect",
	"pv.change": "Change",
	"pv.disconnect": "Disconnect",
	"pv.vaultPath": "Absolute folder path of the vault",
	"pv.detected": "Vaults found on this computer",
	"pv.vaultHint": "The model can search your notes and changes them only when you ask.",
	"pv.vaultError": "Enter an absolute folder path of an Obsidian vault.",
	"pv.filter": "Show",
	"pv.all": "All",
	"pv.unsure": "Not yet clear",
	"pv.knows": "Understood",
	"pv.prefers": "Preferences",
	"pv.search": "Search points",
	"pv.add": "Add one",
	"pv.addText": "What to remember",
	"pv.addState": "State",
	"pv.addTo": "Where",
	"pv.general": "Every explanation",
	"pv.generalHint": "Applies to every explanation",
	"pv.answers": "Pending answers",
	"pv.answersHint": "Go with your next message in that Topic",
	"pv.cardCount": "{count} points",
	"pv.cardOne": "1 point",
	"pv.cardUnsure": "{count} not yet clear",
	"pv.again": "Explain again",
	"pv.againPrompt": "I still don’t get this: {text}. Explain it again, starting from what I already know.",
	"pv.edit": "Edit",
	"pv.delete": "Delete",
	"pv.confirmDelete": "Delete",
	"pv.editText": "Point",
	"pv.stated": "You said so",
	"pv.demonstrated": "You applied it",
	"pv.answered": "Answered right",
	"pv.missed": "Answered wrong",
	"pv.explained": "You explained it",
	"pv.empty": "No points yet. The model notes what you get and what you don’t while it explains, or add one yourself.",
	"pv.noMatch": "No point matches.",
	"pv.loading": "Loading…",
	"pv.loadError": "Could not load the profile.",
	"pv.retry": "Retry",
	"pv.saveError": "Could not save. Check the size and remove secrets.",
	"pv.nowReads": "Now reads: {text}",
	"pv.changed": "This changed elsewhere meanwhile. The new version is shown; your edit is still in the field, save it again."
};
const profileViewZh = {
	"pv.locale": "zh-CN",
	"pv.focus": "讲给我听的方式",
	"pv.engineering": "偏工程",
	"pv.balanced": "平衡",
	"pv.learning": "偏学习",
	"pv.engineeringHint": "先给结论，默认你有基础，不主动出题。",
	"pv.balancedHint": "看问题调整。",
	"pv.learningHint": "从头讲起，边讲边问你。",
	"pv.about": "关于我",
	"pv.aboutPlaceholder": "例如：我会写 Python，正在学统计学。先讲直觉，再给公式。",
	"pv.aboutHint": "会随每个 Topic 发给模型，别写敏感信息。",
	"pv.save": "保存",
	"pv.cancel": "取消",
	"pv.who": "谁能改这份档案",
	"pv.updates": "讲解时模型可以记一条",
	"pv.updatesHint": "每次记录都会在对话里显示。关掉后已有的保留。",
	"pv.vault": "知识库",
	"pv.noVault": "还没有连接 Obsidian",
	"pv.connect": "连接",
	"pv.change": "更改",
	"pv.disconnect": "断开",
	"pv.vaultPath": "笔记库文件夹的绝对路径",
	"pv.detected": "本机找到的笔记库",
	"pv.vaultHint": "模型可以查你的笔记，你要求时才会改。",
	"pv.vaultError": "请填 Obsidian 笔记库文件夹的绝对路径。",
	"pv.filter": "显示",
	"pv.all": "全部",
	"pv.unsure": "没弄懂",
	"pv.knows": "已掌握",
	"pv.prefers": "偏好",
	"pv.search": "搜一条",
	"pv.add": "自己加一条",
	"pv.addText": "要记住什么",
	"pv.addState": "状态",
	"pv.addTo": "记在哪",
	"pv.general": "所有讲解",
	"pv.generalHint": "对所有讲解都有效",
	"pv.answers": "待提交的回答",
	"pv.answersHint": "随你在那个 Topic 的下一条消息发出",
	"pv.cardCount": "{count} 条",
	"pv.cardOne": "1 条",
	"pv.cardUnsure": "{count} 条没弄懂",
	"pv.again": "再讲一次",
	"pv.againPrompt": "我还是没弄懂：{text}。从我已经会的讲起，再给我讲一次。",
	"pv.edit": "编辑",
	"pv.delete": "删除",
	"pv.confirmDelete": "确认删除",
	"pv.editText": "这一条",
	"pv.stated": "你说过",
	"pv.demonstrated": "你用对过",
	"pv.answered": "答对",
	"pv.missed": "答错",
	"pv.explained": "你讲清楚过",
	"pv.empty": "还没有记录。讲解时模型会记下你懂了什么、哪里没懂，你也可以自己加一条。",
	"pv.noMatch": "没有匹配的记录。",
	"pv.loading": "正在加载…",
	"pv.loadError": "档案加载失败。",
	"pv.retry": "重试",
	"pv.saveError": "保存失败。请检查大小、去掉敏感信息。",
	"pv.nowReads": "现在是：{text}",
	"pv.changed": "这里刚在别处改过，已换成新的内容；你改的还在输入框里，再保存一次。"
};
const dictionaries = {
	en: profileViewEn,
	zh: profileViewZh
};

const namespace = "citeciterProfileView";
const FOCUS_ORDER = [
	"engineering",
	"balanced",
	"learning"
];
const FILTERS = [
	"all",
	"unsure",
	"knows",
	"prefers"
];
function FocusBlock({ t, main, save }) {
	const focus = require_profile.readProfile(main.text).focus ?? "balanced";
	const [busy, setBusy] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: profile_module_css_default.block,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("pv.focus") }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
				className: profile_module_css_default.wide,
				label: t("pv.focus"),
				value: focus,
				disabled: busy,
				options: FOCUS_ORDER.map((value) => ({
					value,
					label: t(`pv.${value}`)
				})),
				onChange: (value) => {
					if (value === focus) return;
					setBusy(true);
					save(main, require_preferences.styleChange(main, value).text).finally(() => {
						setBusy(false);
					});
				}
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t(`pv.${focus}Hint`) })
		]
	});
}
function About({ t, main, save }) {
	const { prose } = require_preferences.personalNotes(main.text);
	const [draft, setDraft] = (0, react.useState)();
	const [busy, setBusy] = (0, react.useState)(false);
	const id = (0, react.useId)();
	const value = draft ?? prose;
	const dirty = draft !== void 0 && draft !== prose;
	const commit = async () => {
		setBusy(true);
		const saved = await save(main, require_preferences.backgroundChange(main, value, require_profile.readProfile(main.text).focus ?? "balanced"));
		setBusy(false);
		if (saved !== void 0) setDraft(void 0);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: profile_module_css_default.block,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
				htmlFor: id,
				children: t("pv.about")
			}) }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
				id,
				className: profile_module_css_default.about,
				rows: 3,
				value,
				disabled: busy,
				placeholder: t("pv.aboutPlaceholder"),
				"aria-describedby": `${id}-hint`,
				onChange: (event) => {
					setDraft(event.target.value);
				}
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				id: `${id}-hint`,
				children: t("pv.aboutHint")
			}),
			dirty && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.actions,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					disabled: busy,
					onClick: () => {
						setDraft(void 0);
					},
					children: t("pv.cancel")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "primary",
					disabled: busy,
					onClick: () => {
						commit();
					},
					children: t("pv.save")
				})]
			})
		]
	});
}
function Who({ t, profile }) {
	const updates = (0, react.useSyncExternalStore)(profile.updates.subscribe, profile.updates.getSnapshot);
	const [failed, setFailed] = (0, react.useState)(false);
	const id = (0, react.useId)();
	const set = (change) => {
		change.then((ok) => {
			setFailed(!ok);
		}, (_rejected) => {
			setFailed(true);
		});
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: profile_module_css_default.block,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("pv.who") }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.switch,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					id: `${id}-updates`,
					children: t("pv.updates")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
					checked: updates,
					label: t("pv.updates"),
					describedBy: `${id}-updates-hint`,
					onChange: (value) => {
						set(profile.setUpdates(value));
					}
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				id: `${id}-updates-hint`,
				children: t("pv.updatesHint")
			}),
			failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: profile_module_css_default.error,
				role: "alert",
				children: t("pv.saveError")
			})
		]
	});
}
function Vault({ t, profile }) {
	const [state, setState] = (0, react.useState)();
	const [editing, setEditing] = (0, react.useState)();
	const [busy, setBusy] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)(false);
	const id = (0, react.useId)();
	(0, react.useEffect)(() => {
		let active = true;
		profile.vaults().then((next) => {
			if (active) setState(next);
		}, (_unavailable) => {
			if (active) setState({
				folder: "",
				choices: []
			});
		});
		return () => {
			active = false;
		};
	}, [profile]);
	const connect = async (path) => {
		if (path !== "" && !/^(?:\/|[a-z]:[\\/]|\\\\)/iu.test(path)) {
			setError(true);
			return;
		}
		setBusy(true);
		try {
			if (await profile.connect(path)) {
				setState((current) => ({
					folder: path,
					choices: current?.choices ?? []
				}));
				setEditing(void 0);
				setError(false);
			} else setError(true);
		} catch (_refused) {
			setError(true);
		} finally {
			setBusy(false);
		}
	};
	if (state === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
		className: profile_module_css_default.block,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("pv.vault") })
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: profile_module_css_default.block,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("pv.vault") }),
			editing === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.field,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: state.folder === "" ? profile_module_css_default.faint : profile_module_css_default.path,
					children: state.folder || t("pv.noVault")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => {
						setEditing(state.folder);
					},
					children: t(state.folder === "" ? "pv.connect" : "pv.change")
				})]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				state.choices.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
					className: profile_module_css_default.select,
					"aria-label": t("pv.detected"),
					value: "",
					disabled: busy,
					onChange: (event) => {
						setEditing(event.target.value);
						setError(false);
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: "",
						disabled: true,
						children: t("pv.detected")
					}), state.choices.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: path,
						children: path
					}, path))]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
					id,
					autoFocus: true,
					value: editing,
					placeholder: t("pv.vaultPath"),
					"aria-label": t("pv.vaultPath"),
					maxLength: 1024,
					disabled: busy,
					onChange: (event) => {
						setEditing(event.target.value);
						setError(false);
					},
					onKeyDown: (event) => {
						if (event.key === "Escape") setEditing(void 0);
					}
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: profile_module_css_default.actions,
					children: [
						state.folder !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							disabled: busy,
							onClick: () => {
								connect("");
							},
							children: t("pv.disconnect")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: profile_module_css_default.grow }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							disabled: busy,
							onClick: () => {
								setEditing(void 0);
								setError(false);
							},
							children: t("pv.cancel")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							variant: "primary",
							disabled: busy || editing.trim() === state.folder,
							onClick: () => {
								connect(editing.trim());
							},
							children: t("pv.save")
						})
					]
				})
			] }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: profile_module_css_default.error,
				role: "alert",
				children: t("pv.vaultError")
			}) : t("pv.vaultHint") })
		]
	});
}
function details(point, t) {
	const date = point.date === void 0 ? void 0 : /* @__PURE__ */ new Date(`${point.date}T12:00:00`);
	const stamp = date !== void 0 && Number.isFinite(date.getTime()) ? date.toLocaleDateString(t("pv.locale"), {
		month: "short",
		day: "numeric",
		...date.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? {} : { year: "numeric" }
	}) : void 0;
	return [point.basis && t(`pv.${point.basis}`), stamp].filter(Boolean).join(" · ");
}
function stateWord(state, t) {
	return state === "answers" ? t("pv.answers") : t(`pv.${state}`);
}
function Point({ t, card, point, save, again }) {
	const [editing, setEditing] = (0, react.useState)();
	const [confirming, setConfirming] = (0, react.useState)(false);
	const [busy, setBusy] = (0, react.useState)(false);
	const run = async (text) => {
		setBusy(true);
		const saved = await save(card.file, text);
		setBusy(false);
		if (saved !== void 0) {
			setEditing(void 0);
			setConfirming(false);
		}
	};
	const remove = () => {
		run(card.kind === "answers" && card.total === 1 ? null : require_preferences.editPoint(card.file.text, point, null));
	};
	if (editing !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: profile_module_css_default.point,
		"data-editing": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
			className: profile_module_css_default.dot,
			"data-state": editing.state,
			"aria-hidden": "true"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.editor,
			children: [
				point.state !== "answers" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
					label: t("pv.addState"),
					value: editing.state,
					disabled: busy,
					options: require_preferences.POINT_STATES.map((value) => ({
						value,
						label: t(`pv.${value}`)
					})),
					onChange: (state) => {
						setEditing({
							...editing,
							state
						});
					}
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
					autoFocus: true,
					rows: 2,
					"aria-label": t("pv.editText"),
					value: editing.text,
					disabled: busy,
					onChange: (event) => {
						setEditing({
							...editing,
							text: event.target.value
						});
					},
					onKeyDown: (event) => {
						if (event.key === "Escape") setEditing(void 0);
					}
				}),
				point.text !== editing.base && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
					className: profile_module_css_default.now,
					children: t("pv.nowReads", { text: point.text })
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: profile_module_css_default.actions,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						disabled: busy,
						onClick: () => {
							setEditing(void 0);
						},
						children: t("pv.cancel")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						variant: "primary",
						disabled: busy || editing.text.trim() === "",
						onClick: () => {
							run(require_preferences.editPoint(card.file.text, point, point.state === "answers" ? {
								text: editing.text,
								state: "answers"
							} : editing));
						},
						children: t("pv.save")
					})]
				})
			]
		})]
	});
	const word = stateWord(point.state, t);
	const info = details(point, t);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: profile_module_css_default.point,
		"data-citeciter-profile-point": point.id,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
				className: profile_module_css_default.dot,
				"data-state": point.state,
				role: "img",
				"aria-label": word,
				title: word
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.text,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: point.text }), info !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: info })]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: profile_module_css_default.tools,
				"data-open": confirming || void 0,
				children: confirming ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					disabled: busy,
					onClick: () => {
						setConfirming(false);
					},
					children: t("pv.cancel")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "danger",
					disabled: busy,
					onClick: remove,
					children: t("pv.confirmDelete")
				})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => {
						setEditing({
							text: point.text,
							state: point.state === "answers" ? "knows" : point.state,
							base: point.text
						});
					},
					children: t("pv.edit")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => {
						setConfirming(true);
					},
					children: t("pv.delete")
				})] })
			}),
			point.state === "unsure" && !confirming && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: profile_module_css_default.again,
				onClick: () => {
					again(point);
				},
				children: t("pv.again")
			})
		]
	});
}
function CardView({ t, card, save, again }) {
	const title = card.kind === "general" ? t("pv.general") : card.kind === "answers" ? t("pv.answers") : card.title;
	const note = card.kind === "general" ? t("pv.generalHint") : card.kind === "answers" ? t("pv.answersHint") : [card.total === 1 ? t("pv.cardOne") : t("pv.cardCount", { count: card.total }), card.unsure > 0 && t("pv.cardUnsure", { count: card.unsure })].filter(Boolean).join(" · ");
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: profile_module_css_default.card,
		"data-citeciter-profile-card": card.name,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: title }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: note })] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: card.points.map((point) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Point, {
			t,
			card,
			point,
			save,
			again
		}, point.id)) })]
	});
}
function Add({ t, cards, main, save, close }) {
	const subjects = cards.filter((card) => card.kind === "subject");
	const [text, setText] = (0, react.useState)("");
	const [state, setState] = (0, react.useState)("unsure");
	const [target, setTarget] = (0, react.useState)(subjects[0]?.name ?? "profile");
	const [busy, setBusy] = (0, react.useState)(false);
	const file = target === "profile" ? main : subjects.find((card) => card.name === target)?.file ?? main;
	const commit = async () => {
		if (text.trim() === "" || busy) return;
		setBusy(true);
		const saved = await save(file, withPoint(file, state, text, pointId()));
		setBusy(false);
		if (saved !== void 0) close();
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: profile_module_css_default.add,
		onSubmit: (event) => {
			event.preventDefault();
			commit();
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
			autoFocus: true,
			value: text,
			maxLength: 300,
			placeholder: t("pv.addText"),
			"aria-label": t("pv.addText"),
			disabled: busy,
			onChange: (event) => {
				setText(event.target.value);
			},
			onKeyDown: (event) => {
				if (event.key === "Escape") close();
			}
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.actions,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
					label: t("pv.addState"),
					value: state,
					disabled: busy,
					options: require_preferences.POINT_STATES.map((value) => ({
						value,
						label: t(`pv.${value}`)
					})),
					onChange: (next) => {
						setState(next);
						if (next === "prefers") setTarget("profile");
					}
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
					className: profile_module_css_default.select,
					"aria-label": t("pv.addTo"),
					value: target,
					disabled: busy,
					onChange: (event) => {
						setTarget(event.target.value);
					},
					children: [subjects.map((card) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: card.name,
						children: card.title
					}, card.name)), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: "profile",
						children: t("pv.general")
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: profile_module_css_default.grow }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					disabled: busy,
					onClick: close,
					children: t("pv.cancel")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "primary",
					type: "submit",
					disabled: busy || text.trim() === "",
					children: t("pv.save")
				})
			]
		})]
	});
}
function ProfileView({ t, services, prepareDraft, visible }) {
	const { profile } = services;
	const state = (0, react.useSyncExternalStore)(profile.state.subscribe, profile.state.getSnapshot);
	const [subjects, setSubjects] = (0, react.useState)({
		status: "loading",
		files: []
	});
	const [filter, setFilter] = (0, react.useState)("all");
	const [query, setQuery] = (0, react.useState)("");
	const [adding, setAdding] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)();
	const load = (0, react.useCallback)(async () => {
		setSubjects((current) => ({
			...current,
			status: current.status === "ready" ? "ready" : "loading"
		}));
		try {
			const [entries] = await Promise.all([profile.list(), profile.load()]);
			const files = await Promise.all(entries.map(async (entry) => ({
				entry,
				file: await profile.read(entry.name)
			})));
			setSubjects({
				status: "ready",
				files
			});
		} catch (_loadFailed) {
			setSubjects((current) => ({
				...current,
				status: "error"
			}));
		}
	}, [profile]);
	(0, react.useEffect)(() => {
		if (visible) load();
	}, [load, visible]);
	const save = (0, react.useCallback)(async (file, text) => {
		try {
			const saved = await profile.save({
				name: file.name,
				revision: file.revision,
				text
			});
			setError(void 0);
			if (file.name !== "profile") setSubjects((current) => ({
				...current,
				files: saved.revision === "" ? current.files.filter((s) => s.entry.name !== file.name) : current.files.map((s) => s.entry.name === file.name ? {
					entry: {
						...s.entry,
						updatedAt: Date.now()
					},
					file: saved
				} : s)
			}));
			return saved;
		} catch (_saveFailed) {
			const fresh = await profile.read(file.name).catch((_unreadable) => void 0);
			setError(t(fresh !== void 0 && fresh.revision !== file.revision ? "pv.changed" : "pv.saveError"));
			load();
			return;
		}
	}, [
		profile,
		t,
		load
	]);
	const again = (0, react.useCallback)((point) => {
		prepareDraft({
			title: point.text.slice(0, 80),
			prompt: t("pv.againPrompt", { text: point.text })
		});
	}, [prepareDraft, t]);
	const main = state.main;
	const cards = (0, react.useMemo)(() => main === void 0 ? [] : cardsOf(main, subjects.files), [main, subjects.files]);
	const shown = (0, react.useMemo)(() => narrowed(cards, filter, query), [
		cards,
		filter,
		query
	]);
	const total = counts(cards);
	if (state.error || subjects.status === "error") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: profile_module_css_default.view,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
			className: profile_module_css_default.status,
			role: "alert",
			children: [
				t("pv.loadError"),
				" ",
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => {
						load();
					},
					children: t("pv.retry")
				})
			]
		})
	});
	if (main === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: profile_module_css_default.view,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.status,
			children: t("pv.loading")
		})
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: profile_module_css_default.view,
		"data-citeciter-page-profile": "",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: profile_module_css_default.layout,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
				className: profile_module_css_default.side,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FocusBlock, {
						t,
						main,
						save
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(About, {
						t,
						main,
						save
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Who, {
						t,
						profile
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Vault, {
						t,
						profile
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.main,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: profile_module_css_default.bar,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: profile_module_css_default.filters,
								role: "group",
								"aria-label": t("pv.filter"),
								children: FILTERS.map((value) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									"aria-pressed": filter === value,
									onClick: () => {
										setFilter(value);
									},
									children: [t(`pv.${value}`), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("b", { children: total[value] })]
								}, value))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: profile_module_css_default.grow }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: profile_module_css_default.search,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "search",
									value: query,
									placeholder: t("pv.search"),
									"aria-label": t("pv.search"),
									onChange: (event) => {
										setQuery(event.target.value);
									}
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								variant: "outline",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
								"aria-expanded": adding,
								onClick: () => {
									setAdding(!adding);
								},
								children: t("pv.add")
							})
						]
					}),
					adding && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Add, {
						t,
						cards,
						main,
						save,
						close: () => {
							setAdding(false);
						}
					}),
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: profile_module_css_default.error,
						role: "alert",
						children: error
					}),
					subjects.status === "loading" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: profile_module_css_default.status,
						children: t("pv.loading")
					}) : cards.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: profile_module_css_default.empty,
						children: t("pv.empty")
					}) : shown.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: profile_module_css_default.empty,
						children: t("pv.noMatch")
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: profile_module_css_default.cards,
						children: shown.map((card) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardView, {
							t,
							card,
							save,
							again
						}, card.name))
					})
				]
			})]
		})
	});
}

exports.default = ProfileView;
exports.dictionaries = dictionaries;
exports.namespace = namespace;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/page/profile/profile.module.css": { text: (context) => `.pAMkQq_view,.pAMkQq_view *{box-sizing:border-box}.pAMkQq_view{height:100%;min-height:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;overflow-y:auto;container-type:inline-size}.pAMkQq_layout{grid-template-columns:340px minmax(0,1fr);min-height:100%;display:grid}.pAMkQq_side{border-right:.5px solid var(--dsw-alias-border-l2);flex-direction:column;gap:22px;min-height:100%;padding:22px 24px 32px;display:flex}.pAMkQq_block h3{margin:0 0 8px;font-size:14px;font-weight:600;line-height:22px}.pAMkQq_block p{color:var(--dsw-alias-label-secondary);margin:6px 0 0;font-size:13px;line-height:20px}.pAMkQq_wide{width:100%;display:grid}.pAMkQq_about{border-radius:12px;width:100%;padding:8px 12px;display:flex}.pAMkQq_about textarea{field-sizing:content;min-height:70px;line-height:23px}.pAMkQq_switch{justify-content:space-between;align-items:center;gap:12px;min-height:28px;display:flex}.pAMkQq_switch+p+.pAMkQq_switch{margin-top:14px}.pAMkQq_field{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:12px;align-items:center;gap:8px;min-height:44px;padding:6px 6px 6px 12px;display:flex}.pAMkQq_field>span{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;overflow:hidden}.pAMkQq_faint{color:var(--dsw-alias-label-secondary)}.pAMkQq_path{font-size:13px}.pAMkQq_select{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);max-width:100%;height:32px;color:var(--dsw-alias-label-primary);font:inherit;margin:0 0 8px;padding:0 8px;font-size:13px}.pAMkQq_actions{flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;display:flex}.pAMkQq_actions .pAMkQq_select{margin:0}.pAMkQq_grow{flex:1}.pAMkQq_error{color:var(--dsw-alias-state-error-primary);font-size:13px}.pAMkQq_main>.pAMkQq_error{z-index:1;background:var(--dsw-alias-bg-layer-1);box-shadow:0 0 0 .5px var(--dsw-alias-border-l2);border-radius:10px;margin:0 0 12px;padding:8px 12px;position:sticky;top:0}.pAMkQq_main{min-width:0;padding:22px 28px 40px}.pAMkQq_bar{flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:18px;display:flex}.pAMkQq_filters{background:var(--dsw-alias-interactive-bg-hover);border-radius:10px;padding:2px;display:inline-flex}.pAMkQq_filters button{height:28px;color:var(--dsw-alias-label-secondary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:0;border-radius:8px;align-items:center;gap:6px;padding:0 10px 0 12px;font-size:13px;display:inline-flex}.pAMkQq_filters button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft);font-weight:500}.pAMkQq_filters b{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;font-size:12px;font-weight:500}.pAMkQq_search{border:.5px solid var(--dsw-alias-border-l2);max-width:260px;height:32px;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-1);border-radius:10px;flex:140px;align-items:center;gap:8px;padding:0 10px;display:flex}.pAMkQq_search:focus-within{border-color:var(--dsw-alias-state-business-primary)}.pAMkQq_search input{min-width:0;color:var(--dsw-alias-label-primary);font:inherit;background:0 0;border:0;outline:0;flex:1;font-size:13px}.pAMkQq_search input::placeholder{color:var(--dsw-alias-label-tertiary)}.pAMkQq_add{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:14px;margin:0 0 18px;padding:12px 14px}.pAMkQq_add>span:first-child{width:100%;display:flex}.pAMkQq_cards{columns:2 420px;column-gap:18px}.pAMkQq_card{break-inside:avoid;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:14px;margin:0 0 18px;overflow:hidden}.pAMkQq_card>header{align-items:baseline;gap:10px;padding:12px 16px 8px;display:flex}.pAMkQq_card>header h3{overflow-wrap:anywhere;margin:0;font-size:15px;font-weight:600;line-height:22px}.pAMkQq_card>header small{color:var(--dsw-alias-label-tertiary);flex:none;font-size:12px}.pAMkQq_card ul{margin:0;padding:0;list-style:none}.pAMkQq_point{border-top:.5px solid var(--dsw-alias-border-l2);align-items:flex-start;gap:12px;padding:9px 16px;display:flex;position:relative}.pAMkQq_dot{corner-shape:round;background:var(--dsw-alias-label-tertiary);border-radius:50%;flex:none;width:8px;height:8px;margin-top:7px}.pAMkQq_dot[data-state=unsure]{background:var(--dsw-alias-state-warn-primary)}.pAMkQq_dot[data-state=knows]{background:var(--dsw-alias-state-success-primary)}.pAMkQq_dot[data-state=prefers]{background:var(--dsw-alias-state-business-primary)}.pAMkQq_text{overflow-wrap:anywhere;flex:1;min-width:0}.pAMkQq_text small{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;display:block}.pAMkQq_again{color:var(--dsw-alias-state-business-primary);font:inherit;cursor:pointer;background:0 0;border:0;flex:none;padding:0;font-size:13px}.pAMkQq_again:hover{text-decoration:underline}.pAMkQq_tools{opacity:0;gap:2px;margin:-3px 0;display:flex}.pAMkQq_point:hover .pAMkQq_tools,.pAMkQq_tools:focus-within,.pAMkQq_tools[data-open]{opacity:1}.pAMkQq_point:not(:hover) .pAMkQq_tools:not(:focus-within):not([data-open]){pointer-events:none}@media (hover:none){.pAMkQq_tools,.pAMkQq_point:not(:hover) .pAMkQq_tools:not(:focus-within):not([data-open]){opacity:1;pointer-events:auto}}.pAMkQq_editor{flex-direction:column;flex:1;align-items:flex-start;gap:8px;min-width:0;display:flex}.pAMkQq_editor>span{width:100%}.pAMkQq_editor .pAMkQq_actions{align-self:flex-end;margin:0}.pAMkQq_status,.pAMkQq_empty{color:var(--dsw-alias-label-secondary);margin:0;padding:22px 28px;font-size:13px}.pAMkQq_empty{border:.5px dashed var(--dsw-alias-border-l2);border-radius:14px;padding:18px 16px}.pAMkQq_view :focus-visible:not(input,textarea,select){outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}@container (width<=900px){.pAMkQq_layout{grid-template-columns:minmax(0,1fr)}.pAMkQq_side{border-right:0;border-bottom:.5px solid var(--dsw-alias-border-l2);grid-template-columns:repeat(auto-fit,minmax(260px,1fr));min-height:0;padding:20px;display:grid}.pAMkQq_main{padding:20px}}@container (width<=560px){.pAMkQq_side,.pAMkQq_main{padding:16px 12px}.pAMkQq_search{flex:1;width:auto}.pAMkQq_cards{columns:1}}.pAMkQq_now{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-size:12px;line-height:18px}` },
} }) });
