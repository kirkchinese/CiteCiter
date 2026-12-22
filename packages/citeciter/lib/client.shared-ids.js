window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-ids.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let zod = require("zod");

//#region src/shared/ids.ts
const PACKAGE = "@kirkchinese/dsh-citeciter";
const SERVICE = "citeciter";
const sessionIdSchema = zod.z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u);

//#endregion
Object.defineProperty(exports, 'PACKAGE', {
  enumerable: true,
  get: function () {
    return PACKAGE;
  }
});
Object.defineProperty(exports, 'SERVICE', {
  enumerable: true,
  get: function () {
    return SERVICE;
  }
});
Object.defineProperty(exports, 'sessionIdSchema', {
  enumerable: true,
  get: function () {
    return sessionIdSchema;
  }
});
return module.exports; } });
