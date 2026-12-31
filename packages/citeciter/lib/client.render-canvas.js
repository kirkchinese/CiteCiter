window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.render-canvas.js", deps: ["./client.workspace-lecture-engine-src-version.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_src = require('./client.workspace-lecture-engine-src-version.js');

const FONT_FAMILIES = {
	hand: "CiterHand, 'Patrick Hand', KaiTi, STKaiti, 'Kaiti SC', 'AR PL UKai CN', cursive",
	print: "Arial, Arimo, 'Liberation Sans', Helvetica, 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', sans-serif",
	mono: "Consolas, Menlo, 'DejaVu Sans Mono', 'Courier New', 'Microsoft YaHei', monospace"
};
function family(run) {
	return run.font === "math" ? FONT_FAMILIES.print : FONT_FAMILIES[run.font];
}
function glyphText(run, g) {
	const x = run.x + g.x + g.w / 2;
	const t = g.text;
	return t === void 0 ? {
		x,
		y: run.y,
		family: family(run),
		size: run.size,
		bold: run.bold === true
	} : {
		x,
		y: run.y + t.dy,
		family: FONT_FAMILIES[t.font],
		size: t.size,
		bold: t.bold === true
	};
}
function boldInk(ch, size) {
	return require_src.isWide(ch.codePointAt(0) ?? 0) ? {
		face: true,
		outline: size * require_src.BOLD_WIDE_OUTLINE
	} : {
		face: false,
		outline: size * require_src.BOLD_OUTLINE
	};
}
const CHALK_STICK = "M-6 9Q0-1 6 9L7 60Q0 64-7 60Z";
const CHALK_GRIP = "M-7 42L7 42L7 60Q0 64-7 60Z";

const HAND_FONT_WOFF_BASE64 = [
	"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",
	"EOwAVgAbGAFSLJLt"
].join("");

