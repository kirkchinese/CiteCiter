window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-float-place.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const FLOAT_HEADER = 38;
const GAP = 8;
const MARGIN = 16;
const LOWEST = 240;
function panelOf(body) {
	return {
		x: body.left,
		y: body.top - 38,
		width: body.width,
		height: body.height + 38
	};
}
function belowTitles(rect, taken, viewportHeight) {
	let y = rect.y;
	for (let moved = true; moved;) {
		moved = false;
		for (const other of taken) {
			const across = other.x < rect.x + rect.width && rect.x < other.x + other.width;
			const bar = other.y + 38;
			if (across && bar + GAP > y && other.y < y + rect.height) {
				y = bar + GAP;
				moved = true;
			}
		}
	}
	return {
		...rect,
		y,
		height: Math.max(LOWEST, Math.min(rect.height, viewportHeight - MARGIN - y))
	};
}

Object.defineProperty(exports, 'belowTitles', {
  enumerable: true,
  get: function () {
    return belowTitles;
  }
});
Object.defineProperty(exports, 'panelOf', {
  enumerable: true,
  get: function () {
    return panelOf;
  }
});
return module.exports; } });
