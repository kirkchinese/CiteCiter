window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-topic-title.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
function topicTitle(row, untitled) {
	return row?.title.trim() || untitled;
}

Object.defineProperty(exports, 'topicTitle', {
  enumerable: true,
  get: function () {
    return topicTitle;
  }
});
return module.exports; } });
