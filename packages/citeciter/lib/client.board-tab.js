window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.board-tab.js", deps: ["./client.shared-board.js","./client.client-board-board-placement.js","./client.client-float-place.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_board = require('./client.shared-board.js');
const require_board_placement = require('./client.client-board-board-placement.js');
const require_float_place = require('./client.client-float-place.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

function classModes(layout) {
	const records = /* @__PURE__ */ new Map();
	const restore = (record, steps) => {
		if (layout.mounted() !== record.sessionId) return;
		if (steps.fullscreen && !record.before.fullscreen) layout.exitFullscreen();
		if (steps.float && record.before.float !== void 0) layout.float(record.tabId, record.before.float);
		if (steps.collapse && !record.before.expanded) layout.collapse();
	};
	return {
		entered: (key) => records.has(key),
		enter(key, place, float) {
			records.set(key, {
				sessionId: place.sessionId,
				tabId: place.tabId,
				before: {
					expanded: place.expanded,
					fullscreen: place.fullscreen,
					...float === void 0 ? {} : { float }
				}
			});
			if (place.floating) layout.dock(place.paneId);
			layout.enterFullscreen();
		},
		leave(key) {
			const record = records.get(key);
			if (record === void 0) return;
			records.delete(key);
			restore(record, {
				fullscreen: true,
				float: true,
				collapse: true
			});
		},
		observe(key, place) {
			const record = records.get(key);
			if (record === void 0 || layout.mounted() !== record.sessionId || place.sessionId !== record.sessionId) return;
			if (record.paneId === void 0) {
				if (!place.floating && place.fullscreen) record.paneId = place.paneId;
				return;
			}
			if (place.floating || place.paneId !== record.paneId) {
				records.delete(key);
				return;
			}
			if (!place.fullscreen) {
				records.delete(key);
				restore(record, {
					fullscreen: false,
					float: true,
					collapse: true
				});
			} else if (!place.visible) {
				records.delete(key);
				restore(record, {
					fullscreen: true,
					float: true,
					collapse: false
				});
			}
		},
		closed(key) {
			const record = records.get(key);
			if (record === void 0) return;
			records.delete(key);
			restore(record, {
				fullscreen: true,
				float: false,
				collapse: true
			});
		},
		tabs: () => records
	};
}

function BoardTab(props) {
	const { tab, panel, sidebar } = props.useTabInfo();
	const topicId = require_board.parseBoardAddress(tab.contentId);
	const settings = props.useSettings((value) => value);
	const request = props.usePlayRequests((requests) => topicId === void 0 ? void 0 : requests[topicId]);
	const portal = props.useDocumentPortal();
	const root = (0, react.useRef)(null);
	const { takePlacement, isCode, layout, sessionId, classModes, host, ask } = props;
	const key = `${sessionId} ${topicId}`;
	const { floats } = props;
	(0, react.useLayoutEffect)(() => {
		floats.report(sessionId, tab.id, panel.isFloating ? () => {
			const box = root.current?.getBoundingClientRect();
			return box && require_float_place.panelOf(box);
		} : void 0);
		return () => floats.report(sessionId, tab.id, void 0);
	}, [
		floats,
		sessionId,
		tab.id,
		panel.id,
		panel.isFloating
	]);
	const place = {
		sessionId,
		tabId: tab.id,
		paneId: panel.id,
		floating: panel.isFloating,
		visible: tab.visible,
		expanded: sidebar.expanded,
		fullscreen: sidebar.fullscreen
	};
	(0, react.useEffect)(() => {
		classModes.observe(key, place);
	}, [
		classModes,
		key,
		sessionId,
		tab.id,
		panel.id,
		panel.isFloating,
		tab.visible,
		sidebar.expanded,
		sidebar.fullscreen
	]);
	const leaving = (0, react.useMemo)(() => {
		const leave = () => {
			classModes.leave(key);
		};
		return {
			ask: ((...args) => {
				leave();
				return ask(...args);
			}),
			openFile: ((...args) => {
				leave();
				host.openFile(...args);
			}),
			openReason: ((...args) => {
				leave();
				return host.openReason(...args);
			}),
			sendBack: ((...args) => {
				leave();
				return host.sendBack(...args);
			})
		};
	}, [
		classModes,
		key,
		ask,
		host
	]);
	(0, react.useEffect)(() => {
		const element = root.current;
		if (topicId === void 0 || element === null) return;
		const anchor = takePlacement(sessionId, topicId);
		if (anchor === false || panel.isFloating || sidebar.fullscreen) return;
		const own = element.getBoundingClientRect();
		if (own.width >= 640) return;
		const view = element.ownerDocument.defaultView;
		if (view === null) return;
		const columnLeft = Math.min(own.left, anchor === null ? own.left - own.width : anchor.left);
		layout.float(tab.id, require_float_place.belowTitles(require_board_placement.readableFloatRect({
			width: view.innerWidth,
			height: view.innerHeight
		}, Math.max(0, columnLeft), isCode(topicId)), floats.taken(sessionId), view.innerHeight));
	}, [
		topicId,
		sessionId,
		tab.id,
		panel.isFloating,
		sidebar.fullscreen,
		takePlacement,
		isCode,
		layout
	]);
	if (topicId === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		children: props.t("failed", { message: tab.contentId })
	});
	const active = sidebar.fullscreen && !panel.isFloating;
	const classMode = {
		active,
		entered: classModes.entered(key),
		toggle: () => {
			if (active) {
				if (classModes.entered(key)) classModes.leave(key);
				else layout.exitFullscreen();
				return;
			}
			const own = panel.isFloating ? root.current?.getBoundingClientRect() : void 0;
			classModes.enter(key, place, own && require_float_place.panelOf(own));
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: root,
		style: {
			minWidth: 0,
			minHeight: 0,
			height: "100%"
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
			fallback: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: props.t("loading") }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(props.Page, {
				topicId,
				sourceId: props.sessionId,
				topicTitle: props.topicTitle(topicId),
				visible: tab.visible,
				settings,
				playRequest: request,
				client: props.client,
				scene: props.scene,
				expand: panel.isFloating ? void 0 : () => {
					const el = root.current;
					const win = el?.ownerDocument.defaultView;
					if (!el || !win) return;
					if (sidebar.fullscreen) layout.exitFullscreen();
					layout.float(tab.id, require_float_place.belowTitles(require_board_placement.readableFloatRect({
						width: win.innerWidth,
						height: win.innerHeight
					}, el.getBoundingClientRect().left, topicId !== void 0 && isCode(topicId)), floats.taken(sessionId), win.innerHeight));
				},
				ask: leaving.ask,
				openFile: leaving.openFile,
				openReason: leaving.openReason,
				sendBack: leaving.sendBack,
				classMode,
				portal
			}, topicId)
		})
	});
}

exports.classModes = classModes;
exports.default = BoardTab;
return module.exports; } });
