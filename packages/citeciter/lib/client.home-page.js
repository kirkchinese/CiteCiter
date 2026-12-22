window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.home-page.js", deps: ["./client.client-model.js","./client.client-ui-controls.module.css.js","./client.client-ui-icons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_model = require('./client.client-model.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_icons = require('./client.client-ui-icons.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-asset:assets/citeciter-mascot.png
var citeciter_mascot_default = require.asset("plugins/@kirkchinese/dsh-citeciter/assets/citeciter-mascot-584de5be7da1.png");

//#endregion
//#region \0citeciter-css:src/client/home/home-page.module.css.mjs
var home_page_module_css_default = {
	"attention": "_3TrgJG_attention",
	"badge": "_3TrgJG_badge",
	"dot": "_3TrgJG_dot",
	"empty": "_3TrgJG_empty",
	"emptyActions": "_3TrgJG_emptyActions",
	"emptyMark": "_3TrgJG_emptyMark",
	"emptyText": "_3TrgJG_emptyText",
	"filter": "_3TrgJG_filter",
	"frame": "_3TrgJG_frame",
	"header": "_3TrgJG_header",
	"list": "_3TrgJG_list",
	"mark": "_3TrgJG_mark",
	"page": "_3TrgJG_page",
	"renameInput": "_3TrgJG_renameInput",
	"renaming": "_3TrgJG_renaming",
	"row": "_3TrgJG_row",
	"rowLine": "_3TrgJG_rowLine",
	"rowMain": "_3TrgJG_rowMain",
	"rowMeta": "_3TrgJG_rowMeta",
	"rowTitle": "_3TrgJG_rowTitle",
	"running": "_3TrgJG_running",
	"status": "_3TrgJG_status",
	"title": "_3TrgJG_title",
	"tools": "_3TrgJG_tools"
};

//#endregion
//#region src/client/home/home-page.tsx
function RenameField({ topic, rename, setRenaming, t }) {
	const [value, setValue] = (0, react.useState)(topic.title);
	const commit = () => {
		setRenaming(void 0);
		const title = value.trim();
		if (title !== "" && title !== topic.title) rename(topic.topicId, title);
	};
	const keys = (event) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") commit();
		else if (event.key === "Escape") {
			event.stopPropagation();
			setRenaming(void 0);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: home_page_module_css_default.renaming,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
			className: home_page_module_css_default.renameInput,
			"aria-label": t("home.renameLabel"),
			value,
			maxLength: 200,
			autoFocus: true,
			onChange: (event) => {
				setValue(event.target.value);
			},
			onKeyDown: keys,
			onBlur: commit
		})
	});
}
function TopicRow(props) {
	const { topic, now, sourceId, useContextMenu, renderFactorySlot, openTopic, t } = props;
	const { getTriggerProps } = useContextMenu();
	const target = {
		kind: "citeciterTopic",
		value: {
			topicId: topic.topicId,
			sourceId,
			title: topic.title,
			archived: topic.archived,
			surface: "home"
		}
	};
	const age = require_model.relativeAge(now, topic.updatedAt);
	const state = topic.attention ? "attention" : topic.running ? "running" : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: home_page_module_css_default.row,
		"data-citeciter-topic-row": topic.topicId,
		children: [props.renaming === topic.topicId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RenameField, {
			topic,
			rename: props.rename,
			setRenaming: props.setRenaming,
			t
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			className: home_page_module_css_default.rowMain,
			...getTriggerProps(target),
			onClick: () => {
				openTopic(topic.topicId);
			},
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: home_page_module_css_default.rowLine,
				children: [state !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: `${home_page_module_css_default.dot} ${home_page_module_css_default[state]}`,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: home_page_module_css_default.rowTitle,
					children: topic.title.trim() === "" ? t("topic.untitled") : topic.title
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: home_page_module_css_default.rowMeta,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: state === "attention" ? t("home.attention") : state === "running" ? t("home.running") : t(age.key, { count: age.count }) }),
					topic.lecture !== void 0 && topic.lecture.beats > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: home_page_module_css_default.badge,
						children: t("home.beats", { count: topic.lecture.beats })
					}),
					topic.document !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: home_page_module_css_default.badge,
						children: topic.document.title
					}),
					topic.modelSelectionRequired === true && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: home_page_module_css_default.badge,
						children: t("home.chooseModel")
					})
				]
			})]
		}), renderFactorySlot("contextMenu.button", {
			target,
			label: t("home.more", { title: topic.title }),
			size: "row"
		})]
	});
}
function TopicList(props) {
	const { snapshot, archived, t } = props;
	if (snapshot.failure !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: home_page_module_css_default.status,
		role: "alert",
		children: t("home.failed", { message: snapshot.failure })
	});
	if (!snapshot.topics.loaded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: home_page_module_css_default.status,
		children: t("home.loading")
	});
	const topics = snapshot.topics.topics.filter((topic) => topic.archived === archived);
	if (topics.length === 0) {
		if (archived) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			children: t("home.emptyArchived")
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.empty,
			"data-citeciter-empty": "",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
					className: home_page_module_css_default.emptyMark,
					src: citeciter_mascot_default,
					alt: ""
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: home_page_module_css_default.emptyText,
					children: t("home.empty")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: home_page_module_css_default.emptyActions,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
						variant: "outline",
						size: "sm",
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
						onClick: props.newTopic,
						children: t("home.new")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
						variant: "outline",
						size: "sm",
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
						onClick: props.openLibrary,
						children: t("home.library")
					})]
				})
			]
		});
	}
	const now = Date.now();
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
		className: home_page_module_css_default.list,
		"aria-label": t(archived ? "home.archivedTab" : "home.active"),
		children: topics.map((topic) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicRow, {
			...props,
			topic,
			now
		}, topic.topicId))
	});
}
function ArchivedList(props) {
	const snapshot = props.useArchived((value) => value);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicList, {
		...props,
		snapshot,
		archived: true
	});
}
function ActiveList(props) {
	const snapshot = props.useTopics((value) => value);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicList, {
		...props,
		snapshot,
		archived: false
	});
}
function HomePage(props) {
	const { t } = props;
	const [view, setView] = (0, react.useState)("active");
	const [renaming, setRenaming] = (0, react.useState)(void 0);
	const request = props.useRenameRequest((value) => value);
	(0, react.useEffect)(() => {
		if (request !== null) setRenaming(request.topicId);
	}, [request]);
	const listProps = {
		...props,
		renaming,
		setRenaming
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: home_page_module_css_default.frame,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.page,
			"data-citeciter-home": "",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: home_page_module_css_default.header,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
							className: home_page_module_css_default.mark,
							src: citeciter_mascot_default,
							alt: ""
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							className: home_page_module_css_default.title,
							children: t("home.title")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: home_page_module_css_default.tools,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.IconButton, {
								label: t("home.library"),
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
								onClick: props.openLibrary
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Button, {
								size: "sm",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
								onClick: props.newTopic,
								children: t("home.new")
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Segmented, {
					className: home_page_module_css_default.filter,
					label: t("home.filter"),
					value: view,
					options: [{
						value: "active",
						label: t("home.active")
					}, {
						value: "archived",
						label: t("home.archivedTab")
					}],
					onChange: setView
				}),
				props.HomeCard !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(props.HomeCard, { sourceId: props.sourceId }),
				view === "active" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActiveList, { ...listProps }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArchivedList, { ...listProps })
			]
		})
	});
}

