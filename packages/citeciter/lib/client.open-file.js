window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.open-file.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const FILE_ADDRESS_PREFIX = "dsh-resource://file/";
function encodeSegment(segment) {
	return encodeURIComponent(segment).replace(/%3A/gi, ":");
}
function encodePath(path) {
	return path.split("/").map(encodeSegment).join("/");
}
function sessionFileAddress(sessionId, path, hostId) {
	const normalized = path.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
	const query = hostId !== void 0 && hostId.length > 0 ? `?host=${encodeURIComponent(hostId)}` : "";
	return `${FILE_ADDRESS_PREFIX}session/${encodeSegment(sessionId)}/${encodePath(normalized)}${query}`;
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
function fileAddressFor(sessionId, cwd, path, hostId) {
	return sessionFileAddress(sessionId, resolveWorkspacePath(cwd, path), hostId);
}

function projected(values, key) {
	const value = typeof values === "object" && values !== null ? Reflect.get(values, key) : void 0;
	return typeof value === "string" ? value : void 0;
}
function directoryOf(ctx, id) {
	const live = ctx.sessions.binding(id)?.session.projections.faceOf("workingDirectory").getSnapshot();
	if (typeof live === "string") return live;
	const list = ctx.sessions.list.getSnapshot();
	const row = Object.hasOwn(list.byId, id) ? list.byId[id] : void 0;
	return projected(row?.projectionValues, "workingDirectory") ?? row?.cwd;
}
function openFile(ctx, source, path, line) {
	const id = source;
	const address = fileAddressFor(id, directoryOf(ctx, id), path);
	ctx.sidebarRight.openResourceIn(id, address, { params: { line } });
}

exports.openFile = openFile;
return module.exports; } });
