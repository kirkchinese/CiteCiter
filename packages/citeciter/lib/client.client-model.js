window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-model.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/model.ts
const DEFAULT_SETTINGS = Object.freeze({
	topicModel: "",
	topicPermission: "read-only",
	presets: void 0,
	boardAutoOpen: true,
	boardCaptions: true,
	boardVoice: false,
	boardCheckTimeout: 30,
	boardSpeed: 1,
	boardMotion: "full",
	teacherMarkers: false,
	residencyGraceMs: 0
});
const BOARD_SPEEDS = [
	.75,
	1,
	1.25,
	1.5
];
const PRESET_ID = /^[a-z][a-z0-9-]{0,63}$/u;
const MAX_PRESETS = 12;
function field(source, key, accept, fallback) {
	const value = source[key];
	return accept(value) ? value : fallback;
}
const isString = (value) => typeof value === "string";
const isBoolean = (value) => typeof value === "boolean";
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
function readPreset(value) {
	if (typeof value !== "object" || value === null) return void 0;
	const record = value;
	const id = record.id;
	const label = record.label;
	if (typeof id !== "string" || !PRESET_ID.test(id) || typeof label !== "string" || label.trim() === "") return void 0;
	const prompt = typeof record.prompt === "string" ? record.prompt : "";
	const delivery = record.delivery === "send" ? "send" : "draft";
	return {
		id,
		label: label.trim().slice(0, 40),
		prompt: prompt.slice(0, 2e3),
		delivery
	};
}
function readPresets(value) {
	if (!Array.isArray(value) || value.length === 0) return void 0;
	const seen = /* @__PURE__ */ new Set();
	const presets = [];
	for (const item of value) {
		const preset = readPreset(item);
		if (preset === void 0 || seen.has(preset.id)) continue;
		seen.add(preset.id);
		presets.push(preset);
		if (presets.length === MAX_PRESETS) break;
	}
	return presets.length === 0 ? void 0 : presets;
}
function readSettings(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return DEFAULT_SETTINGS;
	const source = value;
	const speed = field(source, "boardSpeed", isFiniteNumber, DEFAULT_SETTINGS.boardSpeed);
	const grace = field(source, "residencyGraceMs", isFiniteNumber, DEFAULT_SETTINGS.residencyGraceMs);
	return {
		topicModel: field(source, "topicModel", isString, DEFAULT_SETTINGS.topicModel).trim(),
		topicPermission: source.topicPermission === "inherit" ? "inherit" : "read-only",
		presets: readPresets(source.presets),
		boardAutoOpen: field(source, "boardAutoOpen", isBoolean, DEFAULT_SETTINGS.boardAutoOpen),
		boardCaptions: field(source, "boardCaptions", isBoolean, DEFAULT_SETTINGS.boardCaptions),
		boardVoice: field(source, "boardVoice", isBoolean, DEFAULT_SETTINGS.boardVoice),
		boardCheckTimeout: source.boardCheckTimeout === 0 || source.boardCheckTimeout === 15 || source.boardCheckTimeout === 60 ? source.boardCheckTimeout : DEFAULT_SETTINGS.boardCheckTimeout,
		boardSpeed: speed >= .5 && speed <= 2 ? speed : DEFAULT_SETTINGS.boardSpeed,
		boardMotion: source.boardMotion === "reduced" ? "reduced" : "full",
		teacherMarkers: field(source, "teacherMarkers", isBoolean, DEFAULT_SETTINGS.teacherMarkers),
		residencyGraceMs: grace >= 0 ? Math.round(grace) : DEFAULT_SETTINGS.residencyGraceMs
	};
}
function nextPresetId(presets) {
	const used = new Set(presets.map((preset) => preset.id));
	let index = presets.length + 1;
	while (used.has(`action-${String(index)}`)) index += 1;
	return `action-${String(index)}`;
}
function textOf(blocks) {
	if (!Array.isArray(blocks)) return void 0;
	const text = blocks.flatMap((block) => block.kind === "text" && typeof block.text === "string" ? [block.text] : []).join("");
	return text.trim() === "" ? void 0 : text;
}
function replyText(nodes, messageId) {
	for (const node of nodes) {
		if (typeof node !== "object" || node === null) continue;
		const data = node.data;
		if (typeof data !== "object" || data === null) continue;
		const record = data;
		const closing = record.closing;
		if (closing?.finalNode?.messageId === messageId) {
			const text = textOf(closing.blocks);
			if (text !== void 0) return text;
		}
		const final = record.finalNode;
		if (final?.messageId === messageId) {
			const text = textOf(final.blocks) ?? textOf(record.blocks);
			if (text !== void 0) return text;
		}
	}
}
function attributedQuote(title, text, time) {
	const pad = (value) => String(value).padStart(2, "0");
	const date = `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}`;
	return `Citer · ${title.trim().replace(/\s+/gu, " ")} · ${date}\n${text}`;
}
function messageAt(nodes, seq) {
	for (const node of nodes) {
		const entry = node;
		const data = entry.data;
		const final = data?.closing?.finalNode ?? data?.finalNode;
		if (final?.seq === seq) return final.messageId;
		if (data?.messageId !== void 0 && (data.seq ?? entry.anchorSeq) === seq) return data.messageId;
	}
}
function topicStatus(topic) {
	if (topic.attention) return "attention";
	return topic.running ? "running" : "done";
}
function isTopicSession(summary) {
	return (summary?.retainedBy.citeciter ?? 0) > 0;
}
function askRoute(session, fresh) {
	if (!session.topic) return {
		sourceId: session.sessionId,
		target: fresh ? "new" : "active"
	};
	if (session.parentId === void 0) return void 0;
	return {
		sourceId: session.parentId,
		target: fresh ? "new" : { topicId: session.sessionId }
	};
}

//#endregion
Object.defineProperty(exports, 'BOARD_SPEEDS', {
  enumerable: true,
  get: function () {
    return BOARD_SPEEDS;
  }
});
Object.defineProperty(exports, 'askRoute', {
  enumerable: true,
  get: function () {
    return askRoute;
  }
});
Object.defineProperty(exports, 'attributedQuote', {
  enumerable: true,
  get: function () {
    return attributedQuote;
  }
});
Object.defineProperty(exports, 'isTopicSession', {
  enumerable: true,
  get: function () {
    return isTopicSession;
  }
});
Object.defineProperty(exports, 'messageAt', {
  enumerable: true,
  get: function () {
    return messageAt;
  }
});
Object.defineProperty(exports, 'nextPresetId', {
  enumerable: true,
  get: function () {
    return nextPresetId;
  }
});
Object.defineProperty(exports, 'readPresets', {
  enumerable: true,
  get: function () {
    return readPresets;
  }
});
Object.defineProperty(exports, 'readSettings', {
  enumerable: true,
  get: function () {
    return readSettings;
  }
});
Object.defineProperty(exports, 'replyText', {
  enumerable: true,
  get: function () {
    return replyText;
  }
});
Object.defineProperty(exports, 'topicStatus', {
  enumerable: true,
  get: function () {
    return topicStatus;
  }
});
return module.exports; } });
