window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-notes.js", deps: ["./client.shared-ids.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
let zod = require("zod");

//#region src/shared/notes.ts
const PICTURE_BYTES = 2097152;
const PICTURE_COUNT = 40;
function reservedName(name) {
	return /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/iu.test(name);
}
function validNotesFolder(value) {
	return value.length <= 200 && value.split(/[\\/]/u).every((part) => !!part && part === part.trim() && !/^[.]|[.]$|[:*?"<>|\p{Cc}]|~\d+(?:\.|$)/u.test(part) && !reservedName(part));
}
const saveId = zod.z.uuid();
const scene = zod.z.string().min(1).max(80);
const refused = zod.z.strictObject({ refused: zod.z.enum([
	"disabled",
	"vault",
	"folder",
	"full",
	"empty",
	"expired",
	"failed"
]) });
const begin = zod.z.strictObject({
	topicId: require_ids.sessionIdSchema,
	language: zod.z.enum(["zh", "en"]),
	offset: zod.z.int().min(-840).max(840)
});
const started = zod.z.strictObject({
	saveId,
	scenes: zod.z.array(zod.z.strictObject({
		key: scene,
		title: zod.z.string().max(512)
	})).max(40),
	earlier: zod.z.iso.date().optional()
});
const picture = zod.z.strictObject({
	saveId,
	scene,
	png: zod.z.string().min(1).max(4 * Math.ceil(PICTURE_BYTES / 3)).base64()
});
const finish = zod.z.strictObject({
	saveId,
	cancel: zod.z.boolean().optional()
});
const saved = zod.z.strictObject({
	path: zod.z.string().min(1).max(2048),
	omitted: zod.z.boolean()
});
const NOTES_SCHEMAS = {
	NotesBegin: begin,
	NotesStarted: zod.z.union([started, refused]),
	NotesPicture: picture,
	NotesReceived: zod.z.union([zod.z.strictObject({}), refused]),
	NotesFinish: finish,
	NotesSaved: zod.z.union([saved, refused])
};
const NOTES_METHODS = {
	notesBegin: {
		mode: "unary",
		input: "NotesBegin",
		result: "NotesStarted"
	},
	notesPicture: {
		mode: "unary",
		input: "NotesPicture",
		result: "NotesReceived"
	},
	notesFinish: {
		mode: "unary",
		input: "NotesFinish",
		result: "NotesSaved"
	}
};

//#endregion
Object.defineProperty(exports, 'NOTES_METHODS', {
  enumerable: true,
  get: function () {
    return NOTES_METHODS;
  }
});
Object.defineProperty(exports, 'NOTES_SCHEMAS', {
  enumerable: true,
  get: function () {
    return NOTES_SCHEMAS;
  }
});
Object.defineProperty(exports, 'PICTURE_BYTES', {
  enumerable: true,
  get: function () {
    return PICTURE_BYTES;
  }
});
Object.defineProperty(exports, 'validNotesFolder', {
  enumerable: true,
  get: function () {
    return validNotesFolder;
  }
});
return module.exports; } });
