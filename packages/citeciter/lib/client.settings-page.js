window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.settings-page.js", deps: ["./client.client-follow-ups.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-profile-index.js","./client.client-ui-controls.module.css.js","./client.client-board-board-model.js","./client.client-settings-settings.module.css.js","./client.client-settings-values.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_entries = require('./client.client-follow-ups.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_profile = require('./client.client-profile-index.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_board_model = require('./client.client-board-board-model.js');
const require_settings_module_css = require('./client.client-settings-settings.module.css.js');
const require_values = require('./client.client-settings-values.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/settings/settings-page.tsx
const PANES = [
	"teaching",
	"topics",
	"board",
	"entries",
	"profile",
	"more"
];
function ModelPicker({ value, t, catalog, disabled, select }) {
	const [models, setModels] = (0, react.useState)();
	const [retry, load] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		let active = true;
		catalog().then((result) => {
			if (active) setModels(require_values.modelGroups(result));
		}, () => {
			if (active) setModels(null);
		});
		return () => {
			active = false;
		};
	}, [catalog, retry]);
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
			onClick: () => load((n) => n + 1),
			children: t("home.retry")
		})]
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
		followUps: (0, react.useId)()
	};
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
					catalog,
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
				t
			}),
			pane === "entries" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Group, {
					title: t("settings.entryTitle"),
					children: require_entries.ENTRY_KEYS.map((key) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						label: t(`settings.${key}`),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Switch, {
							label: t(`settings.${key}`),
							disabled,
							checked: settings.entries[key],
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

//#endregion
exports.default = SettingsPage;
return module.exports; } });
