window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-entries.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/entries.ts
const ENTRY_KEYS = [
	"selection",
	"reply",
	"changes",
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
Object.defineProperty(exports, 'entryEnabled', {
  enumerable: true,
  get: function () {
    return entryEnabled;
  }
});
Object.defineProperty(exports, 'readEntries', {
  enumerable: true,
  get: function () {
    return readEntries;
  }
});
return module.exports; } });
