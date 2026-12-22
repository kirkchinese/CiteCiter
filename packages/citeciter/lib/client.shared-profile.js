window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-profile.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

//#region src/shared/profile.ts
const PROFILE_BYTES = 4096;
const SUBJECT_BYTES = 8192;
const profileName = zod.z.string().min(1).max(64).regex(/^[^<>:"/\\|?*\u0000-\u001f]+$/u).refine((name) => name === name.trim() && !/^\.|\.$|^(?:con|aux|nul|prn|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name));
const entry = zod.z.strictObject({
	name: profileName,
	title: zod.z.string().max(160),
	id: zod.z.string().max(80),
	kind: zod.z.enum(["subject", "answers"]),
	count: zod.z.int().nonnegative(),
	updatedAt: zod.z.number().nonnegative()
});
const revision = zod.z.string().max(64);
const text = zod.z.string().max(SUBJECT_BYTES);
const file = zod.z.strictObject({ name: profileName });
const path = zod.z.string().max(1024);
const PROFILE_SCHEMAS = {
	ProfileEmpty: zod.z.strictObject({}),
	ProfileList: zod.z.strictObject({ files: zod.z.array(entry) }),
	ProfileVaults: zod.z.strictObject({ vaults: zod.z.array(path) }),
	ProfileVault: zod.z.strictObject({ folder: path }),
	ProfileFile: file,
	ProfileBody: file.extend({
		text,
		revision
	}),
	ProfileSave: file.extend({
		text: text.nullable(),
		revision
	}),
	ProfileAnswer: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		sceneId: zod.z.string().min(1).max(512),
		beatId: zod.z.string().min(1).max(512),
		question: zod.z.string().min(1).max(4096),
		answer: zod.z.string().min(1).max(4096),
		correct: zod.z.boolean().optional()
	}),
	ProfileAck: zod.z.strictObject({ ok: zod.z.literal(true) })
};
const PROFILE_METHODS = {
	profileList: {
		mode: "unary",
		input: "ProfileEmpty",
		result: "ProfileList"
	},
	profileVaults: {
		mode: "unary",
		input: "ProfileEmpty",
		result: "ProfileVaults"
	},
	profileValidateVault: {
		mode: "unary",
		input: "ProfileVault",
		result: "ProfileAck"
	},
	profileRead: {
		mode: "unary",
		input: "ProfileFile",
		result: "ProfileBody"
	},
	profileSave: {
		mode: "unary",
		input: "ProfileSave",
		result: "ProfileBody"
	},
	profileAnswer: {
		mode: "unary",
		input: "ProfileAnswer",
		result: "ProfileAck"
	}
};
const POINT_STATES = [
	"knows",
	"unsure",
	"prefers"
];
function pointsOf(text) {
	const points = [];
	const lines = text.split("\n");
	for (let line = 0; line < lines.length; line++) {
		const match = /^- \[([a-f0-9]{8}|[a-f0-9]{16})\] (?:(knows|unsure|prefers): )?(.+)$/u.exec(lines[line].trimEnd());
		if (match) points.push({
			id: match[1],
			state: match[2] ?? "answers",
			text: match[3],
			line
		});
	}
	return points;
}
function editPoint(body, point, change) {
	const lines = body.split("\n");
	if (change === null) lines.splice(point.line, 1);
	else lines[point.line] = `- [${point.id}] ${change.state === "answers" ? "" : `${change.state}: `}${change.text.trim().replace(/[\r\n]+/gu, " ")}`;
	return lines.join("\n");
}
const FOCUS = [
	"engineering",
	"learning",
	"balanced"
];
function readProfile(text) {
	const body = text.replace(/\r\n?/gu, "\n");
	const header = /^---\n[\s\S]*?\n---(?:\n|$)/u.exec(body)?.[0] ?? "";
	const value = /^  focus: (\w+)$/mu.exec(header)?.[1];
	return {
		focus: FOCUS.find((entry) => entry === value),
		background: body.slice(header.length).trim()
	};
}
function markdown(name, type, body, focus, id) {
	const description = {
		profile: "Learner background and subjects",
		subject: "Learning notes",
		answers: "Pending board answers"
	}[type];
	return [
		"---",
		`name: ${JSON.stringify(name)}`,
		`description: ${description}`,
		"metadata:",
		`  type: ${type}`,
		...id ? [`  id: ${id}`] : [],
		...focus ? [`  focus: ${focus}`] : [],
		"---",
		"",
		body.trim()
	].join("\n").trimEnd() + "\n";
}

//#endregion
Object.defineProperty(exports, 'FOCUS', {
  enumerable: true,
  get: function () {
    return FOCUS;
  }
});
Object.defineProperty(exports, 'POINT_STATES', {
  enumerable: true,
  get: function () {
    return POINT_STATES;
  }
});
Object.defineProperty(exports, 'PROFILE_BYTES', {
  enumerable: true,
  get: function () {
    return PROFILE_BYTES;
  }
});
Object.defineProperty(exports, 'PROFILE_METHODS', {
  enumerable: true,
  get: function () {
    return PROFILE_METHODS;
  }
});
Object.defineProperty(exports, 'PROFILE_SCHEMAS', {
  enumerable: true,
  get: function () {
    return PROFILE_SCHEMAS;
  }
});
Object.defineProperty(exports, 'SUBJECT_BYTES', {
  enumerable: true,
  get: function () {
    return SUBJECT_BYTES;
  }
});
Object.defineProperty(exports, 'editPoint', {
  enumerable: true,
  get: function () {
    return editPoint;
  }
});
Object.defineProperty(exports, 'markdown', {
  enumerable: true,
  get: function () {
    return markdown;
  }
});
Object.defineProperty(exports, 'pointsOf', {
  enumerable: true,
  get: function () {
    return pointsOf;
  }
});
Object.defineProperty(exports, 'readProfile', {
  enumerable: true,
  get: function () {
    return readProfile;
  }
});
return module.exports; } });
