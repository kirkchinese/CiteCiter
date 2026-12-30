window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-settings-choices.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const choiceEn = {
	"settings.questions": "How often to ask me questions",
	"settings.focus": "Use teaching style",
	"settings.often": "Often",
	"settings.few": "Rarely",
	"settings.none": "Never",
	"settings.followUps": "Suggested follow-ups",
	"settings.workspaceChanges": "Codebase changes",
	"settings.files": "Files",
	"settings.diffs": "Diffs",
	"settings.off": "Off",
	"settings.saveFailed": "Could not save: {message}"
};
const choiceZh = {
	"settings.questions": "提问频率",
	"settings.focus": "跟随讲解方式",
	"settings.often": "经常",
	"settings.few": "偶尔",
	"settings.none": "不提问",
	"settings.followUps": "建议追问",
	"settings.workspaceChanges": "代码库感知",
	"settings.files": "文件清单",
	"settings.diffs": "逐行改动",
	"settings.off": "关闭",
	"settings.saveFailed": "无法保存：{message}"
};

Object.defineProperty(exports, 'choiceEn', {
  enumerable: true,
  get: function () {
    return choiceEn;
  }
});
Object.defineProperty(exports, 'choiceZh', {
  enumerable: true,
  get: function () {
    return choiceZh;
  }
});
return module.exports; } });