const MAX_DASHES = 4096;
async function loadHandFont(fonts) {
	for (const face of fonts) if (face.family.replace(/["']/gu, "") === "CiterHand") return;
	const bytes = Uint8Array.from(atob(HAND_FONT_WOFF_BASE64), (c) => c.charCodeAt(0));
	const face = new FontFace("CiterHand", bytes.buffer);
	await face.load();
	fonts.add(face);
}
function makeCanvas(w, h) {
	if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
	const c = document.createElement("canvas");
	c.width = w;
	c.height = h;
	return c;
}
const ctx2d = (c) => c.getContext("2d");
function fontFor(run, size, bold = run.bold === true) {
	const family = run.font === "math" ? FONT_FAMILIES.print : FONT_FAMILIES[run.font];
	return `${bold ? "bold " : ""}${size}px ${family}`;
}
var CanvasRenderer = class {
	#canvas;
	#ctx;
	#theme;
	#plain = false;
	#static = null;
	#grained = null;
	#staticSig = "";
	#staticKeys = [];
	#active = null;
	#grain = null;
	#paths = /* @__PURE__ */ new Map();
	#assets = /* @__PURE__ */ new Map();
	#options;
	constructor(canvas, options = {}) {
		this.#canvas = canvas;
		this.#ctx = ctx2d(canvas);
		this.#theme = options.theme ?? require_src.CHALK_THEME;
		this.#options = options;
	}
	get width() {
		return this.#canvas.width;
	}
	get height() {
		return this.#canvas.height;
	}
	resize(width, height) {
		const w = Math.max(1, Math.round(width));
		const h = Math.max(1, Math.round(height));
		if (this.#canvas.width === w && this.#canvas.height === h) return;
		this.#canvas.width = w;
		this.#canvas.height = h;
		this.#static = null;
		this.#grained = null;
		this.#active = null;
		this.#staticSig = "";
	}
	setTheme(theme) {
		this.#theme = theme;
		this.#staticSig = "";
		this.#grain = null;
	}
	releaseLayers() {
		this.#static = null;
		this.#grained = null;
		this.#active = null;
		this.#staticSig = "";
		this.#paths.clear();
	}
	#path(d) {
		let p = this.#paths.get(d);
		if (p === void 0) {
			p = new Path2D(d);
			if (this.#paths.size > 4e3) this.#paths.delete(this.#paths.keys().next().value);
			this.#paths.set(d, p);
		}
		return p;
	}
	#grainPattern(ctx) {
		if (this.#theme.grain <= 0 || this.#plain) return null;
		if (this.#grain !== null) return this.#grain;
		const size = 128;
		const c = makeCanvas(size, size);
		const g = ctx2d(c);
		const rand = require_src.seeded(24301);
		const image = g.createImageData(size, size);
		for (let i = 0; i < 16384; i += 1) {
			const r = rand();
			const a = r < .16 ? 255 * (.25 + rand() * .55) * this.#theme.grain : r < .3 ? 70 * this.#theme.grain : 0;
			image.data[i * 4 + 3] = a;
		}
		g.putImageData(image, 0, 0);
		this.#grain = ctx.createPattern(c, "repeat");
		return this.#grain;
	}
	#view(camera) {
		const s = Math.min(this.#canvas.width / camera[2], this.#canvas.height / camera[3]);
		return {
			s,
			ox: (this.#canvas.width - camera[2] * s) / 2 - camera[0] * s,
			oy: (this.#canvas.height - camera[3] * s) / 2 - camera[1] * s
		};
	}
	#asset(key) {
		const cached = this.#assets.get(key);
		if (cached === "loading") return null;
		if (cached !== void 0) return cached;
		const load = this.#options.loadAsset;
		if (load === void 0) {
			this.#assets.set(key, null);
			return null;
		}
		this.#assets.set(key, "loading");
		load(key).then((bitmap) => {
			this.#assets.set(key, bitmap);
			this.#staticSig = "";
			this.#options.onAssetReady?.();
		}, () => {
			this.#assets.set(key, null);
		});
		return null;
	}
	#drawGlyphs(ctx, op, view) {
		const run = op.run;
		const full = Math.floor(op.reveal + 1e-9);
		const partial = op.reveal - full;
		const count = Math.min(run.glyphs.length, partial > .001 ? full + 1 : full);
		if (count <= 0) return;
		ctx.save();
		ctx.globalAlpha *= op.alpha;
		ctx.textAlign = "center";
		ctx.textBaseline = "alphabetic";
		ctx.lineJoin = "round";
		const font = fontFor(run, run.size);
		const plainFont = run.bold === true ? fontFor(run, run.size, false) : font;
		let current = font;
		ctx.font = font;
		const jitter = require_src.seeded(op.seed);
		for (let i = 0; i < count; i += 1) {
			const g = run.glyphs[i];
			if (g.d === void 0 && g.ch.trim() === "") continue;
			const color = require_src.inkCss(this.#theme, g.color ?? run.color);
			ctx.fillStyle = color;
			const clip = i === full && partial > .001;
			if (clip) {
				ctx.save();
				ctx.beginPath();
				const top = g.v !== void 0 ? run.y + g.v[0] - 6 : run.y - run.size * 1.25;
				const h = g.v !== void 0 ? g.v[1] + 12 : run.size * 1.7;
				ctx.rect(run.x + g.x - 3, top, (g.w + 3) * partial, h);
				ctx.clip();
			}
			const dx = (jitter() - .5) * .8 / view;
			const dy = (jitter() - .5) * .8 / view;
			if (g.d !== void 0) {
				ctx.save();
				ctx.translate(run.x + dx, run.y + dy);
				if (g.alpha !== void 0) ctx.globalAlpha *= g.alpha;
				ctx.fill(this.#path(g.d));
				ctx.restore();
			} else {
				const at = glyphText(run, g);
				const bold = run.bold === true && g.text === void 0 ? boldInk(g.ch, run.size) : null;
				const want = g.text !== void 0 ? `${at.bold ? "bold " : ""}${at.size}px ${at.family}` : bold !== null && !bold.face ? plainFont : font;
				if (want !== current) {
					ctx.font = want;
					current = want;
				}
				const cx = at.x + dx;
				const cy = at.y + dy;
				ctx.fillText(g.ch, cx, cy);
				if (bold !== null) {
					ctx.lineWidth = bold.outline;
					ctx.strokeStyle = color;
					ctx.strokeText(g.ch, cx, cy);
				}
			}
			if (clip) {
				ctx.restore();
				current = "";
			}
		}
		ctx.restore();
	}
	#drawStroke(ctx, op, view) {
		if (op.prefix <= 5e-4) return;
		const path = this.#path(op.d);
		const color = require_src.inkCss(this.#theme, op.color);
		ctx.save();
		ctx.globalAlpha *= op.alpha;
		if (op.fill !== void 0 && op.prefix >= .999) {
			ctx.globalAlpha *= op.fillAlpha ?? .22;
			ctx.fillStyle = require_src.inkCss(this.#theme, op.fill);
			ctx.fill(path);
			ctx.globalAlpha /= op.fillAlpha ?? .22;
		}
		ctx.lineCap = "round";
		ctx.lineJoin = "round";
		ctx.strokeStyle = color;
		const total = op.length + 1;
		const shown = op.length * op.prefix;
		if (op.dash) {
			const pattern = [];
			let at = 0;
			const end = Math.min(shown, 24 * MAX_DASHES);
			while (at < end) {
				pattern.push(Math.min(14, end - at), 10);
				at += 24;
			}
			if (pattern.length > 0) pattern[pattern.length - 1] = total;
			ctx.setLineDash(pattern.length > 0 ? pattern : [0, total]);
		} else if (op.prefix < .999) ctx.setLineDash([shown, total]);
		ctx.lineWidth = op.width;
		ctx.stroke(path);
		if (this.#theme.grain > 0 && !this.#plain && op.alpha >= .99) {
			const rand = require_src.seeded(op.seed);
			ctx.globalAlpha *= .35;
			ctx.lineWidth = op.width * .55;
			ctx.translate((rand() - .5) * 1.6 / view, (rand() - .5) * 1.6 / view);
			ctx.stroke(path);
		}
		ctx.restore();
	}
	#drawOp(ctx, op, view) {
		switch (op.op) {
			case "glyphs":
				this.#drawGlyphs(ctx, op, view);
				return;
			case "stroke":
				this.#drawStroke(ctx, op, view);
				return;
			case "fill":
				ctx.save();
				ctx.globalAlpha *= op.alpha;
				ctx.fillStyle = require_src.inkCss(this.#theme, op.color);
				ctx.fill(this.#path(op.d));
				ctx.restore();
				return;
			case "image": {
				const bitmap = this.#asset(op.asset);
				const [x, y, w, h] = op.rect;
				ctx.save();
				ctx.globalAlpha *= op.alpha;
				if (bitmap === null) {
					ctx.strokeStyle = require_src.inkCss(this.#theme, "dim");
					ctx.setLineDash([8, 8]);
					ctx.lineWidth = 2;
					ctx.strokeRect(x, y, w, h);
				} else {
					ctx.beginPath();
					ctx.rect(x, y, w * op.reveal, h);
					ctx.clip();
					ctx.drawImage(bitmap, x, y, w, h);
				}
				ctx.restore();
				return;
			}
			case "placeholder": {
				const [x, y, w, h] = op.rect;
				ctx.save();
				ctx.globalAlpha *= op.alpha;
				ctx.strokeStyle = require_src.inkCss(this.#theme, "dim");
				ctx.setLineDash([10, 8]);
				ctx.lineWidth = 2;
				ctx.strokeRect(x, y, w, h);
				ctx.fillStyle = require_src.inkCss(this.#theme, "dim");
				ctx.font = `24px ${FONT_FAMILIES.print}`;
				ctx.textAlign = "center";
				ctx.fillText(op.label, x + w / 2, y + h / 2);
				ctx.restore();
			}
		}
	}
	#drawElement(ctx, el, view) {
		ctx.save();
		if (el.erasedBefore !== void 0) {
			ctx.beginPath();
			ctx.rect(el.erasedBefore, -1e4, 4e4, 2e4);
			ctx.clip();
		}
		ctx.globalAlpha = el.alpha;
		ctx.transform(el.sx, 0, 0, el.sy, el.tx, el.ty);
		for (const op of el.ops) this.#drawOp(ctx, op, view * Math.min(el.sx, el.sy));
		ctx.restore();
	}
	#applyGrain(ctx, x, y, w, h) {
		const pattern = this.#grainPattern(ctx);
		if (pattern === null || w <= 0 || h <= 0) return;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalCompositeOperation = "destination-out";
		ctx.fillStyle = pattern;
		ctx.fillRect(x, y, w, h);
		ctx.restore();
	}
	#layer(which) {
		const current = which === "static" ? this.#static : which === "grained" ? this.#grained : this.#active;
		if (current !== null && current.width === this.#canvas.width && current.height === this.#canvas.height) return current;
		const layer = makeCanvas(this.#canvas.width, this.#canvas.height);
		if (which === "static") this.#static = layer;
		else if (which === "grained") this.#grained = layer;
		else this.#active = layer;
		return layer;
	}
	render(list) {
		const start = performance.now();
		const ctx = this.#ctx;
		this.#plain = list.plain === true;
		const { s, ox, oy } = this.#view(list.camera);
		const settled = list.elements.filter((e) => e.settled);
		const active = list.elements.filter((e) => !e.settled);
		const cameraSig = `${list.camera.join(",")}|${this.#canvas.width}x${this.#canvas.height}|${this.#theme.id}|${this.#plain}`;
		const sigOf = (e) => `${e.key}#${e.rev}@${e.tx.toFixed(1)},${e.ty.toFixed(1)},${e.sx.toFixed(3)},${e.sy.toFixed(3)},${e.alpha.toFixed(3)}`;
		const keys = settled.map(sigOf);
		let rebuilt = false;
		const staticLayer = this.#layer("static");
		const sctx = ctx2d(staticLayer);
		const prefixOk = this.#staticSig === cameraSig && keys.length >= this.#staticKeys.length && this.#staticKeys.every((k, i) => keys[i] === k);
		let changed = false;
		if (!prefixOk) {
			sctx.setTransform(1, 0, 0, 1, 0, 0);
			sctx.clearRect(0, 0, staticLayer.width, staticLayer.height);
			sctx.setTransform(s, 0, 0, s, ox, oy);
			for (const el of settled) this.#drawElement(sctx, el, s);
			this.#staticKeys = keys;
			this.#staticSig = cameraSig;
			rebuilt = true;
			changed = true;
		} else if (keys.length > this.#staticKeys.length) {
			sctx.setTransform(s, 0, 0, s, ox, oy);
			for (const el of settled.slice(this.#staticKeys.length)) this.#drawElement(sctx, el, s);
			this.#staticKeys = keys;
			changed = true;
		}
		const fresh = this.#grained === null || this.#grained.width !== staticLayer.width || this.#grained.height !== staticLayer.height;
		const grained = this.#layer("grained");
		if (changed || fresh) {
			const gctx = ctx2d(grained);
			gctx.setTransform(1, 0, 0, 1, 0, 0);
			gctx.globalCompositeOperation = "source-over";
			gctx.globalAlpha = 1;
			gctx.clearRect(0, 0, grained.width, grained.height);
			gctx.drawImage(staticLayer, 0, 0);
			this.#applyGrain(gctx, 0, 0, grained.width, grained.height);
		}
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalCompositeOperation = "source-over";
		ctx.globalAlpha = 1;
		if (this.#options.transparent) ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
		else {
			ctx.fillStyle = this.#theme.background;
			ctx.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
		}
		ctx.drawImage(grained, 0, 0);
		if (active.length > 0) {
			const layer = this.#layer("active");
			const actx = ctx2d(layer);
			actx.setTransform(1, 0, 0, 1, 0, 0);
			actx.clearRect(0, 0, layer.width, layer.height);
			actx.setTransform(s, 0, 0, s, ox, oy);
			let x0 = Infinity;
			let y0 = Infinity;
			let x1 = -Infinity;
			let y1 = -Infinity;
			for (const el of active) {
				this.#drawElement(actx, el, s);
				x0 = Math.min(x0, el.box[0]);
				y0 = Math.min(y0, el.box[1]);
				x1 = Math.max(x1, el.box[0] + el.box[2]);
				y1 = Math.max(y1, el.box[1] + el.box[3]);
			}
			const pad = 12;
			this.#applyGrain(actx, x0 * s + ox - pad, y0 * s + oy - pad, (x1 - x0) * s + 24, (y1 - y0) * s + 24);
			ctx.drawImage(layer, 0, 0);
		}
		ctx.setTransform(s, 0, 0, s, ox, oy);
		if (list.eraser !== null) this.#drawEraser(ctx, list.eraser.at, list.eraser.alpha);
		if (list.pointer !== null) this.#drawPointer(ctx, list.pointer);
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		return {
			ms: performance.now() - start,
			active: active.length,
			cached: settled.length,
			rebuilt
		};
	}
	#drawPointer(ctx, pointer) {
		const [x, y] = pointer.at;
		ctx.save();
		ctx.globalAlpha = pointer.alpha;
		if (pointer.tap > 0) {
			ctx.beginPath();
			ctx.arc(x, y, 10 + pointer.tap * 18, 0, Math.PI * 2);
			ctx.strokeStyle = this.#theme.pointer;
			ctx.lineWidth = 3;
			ctx.globalAlpha = pointer.alpha * .6 * (1 - pointer.tap * .5);
			ctx.stroke();
			ctx.globalAlpha = pointer.alpha;
		}
		ctx.translate(x, y);
		ctx.rotate(-35 * Math.PI / 180);
		ctx.shadowColor = "rgba(0,0,0,0.35)";
		ctx.shadowBlur = 6;
		ctx.shadowOffsetX = 2;
		ctx.shadowOffsetY = 3;
		ctx.fillStyle = this.#theme.pointer;
		ctx.fill(this.#path(CHALK_STICK));
		ctx.shadowColor = "transparent";
		ctx.globalAlpha = pointer.alpha * .5;
		ctx.fillStyle = this.#theme.ink.dim;
		ctx.fill(this.#path(CHALK_GRIP));
		ctx.restore();
	}
	#drawEraser(ctx, at, alpha) {
		const [x, y] = at;
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.fillStyle = "#6b5b4b";
		ctx.beginPath();
		ctx.roundRect(x - 34, y - 60, 68, 120, 10);
		ctx.fill();
		ctx.fillStyle = "#cfc6b8";
		ctx.beginPath();
		ctx.roundRect(x - 34, y - 60, 20, 120, 8);
		ctx.fill();
		ctx.restore();
	}
};
async function captureFrame(list, width, height, options = {}) {
	const canvas = new OffscreenCanvas(width, height);
	new CanvasRenderer(canvas, options).render(list);
	return canvas.convertToBlob({ type: options.type ?? "image/png" });
}

exports.CanvasRenderer = CanvasRenderer;
exports.captureFrame = captureFrame;
exports.loadHandFont = loadHandFont;
return module.exports; } });
