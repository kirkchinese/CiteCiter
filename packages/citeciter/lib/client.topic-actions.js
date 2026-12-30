window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.topic-actions.js", deps: ["./client.shared-teacher.js","./client.client-follow-ups.js","./client.client-topic-title.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_addresses = require('./client.shared-teacher.js');
const require_model = require('./client.client-follow-ups.js');
const require_title = require('./client.client-topic-title.js');

function releaseWhenShared(ctx, reference) {
	const info = ctx.sessions.retainInfo(reference.sessionId);
	const check = () => {
		if (info.getSnapshot().referenceCount < 2) return false;
		unsubscribe();
		reference.release();
		return true;
	};
	const unsubscribe = info.subscribe(() => {
		check();
	});
	check();
}
async function sendBack({ ctx, t, notify, rowOf }, topicId, text) {
	const clean = require_model.withoutFollowUps(text);
	if (!clean.trim()) return notify(t("notice.noReply"));
	const sourceId = ctx.sessions.list.getSnapshot().byId[topicId]?.parentId;
	if (sourceId === void 0) {
		notify(t("notice.noSource"));
		return;
	}
	let binding = ctx.sessions.binding(sourceId);
	let held;
	if (binding === void 0) {
		held = ctx.sessions.retain(sourceId, {
			source: "citeciterSource",
			connection: false
		});
		binding = held.binding;
	}
	const input = ctx.conversation.input.for(binding.ctx);
	const row = rowOf(sourceId, topicId);
	const title = require_title.topicTitle(row, t("topic.untitled"));
	const ok = input.insertQuote(require_model.attributedQuote(title, clean, /* @__PURE__ */ new Date()));
	if (held !== void 0) {
		if (ok) releaseWhenShared(ctx, held);
		else held.release();
	}
	if (!ok) {
		notify(t("notice.sendBackFailed"));
		return;
	}
	if (held === void 0) input.focus();
	notify(t("notice.sentBack"), true);
}
async function rename({ ctx, failed }, topicId, title) {
	try {
		const result = await ctx.remote.citeciter.rename({
			topicId,
			title
		});
		if (result.ok) return true;
		failed(result.error);
	} catch (error) {
		failed(error);
	}
	return false;
}
async function setArchived({ ctx, t, drafts, failed }, topic, archived) {
	try {
		const result = await ctx.remote.citeciter.archive({
			topicId: topic.topicId,
			archived
		});
		if (!result.ok) {
			failed(result.error);
			return;
		}
		if (archived) drafts.note(topic.topicId, void 0);
		ctx.contextMenus.notify(t(archived ? "notice.archived" : "notice.restored"), true, archived ? {
			label: t("notice.undo"),
			failureLabel: t("notice.actionFailed", { message: "" }),
			run: async () => {
				const undo = await ctx.remote.citeciter.archive({
					topicId: topic.topicId,
					archived: false
				});
				if (!undo.ok) throw undo.error;
			}
		} : void 0);
	} catch (error) {
		failed(error);
	}
}
async function remove({ ctx, t, drafts, workspace, notify, failed }, topic) {
	const selection = workspace.get(topic.sourceId);
	const selected = selection.getSnapshot() === topic.topicId;
	selection.clear(topic.topicId);
	let pending = false;
	try {
		const result = await ctx.remote.citeciter.delete({
			topicId: topic.topicId,
			confirm: topic.topicId
		});
		if (!result.ok) {
			failed(result.error);
			return false;
		}
		if (!result.value.deleted) {
			if (result.value.state === "intact") {
				if (selected && selection.getSnapshot() === void 0 && workspace.isOpen(topic.sourceId)) workspace.select(topic.sourceId, topic.topicId);
				notify(t("notice.deleteIntact"));
				return false;
			}
			pending = true;
		}
	} catch (error) {
		failed(error);
		return false;
	}
	const address = require_addresses.topicAddress(topic.topicId);
	drafts.note(topic.topicId, void 0);
	for (const tab of ctx.sidebarRight.tabsIn(topic.sourceId)) if (tab.contentId === address) ctx.sidebarRight.closeIn(topic.sourceId, tab.id);
	notify(t(pending ? "notice.deletePending" : "notice.deleted"), !pending);
	return true;
}

exports.remove = remove;
exports.rename = rename;
exports.sendBack = sendBack;
exports.setArchived = setArchived;
return module.exports; } });
