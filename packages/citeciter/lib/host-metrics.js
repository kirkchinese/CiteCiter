//#region ../lecture-engine/src/util/path.ts
const IDENTITY = [
	1,
	0,
	0,
	1,
	0,
	0
];
function multiply(m, n) {
	return [
		m[0] * n[0] + m[2] * n[1],
		m[1] * n[0] + m[3] * n[1],
		m[0] * n[2] + m[2] * n[3],
		m[1] * n[2] + m[3] * n[3],
		m[0] * n[4] + m[2] * n[5] + m[4],
		m[1] * n[4] + m[3] * n[5] + m[5]
	];
}
const translate = (x, y) => [
	1,
	0,
	0,
	1,
	x,
	y
];
const scale = (sx, sy = sx) => [
	sx,
	0,
	0,
	sy,
	0,
	0
];
const rotate = (degrees) => {
	const r = degrees * Math.PI / 180;
	return [
		Math.cos(r),
		Math.sin(r),
		-Math.sin(r),
		Math.cos(r),
		0,
		0
	];
};
function apply(m, x, y) {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
/**
* Parse an SVG transform attribute (matrix, translate, scale, rotate, skewX, skewY).
* @throws an Error for unsupported syntax.
*/
function parseTransform(value) {
	let m = IDENTITY;
	const re = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/gu;
	let consumed = 0;
	for (let match = re.exec(value); match !== null; match = re.exec(value)) {
		if (match.index !== consumed) throw new Error(`unsupported transform "${value}"`);
		consumed = re.lastIndex;
		const args = (match[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/giu) ?? []).map(Number);
		const a = (i, fallback = 0) => args[i] ?? fallback;
		switch (match[1]) {
			case "matrix":
				m = multiply(m, [
					a(0, 1),
					a(1),
					a(2),
					a(3, 1),
					a(4),
					a(5)
				]);
				break;
			case "translate":
				m = multiply(m, translate(a(0), a(1)));
				break;
			case "scale":
				m = multiply(m, scale(a(0, 1), args.length > 1 ? a(1) : a(0, 1)));
				break;
			case "rotate":
				if (args.length >= 3) m = multiply(m, multiply(translate(a(1), a(2)), multiply(rotate(a(0)), translate(-a(1), -a(2)))));
				else m = multiply(m, rotate(a(0)));
				break;
			case "skewX":
				m = multiply(m, [
					1,
					0,
					Math.tan(a(0) * Math.PI / 180),
					1,
					0,
					0
				]);
				break;
			case "skewY": m = multiply(m, [
				1,
				Math.tan(a(0) * Math.PI / 180),
				0,
				1,
				0,
				0
			]);
		}
	}
	if (value.slice(consumed).trim() !== "") throw new Error(`unsupported transform "${value}"`);
	return m;
}
function arcToCubics(x0, y0, rxIn, ryIn, phiDeg, large, sweep, x, y) {
	if (rxIn === 0 || ryIn === 0 || x0 === x && y0 === y) return [[
		"L",
		x,
		y
	]];
	const phi = phiDeg * Math.PI / 180;
	const cos = Math.cos(phi);
	const sin = Math.sin(phi);
	const dx = (x0 - x) / 2;
	const dy = (y0 - y) / 2;
	const x1 = cos * dx + sin * dy;
	const y1 = -sin * dx + cos * dy;
	let rx = Math.abs(rxIn);
	let ry = Math.abs(ryIn);
	const lambda = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry);
	if (lambda > 1) {
		rx *= Math.sqrt(lambda);
		ry *= Math.sqrt(lambda);
	}
	const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
	const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
	const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
	const cx1 = factor * (rx * y1) / ry;
	const cy1 = factor * -(ry * x1) / rx;
	const cx = cos * cx1 - sin * cy1 + (x0 + x) / 2;
	const cy = sin * cx1 + cos * cy1 + (y0 + y) / 2;
	const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
	const theta1 = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
	let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
	if (!sweep && delta > 0) delta -= Math.PI * 2;
	if (sweep && delta < 0) delta += Math.PI * 2;
	const parts = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
	const step = delta / parts;
	const k = 4 / 3 * Math.tan(step / 4);
	const point = (t) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
	const deriv = (t) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
	const out = [];
	for (let i = 0; i < parts; i += 1) {
		const a = theta1 + step * i;
		const b = a + step;
		const [ax, ay] = point(a);
		const [bx, by] = i === parts - 1 ? [x, y] : point(b);
		const [dax, day] = deriv(a);
		const [dbx, dby] = deriv(b);
		out.push([
			"C",
			ax + k * dax,
			ay + k * day,
			bx - k * dbx,
			by - k * dby,
			bx,
			by
		]);
	}
	return out;
}
/**
* Parse SVG path data (M L H V C S Q T A Z, absolute and relative) into absolute M/L/C/Q/Z segments.
* @throws an Error for unsupported commands or malformed numbers.
*/
function parsePath(d) {
	const tokens = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu) ?? [];
	if (tokens.join("").length < d.replace(/[\s,]/gu, "").length) throw new Error("path contains unsupported characters");
	const out = [];
	let i = 0;
	let command = "";
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;
	let lastCubic = null;
	let lastQuad = null;
	const isCommand = (token) => token !== void 0 && /^[A-Za-z]$/u.test(token);
	const num = () => {
		const token = tokens[i];
		if (token === void 0 || isCommand(token)) throw new Error(`path command ${command} is missing a number`);
		i += 1;
		const value = Number(token);
		if (!Number.isFinite(value)) throw new Error("path has a non-finite number");
		return value;
	};
	const flag = () => {
		const token = tokens[i];
		if (token === void 0) throw new Error("arc flag missing");
		if (token === "0" || token === "1") {
			i += 1;
			return token === "1";
		}
		if (/^[01]\d/u.test(token)) {
			tokens[i] = token.slice(1);
			return token[0] === "1";
		}
		return num() !== 0;
	};
	while (i < tokens.length) {
		if (isCommand(tokens[i])) command = tokens[i++];
		else if (command === "") throw new Error("path must start with a command");
		const rel = command === command.toLowerCase() && command.toUpperCase() !== "Z";
		const ox = rel ? cx : 0;
		const oy = rel ? cy : 0;
		switch (command.toUpperCase()) {
			case "M":
				cx = ox + num();
				cy = oy + num();
				sx = cx;
				sy = cy;
				out.push([
					"M",
					cx,
					cy
				]);
				command = rel ? "l" : "L";
				lastCubic = null;
				lastQuad = null;
				break;
			case "L":
				cx = ox + num();
				cy = oy + num();
				out.push([
					"L",
					cx,
					cy
				]);
				lastCubic = null;
				lastQuad = null;
				break;
			case "H":
				cx = (rel ? cx : 0) + num();
				out.push([
					"L",
					cx,
					cy
				]);
				lastCubic = null;
				lastQuad = null;
				break;
			case "V":
				cy = (rel ? cy : 0) + num();
				out.push([
					"L",
					cx,
					cy
				]);
				lastCubic = null;
				lastQuad = null;
				break;
			case "C": {
				const x1 = ox + num();
				const y1 = oy + num();
				const x2 = ox + num();
				const y2 = oy + num();
				const x = ox + num();
				const y = oy + num();
				out.push([
					"C",
					x1,
					y1,
					x2,
					y2,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastCubic = [x2, y2];
				lastQuad = null;
				break;
			}
			case "S": {
				const [x1, y1] = lastCubic === null ? [cx, cy] : [2 * cx - lastCubic[0], 2 * cy - lastCubic[1]];
				const x2 = ox + num();
				const y2 = oy + num();
				const x = ox + num();
				const y = oy + num();
				out.push([
					"C",
					x1,
					y1,
					x2,
					y2,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastCubic = [x2, y2];
				lastQuad = null;
				break;
			}
			case "Q": {
				const x1 = ox + num();
				const y1 = oy + num();
				const x = ox + num();
				const y = oy + num();
				out.push([
					"Q",
					x1,
					y1,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastQuad = [x1, y1];
				lastCubic = null;
				break;
			}
			case "T": {
				const prev = lastQuad;
				const x1 = prev === null ? cx : 2 * cx - prev[0];
				const y1 = prev === null ? cy : 2 * cy - prev[1];
				const x = ox + num();
				const y = oy + num();
				out.push([
					"Q",
					x1,
					y1,
					x,
					y
				]);
				cx = x;
				cy = y;
				lastQuad = [x1, y1];
				lastCubic = null;
				break;
			}
			case "A": {
				const rx = num();
				const ry = num();
				const rot = num();
				const large = flag();
				const sweep = flag();
				const x = ox + num();
				const y = oy + num();
				out.push(...arcToCubics(cx, cy, rx, ry, rot, large, sweep, x, y));
				cx = x;
				cy = y;
				lastCubic = null;
				lastQuad = null;
				break;
			}
			case "Z":
				out.push(["Z"]);
				cx = sx;
				cy = sy;
				lastCubic = null;
				lastQuad = null;
				break;
			default: throw new Error(`unsupported path command ${command}`);
		}
		if (command.toUpperCase() === "Z" && i < tokens.length && !isCommand(tokens[i])) throw new Error("numbers after Z need a command");
	}
	if (out.length === 0) throw new Error("empty path");
	if (out[0][0] !== "M") throw new Error("path must start with M");
	return out;
}
/** Apply an affine matrix to every point of a path. */
function transformPath(segs, m) {
	return segs.map((s) => {
		switch (s[0]) {
			case "M": {
				const [x, y] = apply(m, s[1], s[2]);
				return [
					"M",
					x,
					y
				];
			}
			case "L": {
				const [x, y] = apply(m, s[1], s[2]);
				return [
					"L",
					x,
					y
				];
			}
			case "C": {
				const [x1, y1] = apply(m, s[1], s[2]);
				const [x2, y2] = apply(m, s[3], s[4]);
				const [x, y] = apply(m, s[5], s[6]);
				return [
					"C",
					x1,
					y1,
					x2,
					y2,
					x,
					y
				];
			}
			case "Q": {
				const [x1, y1] = apply(m, s[1], s[2]);
				const [x, y] = apply(m, s[3], s[4]);
				return [
					"Q",
					x1,
					y1,
					x,
					y
				];
			}
			case "Z": return s;
		}
	});
}
/** Round a number for deterministic output (at most `digits` decimals, no trailing zeros, no "-0"). */
function fmt(value, digits = 2) {
	const f = 10 ** digits;
	const r = Math.round(value * f) / f;
	return Object.is(r, -0) || r === 0 ? "0" : String(r);
}
/** Serialize segments as compact path data. */
function pathToD(segs, digits = 2) {
	let out = "";
	for (const s of segs) {
		if (s[0] === "Z") {
			out += "Z";
			continue;
		}
		out += s[0];
		for (let k = 1; k < s.length; k += 1) {
			const v = fmt(s[k], digits);
			out += (k > 1 && !v.startsWith("-") ? " " : "") + v;
		}
	}
	return out;
}
/** Flatten curves into polylines; curves get 4–32 steps by control-polygon length. */
function flatten(segs, unit = 6) {
	const lines = [];
	let xs = [];
	let ys = [];
	let ls = [];
	let closed = false;
	let total = 0;
	let cx = 0;
	let cy = 0;
	let sx = 0;
	let sy = 0;
	const push = (x, y) => {
		if (xs.length > 0) {
			const d = Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]);
			total += d;
			ls.push(ls[ls.length - 1] + d);
		} else ls.push(0);
		xs.push(x);
		ys.push(y);
	};
	const end = () => {
		if (xs.length > 1) lines.push({
			xs,
			ys,
			lengths: ls,
			closed
		});
		xs = [];
		ys = [];
		ls = [];
		closed = false;
	};
	for (const s of segs) switch (s[0]) {
		case "M":
			end();
			cx = s[1];
			cy = s[2];
			sx = cx;
			sy = cy;
			push(cx, cy);
			break;
		case "L":
			if (xs.length === 0) push(cx, cy);
			cx = s[1];
			cy = s[2];
			push(cx, cy);
			break;
		case "C": {
			if (xs.length === 0) push(cx, cy);
			const poly = Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[1], s[4] - s[2]) + Math.hypot(s[5] - s[3], s[6] - s[4]);
			const n = Math.max(4, Math.min(32, Math.ceil(poly / unit)));
			for (let k = 1; k <= n; k += 1) {
				const t = k / n;
				const u = 1 - t;
				push(u * u * u * cx + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * cy + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]);
			}
			cx = s[5];
			cy = s[6];
			break;
		}
		case "Q": {
			if (xs.length === 0) push(cx, cy);
			const poly = Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[1], s[4] - s[2]);
			const n = Math.max(4, Math.min(32, Math.ceil(poly / unit)));
			for (let k = 1; k <= n; k += 1) {
				const t = k / n;
				const u = 1 - t;
				push(u * u * cx + 2 * u * t * s[1] + t * t * s[3], u * u * cy + 2 * u * t * s[2] + t * t * s[4]);
			}
			cx = s[3];
			cy = s[4];
			break;
		}
		case "Z":
			if (xs.length > 0 && (cx !== sx || cy !== sy)) push(sx, sy);
			closed = true;
			cx = sx;
			cy = sy;
			end();
	}
	end();
	return {
		lines,
		length: total
	};
}
/** Point and tangent angle (radians) at an arc length along a flattened path. */
function pointAtLength(flat, length) {
	let remaining = Math.max(0, Math.min(flat.length, length));
	for (let l = 0; l < flat.lines.length; l += 1) {
		const line = flat.lines[l];
		const lineLength = line.lengths[line.lengths.length - 1];
		if (remaining > lineLength && l < flat.lines.length - 1) {
			remaining -= lineLength;
			continue;
		}
		let i = 1;
		while (i < line.xs.length - 1 && line.lengths[i] < remaining) i += 1;
		const ax = line.xs[i - 1];
		const ay = line.ys[i - 1];
		const bx = line.xs[i];
		const by = line.ys[i];
		const span = line.lengths[i] - line.lengths[i - 1];
		const p = span === 0 ? 0 : Math.max(0, Math.min(1, (remaining - line.lengths[i - 1]) / span));
		return {
			x: ax + (bx - ax) * p,
			y: ay + (by - ay) * p,
			angle: Math.atan2(by - ay, bx - ax)
		};
	}
	return {
		x: 0,
		y: 0,
		angle: 0
	};
}
/** Bounding box of a flattened path as `[x, y, w, h]`. */
function flatBounds(flat) {
	let x0 = Infinity;
	let y0 = Infinity;
	let x1 = -Infinity;
	let y1 = -Infinity;
	for (const line of flat.lines) for (let i = 0; i < line.xs.length; i += 1) {
		const x = line.xs[i];
		const y = line.ys[i];
		if (x < x0) x0 = x;
		if (x > x1) x1 = x;
		if (y < y0) y0 = y;
		if (y > y1) y1 = y;
	}
	if (x0 === Infinity) return [
		0,
		0,
		0,
		0
	];
	return [
		x0,
		y0,
		x1 - x0,
		y1 - y0
	];
}
/** Bounds of path segments (control points of curves are flattened first). */
function pathBounds(segs) {
	return flatBounds(flatten(segs, 12));
}
function polylineSegs(points, closed = false) {
	const out = [];
	points.forEach(([x, y], i) => {
		out.push(i === 0 ? [
			"M",
			x,
			y
		] : [
			"L",
			x,
			y
		]);
	});
	if (closed && points.length > 2) out.push(["Z"]);
	return out;
}
/** Elliptic arc from angle a0 to a1 (radians, y down so positive angles turn clockwise on screen). */
function arcSegs(cx, cy, rx, ry, a0, a1, moveTo = true) {
	const parts = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9));
	const step = (a1 - a0) / parts;
	const k = 4 / 3 * Math.tan(step / 4);
	const out = [];
	if (moveTo) out.push([
		"M",
		cx + rx * Math.cos(a0),
		cy + ry * Math.sin(a0)
	]);
	for (let i = 0; i < parts; i += 1) {
		const a = a0 + step * i;
		const b = a + step;
		out.push([
			"C",
			cx + rx * (Math.cos(a) - k * Math.sin(a)),
			cy + ry * (Math.sin(a) + k * Math.cos(a)),
			cx + rx * (Math.cos(b) + k * Math.sin(b)),
			cy + ry * (Math.sin(b) - k * Math.cos(b)),
			cx + rx * Math.cos(b),
			cy + ry * Math.sin(b)
		]);
	}
	return out;
}
/** Closed ellipse starting at the top-left-ish angle so a stroke reveal reads like a hand-drawn loop. */
function ellipseSegs(cx, cy, rx, ry, start = -Math.PI * .75) {
	return [...arcSegs(cx, cy, rx, ry, start, start + Math.PI * 2), ["Z"]];
}
function rectSegs(x, y, w, h) {
	return [
		[
			"M",
			x,
			y
		],
		[
			"L",
			x + w,
			y
		],
		[
			"L",
			x + w,
			y + h
		],
		[
			"L",
			x,
			y + h
		],
		["Z"]
	];
}
/**
* Curly brace from p to q; the tip bulges to the left of the direction p→q (y down: left of "east" is "north"),
* so a brace from left to right under a formula needs q→p ordering or a negative depth.
*/
function braceSegs(px, py, qx, qy, depth) {
	const len = Math.hypot(qx - px, qy - py);
	if (len === 0) return [[
		"M",
		px,
		py
	], [
		"L",
		qx,
		qy
	]];
	const ux = (qx - px) / len;
	const uy = (qy - py) / len;
	const nx = uy * depth;
	const ny = -ux * depth;
	const at = (t, k) => [px + ux * len * t + nx * k, py + uy * len * t + ny * k];
	const [ax, ay] = at(0, 0);
	const [c1x, c1y] = at(0, .6);
	const [m1x, m1y] = at(.12, .5);
	const [c2x, c2y] = at(.5, .45);
	const [tx, ty] = at(.5, 1);
	const [c3x, c3y] = at(.5, .45);
	const [m2x, m2y] = at(.88, .5);
	const [c4x, c4y] = at(1, .6);
	const [bx, by] = at(1, 0);
	return [
		[
			"M",
			ax,
			ay
		],
		[
			"Q",
			c1x,
			c1y,
			m1x,
			m1y
		],
		[
			"Q",
			c2x - ux * len * .25,
			c2y - uy * len * .25,
			tx,
			ty
		],
		[
			"Q",
			c3x + ux * len * .25,
			c3y + uy * len * .25,
			m2x,
			m2y
		],
		[
			"Q",
			c4x,
			c4y,
			bx,
			by
		]
	];
}
/** Arrowhead as an open chevron at the end of a direction (radians), returned as its own subpath. */
function arrowheadSegs(x, y, angle, size) {
	const a1 = angle + Math.PI - .45;
	const a2 = angle + Math.PI + .45;
	return [
		[
			"M",
			x + Math.cos(a1) * size,
			y + Math.sin(a1) * size
		],
		[
			"L",
			x,
			y
		],
		[
			"L",
			x + Math.cos(a2) * size,
			y + Math.sin(a2) * size
		]
	];
}

