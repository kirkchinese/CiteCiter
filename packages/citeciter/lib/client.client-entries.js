window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-entries.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const ENTRY_KEYS = [
	"selection",
	"teach",
	"reply",
	"changes",
	"header",
	"panel",
	"file"
];
function entryEnabled(value, key) {
	if (typeof value !== "object" || value === null) return true;
	const stored = value[key];
	return key === "teach" && typeof stored !== "boolean" ? entryEnabled(value, "selection") : stored !== false;
}
function readEntries(value) {
	return Object.fromEntries(ENTRY_KEYS.map((key) => [key, entryEnabled(value, key)]));
}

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
