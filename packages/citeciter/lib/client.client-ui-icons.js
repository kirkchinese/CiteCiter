window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-icons.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/ui/icons.tsx
function Glyph({ children }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		width: "16",
		height: "16",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.3",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		focusable: "false",
		children
	});
}
function CiterIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3.2 2.8h9.6a1.4 1.4 0 0 1 1.4 1.4v6a1.4 1.4 0 0 1-1.4 1.4H8.4L5.2 13.8v-2.2h-2a1.4 1.4 0 0 1-1.4-1.4v-6a1.4 1.4 0 0 1 1.4-1.4Z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5.9 6v1.6M8.4 6v1.6" })] });
}
function ExplainIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 3 1.8 6 8 9l6.2-3L8 3Z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4.4 7.3v3.1c0 .9 1.6 1.9 3.6 1.9s3.6-1 3.6-1.9V7.3M14.2 6v3.4" })] });
}
function SendBackIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M6 4.2 2.8 7.4 6 10.6" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 7.4h6.6a3.6 3.6 0 0 1 3.6 3.6v1" })] });
}
function ChevronDownIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m4.5 6.2 3.5 3.6 3.5-3.6" }) });
}
function PlusIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 3.2v9.6M3.2 8h9.6" }) });
}
function BookIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 4.4C6.8 3.5 5 3.1 2.6 3.2v8.9c2.4-.1 4.2.3 5.4 1.2 1.2-.9 3-1.3 5.4-1.2V3.2C11 3.1 9.2 3.5 8 4.4Z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 4.4v8.9" })] });
}
function BoardIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
		x: "2.2",
		y: "2.8",
		width: "11.6",
		height: "7.6",
		rx: "1.2"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 10.4v1.4M5.4 13.4 8 11.8l2.6 1.6" })] });
}

//#endregion
Object.defineProperty(exports, 'BoardIcon', {
  enumerable: true,
  get: function () {
    return BoardIcon;
  }
});
Object.defineProperty(exports, 'BookIcon', {
  enumerable: true,
  get: function () {
    return BookIcon;
  }
});
Object.defineProperty(exports, 'ChevronDownIcon', {
  enumerable: true,
  get: function () {
    return ChevronDownIcon;
  }
});
Object.defineProperty(exports, 'CiterIcon', {
  enumerable: true,
  get: function () {
    return CiterIcon;
  }
});
Object.defineProperty(exports, 'ExplainIcon', {
  enumerable: true,
  get: function () {
    return ExplainIcon;
  }
});
Object.defineProperty(exports, 'PlusIcon', {
  enumerable: true,
  get: function () {
    return PlusIcon;
  }
});
Object.defineProperty(exports, 'SendBackIcon', {
  enumerable: true,
  get: function () {
    return SendBackIcon;
  }
});
return module.exports; } });
