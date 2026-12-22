window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-streams.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region src/client/streams.ts
function carrierLost(message) {
	return Object.assign(new Error(message), { code: "gateway/carrier-lost" });
}
function failureText(error) {
	return error instanceof Error ? error.message : String(error);
}

//#endregion
Object.defineProperty(exports, 'carrierLost', {
  enumerable: true,
  get: function () {
    return carrierLost;
  }
});
Object.defineProperty(exports, 'failureText', {
  enumerable: true,
  get: function () {
    return failureText;
  }
});
return module.exports; } });
