window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-topic-icons.js", deps: ["./client.client-ui-icons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_icons = require('./client.client-ui-icons.js');
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/topic/icons.tsx
function BackIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m7 3-5 5 5 5M2 8h12" }) });
}
function SearchIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_icons.Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
		cx: "6.8",
		cy: "6.8",
		r: "4.9"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m10.4 10.4 3.7 3.7" })] });
}
function ArchiveIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_icons.Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
		x: "1.6",
		y: "2.5",
		width: "12.8",
		height: "3.2",
		rx: ".8"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.8 6v6.2a1.2 1.2 0 0 0 1.2 1.2h8a1.2 1.2 0 0 0 1.2-1.2V6M6.4 8.4h3.2" })] });
}
function CheckIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m2.6 8 3.5 3.5 7.2-7.2" }) });
}
function QuizIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_icons.Glyph, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
		cx: "8",
		cy: "8",
		r: "6.1"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M6.1 6.1a2 2 0 1 1 3.2 1.5C8.5 8.1 8 8.4 8 9.2M8 11.5h.01" })] });
}
function InsertIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12.8 3.2 3.5 12.5M3.5 5.5v7h7" }) });
}

//#endregion
Object.defineProperty(exports, 'ArchiveIcon', {
  enumerable: true,
  get: function () {
    return ArchiveIcon;
  }
});
Object.defineProperty(exports, 'BackIcon', {
  enumerable: true,
  get: function () {
    return BackIcon;
  }
});
Object.defineProperty(exports, 'CheckIcon', {
  enumerable: true,
  get: function () {
    return CheckIcon;
  }
});
Object.defineProperty(exports, 'InsertIcon', {
  enumerable: true,
  get: function () {
    return InsertIcon;
  }
});
Object.defineProperty(exports, 'QuizIcon', {
  enumerable: true,
  get: function () {
    return QuizIcon;
  }
});
Object.defineProperty(exports, 'SearchIcon', {
  enumerable: true,
  get: function () {
    return SearchIcon;
  }
});
return module.exports; } });
