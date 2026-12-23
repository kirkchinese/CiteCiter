import "./host-src.js";
import { setImmediate } from "node:timers/promises";
import { parentPort } from "node:worker_threads";

//#region ../lecture-engine/src/code/types.ts
/** Classes of highlighted code. A token stores the index; the palettes belong to the views. */
const TOKEN_CLASSES = [
	"plain",
	"keyword",
	"control",
	"string",
	"number",
	"comment",
	"function",
	"type",
	"variable",
	"property",
	"constant",
	"operator",
	"tag",
	"attribute",
	"regexp",
	"escape"
];

//#endregion
//#region .build/host/host/code/highlight-worker.js
/** Shiki colors encode palette indexes, not CSS. Only a lecture that needs a grammar loads it. */
const grammars = {
	typescript: () => import("./host-typescript.js").then((n) => n.n),
	tsx: () => import("./host-tsx.js").then((n) => n.n),
	javascript: () => import("./host-javascript.js"),
	jsx: () => import("./host-jsx.js").then((n) => n.n),
	json: () => import("./host-json.js"),
	python: () => import("./host-python.js"),
	java: () => import("./host-java.js").then((n) => n.n),
	c: () => import("./host-c.js").then((n) => n.n),
	cpp: () => import("./host-cpp.js"),
	csharp: () => import("./host-csharp.js"),
	go: () => import("./host-go.js"),
	rust: () => import("./host-rust.js"),
	kotlin: () => import("./host-kotlin.js"),
	swift: () => import("./host-swift.js"),
	php: () => import("./host-php.js"),
	ruby: () => import("./host-ruby.js"),
	shellscript: () => import("./host-shellscript.js"),
	powershell: () => import("./host-powershell.js"),
	sql: () => import("./host-sql.js"),
	html: () => import("./host-html.js").then((n) => n.n),
	css: () => import("./host-css.js"),
	scss: () => import("./host-scss.js"),
	vue: () => import("./host-vue.js"),
	svelte: () => import("./host-svelte.js"),
	yaml: () => import("./host-yaml.js"),
	toml: () => import("./host-toml.js"),
	xml: () => import("./host-xml.js"),
	markdown: () => import("./host-markdown.js"),
	lua: () => import("./host-lua.js"),
	dart: () => import("./host-dart.js"),
	r: () => import("./host-r.js").then((n) => n.n),
	matlab: () => import("./host-matlab.js"),
	latex: () => import("./host-latex.js"),
	dockerfile: () => import("./host-dockerfile.js")
};
const scopes = {
	plain: [],
	keyword: [
		"keyword",
		"storage",
		"constant.language",
		"variable.language",
		"support.type.primitive"
	],
	control: [
		"keyword.control",
		"keyword.operator.new",
		"keyword.operator.expression",
		"storage.modifier.import"
	],
	string: ["string", "markup.inline.raw"],
	number: ["constant.numeric", "constant.other.color"],
	comment: ["comment", "punctuation.definition.comment"],
	function: [
		"entity.name.function",
		"support.function",
		"variable.function"
	],
	type: [
		"entity.name.type",
		"entity.name.class",
		"entity.other.inherited-class",
		"support.class",
		"support.type"
	],
	variable: ["variable", "meta.definition.variable"],
	property: [
		"variable.other.property",
		"meta.object-literal.key",
		"support.type.property-name",
		"entity.name.tag.yaml"
	],
	constant: [
		"variable.other.constant",
		"constant.other",
		"support.constant"
	],
	operator: ["keyword.operator"],
	tag: ["entity.name.tag", "punctuation.definition.tag"],
	attribute: ["entity.other.attribute-name"],
	regexp: ["string.regexp"],
	escape: ["constant.character.escape", "constant.other.character-class.regexp"]
};
const theme = "citer";
let core;
async function createCore() {
	const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import("./host-dist.js"), import("./host-dist2.js")]);
	return createHighlighterCore({
		engine: createJavaScriptRegexEngine({ forgiving: true }),
		themes: [{
			name: theme,
			type: "dark",
			fg: "#000000",
			bg: "#ffffff",
			settings: TOKEN_CLASSES.map((name, index) => ({
				scope: scopes[name],
				settings: { foreground: `#${index.toString(16).padStart(6, "0")}` }
			}))
		}]
	});
}
function runs(tokens, text) {
	if (tokens.map((token) => token.content).join("") !== text) return;
	const result = [];
	for (const token of tokens) {
		const type = Number.parseInt(token.color?.slice(1) ?? "0", 16);
		if (!Number.isInteger(type) || type < 0 || type >= TOKEN_CLASSES.length) return;
		if (result.at(-1) === type) result[result.length - 2] += token.content.length;
		else if (token.content) result.push(token.content.length, type);
	}
	return result.length ? result : void 0;
}
/** Never carry a removed line's grammar state into the new file, or guess across missing hunks. */
async function tokenize(highlighter, lang, rows, side) {
	let grammarState;
	for (let start = 0; start < rows.length;) {
		let end = start;
		while (end < rows.length && end - start < 200 && rows[end].text.length <= 2e3 && (end === start || rows[end][side] === rows[end - 1][side] + 1)) end++;
		if (start === end) {
			grammarState = void 0;
			start++;
			continue;
		}
		if (start && rows[start][side] !== rows[start - 1][side] + 1) grammarState = void 0;
		const source = rows.slice(start, end).map((row) => row.text).join("\n");
		const tokens = highlighter.codeToTokensBase(source, {
			lang,
			theme,
			grammarState
		});
		grammarState = highlighter.getLastGrammarState(tokens);
		for (let i = start; i < end; i++) {
			const row = rows[i];
			if (side === "new" || row.kind === "remove") row.tokens = runs(tokens[i - start] ?? [], row.text);
		}
		start = end;
		await setImmediate();
	}
}
parentPort?.on("message", async ({ lang, rows }) => {
	if (!Object.hasOwn(grammars, lang)) return parentPort?.postMessage("unsupported language");
	try {
		const highlighter = await (core ??= createCore());
		if (!highlighter.getLoadedLanguages().includes(lang)) await highlighter.loadLanguage(grammars[lang]());
		await tokenize(highlighter, lang, rows.filter((row) => row.kind !== "remove"), "new");
		const last = rows.findLastIndex((row) => row.kind === "remove");
		if (last >= 0) await tokenize(highlighter, lang, rows.slice(0, last + 1).filter((row) => row.kind !== "add"), "old");
		parentPort?.postMessage(rows.map((row) => row.tokens));
	} catch (_tokenizerUnavailable) {
		parentPort?.postMessage("tokenizer unavailable");
	}
});

//#endregion
export {  };
