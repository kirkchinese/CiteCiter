window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-board-board-placement.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const READABLE_BOARD_WIDTH = 640;
function openingPlacement(preference, alreadyOpen) {
	if (!alreadyOpen && preference === "float") return {
		destination: "float",
		adjust: false
	};
	return {
		preferNewPane: true,
		adjust: !alreadyOpen
	};
}
const CHROME_HEIGHT = 136;
const CODE_CHROME_HEIGHT = 346;
const PADDING = 24;
const MARGIN = 16;
const TOP = 56;
function readableFloatRect(viewport, columnLeft, code = false) {
	const widest = Math.max(320, viewport.width - 32);
	const room = columnLeft === void 0 ? 0 : columnLeft - 32;
	let width = Math.min(widest, Math.max(640, Math.round(viewport.width * .6)));
	const beside = room >= 640;
	if (beside) width = Math.min(width, room);
	const tallest = Math.max(240, viewport.height - TOP - MARGIN);
	if ((width - PADDING) * 9 / 16 + CHROME_HEIGHT > tallest) width = Math.max(320, Math.round((tallest - CHROME_HEIGHT) * 16 / 9 + PADDING));
	const height = Math.min(tallest, Math.round((width - PADDING) * 9 / 16 + (code ? CODE_CHROME_HEIGHT : CHROME_HEIGHT)));
	return {
		x: beside ? Math.max(MARGIN, columnLeft - MARGIN - width) : Math.max(MARGIN, Math.round((viewport.width - width) / 2)),
		y: TOP,
		width,
		height
	};
}

Object.defineProperty(exports, 'openingPlacement', {
  enumerable: true,
  get: function () {
    return openingPlacement;
  }
});
Object.defineProperty(exports, 'readableFloatRect', {
  enumerable: true,
  get: function () {
    return readableFloatRect;
  }
});
return module.exports; } });
