window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.auto-open.js", deps: ["./client.client-lessons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_lessons = require('./client.client-lessons.js');

const AUTO_OPEN_QUIET_MS = 6e5;
function autoOpenDecision(input) {
	if (!input.enabled || !input.shown) return "skip";
	let own;
	for (const board of input.boards) {
		if (board.topicId !== input.topicId && board.playing) return "skip";
		if (board.topicId === input.topicId && !own?.visible) own = board;
	}
	if (own !== void 0) return own.visible ? "play" : "open";
	return input.last !== void 0 && input.now - input.last < 6e5 ? "skip" : "open";
}
function autoOpenBoard(seat, sourceId, topicId, callId, anchor) {
	if (seat.claimed.has(callId)) return;
	seat.claimed.add(callId);
	const now = Date.now();
	const asked = require_lessons.lessonOver(topicId);
	const decision = autoOpenDecision({
		enabled: seat.settings.getSnapshot().boardAutoOpen,
		shown: anchor === void 0 ? seat.topics.shown(topicId) : anchor.width > 0,
		topicId,
		boards: seat.client.boards,
		last: asked ? void 0 : seat.opened.get(topicId),
		now
	});
	if (decision === "skip") return;
	seat.request(topicId, callId, true);
	if (decision === "play") return;
	seat.opened.set(topicId, now);
	seat.place(sourceId, topicId, anchor);
}

exports.autoOpenBoard = autoOpenBoard;
return module.exports; } });
