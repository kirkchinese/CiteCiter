window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.home-page.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-asset:assets/citeciter-mascot.png
var citeciter_mascot_default = require.asset("plugins/@kirkchinese/dsh-citeciter/assets/citeciter-mascot-584de5be7da1.png");

//#endregion
//#region \0citeciter-css:src/client/home/home-page.module.css.mjs
var home_page_module_css_default = {
	"badge": "_3TrgJG_badge",
	"header": "_3TrgJG_header",
	"list": "_3TrgJG_list",
	"mascot": "_3TrgJG_mascot",
	"page": "_3TrgJG_page",
	"row": "_3TrgJG_row",
	"rowTitle": "_3TrgJG_rowTitle",
	"status": "_3TrgJG_status",
	"title": "_3TrgJG_title"
};

//#endregion
//#region src/client/home/home-page.tsx
function Body({ snapshot, t }) {
	if (snapshot.failure !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: home_page_module_css_default.status,
		children: t("home.failed", { message: snapshot.failure })
	});
	if (!snapshot.topics.loaded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: home_page_module_css_default.status,
		children: t("home.loading")
	});
	if (snapshot.topics.topics.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: home_page_module_css_default.status,
		"data-citeciter-empty": "",
		children: t("home.empty")
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
		className: home_page_module_css_default.list,
		children: snapshot.topics.topics.map((topic) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
			className: home_page_module_css_default.row,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: home_page_module_css_default.rowTitle,
				children: topic.title
			}), topic.archived ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: home_page_module_css_default.badge,
				children: t("home.archived")
			}) : null]
		}, topic.topicId))
	});
}
/**
* Home page.
* @param props - Topic list snapshot and translator.
* @returns the page.
*/
function HomePage(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: home_page_module_css_default.page,
		"data-citeciter-home": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: home_page_module_css_default.header,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
				className: home_page_module_css_default.mascot,
				src: citeciter_mascot_default,
				alt: ""
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: home_page_module_css_default.title,
				children: props.t("home.title")
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Body, { ...props })]
	});
}

//#endregion
exports.default = HomePage;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/home/home-page.module.css": { text: (context) => `._3TrgJG_page{box-sizing:border-box;width:100%;height:100%;min-height:0;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size);flex-direction:column;gap:12px;padding:16px;display:flex;overflow:auto}._3TrgJG_header{align-items:center;gap:8px;display:flex}._3TrgJG_mascot{corner-shape:round;border-radius:50%;flex:none;width:24px;height:24px}._3TrgJG_title{font-size:inherit;margin:0;font-weight:600}._3TrgJG_status{color:var(--dsw-alias-label-secondary);margin:0}._3TrgJG_list{flex-direction:column;margin:0;padding:0;list-style:none;display:flex}._3TrgJG_row{border-top:.5px solid var(--dsw-alias-border-l1);justify-content:space-between;align-items:center;gap:8px;padding:8px 0;display:flex}._3TrgJG_row:first-child{border-top:0}._3TrgJG_rowTitle{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}._3TrgJG_badge{color:var(--dsw-alias-label-tertiary);flex:none}` },
} }) });
