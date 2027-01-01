window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.settings-page.js", deps: ["./client.client-locale-loader.js","./client.client-entries.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.shared-notes.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js","./client.client-settings-choices.js","./client.client-settings-values.js","./client.client-settings-settings.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_profile = require('./client.client-locale-loader.js');
const require_entries = require('./client.client-entries.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_notes = require('./client.shared-notes.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_board_model = require('./client.client-board-board-model.js');
const require_choices = require('./client.client-settings-choices.js');
const require_values = require('./client.client-settings-values.js');
const require_settings_module_css = require('./client.client-settings-settings.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

const en = {
	...require_choices.choiceEn,
	"settings.retry": "Retry",
	"settings.topics": "Topics",
	"settings.teaching": "Teaching",
	"settings.lectureLength": "Lecture length",
	"settings.lengthHint": "Longer lectures use more tokens.",
	"settings.normal": "Standard",
	"settings.short": "Short",
	"settings.long": "Long",
	"settings.askTarget": "Where to ask",
	"settings.targetHint": "For Ask Citer, Teach me and Explain in the main conversation.",
	"settings.recent": "Latest Topic",
	"settings.new": "New Topic",
	"settings.placement": "Open the blackboard",
	"settings.placementHint": "Uses a floating window when the sidebar is too narrow.",
	"settings.auto": "Beside the Topic",
	"settings.float": "Floating window",
	"settings.entries": "Entry points",
	"settings.wait": "Wait for me",
	"settings.graceHint": "Use 0 to release memory immediately. The default minute keeps a Topic through a short connection drop and makes switching back immediate, but uses more memory.",
	"settings.entryTitle": "Show Citer in",
	"settings.selection": "“Ask Citer” for selected text",
	"settings.teach": "“Teach me” for selected text",
	"settings.teachHint": "One click sends the selection to the model for a board lecture, which uses tokens. Also in the Reader.",
	"settings.reply": "Explain under replies",
	"settings.changes": "Explain these changes below edited files",
	"settings.changesHint": "Starting a lecture sends code to the model in a new Topic and uses tokens.",
	"settings.header": "Conversation header",
	"settings.panel": "Topic list in the session panel",
	"settings.file": "Read with Citer in file actions",
	"settings.shortcutHint": "To change keyboard shortcuts, open Settings → Keyboard shortcuts and search for Citer.",
	"settings.profile": "Profile",
	"settings.notesHint": "Save the lesson, board and your answers as a note. No model call or tokens. Writes only to {folder} in your vault, never edits other notes.",
	"settings.notesDisconnected": "Connect your Obsidian vault above to enable saving notes.",
	"settings.notesFolder": "Notes folder in vault",
	"settings.notesInvalid": "Enter a relative folder path of up to 200 characters, such as Citer/Lessons.",
	"settings.more": "More",
	"settings.inheritModel": "Use the main conversation’s model",
	"settings.missingModel": "This model is unavailable. Your selection is saved until you choose another.",
	"settings.invalidSeconds": "Enter zero or a positive number of seconds (up to 2,147,483.647).",
	"settings.invalidName": "Enter a name with 1–40 characters.",
	"settings.invalidPrompt": "Enter up to 2,000 characters.",
	"settings.noCatalog": "Could not load the list of models.",
	"settings.model": "Default model",
	"settings.modelHint": "Applies to new Topics only.",
	"settings.readOnly": "Start new Topics read-only",
	"settings.readOnlyHint": "Off: a new Topic takes the permission of its conversation. Each Topic’s composer can change it.",
	"settings.effort": "Reasoning effort of new Topics",
	"settings.effortHint": "Low thinks less before a lecture, so most lectures start a little sooner, though not every one; its boards are sometimes plainer. Only Topics created from now on, never the main conversation. Each Topic’s composer can change it.",
	"settings.effortFollows": " If a conversation’s model does not offer the chosen effort, its new Topics follow the conversation.",
	"settings.effortNone": "The model of new Topics offers no Low or High effort.",
	"settings.effortMissing": "The model of new Topics does not offer this effort, so the choice does nothing.",
	"settings.effortInherit": "Same as conversation",
	"settings.effortModel": "Model’s default",
	"settings.followUpsHint": "Starting with your next message, Citer can suggest questions. Clicking one fills the draft without sending it.",
	"settings.workspaceChangesHint": "When you send a message, include the files changed since the last turn or their diffs. The model provider receives this information.",
	"settings.presets": "Selection actions",
	"settings.presetsHint": "Listed under Ask Citer. Draft only fills the Topic’s composer; Send asks the model at once.",
	"settings.presetLabel": "Name",
	"settings.presetPrompt": "Prompt",
	"settings.presetDelivery": "Delivery of {label}",
	"settings.deliveryDraft": "Draft",
	"settings.deliverySend": "Send",
	"settings.presetAdd": "Add action",
	"settings.presetRemove": "Remove {label}",
	"settings.presetNew": "New action",
	"settings.board": "Blackboard",
	"settings.codeView": "Open code lectures in",
	"settings.editor": "Editor",
	"settings.autoOpen": "Open the board and documents by themselves",
	"settings.captions": "Captions",
	"settings.voice": "Voice narration",
	"settings.voiceHint": "Speech is billed per character by the speech service.",
	"settings.speed": "Playback speed",
	"settings.timeout": "Continue after a question",
	"settings.seconds": "{count} s",
	"settings.motion": "Board motion",
	"settings.motionFull": "Full",
	"settings.motionReduced": "Reduced",
	"settings.teacher": "Teacher mode",
	"settings.teacherMarkers": "Mark moments worth reviewing",
	"settings.teacherHint": "Keep the Citer tab open to mark new evidence. Runs locally and never calls the model.",
	"settings.advanced": "Advanced",
	"settings.grace": "Keep a closed Topic loaded (seconds)",
	"settings.loading": "Loading settings…",
	"settings.unavailable": "Settings are unavailable while Citer’s Host part is not running.",
	"settings.readOnlyDocument": "These settings are managed elsewhere and cannot be changed here."
};
const zh = {
	...require_choices.choiceZh,
	"settings.retry": "重试",
	"settings.topics": "Topic",
	"settings.teaching": "讲解",
	"settings.lectureLength": "讲解篇幅",
	"settings.lengthHint": "讲得越详细，消耗的 token 越多。",
	"settings.normal": "适中",
	"settings.short": "简短",
	"settings.long": "详细",
	"settings.askTarget": "提问去向",
	"settings.targetHint": "适用于主对话中的“问 Citer”“上黑板讲”和“讲解”。",
	"settings.recent": "最近的 Topic",
	"settings.new": "新 Topic",
	"settings.placement": "黑板打开方式",
	"settings.placementHint": "侧栏太窄时改用悬浮窗。",
	"settings.auto": "并排",
	"settings.float": "悬浮窗",
	"settings.entries": "入口",
	"settings.wait": "一直等我",
	"settings.graceHint": "0 表示关闭后立即释放。默认一分钟：短暂断线时 Topic 不会重新加载，切回来也立即显示，但多占内存。",
	"settings.entryTitle": "显示 Citer 入口",
	"settings.selection": "选中文字后的“问 Citer”",
	"settings.teach": "选中文字后的“上黑板讲”",
	"settings.teachHint": "点一下就把选中的内容发给模型，用黑板讲，消耗 token。阅读器里也有。",
	"settings.reply": "回答下方的“讲解”",
	"settings.changes": "文件改动下方的“讲讲这次改动”",
	"settings.changesHint": "开讲时会在新 Topic 中把代码发给模型，消耗 token。",
	"settings.header": "会话标题栏按钮",
	"settings.panel": "会话面板中的 Topic 列表",
	"settings.file": "文件操作中的“用 Citer 阅读”",
	"settings.shortcutHint": "要修改快捷键，请在「设置 → 快捷键」中搜索 Citer。",
	"settings.profile": "档案",
	"settings.notesHint": "把讲解、板书和你的回答写成笔记。不调用模型，不花 token。只写入库里的 {folder} 文件夹，不改动别的笔记。",
	"settings.notesDisconnected": "先在上方连接 Obsidian 笔记库，才能开启保存笔记。",
	"settings.notesFolder": "库内的笔记文件夹",
	"settings.notesInvalid": "请输入最多 200 个字符的相对文件夹路径，例如 Citer/课程。",
	"settings.more": "更多",
	"settings.inheritModel": "跟随主对话的模型",
	"settings.missingModel": "这个模型暂时不可用。选择其他模型前，会保留当前设置。",
	"settings.invalidSeconds": "请输入 0 或更大的秒数（最多 2,147,483.647）。",
	"settings.invalidName": "请输入 1 至 40 个字符的名称。",
	"settings.invalidPrompt": "提示词不能超过 2,000 个字符。",
	"settings.noCatalog": "无法加载模型列表。",
	"settings.model": "默认模型",
	"settings.modelHint": "仅影响之后新建的 Topic。",
	"settings.readOnly": "新 Topic 默认只读",
	"settings.readOnlyHint": "关闭时，新 Topic 沿用来源对话的权限。每个 Topic 都可以在输入框里再改。",
	"settings.effort": "新 Topic 的推理等级",
	"settings.effortHint": "选 Low，开讲前想得少一些，多数时候开讲快一点，但不是每次都快；板书有时更简单。只影响以后新建的 Topic，不影响主对话。每个 Topic 都可以在输入框里再改。",
	"settings.effortFollows": "对话用的模型没有这一级时，新 Topic 跟随主对话。",
	"settings.effortNone": "新 Topic 的模型没有 Low 或 High 这两个推理等级。",
	"settings.effortMissing": "新 Topic 的模型没有这个推理等级，所以这个选择不起作用。",
	"settings.effortInherit": "跟随主对话",
	"settings.effortModel": "模型默认",
	"settings.followUpsHint": "从下一条消息起，Citer 可以在回答末尾建议追问。点击问题只填入草稿，不发送。",
	"settings.workspaceChangesHint": "发送消息时，将自上一轮以来变动的文件清单或逐行改动发给模型服务商。",
	"settings.presets": "选区动作",
	"settings.presetsHint": "显示在“问 Citer”菜单中。“草稿”只填入 Topic 输入框；“发送”会立即询问模型。",
	"settings.presetLabel": "名称",
	"settings.presetPrompt": "提示词",
	"settings.presetDelivery": "“{label}”的发送方式",
	"settings.deliveryDraft": "草稿",
	"settings.deliverySend": "发送",
	"settings.presetAdd": "添加动作",
	"settings.presetRemove": "删除“{label}”",
	"settings.presetNew": "新动作",
	"settings.board": "黑板",
	"settings.codeView": "代码讲解打开方式",
	"settings.editor": "编辑器",
	"settings.autoOpen": "自动打开黑板和文档",
	"settings.captions": "字幕",
	"settings.voice": "语音旁白",
	"settings.voiceHint": "语音由语音服务按字数计费。",
	"settings.speed": "播放速度",
	"settings.timeout": "提问后自动继续",
	"settings.seconds": "{count} 秒",
	"settings.motion": "黑板动效",
	"settings.motionFull": "完整",
	"settings.motionReduced": "减少",
	"settings.teacher": "教师模式",
	"settings.teacherMarkers": "标出值得回顾的时刻",
	"settings.teacherHint": "保持 Citer 标签页打开，才会标出新证据。只在本地运行，从不调用模型。",
	"settings.advanced": "高级",
	"settings.grace": "关闭后 Topic 保持加载（秒）",
	"settings.loading": "正在加载设置…",
	"settings.unavailable": "Citer 的 Host 部分未运行时无法修改设置。",
	"settings.readOnlyDocument": "这些设置由其他位置管理，无法在此修改。"
};
const dictionaries = {
	en,
	zh
};

const PANES = [
	"teaching",
	"topics",
	"board",
	"entries",
	"profile",
	"more"
];
function useCatalog(catalog, shown) {
	const [value, setValue] = (0, react.useState)();
	const [retry, load] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (!shown) return;
		let active = true;
		catalog().then((result) => {
			if (active) setValue(result ?? null);
		}, () => {
			if (active) setValue(null);
		});
		return () => {
			active = false;
		};
	}, [
		catalog,
		retry,
		shown
	]);
	return {
		value,
		reload: () => {
			load((n) => n + 1);
		}
	};
}
function ModelPicker({ value, t, catalog, disabled, select }) {
	const models = catalog.value === void 0 ? void 0 : catalog.value === null ? null : require_values.modelGroups(catalog.value);
	const missing = !!value && !models?.some((group) => group.options.some((option) => option.value === value));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Row, {
		label: t("settings.model"),
		hint: t(models === null ? "settings.noCatalog" : missing && models ? "settings.missingModel" : "settings.modelHint"),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
			className: require_settings_module_css.settings_module_css_default.picker,
			"aria-label": t("settings.model"),
			disabled: disabled || models === void 0,
			value,
			onChange: (e) => select(e.target.value),
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value: "",
					children: t("settings.inheritModel")
				}),
				missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value,
					disabled: true,
					children: value
				}),
				models?.map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("optgroup", {
					label: group.name,
					children: group.options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: option.value,
						children: option.label
					}, option.value))
				}, group.name))
			]
		}), models === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			onClick: catalog.reload,
			children: t("settings.retry")
		})]
	});
}
function EffortPicker({ value, model, t, catalog, disabled, select }) {
	const offered = catalog.value ? require_values.effortChoices(catalog.value, model) : [];
	const missing = value !== "inherit" && !offered.some((effort) => effort.id === value);
	const levels = !missing ? offered : value === "low" ? [{
		id: value,
		name: "Low"
	}, ...offered] : [...offered, {
		id: value,
		name: "High"
	}];
	const hint = catalog.value && missing ? t("settings.effortMissing") : catalog.value && !offered.length ? t("settings.effortNone") : t("settings.effortHint") + (model ? "" : t("settings.effortFollows"));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
		label: t("settings.effort"),
		hint,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
			label: t("settings.effort"),
			disabled: disabled || !levels.length,
			value,
			options: [{
				value: "inherit",
				label: t(model ? "settings.effortModel" : "settings.effortInherit")
			}, ...levels.map((effort) => ({
				value: effort.id,
				label: effort.name
			}))],
			onChange: (mode) => {
				select(mode);
			}
		})
	});
}
function Row({ label, hint, children, id }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_settings_module_css.settings_module_css_default.row,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: require_settings_module_css.settings_module_css_default.text,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: require_settings_module_css.settings_module_css_default.label,
				children: label
			}), hint !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: require_settings_module_css.settings_module_css_default.hint,
				id,
				children: hint
			})]
		}), children]
	});
}
function Group({ title, children }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_settings_module_css.settings_module_css_default.group,
		children: [title && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: require_settings_module_css.settings_module_css_default.groupTitle,
			children: title
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_settings_module_css.settings_module_css_default.card,
			children
		})]
	});
}
function BlurField({ value, label, placeholder, disabled, commit, multiline = false, className, invalid }) {
	const [draft, setDraft] = (0, react.useState)(value);
	const [error, setError] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		setDraft(value);
	}, [value]);
	const blur = () => {
		if (draft === value) return;
		const pending = commit(draft);
		setError(pending === void 0);
		if (!pending) setDraft(value);
		else pending.then((ok) => {
			if (!ok) setDraft((current) => current === draft ? value : current);
		});
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [multiline ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
		className,
		"aria-label": label,
		placeholder,
		value: draft,
		disabled,
		rows: 2,
		onChange: (event) => {
			setDraft(event.target.value);
		},
		onBlur: blur
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
		className,
		"aria-label": label,
		placeholder,
		value: draft,
		disabled,
		onChange: (event) => {
			setDraft(event.target.value);
		},
		onBlur: blur
	}), error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: require_settings_module_css.settings_module_css_default.invalid,
		role: "alert",
		children: invalid
	})] });
}
function PresetEditor({ presets, disabled, save, t }) {
	const change = (index, patch) => {
		const id = presets[index]?.id;
		return save((current) => current.map((preset) => preset.id === id ? {
			...preset,
			...patch
		} : preset));
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [presets.map((preset, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_settings_module_css.settings_module_css_default.preset,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
				value: preset.label,
				label: t("settings.presetLabel"),
				disabled,
				invalid: t("settings.invalidName"),
				commit: (label) => label.trim() && label.trim().length <= 40 ? change(index, { label: label.trim() }) : void 0
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
				label: t("settings.presetDelivery", { label: preset.label }),
				value: preset.delivery,
				disabled,
				options: [{
					value: "draft",
					label: t("settings.deliveryDraft")
				}, {
					value: "send",
					label: t("settings.deliverySend")
				}],
				onChange: (delivery) => {
					change(index, { delivery });
				}
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
				label: t("settings.presetRemove", { label: preset.label }),
				disabled: disabled || presets.length === 1,
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
					viewBox: "0 0 16 16",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "1.3",
					strokeLinecap: "round",
					"aria-hidden": "true",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.6 8.5h4.8l.6-8.5" })
				}),
				onClick: () => {
					save((current) => current.length > 1 ? current.filter((row) => row.id !== preset.id) : current);
				}
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
				className: require_settings_module_css.settings_module_css_default.presetPrompt,
				multiline: true,
				value: preset.prompt,
				label: t("settings.presetPrompt"),
				placeholder: t("settings.presetPrompt"),
				disabled,
				invalid: t("settings.invalidPrompt"),
				commit: (prompt) => prompt.length <= 2e3 ? change(index, { prompt }) : void 0
			})
		]
	}, preset.id)), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: require_settings_module_css.settings_module_css_default.presetFooter,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
			disabled: disabled || presets.length >= 12,
			onClick: () => {
				save((current) => current.length >= 12 ? current : [...current, {
					id: require_values.nextPresetId(current),
					label: t("settings.presetNew"),
					prompt: "",
					delivery: "draft"
				}]);
			},
			children: t("settings.presetAdd")
		})
	})] });
}
function SettingsPage({ useSettings, write, writeEntry, editPresets, defaultPresets, t, MigrationSettings, profile, catalog }) {
	const [pane, setPane] = (0, react.useState)("teaching");
	const status = useSettings((form) => form.status);
	const writable = useSettings((form) => form.writable);
	const value = useSettings((form) => form.value);
	const [error, setError] = (0, react.useState)(void 0);
	const hintIds = {
		readOnly: (0, react.useId)(),
		voice: (0, react.useId)(),
		teacher: (0, react.useId)(),
		followUps: (0, react.useId)(),
		changes: (0, react.useId)(),
		teach: (0, react.useId)()
	};
	const notesHintId = (0, react.useId)();
	const models = useCatalog(catalog, pane === "topics");
	if (status === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: require_settings_module_css.settings_module_css_default.status,
		children: t("settings.loading")
	});
	if (status === "unavailable") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: require_settings_module_css.settings_module_css_default.status,
		children: t("settings.unavailable")
	});
	const settings = require_values.readSettings(value);
	const disabled = !writable;
	const set = (field, next) => {
		setError(void 0);
		return write(field, next).then((accepted) => {
			if (!accepted) setError(t("settings.saveFailed", { message: field }));
			return accepted;
		}, (failure) => {
			setError(t("settings.saveFailed", { message: failure instanceof Error ? failure.message : String(failure) }));
			return false;
		});
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: require_settings_module_css.settings_module_css_default.section,
		"data-citeciter-settings": "",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: require_settings_module_css.settings_module_css_default.title,
				children: t("settings.title")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
				className: require_settings_module_css.settings_module_css_default.nav,
				label: t("settings.title"),
				value: pane,
				onChange: setPane,
				options: PANES.map((key) => ({
					value: key,
					label: t(`settings.${key}`)
				}))
			}),
			disabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: require_settings_module_css.settings_module_css_default.status,
				children: t("settings.readOnlyDocument")
			}),
			pane === "teaching" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_profile.ProfileSettings, {
				profile,
				t,
				teaching: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: require_settings_module_css.settings_module_css_default.lesson,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t("settings.questions"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
							label: t("settings.questions"),
							disabled,
							value: settings.questions,
							options: [
								"focus",
								"often",
								"few",
								"none"
							].map((mode) => ({
								value: mode,
								label: t(`settings.${mode}`)
							})),
							onChange: (mode) => {
								set("questions", mode);
							}
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t("settings.lectureLength"),
						hint: t("settings.lengthHint"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
							label: t("settings.lectureLength"),
							disabled,
							value: settings.lectureLength,
							options: [
								"short",
								"normal",
								"long"
							].map((mode) => ({
								value: mode,
								label: t(`settings.${mode}`)
							})),
							onChange: (mode) => {
								set("lectureLength", mode);
							}
						})
					})]
				})
			}),
			pane === "topics" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Group, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelPicker, {
					value: settings.topicModel,
					t,
					catalog: models,
					disabled,
					select: (value) => set("topicModel", value)
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.askTarget"),
					hint: t("settings.targetHint"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
						label: t("settings.askTarget"),
						disabled,
						value: settings.askTarget,
						options: ["recent", "new"].map((mode) => ({
							value: mode,
							label: t(`settings.${mode}`)
						})),
						onChange: (mode) => {
							set("askTarget", mode);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.readOnly"),
					hint: t("settings.readOnlyHint"),
					id: hintIds.readOnly,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
						label: t("settings.readOnly"),
						describedBy: hintIds.readOnly,
						disabled,
						checked: settings.topicPermission === "read-only",
						onChange: (on) => {
							set("topicPermission", on ? "read-only" : "inherit");
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(EffortPicker, {
					value: settings.topicEffort,
					model: settings.topicModel,
					t,
					catalog: models,
					disabled,
					select: (effort) => set("topicEffort", effort)
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.followUps"),
					hint: t("settings.followUpsHint"),
					id: hintIds.followUps,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
						label: t("settings.followUps"),
						describedBy: hintIds.followUps,
						disabled,
						checked: settings.followUps,
						onChange: (on) => {
							set("followUps", on);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.workspaceChanges"),
					hint: t("settings.workspaceChangesHint"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
						label: t("settings.workspaceChanges"),
						disabled,
						value: settings.workspaceChanges,
						options: [
							"off",
							"files",
							"diffs"
						].map((mode) => ({
							value: mode,
							label: t(`settings.${mode}`)
						})),
						onChange: (mode) => {
							set("workspaceChanges", mode);
						}
					})
				})
			] }),
			pane === "profile" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_profile.ProfileSettings, {
				profile,
				t,
				notes: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: require_settings_module_css.settings_module_css_default.lesson,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t("notes.save"),
						id: notesHintId,
						hint: settings.obsidianVault ? t("settings.notesHint", { folder: settings.notesFolder }) : t("settings.notesDisconnected"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
							label: t("notes.save"),
							describedBy: notesHintId,
							disabled: disabled || !settings.obsidianVault,
							checked: !!settings.obsidianVault && settings.notesEnabled,
							onChange: (on) => {
								set("notesEnabled", on);
							}
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t("settings.notesFolder"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
							className: require_settings_module_css.settings_module_css_default.field,
							value: settings.notesFolder,
							label: t("settings.notesFolder"),
							disabled: disabled || !settings.obsidianVault,
							invalid: t("settings.notesInvalid"),
							commit: (folder) => require_notes.validNotesFolder(folder) ? set("notesFolder", folder) : void 0
						})
					})]
				})
			}),
			pane === "entries" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
					title: t("settings.entryTitle"),
					children: require_entries.ENTRY_KEYS.map((key) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t(`settings.${key}`),
						hint: key === "changes" || key === "teach" ? t(`settings.${key}Hint`) : void 0,
						id: key === "teach" ? hintIds.teach : hintIds.changes,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
							label: t(`settings.${key}`),
							disabled,
							checked: settings.entries[key],
							describedBy: key === "changes" || key === "teach" ? hintIds[key] : void 0,
							onChange: (enabled) => {
								setError(void 0);
								writeEntry(key, enabled).catch(() => false).then((ok) => {
									if (!ok) setError(t("settings.saveFailed", { message: t(`settings.${key}`) }));
								});
							}
						})
					}, key))
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
					className: require_settings_module_css.settings_module_css_default.disclosure,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("settings.presets") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_settings_module_css.settings_module_css_default.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: `${require_settings_module_css.settings_module_css_default.hint} ${require_settings_module_css.settings_module_css_default.cardNote}`,
							children: t("settings.presetsHint")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PresetEditor, {
							presets: settings.presets ?? defaultPresets(),
							disabled,
							t,
							save: async (change) => {
								const ok = await editPresets(change).catch(() => false);
								setError(ok ? void 0 : t("settings.saveFailed", { message: t("settings.presets") }));
								return ok;
							}
						})]
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: require_settings_module_css.settings_module_css_default.status,
					children: t("settings.shortcutHint")
				})
			] }),
			pane === "board" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Group, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.placement"),
					hint: t("settings.placementHint"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
						label: t("settings.placement"),
						disabled,
						value: settings.boardPlacement,
						options: ["auto", "float"].map((mode) => ({
							value: mode,
							label: t(`settings.${mode}`)
						})),
						onChange: (mode) => {
							set("boardPlacement", mode);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.autoOpen"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
						label: t("settings.autoOpen"),
						disabled,
						checked: settings.boardAutoOpen,
						onChange: (on) => {
							set("boardAutoOpen", on);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.codeView"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
						label: t("settings.codeView"),
						disabled,
						value: settings.codeView,
						options: ["board", "editor"].map((mode) => ({
							value: mode,
							label: t(`settings.${mode}`)
						})),
						onChange: (mode) => {
							set("codeView", mode);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.captions"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
						label: t("settings.captions"),
						disabled,
						checked: settings.boardCaptions,
						onChange: (on) => {
							set("boardCaptions", on);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.voice"),
					hint: t("settings.voiceHint"),
					id: hintIds.voice,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
						label: t("settings.voice"),
						describedBy: hintIds.voice,
						disabled,
						checked: settings.boardVoice,
						onChange: (on) => {
							set("boardVoice", on);
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.speed"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
						className: require_settings_module_css.settings_module_css_default.picker,
						"aria-label": t("settings.speed"),
						disabled,
						value: settings.boardSpeed,
						onChange: (event) => {
							set("boardSpeed", Number(event.target.value));
						},
						children: require_board_model.BOARD_SPEEDS.map((rate) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
							value: rate,
							children: [rate, "×"]
						}, rate))
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.timeout"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
						label: t("settings.timeout"),
						disabled,
						value: String(settings.boardCheckTimeout),
						options: [
							15,
							30,
							60,
							0
						].map((count) => ({
							value: String(count),
							label: count === 0 ? t("settings.wait") : t("settings.seconds", { count })
						})),
						onChange: (seconds) => {
							set("boardCheckTimeout", Number(seconds));
						}
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.motion"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
						label: t("settings.motion"),
						disabled,
						value: settings.boardMotion,
						options: [{
							value: "full",
							label: t("settings.motionFull")
						}, {
							value: "reduced",
							label: t("settings.motionReduced")
						}],
						onChange: (motion) => {
							set("boardMotion", motion);
						}
					})
				})
			] }),
			pane === "more" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
					title: t("settings.teacher"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t("settings.teacherMarkers"),
						hint: t("settings.teacherHint"),
						id: hintIds.teacher,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
							label: t("settings.teacherMarkers"),
							describedBy: hintIds.teacher,
							disabled,
							checked: settings.teacherMarkers,
							onChange: (on) => {
								set("teacherMarkers", on);
							}
						})
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
					title: t("settings.advanced"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t("settings.grace"),
						hint: t("settings.graceHint"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
							className: require_settings_module_css.settings_module_css_default.field,
							value: String(settings.residencyGraceMs / 1e3),
							label: t("settings.grace"),
							disabled,
							invalid: t("settings.invalidSeconds"),
							commit: (seconds) => {
								const ms = require_values.retentionMs(seconds);
								return ms === void 0 ? void 0 : set("residencyGraceMs", ms);
							}
						})
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(MigrationSettings, {})
			] }),
			error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: `${require_settings_module_css.settings_module_css_default.status} ${require_settings_module_css.settings_module_css_default.error}`,
				role: "alert",
				children: error
			})
		]
	});
}

exports.default = SettingsPage;
exports.dictionaries = dictionaries;
return module.exports; } });
