window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.host.js", deps: ["./client.workspace-lecture-engine-src-version.js","./client.render-canvas.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_src = require('./client.workspace-lecture-engine-src-version.js');
const require_render_canvas = require('./client.render-canvas.js');

var RenderHost = class {
	#env;
	#options;
	#projection;
	#live = null;
	#liveCall = null;
	#provisional = [];
	#renderer = null;
	#theme = "chalk";
	#motion = "full";
	#visible = true;
	#clock = {
		t: 0,
		at: 0,
		rate: 1,
		playing: false,
		until: 0
	};
	#timed = null;
	#starts = [];
	#overrides = /* @__PURE__ */ new Map();
	#raf = null;
	#lastDrawn = -1;
	#frameTimes = [];
	#frames = 0;
	#rebuilds = 0;
	#disposed = false;
	#assetWaiters = /* @__PURE__ */ new Map();
	constructor(env) {
		this.#env = env;
		this.#options = {
			...env.engine ?? {},
			math: env.math
		};
		this.#projection = new require_src.LectureProjection(this.#options);
	}
	get state() {
		return this.#live ?? this.#projection.state;
	}
	timed() {
		if (this.#timed === null) {
			this.#timed = this.state.scenes.map((scene, i) => require_src.timeScene(require_src.sceneModel(scene), this.#overrides.get(i)));
			let t = 0;
			this.#starts = this.#timed.map((s) => {
				const start = t;
				t += s.duration;
				return start;
			});
		}
		return this.#timed;
	}
	locate(t) {
		const timed = this.timed();
		if (timed.length === 0) return {
			scene: -1,
			local: 0
		};
		let scene = 0;
		for (let i = 0; i < timed.length; i += 1) if (this.#starts[i] <= t) scene = i;
		return {
			scene,
			local: t - this.#starts[scene]
		};
	}
	#invalidate() {
		this.#timed = null;
		this.#lastDrawn = -1;
		this.#publishScenes();
		this.#safeDraw();
	}
	#drawnAtStart = "";
	#publishScenes() {
		const timed = this.timed();
		const drawn = this.state.scenes.map((scene, i) => {
			if (!scene.era.writesTitle) return false;
			const list = require_src.displayList(timed[i], require_src.frameAt(timed[i], 0));
			const [cx, cy, cw, ch] = list.camera;
			return list.elements.some((e) => e.alpha > 0 && e.ops.length > 0 && e.box[0] < cx + cw && e.box[0] + e.box[2] > cx && e.box[1] < cy + ch && e.box[1] + e.box[3] > cy);
		});
		const key = drawn.flatMap((d, i) => d ? [i] : []).join(",");
		if (key === this.#drawnAtStart) return;
		this.#drawnAtStart = key;
		this.#env.post({
			type: "scenes",
			drawnAtStart: drawn
		});
	}
	#applyLive(beat) {
		let state = this.state;
		if (beat.callId !== this.#liveCall) {
			this.#liveCall = beat.callId;
			if (beat.scene !== void 0 || state.scenes.length === 0 || state.scenes.at(-1)?.legacy === true) state = require_src.startScene(state, beat.scene ?? { title: "Lecture" }, void 0, this.#options.math);
			else if (beat.replaceFrom !== void 0) state = require_src.truncateScene(state, beat.replaceFrom) ?? state;
		}
		const outcome = require_src.acceptBeat(state, beat.spec, "beats[live]", this.#options, beat.resolved);
		if (outcome.ok) this.#live = outcome.state;
		else this.#env.post({
			type: "error",
			message: `live beat ${beat.resolved.id}: ${outcome.message}`
		});
	}
	#settle(callId) {
		this.#live = null;
		this.#liveCall = null;
		this.#provisional = this.#provisional.filter((beat) => beat.callId !== callId);
		for (const beat of this.#provisional) this.#applyLive(beat);
		this.#invalidate();
	}
	handle(message) {
		if (this.#disposed) return;
		switch (message.type) {
			case "init": {
				const canvas = message.canvas ?? this.#env.canvas;
				if (canvas === void 0) {
					this.#env.post({
						type: "error",
						message: "no canvas"
					});
					return;
				}
				this.#theme = message.theme;
				this.#motion = message.motion;
				this.#renderer = new require_render_canvas.CanvasRenderer(canvas, {
					theme: require_src.THEMES[this.#theme],
					loadAsset: (key) => this.#loadAsset(key),
					onAssetReady: () => {
						this.#lastDrawn = -1;
						this.#safeDraw();
					}
				});
				this.#renderer.resize(message.width, message.height);
				this.#safeDraw();
				return;
			}
			case "calls":
				this.#projection = new require_src.LectureProjection(this.#options);
				for (const call of message.legacy ?? []) this.#projection.applyLegacy(call);
				for (const call of message.calls) this.#projection.apply(call);
				this.#overrides.clear();
				this.#provisional = [];
				this.#live = null;
				this.#liveCall = null;
				this.#invalidate();
				return;
			case "commit":
				this.#projection.apply(message.call);
				this.#settle(message.call.callId);
				return;
			case "live":
				this.#provisional.push(message.beat);
				this.#applyLive(message.beat);
				this.#invalidate();
				return;
			case "abort":
				this.#settle(message.callId);
				return;
			case "clock":
				this.#clock = {
					t: message.t,
					at: message.at,
					rate: message.rate,
					playing: message.playing,
					until: message.until
				};
				this.#lastDrawn = -1;
				if (message.playing) this.#schedule();
				else this.#cancel();
				this.#safeDraw();
				return;
			case "timing": {
				const map = this.#overrides.get(message.scene) ?? /* @__PURE__ */ new Map();
				if (message.timing === null) map.delete(message.beat);
				else map.set(message.beat, message.timing);
				this.#overrides.set(message.scene, map);
				this.#invalidate();
				return;
			}
			case "resize":
				this.#renderer?.resize(message.width, message.height);
				this.#lastDrawn = -1;
				this.#safeDraw();
				return;
			case "theme":
				this.#theme = message.theme;
				this.#renderer?.setTheme(require_src.THEMES[message.theme]);
				this.#lastDrawn = -1;
				this.#safeDraw();
				return;
			case "motion":
				this.#motion = message.motion;
				this.#lastDrawn = -1;
				this.#safeDraw();
				return;
			case "visible":
				this.#visible = message.visible;
				if (!message.visible) {
					this.#cancel();
					this.#renderer?.releaseLayers();
				} else {
					this.#lastDrawn = -1;
					this.#schedule();
					this.#safeDraw();
				}
				return;
			case "capture":
				this.#capture(message.id, message.at, message.width, message.height);
				return;
			case "sketch":
				this.#sketch(message);
				return;
			case "stats":
				this.#env.post({
					type: "stats",
					id: message.id,
					stats: this.stats()
				});
				return;
			case "formula": {
				let layout = null;
				try {
					if (message.tex.length <= require_src.LIMITS.texChars) layout = this.#env.math.layout(message.tex, false);
				} catch (_invalidTex) {}
				this.#env.post({
					type: "formula",
					id: message.id,
					layout
				});
				return;
			}
			case "describe": {
				const { scene, local } = this.locate(message.t);
				const timed = this.timed()[scene];
				this.#env.post({
					type: "described",
					id: message.id,
					text: timed === void 0 ? "" : require_src.describeMoment(timed, this.#sampleTime(timed, local))
				});
				return;
			}
			case "asset":
				this.#assetWaiters.get(message.key)?.(message.bitmap);
				this.#assetWaiters.delete(message.key);
				return;
			case "dispose":
				this.#disposed = true;
				this.#cancel();
				this.#renderer?.releaseLayers();
				return;
		}
	}
	now() {
		const c = this.#clock;
		if (!c.playing) return c.t;
		return Math.min(c.until, Math.max(0, c.t + (this.#env.now() - c.at) * c.rate));
	}
	#schedule() {
		if (this.#raf !== null || !this.#clock.playing || !this.#visible || this.#renderer === null) return;
		this.#raf = this.#env.requestFrame(() => {
			this.#raf = null;
			this.#safeDraw();
			if (this.#clock.playing && this.now() < this.#clock.until) this.#schedule();
		});
	}
	#safeDraw() {
		try {
			this.#draw();
		} catch (error) {
			if (this.#reportedError) return;
			this.#reportedError = true;
			this.#env.post({
				type: "error",
				message: `frame failed: ${error instanceof Error ? error.message : String(error)}`
			});
		}
	}
	#reportedError = false;
	#cancel() {
		if (this.#raf !== null) {
			this.#env.cancelFrame(this.#raf);
			this.#raf = null;
		}
	}
	#sampleTime(scene, t) {
		if (!this.#clock.playing && scene.model.spec.code) {
			const index = require_src.beatAt(scene, t);
			if (scene.beatStart[index] === t) return Math.max(t, (scene.beatStart[index + 1] ?? scene.duration) - 1);
		}
		return t;
	}
	#draw() {
		if (this.#renderer === null || !this.#visible) return;
		const t = this.now();
		if (t === this.#lastDrawn) return;
		this.#lastDrawn = t;
		const timed = this.timed();
		const { scene, local } = this.locate(t);
		const start = performance.now();
		if (scene < 0) {
			this.#renderer.render({
				camera: [
					0,
					0,
					1600,
					900
				],
				elements: [],
				pointer: null,
				eraser: null
			});
			return;
		}
		const list = require_src.displayList(timed[scene], require_src.frameAt(timed[scene], this.#sampleTime(timed[scene], local), { motion: this.#motion }));
		if (this.#renderer.render(list).rebuilt) this.#rebuilds += 1;
		this.#frames += 1;
		this.#frameTimes.push(performance.now() - start);
		if (this.#frameTimes.length > 600) this.#frameTimes.shift();
	}
	#sketch({ id, scene, beat, width, height, transparent }) {
		const timed = this.timed()[scene];
		if (!timed?.model.beats[beat]?.spec.code?.sketch || width <= 0 || height <= 0) return;
		try {
			const t = (timed.beatStart[beat + 1] ?? timed.duration) - .01;
			const frame = require_src.frameAt(timed, t);
			const list = require_src.displayList(timed, {
				...frame,
				items: frame.items.filter((item) => item.key.startsWith("sketch"))
			});
			const rect = require_src.unionAll(list.elements.map((el) => el.box));
			if (!rect) return;
			const camera = require_src.expand(rect, 14);
			const canvas = new OffscreenCanvas(width, height);
			new require_render_canvas.CanvasRenderer(canvas, {
				theme: require_src.THEMES[this.#theme],
				transparent
			}).render({
				...list,
				camera,
				eraser: null,
				pointer: null
			});
			const image = canvas.transferToImageBitmap();
			this.#env.post({
				type: "sketch",
				id,
				image,
				aspect: camera[2] / camera[3]
			}, [image]);
		} catch (error) {
			this.#env.post({
				type: "error",
				message: `sketch: ${String(error)}`
			});
		}
	}
	async #capture(id, at, width, height) {
		try {
			const timed = this.timed();
			const images = [];
			for (const t of at.slice(0, 8)) {
				const { scene, local } = this.locate(t);
				if (scene < 0) continue;
				const list = require_src.displayList(timed[scene], require_src.frameAt(timed[scene], local, { motion: this.#motion }));
				images.push(await require_render_canvas.captureFrame({
					...list,
					pointer: null
				}, width, height, {
					theme: require_src.THEMES[this.#theme],
					...this.#env.loadAsset === void 0 ? {} : { loadAsset: this.#env.loadAsset }
				}));
			}
			this.#env.post({
				type: "captured",
				id,
				images
			});
		} catch (error) {
			this.#env.post({
				type: "capture-failed",
				id,
				message: error instanceof Error ? error.message : String(error)
			});
		}
	}
	async #loadAsset(key) {
		if (key.startsWith("data:image/")) try {
			return await createImageBitmap(await (await fetch(key)).blob());
		} catch (error) {
			if (error instanceof Error) return null;
			throw error;
		}
		if (this.#env.loadAsset !== void 0) return this.#env.loadAsset(key);
		return new Promise((resolve) => {
			this.#assetWaiters.set(key, resolve);
			this.#env.post({
				type: "need-asset",
				key
			});
		});
	}
	stats() {
		const sorted = [...this.#frameTimes].sort((a, b) => a - b);
		const pick = (q) => sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
		return {
			frames: this.#frames,
			p50: pick(.5),
			p95: pick(.95),
			max: sorted[sorted.length - 1] ?? 0,
			rafActive: this.#raf !== null,
			rebuilds: this.#rebuilds
		};
	}
};

exports.RenderHost = RenderHost;
return module.exports; } });
