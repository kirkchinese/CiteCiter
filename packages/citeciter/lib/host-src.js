import { z } from "zod";

//#region ../lecture-engine/src/version.ts
/** Engine identity pinned into tool-result meta. Bump the minor version when layout or timing output changes. */
const LECTURE_ENGINE_VERSION = "0.8.1";
const ENGINE_ID = `lecture-engine@${LECTURE_ENGINE_VERSION}`;

//#endregion
//#region ../lecture-engine/src/protocol/limits.ts
/** Protocol bounds. The model-visible tool schema states them in descriptions; the validator enforces them. */
const LIMITS = {
	beatsPerCall: 24,
	/** Actions and marks of one beat, counted after a mark of several targets has become one mark per target. */
	actionsPerBeat: 48,
	sayChars: 400,
	textChars: 600,
	texChars: 1e3,
	svgChars: 2e4,
	codeLines: 80,
	codeChars: 6e3,
	tableRows: 12,
	tableCols: 12,
	cellChars: 200,
	listItems: 20,
	itemChars: 300,
	labelChars: 80,
	titleChars: 120,
	chapterChars: 60,
	askChars: 300,
	explainChars: 400,
	hintChars: 200,
	choiceChars: 120,
	points: 200,
	pathChars: 4e3,
	expressionChars: 240,
	polygonVertices: 12,
	regions: 12,
	keep: 50,
	params: 12,
	argsBytes: 49152,
	maxDurMs: 1e4,
	beatMs: 6e4,
	sceneMs: 18e5,
	liveElements: 200,
	panels: 8,
	beatsPerScene: 120,
	scenes: 50,
	minFontSize: 24,
	maxFontSize: 120
};
/** Id pattern for model-chosen ids. Engine-generated ids start with `_` and cannot collide. */
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/u;

//#endregion
//#region ../lecture-engine/src/code/pins.ts
/** Internal wire shapes. None of these keys belong to the board tool the model sees. */
const line = z.int().positive();
const offset = z.int().nonnegative();
const file = z.string().min(1).max(64);
const path = z.string().min(1).max(4096);
const hunk = z.string().min(1).max(64).optional();
const side = z.enum(["old", "new"]);
const columns$1 = z.tuple([offset, offset]);
const row = z.strictObject({
	old: line.optional(),
	new: line.optional(),
	text: z.string().max(2e4),
	kind: z.enum([
		"add",
		"remove",
		"context"
	]),
	tokens: z.array(offset).max(8192).optional(),
	marks: z.array(columns$1).max(64).optional()
}).refine((r) => r.kind === "remove" ? r.old !== void 0 && r.new === void 0 : r.new !== void 0 && (r.kind !== "add" || r.old === void 0), "use old for removals, new for additions and new or both for context");
const sheetSchema = z.strictObject({
	file,
	path,
	hunk,
	lang: z.string().max(40),
	rows: z.array(row).min(1).max(120)
});
const look = z.strictObject({
	side,
	from: line,
	to: line,
	cols: columns$1.optional()
});
const shotSchema = z.strictObject({
	file,
	hunk,
	side,
	from: line,
	to: line,
	state: z.enum([
		"old",
		"diff",
		"new"
	]),
	look: look.optional(),
	note: z.string().max(300).optional(),
	sketch: z.literal(true).optional()
});
const codeSceneSchema = z.strictObject({
	kind: z.enum([
		"overview",
		"change",
		"effect"
	]),
	n: line.optional(),
	before: z.string().max(300).optional(),
	after: z.string().max(300).optional(),
	plan: z.array(z.string().max(LIMITS.titleChars)).max(LIMITS.scenes).optional(),
	reason: z.strictObject({
		text: z.string().max(2e3),
		seq: offset.optional(),
		quoted: z.boolean()
	}).optional(),
	effects: z.array(z.strictObject({
		file,
		path,
		line,
		name: z.string().max(200).optional(),
		verdict: z.enum(["ok", "check"]),
		text: z.string().max(300)
	})).max(50).optional()
});

//#endregion
//#region ../lecture-engine/src/protocol/schema.ts
/**
* Shape validation (layer 1) with zod: types, enums and bounds. Semantic checks (one content key, references, cues,
* content parsing, layout and timing) live in the validator. Beats are checked one at a time so a bad beat does not
* discard the accepted prefix.
*/
const id = z.string().regex(ID_PATTERN, "must be a letter followed by letters, digits, \"_\" or \"-\" (at most 32)");
const finite = z.number();
const vec2 = z.tuple([finite, finite]);
const color = z.enum([
	"chalk",
	"yellow",
	"pink",
	"blue",
	"green",
	"orange",
	"red",
	"dim"
]);
const coord = z.union([finite, z.string().min(1).max(LIMITS.expressionChars)]);
const targetObjectSchema = z.object({
	el: id.optional(),
	part: z.string().min(1).max(40).optional(),
	text: z.string().min(1).max(LIMITS.textChars).optional(),
	nth: z.number().int().min(1).max(50).optional(),
	uv: vec2.optional(),
	uvRect: z.tuple([
		finite,
		finite,
		finite,
		finite
	]).optional(),
	xy: vec2.optional(),
	x: finite.optional(),
	region: z.string().min(1).max(40).optional(),
	rect: z.tuple([
		finite,
		finite,
		finite,
		finite
	]).optional()
}).strict();
/**
* A bare `[x, y]`, the form models write most for arrow and line ends: a point on the board, or in the axes the element
* names with `frame`. It stays a point (`{"xy"}` without `el`), so the builder can tell which.
*/
const boardPoint = vec2.transform(([x, y]) => ({ xy: [x, y] }));
const targetSchema = z.union([
	z.string().min(1).max(80),
	targetObjectSchema,
	boardPoint
], { error: "a target is an element id, \"id#part\", a board point [x, y] (in axes units with \"frame\"), or an object such as {\"el\":\"axes\",\"xy\":[1,2]} or {\"rect\":[x,y,w,h]}" });
const placementShape = {
	in: z.string().min(1).max(40).optional(),
	cells: z.string().regex(/^[A-Pa-p][1-9](?::[A-Pa-p][1-9])?(?:@[1-8])?$/u, "cells look like \"B2:H4\" or \"B2:H4@2\"").optional(),
	pos: vec2.optional(),
	anchor: z.enum([
		"center",
		"top",
		"bottom",
		"left",
		"right",
		"topLeft",
		"topRight",
		"bottomLeft",
		"bottomRight"
	]).optional(),
	below: id.optional(),
	above: id.optional(),
	rightOf: id.optional(),
	leftOf: id.optional(),
	near: targetSchema.optional(),
	dir: z.enum([
		"n",
		"ne",
		"e",
		"se",
		"s",
		"sw",
		"w",
		"nw"
	]).optional(),
	gap: z.number().min(0).max(400).optional(),
	align: z.enum([
		"start",
		"center",
		"end"
	]).optional(),
	w: z.number().min(8).max(12800).optional(),
	h: z.number().min(8).max(900).optional()
};
const placementSchema = z.object(placementShape).strict();
const axisSchema = z.object({
	range: z.tuple([finite, finite]),
	step: z.number().positive().optional(),
	label: z.string().max(LIMITS.labelChars).optional(),
	hidden: z.boolean().optional()
}).strict();
const geoSchema = z.union([
	z.object({ point: z.tuple([coord, coord]) }).strict(),
	z.object({ segment: z.tuple([id, id]) }).strict(),
	z.object({ line: z.tuple([id, id]) }).strict(),
	z.object({ ray: z.tuple([id, id]) }).strict(),
	z.object({ polygon: z.array(id).min(3).max(LIMITS.polygonVertices) }).strict(),
	z.object({ circle: z.object({
		center: id,
		through: id.optional(),
		r: z.number().positive().optional()
	}).strict() }).strict(),
	z.object({ midpoint: z.tuple([id, id]) }).strict(),
	z.object({
		intersect: z.tuple([z.string().min(1).max(80), z.string().min(1).max(80)]),
		pick: z.union([z.literal(0), z.literal(1)]).optional()
	}).strict(),
	z.object({ perpendicular: z.object({
		through: id,
		to: z.string().min(1).max(80)
	}).strict() }).strict(),
	z.object({ parallel: z.object({
		through: id,
		to: z.string().min(1).max(80)
	}).strict() }).strict(),
	z.object({ foot: z.object({
		from: id,
		to: z.string().min(1).max(80)
	}).strict() }).strict(),
	z.object({
		angle: z.tuple([
			id,
			id,
			id
		]),
		right: z.boolean().optional(),
		value: z.boolean().optional()
	}).strict(),
	z.object({
		on: z.string().min(1).max(80),
		t: coord
	}).strict()
], { error: "geo must be exactly one construction such as {\"point\":[x,y]}, {\"segment\":[\"A\",\"B\"]} or {\"polygon\":[\"A\",\"B\",\"C\"]}" });
const elementSchema = z.object({
	id: id.optional(),
	text: z.string().min(1).max(LIMITS.textChars).optional(),
	math: z.string().min(1).max(LIMITS.texChars).optional(),
	list: z.array(z.string().min(1).max(LIMITS.itemChars)).min(1).max(LIMITS.listItems).optional(),
	ordered: z.boolean().optional(),
	code: z.string().min(1).max(LIMITS.codeChars).optional(),
	lang: z.string().max(20).optional(),
	table: z.array(z.array(z.string().max(LIMITS.cellChars)).min(1).max(LIMITS.tableCols, `a table row has at most ${LIMITS.tableCols} cells`)).min(1).max(LIMITS.tableRows, `a table has at most ${LIMITS.tableRows} rows`).optional(),
	header: z.boolean().optional(),
	shape: z.enum([
		"line",
		"arrow",
		"doubleArrow",
		"rect",
		"circle",
		"ellipse",
		"polygon",
		"polyline",
		"path",
		"brace",
		"dot"
	]).optional(),
	points: z.array(vec2).min(1).max(LIMITS.points).optional(),
	d: z.string().min(1).max(LIMITS.pathChars).optional(),
	r: z.number().positive().max(2e3).optional(),
	from: targetSchema.optional(),
	to: targetSchema.optional(),
	label: z.string().min(1).max(LIMITS.labelChars).optional(),
	axes: z.object({
		x: axisSchema,
		y: axisSchema,
		grid: z.boolean().optional(),
		equal: z.boolean().optional(),
		hidden: z.boolean().optional()
	}).strict().optional(),
	plot: z.string().min(1).max(LIMITS.expressionChars).optional(),
	param: z.object({
		x: z.string().min(1).max(LIMITS.expressionChars),
		y: z.string().min(1).max(LIMITS.expressionChars),
		t: z.tuple([finite, finite])
	}).strict().optional(),
	domain: z.tuple([finite, finite]).optional(),
	geo: geoSchema.optional(),
	frame: id.optional(),
	svg: z.string().min(1).max(LIMITS.svgChars).optional(),
	image: z.union([z.object({ asset: z.string().min(1).max(200) }).strict(), z.object({ citation: z.string().min(1).max(200) }).strict()]).optional(),
	fit: z.enum(["contain", "cover"]).optional(),
	group: z.array(id).min(1).max(50).optional(),
	...placementShape,
	color: color.optional(),
	size: z.union([z.enum([
		"xs",
		"s",
		"m",
		"l",
		"xl"
	]), z.number().min(LIMITS.minFontSize).max(LIMITS.maxFontSize)]).optional(),
	font: z.enum([
		"hand",
		"print",
		"mono"
	]).optional(),
	stroke: z.enum([
		"thin",
		"normal",
		"bold"
	]).optional(),
	dash: z.boolean().optional(),
	fill: z.union([color, z.literal("none")]).optional()
}).strict();
const actionSchema = z.object({
	op: z.enum([
		"write",
		"draw",
		"show",
		"mark",
		"arrow",
		"point",
		"focus",
		"move",
		"morph",
		"erase",
		"camera",
		"set",
		"trace",
		"wait"
	]),
	el: elementSchema.optional(),
	target: targetSchema.optional(),
	targets: z.union([z.array(targetSchema).min(1).max(50), z.string().min(1).max(60)]).optional(),
	as: z.enum([
		"underline",
		"circle",
		"box",
		"highlight",
		"strike",
		"check",
		"cross",
		"brace"
	]).optional(),
	from: targetSchema.optional(),
	to: targetSchema.optional(),
	bend: z.number().min(-1).max(1).optional(),
	place: placementSchema.optional(),
	into: z.string().min(1).max(LIMITS.texChars).optional(),
	along: z.string().min(1).max(80).optional(),
	param: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,15}$/u, "parameter names are letters and digits").optional(),
	value: finite.optional(),
	zoom: z.number().min(.5).max(4).optional(),
	tap: z.boolean().optional(),
	ms: z.number().int().min(0).max(LIMITS.maxDurMs).optional(),
	id: id.optional(),
	label: z.string().min(1).max(LIMITS.labelChars).optional(),
	color: color.optional(),
	at: z.union([z.number().int().min(0).max(99), z.string().min(1).max(32)]).optional(),
	with: z.boolean().optional(),
	speed: z.enum([
		"instant",
		"fast",
		"normal",
		"slow"
	]).optional(),
	dur: z.number().int().min(0).max(LIMITS.maxDurMs).optional()
}).strict();
const checkSchema = z.object({
	ask: z.string().min(1).max(LIMITS.askChars),
	choices: z.array(z.string().min(1).max(LIMITS.choiceChars)).min(2).max(5).optional(),
	answer: z.number().int().min(0).max(4).optional(),
	explain: z.string().min(1).max(LIMITS.explainChars).optional(),
	hint: z.string().min(1).max(LIMITS.hintChars).optional()
}).strict();
/** Label series a model writes into choices itself; the card letters its choices already. */
const LABELS = [
	"ABCDE",
	"abcde",
	"12345",
	"ＡＢＣＤＥ",
	"①②③④⑤"
].map((series) => [...series]);
const OPEN = "(（[【";
const CLOSE = ")）]】";
const AFTER = ".．、)）:：";
/** The choice without its own leading `mark` ("A. ", "A、", "(A)", "1)", "①"), or null when it has none. */
function unlabelled(choice, mark, circled) {
	let rest = choice.trimStart();
	if (OPEN.includes(rest[0] ?? "") && rest.slice(1).trimStart().startsWith(mark)) {
		rest = rest.slice(1).trimStart().slice(mark.length).trimStart();
		if (!CLOSE.includes(rest[0] ?? "")) return null;
		rest = rest.slice(1);
	} else if (rest.startsWith(mark)) {
		rest = rest.slice(mark.length).trimStart();
		if (AFTER.includes(rest[0] ?? "") && !((rest[0] === "." || rest[0] === "．") && /[\p{Nd}\p{Script=Latin}]/u.test(rest[1] ?? ""))) rest = rest.slice(1);
		else if (!circled) return null;
	} else return null;
	rest = rest.trim();
	return rest === "" ? null : rest;
}
/** The choices without one complete series of own labels, or null when they have none. */
function stripLabels(choices) {
	for (const marks of LABELS) {
		if (choices.length > marks.length) continue;
		const out = choices.map((choice, i) => unlabelled(choice, marks[i], marks[0] === "①"));
		if (out.every((choice) => choice !== null) && new Set(out).size === new Set(choices).size) return out;
	}
	return null;
}
/**
* Choices that letter or number themselves in order ("A. …", "B. …") lose those labels, so the card, the answer
* summary and the message to the model show each letter once. A choice that merely starts with a letter ("A 股")
* keeps it, because only a complete series in order counts. Choices labelled twice ("A. 1. …") keep both: the host
* and the client both parse a spec, and a second pass must change nothing.
*/
function unlabelChoices(choices) {
	const once = stripLabels(choices);
	return once !== null && stripLabels(once) === null ? once : [...choices];
}
const beatSchema = z.object({
	id: id.optional(),
	say: z.string().max(LIMITS.sayChars).optional(),
	do: z.array(actionSchema).max(LIMITS.actionsPerBeat, `at most ${LIMITS.actionsPerBeat} actions and marks per beat; split it into two beats`).optional(),
	pause: z.number().int().min(0).max(LIMITS.maxDurMs).optional(),
	then: z.union([z.enum(["go", "wait"]), z.object({ check: checkSchema }).strict()]).optional(),
	chapter: z.string().min(1).max(LIMITS.chapterChars).optional()
}).strict();
const sceneSchema = z.object({
	title: z.string().min(1).max(LIMITS.titleChars),
	layout: z.enum([
		"full",
		"title-main",
		"title-2col",
		"title-main-side",
		"grid-2x2"
	]).optional(),
	regions: z.array(z.object({
		id,
		cells: z.string().regex(/^[A-Pa-p][1-9](?::[A-Pa-p][1-9])?$/u, "cells look like \"B2:H4\"")
	}).strict()).max(LIMITS.regions).optional(),
	keep: z.array(id).max(LIMITS.keep).optional(),
	params: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,15}$/u), finite).optional()
}).strict();
const compiledElement = elementSchema.extend({ sheet: sheetSchema.optional() });
const compiledAction = actionSchema.extend({ el: compiledElement.optional() });
const compiledBeat = beatSchema.extend({
	code: shotSchema.optional(),
	do: z.array(compiledAction).max(LIMITS.actionsPerBeat).optional()
});
const compiledScene = sceneSchema.extend({ code: codeSceneSchema.optional() });
const compiledArgsSchema = z.strictObject({
	scene: compiledScene.optional(),
	replaceFrom: id.optional(),
	beats: z.array(compiledBeat).max(LIMITS.beatsPerCall)
});
const inspectArgsSchema = z.object({
	at: z.array(z.string().min(1).max(40)).max(4).optional(),
	images: z.boolean().optional()
}).strict();
function formatPath(prefix, path) {
	let out = prefix;
	for (const key of path) out += typeof key === "number" ? `[${key}]` : `${out === "" ? "" : "."}${String(key)}`;
	return out;
}
/**
* The first problem of a failed parse. Given the schema and the value it parsed, the message names what the object at
* fault takes (its keys, the values of the field, or the form a value must have), so no one has to look it up.
*/
function firstIssue(prefix, error, schema, value) {
	const first = error.issues[0];
	if (first === void 0) return {
		path: prefix,
		message: "invalid value"
	};
	const issue = schema === void 0 ? first : deepest(first);
	return {
		path: formatPath(prefix, issue.path),
		message: schema === void 0 ? issue.message : described(issue, schema, value)
	};
}
/**
* The problem inside the one branch of a union that the value took (the object of a `{"check": {…}}`), so the message
* names the key at fault instead of every form the union has; a union with its own message keeps it.
*/
function deepest(issue) {
	if (issue.code !== "invalid_union" || issue.message !== "Invalid input") return issue;
	for (const branch of issue.errors) {
		const first = branch[0];
		if (first === void 0 || first.path.length === 0 && (first.code === "invalid_type" || first.code === "invalid_value")) continue;
		const inner = branch.find((i) => i.code === "unrecognized_keys") ?? first;
		return deepest({
			...inner,
			path: [...issue.path, ...inner.path]
		});
	}
	return issue;
}
/** Keys the format hides from the model: images come only with a conversation's own pictures. */
const HIDDEN_KEYS = /* @__PURE__ */ new Set([
	"image",
	"fit",
	"uv",
	"uvRect"
]);
const defOf = (schema) => schema._zod.def;
/** The schema without its optional, default and transform wrappers. */
function bare(schema) {
	let s = schema;
	for (let d = defOf(s);; d = defOf(s)) if ((d.type === "optional" || d.type === "nullable" || d.type === "default" || d.type === "readonly") && d.innerType !== void 0) s = d.innerType;
	else if (d.type === "pipe" && d.in !== void 0) s = d.in;
	else return s;
}
/** The schema of the value at `path`; in a union, the branch that has the key. */
function schemaAt(root, path) {
	let s = bare(root);
	for (const key of path) {
		if (s === void 0) return void 0;
		let d = defOf(s);
		if (d.type === "union") {
			const branch = d.options?.map(bare).find((o) => typeof key === "number" ? defOf(o).type === "array" : defOf(o).shape?.[String(key)] !== void 0);
			if (branch === void 0) return void 0;
			d = defOf(branch);
		}
		const next = d.type === "object" ? d.shape?.[String(key)] : d.type === "array" ? d.element : d.type === "tuple" && typeof key === "number" ? d.items?.[key] : void 0;
		s = next === void 0 ? void 0 : bare(next);
	}
	return s;
}
/** The keys an object schema takes, as the model sees them; of a union, those of its objects. */
function keysOf(schema) {
	const d = defOf(bare(schema));
	if (d.type === "union") return [...new Set((d.options ?? []).flatMap(keysOf))];
	return d.type === "object" ? Object.keys(d.shape ?? {}).filter((key) => !HIDDEN_KEYS.has(key)) : [];
}
/** A short picture of what a schema takes: `{ask, choices}`, `"go" | "wait"`, `[x, y]`, `a number`. */
function formOf(schema) {
	const d = defOf(bare(schema));
	switch (d.type) {
		case "object": return `{${keysOf(schema).join(", ")}}`;
		case "enum": return Object.values(d.entries ?? {}).map((v) => JSON.stringify(v)).join(" | ");
		case "literal": return (d.values ?? []).map((v) => JSON.stringify(v)).join(" | ");
		case "tuple": {
			const items = d.items ?? [];
			if (items.every((item) => defOf(bare(item)).type === "number")) return items.length === 2 ? "[x, y]" : items.length === 4 ? "[x, y, w, h]" : `[${items.length} numbers]`;
			return `[${items.map(formOf).join(", ")}]`;
		}
		case "array": return d.element === void 0 ? "a list" : `a list of ${formOf(d.element)}`;
		case "union": return (d.options ?? []).map(formOf).join(" or ");
		case "string": return "text";
		case "number": {
			const checks = (d.checks ?? []).map((c) => c._zod.def);
			const kind = checks.some((c) => c.format === "safeint" || c.format === "int32") ? "a whole number" : "a number";
			const min = checks.find((c) => c.check === "greater_than");
			const max = checks.find((c) => c.check === "less_than");
			if (min !== void 0 && max !== void 0 && min.inclusive === true && max.inclusive === true) return `${kind} from ${String(min.value)} to ${String(max.value)}`;
			if (min !== void 0) return `${kind} ${min.inclusive === true ? "of at least" : "above"} ${String(min.value)}`;
			if (max !== void 0) return `${kind} ${max.inclusive === true ? "up to" : "below"} ${String(max.value)}`;
			return kind;
		}
		case "boolean": return "true or false";
		default: return d.type;
	}
}
/** The value at `path` inside `value`. */
function valueAt(value, path) {
	let v = value;
	for (const key of path) v = v !== null && typeof v === "object" ? v[key] : void 0;
	return v;
}
/** A value as a message names it: the value itself when it is short, else its kind. */
function shown(value) {
	const text = JSON.stringify(value);
	if (text !== void 0 && text.length <= 40) return text;
	return Array.isArray(value) ? "a list" : value === null ? "null" : typeof value === "object" ? "an object" : typeof value;
}
/** Keys that are content of their own: written as a shape they are the element's kind, not a shape. */
const OWN_KINDS = "axes, plot, param, geo, svg, text, math, list, code and table";
/** A zod issue said with what the object at fault takes. */
function described(issue, schema, value) {
	const at = schemaAt(schema, issue.path);
	switch (issue.code) {
		case "unrecognized_keys": {
			const keys = at === void 0 ? [] : keysOf(at);
			const candidates = keys.length === 0 ? void 0 : keys.includes("el") ? [...keys, ...ELEMENT_KEYS] : keys;
			const suggestion = issue.keys[0] === void 0 ? void 0 : nearest(issue.keys[0], void 0, candidates);
			return `${issue.message}${suggestion === void 0 ? "" : `; did you mean ${suggestion}?`}${keys.length === 0 ? "" : `; this object takes ${keys.join(", ")}`}`;
		}
		case "invalid_value": {
			const field = issue.path.at(-1);
			const values = issue.values.map((v) => String(v)).join(", ");
			const given = valueAt(value, issue.path);
			if (given === void 0) return `missing; give one of ${values}`;
			const square = field === "shape" && typeof given === "string" && given.toLowerCase() === "square" ? "; a square is a rect with w or h" : "";
			return `${shown(given)} is not one of ${values}${field === "shape" ? `; ${OWN_KINDS} are keys of their own, beside id` : ""}${square}`;
		}
		case "invalid_union": return issue.message === "Invalid input" && at !== void 0 ? `expected ${formOf(at)}, not ${shown(valueAt(value, issue.path))}` : issue.message;
		case "invalid_type":
			if (at === void 0) return issue.message;
			return valueAt(value, issue.path) === void 0 ? `missing; give ${formOf(at)}` : `expected ${formOf(at)}, not ${shown(valueAt(value, issue.path))}`;
		case "too_big":
		case "too_small": return at !== void 0 && defOf(bare(at)).type === "tuple" ? `expected ${formOf(at)}, not ${shown(valueAt(value, issue.path))}` : issue.message;
		default: return issue.message;
	}
}
const ELEMENT_KEYS = new Set(Object.keys(elementSchema.shape));
const ACTION_KEYS = new Set(Object.keys(actionSchema.shape));
const PLACEMENT_KEYS = new Set(Object.keys(placementShape));
/** Keys that keep their action meaning on every op. */
const ACTION_TIMING = /* @__PURE__ */ new Set([
	"op",
	"el",
	"place",
	"at",
	"with",
	"speed",
	"dur"
]);
/** Ops that act on one target, and ops that act on a list. */
const SINGLE_TARGET = /* @__PURE__ */ new Set([
	"mark",
	"point",
	"move",
	"morph",
	"camera",
	"trace"
]);
const MANY_TARGETS = /* @__PURE__ */ new Set(["focus", "erase"]);
const plainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Alignment words models use for the board's `start`/`center`/`end`. */
const ALIGN = {
	left: "start",
	right: "end",
	middle: "center",
	top: "start",
	bottom: "end"
};
/** Direction words models use for the board's compass points. */
const DIRECTION = {
	right: "e",
	left: "w",
	up: "n",
	above: "n",
	top: "n",
	down: "s",
	below: "s",
	bottom: "s",
	"top-right": "ne",
	"bottom-right": "se",
	"bottom-left": "sw",
	"top-left": "nw"
};
const ALIGNS = /* @__PURE__ */ new Set([
	"start",
	"center",
	"end"
]);
const DIRS = /* @__PURE__ */ new Set([
	"n",
	"ne",
	"e",
	"se",
	"s",
	"sw",
	"w",
	"nw"
]);
const ANCHORS = /* @__PURE__ */ new Set([
	"center",
	"top",
	"bottom",
	"left",
	"right",
	"topLeft",
	"topRight",
	"bottomLeft",
	"bottomRight"
]);
/** Words for a side of a box, as models write them: "top-left", "upper left", "middle", "end", "NE". */
const SIDE_WORDS = {
	top: "top",
	upper: "top",
	up: "top",
	above: "top",
	north: "top",
	n: "top",
	bottom: "bottom",
	lower: "bottom",
	down: "bottom",
	below: "bottom",
	south: "bottom",
	s: "bottom",
	left: "left",
	west: "left",
	w: "left",
	start: "left",
	right: "right",
	east: "right",
	e: "right",
	end: "right",
	center: "mid",
	centre: "mid",
	middle: "mid",
	mid: "mid",
	centered: "mid",
	centred: "mid"
};
/** The vertical and horizontal side a placement word names, or null when it names none or two opposite ones. */
function sidesOf(word) {
	const compass = /^(n|s)?(e|w)?$/u.exec(word.toLowerCase());
	const parts = compass !== null && word.length > 0 ? [compass[1], compass[2]].filter((p) => p !== void 0) : word.replace(/([a-z])([A-Z])/gu, "$1 $2").toLowerCase().match(/top|upper|bottom|lower|left|right|center|centre|middle|mid|north|south|east|west|above|below|start|end|up|down|[a-z]+/gu) ?? [];
	let v;
	let h;
	for (const part of parts) {
		const side = Object.hasOwn(SIDE_WORDS, part) ? SIDE_WORDS[part] : void 0;
		if (side === void 0) return null;
		if (side === "top" || side === "bottom") {
			if (v !== void 0 && v !== side) return null;
			v = side;
		} else if (side === "left" || side === "right") {
			if (h !== void 0 && h !== side) return null;
			h = side;
		}
	}
	return parts.length === 0 ? null : {
		...v === void 0 ? {} : { v },
		...h === void 0 ? {} : { h }
	};
}
/** A placement word in the form the board takes, or undefined when it means nothing certain there. */
function placeWord(key, word) {
	if (key === "align" && Object.hasOwn(ALIGN, word)) return ALIGN[word];
	if (key === "dir" && Object.hasOwn(DIRECTION, word)) return DIRECTION[word];
	const going = word.trim().toLowerCase().match(/above|below|up(?!per)|down/gu);
	if (going !== null && key !== "dir") {
		if (key === "align" || word.trim().toLowerCase() !== going[0]) return void 0;
		return going[0] === "above" || going[0] === "up" ? "bottom" : "top";
	}
	const sides = sidesOf(word);
	if (sides === null) return void 0;
	const { v, h } = sides;
	if (key === "anchor") return v !== void 0 && h !== void 0 ? `${v}${h === "left" ? "Left" : "Right"}` : v ?? h ?? "center";
	if (key === "dir") return v === void 0 && h === void 0 ? void 0 : `${v === void 0 ? "" : v === "top" ? "n" : "s"}${h === void 0 ? "" : h === "left" ? "w" : "e"}`;
	if (v !== void 0 && h !== void 0) return void 0;
	return h === "left" || v === "top" ? "start" : h === "right" || v === "bottom" ? "end" : "center";
}
const SHAPES = new Set(elementSchema.shape.shape.unwrap().options);
/** Shape names models use for the board's own, by their letters only ("double-arrow", "Rectangle"). */
const SHAPE_WORDS = {
	...Object.fromEntries([...SHAPES].map((shape) => [shape.toLowerCase(), shape])),
	rectangle: "rect",
	box: "rect",
	oval: "ellipse",
	point: "dot",
	segment: "line",
	vector: "arrow",
	triangle: "polygon"
};
/** Content keys other than shape, by the names models give them as a shape. */
const OTHER_CONTENT = {
	text: "text",
	math: "math",
	list: "list",
	code: "code",
	table: "table",
	axes: "axes",
	axis: "axes",
	plot: "plot",
	param: "param",
	geo: "geo",
	svg: "svg"
};
/**
* An element or placement with the words models use mapped to the board's: alignment, direction and anchor words
* ("middle", "top-left", "end"), and a shape name of another spelling; a shape that names the element's other content
* key (`"shape": "axes"` beside `axes`) says nothing that key does not, so it goes.
* @returns the value itself when nothing changed.
*/
function wordsNormalized(value) {
	const out = {};
	const legal = {
		align: ALIGNS,
		dir: DIRS,
		anchor: ANCHORS
	};
	for (const key of [
		"align",
		"dir",
		"anchor"
	]) {
		const word = value[key];
		if (typeof word !== "string" || legal[key].has(word)) continue;
		const mapped = placeWord(key, word);
		if (mapped !== void 0) out[key] = mapped;
	}
	const shape = value["shape"];
	let dropShape = false;
	if (typeof shape === "string" && !SHAPES.has(shape)) {
		const word = shape.toLowerCase().replace(/[\s_-]+/gu, "");
		const other = Object.hasOwn(OTHER_CONTENT, word) ? OTHER_CONTENT[word] : void 0;
		const named = Object.hasOwn(SHAPE_WORDS, word) ? SHAPE_WORDS[word] : void 0;
		if (other !== void 0 && value[other] !== void 0) dropShape = true;
		else if (named !== void 0 && !Object.values(OTHER_CONTENT).some((key) => value[key] !== void 0)) out["shape"] = named;
		else if (word === "square" && [
			"points",
			"from",
			"to",
			"d"
		].every((key) => value[key] === void 0) && [value["w"], value["h"]].some((side) => typeof side === "number")) {
			const side = Math.min(900, ...[value["w"], value["h"]].filter((s) => typeof s === "number"));
			Object.assign(out, {
				shape: "rect",
				w: side,
				h: side
			});
		}
	}
	if (!dropShape && Object.keys(out).length === 0) return value;
	const next = {
		...value,
		...out
	};
	if (dropShape) delete next["shape"];
	return next;
}
/** Keys of an action's timing that models also write inside its element or placement. */
const TIMING_KEYS = [
	"at",
	"with",
	"speed",
	"dur"
];
/** Content keys written as the op: `{"op": "list", "list": [...]}` is a write. */
const CONTENT_OPS = {
	text: "write",
	math: "write",
	list: "write",
	code: "write",
	table: "write",
	shape: "draw",
	axes: "draw",
	plot: "draw",
	geo: "draw",
	svg: "draw"
};
/** Whether a size field would be refused: anything but a number within the placement bounds. */
const outOfBounds = (key, value) => typeof value !== "number" || value < 8 || value > (key === "w" ? 12800 : 900);
/**
* An element with what says nothing taken out, so it cannot cost the beat: an empty label is no label, a lone [x, y]
* is the one point of `points`, and a w or h the element does not use (a shape drawn from its points other than a
* circle or ellipse, a plot, a geo construction) goes when it would be refused.
* @returns the value itself when nothing changed.
*/
function elementCleaned(value) {
	const out = { ...value };
	let changed = false;
	if (typeof out["label"] === "string" && out["label"].trim() === "") {
		delete out["label"];
		changed = true;
	}
	const points = out["points"];
	if (Array.isArray(points) && points.length === 2 && points.every((p) => typeof p === "number")) {
		out["points"] = [points];
		changed = true;
	}
	const shape = out["shape"];
	if (typeof shape === "string" && shape !== "circle" && shape !== "ellipse" && (out["points"] !== void 0 || out["from"] !== void 0 || out["d"] !== void 0) || out["plot"] !== void 0 || out["param"] !== void 0 || out["geo"] !== void 0) {
		for (const key of ["w", "h"]) if (out[key] !== void 0 && outOfBounds(key, out[key])) {
			delete out[key];
			changed = true;
		}
	}
	return changed ? out : value;
}
/** An element as models write it, with its words and the parts that say nothing normalized ({@link wordsNormalized}). */
const elementNormalized = (value) => elementCleaned(wordsNormalized(value));
/** What of an element with axes and a plot belongs to the plot; everything else is the axes'. */
const PLOT_PART = /* @__PURE__ */ new Set([
	"plot",
	"param",
	"domain",
	"color",
	"stroke",
	"dash",
	"fill",
	"label"
]);
/** The id a curve split from its axes gets: the axes' id and "-plot", within the 32 characters of an id. */
const plotIdOf = (axes) => `${axes.slice(0, 27)}-plot`;
/**
* Axes and their curve written as one element with an id (`{"id":"g","axes":{…},"plot":"2*x"}`) are the axes, then
* the plot in their frame: the axes keep the id, the placement, the cue and the duration; the plot takes the curve and
* its style and the id `<id>-plot`, which the warning names so the model can point at it.
* @returns the actions it stands for.
*/
function splitGraph(action, warnings) {
	if (!plainObject(action) || action["op"] !== "write" && action["op"] !== "draw" && action["op"] !== "show") return [action];
	const el = action["el"];
	if (!plainObject(el) || el["axes"] === void 0 || el["plot"] === void 0 && el["param"] === void 0 || typeof el["id"] !== "string" || el["frame"] !== void 0) return [action];
	if ([
		"text",
		"math",
		"list",
		"code",
		"table",
		"shape",
		"geo",
		"svg",
		"image",
		"group"
	].some((key) => el[key] !== void 0)) return [action];
	const id = plotIdOf(el["id"]);
	const axes = Object.fromEntries(Object.entries(el).filter(([key]) => !PLOT_PART.has(key)));
	const plot = {
		id,
		...Object.fromEntries(Object.entries(el).filter(([key]) => PLOT_PART.has(key))),
		frame: el["id"]
	};
	const { at: _cue, with: _with, dur: _dur, ...later } = action;
	warnings.push(`${el["id"]}: axes and their plot are two elements; the curve is "${id}", drawn in the frame of "${el["id"]}"`);
	return [{
		...action,
		el: axes
	}, {
		...later,
		op: "draw",
		el: plot
	}];
}
/**
* Models often write element keys beside `el` (`{"op":"write","el":{…},"pos":[x,y],"size":"l"}`) or a move's target
* placement on the action itself. Each has one meaning, so the keys are moved where they belong before validation. A
* key given in both places with the same value says it once; with two values it stays, and fails validation if the
* action does not take it.
* @param action - one raw action.
* @returns the action, normalized when anything moved.
*/
function normalizeAction(action) {
	if (!plainObject(action)) return action;
	const op = action["op"];
	if (typeof action["bend"] === "number" && Math.abs(action["bend"]) > 1) return normalizeAction({
		...action,
		bend: Math.sign(action["bend"])
	});
	if (typeof action["label"] === "string" && action["label"].trim() === "") {
		const { label: _empty, ...rest } = action;
		return normalizeAction(rest);
	}
	const cue = action["at"];
	if (typeof cue === "string") {
		const name = cue.trim().replace(/^\[\[\s*(.*?)\s*\]\]$/u, "$1");
		if (name !== cue && name !== "") return normalizeAction({
			...action,
			at: name
		});
	}
	if (typeof op === "string" && Object.hasOwn(CONTENT_OPS, op)) {
		const el = action["el"];
		if (action[op] !== void 0 || plainObject(el) && el[op] !== void 0) return normalizeAction({
			...action,
			op: CONTENT_OPS[op]
		});
	}
	if (SINGLE_TARGET.has(op) && action["target"] === void 0 && action["targets"] !== void 0) {
		const targets = action["targets"];
		const one = Array.isArray(targets) && targets.length === 1 ? targets[0] : typeof targets === "string" && targets !== "all" && !targets.startsWith("region:") ? targets : void 0;
		if (one !== void 0) {
			const { targets: _list, ...rest } = action;
			return normalizeAction({
				...rest,
				target: one
			});
		}
	}
	if (MANY_TARGETS.has(op) && action["targets"] === void 0 && action["target"] !== void 0) {
		const { target, ...rest } = action;
		return {
			...rest,
			targets: [target]
		};
	}
	const list = action["targets"];
	if (MANY_TARGETS.has(op) && typeof list === "string" && list !== "all" && list !== "off" && !list.startsWith("region:")) return {
		...action,
		targets: [list]
	};
	const creates = op === "write" || op === "draw" || op === "show";
	if (!creates && op !== "move") return action;
	const into = creates ? "el" : "place";
	const nested = action[into];
	if (nested !== void 0 && !plainObject(nested)) return action;
	const timing = nested === void 0 ? [] : TIMING_KEYS.filter((key) => Object.hasOwn(nested, key) && !Object.hasOwn(action, key));
	if (nested !== void 0 && timing.length > 0) {
		const inner = Object.fromEntries(Object.entries(nested).filter(([key]) => !timing.includes(key)));
		return normalizeAction({
			...action,
			...Object.fromEntries(timing.map((key) => [key, nested[key]])),
			[into]: inner
		});
	}
	const normalize = creates ? elementNormalized : wordsNormalized;
	if (nested !== void 0 && normalize(nested) !== nested) return normalizeAction({
		...action,
		[into]: normalize(nested)
	});
	const allowed = creates ? ELEMENT_KEYS : PLACEMENT_KEYS;
	const target = { ...nested };
	const rest = {};
	let moved = false;
	for (const [key, value] of Object.entries(action)) if (creates && key === "place" && plainObject(value) && Object.keys(value).every((k) => PLACEMENT_KEYS.has(k) && !Object.hasOwn(target, k))) {
		Object.assign(target, value);
		moved = true;
	} else if (Object.hasOwn(target, key) && !ACTION_KEYS.has(key) && JSON.stringify(target[key]) === JSON.stringify(value)) moved = true;
	else if (ACTION_TIMING.has(key) || !allowed.has(key) || Object.hasOwn(target, key)) rest[key] = value;
	else {
		target[key] = value;
		moved = true;
	}
	return moved ? {
		...rest,
		[into]: normalize(target)
	} : action;
}
/**
* A mark of several targets (`{"op":"mark","targets":["a","b"],"as":"cross"}`, crossing out half an array) becomes one
* mark per target, the first at the action's time and the rest together with it.
* @param action - one raw action.
* @returns the actions it stands for.
*/
function expandMarks(action) {
	if (!plainObject(action) || action["op"] !== "mark" || action["target"] !== void 0 || !Array.isArray(action["targets"]) || action["targets"].length < 2) return [action];
	const { targets, ...rest } = action;
	return targets.slice(0, MARKS_PER_ACTION).map((target, i) => {
		if (i === 0) return {
			...rest,
			target
		};
		const { at: _cue, ...later } = rest;
		return {
			...later,
			target,
			with: true
		};
	});
}
/** Most marks one multi-target mark expands into. */
const MARKS_PER_ACTION = 24;
const STYLE_KEYS = /* @__PURE__ */ new Set([
	"color",
	"fill",
	"font",
	"size",
	"stroke",
	"dash",
	"emphasis",
	"bold",
	"italic",
	"opacity",
	"style"
]);
const LEGAL_KEYS = [.../* @__PURE__ */ new Set([
	...ELEMENT_KEYS,
	...Object.keys(actionSchema.shape),
	"answer",
	"choices",
	"position",
	...STYLE_KEYS
])];
/** Suggest a close key, but never apply a spelling correction to authored content. */
function nearest(key, value, candidates = LEGAL_KEYS) {
	if (key.length < 3 || key.length > 16) return void 0;
	const source = key.toLowerCase();
	let best;
	let score = key.length < 5 ? 2 : 3;
	for (const candidate of candidates) {
		if (Math.abs(key.length - candidate.length) > score) continue;
		let row = Array.from({ length: key.length + 1 }, (_, i) => i);
		for (const ch of candidate.toLowerCase()) {
			const next = [row[0] + 1];
			for (let i = 0; i < key.length; i++) next.push(Math.min(next[i] + 1, row[i + 1] + 1, row[i] + Number(ch !== source[i])));
			row = next;
		}
		const distance = row[key.length];
		const fitsStyle = distance === score && best !== void 0 && value !== void 0 && STYLE_KEYS.has(candidate) && elementSchema.shape[candidate]?.safeParse(value).success;
		if (distance < score || fitsStyle) {
			score = distance;
			best = candidate;
		}
	}
	return best;
}
/** Cosmetic mistakes cannot cost the rest of a lecture. Unknown semantic and placement fields remain strict. */
function styles(value, schema, warnings) {
	if (!plainObject(value) || Object.keys(value).length > 64) return value;
	const out = { ...value };
	for (const [key, field] of Object.entries(value)) {
		const known = Object.hasOwn(schema.shape, key);
		if (known && !STYLE_KEYS.has(key)) continue;
		const match = known || STYLE_KEYS.has(key) ? key : nearest(key, field);
		if (match === void 0 || !STYLE_KEYS.has(match)) continue;
		if (known && schema.shape[key].safeParse(field).success) continue;
		delete out[key];
		if (schema === elementSchema && key === "stroke" && (field === "dash" || field === "dashed") && out["dash"] === void 0) {
			out["dash"] = true;
			warnings.push(`stroke:${field} interpreted as dash:true`);
		} else {
			const field = elementSchema.shape[match];
			const suggestion = field !== void 0 ? `${match}: ${formOf(field)}` : match === "emphasis" || match === "bold" ? "**bold** in text" : "color or stroke";
			warnings.push(`ignored style ${key.slice(0, 24)}; use ${suggestion}`);
		}
	}
	if (schema === actionSchema && out["el"] !== void 0) out["el"] = styles(out["el"], elementSchema, warnings);
	return out;
}
const BEAT_KEYS = /* @__PURE__ */ new Set([...Object.keys(beatSchema.shape), "code"]);
/**
* Drop short stray keys of a beat that has its narration, with a warning: a note beside `say` must not cost the rest of
* the lecture. A key that holds a list or an object may be the drawing itself and stays an error, as in a beat without `say`.
* @param beat - one raw beat.
* @param known - the beat's own keys.
* @param warn - told about the dropped keys.
* @returns the beat without them.
*/
function dropStray(beat, known, warn) {
	if (typeof beat["say"] !== "string" || beat["say"] === "") return beat;
	const stray = Object.keys(beat).filter((key) => !known.has(key) && (beat[key] === null || typeof beat[key] !== "object"));
	if (stray.length === 0) return beat;
	warn(`ignored beat key ${stray.map((key) => key.slice(0, 24)).join(", ")}`);
	return Object.fromEntries(Object.entries(beat).filter(([key]) => !stray.includes(key)));
}
/** Keys written one level off: a cue beside `do` starts its first action, a `then` on an action belongs to the beat. */
function levelled(beat) {
	if (!Array.isArray(beat["do"])) return beat;
	const out = { ...beat };
	let actions = beat["do"];
	const first = actions[0];
	if (out["at"] !== void 0 && plainObject(first)) {
		if (first["at"] === void 0 && first["with"] === void 0) actions = [{
			...first,
			at: out["at"]
		}, ...actions.slice(1)];
		delete out["at"];
	}
	actions = actions.map((action) => {
		if (!plainObject(action) || action["then"] === void 0) return action;
		const { then, ...rest } = action;
		out["then"] ??= then;
		return rest;
	});
	return {
		...out,
		do: actions
	};
}
/**
* A beat with misplaced keys moved, its actions normalized by {@link normalizeAction}, multi-target marks expanded and
* graphs split ({@link splitGraph}).
* @returns the beat, and for each of its actions the index of the action the model wrote, for messages.
*/
function normalizeBeat(value, warnings) {
	if (!plainObject(value)) return {
		beat: value,
		written: []
	};
	const beat = dropStray(levelled(value), BEAT_KEYS, (message) => {
		warnings.push(message);
	});
	if (!Array.isArray(beat["do"])) return {
		beat,
		written: []
	};
	const actions = beat["do"];
	const normalized = [];
	const written = [];
	actions.forEach((action, i) => {
		for (const mark of expandMarks(action)) for (const part of splitGraph(styles(normalizeAction(mark), actionSchema, warnings), warnings)) {
			normalized.push(part);
			written.push(i);
		}
	});
	return {
		beat: {
			...beat,
			do: normalized
		},
		written
	};
}
/** Check one beat's shape. @returns the parsed beat or the first issue. */
function parseBeat(value, prefix, replay = false, compiled = replay) {
	const warnings = [];
	const choices = plainObject(value) && plainObject(value["then"]) && plainObject(value["then"]["check"]) ? value["then"]["check"]["choices"] : void 0;
	if (Array.isArray(choices) && (choices.length < 2 || choices.length > 5)) return { issue: {
		path: `${prefix}.then.check.choices`,
		message: `a check takes 2–5 choices, not ${choices.length}; ask the rest in a second check`
	} };
	const schema = compiled ? compiledBeat : beatSchema;
	const { beat: normalized, written } = normalizeBeat(value, warnings);
	const result = schema.safeParse(normalized);
	const then = result.data?.then;
	if (typeof then === "object" && then.check.choices !== void 0) then.check.choices = unlabelChoices(then.check.choices);
	if (typeof then === "object" && then.check.answer !== void 0 && then.check.answer >= (then.check.choices?.length ?? 0)) {
		if (!replay) return { issue: {
			path: `${prefix}.then.check.answer`,
			message: "answer must be a zero-based index into choices"
		} };
		delete then.check.answer;
	}
	if (result.success) return {
		beat: result.data,
		warnings,
		written
	};
	const issue = firstIssue("", result.error, schema, normalized);
	const path = issue.path.replace(/^do\[(\d+)\]/u, (_all, i) => `do[${written[Number(i)] ?? i}]`);
	return { issue: {
		path: `${prefix}${path === "" ? "" : path.startsWith("[") ? path : `.${path}`}`,
		message: issue.message
	} };
}
/** Check a scene header. */
function parseScene(value, prefix = "scene", compiled = false) {
	const schema = compiled ? compiledScene : sceneSchema;
	const result = schema.safeParse(value);
	return result.success ? { scene: result.data } : { issue: firstIssue(prefix, result.error, schema, value) };
}
/** Check `board_inspect` arguments. */
function parseInspectArgs(value) {
	const result = inspectArgsSchema.safeParse(value ?? {});
	return result.success ? { args: result.data } : { issue: firstIssue("", result.error) };
}

//#endregion
//#region ../lecture-engine/src/protocol/guidance.ts
/**
* Model-facing text: tool descriptions and the Topic prompt section. Both travel with every model request, so the
* descriptions state how the tool works and the prompt section holds how to teach with it. Stable wording keeps the
* provider prefix cache warm; change it deliberately.
*/
const BOARD_LECTURE_DESCRIPTION = "Teach on the Citer blackboard. A lecture is a list of beats: what you say (say) and what you write or draw meanwhile (do). The board is 1600x900 units with a 16x9 grid of 100-unit cells A-P, 1-9; prefer in, below, rightOf, near or cells over coordinates. Actions run one after another. This text and the schema are the whole format; no file on this computer describes it better, so never search for one. The result lists accepted beats and warnings.";
/** The last sentence of every refusal: models that meet one otherwise look for the plugin's source on the disk. */
const FORMAT_COMPLETE = "This message and the schema are the whole format; no file on this computer describes it better.";
const BOARD_INSPECT_DESCRIPTION = "Check the blackboard at chosen moments: visible elements with grid cells, overlaps, off-board content, smallest text and crowding. images adds rendered frames only for models that accept images while a board is open; at most two per request.";
const LECTURE_PROMPT_SECTION = "When a picture, derivation or process helps, teach it with board_lecture instead of a long chat answer. Plan the scene first: what stays on the board, where it goes, and the order of ideas; then send the whole scene in one call. Citer wraps text and warns about overlaps, so do not count characters. Give every element you will point at, mark, move or erase an id. Use 6-15 beats per scene, one idea per beat; say at most two short spoken sentences per beat, formulas in words; write keywords and formulas, not your sentences; yellow for emphasis. Time the writing to the speech: put [[n]] in say where an action should start (at: n), and reveal a result only when you say it, splitting a formula across beats or cues. Build constructions with geo (Citer computes intersections); point, mark, arrow or focus on what you talk about; erase or start a new scene when the board fills. Ask questions with then.check. End with a short recap. Everything you send is part of the lecture the student watches, so never send test or probe beats: when a beat is rejected, resend it and the beats after it without scene, and use replaceFrom to redo accepted beats. In chat, reply with one sentence that names the lecture; do not repeat the narration. Call board_inspect only when warnings mention layout, and do not claim to have seen the board unless it returned an image.";

//#endregion
//#region ../lecture-engine/src/layout/grid.ts
const BOARD_W = 1600;
const BOARD_H = 900;
const CELL = 100;
const CELL_INSET = 8;
/** Margin kept free at panel edges by clamping: nothing is placed closer to an edge. */
const EDGE = 16;
/**
* The board's margin, as in the layout templates: writing in cells, in regions made of cells, beside other content
* or near a target stays this far from the panel edges, so it does not sit on the board's frame. Cells give up their
* part inside it only as far as their content leaves room, so nothing grows out of its cells because of it.
*/
const MARGIN = 40;
const TEMPLATES = {
	"full": [{
		id: "main",
		rect: [
			40,
			40,
			1520,
			820
		]
	}],
	"title-main": [{
		id: "title",
		rect: [
			40,
			30,
			1520,
			90
		]
	}, {
		id: "main",
		rect: [
			40,
			140,
			1520,
			720
		]
	}],
	"title-2col": [
		{
			id: "title",
			rect: [
				40,
				30,
				1520,
				90
			]
		},
		{
			id: "left",
			rect: [
				40,
				140,
				740,
				720
			]
		},
		{
			id: "right",
			rect: [
				820,
				140,
				740,
				720
			]
		}
	],
	"title-main-side": [
		{
			id: "title",
			rect: [
				40,
				30,
				1520,
				90
			]
		},
		{
			id: "main",
			rect: [
				40,
				140,
				1e3,
				720
			]
		},
		{
			id: "side",
			rect: [
				1080,
				140,
				480,
				720
			]
		}
	],
	"grid-2x2": [
		{
			id: "a",
			rect: [
				40,
				40,
				740,
				390
			]
		},
		{
			id: "b",
			rect: [
				820,
				40,
				740,
				390
			]
		},
		{
			id: "c",
			rect: [
				40,
				470,
				740,
				390
			]
		},
		{
			id: "d",
			rect: [
				820,
				470,
				740,
				390
			]
		}
	]
};
const panelRect = (panel) => [
	BOARD_W * (panel - 1),
	0,
	BOARD_W,
	900
];
const panelOf = (r) => Math.max(1, Math.floor((r[0] + r[2] / 2) / BOARD_W) + 1);
/** The part of a rect on a panel that lies inside the board margin (unchanged where it keeps clear of it). */
function insideMargin(r, panel, margin = 40) {
	const p0 = BOARD_W * (panel - 1);
	const x0 = Math.max(r[0], p0 + margin);
	const y0 = Math.max(r[1], margin);
	const x1 = Math.min(r[0] + r[2], p0 + BOARD_W - margin);
	const y1 = Math.min(r[1] + r[3], 900 - margin);
	return x1 - x0 < 1 || y1 - y0 < 1 ? r : [
		x0,
		y0,
		x1 - x0,
		y1 - y0
	];
}
/** Parse `"B2:H4"`, `"B2"` or `"B2:H4@2"` into a panel rect (inset by 8 units). */
function parseCells(value) {
	const m = /^([A-Pa-p])([1-9])(?::([A-Pa-p])([1-9]))?(?:@([1-8]))?$/u.exec(value.trim());
	if (m === null) return null;
	const col = (c) => c.toUpperCase().charCodeAt(0) - 65;
	const c0 = col(m[1]);
	const r0 = Number(m[2]) - 1;
	const c1 = m[3] === void 0 ? c0 : col(m[3]);
	const r1 = m[4] === void 0 ? r0 : Number(m[4]) - 1;
	const panel = m[5] === void 0 ? 1 : Number(m[5]);
	const x0 = Math.min(c0, c1) * 100 + BOARD_W * (panel - 1);
	const y0 = Math.min(r0, r1) * 100;
	const x1 = (Math.max(c0, c1) + 1) * 100 + BOARD_W * (panel - 1);
	const y1 = (Math.max(r0, r1) + 1) * 100;
	return {
		rect: [
			x0 + 8,
			y0 + 8,
			x1 - x0 - 16,
			y1 - y0 - 16
		],
		panel
	};
}
/** Grid cell label of a point, e.g. "C3" (panel suffix when not panel 1). */
function cellLabel(x, y) {
	const panel = Math.floor(x / BOARD_W) + 1;
	const local = x - BOARD_W * (panel - 1);
	return `${String.fromCharCode(65 + Math.max(0, Math.min(15, Math.floor(local / 100))))}${Math.max(1, Math.min(9, Math.floor(y / 100) + 1))}${panel > 1 ? `@${panel}` : ""}`;
}
/** Cell range covering a rect, e.g. "C3-G7". */
function cellRange(r) {
	const a = cellLabel(r[0] + .5, r[1] + .5);
	const b = cellLabel(Math.max(r[0], r[0] + r[2] - .5), Math.max(r[1], r[1] + r[3] - .5));
	return a === b ? a : `${a}-${b.replace(/@\d+$/u, "")}`;
}
/**
* Regions of a scene: template regions plus custom `cells` regions (custom ids win).
* @param margin - board margin custom regions keep (EDGE for scenes of engines before 0.5, which did not keep one).
*/
function sceneRegions(spec, margin = 40) {
	const template = TEMPLATES[spec.layout ?? "title-main"];
	const regions = /* @__PURE__ */ new Map();
	for (const r of template) regions.set(r.id, r);
	for (const custom of spec.regions ?? []) {
		const parsed = parseCells(custom.cells);
		if (parsed !== null) regions.set(custom.id, {
			id: custom.id,
			rect: margin > 16 ? insideMargin(parsed.rect, parsed.panel, margin) : parsed.rect
		});
	}
	return {
		regions,
		main: regions.has("main") ? "main" : spec.regions?.[0]?.id ?? template.find((r) => r.id !== "title")?.id ?? template[0].id
	};
}
/** Resolve `name` or `name@n` to its rect on that panel. */
function regionRect(regions, name) {
	const m = /^(.+?)(?:@([1-8]))?$/u.exec(name);
	if (m === null) return null;
	const def = regions.get(m[1]);
	if (def === void 0) return null;
	const panel = m[2] === void 0 ? 1 : Number(m[2]);
	return {
		rect: [
			def.rect[0] + BOARD_W * (panel - 1),
			def.rect[1],
			def.rect[2],
			def.rect[3]
		],
		panel,
		base: m[1]
	};
}

//#endregion
//#region ../lecture-engine/src/util/rect.ts
const area = (r) => Math.max(0, r[2]) * Math.max(0, r[3]);
const right = (r) => r[0] + r[2];
const bottom = (r) => r[1] + r[3];
const center = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
function intersection(a, b) {
	const x0 = Math.max(a[0], b[0]);
	const y0 = Math.max(a[1], b[1]);
	const x1 = Math.min(right(a), right(b));
	const y1 = Math.min(bottom(a), bottom(b));
	return x1 > x0 && y1 > y0 ? [
		x0,
		y0,
		x1 - x0,
		y1 - y0
	] : null;
}
/** Overlap as a fraction of the smaller area (0 when disjoint). */
function overlapRatio(a, b) {
	const i = intersection(a, b);
	if (i === null) return 0;
	const smaller = Math.min(area(a), area(b));
	return smaller <= 0 ? 0 : area(i) / smaller;
}
function union(a, b) {
	const x0 = Math.min(a[0], b[0]);
	const y0 = Math.min(a[1], b[1]);
	return [
		x0,
		y0,
		Math.max(right(a), right(b)) - x0,
		Math.max(bottom(a), bottom(b)) - y0
	];
}
function unionAll(rects) {
	let out = null;
	for (const r of rects) out = out === null ? r : union(out, r);
	return out;
}
const expand = (r, d) => [
	r[0] - d,
	r[1] - d,
	r[2] + 2 * d,
	r[3] + 2 * d
];
function lerpRect(a, b, t) {
	return [
		a[0] + (b[0] - a[0]) * t,
		a[1] + (b[1] - a[1]) * t,
		a[2] + (b[2] - a[2]) * t,
		a[3] + (b[3] - a[3]) * t
	];
}
/** Round a rect to 0.1 units for pinning and comparison. */
const roundRect = (r) => [
	Math.round(r[0] * 10) / 10,
	Math.round(r[1] * 10) / 10,
	Math.round(r[2] * 10) / 10,
	Math.round(r[3] * 10) / 10
];
/** Point on the border of a rect toward a direction from its center (edge-to-edge connector routing). */
function borderPoint(r, toward, pad = 0) {
	const [cx, cy] = center(r);
	const dx = toward[0] - cx;
	const dy = toward[1] - cy;
	if (dx === 0 && dy === 0) return [cx, cy];
	const hw = r[2] / 2 + pad;
	const hh = r[3] / 2 + pad;
	const sx = dx === 0 ? Infinity : hw / Math.abs(dx);
	const sy = dy === 0 ? Infinity : hh / Math.abs(dy);
	const s = Math.min(sx, sy, 1);
	return [cx + dx * s, cy + dy * s];
}

//#endregion
//#region ../lecture-engine/src/util/path.ts
const IDENTITY = [
	1,
	0,
	0,
	1,
	0,
	0
];
function multiply(m, n) {
	return [
		m[0] * n[0] + m[2] * n[1],
		m[1] * n[0] + m[3] * n[1],
		m[0] * n[2] + m[2] * n[3],
		m[1] * n[2] + m[3] * n[3],
		m[0] * n[4] + m[2] * n[5] + m[4],
		m[1] * n[4] + m[3] * n[5] + m[5]
	];
}
const translate = (x, y) => [
	1,
	0,
	0,
	1,
	x,
	y
];
const scale = (sx, sy = sx) => [
	sx,
	0,
	0,
	sy,
	0,
	0
];
const rotate = (degrees) => {
	const r = degrees * Math.PI / 180;
	return [
		Math.cos(r),
		Math.sin(r),
		-Math.sin(r),
		Math.cos(r),
		0,
		0
	];
};
function apply(m, x, y) {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
/**
* Parse an SVG transform attribute (matrix, translate, scale, rotate, skewX, skewY).
* @throws an Error for unsupported syntax.
*/
function parseTransform(value) {
	let m = IDENTITY;
	const re = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/gu;
	let consumed = 0;
	for (let match = re.exec(value); match !== null; match = re.exec(value)) {
		if (match.index !== consumed) throw new Error(`unsupported transform "${value}"`);
		consumed = re.lastIndex;
		const args = (match[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/giu) ?? []).map(Number);
		const a = (i, fallback = 0) => args[i] ?? fallback;
		switch (match[1]) {
			case "matrix":
				m = multiply(m, [
					a(0, 1),
					a(1),
					a(2),
					a(3, 1),
					a(4),
					a(5)
				]);
				break;
			case "translate":
				m = multiply(m, translate(a(0), a(1)));
				break;
			case "scale":
				m = multiply(m, scale(a(0, 1), args.length > 1 ? a(1) : a(0, 1)));
				break;
			case "rotate":
				if (args.length >= 3) m = multiply(m, multiply(translate(a(1), a(2)), multiply(rotate(a(0)), translate(-a(1), -a(2)))));
				else m = multiply(m, rotate(a(0)));
				break;
			case "skewX":
				m = multiply(m, [
					1,
					0,
					Math.tan(a(0) * Math.PI / 180),
					1,
					0,
					0
				]);
				break;
			case "skewY": m = multiply(m, [
				1,
				Math.tan(a(0) * Math.PI / 180),
				0,
				1,
				0,
				0
			]);
		}
	}
	if (value.slice(consumed).trim() !== "") throw new Error(`unsupported transform "${value}"`);
	return m;
}
function arcToCubics(x0, y0, rxIn, ryIn, phiDeg, large, sweep, x, y) {
	if (rxIn === 0 || ryIn === 0 || x0 === x && y0 === y) return [[
		"L",
		x,
		y
	]];
	const phi = phiDeg * Math.PI / 180;
	const cos = Math.cos(phi);
	const sin = Math.sin(phi);
	const dx = (x0 - x) / 2;
	const dy = (y0 - y) / 2;
	const x1 = cos * dx + sin * dy;
	const y1 = -sin * dx + cos * dy;
	let rx = Math.abs(rxIn);
	let ry = Math.abs(ryIn);
	const lambda = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry);
	if (lambda > 1) {
		rx *= Math.sqrt(lambda);
		ry *= Math.sqrt(lambda);
	}
	const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
	const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
	const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
	const cx1 = factor * (rx * y1) / ry;
	const cy1 = factor * -(ry * x1) / rx;
	const cx = cos * cx1 - sin * cy1 + (x0 + x) / 2;
	const cy = sin * cx1 + cos * cy1 + (y0 + y) / 2;
	const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
	const theta1 = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
	let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
	if (!sweep && delta > 0) delta -= Math.PI * 2;
	if (sweep && delta < 0) delta += Math.PI * 2;
	const parts = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
	const step = delta / parts;
	const k = 4 / 3 * Math.tan(step / 4);
	const point = (t) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
	const deriv = (t) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
	const out = [];
	for (let i = 0; i < parts; i += 1) {
		const a = theta1 + step * i;
		const b = a + step;
		const [ax, ay] = point(a);
		const [bx, by] = i === parts - 1 ? [x, y] : point(b);
		const [dax, day] = deriv(a);
		const [dbx, dby] = deriv(b);
		out.push([
			"C",
			ax + k * dax,
			ay + k * day,
			bx - k * dbx,
			by - k * dby,
			bx,
			by
		]);
	}
	return out;
}
/**
* Parse SVG path data (M L H V C S Q T A Z, absolute and relative) into absolute M/L/C/Q/Z segments.
* @throws an Error for unsupported commands or malformed numbers.
*/
function parsePath(d) {
	const tokens = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu) ?? [];
	if (tokens.join("").length < d.replace(/[\s,]/gu, "").length) throw new Error("path contains unsupported characters");
	const out = [];
	let i = 0;
	let command = "";
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;
	let lastCubic = null;
	let lastQuad = null;
	const isCommand = (token) => token !== void 0 && /^[A-Za-z]$/u.test(token);
	const num = () => {
		const token = tokens[i];
		if (token === void 0 || isCommand(token)) throw new Error(`path command ${command} is missing a number`);
		i += 1;
		const value = Number(token);
		if (!Number.isFinite(value)) throw new Error("path has a non-finite number");
		return value;
	};
	const flag = () => {
		const token = tokens[i];
		if (token === void 0) throw new Error("arc flag missing");
		if (token === "0" || token === "1") {
			i += 1;
			return token === "1";
		}
		if (/^[01]\d/u.test(token)) {
			tokens[i] = token.slice(1);
			return token[0] === "1";
		}
		return num() !== 0;
	};
	while (i < tokens.length) {
		if (isCommand(tokens[i])) command = tokens[i++];
		else if (command === "") throw new Error("path must start with a command");
		const rel = command === command.toLowerCase() && command.toUpperCase() !== "Z";
		const ox = rel ? cx : 0;
		const oy = rel ? cy : 0;
		switch (command.toUpperCase()) {
			case "M":
				cx = ox + num();
				cy = oy + num();
				sx = cx;
				sy = cy;
				out.push([
					"M",
					cx,
					cy
				]);
				command = rel ? "l" : "L";
				lastCubic = null;
				lastQuad = null;
				break;
			case "L":
				cx = ox + num();
				cy = oy + num();
				out.push([
					"L",
					cx,
					cy
				]);
				lastCubic = null;
				lastQuad = null;
				break;
			case "H":
				cx = (rel ? cx : 0) + num();
				out.push([
					"L",
					cx,
					cy
				]);
				lastCubic = null;
				lastQuad = null;
				break;
			case "V":
				cy = (rel ? cy : 0) + num();
				out.push([
					"L",
					cx,
					cy
				]);
				lastCubic = null;
				lastQuad = null;
				break;
			case "C": {
				const x1 = ox + num();
				const y1 = oy + num();
				const x2 = ox + num();
				const y2 = oy + num();
				const x = ox + num();
				const y = oy + num();
				out.push([
					"C",
					x1,
					y1,
					x2,
					y2,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastCubic = [x2, y2];
				lastQuad = null;
				break;
			}
			case "S": {
				const [x1, y1] = lastCubic === null ? [cx, cy] : [2 * cx - lastCubic[0], 2 * cy - lastCubic[1]];
				const x2 = ox + num();
				const y2 = oy + num();
				const x = ox + num();
				const y = oy + num();
				out.push([
					"C",
					x1,
					y1,
					x2,
					y2,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastCubic = [x2, y2];
				lastQuad = null;
				break;
			}
			case "Q": {
				const x1 = ox + num();
				const y1 = oy + num();
				const x = ox + num();
				const y = oy + num();
				out.push([
					"Q",
					x1,
					y1,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastQuad = [x1, y1];
				lastCubic = null;
				break;
			}
			case "T": {
				const prev = lastQuad;
				const x1 = prev === null ? cx : 2 * cx - prev[0];
				const y1 = prev === null ? cy : 2 * cy - prev[1];
				const x = ox + num();
				const y = oy + num();
				out.push([
					"Q",
					x1,
					y1,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastQuad = [x1, y1];
				lastCubic = null;
				break;
			}
			case "A": {
				const rx = num();
				const ry = num();
				const rot = num();
				const large = flag();
				const sweep = flag();
				const x = ox + num();
				const y = oy + num();
				out.push(...arcToCubics(cx, cy, rx, ry, rot, large, sweep, x, y));
				cx = x;
				cy = y;
				lastCubic = null;
				lastQuad = null;
				break;
			}
			case "Z":
				out.push(["Z"]);
				cx = sx;
				cy = sy;
				lastCubic = null;
				lastQuad = null;
				break;
			default: throw new Error(`unsupported path command ${command}`);
		}
		if (command.toUpperCase() === "Z" && i < tokens.length && !isCommand(tokens[i])) throw new Error("numbers after Z need a command");
	}
	if (out.length === 0) throw new Error("empty path");
	if (out[0][0] !== "M") throw new Error("path must start with M");
	return out;
}
/** Apply an affine matrix to every point of a path. */
function transformPath(segs, m) {
	return segs.map((s) => {
		switch (s[0]) {
			case "M": {
				const [x, y] = apply(m, s[1], s[2]);
				return [
					"M",
					x,
					y
				];
			}
			case "L": {
				const [x, y] = apply(m, s[1], s[2]);
				return [
					"L",
					x,
					y
				];
			}
			case "C": {
				const [x1, y1] = apply(m, s[1], s[2]);
				const [x2, y2] = apply(m, s[3], s[4]);
				const [x, y] = apply(m, s[5], s[6]);
				return [
					"C",
					x1,
					y1,
					x2,
					y2,
					x,
					y
				];
			}
			case "Q": {
				const [x1, y1] = apply(m, s[1], s[2]);
				const [x, y] = apply(m, s[3], s[4]);
				return [
					"Q",
					x1,
					y1,
					x,
					y
				];
			}
			case "Z": return s;
		}
	});
}
/** Round a number for deterministic output (at most `digits` decimals, no trailing zeros, no "-0"). */
function fmt(value, digits = 2) {
	const f = 10 ** digits;
	const r = Math.round(value * f) / f;
	return Object.is(r, -0) || r === 0 ? "0" : String(r);
}
/** Serialize segments as compact path data. */
function pathToD(segs, digits = 2) {
	let out = "";
	for (const s of segs) {
		if (s[0] === "Z") {
			out += "Z";
			continue;
		}
		out += s[0];
		for (let k = 1; k < s.length; k += 1) {
			const v = fmt(s[k], digits);
			out += (k > 1 && !v.startsWith("-") ? " " : "") + v;
		}
	}
	return out;
}
/** Flatten curves into polylines; curves get 4–32 steps by control-polygon length. */
function flatten(segs, unit = 6) {
	const lines = [];
	let xs = [];
	let ys = [];
	let ls = [];
	let closed = false;
	let total = 0;
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;
	const push = (x, y) => {
		if (xs.length > 0) {
			const d = Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]);
			total += d;
			ls.push(ls[ls.length - 1] + d);
		} else ls.push(0);
		xs.push(x);
		ys.push(y);
	};
	const end = () => {
		if (xs.length > 1) lines.push({
			xs,
			ys,
			lengths: ls,
			closed
		});
		xs = [];
		ys = [];
		ls = [];
		closed = false;
	};
	for (const s of segs) switch (s[0]) {
		case "M":
			end();
			cx = s[1];
			cy = s[2];
			sx = cx;
			sy = cy;
			push(cx, cy);
			break;
		case "L":
			if (xs.length === 0) push(cx, cy);
			cx = s[1];
			cy = s[2];
			push(cx, cy);
			break;
		case "C": {
			if (xs.length === 0) push(cx, cy);
			const poly = Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[1], s[4] - s[2]) + Math.hypot(s[5] - s[3], s[6] - s[4]);
			const n = Math.max(4, Math.min(32, Math.ceil(poly / unit)));
			for (let k = 1; k <= n; k += 1) {
				const t = k / n;
				const u = 1 - t;
				push(u * u * u * cx + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * cy + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]);
			}
			cx = s[5];
			cy = s[6];
			break;
		}
		case "Q": {
			if (xs.length === 0) push(cx, cy);
			const poly = Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[1], s[4] - s[2]);
			const n = Math.max(4, Math.min(32, Math.ceil(poly / unit)));
			for (let k = 1; k <= n; k += 1) {
				const t = k / n;
				const u = 1 - t;
				push(u * u * cx + 2 * u * t * s[1] + t * t * s[3], u * u * cy + 2 * u * t * s[2] + t * t * s[4]);
			}
			cx = s[3];
			cy = s[4];
			break;
		}
		case "Z":
			if (xs.length > 0 && (cx !== sx || cy !== sy)) push(sx, sy);
			closed = true;
			cx = sx;
			cy = sy;
			end();
	}
	end();
	return {
		lines,
		length: total
	};
}
/** Point and tangent angle (radians) at an arc length along a flattened path. */
function pointAtLength(flat, length) {
	let remaining = Math.max(0, Math.min(flat.length, length));
	for (let l = 0; l < flat.lines.length; l += 1) {
		const line = flat.lines[l];
		const lineLength = line.lengths[line.lengths.length - 1];
		if (remaining > lineLength && l < flat.lines.length - 1) {
			remaining -= lineLength;
			continue;
		}
		let i = 1;
		while (i < line.xs.length - 1 && line.lengths[i] < remaining) i += 1;
		const ax = line.xs[i - 1];
		const ay = line.ys[i - 1];
		const bx = line.xs[i];
		const by = line.ys[i];
		const span = line.lengths[i] - line.lengths[i - 1];
		const p = span === 0 ? 0 : Math.max(0, Math.min(1, (remaining - line.lengths[i - 1]) / span));
		return {
			x: ax + (bx - ax) * p,
			y: ay + (by - ay) * p,
			angle: Math.atan2(by - ay, bx - ax)
		};
	}
	return {
		x: 0,
		y: 0,
		angle: 0
	};
}
/** Bounding box of a flattened path as `[x, y, w, h]`. */
function flatBounds(flat) {
	let x0 = Infinity;
	let y0 = Infinity;
	let x1 = -Infinity;
	let y1 = -Infinity;
	for (const line of flat.lines) for (let i = 0; i < line.xs.length; i += 1) {
		const x = line.xs[i];
		const y = line.ys[i];
		if (x < x0) x0 = x;
		if (x > x1) x1 = x;
		if (y < y0) y0 = y;
		if (y > y1) y1 = y;
	}
	if (x0 === Infinity) return [
		0,
		0,
		0,
		0
	];
	return [
		x0,
		y0,
		x1 - x0,
		y1 - y0
	];
}
/** Bounds of path segments (control points of curves are flattened first). */
function pathBounds(segs) {
	return flatBounds(flatten(segs, 12));
}
function polylineSegs(points, closed = false) {
	const out = [];
	points.forEach(([x, y], i) => {
		out.push(i === 0 ? [
			"M",
			x,
			y
		] : [
			"L",
			x,
			y
		]);
	});
	if (closed && points.length > 2) out.push(["Z"]);
	return out;
}
/** Elliptic arc from angle a0 to a1 (radians, y down so positive angles turn clockwise on screen). */
function arcSegs(cx, cy, rx, ry, a0, a1, moveTo = true) {
	const parts = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9));
	const step = (a1 - a0) / parts;
	const k = 4 / 3 * Math.tan(step / 4);
	const out = [];
	if (moveTo) out.push([
		"M",
		cx + rx * Math.cos(a0),
		cy + ry * Math.sin(a0)
	]);
	for (let i = 0; i < parts; i += 1) {
		const a = a0 + step * i;
		const b = a + step;
		out.push([
			"C",
			cx + rx * (Math.cos(a) - k * Math.sin(a)),
			cy + ry * (Math.sin(a) + k * Math.cos(a)),
			cx + rx * (Math.cos(b) + k * Math.sin(b)),
			cy + ry * (Math.sin(b) - k * Math.cos(b)),
			cx + rx * Math.cos(b),
			cy + ry * Math.sin(b)
		]);
	}
	return out;
}
/** Closed ellipse starting at the top-left-ish angle so a stroke reveal reads like a hand-drawn loop. */
function ellipseSegs(cx, cy, rx, ry, start = -Math.PI * .75) {
	return [...arcSegs(cx, cy, rx, ry, start, start + Math.PI * 2), ["Z"]];
}
function rectSegs(x, y, w, h) {
	return [
		[
			"M",
			x,
			y
		],
		[
			"L",
			x + w,
			y
		],
		[
			"L",
			x + w,
			y + h
		],
		[
			"L",
			x,
			y + h
		],
		["Z"]
	];
}
/**
* Curly brace from p to q; the tip bulges to the left of the direction p→q (y down: left of "east" is "north"),
* so a brace from left to right under a formula needs q→p ordering or a negative depth.
*/
function braceSegs(px, py, qx, qy, depth) {
	const len = Math.hypot(qx - px, qy - py);
	if (len === 0) return [[
		"M",
		px,
		py
	], [
		"L",
		qx,
		qy
	]];
	const ux = (qx - px) / len;
	const uy = (qy - py) / len;
	const nx = uy * depth;
	const ny = -ux * depth;
	const at = (t, k) => [px + ux * len * t + nx * k, py + uy * len * t + ny * k];
	const [ax, ay] = at(0, 0);
	const [c1x, c1y] = at(0, .6);
	const [m1x, m1y] = at(.12, .5);
	const [c2x, c2y] = at(.5, .45);
	const [tx, ty] = at(.5, 1);
	const [c3x, c3y] = at(.5, .45);
	const [m2x, m2y] = at(.88, .5);
	const [c4x, c4y] = at(1, .6);
	const [bx, by] = at(1, 0);
	return [
		[
			"M",
			ax,
			ay
		],
		[
			"Q",
			c1x,
			c1y,
			m1x,
			m1y
		],
		[
			"Q",
			c2x - ux * len * .25,
			c2y - uy * len * .25,
			tx,
			ty
		],
		[
			"Q",
			c3x + ux * len * .25,
			c3y + uy * len * .25,
			m2x,
			m2y
		],
		[
			"Q",
			c4x,
			c4y,
			bx,
			by
		]
	];
}
/** Arrowhead as an open chevron at the end of a direction (radians), returned as its own subpath. */
function arrowheadSegs(x, y, angle, size) {
	const a1 = angle + Math.PI - .45;
	const a2 = angle + Math.PI + .45;
	return [
		[
			"M",
			x + Math.cos(a1) * size,
			y + Math.sin(a1) * size
		],
		[
			"L",
			x,
			y
		],
		[
			"L",
			x + Math.cos(a2) * size,
			y + Math.sin(a2) * size
		]
	];
}

//#endregion
//#region ../lecture-engine/src/util/expr.ts
const FUNCTIONS = {
	sin: Math.sin,
	cos: Math.cos,
	tan: Math.tan,
	asin: Math.asin,
	acos: Math.acos,
	atan: Math.atan,
	atan2: Math.atan2,
	sqrt: Math.sqrt,
	abs: Math.abs,
	exp: Math.exp,
	log: Math.log,
	ln: Math.log,
	log10: Math.log10,
	log2: Math.log2,
	min: Math.min,
	max: Math.max,
	pow: Math.pow,
	floor: Math.floor,
	ceil: Math.ceil,
	round: Math.round,
	sign: Math.sign,
	sinh: Math.sinh,
	cosh: Math.cosh,
	tanh: Math.tanh
};
const CONSTANTS = {
	pi: Math.PI,
	e: Math.E,
	tau: Math.PI * 2
};
/**
* Compile an expression.
* @param source - expression text.
* @param variables - names the expression may read.
* @throws an Error naming the first unexpected token.
*/
function compileExpression(source, variables) {
	const allowed = new Set(variables);
	const tokens = source.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|\*\*|[-+*/^(),·×÷]|\S/gu) ?? [];
	const used = /* @__PURE__ */ new Set();
	let index = 0;
	const peek = () => tokens[index];
	const fail = (message) => {
		throw new Error(`expression "${source}": ${message}`);
	};
	const take = (expected) => {
		const token = tokens[index];
		if (token === void 0 || expected !== void 0 && token !== expected) fail(`expected ${expected ?? "a value"} at ${token ?? "end"}`);
		index += 1;
		return token;
	};
	const startsPrimary = (token) => token !== void 0 && (/^(?:\d|\.\d)/u.test(token) || /^[A-Za-z_]/u.test(token) || token === "(");
	const primary = () => {
		const token = take();
		if (/^(?:\d|\.\d)/u.test(token)) {
			const value = Number(token);
			return () => value;
		}
		if (token === "(") {
			const inner = sum();
			take(")");
			return inner;
		}
		if (token === "-") {
			const inner = power();
			return (env) => -inner(env);
		}
		if (token === "+") return power();
		const name = token;
		const lower = name.toLowerCase();
		if (allowed.has(name)) {
			used.add(name);
			return (env) => env[name] ?? NaN;
		}
		if (Object.hasOwn(CONSTANTS, lower)) {
			const value = CONSTANTS[lower];
			return () => value;
		}
		if (Object.hasOwn(FUNCTIONS, lower)) {
			const fn = FUNCTIONS[lower];
			take("(");
			const args = [sum()];
			while (peek() === ",") {
				take(",");
				args.push(sum());
			}
			take(")");
			return (env) => fn(...args.map((arg) => arg(env)));
		}
		return fail(`unknown name or symbol "${token}"${allowed.size > 0 ? ` (allowed: ${[...allowed].join(", ")})` : ""}`);
	};
	const power = () => {
		const base = primary();
		if (peek() === "^" || peek() === "**") {
			take();
			const exponent = unary();
			return (env) => base(env) ** exponent(env);
		}
		return base;
	};
	const unary = () => {
		if (peek() === "-") {
			take();
			const inner = unary();
			return (env) => -inner(env);
		}
		if (peek() === "+") {
			take();
			return unary();
		}
		return power();
	};
	const product = () => {
		let left = power();
		for (;;) {
			const next = peek();
			if (next === "*" || next === "/" || next === "·" || next === "×" || next === "÷") {
				take();
				const right = power();
				const previous = left;
				left = next === "/" || next === "÷" ? (env) => previous(env) / right(env) : (env) => previous(env) * right(env);
			} else if (startsPrimary(next) && index > 0 && /^(?:\d|\.\d|\))/u.test(tokens[index - 1])) {
				const right = power();
				const previous = left;
				left = (env) => previous(env) * right(env);
			} else return left;
		}
	};
	const sum = () => {
		let left = product();
		while (peek() === "+" || peek() === "-") {
			const op = take();
			const right = product();
			const previous = left;
			left = op === "+" ? (env) => previous(env) + right(env) : (env) => previous(env) - right(env);
		}
		return left;
	};
	if (tokens.length === 0) fail("empty");
	const root = sum();
	if (index !== tokens.length) fail(`unexpected "${tokens[index]}"`);
	return {
		source,
		vars: [...used],
		evaluate: root
	};
}

//#endregion
//#region ../lecture-engine/src/geometry/geo.ts
const EPS = 1e-9;
function geoDependencies(spec) {
	if ("point" in spec) return [];
	if ("segment" in spec) return [...spec.segment];
	if ("line" in spec) return [...spec.line];
	if ("ray" in spec) return [...spec.ray];
	if ("polygon" in spec) return [...spec.polygon];
	if ("circle" in spec) return [spec.circle.center, ...spec.circle.through === void 0 ? [] : [spec.circle.through]];
	if ("midpoint" in spec) return [...spec.midpoint];
	if ("intersect" in spec) return [...spec.intersect];
	if ("perpendicular" in spec) return [spec.perpendicular.through, spec.perpendicular.to];
	if ("parallel" in spec) return [spec.parallel.through, spec.parallel.to];
	if ("foot" in spec) return [spec.foot.from, spec.foot.to];
	if ("angle" in spec) return [...spec.angle];
	return [spec.on];
}
/** Parameter names read by a point's coordinate expressions or an `on` position. */
function geoParams(spec, params) {
	const names = Object.keys(params);
	const read = (c) => typeof c === "number" ? [] : compileExpression(c, names).vars.slice();
	if ("point" in spec) return [...read(spec.point[0]), ...read(spec.point[1])];
	if ("on" in spec) return read(spec.t);
	return [];
}
function point(env, id, what) {
	const v = env.get(id);
	if (v === void 0) throw new Error(`${what} "${id}" does not exist`);
	if (v.type !== "point") throw new Error(`${what} "${id}" is a ${v.type}, not a point`);
	return v.p;
}
/** Resolve a line-like reference: a segment/line/ray element, a polygon side "poly#AB" or two point ids "AB". */
function lineOf(env, ref) {
	const v = env.get(ref);
	if (v !== void 0) {
		if (v.type === "line") return v;
		throw new Error(`"${ref}" is a ${v.type}, not a line`);
	}
	const side = /^([A-Za-z][\w-]*)#([A-Za-z][A-Za-z0-9_']*)$/u.exec(ref);
	if (side !== null) {
		const poly = env.get(side[1]);
		if (poly === void 0 || poly.type !== "polygon") throw new Error(`"${side[1]}" is not a polygon`);
		const s = sideOf(poly, side[2]);
		if (s === null) throw new Error(`polygon "${side[1]}" has no side "${side[2]}"`);
		return {
			a: s[0],
			b: s[1],
			extent: "segment"
		};
	}
	const pair = splitPair(env, ref);
	if (pair !== null) return {
		a: pair[0],
		b: pair[1],
		extent: "segment"
	};
	throw new Error(`"${ref}" does not exist`);
}
/** "AB" → points A and B when both exist (ids may be longer: tries every split). */
function splitPair(env, ref) {
	for (let k = 1; k < ref.length; k += 1) {
		const a = env.get(ref.slice(0, k));
		const b = env.get(ref.slice(k));
		if (a?.type === "point" && b?.type === "point") return [a.p, b.p];
	}
	return null;
}
/** Side of a polygon by vertex names, either order: "AB" or "BA". */
function sideOf(poly, name) {
	const n = poly.names.length;
	for (let i = 0; i < n; i += 1) {
		const a = poly.names[i];
		const b = poly.names[(i + 1) % n];
		if (name === a + b || name === b + a) return [poly.points[i], poly.points[(i + 1) % n]];
	}
	return null;
}
/** Whether parameter `t` along a line (0 at `a`, 1 at `b`) lies within its extent: a segment, a ray or the full line. */
function within(l, t) {
	if (l.extent === "segment") return t >= -1e-7 && t <= 1.0000001;
	if (l.extent === "ray") return t >= -1e-7;
	return true;
}
/** Intersection of the supporting lines, with both parameters (`t` along `l`, `u` along `m`). */
function crossLines(l, m) {
	const [x1, y1] = l.a;
	const [x2, y2] = l.b;
	const [x3, y3] = m.a;
	const [x4, y4] = m.b;
	const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
	if (Math.abs(den) < EPS) return null;
	const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
	const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den;
	return {
		p: [x1 + t * (x2 - x1), y1 + t * (y2 - y1)],
		t,
		u
	};
}
function intersectLineCircle(l, c, r) {
	const dx = l.b[0] - l.a[0];
	const dy = l.b[1] - l.a[1];
	const fx = l.a[0] - c[0];
	const fy = l.a[1] - c[1];
	const a = dx * dx + dy * dy;
	const b = 2 * (fx * dx + fy * dy);
	const cc = fx * fx + fy * fy - r * r;
	const disc = b * b - 4 * a * cc;
	if (a < EPS || disc < -1e-9) return [];
	const s = Math.sqrt(Math.max(0, disc));
	return (disc < EPS ? [-b / (2 * a)] : [(-b - s) / (2 * a), (-b + s) / (2 * a)]).filter((t) => within(l, t)).map((t) => [l.a[0] + t * dx, l.a[1] + t * dy]);
}
function intersectCircles(c1, r1, c2, r2) {
	const dx = c2[0] - c1[0];
	const dy = c2[1] - c1[1];
	const d = Math.hypot(dx, dy);
	if (d < EPS || d > r1 + r2 + EPS || d < Math.abs(r1 - r2) - EPS) return [];
	const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
	const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
	const mx = c1[0] + a * dx / d;
	const my = c1[1] + a * dy / d;
	if (h < EPS) return [[mx, my]];
	return [[mx + h * dy / d, my - h * dx / d], [mx - h * dy / d, my + h * dx / d]];
}
function shapeOf(env, ref) {
	const v = env.get(ref);
	if (v?.type === "circle") return {
		kind: "circle",
		c: v.c,
		r: v.r
	};
	return {
		kind: "line",
		line: lineOf(env, ref)
	};
}
/**
* Solve one construction.
* @throws an Error naming the problem (missing reference, parallel lines, no intersection).
*/
function solveGeo(spec, env, params) {
	const names = Object.keys(params);
	const coord = (c) => {
		const v = typeof c === "number" ? c : compileExpression(c, names).evaluate(params);
		if (!Number.isFinite(v)) throw new Error(`coordinate "${String(c)}" is not finite`);
		return v;
	};
	if ("point" in spec) return {
		type: "point",
		p: [coord(spec.point[0]), coord(spec.point[1])]
	};
	if ("segment" in spec) return {
		type: "line",
		a: point(env, spec.segment[0], "point"),
		b: point(env, spec.segment[1], "point"),
		extent: "segment"
	};
	if ("line" in spec) return {
		type: "line",
		a: point(env, spec.line[0], "point"),
		b: point(env, spec.line[1], "point"),
		extent: "line"
	};
	if ("ray" in spec) return {
		type: "line",
		a: point(env, spec.ray[0], "point"),
		b: point(env, spec.ray[1], "point"),
		extent: "ray"
	};
	if ("polygon" in spec) return {
		type: "polygon",
		points: spec.polygon.map((id) => point(env, id, "vertex")),
		names: spec.polygon
	};
	if ("circle" in spec) {
		const c = point(env, spec.circle.center, "center");
		if (spec.circle.through !== void 0) {
			const t = point(env, spec.circle.through, "point");
			return {
				type: "circle",
				c,
				r: Math.hypot(t[0] - c[0], t[1] - c[1])
			};
		}
		if (spec.circle.r === void 0) throw new Error("circle needs \"through\" or \"r\"");
		return {
			type: "circle",
			c,
			r: spec.circle.r
		};
	}
	if ("midpoint" in spec) {
		const a = point(env, spec.midpoint[0], "point");
		const b = point(env, spec.midpoint[1], "point");
		return {
			type: "point",
			p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
		};
	}
	if ("intersect" in spec) {
		const s = shapeOf(env, spec.intersect[0]);
		const t = shapeOf(env, spec.intersect[1]);
		let points;
		if (s.kind === "line" && t.kind === "line") {
			const cross = crossLines(s.line, t.line);
			if (cross === null) throw new Error(`"${spec.intersect[0]}" and "${spec.intersect[1]}" are parallel and do not intersect`);
			if (!within(s.line, cross.t) || !within(t.line, cross.u)) throw new Error(`"${spec.intersect[0]}" and "${spec.intersect[1]}" meet only on their extensions; intersect {"line":[…]} constructions through them instead`);
			points = [cross.p];
		} else if (s.kind === "line" && t.kind === "circle") points = intersectLineCircle(s.line, t.c, t.r);
		else if (s.kind === "circle" && t.kind === "line") points = intersectLineCircle(t.line, s.c, s.r);
		else if (s.kind === "circle" && t.kind === "circle") points = intersectCircles(s.c, s.r, t.c, t.r);
		else points = [];
		if (points.length === 0) throw new Error(`"${spec.intersect[0]}" and "${spec.intersect[1]}" do not intersect`);
		const pick = Math.min(points.length - 1, spec.pick ?? 0);
		return {
			type: "point",
			p: points[pick]
		};
	}
	if ("perpendicular" in spec) {
		const p = point(env, spec.perpendicular.through, "point");
		const l = lineOf(env, spec.perpendicular.to);
		const dx = l.b[0] - l.a[0];
		const dy = l.b[1] - l.a[1];
		return {
			type: "line",
			a: p,
			b: [p[0] - dy, p[1] + dx],
			extent: "line"
		};
	}
	if ("parallel" in spec) {
		const p = point(env, spec.parallel.through, "point");
		const l = lineOf(env, spec.parallel.to);
		return {
			type: "line",
			a: p,
			b: [p[0] + l.b[0] - l.a[0], p[1] + l.b[1] - l.a[1]],
			extent: "line"
		};
	}
	if ("foot" in spec) {
		const p = point(env, spec.foot.from, "point");
		const l = lineOf(env, spec.foot.to);
		const dx = l.b[0] - l.a[0];
		const dy = l.b[1] - l.a[1];
		const len2 = dx * dx + dy * dy;
		if (len2 < EPS) throw new Error(`"${spec.foot.to}" has no direction`);
		const t = ((p[0] - l.a[0]) * dx + (p[1] - l.a[1]) * dy) / len2;
		return {
			type: "point",
			p: [l.a[0] + t * dx, l.a[1] + t * dy]
		};
	}
	if ("angle" in spec) return {
		type: "angle",
		a: point(env, spec.angle[0], "point"),
		vertex: point(env, spec.angle[1], "vertex"),
		b: point(env, spec.angle[2], "point")
	};
	const t = coord(spec.t);
	const target = env.get(spec.on);
	if (target?.type === "circle") {
		const angle = t * Math.PI * 2;
		return {
			type: "point",
			p: [target.c[0] + target.r * Math.cos(angle), target.c[1] + target.r * Math.sin(angle)]
		};
	}
	const l = lineOf(env, spec.on);
	return {
		type: "point",
		p: [l.a[0] + t * (l.b[0] - l.a[0]), l.a[1] + t * (l.b[1] - l.a[1])]
	};
}
/** Angle value in degrees (0–180) at the vertex. */
function angleDegrees(v) {
	const a1 = Math.atan2(v.a[1] - v.vertex[1], v.a[0] - v.vertex[0]);
	const a2 = Math.atan2(v.b[1] - v.vertex[1], v.b[0] - v.vertex[0]);
	let d = Math.abs(a1 - a2) * 180 / Math.PI;
	if (d > 180) d = 360 - d;
	return d;
}
/** Clip an infinite line or ray to a frame rectangle (frame units). */
function clipLine(l, x0, x1, y0, y1) {
	if (l.extent === "segment") return [l.a, l.b];
	const dx = l.b[0] - l.a[0];
	const dy = l.b[1] - l.a[1];
	let tMin = l.extent === "ray" ? 0 : -Infinity;
	let tMax = Infinity;
	const clip = (p, q) => {
		if (Math.abs(p) < EPS) return q >= 0;
		const r = q / p;
		if (p < 0) {
			if (r > tMax) return false;
			if (r > tMin) tMin = r;
		} else {
			if (r < tMin) return false;
			if (r < tMax) tMax = r;
		}
		return true;
	};
	if (!clip(-dx, l.a[0] - x0) || !clip(dx, x1 - l.a[0]) || !clip(-dy, l.a[1] - y0) || !clip(dy, y1 - l.a[1])) return null;
	if (!Number.isFinite(tMin) || !Number.isFinite(tMax)) return null;
	return [[l.a[0] + tMin * dx, l.a[1] + tMin * dy], [l.a[0] + tMax * dx, l.a[1] + tMax * dy]];
}

//#endregion
//#region ../lecture-engine/src/util/colors.ts
const NAMED = {
	black: "#000000",
	white: "#ffffff",
	red: "#ff0000",
	green: "#008000",
	lime: "#00ff00",
	blue: "#0000ff",
	navy: "#000080",
	yellow: "#ffff00",
	gold: "#ffd700",
	orange: "#ffa500",
	pink: "#ffc0cb",
	magenta: "#ff00ff",
	fuchsia: "#ff00ff",
	purple: "#800080",
	violet: "#ee82ee",
	cyan: "#00ffff",
	aqua: "#00ffff",
	teal: "#008080",
	brown: "#a52a2a",
	gray: "#808080",
	grey: "#808080",
	silver: "#c0c0c0",
	darkgray: "#a9a9a9",
	lightgray: "#d3d3d3",
	crimson: "#dc143c",
	maroon: "#800000",
	olive: "#808000",
	skyblue: "#87ceeb",
	steelblue: "#4682b4",
	royalblue: "#4169e1",
	darkred: "#8b0000",
	darkgreen: "#006400",
	darkblue: "#00008b",
	tomato: "#ff6347",
	coral: "#ff7f50",
	salmon: "#fa8072"
};
/** Parse a CSS color to RGB 0–255, or null for none/transparent/unknown. */
function parseCssColor(value) {
	const v = value.trim().toLowerCase();
	if (v === "" || v === "none" || v === "transparent" || v === "currentcolor" || v === "inherit") return null;
	const hex = NAMED[v] ?? v;
	let m = /^#([0-9a-f]{3})$/u.exec(hex);
	if (m !== null) {
		const s = m[1];
		return [
			parseInt(s[0] + s[0], 16),
			parseInt(s[1] + s[1], 16),
			parseInt(s[2] + s[2], 16)
		];
	}
	m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/u.exec(hex);
	if (m !== null) {
		const s = m[1];
		return [
			parseInt(s.slice(0, 2), 16),
			parseInt(s.slice(2, 4), 16),
			parseInt(s.slice(4, 6), 16)
		];
	}
	m = /^rgba?\(\s*([\d.]+)%?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/u.exec(v);
	if (m !== null) return [
		Number(m[1]),
		Number(m[2]),
		Number(m[3])
	];
	return null;
}
/** Nearest palette token by hue; dark, light and gray colors become chalk or dim. */
function cssToToken(value) {
	const rgb = parseCssColor(value);
	if (rgb === null) return null;
	const [r, g, b] = rgb.map((c) => c / 255);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if ((max === min ? 0 : l > .5 ? (max - min) / (2 - max - min) : (max - min) / (max + min)) < .2 || max - min < .12) return l > .35 && l < .7 ? "dim" : "chalk";
	let h = 0;
	if (max === r) h = ((g - b) / (max - min) + 6) % 6;
	else if (max === g) h = (b - r) / (max - min) + 2;
	else h = (r - g) / (max - min) + 4;
	h *= 60;
	if (h < 15 || h >= 345) return l > .75 ? "pink" : "red";
	if (h < 40) return "orange";
	if (h < 70) return "yellow";
	if (h < 165) return "green";
	if (h < 260) return "blue";
	if (h < 345) return "pink";
	return "chalk";
}

//#endregion
//#region ../lecture-engine/src/text/font-tables.ts
/**
* Generated by scripts/build-font-data.ts. Do not edit.
* Advance widths in thousandths of an em, run-length encoded as [firstCodePoint, count, ...widths].
* hand: Patrick Hand (SIL OFL 1.1, latin subset, bundled). print: Arimo, metric-compatible with Arial/Liberation Sans.
*/
const HAND_ASCENT = 1042;
const HAND_ADVANCES = [
	32,
	95,
	230,
	247,
	303,
	457,
	507,
	643,
	530,
	164,
	334,
	364,
	404,
	480,
	202,
	404,
	214,
	423,
	448,
	363,
	468,
	448,
	375,
	423,
	399,
	495,
	433,
	367,
	232,
	232,
	396,
	572,
	400,
	368,
	550,
	488,
	507,
	548,
	475,
	442,
	375,
	480,
	468,
	235,
	370,
	523,
	372,
	595,
	532,
	556,
	481,
	655,
	454,
	459,
	468,
	550,
	562,
	616,
	601,
	442,
	507,
	303,
	420,
	296,
	370,
	571,
	220,
	392,
	412,
	388,
	390,
	398,
	359,
	445,
	420,
	224,
	235,
	415,
	266,
	680,
	452,
	403,
	428,
	463,
	385,
	385,
	344,
	400,
	400,
	463,
	448,
	423,
	428,
	339,
	176,
	328,
	529,
	160,
	21,
	230,
	214,
	424,
	550,
	692,
	464,
	170,
	384,
	404,
	759,
	289,
	478,
	484,
	404,
	760,
	400,
	232,
	475,
	230,
	220,
	247,
	182,
	74,
	500,
	200,
	400,
	200,
	299,
	508,
	535,
	586,
	536,
	375,
	488,
	488,
	488,
	488,
	488,
	488,
	661,
	548,
	442,
	442,
	442,
	442,
	235,
	235,
	235,
	235,
	589,
	532,
	556,
	556,
	556,
	556,
	556,
	490,
	568,
	550,
	550,
	550,
	550,
	442,
	492,
	529,
	392,
	392,
	392,
	392,
	392,
	392,
	682,
	388,
	398,
	398,
	398,
	398,
	224,
	224,
	224,
	224,
	463,
	452,
	403,
	403,
	403,
	403,
	403,
	519,
	420,
	400,
	400,
	400,
	400,
	423,
	454,
	423,
	305,
	1,
	224,
	338,
	2,
	775,
	687,
	700,
	1,
	247,
	710,
	1,
	325,
	730,
	1,
	202,
	732,
	1,
	400,
	768,
	2,
	0,
	0,
	771,
	1,
	0,
	777,
	1,
	0,
	803,
	1,
	0,
	8211,
	2,
	420,
	648,
	8216,
	3,
	190,
	220,
	208,
	8220,
	3,
	315,
	303,
	298,
	8226,
	1,
	352,
	8230,
	1,
	571,
	8249,
	2,
	304,
	300,
	8260,
	1,
	612,
	8364,
	1,
	481,
	8482,
	1,
	476,
	8722,
	1,
	472
];
const PRINT_ADVANCES = [
	32,
	95,
	278,
	278,
	355,
	556,
	556,
	889,
	667,
	191,
	333,
	333,
	389,
	584,
	278,
	333,
	278,
	278,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	278,
	278,
	584,
	584,
	584,
	556,
	1015,
	667,
	667,
	722,
	722,
	667,
	611,
	778,
	722,
	278,
	500,
	667,
	556,
	833,
	722,
	778,
	667,
	778,
	722,
	667,
	611,
	722,
	667,
	944,
	667,
	667,
	611,
	278,
	278,
	278,
	469,
	556,
	333,
	556,
	556,
	500,
	556,
	556,
	278,
	556,
	556,
	222,
	222,
	500,
	222,
	833,
	556,
	556,
	556,
	556,
	333,
	500,
	278,
	556,
	500,
	722,
	500,
	500,
	500,
	334,
	260,
	334,
	584,
	160,
	96,
	278,
	333,
	556,
	556,
	556,
	556,
	260,
	556,
	333,
	737,
	370,
	556,
	584,
	333,
	737,
	552,
	400,
	549,
	333,
	333,
	333,
	576,
	537,
	333,
	333,
	333,
	365,
	556,
	834,
	834,
	834,
	611,
	667,
	667,
	667,
	667,
	667,
	667,
	1e3,
	722,
	667,
	667,
	667,
	667,
	278,
	278,
	278,
	278,
	722,
	722,
	778,
	778,
	778,
	778,
	778,
	584,
	778,
	722,
	722,
	722,
	722,
	667,
	667,
	611,
	556,
	556,
	556,
	556,
	556,
	556,
	889,
	500,
	556,
	556,
	556,
	556,
	278,
	278,
	278,
	278,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	549,
	611,
	556,
	556,
	556,
	556,
	500,
	556,
	500,
	305,
	1,
	278,
	338,
	2,
	1e3,
	944,
	699,
	2,
	222,
	222,
	710,
	1,
	333,
	730,
	1,
	333,
	732,
	1,
	333,
	768,
	2,
	0,
	0,
	771,
	2,
	0,
	0,
	776,
	2,
	0,
	0,
	803,
	1,
	0,
	809,
	1,
	0,
	8194,
	1,
	500,
	8201,
	1,
	200,
	8203,
	1,
	0,
	8211,
	2,
	556,
	1e3,
	8216,
	3,
	222,
	222,
	222,
	8220,
	3,
	333,
	333,
	333,
	8226,
	1,
	350,
	8230,
	1,
	1e3,
	8242,
	2,
	188,
	354,
	8249,
	2,
	333,
	333,
	8260,
	1,
	167,
	8364,
	1,
	556,
	8482,
	1,
	1e3,
	8593,
	1,
	500,
	8595,
	1,
	500,
	8722,
	1,
	584,
	8725,
	1,
	167
];

//#endregion
//#region ../lecture-engine/src/text/metrics.ts
/** Line height as a multiple of the font size. */
const LINE_HEIGHT = 1.35;
/** Cell width of `mono` and of unknown characters, in em. */
const MONO_ADVANCE = .6;
const FALLBACK_ADVANCE = .6;
function decode(table) {
	const out = /* @__PURE__ */ new Map();
	let i = 0;
	while (i < table.length) {
		const first = table[i];
		const count = table[i + 1];
		for (let k = 0; k < count; k += 1) out.set(first + k, table[i + 2 + k] / 1e3);
		i += 2 + count;
	}
	return out;
}
const HAND = decode(HAND_ADVANCES);
const PRINT = decode(PRINT_ADVANCES);
/**
* Advances in em of symbols the handwriting face lacks, as Edge on Windows draws them: the browser takes them from a
* system font of the hand stack (KaiTi for the Greek capitals, otherwise the system's symbol fallback), so another
* machine may draw them wider still. Measured with `.work/tex/symbols/measure.mjs`; only symbols whose ink overflowed
* the 0.6 em cell by more than 0.04 em are listed, at the advance the font gives them (✓ at its ink plus room). Greek
* letters, √, ∫, ∂ and the like fit their cell and keep it. Scenes from engine 0.8 on (see Era.typography).
*/
const SYMBOL_ADVANCES = /* @__PURE__ */ new Map([
	["→", 1],
	["←", 1],
	["↔", 1],
	["⇒", 1],
	["⇐", 1],
	["⇔", 1],
	["⟺", 1.18],
	["≈", 1],
	["≠", 1],
	["≤", 1],
	["≥", 1],
	["∉", 1],
	["∀", 1],
	["∞", 1],
	["∴", 1],
	["∵", 1],
	["∠", 1],
	["⊥", 1],
	["∥", 1],
	["✓", .77],
	["★", 1],
	["⚠", 1],
	["○", 1],
	["△", 1],
	["①", 1],
	["②", 1],
	["③", 1],
	["℃", 1],
	["‰", 1]
]);
const FONT_VERTICAL = {
	hand: {
		ascent: HAND_ASCENT / 1e3,
		descent: 312 / 1e3
	},
	print: {
		ascent: 905 / 1e3,
		descent: 212 / 1e3
	},
	mono: {
		ascent: .8,
		descent: .2
	}
};
/** True for characters laid out in a full 1 em cell. */
function isWide(cp) {
	return cp >= 4352 && cp <= 4447 || cp >= 11904 && cp <= 12350 || cp >= 12353 && cp <= 13311 || cp >= 13312 && cp <= 19903 || cp >= 19968 && cp <= 40959 || cp >= 43360 && cp <= 43391 || cp >= 44032 && cp <= 55203 || cp >= 63744 && cp <= 64255 || cp >= 65072 && cp <= 65103 || cp >= 65280 && cp <= 65376 || cp >= 65504 && cp <= 65510 || cp >= 131072 && cp <= 262141;
}
function charClass(ch) {
	const cp = ch.codePointAt(0) ?? 0;
	if (ch === " " || ch === "	" || cp === 160 || cp === 12288) return cp === 12288 ? "cjk" : "space";
	if (isWide(cp)) return "cjk";
	if (cp < 592 || cp >= 7680 && cp <= 7935 || cp >= 8192 && cp <= 8303) return "latin";
	return "other";
}
/**
* Advance width in em of one character in a font.
* @param symbols - take the measured advances of symbols the face lacks (SYMBOL_ADVANCES), as scenes from engine 0.8 do.
*/
function advance(ch, font, symbols = false) {
	const cp = ch.codePointAt(0) ?? 0;
	if (isWide(cp)) return 1;
	if (font === "mono") return MONO_ADVANCE;
	const table = font === "hand" ? HAND : PRINT;
	const value = table.get(cp);
	if (value !== void 0) return value;
	if (cp === 9) return 4 * (table.get(32) ?? .25);
	if (symbols && font === "hand") return SYMBOL_ADVANCES.get(ch) ?? .6;
	return FALLBACK_ADVANCE;
}
/**
* Bold has no face of its own: the hand face has one weight, and a browser's synthetic bold differs between browsers
* and closed the counters of digits and the gaps between narrow letters under any outline. A bold narrow glyph (Latin,
* digits, Greek, symbols) is the plain glyph with a round outline of this many em, and its advance grows as much, so
* bold keeps the spacing of plain text.
*/
const BOLD_OUTLINE = .04;
/** Advance width in em of one character of bold text (see {@link BOLD_OUTLINE}). @param symbols - see {@link advance}. */
function boldAdvance(ch, font, symbols = false) {
	const plain = advance(ch, font, symbols);
	if (font === "mono") return plain;
	const cls = charClass(ch);
	return cls === "cjk" || cls === "space" ? plain * 1.03 : plain + BOLD_OUTLINE;
}
/**
* The face of a character a math font lacks, given the size MathJax picks for such text (matched to the math font's
* x-height). Wide characters (CJK, kana, hangul, full-width forms) are written in the hand face at the full size of
* the math around them, like the board's prose; anything else keeps the print face at MathJax's size.
*/
function mathTextFace(ch, fallbackSize) {
	if (isWide(ch.codePointAt(0) ?? 0)) return {
		font: "hand",
		size: 1,
		w: advance(ch, "hand")
	};
	return {
		font: "print",
		size: fallbackSize,
		w: advance(ch, "print") * fallbackSize
	};
}
/** Write-on time weight of one character in ms at normal speed (timing model v1). */
function writeMs(ch) {
	const c = charClass(ch);
	if (c === "space") return 0;
	return c === "cjk" ? 120 : 45;
}

//#endregion
//#region ../lecture-engine/src/text/typeset.ts
const blank = (ch) => ch === void 0 || /\s/u.test(ch);
/** Length of the run of asterisks that starts at `at`. */
const stars = (source, at) => {
	let n = 0;
	while (source[at + n] === "*") n += 1;
	return n;
};
/**
* Whether a run of asterisks opens bold text: a word follows, and a run at least as long closes it later. Asterisks
* behind a number are significance marks (`.08*** and .31***`), so a pair with a digit before both ends opens nothing.
*/
function opensBold(source, at, count) {
	if (count > 3 || blank(source[at + count])) return false;
	for (let i = source.indexOf("**", at + count); i >= 0;) {
		const n = stars(source, i);
		if (n >= count && !blank(source[i - 1])) return !(/\d/u.test(source[at - 1] ?? "") && /\d/u.test(source[i - 1]));
		i = source.indexOf("**", i + n);
	}
	return false;
}
/** Parse rich text into lines of segments. Offsets index the plain text (markup removed, TeX kept). */
function parseRich(source) {
	const lines = [[]];
	let plain = "";
	/** Asterisks that opened the bold text; 0 outside it. */
	let bold = 0;
	let i = 0;
	let buffer = "";
	let bufferStart = 0;
	const flush = () => {
		if (buffer !== "") lines[lines.length - 1].push({
			t: "text",
			s: buffer,
			bold: bold > 0,
			o: bufferStart
		});
		buffer = "";
	};
	const add = (ch) => {
		if (buffer === "") bufferStart = plain.length;
		buffer += ch;
		plain += ch;
	};
	while (i < source.length) {
		const ch = source[i];
		if (ch === "\\" && (source[i + 1] === "$" || source[i + 1] === "*")) {
			add(source[i + 1]);
			i += 2;
			continue;
		}
		if (ch === "\r") {
			i += 1;
			continue;
		}
		if (ch === "\n") {
			flush();
			lines.push([]);
			plain += "\n";
			i += 1;
			continue;
		}
		if (ch === "*" && source[i + 1] === "*") {
			const count = stars(source, i);
			const closes = bold > 0 && count >= bold && !blank(source[i - 1]);
			const opens = bold === 0 && opensBold(source, i, count);
			for (let k = closes ? bold : opens ? count : 0; k < count; k += 1) add("*");
			if (closes || opens) {
				flush();
				bold = closes ? 0 : count;
			}
			i += count;
			continue;
		}
		if (ch === "$") {
			const mark = source[i + 1] === "$" ? "$$" : "$";
			const end = source.indexOf(mark, i + mark.length);
			if (end > i + mark.length) {
				flush();
				const tex = source.slice(i + mark.length, end);
				lines[lines.length - 1].push({
					t: "math",
					tex,
					o: plain.length
				});
				plain += tex;
				i = end + mark.length;
				continue;
			}
		}
		add(ch);
		i += 1;
	}
	flush();
	return {
		lines,
		plain
	};
}
const NO_START = /* @__PURE__ */ new Set([..."，。、；：！？）」』】》〉”’,.;:!?)]}%…—·"]);
const NO_END = /* @__PURE__ */ new Set([..."（「『【《〈“‘([{"]);
function atomsOf(segments, opts) {
	const atoms = [];
	const em = opts.size;
	for (const seg of segments) {
		if (seg.t === "math") {
			const layout = opts.math.layout(opts.strict === true ? tidyTex(seg.tex) : seg.tex, false);
			atoms.push({
				kind: "math",
				width: layout.width * em,
				bold: false,
				math: layout,
				o: seg.o,
				tex: seg.tex
			});
			continue;
		}
		const bold = seg.bold || opts.bold === true;
		const strict = opts.strict === true;
		let word = [];
		let offset = seg.o;
		const flushWord = () => {
			if (word.length > 0) atoms.push({
				kind: "chars",
				width: word.reduce((s, c) => s + c.w, 0),
				chars: word,
				bold,
				o: word[0].o
			});
			word = [];
		};
		for (const ch of seg.s) {
			const cls = charClass(ch);
			const w = (!bold ? advance(ch, opts.font, strict) : opts.legacyBold === true ? advance(ch, opts.font) * (opts.font === "mono" ? 1 : 1.03) : boldAdvance(ch, opts.font, strict)) * em;
			const joins = atoms.length > 0 && atoms[atoms.length - 1].kind === "chars" && (!strict || atoms[atoms.length - 1].bold === bold);
			if (cls === "space") {
				flushWord();
				atoms.push({
					kind: "space",
					width: w,
					bold,
					o: offset
				});
			} else if (cls === "cjk") {
				if (NO_START.has(ch) && word.length === 0 && joins) {
					const prev = atoms.pop();
					atoms.push({
						...prev,
						width: prev.width + w,
						chars: [...prev.chars, {
							ch,
							w,
							o: offset
						}]
					});
				} else {
					flushWord();
					word = [{
						ch,
						w,
						o: offset
					}];
					if (!NO_END.has(ch)) flushWord();
				}
			} else if (NO_START.has(ch) && word.length === 0 && joins) {
				const prev = atoms.pop();
				atoms.push({
					...prev,
					width: prev.width + w,
					chars: [...prev.chars, {
						ch,
						w,
						o: offset
					}]
				});
			} else word.push({
				ch,
				w,
				o: offset
			});
			offset += ch.length;
		}
		flushWord();
	}
	return atoms;
}
/**
* TeX as MathJax reads it: the text argument of `\colorbox` and `\fcolorbox` is text already, so a `\text{…}` in it
* would be written out literally (scenes from engine 0.8).
*/
function tidyTex(tex) {
	return tex.replace(/\\(colorbox\{[^{}]*\}|fcolorbox\{[^{}]*\}\{[^{}]*\})\{\\text\{([^{}]*)\}\}/gu, (_all, box, text) => `\\${box}{${text}}`);
}
/** Split an atom that is wider than the line into character chunks. */
function splitAtom(atom, maxWidth) {
	if (atom.kind !== "chars" || atom.chars === void 0 || atom.chars.length < 2) return [atom];
	const out = [];
	let chunk = [];
	let width = 0;
	for (const c of atom.chars) {
		if (chunk.length > 0 && width + c.w > maxWidth) {
			out.push({
				...atom,
				chars: chunk,
				width,
				o: chunk[0].o
			});
			chunk = [];
			width = 0;
		}
		chunk.push(c);
		width += c.w;
	}
	if (chunk.length > 0) out.push({
		...atom,
		chars: chunk,
		width,
		o: chunk[0].o
	});
	return out;
}
/**
* Whether a line may not break between `a` and `b`: a formula and the punctuation touching it stay together; with
* `strict` (see TypesetOptions) also any closing punctuation and what stands before it, and any opening punctuation
* and what follows, so 「；」 never starts a line after a number nor 「（」 ends one.
*/
function glued(a, b, strict) {
	if (a.kind === "math" && b.kind === "chars") return NO_START.has(b.chars[0].ch);
	if (a.kind === "chars" && b.kind === "math") return NO_END.has(a.chars.at(-1).ch);
	if (strict && a.kind === "chars" && b.kind === "chars") return NO_START.has(b.chars[0].ch) || NO_END.has(a.chars.at(-1).ch);
	return false;
}
/**
* Whether the line may not break between atoms `i - 1` and `i`: see glued; with `strict` also across spaces next to
* the punctuation, so 「（ hello ）」 neither ends a line with its bracket nor starts one with the other.
*/
function gluedAt(atoms, i, strict) {
	if (glued(atoms[i - 1], atoms[i], strict)) return true;
	if (!strict || atoms[i - 1].kind !== "space" && atoms[i].kind !== "space") return false;
	let l = i - 1;
	while (l >= 0 && atoms[l].kind === "space") l -= 1;
	let r = i;
	while (r < atoms.length && atoms[r].kind === "space") r += 1;
	const left = atoms[l];
	const right = atoms[r];
	return left?.kind === "chars" && NO_END.has(left.chars.at(-1).ch) || right?.kind === "chars" && NO_START.has(right.chars[0].ch);
}
/** Lay out rich text. @throws for invalid inline TeX (the message starts with "TeX:"). */
function typeset(source, opts) {
	const { lines: richLines, plain } = parseRich(source);
	const em = opts.size;
	const lineGap = LINE_HEIGHT * em;
	const runs = [];
	let y = 0;
	let maxW = 0;
	let ms = 0;
	let lineCount = 0;
	let overflow = false;
	const laid = [];
	for (const segments of richLines) {
		const atoms = atomsOf(segments, opts).flatMap((a) => a.width > opts.maxWidth ? splitAtom(a, opts.maxWidth) : [a]);
		const groups = [];
		atoms.forEach((atom, i) => {
			if (i > 0 && gluedAt(atoms, i, opts.strict === true)) groups.at(-1).push(atom);
			else groups.push([atom]);
		});
		for (let g = groups.length - 1; g >= 0; g--) if (groups[g].length > 1 && groups[g].reduce((sum, atom) => sum + atom.width, 0) > opts.maxWidth + .01) groups.splice(g, 1, ...groups[g].map((atom) => [atom]));
		let line = [];
		let width = 0;
		const push = () => {
			while (line.length > 0 && line[line.length - 1].kind === "space") {
				width -= line[line.length - 1].width;
				line.pop();
			}
			laid.push({
				atoms: line,
				width
			});
			line = [];
			width = 0;
		};
		for (const group of groups) {
			const first = group[0], total = group.reduce((sum, atom) => sum + atom.width, 0);
			if (first.kind === "space" && line.length === 0) continue;
			if (line.length > 0 && width + total > opts.maxWidth + .01 && first.kind !== "space") push();
			if (total > opts.maxWidth + .01) overflow = true;
			for (const atom of group) {
				line.push(atom);
				width += atom.width;
			}
		}
		push();
	}
	for (const { atoms, width } of laid) {
		let ascent = 1 * em;
		let descent = (LINE_HEIGHT - 1) * em;
		for (const a of atoms) if (a.math !== void 0) {
			ascent = Math.max(ascent, a.math.ascent * em + .12 * em);
			descent = Math.max(descent, a.math.descent * em + .12 * em);
		}
		const baseline = y + ascent;
		const shift = opts.align === "center" ? "center" : opts.align === "end" ? "end" : "start";
		lineCount += 1;
		maxW = Math.max(maxW, width);
		let x = 0;
		let current = null;
		const lineRuns = [];
		const closeText = () => {
			if (current !== null && current.glyphs.length > 0) lineRuns.push({
				font: opts.font,
				size: em,
				x: current.x,
				y: baseline,
				glyphs: current.glyphs,
				color: opts.color,
				...current.bold ? { bold: true } : {}
			});
			current = null;
		};
		for (const atom of atoms) {
			if (atom.kind === "math" && atom.math !== void 0) {
				closeText();
				const glyphs = atom.math.glyphs.map((g) => {
					const base = {
						ch: g.ch,
						x: g.box[0] * em,
						w: g.box[2] * em,
						v: [g.box[1] * em, g.box[3] * em],
						o: atom.o,
						...g.part === void 0 ? {} : { part: g.part },
						...g.color === void 0 ? {} : { color: g.color },
						...g.alpha === void 0 ? {} : { alpha: g.alpha },
						...g.text === void 0 ? {} : { text: mathText(g.text, em) }
					};
					return g.d === void 0 ? base : {
						...base,
						d: scalePath(g.d, em)
					};
				});
				lineRuns.push({
					font: "math",
					size: em,
					x,
					y: baseline,
					glyphs,
					color: opts.color
				});
				ms += glyphs.length * 90;
				x += atom.width;
				continue;
			}
			if (atom.kind === "space") {
				if (current !== null) current.glyphs.push({
					ch: " ",
					x: x - current.x,
					w: atom.width,
					o: atom.o
				});
				x += atom.width;
				continue;
			}
			if (current === null || current.bold !== atom.bold) {
				closeText();
				current = {
					glyphs: [],
					bold: atom.bold,
					x
				};
			}
			const run = current;
			for (const c of atom.chars ?? []) {
				run.glyphs.push({
					ch: c.ch,
					x: x - run.x,
					w: c.w,
					o: c.o,
					...opts.part === void 0 ? {} : { part: opts.part }
				});
				ms += writeMs(c.ch);
				x += c.w;
			}
		}
		closeText();
		for (const run of lineRuns) runs.push(shiftRun(run, shift === "start" ? 0 : 0));
		y += Math.max(lineGap, ascent + descent);
	}
	return {
		runs,
		width: maxW,
		height: Math.max(y, lineGap),
		writeMs: ms,
		lines: lineCount,
		overflow,
		plain
	};
}
function shiftRun(run, dx) {
	return dx === 0 ? run : {
		...run,
		x: run.x + dx
	};
}
/** Re-align typeset runs inside a box of width `boxWidth` (lines are grouped by baseline). */
function alignRuns(runs, boxWidth, align) {
	if (align === "start") return [...runs];
	const byLine = /* @__PURE__ */ new Map();
	for (const run of runs) {
		const list = byLine.get(run.y) ?? [];
		list.push(run);
		byLine.set(run.y, list);
	}
	const out = [];
	for (const list of byLine.values()) {
		const last = list[list.length - 1];
		const lastGlyph = last.glyphs[last.glyphs.length - 1];
		const lineWidth = last.x + (lastGlyph === void 0 ? 0 : lastGlyph.x + lastGlyph.w);
		const dx = align === "center" ? (boxWidth - lineWidth) / 2 : boxWidth - lineWidth;
		for (const run of list) out.push(shiftRun(run, dx));
	}
	return out;
}
/** Translate all runs (used when an element's content is offset inside its box). */
function offsetRuns(runs, dx, dy) {
	return runs.map((run) => ({
		...run,
		x: run.x + dx,
		y: run.y + dy
	}));
}
/** Scale a path of absolute M/L/C/Q/Z commands by a factor without reparsing curves. */
function scalePath(d, factor) {
	return d.replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu, (n) => fmt(Number(n) * factor, 2));
}
/** A formula's text item as a glyph's text at a scale: face, font size and baseline offset for the renderers. */
function mathText(text, factor) {
	return {
		font: text.font,
		size: text.size * factor,
		dy: text.y * factor,
		...text.bold === true ? { bold: true } : {}
	};
}

//#endregion
//#region ../lecture-engine/src/engine/build-graphics.ts
const DRAW_MS_PER_UNIT = .6;
function strokeInk(segs, width, color, extra = {}) {
	const length = flatten(segs).length;
	return {
		t: "stroke",
		d: pathToD(segs),
		length,
		width,
		color,
		ms: length * DRAW_MS_PER_UNIT,
		...extra.dash === true ? { dash: true } : {},
		...extra.fill === void 0 ? {} : {
			fill: extra.fill,
			fillAlpha: extra.fillAlpha ?? .22
		},
		...extra.part === void 0 ? {} : { part: extra.part }
	};
}
function fillInk(segs, color, alpha) {
	return {
		t: "fill",
		d: pathToD(segs),
		color,
		ms: 60,
		...alpha === void 0 ? {} : { alpha }
	};
}
/**
* A single-line label as a glyph run with its baseline-left origin chosen so the label box sits at `box`.
* @param symbols - measured symbol advances (scenes from engine 0.8, see SYMBOL_ADVANCES).
*/
function labelRun(text, size, color, x, top, symbols = false) {
	const glyphs = [];
	let w = 0;
	let o = 0;
	for (const ch of text) {
		const a = advance(ch, "hand", symbols) * size;
		glyphs.push({
			ch,
			x: w,
			w: a,
			o
		});
		w += a;
		o += ch.length;
	}
	return {
		run: {
			font: "hand",
			size,
			x,
			y: top + 1 * size,
			glyphs,
			color
		},
		box: [
			x,
			top,
			w,
			LINE_HEIGHT * size
		]
	};
}
function labelSize(text, size, symbols = false) {
	let w = 0;
	for (const ch of text) w += advance(ch, "hand", symbols) * size;
	return [w, LINE_HEIGHT * size];
}
/** Measure once with the same inline TeX layout as board text. Reuse the runs when a parameter moves the label. */
/** @param strict - line breaks and symbol widths of scenes from engine 0.8 (see TypesetOptions.strict). */
function layoutLabel(text, size, color, math, strict = false) {
	const { width, height, runs } = typeset(text, {
		font: "hand",
		size,
		maxWidth: Infinity,
		align: "start",
		color,
		math,
		...strict ? { strict } : {}
	});
	const at = (x, y, ms = 200) => offsetRuns(runs, x, y).map((run) => ({
		t: "glyphs",
		run,
		ms: ms / runs.length
	}));
	return {
		width,
		height,
		at
	};
}
/** Smallest size a label inside a shape shrinks to. */
const LABEL_MIN = 18;
/**
* A label inside a box of `maxW`×`maxH`: one line at its size when it fits, else wrapped at the box's width, else
* smaller, down to {@link LABEL_MIN}. Lines are centred.
*/
function fitLabel(text, size, color, math, maxW, maxH, strict = false) {
	let s = size;
	const rules = strict ? { strict } : {};
	let t = typeset(text, {
		font: "hand",
		size: s,
		maxWidth: Math.max(s, maxW),
		align: "center",
		color,
		math,
		...rules
	});
	while ((t.width > maxW + .5 || t.height > maxH + .5) && s > LABEL_MIN) {
		s = Math.max(LABEL_MIN, s - 2);
		t = typeset(text, {
			font: "hand",
			size: s,
			maxWidth: Math.max(s, maxW),
			align: "center",
			color,
			math,
			...rules
		});
	}
	const runs = alignRuns(t.runs, t.width, "center");
	const at = (x, y, ms = 200) => offsetRuns(runs, x, y).map((run) => ({
		t: "glyphs",
		run,
		ms: ms / runs.length
	}));
	return {
		width: t.width,
		height: t.height,
		fits: t.width <= maxW + .5 && t.height <= maxH + .5,
		at
	};
}
/** Place a w×h label next to an anchor rect in a direction, `gap` units away. */
function besideRect(anchor, dir, w, h, gap) {
	const [cx, cy] = center(anchor);
	const r = anchor[0] + anchor[2];
	const b = anchor[1] + anchor[3];
	switch (dir) {
		case "n": return [
			cx - w / 2,
			anchor[1] - gap - h,
			w,
			h
		];
		case "s": return [
			cx - w / 2,
			b + gap,
			w,
			h
		];
		case "e": return [
			r + gap,
			cy - h / 2,
			w,
			h
		];
		case "w": return [
			anchor[0] - gap - w,
			cy - h / 2,
			w,
			h
		];
		case "ne": return [
			r + gap * .5,
			anchor[1] - h + gap * .2,
			w,
			h
		];
		case "nw": return [
			anchor[0] - gap * .5 - w,
			anchor[1] - h + gap * .2,
			w,
			h
		];
		case "se": return [
			r + gap * .5,
			b - gap * .2,
			w,
			h
		];
		case "sw": return [
			anchor[0] - gap * .5 - w,
			b - gap * .2,
			w,
			h
		];
	}
}
/** Shift board-coordinate ink into element-local coordinates. */
function localize(inks, dx, dy) {
	if (dx === 0 && dy === 0) return [...inks];
	const m = translate(-dx, -dy);
	return inks.map((ink) => {
		switch (ink.t) {
			case "glyphs": return {
				...ink,
				run: {
					...ink.run,
					x: ink.run.x - dx,
					y: ink.run.y - dy
				}
			};
			case "stroke": return {
				...ink,
				d: pathToD(transformPath(parsePath(ink.d), m))
			};
			case "fill": return {
				...ink,
				d: pathToD(transformPath(parsePath(ink.d), m))
			};
			case "image": return {
				...ink,
				rect: [
					ink.rect[0] - dx,
					ink.rect[1] - dy,
					ink.rect[2],
					ink.rect[3]
				]
			};
			case "placeholder": return {
				...ink,
				rect: [
					ink.rect[0] - dx,
					ink.rect[1] - dy,
					ink.rect[2],
					ink.rect[3]
				]
			};
		}
	});
}
/** Bounds of board-coordinate ink. */
function inkBounds(inks) {
	const rects = [];
	for (const ink of inks) if (ink.t === "glyphs") {
		const run = ink.run;
		const last = run.glyphs[run.glyphs.length - 1];
		if (last === void 0) continue;
		const first = run.glyphs[0];
		rects.push([
			run.x + first.x,
			run.y - 1 * run.size,
			last.x + last.w - first.x,
			LINE_HEIGHT * run.size
		]);
	} else if (ink.t === "stroke" || ink.t === "fill") {
		const b = pathBounds(parsePath(ink.d));
		const pad = ink.t === "stroke" ? ink.width / 2 + 1 : 0;
		rects.push([
			b[0] - pad,
			b[1] - pad,
			b[2] + 2 * pad,
			b[3] + 2 * pad
		]);
	} else rects.push(ink.rect);
	return unionAll(rects);
}
function niceStep(span) {
	const raw = span / 8;
	const p = 10 ** Math.floor(Math.log10(raw));
	const m = raw / p;
	return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
const trimZeros = (s) => s.includes(".") ? s.replace(/0+$/u, "").replace(/\.$/u, "") : s;
/** Decimals that write `x` exactly (0.125 → 3), at most 12. */
const decimalsOf = (x) => {
	if (x === 0) return 0;
	for (let d = 0; d <= 12; d += 1) {
		const y = Math.abs(x) * 10 ** d;
		const r = Math.round(y);
		if (r !== 0 && Math.abs(y - r) <= 1e-9 * y) return d;
	}
	return 12;
};
/**
* Whether an axis writes its ticks as powers of ten: all its numbers below a thousandth with more than three
* decimals, or reaching a million with a mantissa of at most three decimals; an axis of 10⁸ … 10⁸ + 8 keeps its digits.
*/
function tickSci(lo, hi, step) {
	const big = Math.max(Math.abs(lo), Math.abs(hi));
	if (big === 0) return false;
	if (big < .001) return decimalsOf(step) > 3;
	return big >= 1e6 && decimalsOf(step / 10 ** Math.floor(Math.log10(big) + 1e-9)) <= 3;
}
/**
* A tick value with the precision its step needs: 0.25 steps get two decimals, 10⁻⁵ steps no row of zeros. With
* `sci`, for axes whose numbers reach a million or whose step is below a thousandth, the value is a mantissa times a
* power of ten (2×10⁻⁵, 1.5×10⁶) instead of zeros or twenty digits.
*/
function tickText(v, step, sci) {
	const s = Math.abs(step);
	if (Math.abs(v) < s * 1e-6) return { text: "0" };
	if (!sci) return { text: trimZeros(v.toFixed(decimalsOf(s))) };
	let exp = Math.floor(Math.log10(Math.abs(v)) + 1e-9);
	const digits = decimalsOf(s / 10 ** exp);
	let mantissa = Number((v / 10 ** exp).toFixed(digits));
	if (Math.abs(mantissa) >= 10) {
		mantissa /= 10;
		exp += 1;
	}
	return {
		text: `${trimZeros(mantissa.toFixed(digits))}×10`,
		exp: String(exp)
	};
}
function frameToBoard(map, p) {
	const [ax, ay, aw, ah] = map.area;
	return [ax + (p[0] - map.x0) / (map.x1 - map.x0) * aw, ay + ah - (p[1] - map.y0) / (map.y1 - map.y0) * ah];
}
/** Board units per axes unit along x and along y. */
function frameScale(map) {
	return [map.area[2] / (map.x1 - map.x0), map.area[3] / (map.y1 - map.y0)];
}
/** The affine map {@link frameToBoard} applies, for path data written in axes units (y flips). */
function frameMatrix(map) {
	const [sx, sy] = frameScale(map);
	const [ax, ay, , ah] = map.area;
	return [
		sx,
		0,
		0,
		-sy,
		ax - map.x0 * sx,
		ay + ah + map.y0 * sy
	];
}
/** Strokes lying on the edge of the axes area are inside it. */
const CLIP_SLACK = .5;
/** Parameters along p→q of the part inside the rect (Liang–Barsky), or null when it misses. */
function clipSegment(p, q, x0, y0, x1, y1) {
	const dx = q[0] - p[0];
	const dy = q[1] - p[1];
	let t0 = 0;
	let t1 = 1;
	for (const [a, b] of [
		[-dx, p[0] - x0],
		[dx, x1 - p[0]],
		[-dy, p[1] - y0],
		[dy, y1 - p[1]]
	]) {
		if (a === 0) {
			if (b < 0) return null;
			continue;
		}
		const r = b / a;
		if (a < 0) {
			if (r > t1) return null;
			if (r > t0) t0 = r;
		} else {
			if (r < t0) return null;
			if (r < t1) t1 = r;
		}
	}
	return t1 - t0 > 1e-9 ? [t0, t1] : null;
}
/** A closed polygon cut to the rect (Sutherland–Hodgman; the rect is convex, so any polygon works). */
function clipPolygon(points, x0, y0, x1, y1) {
	const cut = (pts, inside, cross) => {
		const out = [];
		for (let i = 0; i < pts.length; i += 1) {
			const cur = pts[i];
			const prev = pts[(i + pts.length - 1) % pts.length];
			if (inside(cur)) {
				if (!inside(prev)) out.push(cross(prev, cur));
				out.push(cur);
			} else if (inside(prev)) out.push(cross(prev, cur));
		}
		return out;
	};
	const atX = (x) => (a, b) => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])];
	const atY = (y) => (a, b) => [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y];
	let pts = points;
	pts = cut(pts, (p) => p[0] >= x0, atX(x0));
	pts = cut(pts, (p) => p[0] <= x1, atX(x1));
	pts = cut(pts, (p) => p[1] >= y0, atY(y0));
	return cut(pts, (p) => p[1] <= y1, atY(y1));
}
/**
* A simple polygon moved inward by `by` along its edge normals, each vertex where its two offset edges meet: a fill
* inside a stroked outline. A polygon too small for it comes back unchanged.
*/
function insetPolygon(points, by) {
	const n = points.length;
	const area = (pts) => pts.reduce((s, p, i) => {
		const q = pts[(i + 1) % pts.length];
		return s + p[0] * q[1] - q[0] * p[1];
	}, 0);
	const a0 = area(points);
	if (n < 3 || Math.abs(a0) < 1e-6) return [...points];
	const side = a0 > 0 ? 1 : -1;
	const edge = (i) => {
		const p = points[i];
		const q = points[(i + 1) % n];
		const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
		const u = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
		const normal = [-u[1] * side, u[0] * side];
		return {
			p: [p[0] + normal[0] * by, p[1] + normal[1] * by],
			u,
			normal
		};
	};
	const out = [];
	for (let i = 0; i < n; i += 1) {
		const a = edge((i + n - 1) % n);
		const b = edge(i);
		const cross = a.u[0] * b.u[1] - a.u[1] * b.u[0];
		if (Math.abs(cross) < 1e-6) {
			out.push(b.p);
			continue;
		}
		const t = ((b.p[0] - a.p[0]) * b.u[1] - (b.p[1] - a.p[1]) * b.u[0]) / cross;
		out.push([a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t]);
	}
	return Math.sign(area(out)) === Math.sign(a0) && Math.abs(area(out)) < Math.abs(a0) ? out : [...points];
}
/**
* Geometry cut to the axes area, the way plots are: the visible stroke pieces and, for a closed outline, the visible
* area to fill. Geometry inside the area comes back unchanged, so most shapes keep their exact curves.
* @returns `clipped` false when nothing was outside; `empty` when nothing is inside.
*/
function clipToArea(segs, area, closed) {
	const x0 = area[0] - CLIP_SLACK;
	const y0 = area[1] - CLIP_SLACK;
	const x1 = area[0] + area[2] + CLIP_SLACK;
	const y1 = area[1] + area[3] + CLIP_SLACK;
	const b = pathBounds(segs);
	if (b[0] >= x0 && b[1] >= y0 && b[0] + b[2] <= x1 && b[1] + b[3] <= y1) return {
		stroke: [...segs],
		clipped: false,
		empty: false
	};
	const stroke = [];
	const fill = [];
	for (const line of flatten(segs, 3).lines) {
		const pts = line.xs.map((x, i) => [x, line.ys[i]]);
		if (closed || line.closed) {
			const area = clipPolygon(pts, x0, y0, x1, y1);
			if (area.length >= 3) fill.push(...polylineSegs(area, true));
			pts.push(pts[0]);
		}
		let open = false;
		for (let i = 1; i < pts.length; i += 1) {
			const p = pts[i - 1];
			const q = pts[i];
			const t = clipSegment(p, q, x0, y0, x1, y1);
			if (t === null) {
				open = false;
				continue;
			}
			const at = (k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
			if (!open || t[0] > 0) stroke.push(["M", ...at(t[0])]);
			stroke.push(["L", ...at(t[1])]);
			open = t[1] >= 1;
		}
	}
	return {
		stroke,
		...fill.length > 0 ? { fill } : {},
		clipped: true,
		empty: stroke.length === 0
	};
}
const AXIS_MARGIN = {
	left: 58,
	right: 30,
	top: 30,
	bottom: 46
};
/** Axes that draw nothing: hidden as a whole, or both axes hidden. Their units still place what names them. */
const axesHidden = (spec) => spec.hidden === true || spec.x.hidden === true && spec.y.hidden === true;
/**
* @param fill - placed by cells or a region made of cells: the axes take their whole height too.
* @param fine - tick labels with the precision of their step, in scientific notation where needed, and only as many as
*   have room (scenes from engine 0.8, see Era.fitsAxes).
*/
function axesSizer(spec, color, stroke, labelSizePx, explicit, math, fill = false, fine = false) {
	const [x0, x1] = spec.x.range[0] <= spec.x.range[1] ? spec.x.range : [spec.x.range[1], spec.x.range[0]];
	const [y0, y1] = spec.y.range[0] <= spec.y.range[1] ? spec.y.range : [spec.y.range[1], spec.y.range[0]];
	const hidden = axesHidden(spec);
	const showX = spec.x.hidden !== true;
	const showY = spec.y.hidden !== true;
	const m = hidden ? {
		left: 0,
		right: 0,
		top: 0,
		bottom: 0
	} : AXIS_MARGIN;
	const ratio = (y1 - y0) / Math.max(1e-9, x1 - x0);
	const frameFor = (box) => {
		let aw = Math.max(10, box[2] - m.left - m.right);
		let ah = Math.max(10, box[3] - m.top - m.bottom);
		if (spec.equal === true) {
			if (ah / aw > ratio) ah = aw * ratio;
			else aw = ah / ratio;
		}
		return {
			x0,
			x1,
			y0,
			y1,
			area: [
				box[0] + m.left,
				box[1] + m.top,
				aw,
				ah
			]
		};
	};
	return {
		frameFor,
		natural(maxW, maxH) {
			let w = explicit.w ?? maxW;
			let h = explicit.h ?? (fill && Number.isFinite(maxH) ? maxH : Math.min(Number.isFinite(maxH) ? maxH : w * .62, w * .75));
			if (spec.equal === true) {
				const aw = w - m.left - m.right;
				const ah = h - m.top - m.bottom;
				if (ah / aw > ratio) h = aw * ratio + m.top + m.bottom;
				else w = ah / ratio + m.left + m.right;
			}
			return [Math.ceil(w), Math.ceil(h)];
		},
		build(w, h) {
			const map = frameFor([
				0,
				0,
				w,
				h
			]);
			if (hidden) return {
				inks: [],
				parts: {},
				text: "frame",
				revealMs: 0
			};
			const inks = [];
			const [ax, ay, aw, ah] = map.area;
			const toB = (p) => frameToBoard(map, p);
			const xAxisY = y0 <= 0 && 0 <= y1 ? 0 : y0;
			const yAxisX = x0 <= 0 && 0 <= x1 ? 0 : x0;
			const sx = spec.x.step ?? niceStep(x1 - x0);
			const sy = spec.y.step ?? niceStep(y1 - y0);
			const ticks = (lo, hi, step) => {
				const out = [];
				if (fine) {
					const first = Math.ceil(lo / step - 1e-6);
					const last = Math.floor(hi / step + 1e-6);
					for (let k = first; k <= last && out.length < 60; k += 1) out.push(k * step);
					return out;
				}
				const first = Math.ceil(lo / step - 1e-9) * step;
				for (let v = first, k = 0; v <= hi + 1e-9 && k < 60; v += step, k += 1) out.push(Math.round(v / step) * step);
				return out;
			};
			const xt = ticks(x0, x1, sx);
			const yt = ticks(y0, y1, sy);
			const xSci = tickSci(x0, x1, sx);
			const ySci = tickSci(y0, y1, sy);
			const atZero = (v, zero, step) => fine ? Math.abs(v - zero) < Math.abs(step) * 1e-6 : Math.abs(v - zero) < 1e-9;
			const text = (v, step, useSci) => fine ? tickText(v, step, useSci) : { text: fmt(v) };
			const expSize = labelSizePx * .62;
			const widthOf = (t) => labelSize(t.text, labelSizePx, fine)[0] + (t.exp === void 0 ? 0 : labelSize(t.exp, expSize, fine)[0]);
			const every = (spacing, need) => !fine ? 1 : [
				1,
				2,
				5,
				10,
				20,
				50,
				100
			].find((k) => k * spacing >= need) ?? 100;
			const xEvery = every(Math.abs(sx) / (x1 - x0) * aw, Math.max(0, ...xt.map((v) => widthOf(text(v, sx, xSci)))) + 12);
			const yEvery = every(Math.abs(sy) / (y1 - y0) * ah, labelSizePx * .8 + 6);
			const labelAt = (t, x, top) => {
				const base = labelRun(t.text, labelSizePx, "dim", x, top, fine);
				inks.push({
					t: "glyphs",
					run: base.run,
					ms: 40
				});
				if (t.exp !== void 0) inks.push({
					t: "glyphs",
					run: labelRun(t.exp, expSize, "dim", x + base.box[2], top - labelSizePx * .12, fine).run,
					ms: 40
				});
			};
			if (spec.grid === true) {
				if (showX) for (const v of xt) {
					const [bx] = toB([v, 0]);
					inks.push(strokeInk([[
						"M",
						bx,
						ay
					], [
						"L",
						bx,
						ay + ah
					]], 1.5, "dim"));
				}
				if (showY) for (const v of yt) {
					const [, by] = toB([0, v]);
					inks.push(strokeInk([[
						"M",
						ax,
						by
					], [
						"L",
						ax + aw,
						by
					]], 1.5, "dim"));
				}
			}
			const [xa0, xay] = toB([x0, xAxisY]);
			const [xa1] = toB([x1, xAxisY]);
			const [yax, yay0] = toB([yAxisX, y0]);
			const [, yay1] = toB([yAxisX, y1]);
			if (showX) inks.push(strokeInk([
				[
					"M",
					xa0 - 6,
					xay
				],
				[
					"L",
					xa1 + 16,
					xay
				],
				...arrowheadSegs(xa1 + 18, xay, 0, 14)
			], stroke, color));
			if (showY) inks.push(strokeInk([
				[
					"M",
					yax,
					yay0 + 6
				],
				[
					"L",
					yax,
					yay1 - 16
				],
				...arrowheadSegs(yax, yay1 - 18, -Math.PI / 2, 14)
			], stroke, color));
			const tick = 7;
			const origin = showX && showY && xAxisY === 0 && yAxisX === 0;
			for (const v of showX ? xt : []) {
				const [bx, by] = toB([v, xAxisY]);
				inks.push(strokeInk([[
					"M",
					bx,
					by - tick
				], [
					"L",
					bx,
					by + tick
				]], 2, color));
				if (showY && atZero(v, yAxisX, sx) && yAxisX === 0) continue;
				if (Math.round(v / sx) % xEvery !== 0) continue;
				const label = text(v, sx, xSci);
				labelAt(label, bx - widthOf(label) / 2, by + tick + 2);
			}
			for (const v of showY ? yt : []) {
				const [bx, by] = toB([yAxisX, v]);
				inks.push(strokeInk([[
					"M",
					bx - tick,
					by
				], [
					"L",
					bx + tick,
					by
				]], 2, color));
				if (showX && atZero(v, xAxisY, sy) && xAxisY === 0) continue;
				if (Math.round(v / sy) % yEvery !== 0) continue;
				const label = text(v, sy, ySci);
				labelAt(label, bx - tick - 6 - widthOf(label), by - LINE_HEIGHT * labelSizePx / 2);
			}
			if (origin) {
				const [ox, oy] = toB([0, 0]);
				const { run, box: origin } = labelRun("O", labelSizePx, "dim", ox - 22, oy + 4, fine);
				if (fine) {
					const touches = (ink) => {
						if (ink.t !== "glyphs" || ink.run.size !== labelSizePx) return false;
						const last = ink.run.glyphs[ink.run.glyphs.length - 1];
						if (last === void 0) return false;
						const x0 = ink.run.x;
						const x1 = ink.run.x + last.x + last.w;
						const y1 = ink.run.y + .2 * labelSizePx;
						const y0 = ink.run.y - .9 * labelSizePx;
						return x0 < origin[0] + origin[2] + 2 && x1 > origin[0] - 2 && y0 < origin[1] + origin[3] - .15 * labelSizePx + 2 && y1 > origin[1] + .1 * labelSizePx - 2;
					};
					const ends = [];
					for (let i = inks.length - 1; i >= 0; i -= 1) {
						const ink = inks[i];
						if (!touches(ink) || ink.t !== "glyphs") continue;
						const last = ink.run.glyphs[ink.run.glyphs.length - 1];
						ends.push(ink.run.x + last.x + last.w);
						inks.splice(i, 1);
					}
					for (let i = inks.length - 1; i >= 0; i -= 1) {
						const ink = inks[i];
						if (ink.t === "glyphs" && ink.run.size < labelSizePx && ends.some((end) => Math.abs(ink.run.x - end) < .5)) inks.splice(i, 1);
					}
				}
				inks.push({
					t: "glyphs",
					run,
					ms: 40
				});
			}
			if (spec.x.label !== void 0 && showX) {
				const label = layoutLabel(spec.x.label, labelSizePx + 4, color, math, fine);
				inks.push(...label.at(xa1 + 18 - label.width, xay - tick - label.height - 4, 45 * spec.x.label.length));
			}
			if (spec.y.label !== void 0 && showY) {
				const label = layoutLabel(spec.y.label, labelSizePx + 4, color, math, fine);
				inks.push(...label.at(yax + 14, yay1 - 30, 45 * spec.y.label.length));
			}
			return {
				inks,
				parts: {},
				text: `axes x ${fmt(x0)}..${fmt(x1)}, y ${fmt(y0)}..${fmt(y1)}`,
				minSize: labelSizePx,
				revealMs: 900
			};
		}
	};
}
/** Sample a function plot or a parametric curve into board-space polylines clipped to the frame. */
function samplePlot(map, f, params) {
	const names = Object.keys(params);
	const lines = [];
	let current = [];
	const lo = map.y0;
	const hi = map.y1;
	const N = 240;
	const push = (p) => {
		if (p === null) {
			if (current.length > 1) lines.push(current);
			current = [];
			return;
		}
		current.push(p);
	};
	if (f.y !== void 0) {
		const expr = compileExpression(f.y, ["x", ...names]);
		const [d0, d1] = f.domain ?? [map.x0, map.x1];
		let prev = null;
		for (let i = 0; i <= N; i += 1) {
			const x = d0 + (d1 - d0) * i / N;
			const y = expr.evaluate({
				...params,
				x
			});
			if (Number.isFinite(y) && y >= lo && y <= hi) {
				if (prev !== null && !(prev.y >= lo && prev.y <= hi) && Number.isFinite(prev.y)) {
					const edge = prev.y > hi ? hi : lo;
					const t = (edge - prev.y) / (y - prev.y);
					push(frameToBoard(map, [prev.x + (x - prev.x) * t, edge]));
				}
				push(frameToBoard(map, [x, y]));
			} else {
				if (prev !== null && prev.y >= lo && prev.y <= hi && Number.isFinite(y)) {
					const edge = y > hi ? hi : lo;
					const t = (edge - prev.y) / (y - prev.y);
					push(frameToBoard(map, [prev.x + (x - prev.x) * t, edge]));
				}
				push(null);
			}
			prev = {
				x,
				y
			};
		}
	} else if (f.x !== void 0 && f.yt !== void 0 && f.t !== void 0) {
		const ex = compileExpression(f.x, ["t", ...names]);
		const ey = compileExpression(f.yt, ["t", ...names]);
		for (let i = 0; i <= N; i += 1) {
			const t = f.t[0] + (f.t[1] - f.t[0]) * i / N;
			const x = ex.evaluate({
				...params,
				t
			});
			const y = ey.evaluate({
				...params,
				t
			});
			push(Number.isFinite(x) && Number.isFinite(y) && y >= lo && y <= hi && x >= map.x0 - 1e-9 && x <= map.x1 + 1e-9 ? frameToBoard(map, [x, y]) : null);
		}
	}
	push(null);
	return {
		lines,
		samples: 241
	};
}
function plotInks(lines, color, width, dash) {
	return lines.map((points) => ({
		...strokeInk(polylineSegs(points), width, color, dash ? { dash: true } : {}),
		ms: 0
	}));
}
/** Board-space ink for a solved construction (labels excluded). */
function geoInks(value, map, style) {
	const toB = (p) => frameToBoard(map, p);
	const parts = {};
	switch (value.type) {
		case "point": {
			const [x, y] = toB(value.p);
			const r = Math.max(5, style.width + 2);
			const [ax, ay, aw, ah] = map.area;
			if (style.clip === true && (x < ax - 1 || x > ax + aw + 1 || y < ay - 1 || y > ay + ah + 1)) return {
				inks: [],
				parts,
				anchor: [
					x - r,
					y - r,
					2 * r,
					2 * r
				]
			};
			return {
				inks: [fillInk(ellipseSegs(x, y, r, r), style.color)],
				parts,
				anchor: [
					x - r,
					y - r,
					2 * r,
					2 * r
				]
			};
		}
		case "line": {
			const clipped = clipLine(value, map.x0, map.x1, map.y0, map.y1);
			if (clipped === null) return {
				inks: [],
				parts,
				anchor: [
					toB(value.a)[0],
					toB(value.a)[1],
					1,
					1
				]
			};
			const a = toB(clipped[0]);
			const b = toB(clipped[1]);
			return {
				inks: [strokeInk([[
					"M",
					a[0],
					a[1]
				], [
					"L",
					b[0],
					b[1]
				]], style.width, style.color, style.dash ? { dash: true } : {})],
				parts,
				anchor: [
					Math.min(a[0], b[0]),
					Math.min(a[1], b[1]),
					Math.abs(b[0] - a[0]),
					Math.abs(b[1] - a[1])
				]
			};
		}
		case "circle": {
			const [cx, cy] = toB(value.c);
			const rx = value.r / (map.x1 - map.x0) * map.area[2];
			const ry = value.r / (map.y1 - map.y0) * map.area[3];
			return {
				inks: [strokeInk(ellipseSegs(cx, cy, rx, ry, -Math.PI / 2), style.width, style.color, {
					...style.dash ? { dash: true } : {},
					...style.fill === "none" ? {} : { fill: style.fill }
				})],
				parts,
				anchor: [
					cx - rx,
					cy - ry,
					2 * rx,
					2 * ry
				]
			};
		}
		case "polygon": {
			const pts = value.points.map(toB);
			const n = pts.length;
			for (let i = 0; i < n; i += 1) {
				const a = pts[i];
				const b = pts[(i + 1) % n];
				const name = value.names[i] + value.names[(i + 1) % n];
				parts[name] = [
					Math.min(a[0], b[0]) - 6,
					Math.min(a[1], b[1]) - 6,
					Math.abs(b[0] - a[0]) + 12,
					Math.abs(b[1] - a[1]) + 12
				];
			}
			const ink = strokeInk(polylineSegs(pts, true), style.width, style.color, {
				...style.dash ? { dash: true } : {},
				...style.fill === "none" ? {} : { fill: style.fill }
			});
			const xs = pts.map((p) => p[0]);
			const ys = pts.map((p) => p[1]);
			return {
				inks: [ink],
				parts,
				anchor: [
					Math.min(...xs),
					Math.min(...ys),
					Math.max(...xs) - Math.min(...xs),
					Math.max(...ys) - Math.min(...ys)
				]
			};
		}
		case "angle": {
			const v = toB(value.vertex);
			const a = toB(value.a);
			const b = toB(value.b);
			const a1 = Math.atan2(a[1] - v[1], a[0] - v[0]);
			let a2 = Math.atan2(b[1] - v[1], b[0] - v[0]);
			let delta = a2 - a1;
			while (delta > Math.PI) delta -= Math.PI * 2;
			while (delta < -Math.PI) delta += Math.PI * 2;
			a2 = a1 + delta;
			const degrees = angleDegrees(value);
			if (Math.abs(degrees - 90) < .5) {
				const s = 24;
				const p1 = [v[0] + Math.cos(a1) * s, v[1] + Math.sin(a1) * s];
				const p2 = [v[0] + Math.cos(a2) * s, v[1] + Math.sin(a2) * s];
				const p3 = [p1[0] + Math.cos(a2) * s, p1[1] + Math.sin(a2) * s];
				return {
					inks: [strokeInk(polylineSegs([
						p1,
						p3,
						p2
					]), Math.max(2, style.width - 1), style.color)],
					parts,
					anchor: [
						Math.min(v[0], p3[0]),
						Math.min(v[1], p3[1]),
						Math.abs(p3[0] - v[0]) + 1,
						Math.abs(p3[1] - v[1]) + 1
					]
				};
			}
			const r = 36;
			const segs = arcSegs(v[0], v[1], r, r, a1, a2);
			const mid = (a1 + a2) / 2;
			return {
				inks: [strokeInk(segs, Math.max(2, style.width - 1), style.color)],
				parts,
				anchor: [
					v[0] + Math.cos(mid) * r - 4,
					v[1] + Math.sin(mid) * r - 4,
					8,
					8
				]
			};
		}
	}
}
/** @param fill - placed by cells or a region made of cells: as large as fits there, not capped at 1.6× its size. */
function svgSizer(doc, legacy, defaultColor, explicit, fill = false) {
	const [vx, vy, vw, vh] = doc.viewBox;
	return {
		natural(maxW, maxH) {
			if (explicit.w !== void 0 && explicit.h !== void 0) return [explicit.w, explicit.h];
			const capH = Number.isFinite(maxH) ? maxH : 480;
			const k = Math.min((explicit.w ?? maxW) / vw, (explicit.h ?? capH) / vh, fill && Number.isFinite(maxH) ? Infinity : 1.6);
			return [Math.ceil(vw * k), Math.ceil(vh * k)];
		},
		build(w, h) {
			const k = Math.min(w / vw, h / vh);
			const ox = (w - vw * k) / 2 - vx * k;
			const oy = (h - vh * k) / 2 - vy * k;
			const m = [
				k,
				0,
				0,
				k,
				ox,
				oy
			];
			const color = (css) => {
				if (css === null) return null;
				if (legacy) {
					const rgb = parseCssColor(css);
					if (rgb !== null) return `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("")}`;
				}
				return cssToToken(css) ?? defaultColor;
			};
			const inks = [];
			let ms = 0;
			for (const item of doc.items) {
				if (item.kind === "text") {
					const fill = color(item.fill) ?? defaultColor;
					const size = Math.max(14, (item.size ?? 16) * k);
					const tx = (item.x ?? 0) * k + ox;
					const ty = (item.y ?? 0) * k + oy;
					const glyphs = [];
					let x = 0;
					for (const ch of item.text ?? "") {
						const a = advance(ch, "hand") * size;
						glyphs.push({
							ch,
							x,
							w: a
						});
						x += a;
					}
					const run = {
						font: "hand",
						size,
						x: tx + (item.anchor === "middle" ? -x / 2 : item.anchor === "end" ? -x : 0),
						y: ty,
						glyphs,
						color: fill
					};
					const t = glyphs.reduce((s, g) => s + writeMs(g.ch), 0);
					inks.push({
						t: "glyphs",
						run,
						ms: t
					});
					ms += t;
					continue;
				}
				const segs = transformPath(item.segs ?? [], m);
				const stroke = color(item.stroke);
				const fill = color(item.fill);
				const width = Math.max(1.5, item.width * k);
				if (stroke !== null) {
					const ink = strokeInk(segs, width, stroke, {
						...item.dash ? { dash: true } : {},
						...fill !== null ? {
							fill,
							fillAlpha: legacy ? 1 : .25
						} : {}
					});
					inks.push(ink);
					ms += ink.ms;
					if (item.arrowEnd) {
						const flat = flatten(segs);
						const last = flat.lines[flat.lines.length - 1];
						if (last !== void 0 && last.xs.length > 1) {
							const n = last.xs.length;
							const angle = Math.atan2(last.ys[n - 1] - last.ys[n - 2], last.xs[n - 1] - last.xs[n - 2]);
							inks.push(strokeInk(arrowheadSegs(last.xs[n - 1], last.ys[n - 1], angle, Math.max(10, width * 3)), width, stroke));
						}
					}
				} else if (fill !== null) {
					inks.push(fillInk(segs, fill, legacy ? 1 : .85));
					ms += 120;
				}
			}
			return {
				inks,
				parts: {},
				text: "svg drawing",
				revealMs: ms
			};
		}
	};
}
/** @param fill - placed by cells or a region made of cells: as large as fits there, not capped at 1.5× its size. */
function imageSizer(asset, width, height, fit, explicit, fill = false) {
	return {
		natural(maxW, maxH) {
			if (explicit.w !== void 0 && explicit.h !== void 0) return [explicit.w, explicit.h];
			const capH = Number.isFinite(maxH) ? maxH : 600;
			const k = Math.min((explicit.w ?? maxW) / width, (explicit.h ?? capH) / height, fill && Number.isFinite(maxH) ? Infinity : 1.5);
			return [Math.ceil(width * k), Math.ceil(height * k)];
		},
		build(w, h) {
			const k = fit === "cover" ? Math.max(w / width, h / height) : Math.min(w / width, h / height);
			const iw = width * k;
			const ih = height * k;
			return {
				inks: [{
					t: "image",
					asset,
					rect: [
						(w - iw) / 2,
						(h - ih) / 2,
						iw,
						ih
					],
					ms: 300
				}],
				parts: {},
				text: `image ${asset}`,
				revealMs: 300
			};
		}
	};
}
function placeholderBuilt(label, w, h) {
	return {
		inks: [{
			t: "placeholder",
			rect: [
				0,
				0,
				w,
				h
			],
			label,
			ms: 300
		}],
		parts: {},
		text: label,
		revealMs: 300
	};
}
function shapePaths(kind, points, box, r, d) {
	switch (kind) {
		case "line":
		case "arrow":
		case "doubleArrow":
		case "polyline": return {
			segs: polylineSegs(points),
			closed: false,
			filled: false
		};
		case "polygon": return {
			segs: polylineSegs(points, true),
			closed: true,
			filled: false
		};
		case "rect": {
			if (points.length >= 2) {
				const [a, b] = [points[0], points[1]];
				return {
					segs: rectSegs(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])),
					closed: true,
					filled: false
				};
			}
			const bx = box ?? [
				0,
				0,
				240,
				160
			];
			return {
				segs: rectSegs(bx[0], bx[1], bx[2], bx[3]),
				closed: true,
				filled: false
			};
		}
		case "circle": {
			if (points.length >= 1) {
				const rr = r ?? 60;
				return {
					segs: ellipseSegs(points[0][0], points[0][1], rr, rr),
					closed: true,
					filled: false
				};
			}
			const bx = box ?? [
				0,
				0,
				120,
				120
			];
			return {
				segs: ellipseSegs(bx[0] + bx[2] / 2, bx[1] + bx[3] / 2, bx[2] / 2, bx[3] / 2),
				closed: true,
				filled: false
			};
		}
		case "ellipse": {
			const bx = box ?? (points.length >= 1 ? [
				points[0][0] - 120,
				points[0][1] - 75,
				240,
				150
			] : [
				0,
				0,
				240,
				150
			]);
			return {
				segs: ellipseSegs(bx[0] + bx[2] / 2, bx[1] + bx[3] / 2, bx[2] / 2, bx[3] / 2),
				closed: true,
				filled: false
			};
		}
		case "path": return {
			segs: parsePath(d ?? "M0 0"),
			closed: (d ?? "").toUpperCase().includes("Z"),
			filled: false
		};
		case "brace": {
			const [a, b] = points.length >= 2 ? [points[0], points[1]] : [[0, 0], [200, 0]];
			return {
				segs: braceSegs(a[0], a[1], b[0], b[1], -Math.max(16, Math.min(40, Math.hypot(b[0] - a[0], b[1] - a[1]) * .08))),
				closed: false,
				filled: false
			};
		}
		case "dot": {
			const centers = points.length > 0 ? points : [box === null ? [0, 0] : center(box)];
			const rr = r ?? 7;
			return {
				segs: centers.flatMap((p) => ellipseSegs(p[0], p[1], rr, rr)),
				closed: true,
				filled: true
			};
		}
		default: return {
			segs: polylineSegs(points),
			closed: false,
			filled: false
		};
	}
}
/** End tangent of a path (radians) and its end point. */
function endTangent(segs, atStart = false) {
	const flat = flatten(segs);
	const line = atStart ? flat.lines[0] : flat.lines[flat.lines.length - 1];
	if (line === void 0 || line.xs.length < 2) return {
		x: 0,
		y: 0,
		angle: 0
	};
	if (atStart) return {
		x: line.xs[0],
		y: line.ys[0],
		angle: Math.atan2(line.ys[0] - line.ys[1], line.xs[0] - line.xs[1])
	};
	const n = line.xs.length;
	return {
		x: line.xs[n - 1],
		y: line.ys[n - 1],
		angle: Math.atan2(line.ys[n - 1] - line.ys[n - 2], line.xs[n - 1] - line.xs[n - 2])
	};
}
/** Sampled points of a path (trace trails). */
function trailOf(segs) {
	const flat = flatten(segs);
	const out = [];
	for (const line of flat.lines) for (let i = 0; i < line.xs.length; i += 1) out.push([line.xs[i], line.ys[i]]);
	return out;
}
/**
* Annotation ink around a board rect.
* @param tight - the rect hugs its ink (a formula, whose fractions reach its edges) instead of a line of text.
*/
/** @param room - free height below the target, for a brace that must not reach what stands there. */
function markInks(kind, r, color, width, tight = false, room = Infinity) {
	const [x, y, w, h] = r;
	const right = x + w;
	const bottom = y + h;
	switch (kind) {
		case "underline": {
			const yy = bottom + 6;
			return {
				inks: [strokeInk([[
					"M",
					x - 4,
					yy + 1
				], [
					"Q",
					x + w * .5,
					yy + 5,
					right + 4,
					yy - 1
				]], width, color)],
				labelAnchor: [
					x,
					yy,
					w,
					4
				],
				labelDir: "s"
			};
		}
		case "circle": {
			const rx = w / 2 + Math.max(8, Math.min(18, h * .16)) + w * .03;
			const ry = h / 2 + Math.max(6, Math.min(14, h * .12));
			const [cx, cy] = center(r);
			return {
				inks: [strokeInk(ellipseSegs(cx, cy, rx, ry, -Math.PI * .8), width, color)],
				labelAnchor: [
					cx - rx,
					cy - ry,
					2 * rx,
					2 * ry
				],
				labelDir: "ne"
			};
		}
		case "box": return {
			inks: [strokeInk(rectSegs(x - 8, y - 6, w + 16, h + 12), width, color)],
			labelAnchor: [
				x - 8,
				y - 6,
				w + 16,
				h + 12
			],
			labelDir: "ne"
		};
		case "highlight": return {
			inks: [fillInk(tight ? rectSegs(x - 6, y - 4, w + 12, h + 8) : rectSegs(x - 4, y + h * .08, w + 8, h * .88), color, .3)],
			labelAnchor: r,
			labelDir: "ne"
		};
		case "strike": return {
			inks: [strokeInk([[
				"M",
				x - 6,
				y + h * .55
			], [
				"L",
				right + 6,
				y + h * .45
			]], width, color)],
			labelAnchor: r,
			labelDir: "e"
		};
		case "check": {
			const s = Math.max(24, Math.min(60, h));
			const bx = right + 12;
			const by = y + h / 2;
			return {
				inks: [strokeInk([
					[
						"M",
						bx,
						by
					],
					[
						"L",
						bx + s * .35,
						by + s * .35
					],
					[
						"L",
						bx + s,
						by - s * .45
					]
				], width + 1, color)],
				labelAnchor: [
					bx,
					by - s * .45,
					s,
					s * .8
				],
				labelDir: "e"
			};
		}
		case "cross": return {
			inks: [strokeInk([
				[
					"M",
					x - 4,
					y - 2
				],
				[
					"L",
					right + 4,
					bottom + 2
				],
				[
					"M",
					right + 4,
					y - 2
				],
				[
					"L",
					x - 4,
					bottom + 2
				]
			], width, color)],
			labelAnchor: r,
			labelDir: "e"
		};
		case "brace": {
			let depth = Math.max(14, Math.min(34, w * .08));
			let gap = 8;
			if (gap + depth + width > room) {
				gap = Math.max(2, Math.min(8, room * .2));
				depth = Math.max(6, room - gap - width);
			}
			return {
				inks: [strokeInk(braceSegs(x, bottom + gap, right, bottom + gap, -depth), width, color)],
				labelAnchor: [
					x,
					bottom + gap,
					w,
					depth
				],
				labelDir: "s"
			};
		}
	}
}

//#endregion
//#region ../lecture-engine/src/layout/place.ts
/** Content boxes may overlap other content by at most 4% of the smaller area. */
const OVERLAP_LIMIT = .04;
const DIR_ORDER = [
	"ne",
	"e",
	"se",
	"s",
	"sw",
	"w",
	"nw",
	"n"
];
const regionKey = (base, panel) => `${base}@${panel}`;
function collider(box, obstacles) {
	let best = null;
	for (const o of obstacles) {
		if (o.thin === true) continue;
		if (o.container === true && contains(o.box, box)) continue;
		if (overlapRatio(box, o.box) > .04 && (best === null || bottom(o.box) > bottom(best.box))) best = o;
	}
	return best;
}
/**
* Whether `inner` lies inside `outer`, within 2 units.
* @param outer - the containing box.
* @param inner - the contained box.
* @returns true when every edge of `inner` is inside `outer`.
*/
function contains(outer, inner) {
	return inner[0] >= outer[0] - 2 && inner[1] >= outer[1] - 2 && right(inner) <= right(outer) + 2 && bottom(inner) <= bottom(outer) + 2;
}
/** Move a box inside a panel, `edge` from its sides. */
function clampToPanel(box, panel, edge = 16) {
	const p = panelRect(panel);
	let [x, y] = box;
	const [, , w, h] = box;
	const x0 = p[0] + edge;
	const x1 = p[0] + p[2] - edge;
	const y0 = edge;
	const y1 = 900 - edge;
	if (x + w > x1) x = x1 - w;
	if (x < x0) x = x0;
	if (y + h > y1) y = y1 - h;
	if (y < y0) y = y0;
	return {
		box: [
			x,
			y,
			w,
			h
		],
		moved: Math.abs(x - box[0]) > .5 || Math.abs(y - box[1]) > .5
	};
}
function anchored(pos, anchor, w, h) {
	const [x, y] = pos;
	switch (anchor) {
		case "center": return [
			x - w / 2,
			y - h / 2,
			w,
			h
		];
		case "top": return [
			x - w / 2,
			y,
			w,
			h
		];
		case "bottom": return [
			x - w / 2,
			y - h,
			w,
			h
		];
		case "left": return [
			x,
			y - h / 2,
			w,
			h
		];
		case "right": return [
			x - w,
			y - h / 2,
			w,
			h
		];
		case "topLeft": return [
			x,
			y,
			w,
			h
		];
		case "topRight": return [
			x - w,
			y,
			w,
			h
		];
		case "bottomLeft": return [
			x,
			y - h,
			w,
			h
		];
		case "bottomRight": return [
			x - w,
			y - h,
			w,
			h
		];
	}
}
function alignX(align, x, width, w) {
	return align === "center" ? x + (width - w) / 2 : align === "end" ? x + width - w : x;
}
function flowPlace(env, req, regionName, warnings) {
	const resolved = env.regionRect(regionName);
	if (resolved === null) throw new PlacementError(`region "${regionName}" does not exist`);
	let panel = resolved.panel;
	let region = resolved.rect;
	const base = resolved.base;
	let pannedTo;
	const obstacles = env.obstacles(req.exclude);
	for (let guard = 0; guard < 8; guard += 1) {
		const key = regionKey(base, panel);
		const top = env.cursor(key) ?? region[1];
		const maxH = req.center === true ? Math.max(1, bottom(region) - top) : Math.max(80, bottom(region) - top);
		const [w, h] = req.natural(req.spec.w ?? region[2], maxH);
		let y = top;
		const x = req.center === true ? region[0] + (region[2] - Math.min(w, region[2])) / 2 : alignX(req.spec.align, region[0], region[2], Math.min(w, region[2]));
		for (let k = 0; k < 40; k += 1) {
			const hit = collider([
				x,
				y,
				w,
				h
			], obstacles);
			if (hit === null) break;
			y = bottom(hit.box) + req.gap;
		}
		const empty = env.cursor(key) === void 0 || env.cursor(key) === region[1];
		if (y + h <= bottom(region) + 1 || empty && y === region[1]) {
			if (y + h > bottom(region) + 1) warnings.push(`${req.label} is taller than region ${base}`);
			return {
				box: [
					x,
					y,
					w,
					h
				],
				panel,
				flow: key,
				warnings,
				...pannedTo === void 0 ? {} : { pannedTo }
			};
		}
		if (panel >= 8) {
			warnings.push(`${req.label} does not fit in region ${base}; placed below its content`);
			return {
				box: [
					x,
					y,
					w,
					h
				],
				panel,
				flow: key,
				warnings
			};
		}
		panel += 1;
		const next = env.regionRect(`${base}@${panel}`);
		if (next === null) break;
		region = next.rect;
		pannedTo = panel;
		warnings.push(`region ${base} is full; ${req.label} continues on panel ${panel} (camera pans)`);
	}
	throw new PlacementError(`no room for ${req.label}`);
}
var PlacementError = class extends Error {};
/** Least width a chain wraps to in a second column: a third of the board. */
const COLUMN_MIN = BOARD_W / 3;
/**
* A `below` element whose chain has reached the bottom: where a teacher would go on. Pushed down past what it would
* cover it still fits, so it stays; otherwise a second column right of the writing in its column, at the top of its
* region, if it fits there at its width or wrapped to a third of the board; otherwise the following panels, each at
* the chain's x below what stands there and then in that panel's second column (the camera pans). A second column
* needs no word to the model and a new panel only a plain note. Never onto writing: if nothing fits, it says what it
* covers and how to make room.
* @returns null when the element fits below its reference as it is.
*/
function continueBelow(env, req, box, panel, region, refId) {
	const obstacles = env.obstacles(req.exclude);
	const limit = 900 - env.margin;
	const pushDown = (b) => {
		let first = null;
		for (let k = 0; k < 40; k += 1) {
			const hit = collider(b, obstacles);
			if (hit === null) return {
				box: b,
				hit: first
			};
			first ??= hit;
			b = [
				b[0],
				bottom(hit.box) + 16,
				b[2],
				b[3]
			];
		}
		return {
			box: b,
			hit: first
		};
	};
	const here = pushDown(box);
	if (bottom(here.box) <= limit + .5) return null;
	const top = Math.max(region[1], env.margin);
	/** The second column of panel `p` for a chain standing at x … x + width there, or null when it has no room. */
	const column = (p, x, width) => {
		const pr = panelRect(p);
		let edge = x + width;
		for (const o of obstacles) if (o.thin !== true && o.box[0] < x + width && o.box[0] + o.box[2] > x && o.box[1] < limit && o.box[1] + o.box[3] > top) edge = Math.max(edge, o.box[0] + o.box[2]);
		const x2 = Math.max(edge + 60, pr[0] + 1600 / 2 <= edge + 60 ? edge + 60 : pr[0] + 1600 / 2 > edge ? pr[0] + BOARD_W / 2 : edge + 60);
		const room = pr[0] + pr[2] - env.margin - x2;
		if (room < Math.min(COLUMN_MIN, width)) return null;
		const [w, h] = req.natural(Math.min(room, Math.max(width, COLUMN_MIN)), 900);
		if (w > room + .5) return null;
		const there = pushDown([
			x2,
			top,
			w,
			h
		]);
		return bottom(there.box) <= limit + .5 ? there.box : null;
	};
	const second = column(panel, box[0], box[2]);
	if (second !== null) return {
		box: second,
		panel,
		warnings: []
	};
	for (let next = panel + 1; next <= 8; next += 1) {
		const pr = panelRect(next);
		const left = pr[0] + env.margin;
		const inner = pr[2] - 2 * env.margin;
		const [w, h] = req.natural(Math.min(box[2], inner), 900);
		const x = Math.max(left, Math.min(box[0] + (next - panel) * BOARD_W, left + inner - w));
		const down = pushDown([
			x,
			top,
			w,
			h
		]);
		const there = bottom(down.box) <= limit + .5 ? down.box : column(next, x, w);
		if (there !== null) return {
			box: there,
			panel: next,
			pannedTo: next,
			warnings: [],
			notes: [`${req.label} is now on panel ${next}`]
		};
	}
	req.natural(box[2], 900);
	const clamped = clampToPanel(here.box, panel).box;
	const covered = collider(clamped, obstacles);
	return {
		box: clamped,
		panel,
		warnings: [`${req.label} does not fit below ${refId}${covered === null ? "" : ` and covers ${covered.label ?? covered.id}`}; erase something, use another region or start a new scene`]
	};
}
/** Resolve a placement. @throws PlacementError for unknown regions or references. */
function place(env, req) {
	const s = req.spec;
	const warnings = [];
	const finish = (box, panel, push) => {
		let b = box;
		if (push !== void 0) {
			const obstacles = env.obstacles(req.exclude);
			for (let k = 0; k < 40; k += 1) {
				const hit = collider(b, obstacles);
				if (hit === null) break;
				if (k === 0) warnings.push(`${req.label} moved to avoid ${hit.label ?? hit.id}`);
				if (push === "down") b = [
					b[0],
					bottom(hit.box) + 16,
					b[2],
					b[3]
				];
				else if (push === "up") b = [
					b[0],
					hit.box[1] - 16 - b[3],
					b[2],
					b[3]
				];
				else if (push === "right") b = [
					right(hit.box) + 16,
					b[1],
					b[2],
					b[3]
				];
				else b = [
					hit.box[0] - 16 - b[2],
					b[1],
					b[2],
					b[3]
				];
			}
		} else {
			const hit = collider(b, env.obstacles(req.exclude));
			if (hit !== null) warnings.push(`${req.label} overlaps ${hit.label ?? hit.id}`);
		}
		const clamped = clampToPanel(b, panel);
		if (clamped.moved) warnings.push(`${req.label} was moved inside the board`);
		return {
			box: clamped.box,
			panel,
			warnings
		};
	};
	if (s.cells !== void 0) {
		const cells = parseCells(s.cells);
		if (cells === null) throw new PlacementError(`cells "${s.cells}" are not like "B2:H4"`);
		if (req.inside !== void 0) {
			const r = req.inside;
			const [w, h] = req.natural(s.w ?? r[2], s.h ?? r[3]);
			return finish([
				s.align === "start" ? r[0] : s.align === "end" ? r[0] + r[2] - w : r[0] + (r[2] - w) / 2,
				r[1] + Math.max(0, (r[3] - h) / 2),
				w,
				h
			], cells.panel);
		}
		if (env.margin <= 16) {
			const [w, h] = req.natural(s.w ?? cells.rect[2], s.h ?? cells.rect[3]);
			const x = alignX(s.align, cells.rect[0], cells.rect[2], Math.min(w, cells.rect[2]));
			if (h > cells.rect[3] + 1) warnings.push(`${req.label} is taller than cells ${s.cells}`);
			return finish([
				x,
				cells.rect[1],
				w,
				h
			], cells.panel);
		}
		const c = cells.rect;
		const room = insideMargin(c, cells.panel, env.margin);
		let [w, h] = req.elastic === true ? req.natural(s.w ?? room[2], s.h ?? room[3]) : req.natural(s.w ?? c[2], s.h ?? c[3]);
		if (req.elastic !== true && s.w === void 0 && w > room[2] + .5) {
			const unbounded = (maxW) => {
				try {
					return req.natural(maxW, Infinity);
				} catch (error) {
					if (error instanceof Error) return null;
					throw error;
				}
			};
			const bounded = (maxW) => {
				try {
					return req.natural(maxW, s.h ?? c[3]);
				} catch (error) {
					if (error instanceof Error) return null;
					throw error;
				}
			};
			const full = unbounded(c[2]);
			const inside = unbounded(room[2]);
			const fullFit = bounded(c[2]);
			const insideFit = bounded(room[2]);
			const same = (a, b) => a !== null && b !== null && Math.abs(a[1] - b[1]) <= .5;
			if (same(full, inside) && same(fullFit, insideFit)) [w, h] = req.natural(room[2], s.h ?? c[3]);
			else [w, h] = req.natural(c[2], s.h ?? c[3]);
		}
		const p = panelRect(cells.panel);
		const fit = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
		const x = fit(req.center === true ? room[0] + (room[2] - w) / 2 : alignX(s.align, room[0], room[2], Math.min(w, room[2])), Math.max(c[0], p[0] + 16), Math.min(right(c), right(p) - 16) - w);
		const y = fit(req.center === true ? room[1] + (room[3] - h) / 2 : room[1] + h > bottom(room) ? bottom(room) - h : room[1], Math.max(c[1], 16), Math.min(bottom(c), 900 - 16) - h);
		if (h > cells.rect[3] + 1) warnings.push(`${req.label} is taller than cells ${s.cells}`);
		return finish([
			x,
			y,
			w,
			h
		], cells.panel);
	}
	if (s.pos !== void 0) {
		const panel = Math.max(1, Math.floor(s.pos[0] / BOARD_W) + 1);
		const p = panelRect(panel);
		const [w, h] = req.natural(s.w ?? Math.max(120, p[0] + p[2] - env.margin - s.pos[0]), s.h ?? 900);
		return finish(anchored(s.pos, s.anchor ?? "topLeft", w, h), panel);
	}
	const relative = s.below !== void 0 ? "below" : s.above !== void 0 ? "above" : s.rightOf !== void 0 ? "rightOf" : s.leftOf !== void 0 ? "leftOf" : null;
	if (relative !== null) {
		const refId = s.below ?? s.above ?? s.rightOf ?? s.leftOf;
		const ref = env.liveBox(refId);
		if (ref === void 0) throw new PlacementError(`${relative} "${refId}" is not on the board`);
		const gap = s.gap ?? 24;
		const panel = panelOf(ref);
		const p = panelRect(panel);
		if (relative === "below" || relative === "above") {
			const region = [...[
				"main",
				"side",
				"left",
				"right",
				"title",
				"a",
				"b",
				"c",
				"d"
			]].map((n) => env.regionRect(`${n}@${panel}`)).find((r) => r !== null && center(ref)[0] >= r.rect[0] && center(ref)[0] <= right(r.rect));
			const span = region?.rect ?? [
				p[0] + env.margin,
				0,
				p[2] - 2 * env.margin,
				900
			];
			const maxW = s.w ?? Math.max(120, right(span) - (s.align === "center" || s.align === "end" ? span[0] : ref[0]));
			const [w, h] = req.natural(maxW, 900);
			const x = s.align === "center" ? ref[0] + (ref[2] - w) / 2 : s.align === "end" ? right(ref) - w : ref[0];
			const y = relative === "below" ? bottom(ref) + gap : ref[1] - gap - h;
			if (relative === "below" && env.columns === true) {
				const placed = continueBelow(env, req, [
					x,
					y,
					w,
					h
				], panel, region?.rect ?? span, refId);
				if (placed !== null) return placed;
			}
			return finish([
				x,
				y,
				w,
				h
			], panel, relative === "below" ? "down" : "up");
		}
		const maxW = s.w ?? Math.max(120, relative === "rightOf" ? right(p) - env.margin - right(ref) - gap : ref[0] - gap - p[0] - env.margin);
		const [w, h] = req.natural(maxW, 900);
		return finish([
			relative === "rightOf" ? right(ref) + gap : ref[0] - gap - w,
			s.align === "center" ? ref[1] + (ref[3] - h) / 2 : s.align === "end" ? bottom(ref) - h : ref[1],
			w,
			h
		], panel, relative === "rightOf" ? "right" : "left");
	}
	if (req.near !== void 0) {
		const [w, h] = req.natural(s.w ?? 600, s.h ?? 300);
		const target = req.near.rect;
		const panel = panelOf(target);
		const gap = s.gap ?? 10;
		const dirs = s.dir !== void 0 ? [s.dir] : req.near.preferred !== void 0 ? [req.near.preferred, ...DIR_ORDER.filter((d) => d !== req.near?.preferred)] : [...DIR_ORDER];
		const obstacles = [...env.obstacles(req.exclude), ...env.annotations(req.exclude)];
		let best = null;
		for (const dir of dirs) {
			const candidate = clampToPanel(besideRect(target, dir, w, h, gap), panel, env.margin).box;
			let score = 0;
			for (const o of obstacles) score += overlapRatio(candidate, o.box);
			if (s.dir === void 0 && overlapRatio(candidate, target) > .35) score += 1;
			if (best === null || score < best.score - 1e-9) best = {
				box: candidate,
				score,
				dir
			};
			if (score <= .04) break;
		}
		if (best !== null && best.score > .04 && s.dir !== void 0) for (let extra = 12; extra <= 72; extra += 12) {
			const candidate = clampToPanel(besideRect(target, s.dir, w, h, gap + extra), panel, env.margin).box;
			let score = 0;
			for (const o of obstacles) score += overlapRatio(candidate, o.box);
			if (score < best.score) best = {
				box: candidate,
				score,
				dir: s.dir
			};
			if (score <= .04) break;
		}
		if (best !== null && s.dir === void 0 && best.dir !== dirs[0]) warnings.push(`${req.label} placed ${best.dir} of its target to stay clear`);
		if (best !== null && best.score > .04) warnings.push(`${req.label} overlaps nearby content`);
		return {
			box: best.box,
			panel,
			warnings
		};
	}
	const regionName = s.in ?? req.region ?? env.main;
	return flowPlace(env, req, /@\d$/u.test(regionName) ? regionName : `${regionName}@${env.panel}`, warnings);
}
/** Nearest of the 8 directions to a vector (y down). */
function dirOf(dx, dy) {
	const a = Math.atan2(dy, dx) * 180 / Math.PI;
	return [
		"e",
		"se",
		"s",
		"sw",
		"w",
		"nw",
		"n",
		"ne"
	][(Math.round(a / 45) % 8 + 8) % 8];
}

//#endregion
//#region ../lecture-engine/src/engine/era.ts
/**
* What the engine that made a scene did differently from this one. Every rule that changed the drawing of a lecture
* reads it here, from the version in the scene's first pinned call, so an old lecture keeps its look through any number
* of replays, and later calls in an old scene fit the beats already on its board.
*/
const CURRENT = Number(/^0\.(\d+)\./u.exec("0.8.1")?.[1] ?? 0);
/** The era of an engine id such as "lecture-engine@0.3.0"; anything unreadable is this engine. */
function eraOf(engine) {
	const m = engine === void 0 ? null : /@0\.(\d+)\./u.exec(engine);
	const minor = m === null ? CURRENT : Number(m[1]);
	return {
		engine: m === null ? ENGINE_ID : engine,
		minor,
		frameByNumbers: minor < 4,
		margin: minor < 5 ? 16 : 40,
		legacyBold: minor < 5,
		fillCells: minor >= 6,
		writesTitle: minor >= 7,
		typography: minor >= 8,
		endsFocus: minor >= 8,
		fitsAxes: minor >= 8
	};
}

//#endregion
//#region ../lecture-engine/src/engine/build-text.ts
const legacy = (style) => ({
	...style.legacyBold === true ? { legacyBold: true } : {},
	...style.strict === true ? { strict: true } : {}
});
function glyphInks(runs) {
	return runs.map((run) => ({
		t: "glyphs",
		run,
		ms: run.glyphs.reduce((s, g) => s + (run.font === "math" ? 90 : writeMs(g.ch)), 0)
	}));
}
/** Each cell or list item was typeset independently. Its glyph offsets must address the combined plain text. */
function rebase(run, offset) {
	return {
		...run,
		glyphs: run.glyphs.map((g) => g.o === void 0 ? g : {
			...g,
			o: offset + g.o
		})
	};
}
function runBounds(runs, pick) {
	let x0 = Infinity;
	let y0 = Infinity;
	let x1 = -Infinity;
	let y1 = -Infinity;
	for (const run of runs) for (const g of run.glyphs) {
		if (!pick(g)) continue;
		const top = g.v !== void 0 ? run.y + g.v[0] : run.y - .9 * run.size;
		const h = g.v !== void 0 ? g.v[1] : 1.12 * run.size;
		x0 = Math.min(x0, run.x + g.x);
		x1 = Math.max(x1, run.x + g.x + g.w);
		y0 = Math.min(y0, top);
		y1 = Math.max(y1, top + h);
	}
	return x0 === Infinity ? null : [
		x0,
		y0,
		x1 - x0,
		y1 - y0
	];
}
/** Local rect of the nth occurrence of a substring in a text element's glyph runs. */
function substringRect(runs, plain, text, nth = 1) {
	let from = -1;
	for (let k = 0; k < nth; k += 1) {
		from = plain.indexOf(text, from + 1);
		if (from < 0) return null;
	}
	const to = from + text.length;
	return runBounds(runs, (g) => g.o !== void 0 && g.o >= from && g.o < to && g.ch.trim() !== "");
}
function textSizer(source, style, math, fixedW) {
	let size = style.size;
	const layout = (maxW) => typeset(source, {
		font: style.font,
		size,
		maxWidth: maxW,
		align: style.align,
		color: style.color,
		math,
		...legacy(style)
	});
	return {
		natural(maxW, maxH) {
			const width = fixedW ?? maxW;
			size = style.size;
			let ts = layout(width);
			while (Number.isFinite(maxH) && ts.height > maxH + .5 && size > LIMITS.minFontSize) {
				size = Math.max(LIMITS.minFontSize, size - 2);
				ts = layout(width);
			}
			return [fixedW ?? Math.min(width, Math.ceil(ts.width + 1)), Math.ceil(ts.height)];
		},
		build(w) {
			const ts = layout(w + .5);
			const runs = alignRuns(ts.runs, w, style.align);
			const warnings = ts.overflow ? ["a word is wider than its box"] : [];
			return {
				inks: glyphInks(runs),
				parts: {},
				text: ts.plain,
				minSize: size,
				revealMs: ts.writeMs,
				warnings
			};
		},
		plain: () => layout(Infinity).plain,
		runs: (w) => alignRuns(layout(w + .5).runs, w, style.align)
	};
}
const MATH_PAD = .15;
function mathSizer(layout, tex, style) {
	const em = style.size;
	const fullW = layout.width * em;
	const fullH = (layout.ascent + layout.descent + 2 * MATH_PAD) * em;
	const scaleFor = (maxW) => Math.min(1, maxW / Math.max(1, fullW));
	return {
		scaleFor,
		natural(maxW, maxH) {
			let k = scaleFor(maxW);
			if (Number.isFinite(maxH)) k = Math.min(k, maxH / fullH);
			k = Math.max(.6, k);
			return [Math.ceil(fullW * k), Math.ceil(fullH * k)];
		},
		build(w, h) {
			const k = Math.max(.3, Math.min(w / Math.max(1, fullW), h / Math.max(1, fullH)));
			const scale = em * k;
			const contentW = layout.width * scale;
			const x = style.align === "center" ? (w - contentW) / 2 : style.align === "end" ? w - contentW : 0;
			const y = (MATH_PAD + layout.ascent) * scale;
			const glyphs = layout.glyphs.map((g) => ({
				ch: g.ch,
				x: g.box[0] * scale,
				w: g.box[2] * scale,
				v: [g.box[1] * scale, g.box[3] * scale],
				...g.d === void 0 ? {} : { d: scalePath(g.d, scale) },
				...g.part === void 0 ? {} : { part: g.part },
				...g.color === void 0 ? {} : { color: g.color },
				...g.alpha === void 0 ? {} : { alpha: g.alpha },
				...g.text === void 0 ? {} : { text: mathText(g.text, scale) }
			}));
			const run = {
				font: "math",
				size: scale,
				x,
				y,
				glyphs,
				color: style.color
			};
			const parts = {};
			for (const name of new Set(layout.glyphs.map((g) => g.part).filter((p) => p !== void 0))) {
				const r = runBounds([run], (g) => g.part === name);
				if (r !== null) parts[name] = [
					r[0] - 4,
					r[1] - 4,
					r[2] + 8,
					r[3] + 8
				];
			}
			const warnings = k < .599999 ? [`formula scaled to ${Math.round(k * 100)}%`] : [];
			return {
				inks: [{
					t: "glyphs",
					run,
					ms: glyphs.length * 90
				}],
				parts,
				text: tex,
				minSize: scale,
				revealMs: glyphs.length * 90,
				warnings
			};
		}
	};
}
function listSizer(items, ordered, style, math) {
	const em = style.size;
	const bullets = items.map((_, i) => ordered ? `${i + 1}.` : "•");
	const indent = Math.max(...bullets.map((b) => b.split("").reduce((s, ch) => s + advance(ch, style.font) * em, 0))) + .45 * em;
	const gap = .2 * em;
	const lay = (maxW) => {
		let y = 0;
		let width = 0;
		let ms = 0;
		let text = "";
		const runs = [];
		const parts = {};
		items.forEach((item, i) => {
			const ts = typeset(item, {
				font: style.font,
				size: em,
				maxWidth: Math.max(em * 2, maxW - indent),
				align: "start",
				color: style.color,
				math,
				part: String(i + 1),
				...legacy(style)
			});
			const bulletGlyphs = [];
			let bx = 0;
			for (const ch of bullets[i]) {
				const w = advance(ch, style.font) * em;
				bulletGlyphs.push({
					ch,
					x: bx,
					w,
					part: String(i + 1)
				});
				bx += w;
			}
			runs.push({
				font: style.font,
				size: em,
				x: 0,
				y: y + 1 * em,
				glyphs: bulletGlyphs,
				color: ordered ? style.color : "yellow"
			});
			text += `${i === 0 ? "" : "\n"}${bullets[i]} `;
			for (const run of offsetRuns(ts.runs, indent, y)) runs.push(rebase(run, text.length));
			text += ts.plain;
			parts[String(i + 1)] = [
				-6,
				y - 4,
				indent + ts.width + 12,
				ts.height + 8
			];
			width = Math.max(width, indent + ts.width);
			ms += ts.writeMs + 120;
			y += ts.height + gap;
		});
		return {
			runs,
			parts,
			width,
			height: y - gap,
			ms,
			text
		};
	};
	return {
		natural(maxW) {
			const l = lay(maxW);
			return [Math.ceil(l.width + 1), Math.ceil(l.height)];
		},
		build(w) {
			const l = lay(w + .5);
			return {
				inks: glyphInks(l.runs),
				parts: l.parts,
				text: l.text,
				minSize: em,
				revealMs: l.ms
			};
		}
	};
}
const KEYWORDS = new Set("break case catch class const continue def do else elif enum export extends false final finally for from func function go if import in interface is lambda let match new nil none null of package pass private public raise return self static struct super switch this throw true try type var void while with yield async await fn impl mut pub use int float double char bool string and or not print True False None".split(" "));
function tokenColors(line, lang) {
	const colors = new Array(line.length).fill("chalk");
	const commentStart = lang === "python" || lang === "py" || lang === "sh" || lang === "bash" || lang === "ruby" ? "#" : "//";
	const re = /("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`[^`]*`?)|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)/gu;
	let commentAt = -1;
	for (let m = re.exec(line); m !== null; m = re.exec(line)) {
		const c = line.slice(0, m.index).indexOf(commentStart);
		if (c >= 0) {
			commentAt = c;
			break;
		}
		const color = m[1] !== void 0 ? "green" : m[2] !== void 0 ? "orange" : KEYWORDS.has(m[3] ?? "") ? "blue" : null;
		if (color !== null) for (let k = m.index; k < m.index + m[0].length; k += 1) colors[k] = color;
	}
	if (commentAt < 0) commentAt = line.indexOf(commentStart);
	if (commentAt >= 0 && !/["'`]/u.test(line.slice(0, commentAt))) for (let k = commentAt; k < line.length; k += 1) colors[k] = "dim";
	return colors;
}
function codeSizer(code, lang, style) {
	const lines = code.replace(/\r/gu, "").replace(/\t/gu, "  ").split("\n");
	while (lines.length > 1 && lines[lines.length - 1].trim() === "") lines.pop();
	const digits = String(lines.length).length;
	const lay = (size) => {
		const cell = advance("a", "mono") * size;
		const gutter = (digits + 1.2) * cell;
		const lineH = LINE_HEIGHT * size;
		return {
			cell,
			gutter,
			lineH,
			width: gutter + Math.max(...lines.map((l) => [...l].reduce((s, ch) => s + advance(ch, "mono") * size, 0))),
			height: lines.length * lineH
		};
	};
	let size = style.size;
	return {
		lineCount: lines.length,
		natural(maxW) {
			size = style.size;
			while (lay(size).width > maxW && size > LIMITS.minFontSize) size = Math.max(LIMITS.minFontSize, size - 1);
			const l = lay(size);
			return [Math.ceil(l.width + 1), Math.ceil(l.height)];
		},
		build() {
			const l = lay(size);
			const inks = [];
			const parts = {};
			let ms = 0;
			let offset = 0;
			lines.forEach((line, i) => {
				const y = i * l.lineH + 1 * size;
				const numberGlyphs = [];
				const label = String(i + 1).padStart(digits, " ");
				let nx = 0;
				for (const ch of label) {
					numberGlyphs.push({
						ch,
						x: nx,
						w: l.cell
					});
					nx += l.cell;
				}
				const colors = tokenColors(line, lang.toLowerCase());
				const glyphs = [];
				let x = 0;
				let k = 0;
				for (const ch of line) {
					const w = advance(ch, "mono") * size;
					glyphs.push({
						ch,
						x,
						w,
						o: offset + k,
						color: colors[k] ?? "chalk",
						part: `L${i + 1}`
					});
					x += w;
					k += ch.length;
				}
				const lineMs = Math.min(900, glyphs.reduce((s, g) => s + (g.ch.trim() === "" ? 0 : 22), 0) + 60);
				inks.push({
					t: "glyphs",
					run: {
						font: "mono",
						size,
						x: 0,
						y,
						glyphs: numberGlyphs,
						color: "dim"
					},
					ms: 40
				});
				inks.push({
					t: "glyphs",
					run: {
						font: "mono",
						size,
						x: l.gutter,
						y,
						glyphs,
						color: "chalk"
					},
					ms: lineMs
				});
				ms += lineMs + 40;
				offset += line.length + 1;
				parts[`L${i + 1}`] = [
					l.gutter - 8,
					i * l.lineH,
					Math.max(l.cell * 4, x + 16),
					l.lineH
				];
			});
			return {
				inks,
				parts,
				text: lines.join("\n"),
				minSize: size,
				revealMs: ms
			};
		}
	};
}
function tableSizer(rows, header, style, math) {
	const em = style.size;
	const cols = Math.max(...rows.map((r) => r.length));
	const padX = .45 * em;
	const padY = .2 * em;
	const lay = (maxW) => {
		const natural = Array.from({ length: cols }, (_, c) => Math.max(em, ...rows.map((r, i) => {
			const cell = r[c] ?? "";
			if (cell === "") return 0;
			return typeset(cell, {
				font: style.font,
				size: em,
				maxWidth: Infinity,
				align: "start",
				color: style.color,
				math,
				bold: header && i === 0,
				...legacy(style)
			}).width;
		})));
		const available = Math.max(cols * 2 * em, maxW - cols * 2 * padX);
		let widths = natural.slice();
		const total = widths.reduce((s, w) => s + w, 0);
		if (total > available) {
			const floor = 2 * em;
			let excess = total - available;
			for (let guard = 0; guard < cols && excess > .01; guard += 1) {
				const max = Math.max(...widths);
				if (max <= floor) break;
				const tied = widths.filter((w) => w === max).length;
				const next = Math.max(floor, ...widths.filter((w) => w < max), max - excess / tied);
				excess -= (max - next) * tied;
				widths = widths.map((w) => Math.min(w, next));
			}
		}
		const cells = rows.map((r, i) => Array.from({ length: cols }, (_, c) => typeset(r[c] ?? "", {
			font: style.font,
			size: em,
			maxWidth: widths[c],
			align: "start",
			color: style.color,
			math,
			bold: header && i === 0,
			part: `r${i + 1}c${c + 1}`,
			...legacy(style)
		})));
		const heights = cells.map((row) => Math.max(LINE_HEIGHT * em, ...row.map((t) => t.height)) + 2 * padY);
		const colW = widths.map((w) => w + 2 * padX);
		return {
			cells,
			heights,
			colW,
			width: colW.reduce((s, w) => s + w, 0),
			height: heights.reduce((s, h) => s + h, 0)
		};
	};
	return {
		natural(maxW) {
			const l = lay(maxW);
			if (l.width > maxW + 1) throw new Error("table columns cannot fit this width; use fewer columns or a wider region");
			return [Math.ceil(Math.min(maxW, l.width + 1)), Math.ceil(l.height + 1)];
		},
		build(w) {
			const l = lay(w + .5);
			const inks = [];
			const parts = {};
			const xs = [0];
			for (const cw of l.colW) xs.push(xs[xs.length - 1] + cw);
			const ys = [0];
			for (const rh of l.heights) ys.push(ys[ys.length - 1] + rh);
			const width = xs[xs.length - 1];
			const height = ys[ys.length - 1];
			const line = (points, widthPx, color) => {
				const d = pathToD(polylineSegs(points));
				let len = 0;
				for (let i = 1; i < points.length; i += 1) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
				return {
					t: "stroke",
					d,
					length: len,
					width: widthPx,
					color,
					ms: .25 * len
				};
			};
			inks.push(line([
				[0, 0],
				[width, 0],
				[width, height],
				[0, height],
				[0, 0]
			], 3, "chalk"));
			for (let r = 1; r < ys.length - 1; r += 1) inks.push(line([[0, ys[r]], [width, ys[r]]], header && r === 1 ? 4 : 2, header && r === 1 ? "chalk" : "dim"));
			for (let c = 1; c < xs.length - 1; c += 1) inks.push(line([[xs[c], 0], [xs[c], height]], 2, "dim"));
			let ms = 0;
			let text = "";
			l.cells.forEach((row, r) => {
				row.forEach((cell, c) => {
					text += c > 0 ? " | " : r > 0 ? "\n" : "";
					for (const run of offsetRuns(cell.runs, xs[c] + padX, ys[r] + padY + (l.heights[r] - 2 * padY - cell.height) / 2)) inks.push({
						t: "glyphs",
						run: rebase(header && r === 0 ? {
							...run,
							color: "yellow"
						} : run, text.length),
						ms: run.glyphs.reduce((s, g) => s + writeMs(g.ch), 0) * .6
					});
					text += cell.plain;
					ms += cell.writeMs * .6;
					parts[`r${r + 1}c${c + 1}`] = [
						xs[c],
						ys[r],
						l.colW[c],
						l.heights[r]
					];
				});
				parts[`r${r + 1}`] = [
					0,
					ys[r],
					width,
					l.heights[r]
				];
			});
			for (let c = 0; c < cols; c += 1) parts[`c${c + 1}`] = [
				xs[c],
				0,
				l.colW[c],
				height
			];
			const lineMs = inks.filter((i) => i.t === "stroke").reduce((s, i) => s + i.ms, 0);
			return {
				inks,
				parts,
				text,
				minSize: em,
				revealMs: lineMs + ms
			};
		}
	};
}

//#endregion
//#region ../lecture-engine/src/engine/style.ts
const FONT_SIZES = {
	xs: 24,
	s: 30,
	m: 38,
	l: 50,
	xl: 68
};
const STROKE_WIDTHS = {
	thin: 3,
	normal: 5,
	bold: 8
};
function fontSize(size, fallback) {
	const value = size ?? fallback;
	return typeof value === "number" ? value : FONT_SIZES[value];
}
function strokeWidth(stroke, fallback = "normal") {
	return STROKE_WIDTHS[stroke ?? fallback];
}
const CHALK_THEME = {
	id: "chalk",
	background: "#1d2b27",
	ink: {
		chalk: "#f2ead8",
		yellow: "#f3d58a",
		pink: "#f2a7bd",
		blue: "#9cc8f2",
		green: "#a9d99d",
		orange: "#f5b37c",
		red: "#f08a7e",
		dim: "#9aa79f"
	},
	grain: .55,
	pointer: "#f2ead8",
	dimAlpha: .28
};

//#endregion
//#region ../lecture-engine/src/geometry/svg-subset.ts
/**
* Safe SVG subset: `svg, g[transform], path, line, polyline, polygon, rect, circle, ellipse, text, tspan` with stroke,
* fill, width, dash and opacity. Scripts, foreign objects, images, links and `use` are rejected; other unknown tags
* are ignored with a warning. No DOM is needed, so it runs in Node and workers.
*/
const FORBIDDEN = /* @__PURE__ */ new Set([
	"script",
	"foreignobject",
	"image",
	"use",
	"a",
	"iframe",
	"object",
	"embed",
	"animate",
	"set",
	"animatetransform",
	"animatemotion"
]);
const IGNORED = /* @__PURE__ */ new Set([
	"title",
	"desc",
	"defs",
	"style",
	"marker",
	"lineargradient",
	"radialgradient",
	"stop",
	"clippath",
	"mask",
	"pattern",
	"filter",
	"metadata",
	"symbol"
]);
function decodeEntities(s) {
	return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/giu, (_m, e) => {
		const k = e.toLowerCase();
		if (k === "lt") return "<";
		if (k === "gt") return ">";
		if (k === "amp") return "&";
		if (k === "quot") return "\"";
		if (k === "apos") return "'";
		return String.fromCodePoint(k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
	});
}
function parseXml(source) {
	const root = {
		tag: "#root",
		attrs: {},
		children: [],
		text: ""
	};
	const stack = [root];
	const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/\s*([A-Za-z][\w:-]*)\s*>|<\s*([A-Za-z][\w:-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/gu;
	let consumed = 0;
	for (let m = re.exec(source); m !== null; m = re.exec(source)) {
		if (m.index !== consumed) throw new Error("svg: malformed markup");
		consumed = re.lastIndex;
		const top = stack[stack.length - 1];
		if (m[1] !== void 0) {
			top.text += m[1];
			continue;
		}
		if (m[2] !== void 0) {
			const tag = m[2].toLowerCase();
			if (top.tag !== tag) throw new Error(`svg: unexpected </${m[2]}>`);
			stack.pop();
			continue;
		}
		if (m[3] !== void 0) {
			const attrs = {};
			const attrRe = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu;
			for (let a = attrRe.exec(m[4] ?? ""); a !== null; a = attrRe.exec(m[4] ?? "")) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? "");
			const node = {
				tag: m[3].toLowerCase(),
				attrs,
				children: [],
				text: ""
			};
			top.children.push(node);
			if (m[5] !== "/") stack.push(node);
			continue;
		}
		if (m[6] !== void 0) top.text += decodeEntities(m[6]);
	}
	if (consumed !== source.length) throw new Error("svg: malformed markup");
	if (stack.length !== 1) throw new Error(`svg: <${stack[stack.length - 1].tag}> is not closed`);
	return root;
}
function styleOf(node, parent) {
	const css = {};
	for (const part of (node.attrs["style"] ?? "").split(";")) {
		const i = part.indexOf(":");
		if (i > 0) css[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
	}
	const get = (name) => css[name] ?? node.attrs[name];
	const stroke = get("stroke");
	const fill = get("fill");
	const width = get("stroke-width");
	const dash = get("stroke-dasharray");
	const opacity = get("opacity");
	const size = get("font-size");
	const anchor = get("text-anchor");
	const marker = get("marker-end");
	return {
		stroke: stroke === void 0 ? parent.stroke : stroke === "none" ? null : stroke,
		fill: fill === void 0 ? parent.fill : fill === "none" ? null : fill,
		width: width === void 0 ? parent.width : Number.parseFloat(width) || parent.width,
		dash: dash === void 0 ? parent.dash : dash !== "none" && dash.trim() !== "",
		opacity: opacity === void 0 ? parent.opacity : Math.max(0, Math.min(1, Number.parseFloat(opacity))) * parent.opacity,
		size: size === void 0 ? parent.size : Number.parseFloat(size) || parent.size,
		anchor: anchor === "middle" || anchor === "end" ? anchor : anchor === "start" ? "start" : parent.anchor,
		arrowEnd: marker !== void 0 && marker !== "none"
	};
}
const n = (v, fallback = 0) => {
	if (v === void 0) return fallback;
	const x = Number.parseFloat(v);
	return Number.isFinite(x) ? x : fallback;
};
function pointsOf(value) {
	const nums = (value ?? "").match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/giu)?.map(Number) ?? [];
	const out = [];
	for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
	return out;
}
/** Parse the subset. @throws for forbidden content or malformed markup. */
function parseSvg(source) {
	const svg = parseXml(source.trim()).children.find((c) => c.tag === "svg");
	if (svg === void 0) throw new Error("svg: missing <svg> root");
	const warnings = [];
	const items = [];
	const rootStyle = {
		stroke: null,
		fill: "#000000",
		width: 1,
		dash: false,
		opacity: 1,
		size: 16,
		anchor: "start",
		arrowEnd: false
	};
	const ignored = /* @__PURE__ */ new Set();
	const walk = (node, m, parent) => {
		for (const child of node.children) {
			if (FORBIDDEN.has(child.tag)) throw new Error(`svg: <${child.tag}> is not allowed`);
			if (Object.keys(child.attrs).some((k) => k.startsWith("on") || k === "href" || k === "xlink:href")) throw new Error(`svg: event handlers and links are not allowed (<${child.tag}>)`);
			if (IGNORED.has(child.tag)) continue;
			const transform = child.attrs["transform"];
			const cm = transform === void 0 ? m : multiply(m, parseTransform(transform));
			const style = styleOf(child, parent);
			const shape = (segs, closed) => {
				items.push({
					kind: "shape",
					segs: transformPath(segs, cm),
					stroke: style.stroke,
					fill: closed ? style.fill : style.fill !== null && style.stroke === null ? style.fill : null,
					width: style.width * Math.sqrt(Math.abs(cm[0] * cm[3] - cm[1] * cm[2])),
					dash: style.dash,
					closed,
					arrowEnd: style.arrowEnd,
					opacity: style.opacity
				});
			};
			const a = child.attrs;
			switch (child.tag) {
				case "svg":
				case "g":
					walk(child, cm, style);
					break;
				case "path": {
					const segs = parsePath(a["d"] ?? "");
					shape(segs, segs.some((s) => s[0] === "Z"));
					break;
				}
				case "line":
					shape([[
						"M",
						n(a["x1"]),
						n(a["y1"])
					], [
						"L",
						n(a["x2"]),
						n(a["y2"])
					]], false);
					break;
				case "polyline":
					shape(polylineSegs(pointsOf(a["points"])), false);
					break;
				case "polygon":
					shape(polylineSegs(pointsOf(a["points"]), true), true);
					break;
				case "rect":
					shape(rectSegs(n(a["x"]), n(a["y"]), n(a["width"]), n(a["height"])), true);
					break;
				case "circle":
					shape(ellipseSegs(n(a["cx"]), n(a["cy"]), n(a["r"]), n(a["r"])), true);
					break;
				case "ellipse":
					shape(ellipseSegs(n(a["cx"]), n(a["cy"]), n(a["rx"]), n(a["ry"])), true);
					break;
				case "text": {
					const content = (child.text + child.children.filter((c) => c.tag === "tspan").map((c) => c.text).join("")).replace(/\s+/gu, " ").trim();
					if (content === "") break;
					const [x, y] = apply(cm, n(a["x"]), n(a["y"]));
					const k = Math.sqrt(Math.abs(cm[0] * cm[3] - cm[1] * cm[2]));
					items.push({
						kind: "text",
						text: content,
						x,
						y,
						size: style.size * k,
						anchor: style.anchor,
						stroke: null,
						fill: style.fill ?? style.stroke,
						width: 0,
						dash: false,
						closed: false,
						arrowEnd: false,
						opacity: style.opacity
					});
					break;
				}
				default: ignored.add(child.tag);
			}
		}
	};
	const style = styleOf(svg, rootStyle);
	walk(svg, IDENTITY, style);
	if (ignored.size > 0) warnings.push(`svg: ignored <${[...ignored].join(">, <")}>`);
	if (items.length === 0) throw new Error("svg: nothing drawable");
	const vb = (svg.attrs["viewbox"] ?? "").split(/[\s,]+/u).map(Number);
	let viewBox;
	if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) viewBox = [
		vb[0],
		vb[1],
		vb[2],
		vb[3]
	];
	else {
		const w = n(svg.attrs["width"], 0);
		const h = n(svg.attrs["height"], 0);
		if (w > 0 && h > 0) viewBox = [
			0,
			0,
			w,
			h
		];
		else {
			let x0 = Infinity;
			let y0 = Infinity;
			let x1 = -Infinity;
			let y1 = -Infinity;
			for (const item of items) {
				for (const s of item.segs ?? []) for (let i = 1; i + 1 < s.length; i += 2) {
					const x = s[i];
					const y = s[i + 1];
					x0 = Math.min(x0, x);
					x1 = Math.max(x1, x);
					y0 = Math.min(y0, y);
					y1 = Math.max(y1, y);
				}
				if (item.x !== void 0 && item.y !== void 0) {
					x0 = Math.min(x0, item.x);
					x1 = Math.max(x1, item.x);
					y0 = Math.min(y0, item.y - (item.size ?? 0));
					y1 = Math.max(y1, item.y);
				}
			}
			viewBox = x0 === Infinity ? [
				0,
				0,
				100,
				100
			] : [
				x0 - 4,
				y0 - 4,
				Math.max(1, x1 - x0 + 8),
				Math.max(1, y1 - y0 + 8)
			];
		}
	}
	return {
		viewBox,
		items,
		warnings
	};
}

//#endregion
//#region ../lecture-engine/src/timing/narration.ts
const SHORT_PAUSE = /* @__PURE__ */ new Set([..."，、；：,;:"]);
const LONG_PAUSE = /* @__PURE__ */ new Set([..."。！？.!?…"]);
/** Split narration into spoken text and cue offsets. */
function parseNarration(say) {
	const source = say ?? "";
	const cues = [];
	let text = "";
	const re = /\[\[\s*([A-Za-z0-9_-]{1,32})\s*\]\]/gu;
	let last = 0;
	for (let m = re.exec(source); m !== null; m = re.exec(source)) {
		text += source.slice(last, m.index);
		cues.push({
			name: m[1],
			offset: text.length
		});
		last = re.lastIndex;
	}
	text += source.slice(last);
	const sentences = [];
	let start = 0;
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		if (ch === "\n" || LONG_PAUSE.has(ch) && !(ch === "." && /\d/u.test(text[i + 1] ?? ""))) {
			let j = i + 1;
			while (j < text.length && (LONG_PAUSE.has(text[j]) || "”’」』)）".includes(text[j]))) j += 1;
			if (text.slice(start, j).trim() !== "") sentences.push([start, j]);
			start = j;
			i = j - 1;
		}
	}
	if (text.slice(start).trim() !== "") sentences.push([start, text.length]);
	return {
		text,
		cues,
		sentences
	};
}
/** Recover a question even in an older lecture where the teacher asked it aloud and only requested a wait. */
function resolveThen(then, narration) {
	if (then !== "wait") return then ?? "go";
	for (const [start, end] of narration.sentences) {
		const sentence = narration.text.slice(start, end).trim();
		if (/[?？]/u.test(sentence)) return { check: { ask: sentence.slice(-LIMITS.askChars) } };
	}
	return "wait";
}
/**
* Per-character timing weights: `weights[i]` is the ms spent before reaching offset i+1 (cumulative form in
* `cumulative`). Latin words carry their whole cost on the first letter.
*/
function narrationWeights(text) {
	const cumulative = new Float64Array(text.length + 1);
	const words = [];
	let t = 0;
	let i = 0;
	while (i < text.length) {
		const cp = text.codePointAt(i);
		const ch = String.fromCodePoint(cp);
		const len = ch.length;
		let cost = 0;
		if (/[A-Za-z]/u.test(ch)) {
			let j = i;
			while (j < text.length && /[A-Za-z'’-]/u.test(text[j])) j += 1;
			const letters = j - i;
			words.push([i, t]);
			cost = 380 + Math.max(0, letters - 6) * 15;
			for (let k = i; k < j; k += 1) cumulative[k] = t + cost * ((k - i) / letters);
			t += cost;
			i = j;
			cumulative[i] = t;
			continue;
		}
		cumulative[i] = t;
		if (isWide(cp) && !SHORT_PAUSE.has(ch) && !LONG_PAUSE.has(ch)) {
			words.push([i, t]);
			cost = 250;
		} else if (/\d/u.test(ch)) {
			if (!/\d/u.test(text[i - 1] ?? "")) words.push([i, t]);
			cost = 180;
		} else if (SHORT_PAUSE.has(ch)) cost = 220;
		else if (LONG_PAUSE.has(ch)) cost = 420;
		else if (ch === "\n") cost = 500;
		else if (ch.trim() === "") cost = 0;
		else cost = 120;
		t += cost;
		for (let k = 1; k <= len; k += 1) cumulative[i + k] = t;
		i += len;
	}
	cumulative[text.length] = t;
	return {
		cumulative,
		total: Math.round(t),
		words
	};
}
/** Canonical narration timing: total ms, cue times and word starts. */
function narrationTiming(n) {
	const { cumulative, total, words } = narrationWeights(n.text);
	const cues = {};
	for (const cue of n.cues) if (!(cue.name in Object.prototype)) cues[cue.name] = Math.round(cumulative[cue.offset] ?? total);
	return {
		sayMs: total,
		cues,
		words: words.map(([o, ms]) => [o, Math.round(ms)])
	};
}

//#endregion
//#region ../lecture-engine/src/timing/schedule.ts
const SPEED_FACTOR = {
	instant: 0,
	fast: .6,
	normal: 1,
	slow: 1.6
};
const DEFAULT_PAUSE = 400;
const cueKey = (ref) => String(ref);
/**
* Time of a cue in a timing record: own, finite entries only, so a name that Object.prototype carries never reads as
* a time.
* @returns the time, or `undefined` when the record has no such cue.
*/
function cueTime(cues, name) {
	if (!Object.hasOwn(cues, name)) return void 0;
	const value = cues[name];
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function scheduleBeat(items, cues, sayMs, pause) {
	let prevStart = 0;
	let prevEnd = 0;
	let last = 0;
	const actions = [];
	for (const item of items) {
		const start = item.at !== void 0 ? cueTime(cues, cueKey(item.at)) ?? (cueKey(item.at) === "0" ? 0 : prevEnd) : item.with === true ? prevStart : prevEnd;
		const end = start + (item.dur ?? Math.round(item.natural * SPEED_FACTOR[item.speed ?? "normal"]));
		actions.push([Math.round(start), Math.round(end)]);
		prevStart = start;
		prevEnd = end;
		last = Math.max(last, end);
	}
	return {
		actions,
		ms: Math.round(Math.max(sayMs, last) + (pause ?? 400))
	};
}
/** Clamp helper for natural durations. */
const clampMs = (value, lo, hi) => Math.round(Math.max(lo, Math.min(hi, value)));

//#endregion
//#region ../lecture-engine/src/math/provider.ts
const GREEK = {
	alpha: "α",
	beta: "β",
	gamma: "γ",
	delta: "δ",
	epsilon: "ε",
	theta: "θ",
	lambda: "λ",
	mu: "μ",
	pi: "π",
	rho: "ρ",
	sigma: "σ",
	tau: "τ",
	phi: "φ",
	omega: "ω",
	Delta: "Δ",
	Sigma: "Σ",
	Omega: "Ω",
	Pi: "Π",
	times: "×",
	cdot: "·",
	div: "÷",
	pm: "±",
	le: "≤",
	ge: "≥",
	ne: "≠",
	approx: "≈",
	infty: "∞",
	to: "→",
	sqrt: "√",
	sum: "Σ",
	int: "∫"
};
/** Readable text when a formula cannot be drawn, or for a screen reader. */
function plainMath(tex) {
	return tex.replace(/\\part\{[^}]*\}/gu, "").replace(/\\[dt]?frac\{([^}]*)\}\{([^}]*)\}/gu, "($1)/($2)").replace(/\\([A-Za-z]+)/gu, (_m, name) => Object.hasOwn(GREEK, name) ? GREEK[name] : "").replace(/\\[,;! ]/gu, " ").replace(/[{}$]/gu, "").replace(/\^2/gu, "²").replace(/\^3/gu, "³");
}
/** Plain-text fallback: approximates TeX with Unicode and lays it out at 0.6 em per character, 1 em for wide ones. */
const textMathProvider = {
	id: "text-fallback/1",
	layout(tex) {
		const text = plainMath(tex);
		const glyphs = [];
		let x = 0;
		for (const ch of text) {
			if (ch === " ") {
				x += .3;
				continue;
			}
			const wide = isWide(ch.codePointAt(0) ?? 0);
			const w = wide ? 1 : .6;
			glyphs.push({
				ch,
				box: [
					x,
					-.75,
					w,
					1
				],
				text: {
					value: ch,
					x,
					y: 0,
					size: 1,
					font: wide ? "hand" : "print"
				}
			});
			x += w;
		}
		return {
			width: x,
			ascent: .8,
			descent: .25,
			glyphs
		};
	}
};

//#endregion
//#region ../lecture-engine/src/util/hash.ts
/** Deterministic hashing and seeded randomness; seeds derive from ids, never from the clock. */
/** 32-bit FNV-1a of a string. */
function hashString(value) {
	let h = 2166136261;
	for (let i = 0; i < value.length; i += 1) {
		h ^= value.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

//#endregion
//#region ../lecture-engine/src/engine/sheet.ts
const HEADER = 62;
const PAD = 17;
const INSET = 24;
const plain = "#efe9da";
const keywords = new Set("async await function import from export class const let var if else return throw try catch new as type interface public private readonly null undefined true false for while in of def self with raise except pass None True False fn pub use match mut struct impl".split(" "));
const palette = [
	plain,
	"pink",
	"pink",
	"green",
	"orange",
	"dim",
	"blue",
	"yellow"
];
/** Read token lengths in UTF-16, not glyph counts. Keep independent lexical state for the two sides of a patch. */
function highlight(row, lang, state) {
	const { text, tokens } = row;
	if (tokens && tokens.length % 2 === 0) {
		const colors = [];
		for (let i = 0; i < tokens.length; i += 2) {
			const length = tokens[i];
			if (length <= 0 || length + colors.length > text.length) break;
			for (let j = 0; j < length; j++) colors.push(palette[tokens[i + 1]] ?? plain);
		}
		if (colors.length === text.length) return colors;
	}
	const colors = [];
	const hash = /^(?:py|python|sh|bash|shellscript|powershell|ruby|rb|yaml|r|toml|dockerfile)$/iu.test(lang);
	const word = /[\p{L}_$][\p{L}\p{N}_$]*|\d+(?:\.\d+)?|./suy;
	let mode = row.kind === "remove" ? state.old : state.new;
	for (let i = 0; i < text.length;) {
		const start = i, ch = text[i];
		let color = plain;
		if (mode === "/*" || !mode && !hash && text.startsWith("/*", i)) {
			const end = text.indexOf("*/", i + (mode ? 0 : 2));
			mode = end < 0 ? "/*" : "";
			i = end < 0 ? text.length : end + 2;
			color = "dim";
		} else if (mode === "`" || ch === "`" || ch === "\"" || ch === "'") {
			const quote = mode || ch;
			if (!mode) i++;
			mode = quote === "`" ? "`" : "";
			while (i < text.length) {
				const c = text[i++];
				if (c === quote) {
					mode = "";
					break;
				}
				if (c === "\\" && i < text.length) i++;
			}
			color = "green";
		} else if (hash ? ch === "#" : text.startsWith("//", i)) {
			i = text.length;
			color = "dim";
		} else {
			word.lastIndex = i;
			const token = word.exec(text)[0];
			i += token.length;
			color = /^\d/u.test(token) ? "orange" : keywords.has(token) ? "pink" : /^[\p{L}_$]/u.test(token) && text[i] === "(" ? "blue" : plain;
		}
		for (let j = start; j < i; j++) colors.push(color);
	}
	if (row.kind !== "add") state.old = mode;
	if (row.kind !== "remove") state.new = mode;
	return colors;
}
function columns(text, size, colors, indent = 0, font = "mono") {
	let x = 0, offset = 0;
	const result = [];
	for (const ch of text) {
		const value = ch === "	" ? "  " : ch;
		if (indent > 0 && !ch.trim()) {
			indent -= value.length;
			offset += ch.length;
			continue;
		}
		const w = (ch === "	" ? 2 * advance(" ", font) : advance(ch, font)) * size;
		result.push({
			ch: value,
			x,
			w,
			...colors ? {
				color: colors[offset] ?? plain,
				o: offset
			} : {}
		});
		offset += ch.length;
		x += w;
	}
	return result;
}
const span = (glyphs) => glyphs.length ? glyphs.at(-1).x + glyphs.at(-1).w : 0;
function wrap(glyphs, width, size) {
	const lines = [];
	const code = glyphs[0]?.o !== void 0;
	const indent = Math.min(width * .35, (glyphs.find((g) => g.ch.trim())?.x ?? 0) + 2 * size * advance(" ", "mono"));
	for (let start = 0; start < glyphs.length;) {
		const x = start && code ? indent : 0;
		const shift = x - glyphs[start].x;
		let end = start, boundary = start;
		while (end < glyphs.length) {
			const g = glyphs[end];
			if (g.x + shift + g.w > width && end > start) break;
			if (g.ch === ".") boundary = end;
			end++;
			if (/^[\s,;:|=&+\-/*({[<>]+$/u.test(g.ch)) boundary = end;
		}
		if (end < glyphs.length && boundary > start && glyphs[boundary - 1].x + shift > x + size) end = boundary;
		const run = glyphs.slice(start, end).map((g) => ({
			...g,
			x: g.x + shift
		}));
		if (x) run.unshift({
			ch: "↪",
			color: "dim",
			x: -size * 1.2,
			w: size
		});
		lines.push(run);
		start = end;
	}
	return lines.length ? lines : [[]];
}
/** Remove common indentation before scaling. Only wrap if even the smallest readable code is too wide. */
function layoutSheet(sheet, box) {
	const [, , width, height] = box;
	if (!box.every(Number.isFinite) || width < 220 || height < 140 || width > 1600 || height > 900) throw new Error("Invalid sheet box");
	const expanded = sheet.rows.map((r) => r.text.replaceAll("	", "  "));
	const indent = Math.min(...expanded.filter((line) => line.trim()).map((line) => line.search(/\S/u)));
	const text = expanded.map((line) => line.slice(indent));
	const gutter = 96 + (Math.max(2, ...sheet.rows.map((r) => String(Math.max(r.new ?? 0, r.old ?? 0)).length)) - 2) * 14;
	const available = width - gutter - INSET;
	if (available < LIMITS.minFontSize * 3) throw new Error("Widen the sheet to fit its line numbers");
	const longest = Math.max(...text.map((line) => span(columns(line, 1))));
	const size = Math.min(26, Math.max(LIMITS.minFontSize, Math.floor(Math.min(available / Math.max(1, longest), (height - HEADER - 34) / (1.4 * sheet.rows.length)))));
	const state = {
		old: "",
		new: ""
	};
	const rows = sheet.rows.map((line) => ({
		line,
		runs: wrap(columns(line.text, size, highlight(line, sheet.lang, state), indent), available, size)
	}));
	const count = rows.reduce((n, r) => n + r.runs.length, 0);
	const room = height - HEADER - 34;
	return {
		sheet,
		box,
		size,
		pitch: Math.max(size * 1.4, Math.min(52, room / count)),
		gutter,
		rows,
		revision: hashString(JSON.stringify([sheet, box])).toString(36)
	};
}
const opacity = (kind, phase) => Number(!(kind === "add" && phase === "old") && !(kind === "remove" && phase === "new"));
const mix = (a, b, p) => a + (b - a) * p;
/** Vertical offset in visual lines (one long source line may wrap many times). */
function scroll(layout, phase, look) {
	if (!look) return 0;
	const capacity = Math.max(1, Math.floor((layout.box[3] - HEADER - 34) / layout.pitch + 1e-8));
	let total = 0, target = 0;
	for (const { line, runs } of layout.rows) {
		if (!opacity(line.kind, phase)) continue;
		if (line[look.side] === look.from) {
			const col = look.cols?.[0];
			target = total + (col === void 0 ? 0 : Math.max(0, runs.findIndex((run) => run.some((g) => (g.o ?? -1) >= col))));
		}
		total += runs.length;
	}
	return Math.max(0, Math.min(total - capacity, target - Math.floor(capacity * .4)));
}
/** Sample a transition in normalized time. No timers, previous frame, filesystem or ambient palette. */
function sheetFrame(layout, settings = {}) {
	const { sheet, box, rows, size, pitch, gutter } = layout;
	const [left, top, width, height] = box;
	const key = settings.key ?? "sheet";
	const from = settings.from ?? "diff", to = settings.to ?? from;
	const p = settings.reduced ? 1 : Math.min(1, Math.max(0, settings.progress ?? 1));
	if (!Number.isFinite(p)) throw new Error("Invalid change time");
	const ease = p * p * (3 - 2 * p);
	const original = mix(Number(from === "old"), Number(to === "old"), ease);
	const ops = [];
	const lines = /* @__PURE__ */ new Map();
	const weights = /* @__PURE__ */ new Map();
	const fill = (d, color, alpha = 1) => ops.push({
		op: "fill",
		d,
		color,
		alpha,
		seed: ops.length
	});
	const line = (d, color, width = 3, alpha = 1) => ops.push({
		op: "stroke",
		d,
		color,
		width,
		alpha,
		seed: ops.length,
		dash: false,
		length: 1600,
		prefix: 1
	});
	const glyphs = (glyphs, x, y, size, color, alpha = 1, font = "mono") => {
		ops.push({
			op: "glyphs",
			run: {
				glyphs,
				font,
				x,
				y,
				size,
				color
			},
			alpha,
			reveal: glyphs.length,
			seed: ops.length
		});
	};
	const write = (s, x, y, size, color, alpha = 1) => glyphs(columns(s, size), x, y, size, color, alpha);
	const rect = (x, y, w, h, color, alpha = 1) => fill(pathToD(rectSegs(x, y, w, h)), color, alpha);
	const x2 = left + width, y2 = top + height;
	const paper = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}Z`;
	for (let d = 18; d >= 0; d -= 2) fill(paper(left - d, top + 12 - d, width + d * 2, height + d * 2, 12 + d), "#000000", .036);
	fill(paper(left, top, width, height, 12), "#14201c");
	line(paper(left, top, width, height, 12), "#34443e", 1.2);
	line(`M${left} ${top + HEADER}H${x2}`, "#2b3a34", 1.5);
	const add = rows.filter((r) => r.line.kind === "add").length;
	const remove = rows.filter((r) => r.line.kind === "remove").length;
	const changes = add || remove;
	const count = [add ? `+${add}` : "", remove ? `−${remove}` : ""].filter(Boolean).join("  ");
	const limit = width - 48 - (changes ? span(columns(count, 24)) + INSET : 0);
	const path = sheet.path.split(/[/\\]/u);
	let header = path.pop();
	while (path.length && span(columns(`${path.length > 1 ? "…/" : ""}${path.at(-1)}/${header}`, 24)) <= limit) header = `${path.pop()}/${header}`;
	if (path.length) header = `…/${header}`;
	const pathSize = Math.min(24, limit / Math.max(1, span(columns(header, 1))));
	const lastSlash = Math.max(header.lastIndexOf("/"), header.lastIndexOf("\\"));
	const folder = header.slice(0, lastSlash + 1);
	write(folder, left + 28, top + 40, pathSize, "dim");
	write(header.slice(lastSlash + 1), left + 28 + span(columns(folder, pathSize)), top + 40, pathSize, plain);
	if (changes) {
		if (add) write(`+${add}`, x2 - INSET - span(columns(count, 24)), top + 40, 24, "green");
		if (remove) write(`−${remove}`, x2 - INSET - span(columns(`−${remove}`, 24)), top + 40, 24, "red");
	}
	for (const cx of [left + 46, x2 - 46]) {
		const dot = (j, k, radius, color, a) => fill(pathToD(ellipseSegs(cx + j, top + k, radius, radius)), color, a);
		dot(1, 5, 14, "#000000", .28);
		dot(0, 1, 12, "#b8843b", 1);
		for (let i = 0; i < 10; i++) dot(-i * .38, -i * .4, 11 - i * .94, "#ffecac", .21);
	}
	const codeX = left + gutter;
	const y0 = top + HEADER + PAD;
	const offset = mix(scroll(layout, from, settings.previous), scroll(layout, to, settings.anchor ?? settings.look), ease);
	let y = y0 - offset * pitch;
	const { look } = settings;
	const pointed = /* @__PURE__ */ new Map();
	const marked = [];
	for (const { line: source, runs } of rows) {
		const weight = mix(opacity(source.kind, from), opacity(source.kind, to), ease);
		if (weight <= 0) continue;
		const h = pitch * weight * runs.length;
		const nextY = y + h;
		if (nextY <= y0 || y >= y2 - PAD) {
			y = nextY;
			continue;
		}
		const firstVisible = Math.max(y0, y), lastVisible = Math.min(y2 - PAD, nextY);
		const alpha = Math.max(0, (weight - .55) / .45);
		const removed = source.kind === "remove";
		const emphasis = alpha * (1 - original);
		if (source.kind !== "context" && emphasis > 0) {
			const tint = removed ? "red" : "green";
			rect(left + 1, firstVisible, width - 2, lastVisible - firstVisible, tint, .11 * emphasis);
			rect(left + 1, firstVisible, 5, lastVisible - firstVisible, tint, .96 * emphasis);
		}
		const tip = runs[0].find((g) => g.ch.trim())?.x ?? 0;
		const bounds = [
			codeX + tip,
			firstVisible,
			Math.max(1, ...runs.map((run) => span(run) - tip)),
			lastVisible - firstVisible
		];
		const active = look && (source[look.side] ?? -1) >= look.from && (source[look.side] ?? Infinity) <= look.to;
		if (active && !look.cols && alpha > .6) marked.push(bounds);
		for (const id of [source.old && `old${source.old}`, source.new && `L${source.new}`]) {
			if (!id) continue;
			lines.set(id, bounds);
			weights.set(id, alpha);
		}
		if (alpha > 0) {
			const baseline = y + pitch * weight / 2 + size * .32;
			const number = original > .5 && source.old ? source.old : source.new ?? source.old;
			const fits = (base) => base >= y0 + size * .6 && base <= y2 - PAD - size * .12;
			if (number && fits(baseline)) write(String(number), codeX - 38 - span(columns(String(number), 21)), baseline - 1, 21, "#7d8e85", alpha);
			if (source.kind !== "context" && emphasis > 0 && fits(baseline)) write(removed ? "−" : "+", codeX - 24, baseline, size, removed ? "red" : "green", emphasis);
			for (const [i, run] of runs.entries()) {
				const rowY = baseline + i * pitch * weight;
				if (!fits(rowY)) continue;
				glyphs(run, codeX, rowY, size, plain, removed ? alpha - emphasis * .31 : alpha);
				if (active && look.cols) {
					const [a, b] = look.cols;
					const chars = run.filter((g) => g.o !== void 0 && g.o >= a && g.o < b);
					if (chars.length) {
						line(`M${codeX + chars[0].x} ${rowY + 5} L${codeX + span(chars)} ${rowY + 6}`, "yellow", 4, alpha);
						pointed.set(anchor(look), [
							codeX,
							y + i * pitch * weight,
							span(run),
							pitch * weight
						]);
					}
				}
				if (removed && emphasis > 0) line(`M${codeX + (run.find((g) => g.o !== void 0 && g.ch.trim())?.x ?? 0)} ${rowY - size * .3}H${codeX + span(run)}`, "#efb6ad", 2.6, emphasis);
			}
		}
		y = nextY;
	}
	if (offset > .01) write("···", left + 26, y0 - 1, 24, "dim");
	if (y > y2 - PAD + .01) write("···", left + 26, y2 - 1, 24, "dim");
	if (ease === 1 && !lines.size && rows.every((row) => !opacity(row.line.kind, to))) glyphs(columns(to === "new" ? "改后无此段代码" : "改前无此段代码", 32, void 0, 0, "hand"), codeX, y0 + 54, 32, "dim", 1, "hand");
	if (marked.length) {
		const x = Math.min(...marked.map((r) => r[0])) - 8, y = marked[0][1];
		const right = Math.max(...marked.map((r) => r[0] + r[2])) + 8, bottom = marked.at(-1)[1] + marked.at(-1)[3];
		line(`M${x + 20} ${y} C${x - 12} ${y + 1} ${x - 12} ${bottom} ${x + 18} ${bottom} Q${right} ${bottom + 3} ${right} ${bottom - 7} Q${right + 20} ${y} ${right - 23} ${y} Q${x + 8} ${y - 4} ${x} ${y + 5}`, "yellow", 4);
	}
	const textX = x2 + 85;
	const marginTop = settings.sketch === "top" ? 480 : top;
	const marginBottom = settings.sketch === "bottom" ? 500 : settings.conclusion ? y2 - 110 : y2;
	const notes = (settings.notes ?? []).flatMap((note) => {
		const target = pointed.get(note.line) ?? lines.get(note.line);
		if (!target) {
			if (!rows.some((r) => `L${r.line.new}` === note.line || `old${r.line.old}` === note.line)) throw new Error(`Unknown sheet line ${note.line}`);
			return [];
		}
		const font = note.size ?? 36;
		const room = 1560 - textX;
		const tag = /^(要确认|不用改) · /u.exec(note.text);
		const chunks = wrap(columns(note.text.slice(tag?.[0].length ?? 0), font, void 0, 0, "hand"), room, font);
		const h = (chunks.length + Number(!!tag)) * font * 1.18;
		const center = target[1] + target[3] / 2;
		return [{
			note,
			center,
			h,
			font,
			tag: tag?.[1],
			chunks,
			y: center - h / 2,
			start: Math.min(x2 - 6, target[0] + target[2] + 28),
			alpha: weights.get(note.line)
		}];
	});
	let needed = notes.reduce((n, note) => n + note.h + 6, 0);
	while (notes.length > 1 && needed > marginBottom - marginTop) needed -= notes.shift().h + 6;
	notes.sort((a, b) => a.center - b.center);
	let cursor = marginTop;
	for (const item of notes) {
		item.y = Math.max(cursor, item.y);
		cursor = item.y + item.h + 6;
	}
	cursor = marginBottom;
	for (let i = notes.length - 1; i >= 0; i--) {
		const item = notes[i];
		item.y = Math.min(cursor - item.h, item.y);
		cursor = item.y - 6;
	}
	for (const { note, center, h, font, tag, chunks, y, start, alpha } of notes) {
		const color = note.color ?? "yellow";
		const end = textX - 19, mid = y + h / 2;
		line(`M${start} ${center} H${x2} C${x2 + 30} ${center} ${end - 30} ${mid} ${end} ${mid} M${end - 16} ${mid - 10} L${end} ${mid} ${end - 16} ${mid + 10}`, color, 3.6, alpha);
		if (tag) glyphs(columns(tag, font, void 0, 0, "hand"), textX, y + font * .92, font, tag === "要确认" ? "orange" : "dim", alpha, "hand");
		chunks.forEach((run, i) => glyphs(run, textX, y + ((i + Number(!!tag)) * 1.18 + .92) * font, font, tag ? "chalk" : color, alpha, "hand"));
	}
	if (settings.conclusion) {
		const size = 36;
		const chunks = wrap(columns(settings.conclusion, size, void 0, 0, "hand"), 1560 - textX, size).slice(0, 2);
		const y = settings.sketch === "bottom" ? 864 : y2 - 24;
		chunks.forEach((run, i) => glyphs(run, textX, y - (chunks.length - i - 1) * size * 1.2, size, "chalk", 1, "hand"));
		line(`M${textX} ${y + 14} q120 4 ${Math.max(...chunks.map(span))} 0`, "yellow", 5);
	}
	return {
		ink: {
			key,
			rev: `${layout.revision}:${from}:${to}:${offset}:${hashString(JSON.stringify([
				settings.notes,
				settings.look,
				settings.sketch,
				settings.conclusion
			]))}`,
			tx: 0,
			ty: 0,
			sx: 1,
			sy: 1,
			alpha: 1,
			box: [
				left - 18,
				top - 14,
				notes.length || settings.conclusion ? 1580 - left : width + 36,
				height + 44
			],
			settled: ease === 1,
			ops
		},
		lines,
		notes: notes.map(({ note, y, h, chunks, start }) => ({
			line: note.line,
			box: [
				textX,
				y,
				Math.max(...chunks.map(span)),
				h
			],
			start
		}))
	};
}
const anchor = (look) => look.side === "old" ? `old${look.from}` : `L${look.from}`;
/** Project only beats of this sheet generation, never those of the incoming sheet during a slide. */
function sampleSheet(layout, timed, key, beat, t, reduced) {
	const tracks = timed.byKey.get(key) ?? [];
	const first = tracks.find((tr) => tr.kind === "reveal")?.beat ?? 0;
	const end = Math.min(beat, (tracks.find((tr) => tr.kind === "erase")?.beat ?? Infinity) - 1);
	const notes = [];
	let shot, previous, lastLook, conclusion;
	let sketch;
	for (let i = first; i <= end; i++) {
		const model = timed.model.beats[i];
		const current = model.spec.code;
		if (!current) continue;
		previous = shot;
		if (shot?.look) lastLook = shot.look;
		shot = current;
		const drawing = model.created.find((id) => id.startsWith("sketch"));
		if (!shot.sketch) sketch = void 0;
		else if (drawing) sketch = drawing.startsWith("sketchT") ? "top" : "bottom";
		if (shot.note && !shot.look) conclusion = shot.note;
		if (shot.note && shot.look) {
			const line = anchor(shot.look);
			const look = shot.look;
			const removed = look.side === "old" && layout.rows.some((r) => r.line.kind === "remove" && r.line.old === look.from);
			notes.push({
				line,
				text: shot.note,
				color: removed ? "dim" : i === end ? "yellow" : "blue"
			});
		}
	}
	return {
		ink: sheetFrame(layout, {
			key,
			notes,
			progress: !previous || reduced || end !== beat ? 1 : Math.min(1, (t - timed.beatStart[beat]) / Math.max(1, Math.min(420, timed.timings[beat].ms - 1))),
			from: previous?.state ?? shot?.state ?? "diff",
			to: shot?.state ?? "diff",
			previous: lastLook,
			anchor: shot?.look ?? lastLook,
			look: shot?.look,
			conclusion,
			sketch
		}).ink,
		text: [
			shot?.look && anchor(shot.look),
			shot?.note,
			layout.sheet.path,
			shot?.state
		].filter(Boolean).join(" · ")
	};
}

//#endregion
//#region ../lecture-engine/src/engine/accept.ts
var BeatError = class extends Error {
	path;
	constructor(path, message) {
		super(message);
		this.path = path;
	}
};
const FULL_CAMERA = [
	0,
	0,
	BOARD_W,
	900
];
/** A cue name: a number or a word starting with a letter. */
const CUE_NAME = /^(?:\d{1,2}|[A-Za-z][A-Za-z0-9_-]{0,31})$/u;
const TEXT_KINDS = /* @__PURE__ */ new Set([
	"text",
	"math",
	"list",
	"code",
	"table"
]);
/** Kinds whose inside is meant to hold other content: a value in a box, a label on a plot or a picture. */
const CONTAINERS = /* @__PURE__ */ new Set([
	"shape",
	"axes",
	"plot",
	"image",
	"svg"
]);
/**
* Whether an element is a line, arrow, polyline or brace, whose bounding box is mostly empty board.
* @param model - the element.
* @returns true for line-like shapes.
*/
function isThin(model) {
	return model.kind === "shape" && /^(?:line|arrow|doubleArrow|polyline|brace)\b/u.test(model.text);
}
/** Id of the title Citer writes: the model marks, points at, focuses, erases and keeps it like its own writing. */
const TITLE_ID = "title";
const TITLE_LAYOUTS = /* @__PURE__ */ new Set([
	"title-main",
	"title-2col",
	"title-main-side"
]);
/** A title as Citer compares and writes it: one line of text, bold markers off for the comparison only. */
const titleLine = (s) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/gu, " ").replace(/\s+/gu, " ").trim();
const sameTitle = (a, b) => titleLine(a.replace(/\*\*/gu, "")) === titleLine(b.replace(/\*\*/gu, ""));
/**
* Vertical extent of the ink of laid-out runs, [top, height] in their coordinates: text glyphs from 0.9 em above their
* baseline to 0.2 em below it, where the handwriting's strokes are, not its 1.35 em line box; formula glyphs by their
* outline box. Content written into the second row of cells starts just below a title centred in its strip.
*/
function inkBand(runs) {
	let top = Infinity;
	let bottom = -Infinity;
	for (const run of runs) for (const g of run.glyphs) {
		const size = g.text?.size ?? run.size;
		const base = run.y + (g.text?.dy ?? 0);
		const [t, b] = g.v !== void 0 ? [run.y + g.v[0], run.y + g.v[0] + g.v[1]] : [base - .9 * size, base + .2 * size];
		top = Math.min(top, t);
		bottom = Math.max(bottom, b);
	}
	return top === Infinity ? [0, 0] : [top, bottom - top];
}
/** Where an element's ink stands on the board: glyphs by their ink band (see inkBand), strokes, fills and pictures by their bounds. */
function inkRect(model) {
	const rects = [];
	for (const ink of model.inks) {
		if (ink.t !== "glyphs" || ink.run.glyphs.length === 0) continue;
		const { run } = ink;
		const first = run.glyphs[0];
		const last = run.glyphs[run.glyphs.length - 1];
		const [top, h] = inkBand([run]);
		rects.push([
			model.box[0] + run.x + first.x,
			model.box[1] + top,
			last.x + last.w - first.x,
			h
		]);
	}
	const rest = inkBounds(model.inks.filter((ink) => ink.t !== "glyphs"));
	if (rest !== null) rects.push([
		model.box[0] + rest[0],
		model.box[1] + rest[1],
		rest[2],
		rest[3]
	]);
	return unionAll(rects);
}
/**
* The scene's title, written by Citer in the `title` region of the title-* layouts. The model names every scene and
* picks these layouts for a title it then rarely writes, so boards opened on an empty band. Chalk and centred like a
* heading, one line from the large size down to body size, then wrapped, at most two lines, always inside its strip;
* a title that does not fit even so is not written, since cut or piled up it would read worse than none. Visible from
* the scene's first moment at no cost in time. Code lectures draw their own heading.
*/
function sceneTitle(spec, regions, math, strict) {
	if (spec.code !== void 0 || !TITLE_LAYOUTS.has(spec.layout ?? "title-main")) return null;
	const region = regions.get("title")?.rect;
	if (region === void 0) return null;
	const text = titleLine(spec.title);
	if (text === "") return null;
	const lay = (size, maxWidth) => {
		for (const provider of [math, textMathProvider]) try {
			return typeset(text, {
				font: "hand",
				size,
				maxWidth,
				align: "center",
				color: "chalk",
				math: provider,
				...strict ? { strict } : {}
			});
		} catch (error) {
			if (!(error instanceof Error)) throw error;
		}
		return null;
	};
	const fits = (laid) => laid.width <= region[2] + .5 && inkBand(laid.runs)[1] <= region[3] + .5;
	let size = 60;
	let laid = lay(size, Infinity);
	while (laid !== null && !fits(laid) && size > FONT_SIZES.m) laid = lay(size = Math.max(FONT_SIZES.m, size - 2), Infinity);
	if (laid !== null && !fits(laid)) {
		laid = lay(size, region[2]);
		while (laid !== null && (laid.lines > 2 || !fits(laid)) && size > LIMITS.minFontSize) laid = lay(size = Math.max(LIMITS.minFontSize, size - 2), region[2]);
	}
	if (laid === null || laid.lines > 2 || !fits(laid)) return null;
	const w = Math.ceil(laid.width + 1);
	const [top, h] = inkBand(laid.runs);
	const box = [
		Math.round(region[0] + (region[2] - w) / 2),
		Math.round(region[1] + (region[3] - h) / 2),
		w,
		Math.ceil(h)
	];
	const runs = alignRuns(laid.runs, w, "center").map((run) => ({
		...run,
		y: run.y - top
	}));
	return {
		key: `${TITLE_ID}:0`,
		id: TITLE_ID,
		kind: "text",
		role: "content",
		box,
		panel: 1,
		reveal: "write",
		color: "chalk",
		text: laid.plain,
		parts: {},
		inks: runs.map((run) => ({
			t: "glyphs",
			run,
			ms: 0
		})),
		minSize: size,
		kept: true,
		byCiter: true
	};
}
/**
* Keys of an action, or of the element it makes, whose values name another element (`"id"`, `"id#part"` or
* `{ el: "id" }`).
*/
const REFERENCE_KEYS = /* @__PURE__ */ new Set([
	"target",
	"targets",
	"from",
	"to",
	"near",
	"below",
	"above",
	"rightOf",
	"leftOf",
	"group",
	"el"
]);
/** Whether an action names element `id` as what it acts on or is placed by. */
function names(value, id, key = "") {
	if (typeof value === "string") return REFERENCE_KEYS.has(key) && value.split("#")[0] === id;
	if (Array.isArray(value)) return value.some((v) => names(v, id, key));
	if (value === null || typeof value !== "object") return false;
	return Object.entries(value).some(([k, v]) => names(v, id, k));
}
/**
* Whether a scene's first beat writes its own title (in the title strip, by the id title, or the scene's title as text
* anywhere) or puts something over the strip, by cells or a position. Actions up to that one that act on Citer's
* title, such as erasing or marking it, find it instead: it then goes the usual way.
*/
function claimsTitle(scene, actions) {
	if (scene.live.get("title")?.model.byCiter !== true) return false;
	const strip = scene.regions.get("title")?.rect;
	const at = actions.findIndex((action) => {
		if (action.op !== "write" && action.op !== "draw" && action.op !== "show") return false;
		const el = action.el;
		if (el === void 0) return false;
		if (el.id === "title" || el.in?.replace(/@1$/u, "") === "title") return true;
		if (el.text !== void 0 && sameTitle(el.text, scene.spec.title)) return true;
		if (strip === void 0) return false;
		const cells = el.cells === void 0 ? null : parseCells(el.cells);
		if (cells !== null && cells.panel === 1) {
			const top = Math.max(cells.rect[1], strip[1]);
			if (Math.min(cells.rect[1] + cells.rect[3], strip[1] + strip[3]) - top >= 20 && cells.rect[0] < strip[0] + strip[2] && cells.rect[0] + cells.rect[2] > strip[0]) return true;
		}
		return el.pos !== void 0 && el.frame === void 0 && el.pos[0] >= strip[0] - 10 && el.pos[0] <= strip[0] + strip[2] && el.pos[1] >= strip[1] - 10 && el.pos[1] < strip[1] + strip[3];
	});
	return at >= 0 && !actions.slice(0, at + 1).some((action) => names(action, "title"));
}
/** The scene as it would have begun without Citer's title. */
function withoutTitle(scene) {
	const title = scene.live.get(TITLE_ID);
	const live = new Map(scene.live);
	live.delete(TITLE_ID);
	const elements = new Map(scene.elements);
	elements.delete(title.key);
	const generations = new Map(scene.generations);
	generations.delete(TITLE_ID);
	return {
		...scene,
		live,
		elements,
		generations,
		initial: {
			...scene.initial,
			kept: scene.initial.kept.filter((k) => k !== title.key)
		}
	};
}
/**
* Start a new scene (clean board except `keep`).
* @param engine - engine that made the scene's first call when it is replayed; the scene keeps that engine's rules.
* @param math - typesets `$…$` in the title Citer writes.
*/
function startScene(lecture, spec, engine, math) {
	const previous = lecture.scenes[lecture.scenes.length - 1];
	const era = eraOf(engine);
	const { regions, main } = sceneRegions(spec, era.margin);
	const live = /* @__PURE__ */ new Map();
	const elements = /* @__PURE__ */ new Map();
	const generations = /* @__PURE__ */ new Map();
	const geo = /* @__PURE__ */ new Map();
	const kept = [];
	for (const id of spec.keep ?? []) {
		const el = previous?.live.get(id);
		if (el === void 0) continue;
		const model = {
			...el.model,
			box: el.box,
			kept: true
		};
		live.set(id, {
			id,
			key: el.key,
			box: el.box,
			model,
			...el.was !== void 0 && era.frameByNumbers && previous.era.frameByNumbers ? { was: el.was } : {}
		});
		elements.set(el.key, model);
		generations.set(id, previous.generations.get(id) ?? 0);
		const value = previous.geo.get(id);
		if (value !== void 0) geo.set(id, value);
		kept.push(el.key);
	}
	const title = era.writesTitle && !live.has("title") ? sceneTitle(spec, regions, math ?? textMathProvider, era.typography) : null;
	if (title !== null) {
		live.set(TITLE_ID, {
			id: TITLE_ID,
			key: title.key,
			box: title.box,
			model: title
		});
		elements.set(title.key, title);
		generations.set(TITLE_ID, 0);
		kept.push(title.key);
	}
	const panels = new Set([...live.values()].filter((el) => el.model.byCiter !== true).map((el) => panelOf(el.box)));
	const camera = era.fillCells && panels.size === 1 && !panels.has(1) ? panelRect([...panels][0]) : FULL_CAMERA;
	const params = { ...spec.params ?? {} };
	const scene = {
		id: `s${lecture.scenes.length + 1}`,
		index: lecture.scenes.length + 1,
		spec,
		regions,
		main,
		cursors: /* @__PURE__ */ new Map(),
		live,
		generations,
		elements,
		geo,
		beats: [],
		tracks: [],
		prior: [],
		camera,
		params,
		pointer: null,
		panels: era.fillCells ? Math.max(1, ...panels) : 1,
		auto: 0,
		endMs: 0,
		initial: {
			camera,
			params,
			kept
		},
		recomputed: false,
		era
	};
	return { scenes: [...lecture.scenes, scene] };
}
/** Drop beat `beatId` and later beats of the current scene. */
function truncateScene(lecture, beatId) {
	const scene = lecture.scenes[lecture.scenes.length - 1];
	if (scene === void 0) return null;
	const index = scene.beats.findIndex((b) => b.id === beatId);
	if (index < 0) return null;
	const before = scene.prior[index];
	return { scenes: [...lecture.scenes.slice(0, -1), before] };
}
var Draft = class {
	live;
	generations;
	elements;
	geo;
	cursors;
	camera;
	params;
	pointer;
	panels;
	auto;
	warnings = [];
	/** Plain facts for the model that ask for no correction, such as writing that went on on another panel. */
	notes = [];
	created = [];
	boxes = {};
	moves = {};
	scene;
	options;
	pinned;
	beat;
	/** Cells of the boxes this beat draws, so text written into them before the box is its label too. */
	boxCells = [];
	/** An action of this first beat so far acted on Citer's title, which must then stay. */
	titleNamed = false;
	/** Key of Citer's title when writing of this first beat landed on its ink and it gave way. */
	titleGone = null;
	constructor(scene, options, beat, pinned) {
		this.scene = scene;
		this.options = options;
		this.beat = beat;
		this.pinned = pinned;
		this.live = new Map(scene.live);
		this.generations = new Map(scene.generations);
		this.elements = new Map(scene.elements);
		this.geo = new Map(scene.geo);
		this.cursors = new Map(scene.cursors);
		this.camera = scene.camera;
		this.params = { ...scene.params };
		this.pointer = scene.pointer;
		this.panels = scene.panels;
		this.auto = scene.auto;
	}
	get math() {
		return this.options.math ?? textMathProvider;
	}
	get cameraPanel() {
		return panelOf(this.camera);
	}
	/**
	* Writing of the first beat whose ink lands on the ink of Citer's title is the model's own heading, however it was
	* placed: the title gives way as if it had never been written, and no overlap is reported.
	* @returns the warnings to keep.
	*/
	givesWay(model, warnings) {
		const title = this.live.get(TITLE_ID);
		if (this.beat !== 0 || this.titleNamed || title?.model.byCiter !== true || model.byCiter === true) return warnings;
		const a = inkRect(model);
		const b = inkRect(title.model);
		if (a === null || b === null || overlapRatio(a, b) <= .04) return warnings;
		this.live.delete(TITLE_ID);
		this.elements.delete(title.key);
		this.generations.delete(TITLE_ID);
		this.titleGone = title.key;
		return warnings.filter((w) => !w.endsWith(` overlaps ${TITLE_ID}`));
	}
	visibleIds() {
		const ids = [...this.live.keys()].filter((id) => !id.startsWith("_"));
		return ids.length === 0 ? "nothing yet" : ids.join(", ");
	}
	need(id, path) {
		const el = this.live.get(id);
		if (el === void 0) throw new BeatError(path, `"${id}" is not on the board (visible: ${this.visibleIds()})`);
		return el;
	}
	nextKey(id) {
		const generation = (this.generations.get(id) ?? -1) + 1;
		this.generations.set(id, generation);
		return `${id}:${generation}`;
	}
	autoId(prefix) {
		this.auto += 1;
		return `_${prefix}${this.auto}`;
	}
	env() {
		const scene = this.scene;
		return {
			regionRect: (name) => regionRect(scene.regions, name),
			main: scene.main,
			margin: scene.era.margin,
			...scene.era.fillCells ? { columns: true } : {},
			cursor: (key) => this.cursors.get(key),
			obstacles: (exclude) => [...this.live.values()].filter((el) => !exclude.has(el.id) && (el.model.role === "content" || el.model.role === "frame") && el.model.kind !== "group" && !(el.model.frame !== void 0 && exclude.has(el.model.frame))).map((el) => ({
				id: el.id,
				box: el.box,
				...el.id.startsWith("_") ? { label: unnamed(el.model.kind, el.model.text) } : {},
				...CONTAINERS.has(el.model.kind) ? { container: true } : {},
				...isThin(el.model) ? { thin: true } : {}
			})),
			annotations: (exclude) => [...this.live.values()].filter((el) => !exclude.has(el.id) && (el.model.role === "annotation" || el.model.role === "member") && el.model.kind !== "axes").map((el) => ({
				id: el.id,
				box: el.box
			})),
			liveBox: (id) => this.live.get(id)?.box,
			panel: this.cameraPanel
		};
	}
	geoEnv() {
		return { get: (id) => this.geo.get(id) };
	}
	frameOf(id, path) {
		const el = this.need(id, path);
		if (el.model.kind !== "axes" || el.model.frameMap === void 0) throw new BeatError(path, `"${id}" is a ${el.model.kind}, not an axes frame`);
		return {
			el,
			map: currentFrame(el)
		};
	}
	/**
	* Key of the next creation of `id` in this beat inside `boxes`: the id itself, then `id~2`, `id~3`… when the beat
	* erases and writes the same id again, so each creation replays with its own pinned box.
	*/
	pinKey(id) {
		const n = (this.#made.get(id) ?? 0) + 1;
		return n === 1 ? id : `${id}~${n}`;
	}
	/** Pinned box of the next creation of `id`, when replaying a committed beat. */
	pinnedBox(id) {
		const key = this.pinKey(id);
		return this.pinned !== void 0 && Object.hasOwn(this.pinned.boxes, key) ? this.pinned.boxes[key] : void 0;
	}
	#made = /* @__PURE__ */ new Map();
	/** @param pin - the pinned box the replay kept in its resolution while the element took the box its geometry gives. */
	add(model, flow, pin) {
		if ([...this.live.values()].filter((el) => el.model.byCiter !== true).length >= LIMITS.liveElements) throw new BeatError("", `the board holds at most ${LIMITS.liveElements} elements; erase some first`);
		const live = {
			id: model.id,
			key: model.key,
			box: model.box,
			model,
			...flow === void 0 ? {} : { flow },
			...pin === void 0 ? {} : { was: pin }
		};
		this.live.set(model.id, live);
		this.elements.set(model.key, model);
		this.created.push(model.key);
		this.boxes[this.pinKey(model.id)] = pin ?? model.box;
		this.#made.set(model.id, (this.#made.get(model.id) ?? 0) + 1);
		if (model.geo !== void 0) this.geo.set(model.id, model.geo);
		this.panels = Math.max(this.panels, model.panel);
		if (this.panels > LIMITS.panels) throw new BeatError("", `a scene has at most ${LIMITS.panels} panels`);
		return live;
	}
};
/** Frame map of an axes element at its current box (moves shift the frame). */
function currentFrame(el) {
	const map = el.model.frameMap;
	const sx = el.model.box[2] === 0 ? 1 : el.box[2] / el.model.box[2];
	const sy = el.model.box[3] === 0 ? 1 : el.box[3] / el.model.box[3];
	const [ax, ay, aw, ah] = map.area;
	return {
		...map,
		area: [
			el.box[0] + (ax - el.model.box[0]) * sx,
			el.box[1] + (ay - el.model.box[1]) * sy,
			aw * sx,
			ah * sy
		]
	};
}
function partRect(el, local) {
	const sx = el.model.box[2] === 0 ? 1 : el.box[2] / el.model.box[2];
	const sy = el.model.box[3] === 0 ? 1 : el.box[3] / el.model.box[3];
	return [
		el.box[0] + local[0] * sx,
		el.box[1] + local[1] * sy,
		local[2] * sx,
		local[3] * sy
	];
}
function glyphRuns(model) {
	return model.inks.flatMap((ink) => ink.t === "glyphs" ? [ink.run] : []);
}
/** Number of addressable code lines (`L1`…`Ln` parts); 0 for elements without lines. */
function lineCount(parts) {
	let count = 0;
	while (parts[`L${count + 1}`] !== void 0) count += 1;
	return count;
}
function resolvePart(d, el, part, path) {
	const label = `${el.id}#${part}`;
	const value = el.model.geo;
	if (value?.type === "polygon" && el.model.frame !== void 0) {
		const frame = d.live.get(el.model.frame);
		const idx = value.names.findIndex((n, i) => part === n + value.names[(i + 1) % value.names.length] || part === value.names[(i + 1) % value.names.length] + n);
		if (idx >= 0 && frame !== void 0) {
			const map = currentFrame(frame);
			const a = frameToBoard(map, value.points[idx]);
			const b = frameToBoard(map, value.points[(idx + 1) % value.points.length]);
			return {
				rect: [
					Math.min(a[0], b[0]) - 6,
					Math.min(a[1], b[1]) - 6,
					Math.abs(b[0] - a[0]) + 12,
					Math.abs(b[1] - a[1]) + 12
				],
				point: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
				el,
				side: [a, b],
				label
			};
		}
	}
	const parts = el.model.parts;
	const own = (name) => Object.hasOwn(parts, name) ? parts[name] : void 0;
	const name = own(part) !== void 0 ? part : part.replace(/^#/u, "");
	const direct = own(name);
	if (direct !== void 0) {
		const rect = partRect(el, direct);
		return {
			rect,
			point: center(rect),
			el,
			label,
			part: name
		};
	}
	const range = /^L(\d{1,4})\s*-\s*L?(\d{1,4})$/u.exec(part);
	const lines = lineCount(parts);
	if (range !== null && lines > 0) {
		const from = Number(range[1]);
		const to = Number(range[2]);
		if (from < 1 || to < from || to > lines) throw new BeatError(path, `"${el.id}" has lines L1-L${lines}; "${part}" is outside them`);
		const rects = [];
		for (let i = from; i <= to; i += 1) {
			const r = parts[`L${i}`];
			if (r !== void 0) rects.push(r);
		}
		const u = unionAll(rects);
		if (u !== null) {
			const rect = partRect(el, u);
			return {
				rect,
				point: center(rect),
				el,
				label
			};
		}
	}
	if (/^\d+$/u.test(part) && parts[`L${part}`] !== void 0) {
		const rect = partRect(el, parts[`L${part}`]);
		return {
			rect,
			point: center(rect),
			el,
			label
		};
	}
	if (part !== "" && TEXT_KINDS.has(el.model.kind) && el.model.kind !== "math") {
		const local = substringRect(glyphRuns(el.model), el.model.text, part);
		if (local !== null) {
			const rect = partRect(el, local);
			return {
				rect,
				point: center(rect),
				el,
				label
			};
		}
	}
	const names = Object.keys(parts);
	if (value?.type === "polygon") names.push(...value.names.map((n, i) => n + value.names[(i + 1) % value.names.length]));
	const hint = names.length > 0 ? ` (parts: ${names.slice(0, 16).join(", ")})` : el.model.kind === "shape" && /polygon|polyline/u.test(el.model.text) ? "; a shape has no named sides: build it from geo points with {\"polygon\":[\"A\",\"B\",\"C\"]} to target sides like \"tri#AB\", or target the whole shape" : "; it has no parts: target the whole element";
	throw new BeatError(path, `"${el.id}" has no part "${part}"${hint}`);
}
/**
* Resolve a target to board geometry.
* @param frame - axes of the element being made: a bare `[x, y]` is in its units.
*/
function resolveTarget(d, ref, path, frame) {
	if (typeof ref === "string") {
		const hash = ref.indexOf("#");
		const id = hash < 0 ? ref : ref.slice(0, hash);
		if (id.startsWith("region:")) return resolveTarget(d, { region: id.slice(7) }, path);
		const el = d.need(id, path);
		if (hash >= 0) return resolvePart(d, el, ref.slice(hash + 1), path);
		return {
			rect: el.box,
			point: center(el.box),
			el,
			label: id,
			whole: true
		};
	}
	if (ref.region !== void 0) {
		const name = /@\d$/u.test(ref.region) ? ref.region : `${ref.region}@${d.cameraPanel}`;
		const r = regionRect(d.scene.regions, name);
		if (r === null) throw new BeatError(path, `region "${ref.region}" does not exist (regions: ${[...d.scene.regions.keys()].join(", ")})`);
		return {
			rect: r.rect,
			point: center(r.rect),
			label: `region ${ref.region}`,
			cover: true
		};
	}
	if (ref.rect !== void 0) return {
		rect: ref.rect,
		point: center(ref.rect),
		label: "rect",
		cover: true
	};
	if (ref.el === void 0 && ref.xy !== void 0) {
		const p = frame === void 0 ? ref.xy : frameToBoard(frame, ref.xy);
		return {
			rect: [
				p[0] - 4,
				p[1] - 4,
				8,
				8
			],
			point: p,
			label: `(${fmt(ref.xy[0])}, ${fmt(ref.xy[1])})`,
			...frame === void 0 ? {} : { exact: true }
		};
	}
	if (ref.el === void 0) throw new BeatError(path, "a target object needs \"el\", \"region\", \"rect\" or \"xy\"");
	const el = d.need(ref.el, `${path}.el`);
	if (ref.xy !== void 0) {
		if (el.model.kind !== "axes") throw new BeatError(path, `"xy" needs an axes element; "${el.id}" is a ${el.model.kind}`);
		const p = frameToBoard(currentFrame(el), ref.xy);
		return {
			rect: [
				p[0] - 4,
				p[1] - 4,
				8,
				8
			],
			point: p,
			el,
			label: `${el.id}(${fmt(ref.xy[0])}, ${fmt(ref.xy[1])})`,
			exact: true
		};
	}
	if (ref.x !== void 0) {
		const spec = el.model.plotSpec;
		if (el.model.kind !== "plot" || spec?.y === void 0 || el.model.frame === void 0) throw new BeatError(path, `"x" needs a y = f(x) plot; "${el.id}" is a ${el.model.kind}`);
		const frame = d.need(el.model.frame, path);
		const y = compileExpression(spec.y, ["x", ...Object.keys(d.params)]).evaluate({
			...d.params,
			x: ref.x
		});
		if (!Number.isFinite(y)) throw new BeatError(path, `plot "${el.id}" is not defined at x = ${fmt(ref.x)}`);
		const p = frameToBoard(currentFrame(frame), [ref.x, y]);
		return {
			rect: [
				p[0] - 4,
				p[1] - 4,
				8,
				8
			],
			point: p,
			el,
			label: `${el.id}(x = ${fmt(ref.x)})`,
			exact: true
		};
	}
	if (ref.uv !== void 0 || ref.uvRect !== void 0) {
		const image = el.model.inks.find((i) => i.t === "image" || i.t === "placeholder");
		if (image === void 0 || image.t !== "image" && image.t !== "placeholder") throw new BeatError(path, `"uv" needs an image; "${el.id}" is a ${el.model.kind}`);
		const r = partRect(el, image.rect);
		if (ref.uv !== void 0) {
			const p = [r[0] + ref.uv[0] * r[2], r[1] + ref.uv[1] * r[3]];
			return {
				rect: [
					p[0] - 4,
					p[1] - 4,
					8,
					8
				],
				point: p,
				el,
				label: `${el.id} uv`
			};
		}
		const [u0, v0, u1, v1] = ref.uvRect;
		const rect = [
			r[0] + Math.min(u0, u1) * r[2],
			r[1] + Math.min(v0, v1) * r[3],
			Math.abs(u1 - u0) * r[2],
			Math.abs(v1 - v0) * r[3]
		];
		return {
			rect,
			point: center(rect),
			el,
			label: `${el.id} region`,
			cover: true
		};
	}
	if (ref.text !== void 0) {
		const local = substringRect(glyphRuns(el.model), el.model.text, ref.text, ref.nth ?? 1);
		if (local === null) throw new BeatError(path, `"${el.id}" does not contain "${ref.text}"${(ref.nth ?? 1) > 1 ? ` ${ref.nth} times` : ""}`);
		const rect = partRect(el, local);
		return {
			rect,
			point: center(rect),
			el,
			label: `"${ref.text}" in ${el.id}`
		};
	}
	if (ref.part !== void 0) return resolvePart(d, el, ref.part, path);
	return {
		rect: el.box,
		point: center(el.box),
		el,
		label: el.id,
		whole: true
	};
}
/** Preferred label direction: outward from a polygon side or away from the other points of a frame. */
function preferredDir(d, target) {
	if (target.side !== void 0 && target.el?.model.geo?.type === "polygon" && target.el.model.frame !== void 0) {
		const frame = d.live.get(target.el.model.frame);
		if (frame !== void 0) {
			const map = currentFrame(frame);
			const pts = target.el.model.geo.points.map((p) => frameToBoard(map, p));
			const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
			const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
			return dirOf(target.point[0] - cx, target.point[1] - cy);
		}
	}
	const model = target.el?.model;
	if (model?.geo?.type === "point" && model.frame !== void 0) {
		const others = [...d.live.values()].filter((e) => e.model.frame === model.frame && e.model.geo?.type === "point" && e.id !== model.id);
		if (others.length === 0) {
			const frame = d.live.get(model.frame);
			if (frame !== void 0) {
				const [fx, fy] = center(currentFrame(frame).area);
				if (Math.hypot(target.point[0] - fx, target.point[1] - fy) > 1) return dirOf(target.point[0] - fx, target.point[1] - fy);
			}
		}
		if (others.length > 0) {
			const cx = others.reduce((s, e) => s + center(e.box)[0], 0) / others.length;
			const cy = others.reduce((s, e) => s + center(e.box)[1], 0) / others.length;
			return dirOf(target.point[0] - cx, target.point[1] - cy);
		}
	}
}
const CONTENT_KEYS = [
	"text",
	"math",
	"list",
	"code",
	"sheet",
	"table",
	"shape",
	"axes",
	"plot",
	"geo",
	"svg",
	"image",
	"group"
];
function kindOf(el, path) {
	const present = CONTENT_KEYS.filter((k) => el[k] !== void 0);
	if (el.param !== void 0 && el.plot === void 0) present.push("plot");
	if (present.length !== 1) {
		if (present.length === 0 && el.points !== void 0) throw new BeatError(path, "points need a shape (e.g. \"shape\": \"polygon\") or a frame plot");
		if (present.length === 2 && present.includes("axes") && present.includes("plot")) throw new BeatError(path, "axes and their plot are two elements: give the axes an id, then draw the plot with \"frame\": that id");
		throw new BeatError(path, present.length === 0 ? "element needs one of text, math, list, code, table, shape, axes, plot, geo, svg, image, group" : `element has ${present.join(" and ")}; use exactly one content key per element`);
	}
	return present[0];
}
function placementOf(el) {
	const out = {};
	for (const key of [
		"in",
		"cells",
		"pos",
		"anchor",
		"below",
		"above",
		"rightOf",
		"leftOf",
		"near",
		"dir",
		"gap",
		"align",
		"w",
		"h"
	]) if (el[key] !== void 0) out[key] = el[key];
	return out;
}
const isTitleRegion = (d, el) => (el.in ?? "").replace(/@\d$/u, "") === "title" && d.scene.regions.has("title");
function checkTex(d, tex, path) {
	for (const m of tex.matchAll(/\\part\{([^}]*)\}/gu)) if (!/^[A-Za-z0-9_-]{1,24}$/u.test(m[1])) throw new BeatError(path, `\\part name "${m[1]}" must be letters, digits, "_" or "-"`);
	try {
		d.math.layout(tex, true);
	} catch (error) {
		throw new BeatError(path, error instanceof Error ? error.message : String(error));
	}
}
/**
* Whether an element fills its place: placed only by cells, or only `in` a region the scene made of cells, in a scene
* of an engine from 0.6 on. The big regions of the templates are no such place: filling half the board by accident
* would be worse than a natural size.
*/
function fillsPlace(d, el) {
	if (!d.scene.era.fillCells) return false;
	if (el.pos !== void 0 || el.below !== void 0 || el.above !== void 0 || el.rightOf !== void 0 || el.leftOf !== void 0 || el.near !== void 0) return false;
	if (el.cells !== void 0) return true;
	const region = el.in?.replace(/@\d$/u, "");
	return region !== void 0 && (d.scene.spec.regions ?? []).some((r) => r.id === region);
}
function sizerFor(d, el, kind, style, path) {
	const lineGap = Math.max(16, .675 * style.size);
	const fills = fillsPlace(d, el);
	const filled = fills ? { fills: true } : {};
	switch (kind) {
		case "text":
			if ((el.text ?? "").includes("$")) for (const m of (el.text ?? "").matchAll(/\$([^$]+)\$/gu)) checkTex(d, m[1], `${path}.text`);
			return {
				sizer: textSizer(el.text, style, d.math, el.w),
				natural: (b) => clampMs(b.revealMs, 300, 6e3),
				gap: lineGap
			};
		case "math": {
			const tex = d.scene.era.typography ? tidyTex(bareTex(el.math)) : el.math;
			checkTex(d, tex, `${path}.math`);
			const layout = d.math.layout(tex, true);
			if (d.scene.era.typography && layout.width * style.size * .6 > 1600 - 2 * d.scene.era.margin) throw new BeatError(`${path}.math`, `the formula is ${Math.round(layout.width * style.size)} wide, more than the board holds even written smaller; write long words as text, which wraps, with $…$ around the formula parts, or split it`);
			return {
				sizer: mathSizer(layout, tex, style),
				natural: (b) => clampMs(b.revealMs, 300, 6e3),
				gap: lineGap
			};
		}
		case "list": return {
			sizer: listSizer(el.list, el.ordered === true, style, d.math),
			natural: (b) => clampMs(b.revealMs, 300, 6e3),
			gap: lineGap
		};
		case "code": {
			const lines = el.code.split("\n").length;
			if (lines > LIMITS.codeLines) throw new BeatError(`${path}.code`, `code has ${lines} lines; at most ${LIMITS.codeLines}`);
			return {
				sizer: codeSizer(el.code, el.lang ?? "", style),
				natural: (b) => clampMs(b.revealMs, 300, 6e3),
				gap: lineGap
			};
		}
		case "table": return {
			sizer: tableSizer(el.table, el.header === true, style, d.math),
			natural: (b) => clampMs(b.revealMs, 300, 6e3),
			gap: lineGap
		};
		case "axes": {
			const fine = d.scene.era.fitsAxes;
			if (fine) for (const axis of ["x", "y"]) {
				const [a, b] = el.axes[axis].range;
				const span = Math.abs(b - a);
				const size = Math.max(Math.abs(a), Math.abs(b));
				if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(span) || span > 0 && span < size * 1e-9) throw new BeatError(`${path}.axes.${axis}.range`, `axis ${axis} from ${a} to ${b} cannot be drawn; give ends whose difference is a finite number not lost in their size`);
			}
			const sizer = axesSizer(el.axes, style.color, strokeWidth(el.stroke, "thin"), 24, {
				...el.w === void 0 ? {} : { w: el.w },
				...el.h === void 0 ? {} : { h: el.h }
			}, d.math, fills, fine);
			const [x0, x1] = el.axes.x.range;
			const [y0, y1] = el.axes.y.range;
			if (x0 === x1 || y0 === y1) throw new BeatError(`${path}.axes`, "axis ranges need two different numbers");
			return {
				sizer,
				natural: () => axesHidden(el.axes) ? 0 : 900,
				gap: 24,
				...filled
			};
		}
		case "svg": {
			let doc;
			try {
				doc = parseSvg(el.svg);
			} catch (error) {
				throw new BeatError(`${path}.svg`, error instanceof Error ? error.message : String(error));
			}
			for (const w of doc.warnings) d.warnings.push(w);
			return {
				sizer: svgSizer(doc, false, style.color, {
					...el.w === void 0 ? {} : { w: el.w },
					...el.h === void 0 ? {} : { h: el.h }
				}, fills),
				natural: (b) => clampMs(b.revealMs * .6 + 150, 600, 5e3),
				gap: 24,
				...filled
			};
		}
		case "image": {
			const ref = el.image;
			const resolved = d.options.images?.(ref) ?? null;
			const name = "asset" in ref ? ref.asset : ref.citation;
			if (resolved === null) {
				if (d.options.images !== void 0) throw new BeatError(`${path}.image`, `image "${name}" is not available in this conversation`);
				const w = el.w ?? 480;
				const h = el.h ?? 320;
				return {
					sizer: {
						natural: () => [w, h],
						build: (bw, bh) => placeholderBuilt(`image ${name}`, bw, bh)
					},
					natural: () => 300,
					gap: 24
				};
			}
			return {
				sizer: imageSizer(resolved.key, resolved.width, resolved.height, el.fit ?? "contain", {
					...el.w === void 0 ? {} : { w: el.w },
					...el.h === void 0 ? {} : { h: el.h }
				}, fills),
				natural: () => 300,
				gap: 24,
				...filled
			};
		}
		case "shape": {
			const shape = el.shape;
			const across = shape === "line" || shape === "arrow" || shape === "doubleArrow";
			const w = el.w ?? (el.r !== void 0 ? el.r * 2 : shape === "dot" ? 14 : shape === "circle" ? 120 : 240);
			const h = el.h ?? (el.r !== void 0 ? el.r * 2 : shape === "dot" ? 14 : shape === "circle" ? 120 : across ? 24 : 150);
			const sw = strokeWidth(el.stroke);
			const area = shape === "rect" || shape === "ellipse" || shape === "circle";
			const fill = fills && el.r === void 0 && (across ? el.w === void 0 : area && (el.w === void 0 || el.h === void 0));
			const natural = (maxW, maxH) => {
				const fw = Number.isFinite(maxW) ? maxW : w;
				const fh = Number.isFinite(maxH) ? maxH : h;
				if (!fill) return [w, h];
				if (across) return [el.w ?? fw, h];
				if (shape === "circle") {
					const dia = Math.min(el.w ?? fw, el.h ?? fh);
					return [dia, dia];
				}
				return [el.w ?? fw, el.h ?? fh];
			};
			const fitted = d.scene.era.fillCells;
			return {
				sizer: {
					natural,
					build(bw, bh) {
						const { segs } = across ? { segs: polylineSegs([[sw / 2, bh / 2], [bw - sw / 2, bh / 2]]) } : shapePaths(shape, [], [
							sw / 2,
							sw / 2,
							bw - sw,
							bh - sw
						], el.r, void 0);
						const fill = el.fill !== void 0 && el.fill !== "none" ? el.fill : void 0;
						const inks = shape === "dot" ? [{
							t: "fill",
							d: polyD(segs),
							color: style.color,
							ms: 120
						}] : [strokeInk(segs, sw, style.color, {
							...el.dash === true ? { dash: true } : {},
							...fill === void 0 ? {} : { fill }
						})];
						const head = Math.max(14, sw * 3.2);
						if (shape === "arrow" || shape === "doubleArrow") inks.push(strokeInk(arrowheadSegs(bw - sw / 2, bh / 2, 0, head), sw, style.color));
						if (shape === "doubleArrow") inks.push(strokeInk(arrowheadSegs(sw / 2, bh / 2, Math.PI, head), sw, style.color));
						if (el.label !== void 0 && shape !== "dot") {
							const size = fontSize(el.size, "s");
							const room = shape === "circle" || shape === "ellipse" ? .7 : 1;
							const label = fitted && area ? fitLabel(el.label, size, style.color, d.math, Math.max(size, bw * room - 2 * sw - 12), Math.max(size, bh * room - 2 * sw - 8), d.scene.era.typography) : {
								...layoutLabel(el.label, size, style.color, d.math, d.scene.era.typography),
								fits: true
							};
							inks.push(...label.at((bw - label.width) / 2, (bh - label.height) / 2, 300));
							if (!label.fits) {
								const len = inks.reduce((s, i) => s + (i.t === "stroke" ? i.length : 0), 0);
								return {
									inks,
									parts: {},
									text: `${shape} "${el.label}"`,
									revealMs: len,
									warnings: ["its label does not fit inside it; give it more cells or write the label as its own text"]
								};
							}
						}
						const len = inks.reduce((s, i) => s + (i.t === "stroke" ? i.length : 0), 0);
						return {
							inks,
							parts: {},
							text: `${shape}${el.label === void 0 ? "" : ` "${el.label}"`}`,
							revealMs: len
						};
					}
				},
				natural: (b) => clampMs(.6 * b.revealMs + 150, 250, 3e3),
				gap: 24,
				...fill ? { fills: true } : {}
			};
		}
		default: throw new BeatError(path, `${kind} cannot be placed this way`);
	}
}
const polyD = (segs) => {
	let out = "";
	for (const s of segs) out += s[0] === "Z" ? "Z" : `${s[0]}${s.slice(1).map((v) => fmt(v)).join(" ")}`;
	return out;
};
function baseModel(id, key, kind, role, box, built, reveal, color, extra = {}) {
	return {
		key,
		id,
		kind,
		role,
		box,
		panel: panelOf(box),
		inks: built.inks,
		reveal,
		color,
		text: built.text,
		parts: built.parts,
		...built.minSize === void 0 ? {} : { minSize: built.minSize },
		...extra
	};
}
/** Label glyph ink beside a board anchor, choosing a clear direction. */
function placeLabel(d, text, anchor, color, size, exclude, prefer, fixed, ticks = []) {
	const { width: w, height: h, at } = layoutLabel(text, size, color, d.math, d.scene.era.typography);
	const first = fixed ?? prefer;
	const order = fixed !== void 0 && ticks.length === 0 ? [fixed] : [
		...first === void 0 ? [] : [first],
		"ne",
		"e",
		"se",
		"s",
		"sw",
		"w",
		"nw",
		"n"
	];
	const env = d.env();
	const obstacles = [...env.obstacles(exclude), ...env.annotations(exclude)];
	let best = null;
	candidates: for (const gap of ticks.length === 0 ? [8] : [
		8,
		24,
		48,
		72,
		96,
		120
	]) for (const dir of order) {
		const box = besideRect(anchor, dir, w, h, gap);
		let score = 0;
		for (const tick of ticks) if (overlapRatio(box, tick) > 0) score += 1;
		for (const o of obstacles) score += overlapRatio(box, o.box);
		if (best === null || score < best.score - 1e-9) best = {
			box,
			score,
			dir
		};
		if (score <= .04) break candidates;
	}
	const chosen = best;
	return {
		inks: at(chosen.box[0], chosen.box[1]),
		at,
		box: chosen.box,
		dir: chosen.dir
	};
}
/** A live element after a move or a change: wherever an old engine had placed it, it is now where both place it. */
function withoutWas(el) {
	if (el.was === void 0) return el;
	const { was: _was, ...rest } = el;
	return rest;
}
/** Text of a scene made before 0.5 keeps the narrower bold of its engine, so it fits its pinned boxes. */
const legacyText = (d) => ({
	...d.scene.era.legacyBold ? { legacyBold: true } : {},
	...d.scene.era.typography ? { strict: true } : {}
});
/** A number as the model wrote it, to six significant digits: 0.00056 stays 0.00056, not the 0 two decimals give. */
const exact = (v) => String(Number(v.toPrecision(6)));
/** `$…$`, `$$…$$`, `\(…\)` or `\[…\]` around the whole of a formula, taken off once; anything else stays as written. */
function bareTex(tex) {
	const t = tex.trim();
	for (const [open, close] of [
		["$$", "$$"],
		["\\[", "\\]"],
		["\\(", "\\)"],
		["$", "$"]
	]) {
		if (t.length <= open.length + close.length || !t.startsWith(open) || !t.endsWith(close)) continue;
		if (close.startsWith("$") && t[t.length - close.length - 1] === "\\") continue;
		const inner = t.slice(open.length, t.length - close.length);
		if (open.startsWith("$") && dollarOutsideBraces(inner)) return tex;
		return inner.trim() === "" ? tex : inner.trim();
	}
	return tex;
}
/** Whether an unescaped `$` stands outside every brace group of `tex`. */
function dollarOutsideBraces(tex) {
	let depth = 0;
	for (let i = 0; i < tex.length; i += 1) {
		const ch = tex[i];
		if (ch === "\\") {
			i += 1;
			continue;
		}
		if (ch === "{") depth += 1;
		else if (ch === "}") depth = Math.max(0, depth - 1);
		else if (ch === "$" && depth === 0) return true;
	}
	return false;
}
/**
* Name of an element written without an id, for warnings: its kind and the start of its text, plus how to fix it.
* @param kind - element kind.
* @param text - its text, TeX or summary.
* @returns for example `text "c" (no id)`.
*/
function unnamed(kind, text) {
	const one = text.replace(/\s+/gu, " ").trim();
	return `${kind}${one === "" ? "" : ` ${JSON.stringify(one.length > 16 ? `${one.slice(0, 15)}…` : one)}`} (no id)`;
}
/** A circle, ellipse or dot placed by `pos` in an axes: the point is its centre. */
function centredInFrame(el) {
	return el.frame !== void 0 && el.pos !== void 0 && el.points === void 0 && el.from === void 0 && el.to === void 0 && el.d === void 0 && (el.shape === "circle" || el.shape === "ellipse" || el.shape === "dot");
}
/**
* Whether a shape is drawn from its own coordinates (points, connectors, path data or a centre in an axes).
* @param reading - how a call pinned before 0.4 reads its frame ({@link legacyReading}): its engine drew a shape
* with only `to`, or with a centre in board units, at its place instead.
*/
function drawnFromPoints(el, reading) {
	if (reading !== void 0) return el.points !== void 0 || el.from !== void 0 || el.d !== void 0 || reading === "axes" && centredInFrame(el);
	return el.points !== void 0 || el.from !== void 0 || el.to !== void 0 || el.d !== void 0 || centredInFrame(el);
}
/** The 8×8 board rect earlier engines made of a bare `[x, y]`, as a point again; any other target as it is. */
function asPoint(ref) {
	if (ref === void 0 || typeof ref !== "object" || ref.el !== void 0) return void 0;
	if (ref.xy !== void 0) return ref.xy;
	if (ref.rect !== void 0) return [ref.rect[0] + ref.rect[2] / 2, ref.rect[1] + ref.rect[3] / 2];
}
/**
* Decide {@link LegacyReading} from the numbers. Coordinates within the axes' ranges, give or take one range width,
* that would be a speck in the board's corner as board units (all below 40), and a radius within one range width
* that would be under 4 board units, are axes units: the model meant the graph, as in the vanished ε band. Anything
* else, an element mixing both, or ranges so large that both readings are possible, keeps the old picture.
*/
function legacyReading(d, el) {
	const frame = el.frame === void 0 ? void 0 : d.live.get(el.frame);
	if (frame === void 0 || frame.model.kind !== "axes" || frame.model.frameMap === void 0) return "board";
	const coords = [];
	const add = (p) => {
		if (p !== void 0) coords.push(p);
	};
	if (el.shape !== void 0) {
		if (el.from !== void 0 || el.to !== void 0) {
			add(asPoint(el.from));
			add(asPoint(el.to));
		} else if (el.d !== void 0) try {
			for (const s of parsePath(el.d)) for (let i = 1; i + 1 < s.length; i += 2) coords.push([s[i], s[i + 1]]);
		} catch (error) {
			if (!(error instanceof Error)) throw error;
		}
		else if (el.points === void 0) add(el.pos);
	} else {
		add(el.pos);
		if (typeof el.near === "object") add(asPoint(el.near));
	}
	const r = el.shape === "circle" ? el.r : void 0;
	if (coords.length === 0 && r === void 0) return "axes";
	const map = currentFrame(frame);
	const [x0, x1] = [Math.min(map.x0, map.x1), Math.max(map.x0, map.x1)];
	const [y0, y1] = [Math.min(map.y0, map.y1), Math.max(map.y0, map.y1)];
	const [sx, sy] = [x1 - x0, y1 - y0];
	const inAxes = coords.every(([x, y]) => x >= x0 - sx && x <= x1 + sx && y >= y0 - sy && y <= y1 + sy) && (r === void 0 || r <= Math.max(sx, sy));
	const onBoard = coords.some(([x, y]) => x >= 40 || y >= 40) || r !== void 0 && r >= 4;
	return inAxes && !onBoard ? "axes" : "board";
}
/** The element without `frame`, as engines before 0.4 placed text and shapes given by a position. */
function withoutFrame(el) {
	const copy = { ...el };
	delete copy.frame;
	return copy;
}
/** The axes an element names with `frame`. A stored lecture whose older engine ignored a wrong one keeps playing. */
function frameOfElement(d, el, path, label, warnings) {
	if (el.frame === void 0) return void 0;
	try {
		return d.frameOf(el.frame, `${path}.frame`);
	} catch (error) {
		if (d.pinned === void 0 || !(error instanceof BeatError)) throw error;
		warnings.push(`${label}: ${error.message}; frame ignored`);
		return;
	}
}
const PLACEMENT_ONLY = [
	"in",
	"cells",
	"below",
	"above",
	"rightOf",
	"leftOf",
	"near",
	"align",
	"anchor",
	"gap"
];
/** What only a shape draws: on another element the model expected something the board does not show. */
const SHAPE_ONLY = [
	"points",
	"d",
	"from",
	"to"
];
/**
* Keys an element accepts but does nothing with, each with what to write instead: the model must never believe that
* something it asked for is on the board when it is not. A size the element has no use for (w, h, size, r, a param
* curve's domain) passes silently: nothing it asked for is missing, and a warning would only cost it attention.
* @returns warnings naming the element by `label`.
*/
function ignoredKeys(el, kind, label, reading) {
	const out = [];
	const fixed = kind === "plot" || kind === "geo" || kind === "shape" && drawnFromPoints(el, reading);
	if (fixed) {
		const keys = [
			...PLACEMENT_ONLY,
			...centredInFrame(el) ? [] : ["pos"],
			...el.shape === "path" ? ["w", "h"] : []
		].filter((k) => el[k] !== void 0);
		if (keys.length > 0) out.push(`${label}: ${keys.join(", ")} ${keys.length === 1 ? "does" : "do"} nothing for a ${kind === "shape" ? `${el.shape} drawn from its points` : `${kind} drawn in its frame`}; its coordinates place it`);
	}
	if (kind === "shape" && el.shape === "dot" && el.size !== void 0 && el.label === void 0) out.push(`${label}: size sets only the size of a label; give r for a bigger dot`);
	if (kind === "shape" && el.shape === "dot" && el.label !== void 0 && !fixed) out.push(`${label}: a dot placed by cells or pos draws no label; give it points: [[x, y]] or write the label as its own element with near`);
	if (kind === "shape" && el.points !== void 0 && el.from !== void 0 && el.to !== void 0) out.push(`${label}: points are not used when from and to are given; give one of them`);
	if (el.label !== void 0 && kind !== "shape" && kind !== "plot" && kind !== "geo") out.push(`${label}: label is drawn by shapes, plots and geo only; write it as its own element with near`);
	if (kind !== "shape") {
		const keys = SHAPE_ONLY.filter((k) => el[k] !== void 0);
		if (keys.length > 0) out.push(`${label}: ${keys.join(", ")} belong to shapes; a ${kind} does not use ${keys.length === 1 ? "it" : "them"}`);
	}
	if (kind === "plot" && el.fill !== void 0 && el.fill !== "none") out.push(`${label}: a plot is not filled; shade an area with a polygon shape (points in the frame) and fill`);
	return out;
}
/** Whether two boxes are the same place on the board, give or take a label that moved. */
function agrees(a, b) {
	const tolerance = Math.max(16, .25 * Math.max(a[2], a[3], b[2], b[3]));
	const [ax, ay] = center(a);
	const [bx, by] = center(b);
	return Math.abs(ax - bx) <= tolerance && Math.abs(ay - by) <= tolerance && Math.abs(a[2] - b[2]) <= tolerance && Math.abs(a[3] - b[3]) <= tolerance;
}
/**
* Create an element. A call made before 0.4 reads its frame as {@link legacyReading} decides; if the new reading still
* fails where its engine accepted the element, the element is made as that engine made it, so no beat is lost.
*/
function createElement(d, el, op, path) {
	if (!d.scene.era.frameByNumbers) return buildElement(d, el, op, path, void 0);
	const reading = el.frame === void 0 ? "board" : legacyReading(d, el);
	const fixedShape = el.shape !== void 0 && (el.points !== void 0 || el.from !== void 0 || el.d !== void 0);
	const frameLive = el.frame !== void 0 && d.live.get(el.frame)?.model.kind === "axes";
	const point = (ref) => {
		const p = typeof ref === "object" && ref.rect !== void 0 && ref.rect[2] === 8 && ref.rect[3] === 8 ? asPoint(ref) : void 0;
		return p === void 0 ? ref : { xy: p };
	};
	const spec = el.frame !== void 0 && reading === "board" && (!fixedShape || !frameLive) ? withoutFrame(el) : reading === "axes" && (el.from !== void 0 || el.to !== void 0) ? {
		...el,
		...el.from === void 0 ? {} : { from: point(el.from) },
		...el.to === void 0 ? {} : { to: point(el.to) }
	} : el;
	const auto = d.auto;
	const generation = el.id === void 0 ? void 0 : d.generations.get(el.id);
	try {
		return buildElement(d, spec, op, path, reading);
	} catch (error) {
		if (!(error instanceof BeatError) || reading === "board" || el.frame === void 0) throw error;
		d.auto = auto;
		if (el.id !== void 0) {
			if (generation === void 0) d.generations.delete(el.id);
			else d.generations.set(el.id, generation);
		}
		return buildElement(d, fixedShape && frameLive ? el : withoutFrame(el), op, path, "board");
	}
}
function buildElement(d, el, op, path, reading) {
	if (el.id !== void 0 && d.live.has(el.id)) throw new BeatError(`${path}.id`, d.live.get(el.id).model.byCiter === true ? `"${el.id}" is the scene's title, which Citer wrote; erase it first or choose another id` : `"${el.id}" is already on the board; erase it first or choose another id`);
	const kind = kindOf(el, path);
	const id = el.id ?? d.autoId(kind[0]);
	const key = d.nextKey(id);
	const pinnedBox = d.pinnedBox(id);
	const color = el.color ?? (kind === "plot" ? "blue" : "chalk");
	const reveal = op === "show" ? "fade" : TEXT_KINDS.has(kind) ? "write" : "draw";
	const warnings = [];
	const label = el.id ?? unnamed(kind, el.text ?? el.math ?? el.code ?? el.list?.join(" ") ?? el.label ?? "");
	const fillColor = el.fill ?? "none";
	const sw = strokeWidth(el.stroke, kind === "axes" ? "thin" : "normal");
	if (el.sheet) {
		const box = pinnedBox ?? [
			72,
			160,
			928,
			700
		];
		const sheet = layoutSheet(el.sheet, box);
		return {
			model: {
				id,
				key,
				kind,
				role: "content",
				panel: 1,
				box,
				inks: [],
				reveal: "fade",
				color,
				text: el.sheet.path,
				parts: {},
				minSize: sheet.size,
				sheet
			},
			natural: 320,
			warnings
		};
	}
	if (kind === "group") {
		const members = el.group.map((m, i) => d.need(m, `${path}.group[${i}]`));
		const box = roundRect(unionAll(members.map((m) => m.box)));
		return {
			model: {
				key,
				id,
				kind,
				role: "content",
				box: pinnedBox ?? box,
				panel: panelOf(box),
				inks: [],
				reveal: "fade",
				color,
				text: `group ${el.group.join(", ")}`,
				parts: {},
				members: el.group
			},
			natural: 0,
			warnings
		};
	}
	warnings.push(...ignoredKeys(el, kind, label, reading));
	if (kind === "plot" || kind === "geo" || kind === "shape" && drawnFromPoints(el, reading)) {
		const fixed = createFixed(d, el, kind, id, key, color, reveal, sw, fillColor, path, pinnedBox, reading);
		return {
			...fixed,
			warnings: [...warnings, ...fixed.warnings]
		};
	}
	if (kind === "shape" && d.pinned === void 0 && (el.shape === "polygon" || el.shape === "polyline" || el.shape === "path")) throw new BeatError(path, el.shape === "path" ? "path needs \"d\"" : `shape "${el.shape}" needs points`);
	const size = fontSize(el.size, kind === "code" || kind === "table" ? "s" : isTitleRegion(d, el) ? "l" : "m");
	const { sizer, natural, gap, fills } = sizerFor(d, el, kind, {
		font: el.font ?? (kind === "code" ? "mono" : "hand"),
		size,
		color,
		align: el.align ?? "start",
		...legacyText(d)
	}, path);
	let spec = placementOf(el);
	let frame = frameOfElement(d, el, path, label, warnings);
	const nearPoint = typeof spec.near === "object" && spec.near.el === void 0 && spec.near.xy !== void 0;
	if (frame !== void 0 && spec.pos === void 0 && !nearPoint) {
		warnings.push(`${label}: "frame" places only pos and [x, y] points; give "pos": [x, y] in the units of axes "${frame.el.id}", or drop frame`);
		frame = void 0;
	}
	const fine = d.scene.era.fitsAxes;
	if (fine && spec.cells !== void 0 && (spec.pos !== void 0 || spec.below !== void 0 || spec.above !== void 0 || spec.rightOf !== void 0 || spec.leftOf !== void 0)) warnings.push(`${label}: it stands at its cells; cells decide before ${spec.pos !== void 0 ? "pos" : "a relative place"}, so give one of them`);
	if (fine && frame !== void 0 && spec.cells === void 0) {
		const at = spec.pos ?? (nearPoint && typeof spec.near === "object" ? spec.near.xy : void 0);
		const { x0, x1, y0, y1 } = frame.map;
		const [sx, sy] = [(x1 - x0) * .1, (y1 - y0) * .1];
		if (at !== void 0 && (at[0] < x0 - sx || at[0] > x1 + sx || at[1] < y0 - sy || at[1] > y1 + sy)) throw new BeatError(`${path}.${spec.pos !== void 0 ? "pos" : "near"}`, `[${exact(at[0])}, ${exact(at[1])}] lies outside axes "${frame.el.id}" (x ${exact(x0)}..${exact(x1)}, y ${exact(y0)}..${exact(y1)}); give a point within them, or drop frame to place ${label} on the board`);
	}
	if (frame !== void 0 && spec.pos !== void 0) spec = {
		...spec,
		pos: frameToBoard(frame.map, spec.pos)
	};
	let box;
	let flow;
	let pans = false;
	const notes = [];
	const env = d.env();
	const repin = pinnedBox !== void 0 && frame !== void 0 && spec.pos !== void 0;
	if (pinnedBox !== void 0 && !repin) {
		box = pinnedBox;
		sizer.natural(box[2], box[3]);
		if (spec.cells === void 0 && spec.pos === void 0 && spec.below === void 0 && spec.above === void 0 && spec.rightOf === void 0 && spec.leftOf === void 0 && spec.near === void 0) flow = `${(spec.in ?? d.scene.main).replace(/@\d$/u, "")}@${panelOf(box)}`;
		if (spec.below !== void 0 && spec.cells === void 0 && spec.pos === void 0 && env.columns === true) {
			const ref = env.liveBox(spec.below);
			if (ref !== void 0 && panelOf(ref) !== panelOf(box)) pans = true;
		}
	} else {
		let near;
		const exclude = /* @__PURE__ */ new Set([id]);
		if (frame !== void 0) exclude.add(frame.el.id);
		if (spec.near !== void 0) {
			const target = resolveTarget(d, spec.near, `${path}.near`, frame?.map);
			if (target.el !== void 0) {
				exclude.add(target.el.id);
				if (target.el.model.frame !== void 0) exclude.add(target.el.model.frame);
			}
			const preferred = preferredDir(d, target);
			near = {
				rect: target.side !== void 0 ? [
					target.point[0] - 3,
					target.point[1] - 3,
					6,
					6
				] : target.rect,
				...preferred === void 0 ? {} : { preferred }
			};
		}
		const measure = pinnedBox === void 0 ? (w, h) => sizer.natural(w, h) : () => {
			sizer.natural(pinnedBox[2], pinnedBox[3]);
			return [pinnedBox[2], pinnedBox[3]];
		};
		try {
			const elastic = kind === "axes" || kind === "image" || kind === "svg" || fills === true;
			const centred = fills === true && kind !== "axes";
			const inside = (kind === "text" || kind === "list" || kind === "math") && d.scene.era.fillCells && spec.cells !== void 0 ? labelRoom(d, spec.cells) : null;
			const placed = place(env, {
				spec,
				natural: measure,
				gap,
				exclude,
				label,
				...near === void 0 ? {} : { near },
				...elastic ? { elastic } : {},
				...centred ? { center: true } : {},
				...inside === null ? {} : { inside }
			});
			box = roundRect(placed.box);
			if (fine && frame !== void 0 && spec.pos !== void 0 && spec.cells === void 0) {
				const [ax, ay, aw, ah] = frame.map.area;
				const [px, py] = spec.pos;
				if (px >= ax && px <= ax + aw && py >= ay && py <= ay + ah && box[2] <= aw && box[3] <= ah) box = [
					Math.min(Math.max(box[0], ax), ax + aw - box[2]),
					Math.min(Math.max(box[1], ay), ay + ah - box[3]),
					box[2],
					box[3]
				];
			}
			flow = placed.flow;
			if (placed.pannedTo !== void 0 && flow === void 0) pans = true;
			if (pinnedBox === void 0) {
				warnings.push(...placed.warnings);
				notes.push(...placed.notes ?? []);
			}
		} catch (error) {
			if (error instanceof PlacementError) throw new BeatError(path, error.message);
			throw error;
		}
	}
	const built = sizer.build(box[2], box[3]);
	warnings.push(...(built.warnings ?? []).map((w) => `${id}: ${w}`));
	const extra = {};
	let role = "content";
	if (kind === "axes") {
		const frameMap = sizer.frameFor(box);
		Object.assign(extra, { frameMap });
		role = "frame";
		const [, , aw, ah] = frameMap.area;
		const xShown = el.axes.x.hidden !== true;
		if (fine && !axesHidden(el.axes) && (xShown && (aw < 60 || box[3] < 82) || el.axes.y.hidden !== true && ah < 60)) warnings.push(`${label}: its plotting area is only ${Math.round(aw)}×${Math.round(ah)}, too small to read; give it more cells or a larger w and h`);
	}
	if (spec.near !== void 0) role = "annotation";
	if (spec.near !== void 0 && typeof spec.near === "string") Object.assign(extra, { target: spec.near.split("#")[0] });
	if (spec.near !== void 0 && typeof spec.near === "object" && spec.near.el !== void 0) Object.assign(extra, { target: spec.near.el });
	if (frame !== void 0 && !d.scene.era.frameByNumbers) Object.assign(extra, { frame: frame.el.id });
	if (kind === "shape" && el.shape !== void 0) Object.assign(extra, { shape: el.shape });
	if (fills === true && spec.cells !== void 0) {
		const c = parseCells(spec.cells);
		if (c !== null) {
			Object.assign(extra, { cells: c.rect });
			const same = fine ? [...d.live.values()].find((o) => o.model.kind === kind && o.model.shape === el.shape && o.model.cells !== void 0 && o.model.cells.every((v, i) => Math.abs(v - c.rect[i]) < .5)) : void 0;
			if (same !== void 0) warnings.push(`${label}: stands on the same cells as ${same.id.startsWith("_") ? `another ${el.shape ?? kind}` : same.id}; give it other cells, or erase the other first`);
		}
	}
	if (flow !== void 0) d.cursors.set(flow, Math.max(d.cursors.get(flow) ?? 0, bottom(box) + gap));
	const model = baseModel(id, key, kind, role, box, built, reveal, color, extra);
	const ms = op === "show" ? 300 : natural(built);
	return {
		model,
		...flow === void 0 ? {} : { flow },
		natural: ms,
		warnings,
		...repin && pinnedBox !== void 0 ? { pin: pinnedBox } : {},
		...pans ? { pans: true } : {},
		...notes.length > 0 ? { notes } : {}
	};
}
/** @param reading - `board` draws a scene's old shape as its engine did: connectors, path data and radius on the board, uncut. */
function createFixed(d, el, kind, id, key, color, reveal, sw, fill, path, pinnedBox, reading) {
	const warnings = [];
	const frame = el.frame === void 0 ? void 0 : d.frameOf(el.frame, `${path}.frame`);
	if ((kind === "plot" || kind === "geo") && frame === void 0) throw new BeatError(`${path}.frame`, `${kind} needs "frame": the id of an axes element`);
	const toBoard = (p) => frame === void 0 ? p : frameToBoard(frame.map, p);
	const exclude = /* @__PURE__ */ new Set([id, ...frame === void 0 ? [] : [frame.el.id]]);
	const labelSizePx = fontSize(el.size, "m");
	let inks = [];
	let anchor;
	let trail;
	let geo;
	let params = [];
	let rebuild;
	let natural = 500;
	let text = kind;
	let parts = {};
	let target;
	const style = {
		color,
		width: sw,
		dash: el.dash === true,
		fill,
		labelSize: labelSizePx
	};
	if (kind === "plot") {
		const names = Object.keys(d.params);
		const f = el.plot !== void 0 ? {
			y: el.plot,
			...el.domain === void 0 ? {} : { domain: el.domain }
		} : {
			x: el.param.x,
			yt: el.param.y,
			t: el.param.t
		};
		try {
			if (f.y !== void 0) params = compileExpression(f.y, ["x", ...names]).vars.filter((v) => v !== "x");
			else params = [...compileExpression(el.param.x, ["t", ...names]).vars, ...compileExpression(el.param.y, ["t", ...names]).vars].filter((v) => v !== "t");
		} catch (error) {
			throw new BeatError(`${path}.${el.plot !== void 0 ? "plot" : "param"}`, error instanceof Error ? error.message : String(error));
		}
		const map = frame.map;
		const sampled = samplePlot(map, f, d.params);
		if (sampled.lines.length === 0) throw new BeatError(`${path}.plot`, `the curve is not visible in the frame (check the expression and the axes ranges)`);
		inks = plotInks(sampled.lines, color, sw, el.dash === true);
		const total = inks.reduce((s, i) => s + (i.t === "stroke" ? i.length : 0), 0);
		inks = inks.map((i) => i.t === "stroke" ? {
			...i,
			ms: i.length / Math.max(1, total) * 1400
		} : i);
		trail = sampled.lines.flat();
		anchor = inkBounds(inks);
		natural = 1400;
		text = el.plot !== void 0 ? `y = ${el.plot}` : `x = ${el.param.x}, y = ${el.param.y}`;
		let movingLabel;
		if (el.label !== void 0) {
			const last = trail[trail.length - 1];
			const ticks = frame.el.model.inks.flatMap((ink) => {
				if (ink.t !== "glyphs") return [];
				const tick = partRect(frame.el, expand(inkBounds([ink]), 4));
				return params.length > 0 && f.y !== void 0 ? [[
					tick[0],
					0,
					tick[2],
					900
				]] : [tick];
			});
			const placed = placeLabel(d, el.label, [
				last[0] - 4,
				last[1] - 4,
				8,
				8
			], color, labelSizePx, exclude, "ne", el.dir, ticks);
			movingLabel = (end) => placed.at(placed.box[0] + end[0] - last[0], placed.box[1] + end[1] - last[1]);
			inks.push(...placed.inks);
		}
		if (params.length > 0) {
			const frameId = frame.el.id;
			rebuild = (p, env) => {
				const fr = env?.frame(frameId) ?? map;
				const lines = samplePlot(fr, f, p).lines;
				const out = plotInks(lines, color, sw, el.dash === true);
				const end = lines[lines.length - 1]?.[lines[lines.length - 1].length - 1];
				if (movingLabel !== void 0 && end !== void 0) out.push(...movingLabel(end));
				return {
					inks: out,
					trail: lines.flat()
				};
			};
		}
	} else if (kind === "geo") {
		const spec = el.geo;
		const env = d.geoEnv();
		for (const dep of geoDependencies(spec)) {
			const base = dep.split("#")[0];
			if (!d.geo.has(base) && !/^[A-Za-z]/u.test(dep)) throw new BeatError(`${path}.geo`, `"${dep}" does not exist`);
		}
		try {
			geo = solveGeo(spec, env, d.params);
		} catch (error) {
			throw new BeatError(`${path}.geo`, error instanceof Error ? error.message : String(error));
		}
		try {
			params = geoParams(spec, d.params);
		} catch (error) {
			throw new BeatError(`${path}.geo`, error instanceof Error ? error.message : String(error));
		}
		for (const dep of geoDependencies(spec)) {
			const depEl = d.live.get(dep.split("#")[0]);
			if (depEl?.model.params !== void 0) params.push(...depEl.model.params);
		}
		params = [...new Set(params)];
		const map = frame.map;
		const g = geoInks(geo, map, style);
		inks = g.inks;
		parts = g.parts;
		anchor = g.anchor;
		natural = geo.type === "point" ? 300 : 500;
		if (geo.type === "line" || geo.type === "circle") trail = trailOf(parsePath(inks[0]?.t === "stroke" ? inks[0].d : "M0 0"));
		const describe = (value) => value.type === "point" ? `point (${fmt(value.p[0])}, ${fmt(value.p[1])})` : value.type === "polygon" ? `polygon ${value.names.join(" ")}` : value.type === "angle" ? `angle ${fmt(angleDegrees(value), 1)}°` : value.type;
		text = describe(geo);
		const labelText = el.label ?? (geo.type === "angle" && "angle" in spec && spec.value === true ? `${fmt(angleDegrees(geo), 0)}°` : void 0);
		let label;
		if (labelText !== void 0) {
			const prefer = geo.type === "point" ? preferredDir(d, {
				rect: anchor,
				point: center(anchor),
				label: id,
				el: {
					id,
					key,
					box: anchor,
					model: {
						key,
						id,
						kind,
						role: "member",
						box: anchor,
						panel: 1,
						inks: [],
						reveal,
						color,
						text,
						parts: {},
						frame: frame.el.id,
						geo
					}
				}
			}) : void 0;
			label = placeLabel(d, labelText, anchor, color, labelSizePx, exclude, prefer, el.dir);
			inks.push(...label.inks);
		}
		if (params.length > 0) {
			const frameId = frame.el.id;
			rebuild = (p, renv) => {
				const fr = renv?.frame(frameId) ?? map;
				const value = solveGeo(spec, { get: (gid) => renv?.geo(gid) ?? d.geo.get(gid) }, p);
				renv?.setGeo(id, value);
				const out = geoInks(value, fr, d.scene.era.fitsAxes ? {
					...style,
					clip: true
				} : style);
				const extraInks = [...out.inks];
				if (label !== void 0 && (!d.scene.era.fitsAxes || out.inks.length > 0)) {
					const measured = el.label === void 0 && value.type === "angle" ? layoutLabel(`${fmt(angleDegrees(value), 0)}°`, labelSizePx, color, d.math, d.scene.era.typography) : void 0;
					const b = besideRect(out.anchor, label.dir, measured?.width ?? label.box[2], measured?.height ?? label.box[3], 8);
					extraInks.push(...(measured ?? label).at(b[0], b[1]));
				}
				const curve = out.inks[0];
				return {
					inks: extraInks,
					parts: out.parts,
					geo: value,
					text: describe(value),
					...curve?.t === "stroke" && (value.type === "line" || value.type === "circle") ? { trail: trailOf(parsePath(curve.d)) } : {}
				};
			};
		}
	} else {
		const shape = el.shape;
		const map = frame?.map;
		const name = el.id ?? unnamed(kind, shape);
		let head = Math.max(14, sw * 3.2);
		/**
		* Points and outline. `inAxes` false reads connector points, path data and a centre in board units, as engines
		* before 0.4 did; only a stored lecture whose shape the axes would put out of sight is rebuilt that way.
		*/
		const geometry = (inAxes) => {
			const axes = inAxes ? map : void 0;
			let points = (el.points ?? []).map((p) => toBoard(p));
			if (el.from !== void 0 || el.to !== void 0) {
				if (el.from === void 0 || el.to === void 0) throw new BeatError(path, "connectors need both \"from\" and \"to\"");
				const a = resolveTarget(d, el.from, `${path}.from`, axes);
				const b = resolveTarget(d, el.to, `${path}.to`, axes);
				if (d.scene.era.fillCells) {
					const ends = connectorEnds(a, b, 8, shape === "line" ? 0 : head);
					points = [ends.p0, ends.p1];
					if (shape !== "line") head = ends.head;
				} else points = [a.exact === true ? a.point : borderPoint(a.rect, b.point, 8), b.exact === true ? b.point : borderPoint(b.rect, a.point, 8)];
				target = a.el?.id;
				if (a.el !== void 0) exclude.add(a.el.id);
				if (b.el !== void 0) exclude.add(b.el.id);
			} else if (points.length === 0 && el.d === void 0 && el.pos !== void 0) points = [axes === void 0 ? el.pos : frameToBoard(axes, el.pos)];
			return {
				points,
				segs: outline(points, axes)
			};
		};
		const outline = (points, axes) => {
			if (shape !== "path" && points.length === 0) throw new BeatError(path, `shape "${shape}" needs points (or from/to)`);
			if ((shape === "line" || shape === "arrow" || shape === "doubleArrow" || shape === "brace" || shape === "polyline") && points.length < 2) throw new BeatError(`${path}.points`, `shape "${shape}" needs at least two points`);
			if (shape === "polygon" && points.length < 3) throw new BeatError(`${path}.points`, "a polygon needs at least three points");
			if (pinnedBox === void 0) {
				if ((shape === "brace" || shape === "rect") && points.length !== 2) throw new BeatError(`${path}.points`, `${shape} takes exactly two points; give its two endpoints or opposite corners`);
				if (shape === "circle" && points.length > 1) throw new BeatError(`${path}.points`, "circle takes one center; use separate shapes for multiple points");
				if (shape === "ellipse" && points.length > 2) throw new BeatError(`${path}.points`, "ellipse takes one center point or two opposite corner points; use separate shapes for more");
				if (shape === "path" && points.length > 0) throw new BeatError(`${path}.points`, "path uses d, not points; use polyline to connect a list of points");
			}
			const [sx, sy] = axes === void 0 ? [1, 1] : frameScale(axes);
			const c = points[0];
			try {
				if (shape === "path" && axes !== void 0) return transformPath(parsePath(el.d ?? "M0 0"), frameMatrix(axes));
				if (shape === "circle" && c !== void 0) {
					const across = el.w ?? el.h;
					const [rx, ry] = el.r !== void 0 ? [el.r * sx, el.r * sy] : across !== void 0 ? [across / 2, across / 2] : [60, 60];
					return ellipseSegs(c[0], c[1], rx, ry);
				}
				if (shape === "ellipse" && points.length === 2) {
					const [a, b] = [points[0], points[1]];
					return ellipseSegs((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2);
				}
				if (shape === "ellipse" && c !== void 0 && (el.w !== void 0 || el.h !== void 0)) {
					const w = el.w ?? el.h * 1.6;
					const h = el.h ?? el.w / 1.6;
					return ellipseSegs(c[0], c[1], w / 2, h / 2);
				}
				return shapePaths(shape, points, null, el.r, el.d).segs;
			} catch (error) {
				throw new BeatError(`${path}.d`, error instanceof Error ? error.message : String(error));
			}
		};
		const old = reading === "board";
		let { points, segs } = geometry(!old);
		let area;
		let clipped = false;
		if (map !== void 0 && frame !== void 0 && !old) {
			const fine = d.scene.era.fitsAxes;
			const closed = shape === "polygon" || shape === "rect" || shape === "circle" || shape === "ellipse" || shape === "path" && !fine && /z/iu.test(el.d ?? "");
			const cut = shape === "dot" || shape === "brace" ? null : clipToArea(segs, map.area, closed);
			const b = pathBounds(segs);
			const [ax, ay, aw, ah] = map.area;
			const shades = fine && fill !== "none" && cut?.fill !== void 0;
			if (cut !== null ? cut.empty && !shades : b[0] > ax + aw + 1 || b[1] > ay + ah + 1 || b[0] + b[2] < ax - 1 || b[1] + b[3] < ay - 1) {
				const where = `axes "${frame.el.id}" (x ${exact(map.x0)}..${exact(map.x1)}, y ${exact(map.y0)}..${exact(map.y1)})`;
				if (d.pinned === void 0) throw new BeatError(path, `${name} lies outside ${where}; with "frame" its points${shape === "circle" && el.r !== void 0 ? " and r" : ""}${shape === "path" ? " and d" : ""} are in the axes' units`);
				warnings.push(`${name} lies outside ${where}`);
				({points, segs} = geometry(false));
			} else if (cut !== null && cut.clipped) {
				segs = cut.stroke;
				clipped = true;
				if (fill !== "none") area = cut.fill;
			}
		}
		const fillToken = fill === "none" ? void 0 : fill;
		if (shape === "dot") inks = [{
			t: "fill",
			d: polyD(segs),
			color,
			ms: 120
		}];
		else if (clipped) inks = [...segs.length > 0 ? [strokeInk(segs, sw, color, el.dash === true ? { dash: true } : {})] : [], ...area !== void 0 && fillToken !== void 0 ? [fillInk(area, fillToken, .22)] : []];
		else inks = [strokeInk(segs, sw, color, {
			...el.dash === true ? { dash: true } : {},
			...fillToken === void 0 ? {} : { fill: fillToken }
		})];
		const headIn = (h) => map !== void 0 && frame !== void 0 && !old && d.scene.era.fitsAxes ? clipToArea(h, map.area, false).stroke : h;
		if ((shape === "arrow" || shape === "doubleArrow") && segs.length > 0) {
			const end = endTangent(segs);
			const tip = headIn(arrowheadSegs(end.x, end.y, end.angle, head));
			if (tip.length > 0) inks.push(strokeInk(tip, sw, color));
			if (shape === "doubleArrow") {
				const start = endTangent(segs, true);
				const tail = headIn(arrowheadSegs(start.x, start.y, start.angle, head));
				if (tail.length > 0) inks.push(strokeInk(tail, sw, color));
			}
		}
		trail = trailOf(segs);
		anchor = inkBounds(inks);
		const length = flatten(segs).length;
		natural = shape === "dot" ? 200 : clampMs(.6 * length + 150, 250, 3e3);
		text = `${shape}${el.label === void 0 ? "" : ` "${el.label}"`}`;
		if (el.label !== void 0) {
			if (shape === "brace") {
				const a = points[0];
				const b = points[1];
				const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
				const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
				const depth = Math.max(16, Math.min(40, len * .08));
				const nx = -(b[1] - a[1]) / len;
				const ny = (b[0] - a[0]) / len;
				const tip = [
					mid[0] + nx * depth - 2,
					mid[1] + ny * depth - 2,
					4,
					4
				];
				const placed = placeLabel(d, el.label, tip, color, labelSizePx, exclude, dirOf(nx, ny), el.dir);
				inks.push(...placed.inks);
			} else if (shape === "line" || shape === "arrow" || shape === "doubleArrow" || shape === "polyline") {
				const ends = clipped ? trailOf(segs) : points;
				const a = ends[0];
				const b = ends[ends.length - 1];
				const mid = [
					(a[0] + b[0]) / 2 - 2,
					(a[1] + b[1]) / 2 - 2,
					4,
					4
				];
				const placed = placeLabel(d, el.label, mid, color, labelSizePx, exclude, dirOf(-(b[1] - a[1]), b[0] - a[0]), el.dir);
				inks.push(...placed.inks);
			} else if (shape === "dot") {
				const placed = placeLabel(d, el.label, anchor, color, labelSizePx, exclude, void 0, el.dir);
				inks.push(...placed.inks);
			} else {
				const label = layoutLabel(el.label, labelSizePx, color, d.math, d.scene.era.typography);
				const [cx, cy] = center(anchor);
				inks.push(...label.at(cx - label.width / 2, cy - label.height / 2, 300));
			}
		}
	}
	const bounds = inkBounds(inks) ?? anchor;
	const fresh = roundRect(expand(bounds, 2));
	const box = pinnedBox !== void 0 && agrees(pinnedBox, fresh) ? pinnedBox : fresh;
	const local = localize(inks, box[0], box[1]);
	const localParts = (source, origin) => Object.fromEntries(Object.entries(source).map(([k, r]) => [k, [
		r[0] - origin[0],
		r[1] - origin[1],
		r[2],
		r[3]
	]]));
	const member = frame !== void 0 && !(d.scene.era.frameByNumbers && centredInFrame(el));
	const model = {
		key,
		id,
		kind,
		role: member ? "member" : target !== void 0 ? "annotation" : "content",
		box,
		panel: panelOf(box),
		inks: local,
		reveal,
		color,
		text,
		parts: localParts(parts, box),
		...member ? { frame: frame.el.id } : {},
		...target === void 0 ? {} : { target },
		...trail === void 0 ? {} : { trail },
		...geo === void 0 ? {} : { geo },
		...params.length > 0 && rebuild !== void 0 ? {
			params,
			rebuild: (p, env) => {
				const solved = rebuild(p, env);
				const bounds = inkBounds(solved.inks);
				const current = bounds === null ? box : roundRect(expand(bounds, 2));
				return {
					...solved,
					text: solved.text ?? text,
					box: current,
					parts: localParts(solved.parts ?? {}, current),
					inks: localize(solved.inks, current[0], current[1])
				};
			}
		} : {},
		...kind === "plot" ? { plotSpec: el.plot !== void 0 ? { y: el.plot } : {
			x: el.param.x,
			yt: el.param.y
		} } : {},
		...kind === "shape" && el.shape === "dot" ? { dot: true } : {},
		...kind === "shape" && el.shape !== void 0 ? { shape: el.shape } : {}
	};
	if (kind === "shape" || kind === "plot") natural = reveal === "fade" ? 300 : natural;
	return {
		model,
		natural: reveal === "fade" ? 300 : natural,
		warnings,
		...pinnedBox !== void 0 && box !== pinnedBox ? { pin: pinnedBox } : {}
	};
}
function createMark(d, action, path) {
	const as = action.as ?? "underline";
	if (action.target === void 0) throw new BeatError(`${path}.target`, "mark needs a target");
	const target = resolveTarget(d, action.target, `${path}.target`);
	const id = action.id ?? d.autoId("m");
	if (d.live.has(id)) throw new BeatError(`${path}.id`, `"${id}" is already on the board`);
	const key = d.nextKey(id);
	const color = action.color ?? (as === "check" ? "green" : as === "cross" || as === "strike" ? "red" : "yellow");
	const width = strokeWidth("normal");
	const cover = as === "highlight" && target.side === void 0 ? highlightCover(target, color) : null;
	const m = cover !== null ? {
		inks: cover,
		labelAnchor: target.rect,
		labelDir: "ne"
	} : target.side !== void 0 ? sideMarkInks(as, target.side, d, target, color, width) : markInks(as, target.rect, color, width, target.el?.model.kind === "math", as === "brace" && d.scene.era.fillCells ? roomBelow(d, target) : Infinity);
	const inks = [...m.inks];
	const exclude = /* @__PURE__ */ new Set([id, ...target.el === void 0 ? [] : [target.el.id]]);
	if (action.label !== void 0) inks.push(...placeLabel(d, action.label, m.labelAnchor, color, fontSize("s", "s"), exclude, m.labelDir, void 0).inks);
	const pinned = d.pinnedBox(id);
	const fresh = roundRect(expand(inkBounds(inks), 2));
	const box = pinned !== void 0 && agrees(pinned, fresh) ? pinned : fresh;
	return {
		model: {
			key,
			id,
			kind: "mark",
			role: "annotation",
			box,
			panel: panelOf(box),
			inks: localize(inks, box[0], box[1]),
			reveal: "draw",
			color,
			text: `${as} ${target.label}${action.label === void 0 ? "" : ` "${action.label}"`}`,
			parts: {},
			...target.el === void 0 ? {} : { target: target.el.id }
		},
		natural: 450,
		warnings: [],
		...pinned !== void 0 && box !== pinned ? { pin: pinned } : {}
	};
}
/** Table parts a highlight covers between their grid lines: cells, rows and columns. */
const TABLE_PART = /^(?:r\d+c\d+|r\d+|c\d+)$/u;
/** Band a highlight lays along a line or curve, as along a polygon side. */
function highlightBand(segs, color) {
	const band = strokeInk(segs, 22, color);
	return band.t === "stroke" ? {
		...band,
		alpha: .38,
		ms: 450
	} : band;
}
/**
* A highlight over the thing itself rather than a band behind a line of text: a shape, a table or a polygon inside
* its outline (a closed path filled to its line), a band along a line, arrow or curve, a disc around a dot, a table
* cell, row or column between its grid lines, an image, the plotting area of axes, a rect or region the model gave.
* @returns null for text, lists, code, formulas and groups, which keep the band behind their letters.
*/
function highlightCover(target, color) {
	const fill = (segs) => [fillInk(segs, color, .3)];
	const box = ([x, y, w, h]) => fill(rectSegs(x, y, w, h));
	if (target.cover === true) return box(target.rect);
	const el = target.el;
	if (el === void 0) return null;
	const model = el.model;
	if (target.part !== void 0) {
		if (model.kind !== "table" || !TABLE_PART.test(target.part)) return null;
		const [x, y, w, h] = target.rect;
		return box([
			x + 1,
			y + 1,
			w - 2,
			h - 2
		]);
	}
	if (target.whole !== true) return null;
	if (model.kind === "image" || model.kind === "svg") {
		const image = model.inks.find((i) => i.t === "image" || i.t === "placeholder");
		const rect = image !== void 0 && (image.t === "image" || image.t === "placeholder") ? image.rect : inkBounds(model.inks);
		return rect === null ? null : box(partRect(el, rect));
	}
	if (model.kind === "axes") return box(currentFrame(el).area);
	if (model.kind !== "shape" && model.kind !== "table" && model.kind !== "plot" && model.kind !== "geo") return null;
	const toBoard = [
		model.box[2] === 0 ? 1 : el.box[2] / model.box[2],
		0,
		0,
		model.box[3] === 0 ? 1 : el.box[3] / model.box[3],
		el.box[0],
		el.box[1]
	];
	if (model.dot === true || model.shape === "dot" || model.geo?.type === "point") {
		const dots = model.inks.filter((i) => i.t === "fill");
		const b = inkBounds(dots);
		if (b === null || dots.length !== 1 || dots[0].t !== "fill" || dots[0].d.split("M").length > 2) return null;
		const [x, y, w, h] = partRect(el, b);
		const r = Math.max(w, h) / 2 + 8;
		return fill(ellipseSegs(x + w / 2, y + h / 2, r, r));
	}
	const outline = model.inks.find((i) => i.t === "stroke");
	if (outline === void 0 || outline.t !== "stroke") return null;
	const segs = transformPath(parsePath(outline.d), toBoard);
	const half = outline.width / 2;
	const shape = model.shape ?? (model.kind === "table" || model.geo?.type === "polygon" ? "polygon" : model.geo?.type === "circle" ? "circle" : void 0);
	const points = segs.flatMap((s) => s[0] === "Z" ? [] : [[s[s.length - 2], s[s.length - 1]]]);
	const returns = points.length > 2 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) < .5;
	const closed = segs.filter((s) => s[0] === "M").length === 1 && points.length > 2 && (segs[segs.length - 1][0] === "Z" || returns);
	if (closed && (shape === "circle" || shape === "ellipse")) {
		const [x, y, w, h] = pathBounds(segs);
		return fill(ellipseSegs(x + w / 2, y + h / 2, Math.max(1, w / 2 - half), Math.max(1, h / 2 - half)));
	}
	if (closed && (shape === "rect" || shape === "polygon") && segs.every((s) => s[0] === "M" || s[0] === "L" || s[0] === "Z")) {
		if (returns) points.pop();
		return fill(polylineSegs(insetPolygon(points, half), true));
	}
	if (closed && (shape === "rect" || shape === "polygon" || shape === "path")) return fill(segs);
	return [highlightBand(segs, color)];
}
/** Marks that follow a polygon side or segment instead of its bounding box. */
function sideMarkInks(kind, side, d, target, color, width) {
	const [a, b] = side;
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	const ux = (b[0] - a[0]) / len;
	const uy = (b[1] - a[1]) / len;
	let nx = -uy;
	let ny = ux;
	const out = preferredDir(d, target);
	if (out !== void 0) {
		const v = {
			n: [0, -1],
			ne: [.7, -.7],
			e: [1, 0],
			se: [.7, .7],
			s: [0, 1],
			sw: [-.7, .7],
			w: [-1, 0],
			nw: [-.7, -.7]
		};
		if (v[out][0] * nx + v[out][1] * ny < 0) {
			nx = -nx;
			ny = -ny;
		}
	}
	const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	const anchor = [
		mid[0] + nx * 14 - 3,
		mid[1] + ny * 14 - 3,
		6,
		6
	];
	const dir = dirOf(nx, ny);
	const off = (p, k) => [p[0] + nx * k, p[1] + ny * k];
	switch (kind) {
		case "highlight": return {
			inks: [highlightBand(polylineSegs([a, b]), color)],
			labelAnchor: anchor,
			labelDir: dir
		};
		case "underline": return {
			inks: [strokeInk(polylineSegs([off(a, 12), off(b, 12)]), width, color)],
			labelAnchor: anchor,
			labelDir: dir
		};
		case "strike": return {
			inks: [strokeInk(polylineSegs([a, b]), width + 2, color)],
			labelAnchor: anchor,
			labelDir: dir
		};
		default: {
			const pts = [];
			const rx = len / 2 + 18;
			const ry = 22;
			for (let i = 0; i <= 48; i += 1) {
				const t = -Math.PI * .75 + i / 48 * Math.PI * 2;
				const ex = Math.cos(t) * rx;
				const ey = Math.sin(t) * ry;
				pts.push([mid[0] + ux * ex + nx * ey, mid[1] + uy * ex + ny * ey]);
			}
			return {
				inks: [strokeInk(polylineSegs(pts), width, color)],
				labelAnchor: anchor,
				labelDir: dir
			};
		}
	}
}
/**
* Ends of a connector from `a` to `b`, `gap` short of each, with an arrowhead of `head`. Where things stand close the
* gaps go first and then the head shrinks; under 14 units of free distance a short arrow crosses the edge of the bigger
* of the two, so the direction never turns round.
*/
function connectorEnds(a, b, gap, head) {
	const ga = a.exact === true ? 0 : gap;
	const gb = b.exact === true ? 0 : gap;
	const q0 = a.exact === true ? a.point : borderPoint(a.rect, b.point, 0);
	const q1 = b.exact === true ? b.point : borderPoint(b.rect, a.point, 0);
	const dx = b.point[0] - a.point[0];
	const dy = b.point[1] - a.point[1];
	const len = Math.hypot(dx, dy) || 1;
	const u = [dx / len, dy / len];
	const free = (q1[0] - q0[0]) * u[0] + (q1[1] - q0[1]) * u[1];
	if (free >= ga + gb + head * 1.5) return {
		p0: a.exact === true ? a.point : borderPoint(a.rect, b.point, ga),
		p1: b.exact === true ? b.point : borderPoint(b.rect, a.point, gb),
		head
	};
	if (free >= 14) {
		const spare = Math.max(0, (free - Math.min(head, free * .45) * 2) / 2);
		const g = Math.min(spare, ga, gb);
		return {
			p0: [q0[0] + u[0] * g, q0[1] + u[1] * g],
			p1: [q1[0] - u[0] * g, q1[1] - u[1] * g],
			head: Math.min(head, free * .45)
		};
	}
	const edge = a.rect[2] * a.rect[3] >= b.rect[2] * b.rect[3] ? q0 : q1;
	return {
		p0: [edge[0] - u[0] * 13, edge[1] - u[1] * 13],
		p1: [edge[0] + u[0] * 13, edge[1] + u[1] * 13],
		head: 9
	};
}
/**
* Where writing placed in cells that lie inside the cells of a box (a rect, ellipse or circle filling them, drawn
* before or in the same beat) goes: inside that box, its cells' part of it, with room to the outline. A model that
* writes 膨胀阀 into the cells of its box means it as the box's label.
*/
function labelRoom(d, cells) {
	const own = parseCells(cells)?.rect;
	if (own === void 0) return null;
	const within = (outer) => own[0] >= outer[0] - .5 && own[1] >= outer[1] - .5 && own[0] + own[2] <= outer[0] + outer[2] + .5 && own[1] + own[3] <= outer[1] + outer[3] + .5;
	let box = null;
	for (const el of d.live.values()) if (el.model.cells !== void 0 && within(el.model.cells)) box = el.box;
	if (box === null) {
		const later = d.boxCells.find(within);
		if (later === void 0) return null;
		box = insideMargin(later, panelOf(later), d.scene.era.margin);
	}
	const x0 = Math.max(own[0], box[0]);
	const y0 = Math.max(own[1], box[1]);
	const x1 = Math.min(own[0] + own[2], box[0] + box[2]);
	const y1 = Math.min(own[1] + own[3], box[1] + box[3]);
	const pad = (a, b) => Math.abs(a - b) < 9 ? 14 : 4;
	const r = [
		x0 + pad(x0, box[0]),
		y0 + pad(y0, box[1]),
		x1 - x0 - pad(x0, box[0]) - pad(x1, box[0] + box[2]),
		y1 - y0 - pad(y0, box[1]) - pad(y1, box[1] + box[3])
	];
	return r[2] > 20 && r[3] > 20 ? r : null;
}
/** Free height below a target before the next content that stands under it. */
function roomBelow(d, target) {
	const [x, , w] = target.rect;
	const base = bottom(target.rect);
	let room = Infinity;
	for (const el of d.live.values()) {
		if (el.id === target.el?.id || el.model.role !== "content" && el.model.role !== "frame" || el.box[1] < base - 2) continue;
		if (el.box[0] < x + w && el.box[0] + el.box[2] > x) room = Math.min(room, el.box[1] - base);
	}
	return Math.max(0, room);
}
function createArrow(d, action, path) {
	if (action.from === void 0 || action.to === void 0) throw new BeatError(path, "arrow needs \"from\" and \"to\"");
	const a = resolveTarget(d, action.from, `${path}.from`);
	const b = resolveTarget(d, action.to, `${path}.to`);
	const id = action.id ?? d.autoId("a");
	if (d.live.has(id)) throw new BeatError(`${path}.id`, `"${id}" is already on the board`);
	const key = d.nextKey(id);
	const color = action.color ?? "chalk";
	const width = strokeWidth("normal");
	const ends = d.scene.era.fillCells ? connectorEnds(a, b, 10, 16) : {
		p0: borderPoint(a.rect, b.point, 10),
		p1: borderPoint(b.rect, a.point, 10),
		head: 16
	};
	const { p0, p1 } = ends;
	const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
	const bend = action.bend ?? 0;
	let segs;
	let mid;
	const nx = len === 0 ? 0 : -(p1[1] - p0[1]) / len;
	const ny = len === 0 ? 0 : (p1[0] - p0[0]) / len;
	if (bend !== 0) {
		const c = [(p0[0] + p1[0]) / 2 + nx * bend * len * .5, (p0[1] + p1[1]) / 2 + ny * bend * len * .5];
		segs = [[
			"M",
			p0[0],
			p0[1]
		], [
			"Q",
			c[0],
			c[1],
			p1[0],
			p1[1]
		]];
		mid = [(p0[0] + 2 * c[0] + p1[0]) / 4, (p0[1] + 2 * c[1] + p1[1]) / 4];
	} else {
		segs = polylineSegs([p0, p1]);
		mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
	}
	const end = endTangent(segs);
	const inks = [strokeInk(segs, width, color), strokeInk(arrowheadSegs(end.x, end.y, end.angle, ends.head), width, color)];
	const exclude = /* @__PURE__ */ new Set([
		id,
		...a.el === void 0 ? [] : [a.el.id],
		...b.el === void 0 ? [] : [b.el.id]
	]);
	if (action.label !== void 0) inks.push(...placeLabel(d, action.label, [
		mid[0] - 2,
		mid[1] - 2,
		4,
		4
	], color, fontSize("s", "s"), exclude, dirOf(nx * (bend < 0 ? -1 : 1), ny * (bend < 0 ? -1 : 1)), void 0).inks);
	const pinned = d.pinnedBox(id);
	const fresh = roundRect(expand(inkBounds(inks), 2));
	const box = pinned !== void 0 && agrees(pinned, fresh) ? pinned : fresh;
	return {
		model: {
			key,
			id,
			kind: "arrow",
			role: "annotation",
			box,
			panel: panelOf(box),
			inks: localize(inks, box[0], box[1]),
			reveal: "draw",
			color,
			text: `arrow ${a.label} → ${b.label}${action.label === void 0 ? "" : ` "${action.label}"`}`,
			parts: {},
			...a.el === void 0 ? {} : { target: a.el.id },
			trail: trailOf(segs)
		},
		natural: 500,
		warnings: [],
		...pinned !== void 0 && box !== pinned ? { pin: pinned } : {}
	};
}
/** Elements that go with an element: annotations on it, frame members, group members. */
/** Whether every number in built inks is finite (a degenerate rebuild produces NaN or Infinity in its paths). */
function inksFinite(inks) {
	for (const ink of inks) {
		if (ink.t === "stroke" && (/NaN|Infinity/u.test(ink.d) || !Number.isFinite(ink.length))) return false;
		if (ink.t === "glyphs" && (!Number.isFinite(ink.run.x) || !Number.isFinite(ink.run.y))) return false;
	}
	return true;
}
/** Parameter values a tween passes through, endpoints and exact midpoint included. */
function tweenSamples(from, to) {
	const out = [];
	for (let i = 0; i <= 32; i += 1) out.push(from + (to - from) * (i / 32));
	return out;
}
/**
* Check that every element driven by `param` exists at each value a `set` tween passes through, so playback, seeking
* and capture never sample an undefined curve or construction (for example `1/k` while k crosses 0).
*/
function checkTween(d, param, from, to, path) {
	const driven = [...d.live.values()].filter((el) => el.model.rebuild !== void 0 && el.model.params?.includes(param) === true);
	if (driven.length === 0) return;
	for (const value of tweenSamples(from, to)) {
		const params = {
			...d.params,
			[param]: value
		};
		const geo = /* @__PURE__ */ new Map();
		const env = {
			frame: (id) => d.frameOf(id, path).map,
			geo: (id) => geo.get(id) ?? d.geo.get(id),
			setGeo: (id, v) => {
				geo.set(id, v);
			}
		};
		for (const el of driven) {
			let inks;
			try {
				const solved = el.model.rebuild(params, env);
				inks = solved.inks;
				if (value === to) {
					d.live.set(el.id, {
						...el,
						box: solved.box,
						model: {
							...el.model,
							...solved
						}
					});
					if (solved.geo !== void 0) d.geo.set(el.id, solved.geo);
				}
			} catch (error) {
				throw new BeatError(path, `"${el.id}" does not exist at ${param} = ${fmt(value)} on the way from ${fmt(from)} to ${fmt(to)} (${error instanceof Error ? error.message : String(error)}); choose values where it exists`);
			}
			if (!inksFinite(inks)) throw new BeatError(path, `"${el.id}" is not finite at ${param} = ${fmt(value)} on the way from ${fmt(from)} to ${fmt(to)}; choose values where it exists`);
		}
	}
}
function dependents(d, ids) {
	const out = new Set(ids);
	let grew = true;
	while (grew) {
		grew = false;
		for (const el of d.live.values()) {
			if (out.has(el.id)) continue;
			const m = el.model;
			if (m.target !== void 0 && out.has(m.target) || m.frame !== void 0 && out.has(m.frame)) {
				out.add(el.id);
				grew = true;
			}
		}
		for (const id of [...out]) {
			const members = d.live.get(id)?.model.members;
			for (const member of members ?? []) if (!out.has(member) && d.live.has(member)) {
				out.add(member);
				grew = true;
			}
		}
	}
	return out;
}
function runAction(d, action, index, path) {
	switch (action.op) {
		case "write":
		case "draw":
		case "show": {
			if (action.el === void 0) throw new BeatError(path, `${action.op} needs "el"`);
			const created = action.el.group !== void 0 && action.op !== "show" ? createElement(d, action.el, "show", `${path}.el`) : createElement(d, action.el, action.op, `${path}.el`);
			d.warnings.push(...d.givesWay(created.model, created.warnings));
			d.notes.push(...created.notes ?? []);
			const previousPanel = d.cameraPanel;
			d.add(created.model, created.flow, created.pin);
			const tracks = [];
			if (created.model.kind !== "group") tracks.push({
				kind: "reveal",
				key: created.model.key,
				mode: created.model.reveal
			});
			if ((created.flow !== void 0 || created.pans === true) && created.model.panel !== previousPanel) {
				const to = panelRect(created.model.panel);
				d.camera = to;
				tracks.unshift({
					kind: "camera",
					to,
					rel: [0, 900]
				});
			}
			return {
				natural: created.natural,
				tracks
			};
		}
		case "mark":
		case "arrow": {
			const created = action.op === "mark" ? createMark(d, action, path) : createArrow(d, action, path);
			d.add(created.model, void 0, created.pin);
			return {
				natural: created.natural,
				tracks: [{
					kind: "reveal",
					key: created.model.key,
					mode: "draw"
				}]
			};
		}
		case "point": {
			if (action.target === void 0 || action.target === "off") {
				d.pointer = null;
				return {
					natural: 250,
					tracks: [{
						kind: "pointer",
						to: null,
						tap: false
					}]
				};
			}
			const target = resolveTarget(d, action.target, `${path}.target`);
			const [rx, ry, rw, rh] = target.rect;
			const below = ry + rh + 8;
			const tip = target.el === void 0 || rh > 900 / 3 ? target.point : [Math.round(rx + rw / 2), Math.round(below <= 900 - 48 ? below : Math.max(8, ry - 8))];
			const from = d.pointer ?? tip;
			const distance = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
			d.pointer = tip;
			return {
				natural: Math.min(900, 250 + .3 * distance),
				tracks: [{
					kind: "pointer",
					to: tip,
					tap: action.tap === true
				}]
			};
		}
		case "focus": {
			const targets = action.targets;
			if (targets === void 0 || targets === "off") return {
				natural: 300,
				tracks: [{
					kind: "focus",
					keys: null
				}]
			};
			if (typeof targets === "string") throw new BeatError(`${path}.targets`, "focus takes a list of targets or \"off\"");
			const keys = [];
			targets.forEach((t, i) => {
				const r = resolveTarget(d, t, `${path}.targets[${i}]`);
				if (r.el === void 0) throw new BeatError(`${path}.targets[${i}]`, "focus needs elements");
				for (const id of dependents(d, /* @__PURE__ */ new Set([r.el.id]))) {
					const k = d.live.get(id)?.key;
					if (k !== void 0) keys.push(k);
				}
			});
			return {
				natural: 300,
				tracks: [{
					kind: "focus",
					keys: [...new Set(keys)]
				}]
			};
		}
		case "erase": {
			const targets = action.targets ?? (action.target === void 0 ? void 0 : [action.target]);
			if (targets === void 0) throw new BeatError(`${path}.targets`, "erase needs targets, \"all\" or \"region:<id>\"");
			let ids = /* @__PURE__ */ new Set();
			if (targets === "all") ids = new Set(d.live.keys());
			else if (typeof targets === "string") {
				const m = /^region:(.+)$/u.exec(targets);
				if (m === null) throw new BeatError(`${path}.targets`, "erase takes a list, \"all\" or \"region:<id>\"");
				const r = resolveTarget(d, { region: m[1] }, `${path}.targets`);
				for (const el of d.live.values()) {
					const [cx, cy] = center(el.was ?? el.box);
					if (cx >= r.rect[0] && cx <= r.rect[0] + r.rect[2] && cy >= r.rect[1] && cy <= r.rect[1] + r.rect[3]) ids.add(el.id);
				}
			} else targets.forEach((t, i) => {
				const r = resolveTarget(d, t, `${path}.targets[${i}]`);
				if (r.el === void 0) throw new BeatError(`${path}.targets[${i}]`, "erase needs element targets");
				ids.add(r.el.id);
			});
			ids = dependents(d, ids);
			const erased = [...ids].map((id) => d.live.get(id)).filter(Boolean);
			if (erased.length === 0) return {
				natural: 0,
				tracks: []
			};
			for (const el of erased) {
				d.live.delete(el.id);
				d.geo.delete(el.id);
			}
			for (const [key] of d.cursors) {
				const rest = [...d.live.values()].filter((el) => el.flow === key);
				if (rest.length === 0) d.cursors.delete(key);
				else d.cursors.set(key, Math.max(...rest.map((el) => bottom(el.box))) + 24);
			}
			const sweep = unionAll(erased.map((el) => el.box));
			return {
				natural: Math.min(1500, 400 + 120 * erased.length),
				tracks: [{
					kind: "erase",
					keys: erased.map((el) => el.key),
					sweep
				}]
			};
		}
		case "move": {
			if (action.target === void 0 || action.place === void 0) throw new BeatError(path, "move needs \"target\" and \"place\"");
			const el = resolveTarget(d, action.target, `${path}.target`).el;
			if (el === void 0) throw new BeatError(`${path}.target`, "move needs an element");
			const [w0, h0] = [el.box[2], el.box[3]];
			const k = action.place.w !== void 0 ? action.place.w / w0 : 1;
			const pinned = d.pinned?.moves?.[String(index)];
			let to;
			if (pinned !== void 0) to = pinned;
			else try {
				const placed = place(d.env(), {
					spec: action.place,
					natural: () => [w0 * k, h0 * k],
					gap: 24,
					exclude: dependents(d, /* @__PURE__ */ new Set([el.id])),
					label: el.id
				});
				d.warnings.push(...placed.warnings);
				to = roundRect(placed.box);
			} catch (error) {
				if (error instanceof PlacementError) throw new BeatError(`${path}.place`, error.message);
				throw error;
			}
			d.moves[String(index)] = to;
			const dx = to[0] - el.box[0];
			const dy = to[1] - el.box[1];
			const tracks = [];
			for (const id of dependents(d, /* @__PURE__ */ new Set([el.id]))) {
				const other = d.live.get(id);
				const next = id === el.id ? to : [
					other.box[0] + dx,
					other.box[1] + dy,
					other.box[2],
					other.box[3]
				];
				tracks.push({
					kind: "move",
					key: other.key,
					from: other.box,
					to: next
				});
				d.live.set(id, {
					...withoutWas(other),
					box: next
				});
			}
			return {
				natural: 600,
				tracks
			};
		}
		case "morph": {
			if (action.target === void 0 || action.into === void 0) throw new BeatError(path, "morph needs \"target\" and \"into\"");
			const el = resolveTarget(d, action.target, `${path}.target`).el;
			if (el === void 0 || el.model.kind !== "text" && el.model.kind !== "math") throw new BeatError(`${path}.target`, "morph works on text and math elements");
			const kind = el.model.kind;
			const runs = el.model.inks.flatMap((i) => i.t === "glyphs" ? [i.run] : []);
			const size = el.model.minSize ?? runs[0]?.size ?? 38;
			const style = {
				font: runs[0]?.font === "math" || runs[0] === void 0 ? "hand" : runs[0].font,
				size: kind === "math" ? fontSize(void 0, "m") * (el.box[3] > 0 ? 1 : 1) : size,
				color: el.model.color,
				align: "start",
				...legacyText(d)
			};
			const { sizer } = sizerFor(d, kind === "math" ? { math: action.into } : { text: action.into }, kind, kind === "math" ? {
				...style,
				size: mathSizeOf(el)
			} : style, `${path}.into`);
			const pinned = d.pinned?.moves?.[String(index)];
			let box;
			if (pinned !== void 0) box = pinned;
			else {
				const [w, h] = sizer.natural(Math.max(el.box[2] * 1.6, 400), Infinity);
				box = roundRect([
					el.box[0],
					el.box[1],
					w,
					h
				]);
			}
			d.moves[String(index)] = box;
			const built = sizer.build(box[2], box[3]);
			const key = d.nextKey(el.id);
			const model = {
				...el.model,
				key,
				box,
				panel: panelOf(box),
				inks: built.inks,
				parts: built.parts,
				text: built.text,
				...built.minSize === void 0 ? {} : { minSize: built.minSize }
			};
			d.elements.set(key, model);
			d.live.set(el.id, {
				...withoutWas(el),
				key,
				box,
				model
			});
			return {
				natural: 900,
				tracks: [{
					kind: "morph",
					key: el.key,
					next: key
				}]
			};
		}
		case "camera": {
			const t = action.target ?? "reset";
			let to;
			if (t === "reset") to = panelRect(d.cameraPanel);
			else if (typeof t === "string" && /^panel:\d+$/u.test(t)) {
				const n = Number(t.slice(6));
				if (n < 1 || n > LIMITS.panels) throw new BeatError(`${path}.target`, `panels are 1–${LIMITS.panels}`);
				to = panelRect(n);
				d.panels = Math.max(d.panels, n);
			} else {
				const r = typeof t === "string" && !d.live.has(t.split("#")[0]) && d.scene.regions.has(t.replace(/@\d$/u, "")) ? resolveTarget(d, { region: t }, `${path}.target`) : resolveTarget(d, t, `${path}.target`);
				const zoom = action.zoom ?? Math.min(4, Math.max(1, Math.min(1600 / (r.rect[2] + 160), 900 / (r.rect[3] + 90))));
				const w = BOARD_W / zoom;
				const h = 900 / zoom;
				const [cx, cy] = center(r.rect);
				const panel = panelOf(r.rect);
				const p = panelRect(panel);
				to = [
					Math.max(p[0], Math.min(p[0] + p[2] - w, cx - w / 2)),
					Math.max(0, Math.min(900 - h, cy - h / 2)),
					w,
					h
				];
			}
			d.camera = roundRect(to);
			return {
				natural: 900,
				tracks: [{
					kind: "camera",
					to: d.camera
				}]
			};
		}
		case "set": {
			if (action.param === void 0 || action.value === void 0) throw new BeatError(path, "set needs \"param\" and \"value\"");
			if (!Object.hasOwn(d.params, action.param)) throw new BeatError(`${path}.param`, `parameter "${action.param}" is not declared in scene.params${Object.keys(d.params).length > 0 ? ` (declared: ${Object.keys(d.params).join(", ")})` : ""}`);
			const from = d.params[action.param];
			checkTween(d, action.param, from, action.value, `${path}.value`);
			d.params = {
				...d.params,
				[action.param]: action.value
			};
			return {
				natural: 1200,
				tracks: [{
					kind: "param",
					name: action.param,
					from,
					to: action.value
				}]
			};
		}
		case "trace": {
			if (action.target === void 0 || action.along === void 0) throw new BeatError(path, "trace needs \"target\" (a dot) and \"along\" (a curve)");
			const el = resolveTarget(d, action.target, `${path}.target`).el;
			if (el === void 0 || !(el.model.dot === true || el.model.geo?.type === "point")) throw new BeatError(`${path}.target`, "trace moves a dot or a point");
			const along = d.need(action.along.split("#")[0], `${path}.along`);
			if (along.model.trail === void 0 || along.model.trail.length < 2) throw new BeatError(`${path}.along`, `"${along.id}" is not a curve (use a plot, a line, a path or a circle)`);
			const end = along.model.trail[along.model.trail.length - 1];
			const box = d.pinned?.moves?.[String(index)] ?? roundRect([
				end[0] - el.box[2] / 2,
				end[1] - el.box[3] / 2,
				el.box[2],
				el.box[3]
			]);
			d.moves[String(index)] = box;
			d.live.set(el.id, {
				...withoutWas(el),
				box
			});
			return {
				natural: 2e3,
				tracks: [{
					kind: "trace",
					key: el.key,
					along: along.key
				}]
			};
		}
		case "wait":
			if (action.ms === void 0 && action.dur === void 0) throw new BeatError(`${path}.ms`, "wait needs \"ms\"");
			return {
				natural: action.ms ?? action.dur ?? 0,
				tracks: []
			};
	}
}
function mathSizeOf(el) {
	const run = el.model.inks.find((i) => i.t === "glyphs");
	return run?.t === "glyphs" ? run.run.size : fontSize(void 0, "m");
}
/**
* Accept one beat into the current scene.
* @param lecture - state before the beat (not modified).
* @param raw - beat value as written by the model.
* @param path - error path prefix, e.g. "beats[3]".
* @param options - math provider and image resolver.
* @param pinned - resolution from the tool-result meta to replay instead of recomputing layout and timing.
*/
function acceptBeat(lecture, raw, path, options, pinned, compiled = pinned !== void 0) {
	const current = lecture.scenes[lecture.scenes.length - 1];
	if (current === void 0) return {
		ok: false,
		path,
		message: "no scene yet: start one with \"scene\": {\"title\": …}"
	};
	const parsed = parseBeat(raw, path, pinned !== void 0, compiled);
	if ("issue" in parsed) return {
		ok: false,
		path: parsed.issue.path,
		message: parsed.issue.message
	};
	const spec = parsed.beat;
	const scene = current.beats.length === 0 && claimsTitle(current, spec.do ?? []) ? withoutTitle(current) : current;
	const index = scene.beats.length;
	const id = spec.id ?? `b${index + 1}`;
	if (!ID_PATTERN.test(id)) return {
		ok: false,
		path: `${path}.id`,
		message: "beat ids are a letter followed by letters, digits, \"_\" or \"-\""
	};
	if (scene.beats.some((b) => b.id === id)) return {
		ok: false,
		path: `${path}.id`,
		message: `beat "${id}" already exists in this scene; use replaceFrom to redo it`,
		beatId: id
	};
	if (index >= LIMITS.beatsPerScene) return {
		ok: false,
		path,
		message: `a scene has at most ${LIMITS.beatsPerScene} beats; start a new scene`,
		beatId: id
	};
	const narration = parseNarration(spec.say);
	const actions = spec.do ?? [];
	const written = (i) => parsed.written[i] ?? i;
	const cueNames = /* @__PURE__ */ new Set();
	for (const cue of narration.cues) {
		if (!CUE_NAME.test(cue.name) || cue.name in Object.prototype) return {
			ok: false,
			path: `${path}.say`,
			message: `cue [[${cue.name}]]: name cues with numbers, such as [[1]], or plain words`,
			beatId: id
		};
		if (cueNames.has(cue.name)) return {
			ok: false,
			path: `${path}.say`,
			message: `cue [[${cue.name}]] appears twice; give each cue its own name`,
			beatId: id
		};
		cueNames.add(cue.name);
	}
	const cueWarnings = [];
	for (let i = 0; i < actions.length; i += 1) {
		const at = actions[i].at;
		if (at !== void 0 && !cueNames.has(cueKey(at)) && cueKey(at) !== "0") cueWarnings.push(`do[${written(i)}]: cue [[${cueKey(at)}]] is not in say${cueNames.size > 0 ? ` (cues: ${[...cueNames].map((c) => `[[${c}]]`).join(" ")})` : ""}, so it starts after the previous action`);
	}
	const draft = new Draft(scene, options, index, pinned);
	draft.boxCells = actions.flatMap((a) => {
		const el = a.op === "draw" || a.op === "show" ? a.el : void 0;
		const c = el !== void 0 && (el.shape === "rect" || el.shape === "ellipse" || el.shape === "circle") && el.cells !== void 0 ? parseCells(el.cells) : null;
		return c === null ? [] : [c.rect];
	});
	const tracks = [];
	const items = [];
	for (let i = 0; i < actions.length; i += 1) {
		const action = actions[i];
		const actionPath = `${path}.do[${written(i)}]`;
		if (index === 0 && names(action, "title")) draft.titleNamed = true;
		try {
			const result = runAction(draft, action, i, actionPath);
			for (const body of result.tracks) tracks.push({
				...body,
				beat: index,
				action: i
			});
			items.push({
				natural: result.natural,
				...action.at === void 0 ? {} : { at: action.at },
				...action.with === void 0 ? {} : { with: action.with },
				...action.dur === void 0 ? {} : { dur: action.dur },
				...action.speed === void 0 ? {} : { speed: action.speed }
			});
		} catch (error) {
			if (error instanceof BeatError) return {
				ok: false,
				path: error.path === "" ? actionPath : error.path,
				message: error.message,
				beatId: id
			};
			return {
				ok: false,
				path: actionPath,
				message: error instanceof Error ? error.message : String(error),
				beatId: id
			};
		}
	}
	let sayMs;
	let cues;
	let schedule;
	const timing = narrationTiming(narration);
	if (pinned !== void 0 && pinned.actions.length === actions.length) {
		sayMs = pinned.sayMs;
		cues = { ...pinned.cues };
		schedule = {
			actions: pinned.actions,
			ms: pinned.ms
		};
	} else {
		sayMs = timing.sayMs;
		cues = timing.cues;
		schedule = scheduleBeat(items, cues, sayMs, spec.pause);
	}
	if (schedule.ms > LIMITS.beatMs) return {
		ok: false,
		path,
		message: `beat lasts ${(schedule.ms / 1e3).toFixed(1)} s; split it (at most ${LIMITS.beatMs / 1e3} s)`,
		beatId: id
	};
	if (scene.endMs + schedule.ms > LIMITS.sceneMs) return {
		ok: false,
		path,
		message: "the scene is longer than 30 minutes; start a new scene",
		beatId: id
	};
	const warnings = [.../* @__PURE__ */ new Set([
		...parsed.warnings,
		...cueWarnings,
		...draft.warnings
	])].map((w) => `${id} ${w}`);
	const then = resolveThen(spec.then, narration);
	if (spec.then === "wait" && typeof then === "object") warnings.unshift(`${id} shown as an open question; use check with choices instead of wait for questions`);
	const resolved = {
		id,
		ms: schedule.ms,
		sayMs,
		cues,
		actions: schedule.actions.map(([s, e]) => [s, e]),
		boxes: draft.boxes,
		...Object.keys(draft.moves).length > 0 ? { moves: draft.moves } : {},
		...draft.camera[0] !== FULL_CAMERA[0] || draft.camera[2] !== FULL_CAMERA[2] || draft.camera[1] !== 0 ? { camera: draft.camera } : {},
		...warnings.length > 0 ? { warnings } : {}
	};
	const beat = {
		id,
		index,
		spec,
		resolved,
		narration,
		then,
		...spec.chapter === void 0 ? {} : { chapter: spec.chapter },
		created: draft.created
	};
	const next = {
		...scene,
		cursors: draft.cursors,
		live: draft.live,
		generations: draft.generations,
		elements: draft.elements,
		geo: draft.geo,
		beats: [...scene.beats, beat],
		tracks: [...scene.tracks, ...tracks],
		prior: [...scene.prior, current],
		...draft.titleGone === null ? {} : { initial: {
			...scene.initial,
			kept: scene.initial.kept.filter((k) => k !== draft.titleGone)
		} },
		camera: draft.camera,
		params: draft.params,
		pointer: draft.pointer,
		panels: draft.panels,
		auto: draft.auto,
		endMs: scene.endMs + schedule.ms,
		recomputed: scene.recomputed
	};
	const notes = draft.notes.map((n) => `${id} ${n}`);
	return {
		ok: true,
		state: { scenes: [...lecture.scenes.slice(0, -1), next] },
		resolved,
		beat,
		warnings,
		...notes.length > 0 ? { notes } : {}
	};
}

//#endregion
//#region ../lecture-engine/src/engine/call.ts
/** Incremental driver of one call (the live tap and execute share it). */
var LiveCall = class {
	#base;
	#state;
	#options;
	#pinned;
	#compiled;
	#started = false;
	#newScene = false;
	#replaceFrom;
	#accepted = [];
	#warnings = [];
	#notes = [];
	#rejection;
	#total = 0;
	constructor(base, options, pinned, compiled = pinned !== void 0) {
		this.#base = base;
		this.#state = base;
		this.#options = options;
		this.#pinned = pinned;
		this.#compiled = compiled;
	}
	get state() {
		return this.#state;
	}
	get rejected() {
		return this.#rejection !== void 0;
	}
	get accepted() {
		return this.#accepted;
	}
	/**
	* Apply the call header. Must run before the first beat.
	* @returns a rejection when the header is invalid.
	*/
	begin(scene, replaceFrom) {
		if (this.#started) return null;
		this.#started = true;
		if (scene !== void 0) {
			const parsed = parseScene(scene, "scene", this.#compiled);
			if ("issue" in parsed) return this.#reject({
				beat: -1,
				path: parsed.issue.path,
				message: parsed.issue.message
			});
			if (this.#state.scenes.length >= LIMITS.scenes) return this.#reject({
				beat: -1,
				path: "scene",
				message: `a lecture has at most ${LIMITS.scenes} scenes`
			});
			this.#state = startScene(this.#state, parsed.scene, this.#pinned?.engine, this.#options.math);
			this.#newScene = true;
			if (replaceFrom !== void 0) this.#warnings.push("replaceFrom ignored: a new scene starts clean");
			return null;
		}
		const last = this.#state.scenes[this.#state.scenes.length - 1];
		if (last === void 0 || last.legacy === true) {
			this.#state = startScene(this.#state, { title: "Lecture" }, this.#pinned?.engine, this.#options.math);
			this.#newScene = true;
			this.#warnings.push("no scene given; started scene \"Lecture\"");
		}
		if (replaceFrom !== void 0) {
			if (typeof replaceFrom !== "string") return this.#reject({
				beat: -1,
				path: "replaceFrom",
				message: "replaceFrom is a beat id"
			});
			const truncated = truncateScene(this.#state, replaceFrom);
			if (truncated === null) {
				const ids = this.#state.scenes[this.#state.scenes.length - 1]?.beats.map((b) => b.id) ?? [];
				this.#warnings.push(`replaceFrom "${replaceFrom}" is not in the current scene (beats: ${ids.join(", ") || "none"}); nothing was replaced`);
			} else {
				this.#state = truncated;
				this.#replaceFrom = replaceFrom;
			}
		}
		return null;
	}
	/** Accept the next beat. After a rejection every later beat is refused. */
	beat(value) {
		if (!this.#started) this.begin(void 0, void 0);
		const index = this.#total;
		this.#total += 1;
		if (this.#rejection !== void 0) return {
			ok: false,
			path: `beats[${index}]`,
			message: "not applied after an earlier rejection"
		};
		if (index >= LIMITS.beatsPerCall) {
			const message = `at most ${LIMITS.beatsPerCall} beats per call`;
			this.#reject({
				beat: index,
				path: "beats",
				message
			});
			return {
				ok: false,
				path: `beats[${index}]`,
				message
			};
		}
		const pinned = this.#pinned !== void 0 && index < this.#pinned.accepted ? this.#pinned.beats[index] : void 0;
		const outcome = acceptBeat(this.#state, value, `beats[${index}]`, this.#options, pinned, this.#compiled);
		if (!outcome.ok) {
			this.#reject({
				beat: index,
				...outcome.beatId === void 0 ? {} : { beatId: outcome.beatId },
				path: outcome.path,
				message: outcome.message
			});
			return outcome;
		}
		this.#state = outcome.state;
		this.#accepted.push(outcome.resolved);
		this.#warnings.push(...outcome.warnings);
		this.#notes.push(...outcome.notes ?? []);
		return outcome;
	}
	#reject(rejection) {
		this.#rejection ??= rejection;
		return rejection;
	}
	/** A trailing note-only code beat decorates this call's last shot. No new action, timing or element is created. */
	annotateLast(note) {
		const scene = this.#state.scenes.at(-1);
		const last = scene?.beats.at(-1);
		if (!this.#compiled || !this.#accepted.length || !scene || !last?.spec.say || !last.spec.code || last.spec.code.note) return void 0;
		const beat = {
			...last,
			spec: {
				...last.spec,
				code: {
					...last.spec.code,
					note
				}
			}
		};
		this.#state = { scenes: [...this.#state.scenes.slice(0, -1), {
			...scene,
			beats: [...scene.beats.slice(0, -1), beat]
		}] };
		return {
			ok: true,
			state: this.#state,
			beat,
			resolved: beat.resolved,
			warnings: []
		};
	}
	/**
	* Refuse the whole call before any beat, for example when the arguments are not an object.
	* @returns the outcome of a call without effect.
	*/
	refuse(path, message, total = 0) {
		this.#reject({
			beat: -1,
			path,
			message
		});
		return this.finish(total);
	}
	/**
	* Close the call: totals, visible elements and the meta to pin in the tool result. A call that accepted no beat has
	* no effect, whatever its meta claims: its new scene and its `replaceFrom` truncation are dropped, so the state is
	* the base state.
	*/
	finish(total) {
		const empty = this.#accepted.length === 0;
		const state = empty ? this.#base : this.#state;
		const newScene = !empty && this.#newScene;
		const replaceFrom = empty ? void 0 : this.#replaceFrom;
		const scene = state.scenes[state.scenes.length - 1];
		const meta = {
			v: 1,
			engine: this.#pinned?.engine ?? ENGINE_ID,
			timing: 1,
			scene: scene?.id ?? "s0",
			newScene,
			...replaceFrom === void 0 ? {} : { replaceFrom },
			accepted: this.#accepted.length,
			beats: this.#accepted
		};
		return {
			state,
			accepted: this.#accepted.length,
			total: total ?? this.#total,
			sceneId: scene?.id ?? null,
			sceneTitle: scene?.spec.title ?? "",
			newScene,
			durationMs: scene?.endMs ?? 0,
			beatIds: this.#accepted.map((b) => b.id),
			visible: scene === void 0 ? [] : [...scene.live.keys()].filter((id) => !id.startsWith("_")),
			unnamed: scene === void 0 ? 0 : [...scene.live.values()].filter((el) => el.id.startsWith("_") && el.model.role === "content").length,
			warnings: this.#warnings,
			...this.#notes.length > 0 ? { notes: this.#notes } : {},
			...this.#rejection === void 0 ? {} : { rejection: this.#rejection },
			meta
		};
	}
};
/** Byte length of the serialized arguments (UTF-8). */
function argsBytes(args) {
	return new TextEncoder().encode(JSON.stringify(args) ?? "").length;
}
/**
* Accept a complete call.
* @param pinned - meta of a committed call to replay (layout and timing are taken from it).
*/
function acceptCall(state, args, options, pinned) {
	const call = new LiveCall(state, options, pinned);
	if (args === null || typeof args !== "object" || Array.isArray(args)) return call.refuse("arguments", "arguments must be an object with \"beats\"");
	const record = args;
	if (pinned === void 0 && argsBytes(args) > LIMITS.argsBytes) return call.refuse("arguments", `arguments exceed ${LIMITS.argsBytes / 1024} KB; send fewer beats per call`);
	const beats = Array.isArray(record.beats) ? record.beats : null;
	if (beats === null || beats.length === 0) return call.refuse("beats", "beats must be a non-empty array");
	if (beats.length > LIMITS.beatsPerCall) return call.refuse("beats", `at most ${LIMITS.beatsPerCall} beats per call`, beats.length);
	if (call.begin(record.scene, record.replaceFrom) !== null) return call.finish(beats.length);
	const limit = pinned === void 0 ? beats.length : Math.min(beats.length, pinned.accepted);
	for (let i = 0; i < limit; i += 1) if (!call.beat(beats[i]).ok) break;
	return call.finish(beats.length);
}
const seconds = (ms) => `${(ms / 1e3).toFixed(1)} s`;
/**
* Warnings that say the same of several elements, said once: "b3 segS, segL: size sets only …". A warning of the form
* "<beat> <element>: <message>" joins the first one with its message; any other stays as it is.
*/
function grouped(warnings) {
	const out = [];
	const groups = /* @__PURE__ */ new Map();
	for (const warning of warnings) {
		const m = /^(\S+) ([^:]+): (.+)$/su.exec(warning);
		if (m === null) {
			out.push(warning);
			continue;
		}
		const [, beat, subject, message] = m;
		const group = groups.get(message);
		if (group === void 0) {
			groups.set(message, {
				at: out.length,
				subjects: [[beat, subject]]
			});
			out.push(warning);
			continue;
		}
		group.subjects.push([beat, subject]);
		const who = group.subjects.every(([b]) => b === group.subjects[0][0]) ? `${beat} ${group.subjects.map(([, s]) => s).join(", ")}` : group.subjects.map(([b, s]) => `${b} ${s}`).join(", ");
		out[group.at] = `${who}: ${message}`;
	}
	return out;
}
/**
* Model-visible result text (compact; meta stays out of the model's view). A rejection says how to go on, because the
* next call depends on it: accepted beats stay, so the rest continues without a header; a call that kept nothing is
* sent again whole, header included. It also says that the format needs no looking up, because models that meet a
* refusal otherwise search the disk for the plugin's source, which costs the student minutes.
* @param header - the call's header field: `scene` on the board, `part` in a code lecture.
*/
function renderCallResult(outcome, header = "scene") {
	const lines = [];
	const name = `${header.charAt(0).toUpperCase()}${header.slice(1)} ${outcome.sceneId ?? "-"}`;
	const title = outcome.sceneTitle === "" ? "" : ` "${outcome.sceneTitle}"`;
	const range = outcome.beatIds.length === 0 ? "no beats" : outcome.beatIds.length === 1 ? outcome.beatIds[0] : `${outcome.beatIds[0]}-${outcome.beatIds[outcome.beatIds.length - 1]}`;
	if (outcome.rejection === void 0) lines.push(`${name}${title}: accepted ${range} of ${outcome.total} (${seconds(outcome.durationMs)}).`);
	else {
		const r = outcome.rejection;
		lines.push(`${name}${title}: accepted ${outcome.accepted === 0 ? "nothing" : range} of ${outcome.total}.`);
		const where = r.beat < 0 ? r.path : `${r.beatId ?? `beats[${r.beat}]`} rejected: ${r.path.replace(/^beats\[\d+\]\.?/u, "") || "beat"}`;
		lines.push(`${`${where}${r.beat < 0 ? ":" : ""} ${r.message}.`.replace(/([.?!])\.$/u, "$1")} ${FORMAT_COMPLETE}`);
		if (outcome.accepted === 0) lines.push(`Nothing of this call was applied: send the whole call again, corrected, with its ${header} if it had one.`);
		else if (outcome.total > r.beat + 1) lines.push(`Not applied: beats ${r.beat + 2}-${outcome.total}. Send the rejected beat and the rest again in a new call, corrected and without ${header}, so they continue this ${header}.`);
		else lines.push(`Send it again in a new call, corrected and without ${header}, so it continues this ${header}.`);
	}
	const visible = outcome.visible;
	const unnamed = outcome.unnamed === 0 ? "" : `; ${outcome.unnamed} more without an id, which cannot be targeted`;
	lines.push(`Visible at end: ${visible.length === 0 ? "nothing named" : visible.join(", ")} (${visible.length})${unnamed}.`);
	if (outcome.notes !== void 0 && outcome.notes.length > 0) lines.push(`Notes: ${outcome.notes.join("; ")}.`);
	if (outcome.warnings.length > 0) lines.push(`Warnings: ${grouped(outcome.warnings).join("; ")}.`);
	return lines.join("\n");
}

//#endregion
//#region ../lecture-engine/src/code/schema.ts
/** Model input: the envelope and each beat are checked separately so a bad line cannot discard a good prefix. */
const text = z.string().trim().min(1).max(300);
const title = text.max(LIMITS.titleChars);
const headerSchema = z.strictObject({
	part: z.strictObject({
		kind: z.enum([
			"overview",
			"change",
			"effect"
		]),
		title,
		before: text.optional(),
		after: text.optional(),
		why: z.strictObject({
			quote: z.string().trim().min(1).max(2e3),
			seq: z.int().nonnegative()
		}).optional()
	}).optional(),
	plan: z.array(title).max(LIMITS.scenes).optional(),
	effects: z.array(z.strictObject({
		at: z.string().max(4112).regex(/^.+:[1-9]\d{0,8}$/u, "use path:line, for example src/lib.ts:21"),
		name: text.max(200).optional(),
		verdict: z.enum(["check", "ok"]),
		text
	})).max(50).optional(),
	replaceFrom: z.string().regex(ID_PATTERN).optional()
}).superRefine(({ part, plan, effects }, ctx) => {
	const issue = (key, message) => ctx.addIssue({
		code: "custom",
		path: [key],
		message
	});
	if (part?.kind === "overview") {
		if (!part.before || !part.after) issue("part", "give before and after in the user’s terms");
		if (!plan?.length) issue("plan", "list the change titles in teaching order");
	} else if (plan) issue("plan", "only an overview has a plan");
	if (effects && part?.kind !== "effect") issue("effects", "list affected places with part.kind \"effect\"");
});
const sketch = elementSchema.pick({
	id: true,
	text: true,
	math: true,
	shape: true,
	points: true,
	r: true,
	label: true,
	pos: true,
	anchor: true,
	w: true,
	h: true,
	color: true,
	font: true,
	size: true,
	stroke: true,
	fill: true,
	dash: true,
	align: true
}).refine((el) => !!(el.pos || el.points), "place a sketch element with pos or points in 480×320").refine((el) => [...el.points ?? [], ...el.pos ? [el.pos] : []].every(([x, y]) => x >= 0 && x <= 480 && y >= 0 && y <= 320), "sketch coordinates must fit 480×320");
const codeBeatSchema = z.strictObject({
	...beatSchema.pick({
		id: true,
		say: true,
		pause: true
	}).shape,
	then: z.strictObject({ check: checkSchema }).optional(),
	code: z.string().trim().min(1).max(4120).optional(),
	look: text.optional(),
	note: text.max(80).optional(),
	state: z.enum([
		"old",
		"diff",
		"new"
	]).optional(),
	show: z.enum([
		"before",
		"after",
		"plan"
	]).optional(),
	draw: z.array(sketch).max(9).optional()
});
/** Ranges refer to the new side, or the original numbers of a deleted file. */
function parseCodeRef(value) {
	const hunk = /^(h\d{1,4})(?::(\d{1,9})(?:-(\d{1,9}))?)?$/u.exec(value);
	const match = hunk ?? /^(.+):(\d{1,9})(?:-(\d{1,9}))?$/u.exec(value);
	if (!match && /^[^\r\n\0:]+$/u.test(value)) return { path: value };
	if (!match) return "name a hunk or a path and line range, e.g. h3, h3:39-44 or src/x.ts:10-30";
	const ref = hunk ? { hunk: match[1] } : { path: match[1] };
	if (!match[2]) return ref;
	const from = Number(match[2]), to = Number(match[3] ?? from);
	if (!from || to < from) return "give positive line numbers in reading order";
	return {
		...ref,
		from,
		to
	};
}
function parseLook(value) {
	const match = /^(old|L)([1-9]\d{0,8})(?:\s*-\s*(old|L)?([1-9]\d{0,8}))?(?:\s+`(.+)`)?$/u.exec(value);
	if (!match || match[3] && match[3] !== match[1]) return "use L42, L40-L43, old36 or L42 `name`";
	const from = Number(match[2]), to = Number(match[4] ?? from);
	if (to < from || to !== from && match[5]) return "give lines in reading order; name text on a single line only";
	return {
		side: match[1] === "old" ? "old" : "new",
		from,
		to,
		...match[5] ? { text: match[5] } : {}
	};
}
function resolveLook(look, slice) {
	const { side, from, to, text } = look;
	const rows = slice.rows.filter((r) => r[side] !== void 0);
	const first = rows.find((r) => r[side] === from);
	if (!first || !rows.some((r) => r[side] === to)) {
		const range = rows.length ? `${rows[0][side]}–${rows.at(-1)[side]}` : "none";
		return `choose a ${side} line in ${slice.path} (available: ${range}), or change code; use old for removals`;
	}
	if (!text) return {
		side,
		from,
		to
	};
	const start = first.text.indexOf(text);
	if (start < 0) return `line ${from} does not contain ${JSON.stringify(text)}; copy the exact substring or use the line number alone`;
	return {
		side,
		from,
		to,
		cols: [start, start + text.length]
	};
}

//#endregion
//#region ../lecture-engine/src/code/call.ts
/** The live tap and execute run the same compiler. Only the checked, compiled prefix becomes a pin. */
function partScene(state, header) {
	const { part, reason, plan, effects } = header;
	if (!part) return void 0;
	const code = {
		kind: part.kind,
		...part.kind === "change" ? { n: state.scenes.filter((s) => s.spec.code?.kind === "change").length + 1 } : {},
		...part.before ? { before: part.before } : {},
		...part.after ? { after: part.after } : {},
		...reason ? { reason } : {},
		...plan ? { plan } : {},
		...effects ? { effects } : {}
	};
	return {
		title: part.title,
		code
	};
}
function overview(scene, beat, actions) {
	const code = scene.spec.code;
	const show = beat.show ?? (scene.beats.length === 0 ? "before" : scene.beats.length === 1 ? "after" : "plan");
	const size = [
		44,
		40,
		36,
		32,
		28
	].find((size) => [code.before, code.after].every((text) => typeset(text, {
		size,
		maxWidth: 594,
		font: "hand",
		align: "start",
		color: "chalk",
		math: textMathProvider
	}).height <= 270)) ?? 28;
	for (const key of ["before", "after"]) {
		if (key === "after" && show === "before") break;
		if (scene.live.has(key)) continue;
		const x = key === "before" ? 88 : 906;
		if (key === "after") actions.push({
			op: "draw",
			el: {
				shape: "arrow",
				points: [[704, 277], [844, 277]],
				color: "chalk"
			}
		});
		actions.push({
			op: "write",
			el: {
				text: key === "before" ? "以前" : "现在",
				color: key === "before" ? "pink" : "green",
				size: 40,
				pos: [x, 132]
			},
			dur: 350
		}, {
			op: "write",
			el: {
				id: key,
				text: code[key],
				pos: [x, 200],
				w: 594,
				h: 270,
				size
			},
			dur: 780
		});
	}
	if (show === "plan" && code.plan?.length && !scene.live.has("plan")) {
		const plan = code.plan.length > 12 ? [...code.plan.slice(0, 11), "…"] : code.plan;
		const columns = plan.length > 6 ? 2 : 1;
		const rows = Math.ceil(plan.length / columns);
		const pitch = Math.min(96, 366 / rows);
		plan.forEach((text, i) => {
			const x = 88 + 744 * Math.floor(i / rows), y = 492 + pitch * (i % rows);
			actions.push({
				op: "write",
				el: {
					id: i ? `plan${i + 1}` : "plan",
					text: `${i + 1}`,
					color: "yellow",
					size: 42,
					pos: [x, y]
				},
				dur: 100
			}, {
				op: "write",
				el: {
					text,
					size: rows > 4 ? 32 : 40,
					pos: [x + 68, y],
					w: columns === 1 ? 1360 : 630,
					h: pitch - 8
				},
				dur: 450
			});
		});
	}
}
/** A long reference is legal: pin only the window around the requested rows, never a whole large file. */
function windowOf(source, look) {
	const rows = source.rows;
	if (rows.length <= 120) return source;
	const target = look ? rows.findIndex((row) => row[look.side] === look.from) : rows.findIndex((row) => row.kind !== "context");
	const start = Math.min(rows.length - 120, Math.max(0, target - 24));
	return {
		...source,
		rows: rows.slice(start, start + 120)
	};
}
function draw(scene, actions, beat, sheet, look, change) {
	const old = [...scene.live.keys()].filter((id) => id.startsWith("sketch"));
	if (change || beat.draw) {
		const targets = change && scene.live.has("sheet") ? ["sheet", ...old] : old;
		if (targets.length) actions.push({
			op: "erase",
			targets,
			dur: 290
		});
	}
	if (change) actions.push({
		op: "show",
		el: {
			id: "sheet",
			sheet
		}
	});
	if (!beat.draw) return !change && old.length > 0;
	const index = look ? sheet.rows.findIndex((row) => row[look.side] === look.from) : -1;
	const bottom = index >= 0 && index < Math.min(9, sheet.rows.length * .5);
	const shift = ([x, y]) => [1080 + x, (bottom ? 510 : 150) + y];
	for (const [i, el] of beat.draw.entries()) actions.push({
		op: el.shape ? "draw" : "write",
		el: {
			...el,
			id: `sketch${bottom ? "B" : "T"}${i}`,
			size: el.size ?? 30,
			...el.pos ? { pos: shift(el.pos) } : {},
			...el.points ? { points: el.points.map(shift) } : {}
		}
	});
	return !!beat.draw.length;
}
/** A large same-size replacement is normally N removed rows then N added rows. Keep matching offsets together. */
function replacement(all, look) {
	const rows = all.rows;
	const index = rows.findIndex((row) => row[look.side] === look.from);
	if (index === -1 || rows[index].kind === "context") return void 0;
	let start = index, end = index + 1;
	while (start && rows[start - 1].kind !== "context") start--;
	while (end < rows.length && rows[end].kind !== "context") end++;
	const count = (end - start) / 2;
	if (!Number.isInteger(count) || count <= 60) return void 0;
	const middle = start + count;
	if (!rows.slice(start, middle).every((r) => r.kind === "remove") || !rows.slice(middle, end).every((r) => r.kind === "add")) return void 0;
	const focus = index - (look.side === "old" ? start : middle);
	const length = Math.min(60, Math.max(7, look.to - look.from + 1));
	const offset = Math.max(0, Math.min(focus - 3, count - length));
	return {
		...all,
		rows: [...rows.slice(start + offset, start + offset + length), ...rows.slice(middle + offset, middle + offset + length)]
	};
}
/** Keep one scrollable sheet for multiple ranges of a hunk. A short file can serve the same purpose for path ranges. */
function context(source, slice, effect, look) {
	const all = source.slice(slice.hunk && !effect ? { hunk: slice.hunk } : { path: slice.path });
	if (typeof all === "string" || all.file !== slice.file || !all.rows.length) return slice;
	if (look && all.rows.length > 120) {
		const paired = replacement(all, look);
		if (paired) return paired;
	}
	if (!effect) return all.rows.length <= 120 ? all : slice;
	if (slice.rows.length > 2 || !look) return slice;
	const i = all.rows.findIndex((row) => row[look.side] === look.from);
	return i < 0 ? slice : {
		...slice,
		rows: all.rows.slice(Math.max(0, i - 3), i + 4)
	};
}
/** A spoken review need not be about any one caller. Only an explicit code reference selects a sheet. */
function recap(state, beat, actions) {
	const scene = state.scenes.at(-1);
	const effects = scene.spec.code.effects?.slice(0, 5) ?? [];
	const changes = state.scenes.filter((s) => s.spec.code?.kind === "change").slice(-6);
	const outgoing = [...scene.live.keys()].filter((id) => id === "sheet" || id.startsWith("sketch"));
	if (outgoing.length) actions.push({
		op: "erase",
		targets: outgoing,
		dur: 280
	});
	if (effects.length && !scene.live.has("effect0")) {
		const pitch = Math.min(145, 515 / effects.length);
		for (const [i, effect] of effects.entries()) {
			const y = 153 + pitch * i, id = `effect${i}`;
			const place = `${effect.path.split(/[/\\]/u).at(-1)}:${effect.line}${effect.name ? ` ${effect.name}` : ""}`;
			const size = effects.length > 3 ? 32 : 36;
			actions.push({
				op: "write",
				el: {
					id,
					text: place,
					pos: [76, y + 2],
					font: "mono",
					w: 520,
					h: pitch - 10,
					size: 28
				},
				dur: 330
			}, {
				op: "write",
				el: {
					id: `${id}Tag`,
					text: effect.verdict === "check" ? "要确认" : "不用改",
					color: effect.verdict === "check" ? "orange" : "dim",
					pos: [625, y],
					size
				},
				dur: 175
			}, {
				op: "write",
				el: {
					id: `${id}Text`,
					text: effect.text,
					pos: [770, y],
					w: 760,
					h: pitch - 12,
					size
				},
				dur: 440
			});
		}
	} else if (!effects.length && !scene.live.has("recap0")) changes.forEach(({ spec }, i) => {
		const y = 158 + i * 65;
		actions.push({
			op: "draw",
			el: {
				id: `recap${i}Tick`,
				shape: "polyline",
				points: [
					[90, y + 26],
					[103, y + 40],
					[130, y + 9]
				],
				color: "green"
			},
			dur: 125
		}, {
			op: "write",
			el: {
				id: `recap${i}`,
				text: spec.title,
				pos: [160, y],
				size: 38,
				w: 1320,
				h: 60
			},
			dur: 350
		});
	});
	const text = parseNarration(beat.say).text || beat.note;
	if (!text) return;
	if (!effects.length && !scene.live.has("impact")) {
		actions.push({
			op: "write",
			el: {
				id: "impact",
				text,
				pos: [90, 184 + changes.length * 65],
				w: 1400,
				h: 112,
				size: 42
			},
			dur: 680
		});
		return;
	}
	if (scene.live.has("conclusion")) actions.push({
		op: "erase",
		targets: ["conclusion"],
		dur: 180
	});
	if (!beat.note && /(?:没有|无需|不用|不需要|不牵动|不涉及|无)(?:其他|其它|别的|更多|任何)|no (?:other|further) (?:callers|changes|files|references)/iu.test(text) && !/(?:但|不过|疑问|留意|注意|需要确认|风险|缺|然而|\bbut\b|\bhowever\b)/iu.test(text)) return;
	actions.push({
		op: "write",
		el: {
			id: "conclusion",
			text,
			color: "yellow",
			pos: [90, 689],
			w: 1400,
			h: 148,
			size: 36
		},
		dur: 680
	}, {
		op: "mark",
		as: "underline",
		target: "conclusion",
		color: "yellow"
	});
}
function compile(lecture, beat, source, path, ref) {
	const scene = lecture.scenes.at(-1);
	const { code, title } = scene.spec;
	const { show, look, note, state, draw: sketch, code: _ref, ...common } = beat;
	const actions = [];
	const spec = {
		...common,
		do: actions
	};
	const error = (key, message) => ({
		path: `${path}.${key}`,
		message
	});
	if (!scene.beats.length) {
		if (code.n) actions.push({
			op: "write",
			el: {
				id: "number",
				text: String(code.n),
				pos: [72, 35],
				color: "yellow",
				size: 54
			},
			dur: 120
		});
		actions.push({
			op: "write",
			el: {
				id: "title",
				text: title,
				pos: [code.n ? 152 : 72, 35],
				size: 52,
				w: 1360,
				h: 94
			},
			dur: 560
		});
	}
	if (code.kind === "overview") {
		if (sketch) return error("draw", "use draw in a change part");
		overview(scene, beat, actions);
		return spec;
	}
	if (show) return error("show", "use show only in the overview");
	if (code.kind === "effect") {
		if (!ref) {
			recap(lecture, beat, actions);
			return spec;
		}
		const list = [...scene.live.keys()].filter((id) => /^(?:effect|recap|impact|conclusion)/u.test(id));
		if (list.length) actions.push({
			op: "erase",
			targets: list,
			dur: 280
		});
	}
	const previous = scene.live.get("sheet")?.model.sheet?.sheet;
	const parsed = look ? parseLook(look) : void 0;
	if (typeof parsed === "string") return error("look", parsed);
	if (!ref && previous?.hunk && previous.rows.length === 120 && parsed && !previous.rows.some((r) => r[parsed.side] === parsed.from)) ref = { hunk: previous.hunk };
	if (typeof ref === "string") return error("code", ref);
	const sourceRows = ref ? source.slice(ref) : previous;
	if (typeof sourceRows === "string") return error("code", sourceRows);
	if (!sourceRows) {
		if (look || state || sketch || code.kind === "change" && !beat.say) return error("code", "name the code first, for example code:\"h1\"");
		if (note) actions.push({
			op: "write",
			el: {
				text: note,
				pos: [100, 250],
				size: 44,
				color: "yellow"
			}
		});
		return spec;
	}
	const target = parsed ? resolveLook(parsed, sourceRows) : void 0;
	if (typeof target === "string") return error("look", target);
	const sheet = windowOf(ref && ref.from ? context(source, sourceRows, code.kind === "effect", target) : target && sourceRows.rows.length > 120 ? replacement(sourceRows, target) ?? sourceRows : sourceRows, target);
	const side = sheet.rows.some((r) => r.new !== void 0) ? "new" : "old";
	const numbers = sheet.rows.flatMap((row) => row[side] ?? []);
	if (!numbers.length) return error("code", "this range has no rows; choose a hunk or a different range");
	const changed = !previous || sheet.file !== previous.file || sheet.hunk !== previous.hunk || sheet.rows.length !== previous.rows.length || sheet.rows.some((r, i) => r.old !== previous.rows[i].old || r.new !== previous.rows[i].new);
	const previousShot = scene.beats.at(-1)?.spec.code;
	const requested = state ?? (changed ? "diff" : previousShot?.state ?? "diff");
	let phase = requested;
	if (target && requested !== "diff" && sheet.rows.some((row) => (row[target.side] ?? -1) >= target.from && (row[target.side] ?? Infinity) <= target.to && row[requested] === void 0)) phase = "diff";
	const hasSketch = draw(scene, actions, beat, sheet, target, changed);
	const effect = target ? code.effects?.find((e) => e.file === sheet.file && e.line >= target.from && e.line <= target.to) : void 0;
	const label = effect ? `${effect.verdict === "ok" ? "不用改" : "要确认"} · ${note ?? effect.text}` : note;
	const shot = {
		file: sheet.file,
		...sheet.hunk ? { hunk: sheet.hunk } : {},
		side,
		from: numbers[0],
		to: numbers.at(-1),
		state: phase,
		...target ? { look: target } : {},
		...label ? { note: label.slice(0, 300) } : {},
		...hasSketch ? { sketch: true } : {}
	};
	return {
		...spec,
		code: shot
	};
}
/** Incremental code call. Await begin and each beat in order; no resolver is needed to replay finish().meta. */
var CodeCall = class {
	#call;
	#source;
	#scene;
	#rejection;
	#beats = [];
	#repairs = [];
	#warnings = [];
	#left = [];
	#effects = [];
	#lastLook;
	constructor(base, options, source) {
		this.#call = new LiveCall(base, options, void 0, true);
		this.#source = source;
	}
	get state() {
		return this.#call.state;
	}
	get rejected() {
		return this.#rejection !== void 0 || this.#call.rejected;
	}
	get accepted() {
		return this.#call.accepted;
	}
	/** Indexes of the sent effects that the part left out. */
	get left() {
		return this.#left;
	}
	/** The effects the part keeps, in the order they were sent. */
	get effects() {
		return this.#effects;
	}
	async begin(value) {
		const parsed = headerSchema.safeParse(normalize(value, this.#repairs));
		if (!parsed.success) return this.#rejection = {
			beat: -1,
			...firstIssue("", parsed.error)
		};
		const { replaceFrom, ...header } = parsed.data;
		if (!header.part && !this.state.scenes.at(-1)?.spec.code) return this.#rejection = {
			beat: -1,
			path: "part",
			message: "before beats add \"part\": {\"kind\":\"change\",\"title\":\"…\"}"
		};
		const checked = await this.#source.prepare(header);
		if (typeof checked === "string") return this.#rejection = {
			beat: -1,
			path: "part",
			message: checked
		};
		const left = checked.left ?? [];
		this.#left = left.map((item) => item.index);
		this.#effects = checked.effects ?? [];
		this.#warnings = left.map(({ index, reason }) => `Left out effects[${index}] ${header.effects?.[index]?.at ?? ""}: ${reason}`);
		const scene = partScene(this.state, checked);
		if (scene) this.#scene = scene;
		return this.#call.begin(scene, replaceFrom);
	}
	async beat(value) {
		const index = this.#beats.length, path = `beats[${index}]`;
		if (this.rejected) return {
			ok: false,
			path,
			message: "not applied after an earlier rejection"
		};
		const reject = (issue) => {
			this.#rejection = {
				beat: index,
				...issue
			};
			return {
				ok: false,
				...issue
			};
		};
		const parsed = codeBeatSchema.safeParse(value && typeof value === "object" && !Array.isArray(value) ? dropStray(value, CODE_BEAT_KEYS, (message) => {
			this.#repairs.push(`${path}: ${message}`);
		}) : value);
		if (!parsed.success) return reject(firstIssue(path, parsed.error));
		const scene = this.state.scenes.at(-1);
		let beat = parsed.data;
		if (beat.note && (!beat.look || beat.look === this.#lastLook) && Object.keys(beat).every((key) => key === "look" || key === "note")) {
			const amended = this.#call.annotateLast(beat.note);
			if (amended) {
				this.#repairs.push("note → previous beat");
				this.#beats[this.#beats.length - 1] = amended.beat.spec;
				return amended;
			}
		}
		if (scene.spec.code?.kind === "overview" && (beat.code || beat.look || beat.state)) {
			const { code: _code, look: _look, state: _state, ...rest } = beat;
			beat = rest;
			this.#repairs.push(`${path}: ignored overview code`);
		}
		if (beat.say && beat.say === scene.beats.at(-1)?.spec.say) {
			const { say: _say, ...rest } = beat;
			beat = rest;
			this.#repairs.push(`${path}: duplicate narration`);
		}
		let ref = beat.code ? parseCodeRef(beat.code) : void 0;
		if (ref && typeof ref !== "string" && ref.path && ref.from === void 0) {
			ref = this.#source.match?.(ref.path) ?? "use a hunk like h1 or include a path and line range, such as src/x.ts:10-30";
			if (typeof ref !== "string") this.#repairs.push(`${path}: bare path → hunk`);
		}
		if (ref && typeof ref !== "string") await this.#source.need(ref);
		const compiled = compile(this.state, beat, this.#source, path, ref);
		if ("message" in compiled) return reject(compiled);
		if (beat.state && compiled.code && beat.state !== compiled.code.state) this.#repairs.push(`${path}: hidden line → diff`);
		const outcome = this.#call.beat(compiled);
		if (outcome.ok) {
			this.#lastLook = beat.look;
			this.#beats.push(outcome.beat.spec);
		}
		return outcome;
	}
	finish(total) {
		const result = this.#call.finish(total ?? this.#beats.length + Number(this.#rejection !== void 0 && this.#rejection.beat >= 0));
		const compiled = {
			...this.#scene && result.newScene ? { scene: this.#scene } : {},
			...result.meta.replaceFrom ? { replaceFrom: result.meta.replaceFrom } : {},
			beats: this.#beats
		};
		return {
			...result,
			warnings: [...this.#warnings, ...result.warnings],
			...this.#rejection ? { rejection: this.#rejection } : {},
			meta: {
				...result.meta,
				compiled,
				...this.#repairs.length ? { repairs: this.#repairs } : {}
			}
		};
	}
};
const CODE_BEAT_KEYS = new Set(Object.keys(codeBeatSchema.shape));
function normalize(args, repairs, complete = false) {
	if (!args || typeof args !== "object" || Array.isArray(args)) return args;
	const normalized = { ...args };
	const part = normalized["part"];
	if (part && typeof part === "object" && !Array.isArray(part)) {
		const header = { ...part };
		for (const key of [
			"plan",
			"effects",
			"beats"
		]) if (key in header && !(key in normalized)) {
			normalized[key] = header[key];
			delete header[key];
			repairs.push(`part.${key} → ${key}`);
		}
		normalized["part"] = header;
		if (complete && header["kind"] === "effect" && normalized["beats"] === void 0 && Array.isArray(normalized["effects"])) {
			normalized["beats"] = normalized["effects"].map((effect) => ({
				say: effect?.text,
				code: effect?.at,
				look: `L${String(effect?.at).split(":").at(-1)}`
			}));
			repairs.push("effects → beats");
		}
	}
	return normalized;
}
/** Execute a complete model call, keeping the same accepted prefix as a live stream. */
async function acceptCodeCall(state, args, options, source) {
	const refuse = (message) => new LiveCall(state, options).refuse("arguments", message);
	if (!args || typeof args !== "object" || Array.isArray(args)) return refuse("give an object with beats");
	if (argsBytes(args) > LIMITS.argsBytes) return refuse("send fewer beats per call (48 KB limit)");
	const repairs = [];
	const { beats, ...header } = normalize(args, repairs, true);
	if (!Array.isArray(beats) || !beats.length || beats.length > LIMITS.beatsPerCall) return refuse(`give 1–${LIMITS.beatsPerCall} beats at the top level: {"part":{"kind":"change","title":"…"},"beats":[{"code":"h1","say":"…"}]}`);
	const call = new CodeCall(state, options, source);
	let total = beats.length;
	const generated = repairs.includes("effects → beats");
	let kept = 0;
	if (!await call.begin(header)) for (const [i, beat] of beats.entries()) {
		if (generated && call.left.includes(i)) {
			total--;
			continue;
		}
		const place = generated ? call.effects[kept++] : void 0;
		const count = call.accepted.length;
		if (!(await call.beat(place ? {
			...beat,
			code: `${place.path}:${place.line}`
		} : beat)).ok) break;
		if (count === call.accepted.length) total--;
	}
	const result = call.finish(total);
	return repairs.length ? {
		...result,
		meta: {
			...result.meta,
			repairs: [...repairs, ...result.meta.repairs ?? []]
		}
	} : result;
}

//#endregion
//#region ../lecture-engine/src/engine/state.ts
const EMPTY_LECTURE = { scenes: [] };
/** Freeze a scene state into the model that timing, frames and renderers use. */
function sceneModel(scene) {
	return {
		id: scene.id,
		index: scene.index,
		title: scene.spec.title,
		spec: scene.spec,
		elements: scene.elements,
		beats: scene.beats,
		tracks: scene.tracks,
		initial: scene.initial,
		...scene.legacy === true ? { legacy: true } : {},
		...scene.era.endsFocus ? { endsFocus: true } : {},
		...scene.recomputed ? { recomputed: true } : {}
	};
}

//#endregion
//#region ../lecture-engine/src/engine/timeline.ts
/** Canonical timing of a beat from its resolution. */
function canonicalTiming(beat) {
	const words = narrationTiming(beat.narration).words;
	return {
		beat: beat.id,
		source: "canonical",
		sayMs: beat.resolved.sayMs,
		cues: beat.resolved.cues,
		words,
		actions: beat.resolved.actions,
		ms: beat.resolved.ms
	};
}
const holds = (beat) => beat.then === "wait" || typeof beat.then === "object";
/** Lay a scene out in time with optional per-beat overrides. */
function timeScene(model, overrides) {
	const timings = model.beats.map((b) => overrides?.get(b.id) ?? canonicalTiming(b));
	const beatStart = [];
	let t = 0;
	for (const timing of timings) {
		beatStart.push(t);
		t += timing.ms;
	}
	const tracks = model.tracks.map((spec) => {
		const timing = timings[spec.beat];
		const [as, ae] = timing.actions[spec.action] ?? [0, 0];
		const base = beatStart[spec.beat];
		const beatEnd = base + timing.ms;
		const start = Math.min(beatEnd, base + as + (spec.rel?.[0] ?? 0));
		const end = Math.min(beatEnd, spec.rel?.[1] === null || spec.rel?.[1] === void 0 ? base + ae : base + as + spec.rel[1]);
		return {
			...spec,
			start,
			end: Math.max(start, end)
		};
	});
	tracks.sort((a, b) => a.start - b.start || a.beat - b.beat || a.action - b.action);
	const byKey = /* @__PURE__ */ new Map();
	const add = (key, track) => {
		const list = byKey.get(key);
		if (list === void 0) byKey.set(key, [track]);
		else list.push(track);
	};
	for (const track of tracks) switch (track.kind) {
		case "reveal":
		case "move":
		case "trace":
			add(track.key, track);
			break;
		case "morph":
			add(track.key, track);
			add(track.next, track);
			break;
		case "erase": for (const key of track.keys) add(key, track);
	}
	const stops = model.beats.flatMap((b, i) => holds(b) ? [{
		beat: i,
		at: beatStart[i] + timings[i].ms
	}] : []);
	return {
		model,
		timings,
		beatStart,
		duration: t,
		tracks,
		byKey,
		stops
	};
}
/** Beat index at a time (the last beat that started at or before t). */
function beatAt(timed, t) {
	let lo = 0;
	let hi = timed.beatStart.length - 1;
	if (hi < 0) return -1;
	while (lo < hi) {
		const mid = lo + hi + 1 >> 1;
		if (timed.beatStart[mid] <= t) lo = mid;
		else hi = mid - 1;
	}
	return lo;
}
/**
* Resolve an address to a time: "b4" (end of beat 4), "b4:start", "b4:2" (cue 2), "b4:50%", "end", or a beat id.
* @returns null for unknown beats or cues.
*/
function resolveAddress(timed, address) {
	const a = address.trim();
	if (a === "end") return timed.duration;
	if (a === "start") return 0;
	const m = /^([A-Za-z][\w-]*)(?::(start|end|\d+%|[\w-]+))?$/u.exec(a);
	if (m === null) return null;
	const index = timed.model.beats.findIndex((b) => b.id === m[1]);
	if (index < 0) return null;
	const start = timed.beatStart[index];
	const timing = timed.timings[index];
	const sub = m[2];
	if (sub === void 0 || sub === "end") return start + timing.ms;
	if (sub === "start") return start;
	if (sub.endsWith("%")) return start + timing.ms * Math.min(100, Number(sub.slice(0, -1))) / 100;
	const cue = cueTime(timing.cues, sub);
	return cue === void 0 ? null : start + cue;
}

//#endregion
//#region ../lecture-engine/src/engine/display.ts
const flatCache = /* @__PURE__ */ new Map();
/** Flattened path with a bounded cache (glyph and stroke paths repeat every frame). */
function flatOf(d) {
	let flat = flatCache.get(d);
	if (flat === void 0) {
		flat = flatten(parsePath(d));
		if (flatCache.size > 4e3) flatCache.delete(flatCache.keys().next().value);
		flatCache.set(d, flat);
	}
	return flat;
}
const weight = (ink) => Math.max(1, ink.ms);
/** Where the chalk is while revealing an element (element-local), or null. */
function revealFront(model, r) {
	const inks = model.inks;
	if (inks.length === 0) return null;
	const total = inks.reduce((s, i) => s + weight(i), 0);
	let pos = Math.min(1, Math.max(0, r)) * total;
	for (const ink of inks) {
		const w = weight(ink);
		if (pos > w && ink !== inks[inks.length - 1]) {
			pos -= w;
			continue;
		}
		const f = Math.min(1, pos / w);
		switch (ink.t) {
			case "glyphs": {
				const run = ink.run;
				const n = run.glyphs.length;
				if (n === 0) return [run.x, run.y];
				const exact = f * n;
				const i = Math.min(n - 1, Math.floor(exact));
				const g = run.glyphs[i];
				const within = exact - i;
				const top = g.v !== void 0 ? g.v[0] + g.v[1] * .5 : -.3 * run.size;
				return [run.x + g.x + g.w * within, run.y + top];
			}
			case "stroke": {
				const p = pointAtLength(flatOf(ink.d), f * ink.length);
				return [p.x, p.y];
			}
			case "fill": {
				const b = pathBounds(parsePath(ink.d));
				return [b[0] + b[2] / 2, b[1] + b[3] / 2];
			}
			default: return [ink.rect[0] + ink.rect[2] * f, ink.rect[1] + ink.rect[3] / 2];
		}
	}
	return null;
}

//#endregion
//#region ../lecture-engine/src/engine/frame.ts
const easeInOut = (p) => p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const progress = (t, track) => track.end <= track.start ? t >= track.start ? 1 : 0 : clamp01((t - track.start) / (track.end - track.start));
const REDUCED_FADE = 150;
const POINTER_HOLD = 3e3;
const POINTER_FADE = 400;
const REST_AFTER_WRITE = 700;
/** Value of each scene parameter at time t. */
function paramsAt(timed, t, motion = "full") {
	const params = { ...timed.model.initial.params };
	for (const track of timed.tracks) {
		if (track.start > t) break;
		if (track.kind !== "param") continue;
		const p = motion === "reduced" ? t >= track.start ? 1 : 0 : easeInOut(progress(t, track));
		params[track.name] = track.from + (track.to - track.from) * p;
	}
	return params;
}
/** Camera rect at time t. */
function cameraAt(timed, t, motion = "full") {
	let camera = timed.model.initial.camera;
	for (const track of timed.tracks) {
		if (track.start > t) break;
		if (track.kind !== "camera") continue;
		const p = motion === "reduced" ? 1 : easeInOut(progress(t, track));
		camera = p >= 1 ? track.to : lerpRect(camera, track.to, p);
	}
	return camera;
}
/** Fade of a focus that ends by itself, ms before the end of its beat or scene. */
const FOCUS_RELEASE_MS = 300;
/**
* When a focus that began at `since` ends by itself: at the end of the first beat from then on that asks a question
* or waits, else at the end of the scene, so the question, the finished board and its note show all of the board.
*/
function focusRelease(timed, since) {
	for (let i = 0; i < timed.timings.length; i += 1) {
		const end = timed.beatStart[i] + timed.timings[i].ms;
		if (end <= since) continue;
		const then = timed.model.beats[i]?.then;
		if (then === "wait" || typeof then === "object" && then !== null) return end;
	}
	return timed.duration;
}
function focusAt(timed, t, motion) {
	let keys = null;
	let amount = 0;
	let since = 0;
	let previous = null;
	for (const track of timed.tracks) {
		if (track.start > t) break;
		if (track.kind !== "focus") continue;
		previous = keys;
		const p = motion === "reduced" ? 1 : progress(t, track);
		if (track.keys === null) {
			keys = previous;
			amount = 1 - p;
			if (p >= 1) {
				keys = null;
				amount = 0;
			}
		} else {
			keys = new Set(track.keys);
			amount = p;
			since = track.start;
		}
	}
	if (keys === null || timed.model.endsFocus !== true) return {
		keys,
		amount,
		since
	};
	const left = focusRelease(timed, since) - t;
	if (left <= 1) return {
		keys: null,
		amount: 0,
		since
	};
	return {
		keys,
		amount: left < FOCUS_RELEASE_MS && motion !== "reduced" ? amount * left / FOCUS_RELEASE_MS : amount,
		since
	};
}
function pointerAt(timed, t, motion, front) {
	let writing = null;
	let lastEnded = null;
	let point = null;
	let pointFrom = null;
	let pointPos = null;
	for (const track of timed.tracks) {
		if (track.start > t) break;
		if (track.kind === "reveal" && track.mode !== "fade" && track.end - track.start >= 120) {
			if (t < track.end) {
				if (writing === null || track.start >= writing.start) writing = track;
			} else if (lastEnded === null || track.end >= lastEnded.end) lastEnded = track;
		} else if (track.kind === "pointer") {
			pointFrom = pointPos;
			point = track;
			pointPos = t >= track.end || motion === "reduced" ? track.to : track.to === null ? pointFrom : (() => {
				const from = pointFrom ?? track.to;
				const p = easeInOut(progress(t, track));
				return [from[0] + (track.to[0] - from[0]) * p, from[1] + (track.to[1] - from[1]) * p];
			})();
		}
	}
	if (motion === "reduced") {
		if (point !== null && pointPos !== null && t - point.end < POINTER_HOLD) return {
			at: pointPos,
			tap: 0,
			alpha: 1,
			writing: false
		};
		return null;
	}
	if (writing !== null && (point === null || writing.start >= point.start)) {
		const at = front(writing, progress(t, writing));
		if (at !== null) return {
			at,
			tap: 0,
			alpha: 1,
			writing: true
		};
	}
	if (point !== null && pointPos !== null && (lastEnded === null || point.start >= lastEnded.start || writing !== null)) {
		const since = t - point.end;
		const alpha = since <= POINTER_HOLD ? 1 : clamp01(1 - (since - POINTER_HOLD) / POINTER_FADE);
		const tap = point.tap && since >= 0 && since < 450 ? Math.sin(Math.PI * since / 450) : 0;
		if (alpha > 0) return {
			at: pointPos,
			tap,
			alpha,
			writing: false
		};
	}
	if (lastEnded !== null) {
		const since = t - lastEnded.end;
		if (since < 1100) {
			const at = front(lastEnded, 1);
			const alpha = since <= REST_AFTER_WRITE ? 1 : clamp01(1 - (since - REST_AFTER_WRITE) / POINTER_FADE);
			if (at !== null) return {
				at,
				tap: 0,
				alpha,
				writing: false
			};
		}
	}
	return null;
}
/** Translate+scale from an element's model box to its current box. */
function boxTransform(model, box) {
	const sx = model.box[2] === 0 ? 1 : box[2] / model.box[2];
	const sy = model.box[3] === 0 ? 1 : box[3] / model.box[3];
	return (p) => [box[0] + p[0] * sx, box[1] + p[1] * sy];
}
/**
* Sample a scene.
* @param timed - scene laid out in time.
* @param t - ms from the scene start (clamped to [0, duration]).
*/
function frameAt(timed, t, options = {}) {
	const motion = options.motion ?? "full";
	const time = Math.max(0, Math.min(timed.duration, t));
	const beat = beatAt(timed, time);
	const model = timed.model;
	const params = paramsAt(timed, time, motion);
	const camera = cameraAt(timed, time, motion);
	const focus = focusAt(timed, time, motion);
	const kept = new Set(model.initial.kept);
	const items = [];
	const boxes = /* @__PURE__ */ new Map();
	const frames = /* @__PURE__ */ new Map();
	const geo = /* @__PURE__ */ new Map();
	const solved = /* @__PURE__ */ new Map();
	const env = {
		frame: (id) => frames.get(id),
		geo: (id) => geo.get(id),
		setGeo: (id, v) => {
			geo.set(id, v);
		}
	};
	const paramTracks = timed.tracks.filter((tr) => tr.kind === "param" && tr.start <= time);
	const changed = (el) => el.rebuild !== void 0 && el.params?.some((name) => paramTracks.some((tr) => tr.kind === "param" && tr.name === name)) === true;
	const solve = (el) => {
		const cached = solved.get(el.key);
		if (cached !== void 0) return cached;
		const value = el.rebuild(params, env);
		solved.set(el.key, value);
		return value;
	};
	let eraser = null;
	for (const [key, el] of model.elements) {
		const tracks = timed.byKey.get(key) ?? [];
		let reveal = kept.has(key) ? 1 : -1;
		let erase = 0;
		let eraseFront;
		let box = el.box;
		let movedAt = -1;
		let morph;
		let settled = true;
		let visible = kept.has(key);
		let fade = 1;
		let revealStart = -1;
		for (const track of tracks) if (track.kind === "reveal") {
			if (time < track.start) continue;
			visible = true;
			revealStart = track.start;
			if (motion === "reduced") {
				fade = clamp01((time - track.start) / Math.max(1, Math.min(REDUCED_FADE, track.end - track.start)));
				reveal = 1;
				if (fade < 1) settled = false;
			} else {
				reveal = progress(time, track);
				if (reveal < 1) settled = false;
			}
		} else if (track.kind === "erase") {
			if (time < track.start) continue;
			const p = motion === "reduced" ? 1 : progress(time, track);
			if (p >= 1) {
				visible = false;
				break;
			}
			erase = p;
			settled = false;
			if (el.sheet) continue;
			eraseFront = track.sweep[0] + p * track.sweep[2];
			const y = track.sweep[1] + track.sweep[3] / 2 + Math.sin(p * Math.PI * 6) * Math.min(60, track.sweep[3] / 3);
			eraser = {
				at: [eraseFront, y],
				alpha: clamp01(Math.min(p * 8, (1 - p) * 8))
			};
		} else if (track.kind === "move") {
			if (time < track.start) continue;
			const p = motion === "reduced" ? 1 : easeInOut(progress(time, track));
			box = p >= 1 ? track.to : lerpRect(track.from, track.to, p);
			movedAt = track.start;
			if (p < 1) settled = false;
		} else if (track.kind === "morph") {
			if (track.key === key) {
				if (time < track.start) continue;
				const p = motion === "reduced" ? 1 : easeInOut(progress(time, track));
				if (p >= 1) {
					visible = false;
					break;
				}
				morph = {
					next: track.next,
					p
				};
				settled = false;
			} else if (track.next === key) {
				if (time < track.end && motion !== "reduced") {
					visible = false;
					break;
				}
				if (time >= track.start) {
					visible = true;
					reveal = 1;
				}
			}
		} else if (track.kind === "trace") {
			if (time < track.start) continue;
			const along = model.elements.get(track.along);
			if (along === void 0) continue;
			let trail = along.trail;
			if (changed(along)) try {
				trail = solve(along).trail;
			} catch (_undefinedHere) {
				continue;
			}
			if (trail === void 0 || trail.length === 0) continue;
			const p = motion === "reduced" ? 1 : progress(time, track);
			const at = pointOnTrail(trail, p, along.plotSpec?.y !== void 0);
			box = [
				at[0] - el.box[2] / 2,
				at[1] - el.box[3] / 2,
				el.box[2],
				el.box[3]
			];
			movedAt = track.start;
			if (p < 1) settled = false;
		}
		if (!visible) continue;
		if (el.kind === "axes" && el.frameMap !== void 0) {
			const sx = el.box[2] === 0 ? 1 : box[2] / el.box[2];
			const sy = el.box[3] === 0 ? 1 : box[3] / el.box[3];
			const [ax, ay, aw, ah] = el.frameMap.area;
			frames.set(el.id, {
				...el.frameMap,
				area: [
					box[0] + (ax - el.box[0]) * sx,
					box[1] + (ay - el.box[1]) * sy,
					aw * sx,
					ah * sy
				]
			});
		}
		if (el.geo !== void 0) geo.set(el.id, el.geo);
		let inks;
		let text;
		let inkRev;
		if (el.params !== void 0 && changed(el)) {
			try {
				const current = solve(el);
				inks = current.inks;
				if (movedAt < 0 || paramTracks.some((tr) => tr.kind === "param" && tr.start > movedAt && el.params.includes(tr.name))) box = current.box;
				text = current.text;
			} catch (_undefinedHere) {
				inks = [];
			}
			inkRev = el.params.map((name) => `${name}=${params[name] ?? ""}`).join(",");
			if (paramTracks.some((tr) => tr.end > time && el.params.includes(tr.name))) settled = false;
		}
		const dim = focus.keys === null || focus.keys.has(key) || revealStart >= focus.since ? 0 : focus.amount;
		if (dim > 0 && dim < 1) settled = false;
		const opacity = fade * (1 - dim * .75);
		boxes.set(key, box);
		if (el.sheet) {
			const { ink, text } = sampleSheet(el.sheet, timed, key, beat, time, motion === "reduced");
			const slide = easeInOut(erase);
			const sheet = {
				...ink,
				tx: box[0] - el.box[0] - slide * 1040,
				ty: box[1] - el.box[1],
				alpha: opacity * reveal * (1 - slide),
				settled: settled && ink.settled
			};
			items.push({
				key,
				reveal,
				erase,
				box,
				opacity,
				text,
				sheet,
				settled: sheet.settled
			});
			continue;
		}
		items.push({
			key,
			reveal: Math.max(0, reveal),
			erase,
			...eraseFront === void 0 ? {} : { eraseFront },
			box,
			opacity,
			...morph === void 0 ? {} : { morph },
			...inks === void 0 ? {} : { inks },
			...text === void 0 ? {} : { text },
			...inkRev === void 0 ? {} : { inkRev },
			settled
		});
	}
	return {
		t: time,
		beat,
		camera,
		pointer: pointerAt(timed, time, motion, (track, p) => {
			const el = model.elements.get(track.key);
			if (el === void 0) return null;
			const current = solved.get(el.key);
			const source = current === void 0 ? el : {
				...el,
				...current
			};
			const local = revealFront(source, p);
			if (local === null) return null;
			return boxTransform(source, boxes.get(track.key) ?? source.box)(local);
		}),
		eraser: motion === "reduced" ? null : eraser,
		focus: focus.keys === null ? null : [...focus.keys],
		params,
		items
	};
}
function pointOnTrail(trail, p, byX) {
	if (trail.length === 1 || p <= 0) return trail[0];
	const distance = (a, b) => byX ? Math.abs(b[0] - a[0]) : Math.hypot(b[0] - a[0], b[1] - a[1]);
	let total = 0;
	for (let i = 1; i < trail.length; i += 1) total += distance(trail[i - 1], trail[i]);
	let target = total * Math.min(1, p);
	for (let i = 1; i < trail.length; i += 1) {
		const a = trail[i - 1];
		const b = trail[i];
		const seg = distance(a, b);
		if (target <= seg || i === trail.length - 1) {
			const k = seg === 0 ? 0 : Math.min(1, target / seg);
			return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
		}
		target -= seg;
	}
	return trail[trail.length - 1];
}

//#endregion
//#region ../lecture-engine/src/engine/report.ts
const sec = (ms) => `${(ms / 1e3).toFixed(1)} s`;
const pad = (s, n) => s.padEnd(Math.max(s.length + 1, n));
function summary(model) {
	const clip = (s, n = 28) => {
		const one = s.replace(/\s+/gu, " ").trim();
		return one.length > n ? `${one.slice(0, n - 1)}…` : one;
	};
	switch (model.kind) {
		case "text":
		case "list":
		case "code":
		case "table": return `"${clip(model.text)}"`;
		case "math": return `$${clip(model.text, 32)}$`;
		case "axes": return model.inks.length === 0 ? "(hidden frame)" : clip(model.text, 40);
		default: return clip(model.text, 40);
	}
}
function related(a, b, byId) {
	const ta = a.target === void 0 ? void 0 : byId.get(a.target);
	const tb = b.target === void 0 ? void 0 : byId.get(b.target);
	if (ta?.frame !== void 0 && (ta.frame === b.id || ta.frame === b.frame)) return true;
	if (tb?.frame !== void 0 && (tb.frame === a.id || tb.frame === a.frame)) return true;
	if (a.frame !== void 0 && (a.frame === b.id || a.frame === b.frame)) return true;
	if (b.frame !== void 0 && b.frame === a.id) return true;
	if (a.target !== void 0 && (a.target === b.id || a.target === b.frame)) return true;
	if (b.target !== void 0 && (b.target === a.id || b.target === a.frame)) return true;
	if (a.members?.includes(b.id) === true || b.members?.includes(a.id) === true) return true;
	if (a.role === "annotation" && b.role === "annotation" && a.target !== void 0 && a.target === b.target) return true;
	return false;
}
function occupancy(items, models, panel) {
	const p = panelRect(panel);
	let covered = 0;
	for (let cx = 0; cx < BOARD_W / 100; cx += 1) for (let cy = 0; cy < 900 / 100; cy += 1) {
		const x = p[0] + cx * 100 + 100 / 2;
		const y = cy * 100 + 100 / 2;
		if (items.some((i) => {
			const m = models.get(i.key);
			return m !== void 0 && m.kind !== "group" && !(m.kind === "axes" && m.inks.length === 0) && x >= i.box[0] && x <= i.box[0] + i.box[2] && y >= i.box[1] && y <= i.box[1] + i.box[3];
		})) covered += 1;
	}
	return covered / (BOARD_W / 100 * (900 / 100));
}
/**
* Sample time of an inspection address: start addresses sample their instant, every other address (a beat's end, a
* cue, a percentage, the end) samples 1 ms earlier so the following beat cannot leak into the frame.
* @param address - the address as given.
* @param t - its resolved scene time.
* @returns the time to sample.
*/
function momentTime(address, t) {
	const a = address.trim();
	return a === "start" || a.endsWith(":start") || t <= 1 ? t : t - 1;
}
/**
* Inspect a scene at addresses ("b4", "b4:start", "b4:2", "b4:50%", "end").
* @param panels - panel count of the scene (for the header).
*/
function inspect(timed, at = ["end"]) {
	const model = timed.model;
	const lines = [];
	const maxPanel = Math.max(1, ...[...model.elements.values()].map((e) => e.panel));
	lines.push(`Scene ${model.id} "${model.title}" · ${model.beats.length} beats · ${sec(timed.duration)} · panels ${maxPanel}`);
	const moments = [];
	for (const address of at.slice(0, 4)) {
		const resolved = resolveAddress(timed, address);
		if (resolved === null) {
			lines.push(`${address}: unknown moment (beats: ${model.beats.map((b) => b.id).join(", ")})`);
			continue;
		}
		const t = momentTime(address, resolved);
		const frame = frameAt(timed, t);
		const items = frame.items.filter((i) => i.reveal > 0 && i.opacity > 0 && (i.sheet || (i.inks ?? model.elements.get(i.key)?.inks)?.length !== 0));
		const panel = panelOf(frame.camera);
		const beat = beatAt(timed, t);
		const where = address === "end" ? "end" : address;
		const occ = occupancy(items.filter((i) => panelOf(i.box) === panel), model.elements, panel);
		lines.push(`At ${where} (${sec(t)}${beat >= 0 ? `, in ${model.beats[beat].id}` : ""}): ${items.length} visible, occupancy ${Math.round(occ * 100)}%`);
		let overlaps = 0;
		let offBoard = 0;
		let smallest = null;
		const rows = [];
		const byId = new Map(items.flatMap((i) => {
			const m = model.elements.get(i.key);
			return m === void 0 ? [] : [[m.id, m]];
		}));
		for (const item of items) {
			const original = model.elements.get(item.key);
			if (original === void 0) continue;
			const m = item.text === void 0 ? original : {
				...original,
				text: item.text
			};
			const notes = [];
			for (const other of items) {
				if (other.key === item.key) continue;
				const o = model.elements.get(other.key);
				if (o === void 0 || o.kind === "group" || m.kind === "group" || related(m, o, byId)) continue;
				if (m.role === "member" && o.role === "member") continue;
				if (CONTAINERS.has(o.kind) && contains(other.box, item.box) || CONTAINERS.has(m.kind) && contains(item.box, other.box)) continue;
				if (isThin(m) || isThin(o)) continue;
				const r = overlapRatio(item.box, other.box);
				if (r > .04 && item.key < other.key) {
					notes.push(`overlaps ${o.id.startsWith("_") ? `${o.kind} ${summary(o)}` : o.id} ${Math.round(r * 100)}%`);
					overlaps += 1;
				}
			}
			const p = panelRect(panelOf(item.box));
			if (item.box[0] < p[0] - 1 || item.box[1] < -1 || item.box[0] + item.box[2] > p[0] + p[2] + 1 || item.box[1] + item.box[3] > 900 + 1) {
				notes.push("off-board");
				offBoard += 1;
			}
			const scale = item.inks === void 0 && m.box[3] > 0 ? item.box[3] / m.box[3] : 1;
			if (m.sheet) smallest = Math.min(smallest ?? Infinity, m.sheet.size);
			for (const ink of item.inks ?? m.inks) if (ink.t === "glyphs") smallest = Math.min(smallest ?? Infinity, ink.run.size * scale);
			if (m.id.startsWith("_") && notes.length === 0 && m.role === "annotation") continue;
			rows.push(`  ${pad(m.id.startsWith("_") ? "(no id)" : m.id, 8)}${pad(m.kind, 6)}${pad(cellRange(item.box), 8)}${summary(m)}${notes.length > 0 ? `   ${notes.join(", ")}` : ""}`);
		}
		lines.push(...rows);
		lines.push(`Issues: ${overlaps} overlap${overlaps === 1 ? "" : "s"} · smallest text ${smallest === null ? "-" : Math.round(smallest)} · off-board ${offBoard}`);
		moments.push({
			address,
			t,
			visible: items.map((i) => model.elements.get(i.key)?.id ?? i.key),
			overlaps,
			offBoard,
			smallestText: smallest,
			occupancy: occ
		});
	}
	if (at.length > 4) lines.push(`Not inspected: ${at.slice(4).join(", ")}. Ask for them in another board_inspect call.`);
	const timing = [];
	model.beats.forEach((b, i) => {
		const tm = timed.timings[i];
		const lastEnd = Math.max(0, ...tm.actions.map((a) => a[1]));
		if (lastEnd - tm.sayMs > 2e3) timing.push(`${b.id} actions end ${sec(lastEnd - tm.sayMs)} after narration (silent writing)`);
		const sayLength = b.narration.text.length;
		if (sayLength > 160) timing.push(`${b.id} say ${sayLength} chars (long)`);
		if (tm.sayMs === 0 && tm.actions.length > 0) timing.push(`${b.id} has no narration`);
	});
	const checks = model.beats.filter((b) => typeof b.then === "object").length;
	if (model.beats.length >= 8 && checks === 0) timing.push(`no check question in ${model.beats.length} beats`);
	if (timing.length > 0) lines.push(`Timing: ${timing.join(" · ")}`);
	return {
		text: lines.join("\n"),
		moments
	};
}

//#endregion
//#region ../lecture-engine/src/stream/scanner.ts
/**
* BeatStreamScanner: an O(delta) validating scanner over streamed `board_lecture` arguments. It checks the JSON grammar
* as the text arrives (matching delimiters, separators, string escapes, literals and numbers), decodes top-level keys,
* emits `scene` and `replaceFrom` when their values close and each element of `beats` as soon as it closes, parsing
* exactly that slice. Duplicate top-level keys, more beats than one call may carry, arguments over the size limit, deep
* nesting and text after the object are errors. After an error it keeps nothing and ignores further input. Memory is
* bounded by the one key, value or beat being read. Any split of the same text yields the same events.
*/
/** Bounds of the live scan. The complete call is validated again and stays the only durable source. */
const SCAN_LIMITS = Object.freeze({
	/** Nesting depth of the arguments. */
	depth: 32,
	/** UTF-8 bytes of the argument text: the size a complete call may have. */
	bytes: LIMITS.argsBytes,
	/** Distinct top-level keys (the tool has three). */
	keys: 8,
	/** Beats of one call. */
	beats: LIMITS.beatsPerCall,
	/** Characters of one number. */
	number: 64
});
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/u;
const ESCAPES = "\"\\/bfnrt";
const HEX = /^[0-9A-Fa-f]$/u;
const isNumberChar = (c) => c >= "0" && c <= "9" || c === "-" || c === "+" || c === "." || c === "e" || c === "E";
var BeatStreamScanner = class {
	#code;
	constructor(code = false) {
		this.#code = code;
	}
	#stack = [];
	#ended = false;
	#failed = false;
	#bytes = 0;
	/** Absolute offset of the current chunk's first character, and the chunk. */
	#chunkStart = 0;
	#chunk = "";
	#string = false;
	#stringIsKey = false;
	#escape = false;
	#hex = 0;
	#word = "";
	#literal = null;
	#number = false;
	#capture = null;
	#key = null;
	#keys = /* @__PURE__ */ new Set();
	/** The array at depth 2 is the value of `beats`. */
	#inBeats = false;
	#beats = 0;
	/** True once the arguments object closed or the input was malformed. */
	get done() {
		return this.#ended || this.#failed;
	}
	/** Feed the next chunk of argument text. */
	push(delta) {
		const events = [];
		if (this.#failed || delta === "") return events;
		const start = this.#chunkStart + this.#chunk.length;
		this.#chunkStart = start;
		this.#chunk = delta;
		for (let k = 0; k < delta.length; k += 1) {
			const code = delta.charCodeAt(k);
			this.#bytes += code < 128 ? 1 : code < 2048 || code >= 55296 && code <= 57343 ? 2 : 3;
			if (this.#bytes > SCAN_LIMITS.bytes) return this.#fail(events, `arguments exceed ${SCAN_LIMITS.bytes / 1024} KB; send fewer beats per call`);
			this.#step(delta[k], start + k, events);
			if (this.#failed) return events;
		}
		const capture = this.#capture;
		if (capture !== null) capture.parts.push(delta.slice(Math.max(0, capture.start - start)));
		return events;
	}
	/** End of stream: reports an error when the object did not close. */
	finish() {
		if (this.#ended || this.#failed) return [];
		return this.#fail([], "arguments ended before the object closed");
	}
	#fail(events, message) {
		this.#failed = true;
		this.#capture = null;
		this.#stack.length = 0;
		this.#keys.clear();
		this.#chunk = "";
		this.#word = "";
		events.push({
			type: "error",
			message
		});
		return events;
	}
	/** Close the open region at absolute offset `end` (exclusive) and return its text. */
	#take(end) {
		const capture = this.#capture;
		this.#capture = null;
		const from = Math.max(capture.start, this.#chunkStart) - this.#chunkStart;
		return capture.parts.join("") + this.#chunk.slice(from, end - this.#chunkStart);
	}
	#parse(text, events) {
		try {
			return JSON.parse(text);
		} catch (error) {
			this.#fail(events, error instanceof Error ? error.message : String(error));
			return;
		}
	}
	#step(c, at, events) {
		if (this.#string) {
			this.#stringChar(c, at, events);
			return;
		}
		if (this.#literal !== null) {
			if (c !== this.#literal[this.#word.length]) {
				this.#fail(events, `unexpected "${c}" in ${this.#literal}`);
				return;
			}
			this.#word += c;
			if (this.#word.length === this.#literal.length) {
				this.#literal = null;
				this.#word = "";
				this.#valueEnded(at + 1, events);
			}
			return;
		}
		if (this.#number) {
			if (isNumberChar(c)) {
				this.#word += c;
				if (this.#word.length > SCAN_LIMITS.number) this.#fail(events, "a number is too long");
				return;
			}
			if (!NUMBER.test(this.#word)) {
				this.#fail(events, `"${this.#word}" is not a number`);
				return;
			}
			this.#number = false;
			this.#word = "";
			this.#valueEnded(at, events);
			if (this.#failed) return;
		}
		if (c === " " || c === "\n" || c === "\r" || c === "	") return;
		if (this.#ended) {
			this.#fail(events, "text after the arguments object");
			return;
		}
		const top = this.#stack[this.#stack.length - 1];
		if (top === void 0) {
			if (c !== "{") {
				this.#fail(events, "arguments must be an object");
				return;
			}
			this.#stack.push({
				close: "}",
				expect: "key-or-close"
			});
			return;
		}
		switch (top.expect) {
			case "key-or-close":
			case "key":
				if (c === "}" && top.expect === "key-or-close") {
					this.#close(at, events);
					return;
				}
				if (c !== "\"") {
					this.#fail(events, `expected a key but found "${c}"`);
					return;
				}
				this.#string = true;
				this.#stringIsKey = true;
				if (this.#stack.length === 1) this.#capture = {
					kind: "key",
					start: at,
					parts: []
				};
				return;
			case "colon":
				if (c !== ":") {
					this.#fail(events, `expected ":" but found "${c}"`);
					return;
				}
				top.expect = "value";
				return;
			case "comma-or-close":
				if (c === ",") {
					top.expect = top.close === "}" ? "key" : "value";
					return;
				}
				if (c === top.close) {
					this.#close(at, events);
					return;
				}
				this.#fail(events, `expected "," or "${top.close}" but found "${c}"`);
				return;
			case "value-or-close":
			case "value":
				if (c === "]" && top.expect === "value-or-close") {
					this.#close(at, events);
					return;
				}
				this.#valueStarts(c, at, events);
				return;
		}
	}
	#stringChar(c, at, events) {
		if (this.#hex > 0) {
			if (!HEX.test(c)) {
				this.#fail(events, "invalid \\u escape");
				return;
			}
			this.#hex -= 1;
			return;
		}
		if (this.#escape) {
			this.#escape = false;
			if (c === "u") this.#hex = 4;
			else if (!ESCAPES.includes(c)) this.#fail(events, `invalid escape "\\${c}"`);
			return;
		}
		if (c === "\\") {
			this.#escape = true;
			return;
		}
		if (c === "\"") {
			this.#string = false;
			if (this.#stringIsKey) this.#keyEnded(at, events);
			else this.#valueEnded(at + 1, events);
			return;
		}
		if (c.charCodeAt(0) < 32) this.#fail(events, "a control character inside a string");
	}
	#keyEnded(at, events) {
		this.#stack[this.#stack.length - 1].expect = "colon";
		if (this.#stack.length !== 1) return;
		const key = this.#parse(this.#take(at + 1), events);
		if (this.#failed || typeof key !== "string") return;
		if (this.#keys.has(key)) {
			this.#fail(events, `duplicate key "${key.slice(0, 40)}"`);
			return;
		}
		this.#keys.add(key);
		if (this.#keys.size > SCAN_LIMITS.keys) {
			this.#fail(events, "too many keys in the arguments");
			return;
		}
		this.#key = key;
	}
	#valueStarts(c, at, events) {
		const depth = this.#stack.length;
		if (depth === 1 && this.#key === "beats" && c !== "[") {
			this.#fail(events, "beats must be an array");
			return;
		}
		if (depth === 1 && (this.#key === "scene" || this.#key === "replaceFrom" || this.#code && [
			"part",
			"plan",
			"effects"
		].includes(this.#key))) this.#capture = {
			kind: "value",
			start: at,
			parts: []
		};
		else if (depth === 2 && this.#inBeats) {
			if (this.#beats >= SCAN_LIMITS.beats) {
				this.#fail(events, `at most ${SCAN_LIMITS.beats} beats per call`);
				return;
			}
			this.#capture = {
				kind: "beat",
				start: at,
				parts: []
			};
		}
		if (c === "{" || c === "[") {
			if (depth >= SCAN_LIMITS.depth) {
				this.#fail(events, "the arguments nest too deeply");
				return;
			}
			if (depth === 1 && this.#key === "beats") this.#inBeats = true;
			this.#stack.push(c === "{" ? {
				close: "}",
				expect: "key-or-close"
			} : {
				close: "]",
				expect: "value-or-close"
			});
			return;
		}
		if (c === "\"") {
			this.#string = true;
			this.#stringIsKey = false;
			return;
		}
		if (c === "-" || c >= "0" && c <= "9") {
			this.#number = true;
			this.#word = c;
			return;
		}
		if (c === "t" || c === "f" || c === "n") {
			this.#literal = c === "t" ? "true" : c === "f" ? "false" : "null";
			this.#word = c;
			return;
		}
		this.#fail(events, `unexpected "${c}"`);
	}
	#close(at, events) {
		this.#stack.pop();
		if (this.#stack.length === 0) {
			this.#ended = true;
			this.#keys.clear();
			events.push({ type: "end" });
			return;
		}
		if (this.#stack.length === 1) this.#inBeats = false;
		this.#valueEnded(at + 1, events);
	}
	/** A value ended at absolute offset `end` (exclusive) inside the container now on top. */
	#valueEnded(end, events) {
		this.#stack[this.#stack.length - 1].expect = "comma-or-close";
		const capture = this.#capture;
		if (capture === null) return;
		const depth = this.#stack.length;
		if (capture.kind === "value" && depth === 1) {
			const key = this.#key;
			const value = this.#parse(this.#take(end), events);
			if (!this.#failed) events.push({
				type: key,
				value
			});
		} else if (capture.kind === "beat" && depth === 2 && this.#inBeats) {
			const value = this.#parse(this.#take(end), events);
			if (!this.#failed) events.push({
				type: "beat",
				index: this.#beats,
				value
			});
			this.#beats += 1;
		}
	}
};

//#endregion
//#region ../lecture-engine/src/projection/meta.ts
/** Shape check for pinned tool-result meta read back from a Topic log (a file boundary: validate field by field). */
const rect = z.tuple([
	z.number(),
	z.number(),
	z.number(),
	z.number()
]);
const resolvedBeat = z.object({
	id: z.string().min(1).max(40),
	ms: z.number().nonnegative(),
	sayMs: z.number().nonnegative(),
	cues: z.record(z.string(), z.number()),
	actions: z.array(z.tuple([z.number(), z.number()])),
	boxes: z.record(z.string(), rect),
	moves: z.record(z.string(), rect).optional(),
	camera: rect.optional(),
	warnings: z.array(z.string()).optional()
});
const metaSchema = z.object({
	v: z.literal(1),
	engine: z.string().min(1).max(80),
	timing: z.literal(1),
	scene: z.string().min(1).max(40),
	newScene: z.boolean(),
	replaceFrom: z.string().optional(),
	accepted: z.number().int().nonnegative(),
	beats: z.array(resolvedBeat),
	compiled: compiledArgsSchema.optional(),
	repairs: z.array(z.string().max(200)).max(120).optional()
});
/** @returns the meta when it has the expected shape and is internally consistent, otherwise null. */
function checkMeta(value) {
	const parsed = metaSchema.safeParse(value);
	if (!parsed.success) return null;
	if (parsed.data.beats.length !== parsed.data.accepted) return null;
	if (parsed.data.compiled && parsed.data.compiled.beats.length !== parsed.data.accepted) return null;
	return parsed.data;
}

//#endregion
//#region ../lecture-engine/src/legacy/v4.ts
const SCALE = 900 / 680;
const X_OFFSET = (1600 - 1e3 * SCALE) / 2;
const LEGACY_SIZE = 14 * SCALE;
const BEAT_MS = 1500;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v) => typeof v === "number" && Number.isFinite(v) ? v : void 0;
function hexOf(css) {
	if (css === void 0) return null;
	const rgb = parseCssColor(css);
	if (rgb === null) return null;
	return `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("")}`;
}
/** v4 coordinates are percentages of the old canvas; clamp logged values to a sane band around it. */
const pct = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function legacyBox(e) {
	return [
		X_OFFSET + pct(e.x, -50, 150) * 10 * SCALE,
		pct(e.y, -50, 150) * 6.8 * SCALE,
		Math.max(4, pct(e.w, 0, 200) * 10 * SCALE),
		Math.max(4, pct(e.h, 0, 200) * 6.8 * SCALE)
	];
}
/**
* Source of each legacy element, so a later `update` can merge into it. Model text stays display text; keying by the
* immutable model keeps the lookup valid in every state that shares it.
*/
const SOURCES = /* @__PURE__ */ new WeakMap();
function fontSizeOf(value) {
	if (value === void 0) return LEGACY_SIZE;
	const m = /^([\d.]+)(px|em|rem|%)$/u.exec(value);
	if (m === null) return LEGACY_SIZE;
	const n = Number(m[1]);
	const px = m[2] === "px" ? n : m[2] === "%" ? 14 * n / 100 : 14 * n;
	return Math.max(8, Math.min(120, px * SCALE));
}
function markdownToText(md) {
	return md.replace(/\r/gu, "").split("\n").filter((line) => !/^\s*\|[\s:|-]+\|\s*$/u.test(line)).map((line) => line.replace(/^\s*\|(.*)\|\s*$/u, (_row, cells) => cells.split("|").map((cell) => cell.trim()).join("  ·  ")).replace(/^#{1,6}\s+(.+)$/u, (_line, title) => `**${title.replaceAll("**", "").trim()}**`).replace(/^\s*[-*+]\s+/u, "• ").replace(/`([^`]*)`/gu, "$1").replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")).join("\n");
}
function markdownTable(md) {
	return md.split(/\r?\n/u).filter((l) => l.trim().startsWith("|") && !/^\|[\s:|-]+\|$/u.test(l.trim())).map((l) => l.trim().replace(/^\||\|$/gu, "").split("|").map((c) => c.trim()));
}
function recolor(inks, color) {
	if (color === null) return [...inks];
	return inks.map((ink) => ink.t === "glyphs" ? {
		...ink,
		run: {
			...ink.run,
			color
		}
	} : ink.t === "stroke" && ink.color === "chalk" ? {
		...ink,
		color
	} : ink);
}
/** Relative luminance of a color (WCAG 2). */
function luminance(color) {
	const [r, g, b] = (parseCssColor(color) ?? [
		0,
		0,
		0
	]).map((c) => {
		const v = c / 255;
		return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
	});
	return .2126 * r + .7152 * g + .0722 * b;
}
const BOARD_LUMINANCE = luminance(CHALK_THEME.background);
/** Text colors of the old light canvas that would vanish on today's dark board. */
const vanishes = (color) => (luminance(color) + .05) / (BOARD_LUMINANCE + .05) < 2.2;
/** @param onPicture - the element stands on a drawing, which brings its own background. */
function buildLegacy(e, options, onPicture) {
	const box = legacyBox(e);
	const size = fontSizeOf(e.fontSize);
	const math = options.math ?? textMathProvider;
	const style = {
		font: "print",
		size,
		color: "chalk",
		align: "start"
	};
	const own = hexOf(e.color);
	const color = own !== null && !onPicture && vanishes(own) ? null : own;
	try {
		switch (e.kind) {
			case "text":
			case "markdown": {
				const built = textSizer(e.kind === "markdown" ? markdownToText(e.content) : e.content.replace(/\$/gu, "\\$"), style, math, box[2]).build(box[2], box[3]);
				return {
					built: {
						...built,
						inks: recolor(built.inks, color)
					},
					kind: "text"
				};
			}
			case "math": {
				const tex = e.content.trim().replace(/^\$\$?([\s\S]+?)\$\$?$/u, "$1");
				const built = mathSizer(math.layout(tex, true), tex, {
					...style,
					size: size * 1.2
				}).build(box[2], box[3]);
				return {
					built: {
						...built,
						inks: recolor(built.inks, color)
					},
					kind: "math"
				};
			}
			case "table": {
				const rows = markdownTable(e.content);
				if (rows.length === 0) break;
				return {
					built: tableSizer(rows, true, style, math).build(box[2], box[3]),
					kind: "table"
				};
			}
			case "svg": return {
				built: svgSizer(parseSvg(e.content), true, "chalk", {}).build(box[2], box[3]),
				kind: "svg"
			};
			case "image": return {
				built: {
					inks: [{
						t: "image",
						asset: e.content,
						rect: [
							0,
							0,
							box[2],
							box[3]
						],
						ms: 0
					}],
					parts: {},
					text: "image",
					revealMs: 0
				},
				kind: "image"
			};
		}
	} catch (error) {
		if (!(error instanceof Error)) throw error;
	}
	if (e.kind === "code") return {
		built: codeSizer(e.content, "", style).build(box[2], box[3]),
		kind: "code"
	};
	return {
		built: placeholderBuilt(e.kind === "html" ? "HTML preview" : `${e.kind} (earlier board)`, box[2], box[3]),
		kind: e.kind === "html" ? "svg" : "text"
	};
}
function emptyLegacyScene(lecture) {
	const spec = {
		title: "Board (earlier version)",
		layout: "full"
	};
	const { regions, main } = sceneRegions(spec, 16);
	const camera = [
		0,
		0,
		1600,
		900
	];
	return {
		id: `s${lecture.scenes.length + 1}`,
		index: lecture.scenes.length + 1,
		spec,
		regions,
		main,
		cursors: /* @__PURE__ */ new Map(),
		live: /* @__PURE__ */ new Map(),
		generations: /* @__PURE__ */ new Map(),
		elements: /* @__PURE__ */ new Map(),
		geo: /* @__PURE__ */ new Map(),
		beats: [],
		tracks: [],
		prior: [],
		camera,
		params: {},
		pointer: null,
		panels: 1,
		auto: 0,
		endMs: 0,
		initial: {
			camera,
			params: {},
			kept: []
		},
		recomputed: false,
		legacy: true,
		era: eraOf("lecture-engine@0.0.0")
	};
}
/** Append one successful v4 batch to the lecture as a beat of the trailing legacy scene. */
function appendLegacyBatch(lecture, call, options) {
	const args = isObj(call.args) ? call.args : {};
	const ops = Array.isArray(args["ops"]) ? args["ops"] : [];
	const last = lecture.scenes[lecture.scenes.length - 1];
	const scene = last?.legacy === true ? last : emptyLegacyScene(lecture);
	const base = last?.legacy === true ? lecture.scenes.slice(0, -1) : lecture.scenes;
	const live = new Map(scene.live);
	const elements = new Map(scene.elements);
	const generations = new Map(scene.generations);
	const tracks = [];
	const created = [];
	const beatIndex = scene.beats.length;
	const actions = [];
	const boxes = {};
	const eraseKeys = (ids, action) => {
		const gone = ids.map((id) => live.get(id)).filter((e) => e !== void 0);
		if (gone.length === 0) return;
		for (const e of gone) live.delete(e.id);
		tracks.push({
			kind: "erase",
			keys: gone.map((e) => e.key),
			sweep: unionAll(gone.map((e) => e.box)),
			beat: beatIndex,
			action
		});
	};
	const state = /* @__PURE__ */ new Map();
	for (const [id, el] of live) {
		const source = SOURCES.get(el.model);
		if (source !== void 0) state.set(id, source);
	}
	ops.forEach((raw, action) => {
		actions.push([0, 0]);
		if (!isObj(raw)) return;
		const op = raw["op"];
		if (op === "clear") {
			eraseKeys([...live.keys()], action);
			return;
		}
		if (op === "remove" && typeof raw["id"] === "string") {
			eraseKeys([raw["id"]], action);
			return;
		}
		if (op === "clear_region") {
			const region = legacyBox({
				id: "",
				kind: "",
				content: "",
				x: num(raw["x"]) ?? 0,
				y: num(raw["y"]) ?? 0,
				w: num(raw["w"]) ?? 0,
				h: num(raw["h"]) ?? 0
			});
			eraseKeys([...live.values()].filter((e) => intersection(e.box, region) !== null).map((e) => e.id), action);
			return;
		}
		if (op === "focus") {
			const id = raw["id"];
			const key = typeof id === "string" ? live.get(id)?.key : void 0;
			tracks.push({
				kind: "focus",
				keys: key === void 0 ? null : [key],
				beat: beatIndex,
				action
			});
			return;
		}
		if (op !== "set" && op !== "update") return;
		const id = raw["id"];
		if (typeof id !== "string") return;
		const previous = state.get(id);
		const style = isObj(raw["style"]) ? raw["style"] : {};
		const merged = op === "set" ? {
			id,
			kind: String(raw["kind"] ?? "text"),
			content: String(raw["content"] ?? ""),
			x: num(raw["x"]) ?? 0,
			y: num(raw["y"]) ?? 0,
			w: num(raw["w"]) ?? 10,
			h: num(raw["h"]) ?? 10,
			...typeof style["color"] === "string" ? { color: style["color"] } : {},
			...typeof style["fontSize"] === "string" ? { fontSize: style["fontSize"] } : {}
		} : previous === void 0 ? {
			id,
			kind: "text",
			content: "",
			x: 0,
			y: 0,
			w: 10,
			h: 10
		} : {
			...previous,
			...typeof raw["content"] === "string" ? { content: raw["content"] } : {},
			...num(raw["x"]) === void 0 ? {} : { x: num(raw["x"]) },
			...num(raw["y"]) === void 0 ? {} : { y: num(raw["y"]) },
			...num(raw["w"]) === void 0 ? {} : { w: num(raw["w"]) },
			...num(raw["h"]) === void 0 ? {} : { h: num(raw["h"]) },
			...typeof style["color"] === "string" ? { color: style["color"] } : {},
			...typeof style["fontSize"] === "string" ? { fontSize: style["fontSize"] } : {}
		};
		if (op === "update" && previous === void 0) return;
		if (live.has(id)) eraseKeys([id], action);
		const generation = (generations.get(id) ?? -1) + 1;
		generations.set(id, generation);
		const key = `${id}:${generation}`;
		const box = roundRect(legacyBox(merged));
		const { built, kind } = buildLegacy(merged, options, [...live.values()].some((el) => (el.model.kind === "svg" || el.model.kind === "image") && intersection(el.box, box) !== null));
		const model = {
			key,
			id,
			kind,
			role: "content",
			box,
			panel: 1,
			inks: built.inks,
			reveal: "fade",
			color: "chalk",
			text: built.text,
			parts: built.parts,
			...built.minSize === void 0 ? {} : { minSize: built.minSize }
		};
		SOURCES.set(model, merged);
		elements.set(key, model);
		live.set(id, {
			id,
			key,
			box,
			model
		});
		state.set(id, merged);
		created.push(key);
		boxes[id] = box;
		tracks.push({
			kind: "reveal",
			key,
			mode: "fade",
			beat: beatIndex,
			action
		});
	});
	const id = `b${beatIndex + 1}`;
	const beat = {
		id,
		index: beatIndex,
		spec: { id },
		resolved: {
			id,
			ms: BEAT_MS,
			sayMs: 0,
			cues: {},
			actions,
			boxes
		},
		narration: {
			text: "",
			cues: [],
			sentences: []
		},
		then: "go",
		created
	};
	const next = {
		...scene,
		live,
		elements,
		generations,
		beats: [...scene.beats, beat],
		tracks: [...scene.tracks, ...tracks],
		prior: [...scene.prior, scene],
		endMs: scene.endMs + BEAT_MS
	};
	return { scenes: [...base, next] };
}

//#endregion
//#region ../lecture-engine/src/projection/fold.ts
/** Equal rectangles, or both absent. */
function sameRect(a, b) {
	if (a === void 0 || b === void 0) return a === b;
	return a.length === b.length && a.every((value, i) => value === b[i]);
}
/** The same keys with equal rectangles. */
function sameRects(a, b) {
	const left = a ?? {};
	const right = b ?? {};
	const keys = Object.keys(left);
	return keys.length === Object.keys(right).length && keys.every((key) => Object.hasOwn(right, key) && sameRect(left[key], right[key]));
}
/**
* Whether a pinned replay used the pin as recorded: the same scene, header and beats, every box and move taken from
* the pin rather than computed, the pinned camera, cues that are the narration's own, and action timing that fits each
* beat. Anything else means the pin does not belong to these arguments, or this engine cannot reproduce it.
* @param outcome - the replay with `meta` pinned.
* @param meta - the pin from the log.
* @returns true when the replay honored the pin.
*/
function honors(outcome, meta) {
	const replay = outcome.meta;
	if (outcome.accepted !== meta.accepted || replay.newScene !== meta.newScene || replay.scene !== meta.scene) return false;
	if ((replay.replaceFrom ?? null) !== (meta.replaceFrom ?? null)) return false;
	const scene = outcome.state.scenes[outcome.state.scenes.length - 1];
	const models = scene === void 0 ? [] : scene.beats.slice(scene.beats.length - outcome.accepted);
	return meta.beats.every((pin, i) => {
		const got = replay.beats[i];
		const model = models[i];
		if (got === void 0 || model === void 0 || got.id !== pin.id || pin.sayMs > pin.ms) return false;
		if (got.actions.length !== pin.actions.length || !pin.actions.every(([start, end]) => start >= 0 && start <= end && end <= pin.ms)) return false;
		const cues = model.narration.cues;
		if (cues.length !== Object.keys(pin.cues).length) return false;
		if (!cues.every((cue) => Object.hasOwn(pin.cues, cue.name) && pin.cues[cue.name] >= 0 && pin.cues[cue.name] <= pin.sayMs)) return false;
		return got.ms === pin.ms && got.sayMs === pin.sayMs && sameRects(got.boxes, pin.boxes) && sameRects(got.moves, pin.moves) && sameRect(got.camera, pin.camera);
	});
}
var LectureProjection = class {
	#state = EMPTY_LECTURE;
	#options;
	#calls = 0;
	#recomputed = 0;
	#models = /* @__PURE__ */ new Map();
	constructor(options) {
		this.#options = options;
	}
	get state() {
		return this.#state;
	}
	/** Fold one committed call (its result was not an error). */
	apply(record) {
		this.#calls += 1;
		const meta = checkMeta(record.meta);
		const args = meta?.compiled ?? record.args;
		let outcome = null;
		if (meta !== null) {
			const replayed = acceptCall(this.#state, args, this.#options, meta);
			if (honors(replayed, meta)) outcome = replayed;
		}
		const recomputed = outcome === null;
		if (outcome === null) outcome = acceptCall(this.#state, args, this.#options, meta === null ? void 0 : {
			...meta,
			beats: []
		});
		if (recomputed) {
			this.#recomputed += 1;
			const scenes = outcome.state.scenes;
			const last = scenes[scenes.length - 1];
			if (last !== void 0 && !last.recomputed) outcome = {
				...outcome,
				state: { scenes: [...scenes.slice(0, -1), {
					...last,
					recomputed: true
				}] }
			};
		}
		this.#state = outcome.state;
		this.#models.clear();
		return {
			callId: record.callId,
			outcome,
			recomputed
		};
	}
	/** Fold one successful legacy `blackboard_apply` batch into a read-only legacy scene. */
	applyLegacy(call) {
		this.#state = appendLegacyBatch(this.#state, call, this.#options);
		this.#models.clear();
	}
	/** Scene models for timing, frames and rendering (cached until the next fold). */
	scenes() {
		return this.#state.scenes.map((scene) => {
			const key = `${scene.id}:${scene.beats.length}:${scene.tracks.length}`;
			let model = this.#models.get(key);
			if (model === void 0) {
				model = sceneModel(scene);
				this.#models.set(key, model);
			}
			return model;
		});
	}
	snapshot() {
		return {
			scenes: this.scenes(),
			calls: this.#calls,
			recomputed: this.#recomputed
		};
	}
};

//#endregion
export { parseInspectArgs as A, pathToD as C, BOARD_LECTURE_DESCRIPTION as D, BOARD_INSPECT_DESCRIPTION as E, LECTURE_PROMPT_SECTION as O, pathBounds as S, transformPath as T, apply as _, timeScene as a, parsePath as b, acceptCodeCall as c, renderCallResult as d, plainMath as f, IDENTITY as g, cssToToken as h, inspect as i, parseBeat as k, LiveCall as l, mathTextFace as m, checkMeta as n, sceneModel as o, textMathProvider as p, BeatStreamScanner as r, CodeCall as s, LectureProjection as t, acceptCall as u, arcSegs as v, scale as w, parseTransform as x, multiply as y };
