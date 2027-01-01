window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-settings-values.js", deps: ["./client.client-follow-ups.js","./client.client-entries.js","./client.shared-notes.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_model = require('./client.client-follow-ups.js');
const require_entries = require('./client.client-entries.js');
const require_notes = require('./client.shared-notes.js');

const TOPIC_EFFORTS = ["low", "high"];
const DEFAULT_SETTINGS = Object.freeze({
	topicModel: "",
	topicEffort: "inherit",
	topicPermission: "inherit",
	followUps: false,
	questions: "focus",
	lectureLength: "normal",
	askTarget: "recent",
	boardPlacement: "auto",
	codeView: "board",
	entries: require_entries.readEntries(void 0),
	profileUpdates: true,
	obsidianVault: "",
	notesEnabled: false,
	notesFolder: "Citer",
	workspaceChanges: "files",
	presets: void 0,
	boardAutoOpen: true,
	boardCaptions: true,
	boardVoice: false,
	boardCheckTimeout: 30,
	boardSpeed: 1,
	boardMotion: "full",
	teacherMarkers: false,
	residencyGraceMs: 6e4
});
function retentionMs(seconds) {
	if (!/^\d+(?:\.\d{1,3})?$/u.test(seconds.trim())) return void 0;
	const ms = Math.round(Number(seconds) * 1e3);
	return Number.isSafeInteger(ms) && ms <= 2147483647 ? ms : void 0;
}
function modelGroups(value) {
	const groups = value?.groups;
	if (!Array.isArray(groups)) return [];
	return groups.flatMap((group) => {
		if (typeof group?.id !== "string" || !Array.isArray(group.models)) return [];
		const options = group.models.flatMap((model) => typeof model?.id === "string" ? [{
			value: `${group.id}/${model.id}`,
			label: typeof model.name === "string" ? model.name : model.id
		}] : []);
		return options.length ? [{
			name: typeof group.name === "string" ? group.name : group.id,
			options
		}] : [];
	});
}
function effortChoices(value, topicModel) {
	const catalog = value;
	const efforts = (Array.isArray(catalog?.groups) ? catalog.groups : []).flatMap((group) => (Array.isArray(group?.models) ? group.models : []).filter((row) => !topicModel || `${String(group.id)}/${String(row?.id)}` === topicModel).flatMap((row) => Array.isArray(row?.reasoning?.efforts) ? row.reasoning.efforts : []));
	return TOPIC_EFFORTS.flatMap((id) => {
		const effort = efforts.find((row) => row?.id === id);
		return effort ? [{
			id,
			name: typeof effort.name === "string" && effort.name.trim() ? effort.name : id
		}] : [];
	});
}
function field(source, key, accept, fallback) {
	const value = source[key];
	return accept(value) ? value : fallback;
}
const isString = (value) => typeof value === "string";
const isBoolean = (value) => typeof value === "boolean";
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
function readSettings(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return DEFAULT_SETTINGS;
	const source = value;
	const speed = field(source, "boardSpeed", isFiniteNumber, DEFAULT_SETTINGS.boardSpeed);
	const grace = field(source, "residencyGraceMs", isFiniteNumber, DEFAULT_SETTINGS.residencyGraceMs);
	return {
		topicModel: field(source, "topicModel", isString, DEFAULT_SETTINGS.topicModel).trim(),
		topicEffort: source.topicEffort === "low" || source.topicEffort === "high" ? source.topicEffort : "inherit",
		topicPermission: source.topicPermission === "read-only" ? "read-only" : "inherit",
		followUps: source.followUps === true,
		questions: source.questions === "often" || source.questions === "few" || source.questions === "none" ? source.questions : "focus",
		lectureLength: source.lectureLength === "short" || source.lectureLength === "long" ? source.lectureLength : "normal",
		askTarget: source.askTarget === "new" ? "new" : "recent",
		boardPlacement: source.boardPlacement === "float" ? "float" : "auto",
		codeView: source.codeView === "editor" ? "editor" : "board",
		entries: require_entries.readEntries(source.entries),
		profileUpdates: source.profileUpdates !== false,
		obsidianVault: field(source, "obsidianVault", isString, "").trim(),
		notesEnabled: source.notesEnabled === true,
		notesFolder: typeof source.notesFolder === "string" && require_notes.validNotesFolder(source.notesFolder) ? source.notesFolder : DEFAULT_SETTINGS.notesFolder,
		workspaceChanges: source.workspaceChanges === "off" || source.workspaceChanges === "diffs" ? source.workspaceChanges : "files",
		presets: require_model.readPresets(source.presets),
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

Object.defineProperty(exports, 'effortChoices', {
  enumerable: true,
  get: function () {
    return effortChoices;
  }
});
Object.defineProperty(exports, 'modelGroups', {
  enumerable: true,
  get: function () {
    return modelGroups;
  }
});
Object.defineProperty(exports, 'nextPresetId', {
  enumerable: true,
  get: function () {
    return nextPresetId;
  }
});
Object.defineProperty(exports, 'readSettings', {
  enumerable: true,
  get: function () {
    return readSettings;
  }
});
Object.defineProperty(exports, 'retentionMs', {
  enumerable: true,
  get: function () {
    return retentionMs;
  }
});
return module.exports; } });