//#endregion
exports.default = HomePage;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/home/home-page.module.css": { text: (context) => `._3TrgJG_frame{width:100%;height:100%;min-height:0;container-type:inline-size}._3TrgJG_page{box-sizing:border-box;width:100%;height:100%;min-height:0;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size,14px);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);flex-direction:column;gap:12px;padding:12px 16px 16px;display:flex;overflow:auto}@container (width<=400px){._3TrgJG_page{padding-inline:12px}}._3TrgJG_header{align-items:center;gap:8px;min-height:28px;display:flex}._3TrgJG_mark{corner-shape:round;border-radius:50%;flex:none;width:20px;height:20px}._3TrgJG_title{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;margin:0;font-size:14px;font-weight:500;line-height:20px;overflow:hidden}._3TrgJG_tools{flex:none;align-items:center;gap:4px;display:flex}._3TrgJG_status{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}._3TrgJG_filter{align-self:flex-start}._3TrgJG_list{flex-direction:column;gap:2px;margin:0 -8px;padding:0;list-style:none;display:flex}._3TrgJG_row{border-radius:var(--dsw-radius-md);align-items:center;gap:8px;min-width:0;padding-right:12px;display:flex}@media (hover:hover){._3TrgJG_row:hover{background:var(--dsw-alias-interactive-bg-hover)}}._3TrgJG_rowMain{border-radius:var(--dsw-radius-md);min-width:0;color:inherit;font:inherit;text-align:start;cursor:pointer;background:0 0;border:0;flex-direction:column;flex:1;gap:2px;padding:7px 0 7px 8px;display:flex}._3TrgJG_rowMain:focus-visible{outline-offset:-2px}._3TrgJG_rowLine{align-items:center;gap:6px;min-width:0;display:flex}._3TrgJG_rowTitle{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;font-size:14px;font-weight:500;line-height:20px;overflow:hidden}._3TrgJG_rowMeta{min-width:0;color:var(--dsw-alias-label-tertiary);flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:12px;line-height:18px;display:flex}._3TrgJG_badge{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}._3TrgJG_dot{corner-shape:round;border-radius:50%;flex:none;width:6px;height:6px}._3TrgJG_running{background:var(--dsw-alias-state-business-primary)}._3TrgJG_attention{background:var(--dsw-alias-state-warn-primary)}._3TrgJG_renaming{flex:1;min-width:0;padding:4px 0 4px 8px}._3TrgJG_renameInput{width:100%}._3TrgJG_empty{text-align:center;flex-direction:column;align-items:center;gap:12px;padding:32px 8px;display:flex}._3TrgJG_emptyMark{corner-shape:round;opacity:.9;border-radius:50%;width:40px;height:40px}._3TrgJG_emptyText{max-width:280px;color:var(--dsw-alias-label-secondary);margin:0;font-size:13px;line-height:20px}._3TrgJG_emptyActions{flex-wrap:wrap;justify-content:center;gap:8px;display:flex}` },
} }) });
