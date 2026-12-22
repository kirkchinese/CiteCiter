window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.settings-page.js", deps: ["./client.client-model.js","./client.client-ui-controls.module.css.js","./client.client-ui-icons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_model = require('./client.client-model.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_icons = require('./client.client-ui-icons.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/settings/settings.module.css.mjs
var settings_module_css_default = {
	"card": "IIfOLG_card",
	"cardNote": "IIfOLG_cardNote",
	"error": "IIfOLG_error",
	"field": "IIfOLG_field",
	"group": "IIfOLG_group",
	"groupTitle": "IIfOLG_groupTitle",
	"hint": "IIfOLG_hint",
	"label": "IIfOLG_label",
	"preset": "IIfOLG_preset",
	"presetFooter": "IIfOLG_presetFooter",
	"presetPrompt": "IIfOLG_presetPrompt",
	"row": "IIfOLG_row",
	"section": "IIfOLG_section",
	"status": "IIfOLG_status",
	"text": "IIfOLG_text",
	"title": "IIfOLG_title"
};

//#endregion
//#region src/client/settings/settings-page.tsx
function Row({ label, hint, children, id }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: settings_module_css_default.row,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: settings_module_css_default.text,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: settings_module_css_default.label,
				children: label
			}), hint !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: settings_module_css_default.hint,
				id,
				children: hint
			})]
		}), children]
	});
}
function Group({ title, children }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: settings_module_css_default.group,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: settings_module_css_default.groupTitle,
			children: title
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: settings_module_css_default.card,
			children
		})]
	});
}
function BlurField({ value, label, placeholder, disabled, commit, multiline = false, className }) {
	const [draft, setDraft] = (0, react.useState)(value);
	(0, react.useEffect)(() => {
		setDraft(value);
	}, [value]);
	const blur = () => {
		if (draft !== value) commit(draft);
	};
	return multiline ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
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
	});
}
function PresetEditor({ presets, disabled, save, t }) {
	const change = (index, patch) => {
		save(presets.map((preset, at) => at === index ? {
			...preset,
			...patch
		} : preset));
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [presets.map((preset, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: settings_module_css_default.preset,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
				value: preset.label,
				label: t("settings.presetLabel"),
				disabled,
				commit: (label) => {
					if (label.trim() !== "") change(index, { label: label.trim() });
				}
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
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.IconButton, {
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
					save(presets.filter((_, at) => at !== index));
				}
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
				className: settings_module_css_default.presetPrompt,
				multiline: true,
				value: preset.prompt,
				label: t("settings.presetPrompt"),
				placeholder: t("settings.presetPrompt"),
				disabled,
				commit: (prompt) => {
					change(index, { prompt });
				}
			})
		]
	}, preset.id)), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: settings_module_css_default.presetFooter,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
			size: "sm",
			variant: "outline",
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
			disabled: disabled || presets.length >= 12,
			onClick: () => {
				save([...presets, {
					id: require_model.nextPresetId(presets),
					label: t("settings.presetNew"),
					prompt: "",
					delivery: "draft"
				}]);
			},
			children: t("settings.presetAdd")
		})
	})] });
}
function SettingsPage({ useSettings, write, defaultPresets, t }) {
	const status = useSettings((form) => form.status);
	const writable = useSettings((form) => form.writable);
	const value = useSettings((form) => form.value);
	const [error, setError] = (0, react.useState)(void 0);
	const hintIds = {
		readOnly: (0, react.useId)(),
		voice: (0, react.useId)(),
		teacher: (0, react.useId)()
	};
	if (status === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: settings_module_css_default.status,
		children: t("settings.loading")
	});
	if (status === "unavailable") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: settings_module_css_default.status,
		children: t("settings.unavailable")
	});
	const settings = require_model.readSettings(value);
	const disabled = !writable;
	const set = (field, next) => {
		setError(void 0);
		write(field, next).then((accepted) => {
			if (!accepted) setError(t("settings.saveFailed", { message: field }));
		}, (failure) => {
			setError(t("settings.saveFailed", { message: failure instanceof Error ? failure.message : String(failure) }));
		});
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: settings_module_css_default.section,
		"data-citeciter-settings": "",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: settings_module_css_default.title,
				children: t("settings.title")
			}),
			disabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: settings_module_css_default.status,
				children: t("settings.readOnlyDocument")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Group, {
				title: t("settings.topics"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
					label: t("settings.model"),
					hint: t("settings.modelHint"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
						className: settings_module_css_default.field,
						value: settings.topicModel,
						label: t("settings.model"),
						disabled,
						commit: (model) => {
							set("topicModel", model.trim());
						}
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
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
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Group, {
				title: t("settings.presets"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: `${settings_module_css_default.hint} ${settings_module_css_default.cardNote}`,
					children: t("settings.presetsHint")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PresetEditor, {
					presets: settings.presets ?? defaultPresets(),
					disabled,
					t,
					save: (next) => {
						set("presets", next);
					}
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Group, {
				title: t("settings.board"),
				children: [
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
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
							label: t("settings.speed"),
							disabled,
							value: String(settings.boardSpeed),
							options: require_model.BOARD_SPEEDS.map((speed) => ({
								value: String(speed),
								label: `${String(speed)}×`
							})),
							onChange: (speed) => {
								set("boardSpeed", Number(speed));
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
				]
			}),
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
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlurField, {
						className: settings_module_css_default.field,
						value: String(Math.round(settings.residencyGraceMs / 1e3)),
						label: t("settings.grace"),
						disabled,
						commit: (seconds) => {
							const parsed = Number(seconds);
							if (Number.isFinite(parsed) && parsed >= 0) set("residencyGraceMs", Math.round(parsed * 1e3));
						}
					})
				})
			}),
			error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: `${settings_module_css_default.status} ${settings_module_css_default.error}`,
				role: "alert",
				children: error
			})
		]
	});
}

//#endregion
exports.default = SettingsPage;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/settings/settings.module.css": { text: (context) => `.IIfOLG_section{width:100%;min-width:0;color:var(--dsw-alias-label-primary);flex-direction:column;gap:28px;padding:8px 0;display:flex}.IIfOLG_title{margin:0 0 -4px;font-size:18px;font-weight:500;line-height:28px}.IIfOLG_group{flex-direction:column;gap:10px;min-width:0;display:flex}.IIfOLG_groupTitle{margin:0;font-size:13px;font-weight:500;line-height:22px}.IIfOLG_card{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);min-width:0;padding:0 16px}.IIfOLG_row{border-bottom:.5px solid var(--dsw-alias-border-l2);flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 16px;min-width:0;padding:14px 0;display:flex}.IIfOLG_row:last-child{border-bottom:none}.IIfOLG_text{flex-direction:column;flex:220px;gap:2px;min-width:0;display:flex}.IIfOLG_label{font-size:14px;line-height:22px}.IIfOLG_hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.IIfOLG_cardNote{margin:0;padding:12px 0 0}.IIfOLG_field{flex:0 240px;min-width:140px}.IIfOLG_preset{border-bottom:.5px solid var(--dsw-alias-border-l2);grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;padding:12px 0;display:grid}.IIfOLG_presetPrompt{grid-column:1/-1}.IIfOLG_presetPrompt textarea{min-height:44px}.IIfOLG_presetFooter{padding:10px 0 12px}.IIfOLG_status{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}.IIfOLG_error{color:var(--dsw-alias-state-error-primary)}@media (width<=480px){.IIfOLG_preset{grid-template-columns:minmax(0,1fr) auto}.IIfOLG_preset>:nth-child(2){grid-area:2/1;justify-self:start}}` },
} }) });
