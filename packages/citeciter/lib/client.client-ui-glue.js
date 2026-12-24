window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-glue.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/ui/glue.ts
const CLOSING = /* @__PURE__ */ new Set([..."，。；：、！？）】」』”’》,.;:!?)"]);
const OPENING = /* @__PURE__ */ new Set([..."（【「『“‘《("]);
function touching(text, set, fromEnd) {
	let n = 0;
	while (n < text.length && set.has(text[fromEnd ? text.length - 1 - n : n])) n++;
	return n;
}
function glueFormulas(root, className) {
	for (const formula of root.querySelectorAll(".katex")) {
		if (formula.closest(".katex-display") || formula.parentElement?.classList.contains(className)) continue;
		const before = formula.previousSibling, after = formula.nextSibling;
		const open = before instanceof Text ? touching(before.data, OPENING, true) : 0;
		const close = after instanceof Text ? touching(after.data, CLOSING, false) : 0;
		if (!open && !close) continue;
		const glue = root.ownerDocument.createElement("span");
		glue.className = className;
		formula.before(glue);
		if (open) glue.append(before.splitText(before.length - open));
		glue.append(formula);
		if (close) {
			after.splitText(close);
			glue.append(after);
		}
	}
}

//#endregion
Object.defineProperty(exports, 'CLOSING', {
  enumerable: true,
  get: function () {
    return CLOSING;
  }
});
Object.defineProperty(exports, 'OPENING', {
  enumerable: true,
  get: function () {
    return OPENING;
  }
});
Object.defineProperty(exports, 'glueFormulas', {
  enumerable: true,
  get: function () {
    return glueFormulas;
  }
});
Object.defineProperty(exports, 'touching', {
  enumerable: true,
  get: function () {
    return touching;
  }
});
return module.exports; } });
