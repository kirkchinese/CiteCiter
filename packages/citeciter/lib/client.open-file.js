window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.open-file.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region node_modules/@deepseek-ai/dsh-api-session-controller/lib/types/client/sessions/directories.js
function projectedString(values, key) {
	if (values === void 0) return void 0;
	const value = Reflect.get(values, key);
	return typeof value === "string" ? value : void 0;
}
function selectSessionDirectory(state, sessionId) {
	return projectedString(state.projectionsBySession[sessionId]?.values, "workingDirectory") ?? projectedString(state.byId[sessionId]?.projectionValues, "workingDirectory") ?? state.byId[sessionId]?.cwd;
}
function sessionDirectory(sessions, sessionId) {
	const live = sessions.binding(sessionId)?.session.projections.faceOf("workingDirectory").getSnapshot();
	return (typeof live === "string" ? live : void 0) ?? selectSessionDirectory(sessions.list.getSnapshot(), sessionId);
}

//#endregion
//#region node_modules/@deepseek-ai/dsh-util-workspace-path/lib/index.js
const FILE_ADDRESS_PREFIX = "dsh-resource://file/";
function encodeSegment(segment) {
	return encodeURIComponent(segment).replace(/%3A/gi, ":");
}
function encodePath(path) {
	return path.split("/").map(encodeSegment).join("/");
}
function sessionFileAddress(sessionId, path) {
	const normalized = path.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
	return `${FILE_ADDRESS_PREFIX}session/${encodeSegment(sessionId)}/${encodePath(normalized)}`;
}
function isWindowsStylePath(value) {
	return /^[A-Za-z]:[/\\]/.test(value) || value.startsWith("\\\\");
}
function isAbsoluteWorkspacePath(path) {
	return path.startsWith("/") || isWindowsStylePath(path);
}
function resolveWorkspacePath(cwd, path) {
	if (isAbsoluteWorkspacePath(path)) return path;
	if (cwd === void 0 || cwd === "") return path;
	const separator = isWindowsStylePath(cwd) && cwd.includes("\\") ? "\\" : "/";
	return `${cwd.replace(/[/\\]+$/, "")}${separator}${path.replace(/^(?:\.?[/\\])+/, "")}`;
}
function fileAddressFor(sessionId, cwd, path) {
	return sessionFileAddress(sessionId, resolveWorkspacePath(cwd, path));
}

//#endregion
//#region src/client/entry/open-file.ts
function openFile(ctx, source, path, line) {
	const id = source;
	const address = fileAddressFor(id, sessionDirectory(ctx.sessions, id), path);
	ctx.sidebarRight.openResourceIn(id, address, { params: { line } });
}

//#endregion
exports.openFile = openFile;
return module.exports; } });
