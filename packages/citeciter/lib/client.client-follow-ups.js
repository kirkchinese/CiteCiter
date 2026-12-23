window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-follow-ups.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/follow-ups.ts
const FOLLOW_UPS = "citer-next";
function withoutFollowUps(text) {
	if (!/citer-next/iu.test(text)) return text;
	let fence;
	let hidden = false;
	const out = [];
	for (const line of text.split(/(?<=\n)/u)) {
		const match = /^(?: {0,3}>[ \t]?)* {0,3}(`{3,}|~{3,})([^\r\n]*)/u.exec(line);
		if (!match) {
			if (!hidden) out.push(line);
			continue;
		}
		const token = match[1];
		const info = match[2].trim();
		if (fence === void 0) {
			fence = token;
			hidden = /^citer-next(?:[^\w-]|$)/iu.test(info);
		} else if (!info && token.startsWith(fence)) {
			fence = void 0;
			if (hidden) {
				hidden = false;
				continue;
			}
		}
		if (!hidden) out.push(line);
	}
	const clean = out.join("");
	return clean === text ? text : clean.trimEnd();
}

//#endregion
//#region src/client/model.ts
const PRESET_ID = /^[a-z][a-z0-9-]{0,63}$/u;
const MAX_PRESETS = 12;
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
function textOf(blocks) {
	if (!Array.isArray(blocks)) return void 0;
	const text = withoutFollowUps(blocks.flatMap((block) => block.kind === "text" && typeof block.text === "string" ? [block.text] : []).join(""));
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
//#region src/client/entries.ts
const ENTRY_KEYS = [
	"selection",
	"reply",
	"header",
	"panel",
	"file"
];
function entryEnabled(value, key) {
	return typeof value !== "object" || value === null || value[key] !== false;
}
function readEntries(value) {
	return Object.fromEntries(ENTRY_KEYS.map((key) => [key, entryEnabled(value, key)]));
}

//#endregion
Object.defineProperty(exports, 'ENTRY_KEYS', {
  enumerable: true,
  get: function () {
    return ENTRY_KEYS;
  }
});
Object.defineProperty(exports, 'FOLLOW_UPS', {
  enumerable: true,
  get: function () {
    return FOLLOW_UPS;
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
Object.defineProperty(exports, 'entryEnabled', {
  enumerable: true,
  get: function () {
    return entryEnabled;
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
Object.defineProperty(exports, 'readEntries', {
  enumerable: true,
  get: function () {
    return readEntries;
  }
});
Object.defineProperty(exports, 'readPresets', {
  enumerable: true,
  get: function () {
    return readPresets;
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
Object.defineProperty(exports, 'withoutFollowUps', {
  enumerable: true,
  get: function () {
    return withoutFollowUps;
  }
});
return module.exports; } });
