window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-streams.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
function carrierLost(message) {
	return Object.assign(new Error(message), { code: "gateway/carrier-lost" });
}
function failureText(error) {
	return error instanceof Error ? error.message : String(error);
}
const unreachable = (error) => /^client api: \S+ (?:failed: |has no active Connection)/u.test(failureText(error));
function failureReason(t, error) {
	return unreachable(error) ? t("notice.unreachable") : failureText(error);
}

Object.defineProperty(exports, 'carrierLost', {
  enumerable: true,
  get: function () {
    return carrierLost;
  }
});
Object.defineProperty(exports, 'failureReason', {
  enumerable: true,
  get: function () {
    return failureReason;
  }
});
Object.defineProperty(exports, 'failureText', {
  enumerable: true,
  get: function () {
    return failureText;
  }
});
Object.defineProperty(exports, 'unreachable', {
  enumerable: true,
  get: function () {
    return unreachable;
  }
});
return module.exports; } });
