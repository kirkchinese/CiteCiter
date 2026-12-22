window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-drafts.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/drafts.ts
const KEY = "citeciter.draft.v1.";
const LIMIT = 128;
const PREVIEW = 80;
function draftMarker(input) {
	const text = input.draft.trim();
	if (text !== "") return text.slice(0, PREVIEW).replace(/[\uD800-\uDBFF]$/u, "").replace(/\s+/gu, " ");
	return input.attachmentIds.length === 0 && input.occurrences.length === 0 && input.phase === "plain" ? null : "";
}
function reusableTopic(rows, markers) {
	return rows.find((row) => row.topicId.startsWith("session-") && !row.archived && !row.attention && !row.running && row.turns === 0 && row.quote === void 0 && row.document === void 0 && row.lecture === void 0 && row.titleSource === "excerpt" && !row.title.trim() && markers.get(row.topicId) === null)?.topicId;
}
function createDraftIndex(storage) {
	const previews = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	const get = (id) => {
		if (!storage) return previews.get(id);
		try {
			const flag = storage.getItem(KEY + id);
			if (flag === "empty") return null;
			if (flag === "draft") return previews.get(id) ?? "";
		} catch (_storageUnavailable) {}
	};
	let reader = { get };
	return {
		state: {
			getSnapshot: () => reader,
			subscribe(listener) {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			}
		},
		note(topicId, marker) {
			if (marker !== void 0 && previews.get(topicId) === marker && get(topicId) === marker) return;
			previews.delete(topicId);
			if (marker !== void 0 && (!storage || marker !== null)) previews.set(topicId, marker);
			if (previews.size > LIMIT) previews.delete(previews.keys().next().value);
			try {
				if (marker === void 0) storage?.removeItem(KEY + topicId);
				else {
					const flag = marker === null ? "empty" : "draft";
					if (storage && storage.getItem(KEY + topicId) !== flag) storage.setItem(KEY + topicId, flag);
				}
			} catch (_storageUnavailable) {}
			reader = { get };
			for (const listener of listeners) listener();
		}
	};
}

//#endregion
Object.defineProperty(exports, 'createDraftIndex', {
  enumerable: true,
  get: function () {
    return createDraftIndex;
  }
});
Object.defineProperty(exports, 'draftMarker', {
  enumerable: true,
  get: function () {
    return draftMarker;
  }
});
Object.defineProperty(exports, 'reusableTopic', {
  enumerable: true,
  get: function () {
    return reusableTopic;
  }
});
return module.exports; } });
