window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.options.js", deps: ["./client.client-settings-values.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_values = require('./client.client-settings-values.js');

//#region src/client/topic/options.ts
function optionActions(form, t) {
	const { value, status, writable } = form.getSnapshot();
	const { followUps, workspaceChanges, questions } = require_values.readSettings(value);
	const disabled = status !== "ready" || !writable;
	const item = (label, field, next, checked) => ({
		id: `citeciter.${field}.${next}`,
		label,
		disabled,
		...checked ? { icon: { key: "citeciter.checked" } } : {},
		failureLabel: t("settings.saveFailed", { message: label }),
		async run() {
			if (!await form.set(field, next)) throw new Error("Citer setting was not saved");
		}
	});
	return [
		item(t("settings.followUps"), "followUps", !followUps, followUps),
		{
			id: "citeciter.questions",
			label: t("settings.questions"),
			disabled,
			children: [
				"focus",
				"often",
				"few",
				"none"
			].map((mode) => item(t(`settings.${mode}`), "questions", mode, mode === questions))
		},
		{
			id: "citeciter.workspaceChanges",
			label: t("settings.workspaceChanges"),
			disabled,
			children: [
				"off",
				"files",
				"diffs"
			].map((mode) => item(t(`settings.${mode}`), "workspaceChanges", mode, mode === workspaceChanges))
		}
	];
}

//#endregion
exports.optionActions = optionActions;
return module.exports; } });
