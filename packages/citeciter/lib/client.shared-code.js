window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-code.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

const count = zod.z.int().nonnegative();
const line = zod.z.int().positive();
const path = zod.z.string().min(1).max(4096);
const fileKey = zod.z.string().regex(/^f\d{1,4}$/u);
const hunkId = zod.z.string().regex(/^h\d{1,4}$/u);
const omitted = zod.z.enum([
	"binary",
	"oversized",
	"secret",
	"private",
	"link",
	"special",
	"missing",
	"protected",
	"generated",
	"unselected",
	"limit",
	"unavailable"
]);
const home = zod.z.string().min(1).max(4096).optional();
const requested = zod.z.discriminatedUnion("kind", [
	zod.z.strictObject({
		kind: zod.z.literal("turn"),
		seq: count
	}),
	zod.z.strictObject({ kind: zod.z.literal("uncommitted") }),
	zod.z.strictObject({ kind: zod.z.literal("commit") })
]);
const origin = zod.z.discriminatedUnion("kind", [
	zod.z.strictObject({
		kind: zod.z.literal("turn"),
		turn: line,
		seq: count,
		rebuilt: zod.z.literal(true).optional()
	}),
	zod.z.strictObject({ kind: zod.z.literal("uncommitted") }),
	zod.z.strictObject({
		kind: zod.z.literal("commit"),
		commit: zod.z.string().max(64),
		subject: zod.z.string().max(300)
	})
]);
const changesInput = zod.z.strictObject({
	sourceId: require_ids.sessionIdSchema,
	origin: requested
});
const changedFile = zod.z.strictObject({
	index: count,
	path,
	added: count,
	deleted: count,
	omitted: omitted.optional(),
	line: line.optional()
});
const changes = zod.z.discriminatedUnion("state", [zod.z.strictObject({
	state: zod.z.literal("ready"),
	origin,
	model: zod.z.strictObject({
		provider: zod.z.string(),
		model: zod.z.string()
	}).optional(),
	files: zod.z.array(changedFile).max(500),
	home,
	total: count,
	added: count,
	deleted: count
}), zod.z.strictObject({ state: zod.z.literal("gone") })]);
const explainResult = zod.z.discriminatedUnion("accepted", [zod.z.strictObject({
	accepted: zod.z.literal(true),
	topicId: require_ids.sessionIdSchema
}), zod.z.strictObject({
	accepted: zod.z.literal(false),
	topicId: require_ids.sessionIdSchema.optional(),
	reason: zod.z.enum([
		"gone",
		"changed",
		"nothing",
		"model-unavailable",
		"failed"
	]),
	omitted: omitted.optional()
})]);
const hunk = zod.z.strictObject({
	id: hunkId,
	old: zod.z.tuple([count, count]),
	new: zod.z.tuple([count, count])
});
const codeFile = zod.z.strictObject({
	key: fileKey,
	path,
	status: zod.z.enum([
		"added",
		"modified",
		"deleted",
		"renamed",
		"unchanged"
	]),
	from: path.optional(),
	added: count,
	deleted: count,
	lang: zod.z.string().max(40),
	body: zod.z.enum([
		"full",
		"hunks",
		"none"
	]),
	omitted: omitted.optional(),
	line: line.optional(),
	hunks: zod.z.array(hunk).max(2e3)
});
const material = zod.z.strictObject({
	id: zod.z.uuid(),
	origin,
	files: zod.z.array(codeFile).max(600),
	home,
	folders: zod.z.array(path).max(16).optional(),
	total: count,
	added: count,
	deleted: count
});
const codeRow = zod.z.strictObject({
	kind: zod.z.enum([
		"context",
		"add",
		"remove"
	]),
	old: line.optional(),
	new: line.optional(),
	text: zod.z.string().max(2e4),
	tokens: zod.z.array(count).max(8192).optional(),
	marks: zod.z.array(zod.z.tuple([count, count])).max(64).optional()
});
const fileBody = zod.z.strictObject({
	file: fileKey,
	rows: zod.z.array(codeRow).max(4e4)
});
const CODE_SCHEMAS = {
	CodeChangesInput: changesInput,
	CodeChanges: changes,
	CodeExplainInput: changesInput.extend({
		requestId: zod.z.uuid(),
		title: zod.z.string().trim().min(1).max(200).optional(),
		files: zod.z.array(count).min(1).max(500).optional(),
		rebuilt: zod.z.boolean().optional()
	}),
	CodeExplainResult: explainResult,
	CodeFileInput: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		file: fileKey
	}),
	CodeFileBody: fileBody
};
const CODE_METHODS = {
	codeChanges: {
		mode: "unary",
		input: "CodeChangesInput",
		result: "CodeChanges"
	},
	explainChanges: {
		mode: "unary",
		input: "CodeExplainInput",
		result: "CodeExplainResult"
	},
	codeFile: {
		mode: "unary",
		input: "CodeFileInput",
		result: "CodeFileBody"
	}
};
const codeMaterialSchema = material;
const codeOriginSchema = origin;
const CHANGES_CONFIRM = {
	files: 12,
	lines: 800
};
const CHANGES_LIMIT = {
	files: 40,
	lines: 1500
};
function preselect(files) {
	const open = files.filter((file) => file.omitted === void 0);
	const picked = [];
	let used = 0;
	for (const file of open) {
		const lines = file.added + file.deleted;
		if (picked.length < CHANGES_LIMIT.files && used + lines <= CHANGES_LIMIT.lines) {
			picked.push(file.index);
			used += lines;
		}
	}
	return picked.length || !open.length ? picked : [open[0].index];
}
const absolute = /^(?:[a-z]:)?\//iu;
function pathView(paths, home) {
	const tilde = (path) => home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path;
	if (!paths.length || !paths.every((path) => absolute.test(path))) return { short: (path) => absolute.test(path) ? tilde(path) : path };
	let common = paths[0].split("/").slice(0, -1);
	for (const path of paths) {
		const parts = path.split("/");
		let i = 0;
		while (i < common.length && i < parts.length - 1 && common[i] === parts[i]) i++;
		common = common.slice(0, i);
	}
	if (common.length < 2 || common.length === 2 && common[0] === "" && common[1] === "") return { short: tilde };
	const base = common.join("/");
	return {
		base: tilde(base),
		short: (path) => path.startsWith(`${base}/`) ? path.slice(base.length + 1) : tilde(path)
	};
}
const CODE_TOOL = "code_lecture";

