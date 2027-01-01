window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-profile-points.js", deps: ["./client.shared-profile.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_profile = require('./client.shared-profile.js');

const POINT_STATES = [
	"knows",
	"unsure",
	"prefers"
];
function today(now = /* @__PURE__ */ new Date()) {
	return (/* @__PURE__ */ new Date(now.getTime() - now.getTimezoneOffset() * 6e4)).toISOString().slice(0, 10);
}
const stamp = / \((?:(\d{4}-\d{2}-\d{2})(?:, )?)?(stated|demonstrated|answered|missed|explained)?(?:; (knows|unsure|prefers)(?: (\d{4}-\d{2}-\d{2}))?)?\)$/u;
function pointLine(id, state, text, basis, prior) {
	const previous = prior && prior.state !== state && prior.state !== "answers" ? prior : prior?.previous;
	const history = previous ? `; ${previous.state}${previous.date ? ` ${previous.date}` : ""}` : "";
	return `- [${id}] ${state}: ${text} (${today()}, ${basis}${history})`;
}
function pointsOf(text) {
	const points = [];
	const lines = text.split("\n");
	for (let line = 0; line < lines.length; line++) {
		const match = /^- \[([a-f0-9]{8}|[a-f0-9]{16})\] (?:(knows|unsure|prefers): )?(.+)$/u.exec(lines[line].trimEnd());
		if (!match) continue;
		const point = {
			id: match[1],
			state: match[2] ?? "answers",
			text: match[3],
			line
		};
		const meta = match[2] && stamp.exec(point.text);
		if (meta && meta.index && (meta[1] || meta[2])) {
			point.text = point.text.slice(0, meta.index);
			if (meta[1]) point.date = meta[1];
			if (meta[2]) point.basis = meta[2];
			if (meta[3]) point.previous = {
				state: meta[3],
				...meta[4] && { date: meta[4] }
			};
		}
		points.push(point);
	}
	return points;
}
function editPoint(body, point, change) {
	const lines = body.split("\n");
	if (change === null) lines.splice(point.line, 1);
	else {
		const original = lines[point.line];
		const text = change.text.trim().replace(/[\r\n]+/gu, " ");
		if (change.state === point.state || change.state === "answers") {
			const start = `- [${point.id}] ${point.state === "answers" ? "" : `${point.state}: `}`.length;
			lines[point.line] = original.slice(0, start) + text + original.slice(start + point.text.length);
		} else lines[point.line] = pointLine(point.id, change.state, text, "stated", point) + (original.endsWith("\r") ? "\r" : "");
	}
	return lines.join("\n");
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

function personalNotes(text) {
	const { background } = require_profile.readProfile(text);
	const typed = new Set(pointsOf(background).filter((p) => p.state !== "answers").map((p) => p.line));
	const lines = background.split("\n");
	return {
		prose: lines.filter((_, i) => !typed.has(i)).join("\n").trim(),
		points: lines.filter((_, i) => typed.has(i)).join("\n")
	};
}
function backgroundChange(file, prose, focus) {
	const { points } = personalNotes(file.text);
	const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u.exec(file.text)?.[0];
	const body = [prose.trim(), points].filter(Boolean).join("\n\n");
	return header ? `${header.trimEnd()}\n\n${body}\n` : markdown("profile", "profile", body, focus);
}
function styleChange(file, focus) {
	const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u.exec(file.text)?.[0];
	const field = `  focus: ${focus}`;
	const changed = header && (/^  focus: .*$/mu.test(header) ? header.replace(/^  focus: .*$/mu, field) : /^metadata:\r?$/mu.test(header) ? header.replace(/^metadata:/mu, `metadata:\n${field}`) : header.replace(/\n---(\r?\n)?$/u, `\nmetadata:\n${field}\n---$1`));
	const text = changed && header ? changed + file.text.slice(header.length) : markdown("profile", "profile", file.text, focus);
	return {
		name: file.name,
		revision: file.revision,
		text
	};
}

Object.defineProperty(exports, 'POINT_STATES', {
  enumerable: true,
  get: function () {
    return POINT_STATES;
  }
});
Object.defineProperty(exports, 'backgroundChange', {
  enumerable: true,
  get: function () {
    return backgroundChange;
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
Object.defineProperty(exports, 'personalNotes', {
  enumerable: true,
  get: function () {
    return personalNotes;
  }
});
Object.defineProperty(exports, 'pointLine', {
  enumerable: true,
  get: function () {
    return pointLine;
  }
});
Object.defineProperty(exports, 'pointsOf', {
  enumerable: true,
  get: function () {
    return pointsOf;
  }
});
Object.defineProperty(exports, 'styleChange', {
  enumerable: true,
  get: function () {
    return styleChange;
  }
});
return module.exports; } });
