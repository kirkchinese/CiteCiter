window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.editor.js", deps: ["./client.client-ui-controls.module.css.js","./client.shared-profile.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_profile = require('./client.shared-profile.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/profile/profile.module.css.mjs
var profile_module_css_default = {
	"actions": "AcPjZG_actions",
	"body": "AcPjZG_body",
	"choices": "AcPjZG_choices",
	"error": "AcPjZG_error",
	"extra": "AcPjZG_extra",
	"first": "AcPjZG_first",
	"group": "AcPjZG_group",
	"heading": "AcPjZG_heading",
	"hint": "AcPjZG_hint",
	"inline": "AcPjZG_inline",
	"point": "AcPjZG_point",
	"select": "AcPjZG_select",
	"settings": "AcPjZG_settings",
	"subject": "AcPjZG_subject",
	"title": "AcPjZG_title",
	"vault": "AcPjZG_vault"
};

//#endregion
//#region src/client/profile/editor.tsx
function FirstUse({ profile, main, t }) {
	const [background, change] = (0, react.useState)("");
	const [status, setStatus] = (0, react.useState)("idle");
	const busy = status === "busy";
	const save = async (focus) => {
		if (busy) return;
		setStatus("busy");
		try {
			const text = require_profile.markdown("profile", "profile", focus ? background : "", focus ?? "balanced");
			await profile.save({
				...main,
				text
			});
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
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("profile.first") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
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
					onClick: () => {
						save(value);
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t(`profile.${value}`) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: profile_module_css_default.hint,
						children: t(`profile.${value}Hint`)
					})]
				}, value))
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				className: profile_module_css_default.extra,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("profile.background") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
						value: background,
						onChange: (e) => change(e.target.value),
						maxLength: 160,
						disabled: busy,
						"aria-label": t("profile.background"),
						placeholder: t("profile.example")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: profile_module_css_default.hint,
						children: t("profile.privacy")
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
	return props.first ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FirstUse, { ...props }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProfileEditor, { ...props });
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
			children: [subject ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_controls.Button, {
				size: "sm",
				onClick: back,
				children: ["‹ ", t("profile.back")]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("profile.title") }), !settings && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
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
					children: subject.title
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
				}, file.revision)
			] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: profile_module_css_default.hint,
					children: t("profile.about")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Preferences, {
					...props,
					saved: saved === main.revision,
					changed
				}, main.revision),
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
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: row.title }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: profile_module_css_default.hint,
									children: [
										row.count === 1 ? t("profile.single") : t("profile.count", { count: row.count }),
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
				})
			] })]
		})]
	});
}
function Preferences({ profile, t, main: file, changed, saved }) {
	const initial = require_profile.readProfile(file.text);
	const [focus, choose] = (0, react.useState)(initial.focus ?? "balanced");
	const [content, change] = (0, react.useState)(initial.background);
	const [confirm, ask] = (0, react.useState)(false);
	const [status, setStatus] = (0, react.useState)("idle");
	const body = require_profile.markdown("profile", "profile", content, focus);
	const count = new TextEncoder().encode(body).length;
	const busy = status === "busy";
	const unchanged = focus === initial.focus && content === initial.background;
	const edit = (text) => {
		change(text);
		ask(false);
		setStatus("idle");
	};
	const save = async (text) => {
		if (busy) return;
		setStatus("busy");
		try {
			changed(await profile.save({
				name: file.name,
				revision: file.revision,
				text
			}));
			setStatus("idle");
			ask(false);
		} catch (_saveFailed) {
			setStatus("error");
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
			label: t("profile.focus"),
			disabled: busy,
			value: focus,
			options: require_profile.FOCUS.map((value) => ({
				value,
				label: t(`profile.${value}`)
			})),
			onChange: (value) => {
				choose(value);
				edit(content);
			}
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t(`profile.${focus}Hint`)
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextArea, {
			value: content,
			disabled: busy,
			"aria-label": t("profile.background"),
			placeholder: t("profile.example"),
			rows: 2,
			onChange: (e) => edit(e.target.value)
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
			children: [file.revision && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
				size: "sm",
				disabled: busy,
				variant: confirm ? "danger" : "ghost",
				onClick: () => {
					if (confirm) save(null);
					else ask(true);
				},
				children: t(confirm ? "profile.confirm" : "profile.reset")
			}), confirm ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
				size: "sm",
				disabled: busy,
				onClick: () => ask(false),
				children: t("profile.cancel")
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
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
	const [remove, confirm] = (0, react.useState)();
	const [status, setStatus] = (0, react.useState)("idle");
	const points = require_profile.pointsOf(file.text);
	const busy = status === "busy";
	const bytes = new TextEncoder().encode(file.text).length;
	const save = async (text) => {
		setStatus("busy");
		try {
			changed(await profile.save({
				...file,
				text
			}));
			setStatus("idle");
			edit(void 0);
			confirm(void 0);
		} catch (_saveFailed) {
			setStatus("error");
		}
	};
	const deletion = (point) => {
		const key = point?.id ?? "all";
		if (key !== remove) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
			size: "sm",
			disabled: busy,
			onClick: () => {
				edit(void 0);
				confirm(key);
			},
			children: t(!point && !file.name.startsWith("answers-") ? "profile.removeSubject" : "profile.delete")
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
			size: "sm",
			disabled: busy,
			onClick: () => confirm(void 0),
			children: t("profile.cancel")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
			size: "sm",
			disabled: busy,
			variant: "danger",
			onClick: () => {
				save(point && (point.state !== "answers" || points.length > 1) ? require_profile.editPoint(file.text, point, null) : null);
			},
			children: t("profile.confirm")
		})] });
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		!points.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.empty")
		}),
		[...require_profile.POINT_STATES, "answers"].map((state) => {
			const group = points.filter((point) => point.state === state);
			return group.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: profile_module_css_default.group,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: profile_module_css_default.hint,
					children: t(`profile.${state}`)
				}), group.map((point) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: profile_module_css_default.point,
					children: editing?.id === point.id ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						editing.state !== "answers" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
							label: t("profile.notes"),
							value: editing.state,
							disabled: busy,
							options: require_profile.POINT_STATES.map((value) => ({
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
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
								size: "sm",
								disabled: busy,
								onClick: () => edit(void 0),
								children: t("profile.cancel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
								size: "sm",
								variant: "primary",
								disabled: busy || !editing.text.trim(),
								onClick: () => {
									save(require_profile.editPoint(file.text, point, editing));
								},
								children: t("profile.save")
							})]
						})
					] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: point.text }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: profile_module_css_default.actions,
						children: [remove !== point.id && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
							size: "sm",
							disabled: busy,
							onClick: () => {
								confirm(void 0);
								edit(point);
							},
							children: t("profile.edit")
						}), deletion(point)]
					})] })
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
		status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: profile_module_css_default.error,
			children: t("profile.error")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: profile_module_css_default.hint,
			children: t("profile.retained")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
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
				children: [original && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
					size: "sm",
					disabled: busy,
					onClick: () => {
						save("");
					},
					children: t("profile.disconnect")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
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
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/profile/profile.module.css": { text: (context) => `.AcPjZG_inline,.AcPjZG_settings,.AcPjZG_body,.AcPjZG_vault{min-width:0;color:var(--dsw-alias-label-primary);flex-direction:column;gap:8px;font-size:14px;line-height:22px;display:flex}.AcPjZG_inline,.AcPjZG_settings>.AcPjZG_body{box-sizing:border-box;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);padding:14px 16px}.AcPjZG_inline{flex:0 auto;max-height:min(45vh,440px);overflow:auto}.AcPjZG_first{gap:4px;padding:8px 12px;container-type:inline-size}.AcPjZG_choices{gap:4px;display:grid}.AcPjZG_choices button{min-width:0;font:inherit;text-align:start;color:inherit;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);cursor:pointer;background:0 0;align-items:center;gap:10px;padding:6px 8px;display:flex}.AcPjZG_choices button:hover,.AcPjZG_choices button:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}.AcPjZG_choices strong{flex:0 0 3em;font-weight:500}.AcPjZG_choices:lang(en) strong{flex-basis:6em}.AcPjZG_extra summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:24px}.AcPjZG_extra p{margin-top:4px}@container (width>=570px){.AcPjZG_choices{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.AcPjZG_choices button{flex-direction:column;align-items:start;gap:2px;padding:8px}.AcPjZG_choices strong,.AcPjZG_choices:lang(en) strong{flex-basis:auto}}.AcPjZG_heading,.AcPjZG_actions{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;display:flex}.AcPjZG_heading h3{font:inherit;margin:0;font-weight:500}.AcPjZG_settings .AcPjZG_heading h3{font-size:13px}.AcPjZG_actions{justify-content:flex-end}.AcPjZG_vault{border-top:.5px solid var(--dsw-alias-border-l2);margin-top:6px;padding-top:14px}.AcPjZG_hint,.AcPjZG_error{color:var(--dsw-alias-label-secondary);font:inherit;overflow-wrap:anywhere;margin:0;font-size:12px;line-height:18px}.AcPjZG_title{overflow-wrap:anywhere;font-weight:500}.AcPjZG_group,.AcPjZG_point{overflow-wrap:anywhere;border-top:.5px solid var(--dsw-alias-border-l2);grid-template-columns:minmax(0,1fr);gap:4px;padding-top:8px;display:grid}.AcPjZG_group>.AcPjZG_point:first-of-type{border-top:none;padding-top:0}.AcPjZG_subject{border-radius:var(--dsw-radius-sm);text-align:start;color:inherit;font:inherit;cursor:pointer;background:0 0;border:0;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 8px;padding:6px 8px;display:grid}.AcPjZG_subject>span:last-child{color:var(--dsw-alias-label-secondary);grid-area:1/2/3;font-size:18px}.AcPjZG_subject:hover,.AcPjZG_subject:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}.AcPjZG_error{color:var(--dsw-alias-state-error-primary)}.AcPjZG_select{width:100%;min-width:0;min-height:32px;color:inherit;background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);font:inherit;padding:4px 8px}` },
} }) });
