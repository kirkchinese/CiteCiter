window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.teach.js", deps: ["./client.client-lessons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_lessons = require('./client.client-lessons.js');

const en = {
	"teach.prompt": "Teach me this passage on the blackboard, then quiz me with one question.",
	"teach.promptNoQuiz": "Teach me this passage on the blackboard.",
	"teach.running": "Not sent: this Topic is still answering. Your request waits in its composer; send it when the answer is done.",
	"teach.unavailable": "Not sent: the model is unavailable. Your request waits in the composer; choose a model and send it.",
	"teach.unsure": "No confirmation from DSH. Check the Topic for your message before you try again."
};
const zh = {
	"teach.prompt": "用黑板把这段讲明白，讲完考我一题。",
	"teach.promptNoQuiz": "用黑板把这段讲明白。",
	"teach.running": "没有发送：这个 Topic 还在回答。要讲的内容已放进输入框，等它答完再发。",
	"teach.unavailable": "没有发送：模型不可用。要讲的内容已放进输入框，选好模型再发。",
	"teach.unsure": "没有收到确认。先看看 Topic 里有没有这条消息，没有再点一次。"
};
const dictionaries = {
	en,
	zh
};

async function teach({ ctx, t, config, notify, open, draft }, request) {
	const { sourceId, topicId, quote } = request;
	if (!await open(sourceId, topicId)) {
		notify(t("notice.unavailable"));
		return false;
	}
	const prompt = t(config.questions?.get() === "none" ? "teach.promptNoQuiz" : "teach.prompt");
	const result = await ctx.remote.citeciter.deliver({
		topicId,
		prompt,
		text: quote
	}).catch((_lost) => void 0);
	if (!result?.ok) {
		notify(t("teach.unsure"));
		return false;
	}
	if (result.value.accepted) {
		require_lessons.lessonAsked(topicId, config.boardAutoOpen?.get() !== false);
		return true;
	}
	const drafted = await draft({
		...request,
		prompt
	});
	notify(t(drafted.ok ? result.value.reason === "running" ? "teach.running" : "teach.unavailable" : drafted.reason === "refused" ? "notice.refused" : "notice.unavailable"));
	return drafted.ok;
}

exports.dictionaries = dictionaries;
exports.teach = teach;
return module.exports; } });