Object.defineProperty(exports, 'CHANGES_CONFIRM', {
  enumerable: true,
  get: function () {
    return CHANGES_CONFIRM;
  }
});
Object.defineProperty(exports, 'CHANGES_LIMIT', {
  enumerable: true,
  get: function () {
    return CHANGES_LIMIT;
  }
});
Object.defineProperty(exports, 'CODE_METHODS', {
  enumerable: true,
  get: function () {
    return CODE_METHODS;
  }
});
Object.defineProperty(exports, 'CODE_SCHEMAS', {
  enumerable: true,
  get: function () {
    return CODE_SCHEMAS;
  }
});
Object.defineProperty(exports, 'CODE_TOOL', {
  enumerable: true,
  get: function () {
    return CODE_TOOL;
  }
});
Object.defineProperty(exports, 'codeMaterialSchema', {
  enumerable: true,
  get: function () {
    return codeMaterialSchema;
  }
});
Object.defineProperty(exports, 'codeOriginSchema', {
  enumerable: true,
  get: function () {
    return codeOriginSchema;
  }
});
Object.defineProperty(exports, 'codeRow', {
  enumerable: true,
  get: function () {
    return codeRow;
  }
});
Object.defineProperty(exports, 'pathView', {
  enumerable: true,
  get: function () {
    return pathView;
  }
});
Object.defineProperty(exports, 'preselect', {
  enumerable: true,
  get: function () {
    return preselect;
  }
});
return module.exports; } });