//#endregion
//#region ../lecture-engine/src/util/colors.ts
const NAMED = {
	black: "#000000",
	white: "#ffffff",
	red: "#ff0000",
	green: "#008000",
	lime: "#00ff00",
	blue: "#0000ff",
	navy: "#000080",
	yellow: "#ffff00",
	gold: "#ffd700",
	orange: "#ffa500",
	pink: "#ffc0cb",
	magenta: "#ff00ff",
	fuchsia: "#ff00ff",
	purple: "#800080",
	violet: "#ee82ee",
	cyan: "#00ffff",
	aqua: "#00ffff",
	teal: "#008080",
	brown: "#a52a2a",
	gray: "#808080",
	grey: "#808080",
	silver: "#c0c0c0",
	darkgray: "#a9a9a9",
	lightgray: "#d3d3d3",
	crimson: "#dc143c",
	maroon: "#800000",
	olive: "#808000",
	skyblue: "#87ceeb",
	steelblue: "#4682b4",
	royalblue: "#4169e1",
	darkred: "#8b0000",
	darkgreen: "#006400",
	darkblue: "#00008b",
	tomato: "#ff6347",
	coral: "#ff7f50",
	salmon: "#fa8072"
};
/** Parse a CSS color to RGB 0–255, or null for none/transparent/unknown. */
function parseCssColor(value) {
	const v = value.trim().toLowerCase();
	if (v === "" || v === "none" || v === "transparent" || v === "currentcolor" || v === "inherit") return null;
	const hex = NAMED[v] ?? v;
	let m = /^#([0-9a-f]{3})$/u.exec(hex);
	if (m !== null) {
		const s = m[1];
		return [
			parseInt(s[0] + s[0], 16),
			parseInt(s[1] + s[1], 16),
			parseInt(s[2] + s[2], 16)
		];
	}
	m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/u.exec(hex);
	if (m !== null) {
		const s = m[1];
		return [
			parseInt(s.slice(0, 2), 16),
			parseInt(s.slice(2, 4), 16),
			parseInt(s.slice(4, 6), 16)
		];
	}
	m = /^rgba?\(\s*([\d.]+)%?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/u.exec(v);
	if (m !== null) return [
		Number(m[1]),
		Number(m[2]),
		Number(m[3])
	];
	return null;
}
/** Nearest palette token by hue; dark, light and gray colors become chalk or dim. */
function cssToToken(value) {
	const rgb = parseCssColor(value);
	if (rgb === null) return null;
	const [r, g, b] = rgb.map((c) => c / 255);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if ((max === min ? 0 : l > .5 ? (max - min) / (2 - max - min) : (max - min) / (max + min)) < .2 || max - min < .12) return l > .35 && l < .7 ? "dim" : "chalk";
	let h = 0;
	if (max === r) h = ((g - b) / (max - min) + 6) % 6;
	else if (max === g) h = (b - r) / (max - min) + 2;
	else h = (r - g) / (max - min) + 4;
	h *= 60;
	if (h < 15 || h >= 345) return l > .75 ? "pink" : "red";
	if (h < 40) return "orange";
	if (h < 70) return "yellow";
	if (h < 165) return "green";
	if (h < 260) return "blue";
	if (h < 345) return "pink";
	return "chalk";
}

//#endregion
//#region ../lecture-engine/src/text/font-tables.ts
/**
* Generated by scripts/build-font-data.ts. Do not edit.
* Advance widths in thousandths of an em, run-length encoded as [firstCodePoint, count, ...widths].
* hand: Patrick Hand (SIL OFL 1.1, latin subset, bundled). print: Arimo, metric-compatible with Arial/Liberation Sans.
*/
const HAND_ASCENT = 1042;
const HAND_ADVANCES = [
	32,
	95,
	230,
	247,
	303,
	457,
	507,
	643,
	530,
	164,
	334,
	364,
	404,
	480,
	202,
	404,
	214,
	423,
	448,
	363,
	468,
	448,
	375,
	423,
	399,
	495,
	433,
	367,
	232,
	232,
	396,
	572,
	400,
	368,
	550,
	488,
	507,
	548,
	475,
	442,
	375,
	480,
	468,
	235,
	370,
	523,
	372,
	595,
	532,
	556,
	481,
	655,
	454,
	459,
	468,
	550,
	562,
	616,
	601,
	442,
	507,
	303,
	420,
	296,
	370,
	571,
	220,
	392,
	412,
	388,
	390,
	398,
	359,
	445,
	420,
	224,
	235,
	415,
	266,
	680,
	452,
	403,
	428,
	463,
	385,
	385,
	344,
	400,
	400,
	463,
	448,
	423,
	428,
	339,
	176,
	328,
	529,
	160,
	21,
	230,
	214,
	424,
	550,
	692,
	464,
	170,
	384,
	404,
	759,
	289,
	478,
	484,
	404,
	760,
	400,
	232,
	475,
	230,
	220,
	247,
	182,
	74,
	500,
	200,
	400,
	200,
	299,
	508,
	535,
	586,
	536,
	375,
	488,
	488,
	488,
	488,
	488,
	488,
	661,
	548,
	442,
	442,
	442,
	442,
	235,
	235,
	235,
	235,
	589,
	532,
	556,
	556,
	556,
	556,
	556,
	490,
	568,
	550,
	550,
	550,
	550,
	442,
	492,
	529,
	392,
	392,
	392,
	392,
	392,
	392,
	682,
	388,
	398,
	398,
	398,
	398,
	224,
	224,
	224,
	224,
	463,
	452,
	403,
	403,
	403,
	403,
	403,
	519,
	420,
	400,
	400,
	400,
	400,
	423,
	454,
	423,
	305,
	1,
	224,
	338,
	2,
	775,
	687,
	700,
	1,
	247,
	710,
	1,
	325,
	730,
	1,
	202,
	732,
	1,
	400,
	768,
	2,
	0,
	0,
	771,
	1,
	0,
	777,
	1,
	0,
	803,
	1,
	0,
	8211,
	2,
	420,
	648,
	8216,
	3,
	190,
	220,
	208,
	8220,
	3,
	315,
	303,
	298,
	8226,
	1,
	352,
	8230,
	1,
	571,
	8249,
	2,
	304,
	300,
	8260,
	1,
	612,
	8364,
	1,
	481,
	8482,
	1,
	476,
	8722,
	1,
	472
];
const PRINT_ADVANCES = [
	32,
	95,
	278,
	278,
	355,
	556,
	556,
	889,
	667,
	191,
	333,
	333,
	389,
	584,
	278,
	333,
	278,
	278,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	278,
	278,
	584,
	584,
	584,
	556,
	1015,
	667,
	667,
	722,
	722,
	667,
	611,
	778,
	722,
	278,
	500,
	667,
	556,
	833,
	722,
	778,
	667,
	778,
	722,
	667,
	611,
	722,
	667,
	944,
	667,
	667,
	611,
	278,
	278,
	278,
	469,
	556,
	333,
	556,
	556,
	500,
	556,
	556,
	278,
	556,
	556,
	222,
	222,
	500,
	222,
	833,
	556,
	556,
	556,
	556,
	333,
	500,
	278,
	556,
	500,
	722,
	500,
	500,
	500,
	334,
	260,
	334,
	584,
	160,
	96,
	278,
	333,
	556,
	556,
	556,
	556,
	260,
	556,
	333,
	737,
	370,
	556,
	584,
	333,
	737,
	552,
	400,
	549,
	333,
	333,
	333,
	576,
	537,
	333,
	333,
	333,
	365,
	556,
	834,
	834,
	834,
	611,
	667,
	667,
	667,
	667,
	667,
	667,
	1e3,
	722,
	667,
	667,
	667,
	667,
	278,
	278,
	278,
	278,
	722,
	722,
	778,
	778,
	778,
	778,
	778,
	584,
	778,
	722,
	722,
	722,
	722,
	667,
	667,
	611,
	556,
	556,
	556,
	556,
	556,
	556,
	889,
	500,
	556,
	556,
	556,
	556,
	278,
	278,
	278,
	278,
	556,
	556,
	556,
	556,
	556,
	556,
	556,
	549,
	611,
	556,
	556,
	556,
	556,
	500,
	556,
	500,
	305,
	1,
	278,
	338,
	2,
	1e3,
	944,
	699,
	2,
	222,
	222,
	710,
	1,
	333,
	730,
	1,
	333,
	732,
	1,
	333,
	768,
	2,
	0,
	0,
	771,
	2,
	0,
	0,
	776,
	2,
	0,
	0,
	803,
	1,
	0,
	809,
	1,
	0,
	8194,
	1,
	500,
	8201,
	1,
	200,
	8203,
	1,
	0,
	8211,
	2,
	556,
	1e3,
	8216,
	3,
	222,
	222,
	222,
	8220,
	3,
	333,
	333,
	333,
	8226,
	1,
	350,
	8230,
	1,
	1e3,
	8242,
	2,
	188,
	354,
	8249,
	2,
	333,
	333,
	8260,
	1,
	167,
	8364,
	1,
	556,
	8482,
	1,
	1e3,
	8593,
	1,
	500,
	8595,
	1,
	500,
	8722,
	1,
	584,
	8725,
	1,
	167
];

//#endregion
//#region ../lecture-engine/src/text/metrics.ts
/** Line height as a multiple of the font size. */
const LINE_HEIGHT = 1.35;
/** Cell width of `mono` and of unknown characters, in em. */
const MONO_ADVANCE = .6;
const FALLBACK_ADVANCE = .6;
function decode(table) {
	const out = /* @__PURE__ */ new Map();
	let i = 0;
	while (i < table.length) {
		const first = table[i];
		const count = table[i + 1];
		for (let k = 0; k < count; k += 1) out.set(first + k, table[i + 2 + k] / 1e3);
		i += 2 + count;
	}
	return out;
}
const HAND = decode(HAND_ADVANCES);
const PRINT = decode(PRINT_ADVANCES);
const FONT_VERTICAL = {
	hand: {
		ascent: HAND_ASCENT / 1e3,
		descent: 312 / 1e3
	},
	print: {
		ascent: 905 / 1e3,
		descent: 212 / 1e3
	},
	mono: {
		ascent: .8,
		descent: .2
	}
};
/** True for characters laid out in a full 1 em cell. */
function isWide(cp) {
	return cp >= 4352 && cp <= 4447 || cp >= 11904 && cp <= 12350 || cp >= 12353 && cp <= 13311 || cp >= 13312 && cp <= 19903 || cp >= 19968 && cp <= 40959 || cp >= 43360 && cp <= 43391 || cp >= 44032 && cp <= 55203 || cp >= 63744 && cp <= 64255 || cp >= 65072 && cp <= 65103 || cp >= 65280 && cp <= 65376 || cp >= 65504 && cp <= 65510 || cp >= 131072 && cp <= 262141;
}
function charClass(ch) {
	const cp = ch.codePointAt(0) ?? 0;
	if (ch === " " || ch === "	" || cp === 160 || cp === 12288) return cp === 12288 ? "cjk" : "space";
	if (isWide(cp)) return "cjk";
	if (cp < 592 || cp >= 7680 && cp <= 7935 || cp >= 8192 && cp <= 8303) return "latin";
	return "other";
}
/** Advance width in em of one character in a font. */
function advance(ch, font) {
	const cp = ch.codePointAt(0) ?? 0;
	if (isWide(cp)) return 1;
	if (font === "mono") return MONO_ADVANCE;
	const table = font === "hand" ? HAND : PRINT;
	const value = table.get(cp);
	if (value !== void 0) return value;
	if (cp === 9) return 4 * (table.get(32) ?? .25);
	return FALLBACK_ADVANCE;
}
/** Write-on time weight of one character in ms at normal speed (timing model v1). */
function writeMs(ch) {
	const c = charClass(ch);
	if (c === "space") return 0;
	return c === "cjk" ? 120 : 45;
}

//#endregion
export { rectSegs as C, translate as E, polylineSegs as S, transformPath as T, parsePath as _, writeMs as a, pathToD as b, IDENTITY as c, arrowheadSegs as d, braceSegs as f, multiply as g, fmt as h, isWide as i, apply as l, flatten as m, advance as n, cssToToken as o, ellipseSegs as p, charClass as r, parseCssColor as s, LINE_HEIGHT as t, arcSegs as u, parseTransform as v, scale as w, pointAtLength as x, pathBounds as y };
