window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.page.js", deps: ["./client.workspace-reader-src-model.js","./client.workspace-reader-src-search.js","./client.client-follow-ups.js","./client.client-streams.js","./client.client-topic-title.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-new-id.js","./client.workspace-lecture-engine-src-code-types.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.board-page.js","./client.client-topic-icons.js","./client.client-page-places.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_model = require('./client.workspace-reader-src-model.js');
const require_reader = require('./client.workspace-reader-src-search.js');
const require_model$1 = require('./client.client-follow-ups.js');
const require_streams = require('./client.client-streams.js');
const require_title = require('./client.client-topic-title.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_new_id = require('./client.client-new-id.js');
const require_diff = require('./client.workspace-lecture-engine-src-code-types.js');
require('./client.client-ui-controls.module.css.js');
const require_glue = require('./client.client-ui-glue.js');
const require_board_page = require('./client.board-page.js');
const require_icons$1 = require('./client.client-topic-icons.js');
const require_places = require('./client.client-page-places.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
let _deepseek_ai_dsh_client_ui_primitives_client = require("@deepseek-ai/dsh-client-ui-primitives/client");

/*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function isBytes(a) {
	return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array";
}
function abytes(value, length, title = "") {
	const bytes = isBytes(value);
	const len = value?.length;
	const needsLen = length !== void 0;
	if (!bytes || needsLen && len !== length) {
		const prefix = title && `"${title}" `;
		const ofLen = needsLen ? ` of length ${length}` : "";
		const got = bytes ? `length=${len}` : `type=${typeof value}`;
		throw new Error(prefix + "expected Uint8Array" + ofLen + ", got " + got);
	}
	return value;
}
function aexists(instance, checkFinished = true) {
	if (instance.destroyed) throw new Error("Hash instance has been destroyed");
	if (checkFinished && instance.finished) throw new Error("Hash#digest() has already been called");
}
function aoutput(out, instance) {
	abytes(out, void 0, "digestInto() output");
	const min = instance.outputLen;
	if (out.length < min) throw new Error("\"digestInto() output\" expected to be of length >=" + min);
}
function clean(...arrays) {
	for (let i = 0; i < arrays.length; i++) arrays[i].fill(0);
}
function createView(arr) {
	return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
function rotr(word, shift) {
	return word << 32 - shift | word >>> shift;
}
const hasHexBuiltin = /* @__PURE__ */ (() => typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function")();
const hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function bytesToHex(bytes) {
	abytes(bytes);
	if (hasHexBuiltin) return bytes.toHex();
	let hex = "";
	for (let i = 0; i < bytes.length; i++) hex += hexes[bytes[i]];
	return hex;
}
function createHasher(hashCons, info = {}) {
	const hashC = (msg, opts) => hashCons(opts).update(msg).digest();
	const tmp = hashCons(void 0);
	hashC.outputLen = tmp.outputLen;
	hashC.blockLen = tmp.blockLen;
	hashC.create = (opts) => hashCons(opts);
	Object.assign(hashC, info);
	return Object.freeze(hashC);
}
const oidNist = (suffix) => ({ oid: Uint8Array.from([
	6,
	9,
	96,
	134,
	72,
	1,
	101,
	3,
	4,
	2,
	suffix
]) });

function Chi(a, b, c) {
	return a & b ^ ~a & c;
}
function Maj(a, b, c) {
	return a & b ^ a & c ^ b & c;
}
var HashMD = class {
	blockLen;
	outputLen;
	padOffset;
	isLE;
	buffer;
	view;
	finished = false;
	length = 0;
	pos = 0;
	destroyed = false;
	constructor(blockLen, outputLen, padOffset, isLE) {
		this.blockLen = blockLen;
		this.outputLen = outputLen;
		this.padOffset = padOffset;
		this.isLE = isLE;
		this.buffer = new Uint8Array(blockLen);
		this.view = createView(this.buffer);
	}
	update(data) {
		aexists(this);
		abytes(data);
		const { view, buffer, blockLen } = this;
		const len = data.length;
		for (let pos = 0; pos < len;) {
			const take = Math.min(blockLen - this.pos, len - pos);
			if (take === blockLen) {
				const dataView = createView(data);
				for (; blockLen <= len - pos; pos += blockLen) this.process(dataView, pos);
				continue;
			}
			buffer.set(data.subarray(pos, pos + take), this.pos);
			this.pos += take;
			pos += take;
			if (this.pos === blockLen) {
				this.process(view, 0);
				this.pos = 0;
			}
		}
		this.length += data.length;
		this.roundClean();
		return this;
	}
	digestInto(out) {
		aexists(this);
		aoutput(out, this);
		this.finished = true;
		const { buffer, view, blockLen, isLE } = this;
		let { pos } = this;
		buffer[pos++] = 128;
		clean(this.buffer.subarray(pos));
		if (this.padOffset > blockLen - pos) {
			this.process(view, 0);
			pos = 0;
		}
		for (let i = pos; i < blockLen; i++) buffer[i] = 0;
		view.setBigUint64(blockLen - 8, BigInt(this.length * 8), isLE);
		this.process(view, 0);
		const oview = createView(out);
		const len = this.outputLen;
		if (len % 4) throw new Error("_sha2: outputLen must be aligned to 32bit");
		const outLen = len / 4;
		const state = this.get();
		if (outLen > state.length) throw new Error("_sha2: outputLen bigger than state");
		for (let i = 0; i < outLen; i++) oview.setUint32(4 * i, state[i], isLE);
	}
	digest() {
		const { buffer, outputLen } = this;
		this.digestInto(buffer);
		const res = buffer.slice(0, outputLen);
		this.destroy();
		return res;
	}
	_cloneInto(to) {
		to ||= new this.constructor();
		to.set(...this.get());
		const { blockLen, buffer, length, finished, destroyed, pos } = this;
		to.destroyed = destroyed;
		to.finished = finished;
		to.length = length;
		to.pos = pos;
		if (length % blockLen) to.buffer.set(buffer);
		return to;
	}
	clone() {
		return this._cloneInto();
	}
};
const SHA256_IV = /* @__PURE__ */ Uint32Array.from([
	1779033703,
	3144134277,
	1013904242,
	2773480762,
	1359893119,
	2600822924,
	528734635,
	1541459225
]);

const SHA256_K = /* @__PURE__ */ Uint32Array.from([
	1116352408,
	1899447441,
	3049323471,
	3921009573,
	961987163,
	1508970993,
	2453635748,
	2870763221,
	3624381080,
	310598401,
	607225278,
	1426881987,
	1925078388,
	2162078206,
	2614888103,
	3248222580,
	3835390401,
	4022224774,
	264347078,
	604807628,
	770255983,
	1249150122,
	1555081692,
	1996064986,
	2554220882,
	2821834349,
	2952996808,
	3210313671,
	3336571891,
	3584528711,
	113926993,
	338241895,
	666307205,
	773529912,
	1294757372,
	1396182291,
	1695183700,
	1986661051,
	2177026350,
	2456956037,
	2730485921,
	2820302411,
	3259730800,
	3345764771,
	3516065817,
	3600352804,
	4094571909,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	1322822218,
	1537002063,
	1747873779,
	1955562222,
	2024104815,
	2227730452,
	2361852424,
	2428436474,
	2756734187,
	3204031479,
	3329325298
]);
const SHA256_W = /* @__PURE__ */ new Uint32Array(64);
var SHA2_32B = class extends HashMD {
	constructor(outputLen) {
		super(64, outputLen, 8, false);
	}
	get() {
		const { A, B, C, D, E, F, G, H } = this;
		return [
			A,
			B,
			C,
			D,
			E,
			F,
			G,
			H
		];
	}
	set(A, B, C, D, E, F, G, H) {
		this.A = A | 0;
		this.B = B | 0;
		this.C = C | 0;
		this.D = D | 0;
		this.E = E | 0;
		this.F = F | 0;
		this.G = G | 0;
		this.H = H | 0;
	}
	process(view, offset) {
		for (let i = 0; i < 16; i++, offset += 4) SHA256_W[i] = view.getUint32(offset, false);
		for (let i = 16; i < 64; i++) {
			const W15 = SHA256_W[i - 15];
			const W2 = SHA256_W[i - 2];
			const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
			const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
			SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
		}
		let { A, B, C, D, E, F, G, H } = this;
		for (let i = 0; i < 64; i++) {
			const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
			const T1 = H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i] | 0;
			const T2 = (rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22)) + Maj(A, B, C) | 0;
			H = G;
			G = F;
			F = E;
			E = D + T1 | 0;
			D = C;
			C = B;
			B = A;
			A = T1 + T2 | 0;
		}
		A = A + this.A | 0;
		B = B + this.B | 0;
		C = C + this.C | 0;
		D = D + this.D | 0;
		E = E + this.E | 0;
		F = F + this.F | 0;
		G = G + this.G | 0;
		H = H + this.H | 0;
		this.set(A, B, C, D, E, F, G, H);
	}
	roundClean() {
		clean(SHA256_W);
	}
	destroy() {
		this.set(0, 0, 0, 0, 0, 0, 0, 0);
		clean(this.buffer);
	}
};
var _SHA256 = class extends SHA2_32B {
	A = SHA256_IV[0] | 0;
	B = SHA256_IV[1] | 0;
	C = SHA256_IV[2] | 0;
	D = SHA256_IV[3] | 0;
	E = SHA256_IV[4] | 0;
	F = SHA256_IV[5] | 0;
	G = SHA256_IV[6] | 0;
	H = SHA256_IV[7] | 0;
	constructor() {
		super(32);
	}
};
const sha256 = /* @__PURE__ */ createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1));

function textHash(text) {
	return bytesToHex(sha256(new TextEncoder().encode(text)));
}
function boundary(text, at) {
	return Number.isSafeInteger(at) && at >= 0 && at <= text.length && !(at && at < text.length && /[\uD800-\uDBFF]/u.test(text[at - 1]) && /[\uDC00-\uDFFF]/u.test(text[at]));
}
function quote(shard, start, end) {
	const { text, textHash } = shard;
	if (start >= end || !boundary(text, start) || !boundary(text, end)) throw new RangeError("Invalid UTF-16 span");
	const left = Math.max(0, start - 64), right = Math.min(text.length, end + 64);
	return {
		start,
		end,
		textHash,
		exact: text.slice(start, end),
		prefix: text.slice(boundary(text, left) ? left : left + 1, start),
		suffix: text.slice(end, boundary(text, right) ? right : right - 1)
	};
}

function sameRevision(a, b) {
	return a.documentId === b.documentId && a.revision === b.revision && a.rendition === b.rendition;
}
function canUpgradeSigns(value, edition) {
	return value.projectionId === require_model.PRIOR_PDF_PROJECTION && edition.projectionId === require_model.PDF_PROJECTION && edition.format === "pdf";
}
function anchor(edition, parts) {
	const { documentId, revision, rendition, projectionId } = edition;
	return require_model.AnchorSchema.parse({
		documentId,
		revision,
		rendition,
		projectionId,
		parts
	});
}
function lineBoxes(boxes) {
	const lines = [];
	for (const b of boxes) {
		const a = lines.at(-1);
		const h = b[3] - b[1];
		if (a && Math.abs(a[1] - b[1]) < h * .35 && Math.abs(a[3] - b[3]) < h * .35 && b[0] - a[2] < .025 && a[0] - b[2] < .025) {
			a[0] = Math.min(a[0], b[0]);
			a[1] = Math.min(a[1], b[1]);
			a[2] = Math.max(a[2], b[2]);
			a[3] = Math.max(a[3], b[3]);
		} else lines.push([...b]);
	}
	return lines;
}
function covered(page, span) {
	return page.runs.filter((r) => r.end > span.start && r.start < span.end && page.text.slice(r.start, r.end).trim());
}
function measuredBox(run, span) {
	const a = run.advances;
	if (!a) return run.box;
	const [l, t, r, b] = run.box;
	const start = span.start > run.start ? a[span.start - run.start - 1] : 0;
	const end = span.end < run.end ? a[span.end - run.start - 1] : 1;
	return start < end ? [
		l + (r - l) * start,
		t,
		l + (r - l) * end,
		b
	] : run.box;
}
function pagePart(page, span, boxes, label) {
	const runs = covered(page, span);
	return {
		kind: "page",
		page: page.page,
		items: runs.map((r) => r.item),
		quote: quote(page, span.start, span.end),
		boxes: lineBoxes(boxes ?? runs.map((r) => measuredBox(r, span))),
		...label !== void 0 && { label }
	};
}
function flowPart(shard, span) {
	const line = shard.line + (shard.text.slice(0, span.start).match(/\r\n?|\n/gu)?.length ?? 0);
	return {
		kind: "flow",
		unit: shard.unit,
		line,
		quote: quote(shard, span.start, span.end),
		source: {
			absoluteStart: shard.absoluteStart + span.start,
			absoluteEnd: shard.absoluteStart + span.end
		}
	};
}
function flowSelection(block, leaves) {
	let start = block.text.length, end = 0;
	for (const leaf of leaves) {
		if (leaf.start >= leaf.end) continue;
		start = Math.min(start, leaf.start);
		end = Math.max(end, leaf.end);
	}
	if (start >= end) return;
	const selected = block.text.slice(start, end);
	start += selected.length - selected.trimStart().length;
	end -= selected.length - selected.trimEnd().length;
	return start < end ? flowPart(block, {
		start,
		end
	}) : void 0;
}
function wholePage([left, top, right, bottom]) {
	return (right - left) * (bottom - top) >= .98;
}
const FEW_LINES = 8;
function litBoxes(part, length) {
	if (!part.quote) return part.boxes.filter((box) => !wholePage(box));
	return part.boxes.length > FEW_LINES && (length === void 0 || part.quote.exact.length > length * .6) ? [] : part.boxes;
}

function union(rows) {
	const box = [
		1,
		1,
		0,
		0
	];
	for (const { box: [l, t, r, b] } of rows) {
		box[0] = Math.min(box[0], l);
		box[1] = Math.min(box[1], t);
		box[2] = Math.max(box[2], r);
		box[3] = Math.max(box[3], b);
	}
	return box;
}
function pageLayout(page) {
	if (page.quality === "no-text" || page.quality === "failed") return {
		lines: [],
		columns: []
	};
	const rows = [];
	for (const run of page.runs) {
		const { start, end, box } = run;
		if (!page.text.slice(start, end).trim()) continue;
		const last = rows.at(-1), prev = last?.box;
		const adjacent = prev && box[0] >= prev[2] - .002 && box[0] - prev[2] < .009;
		if (last && prev && Math.min(prev[3], box[3]) - Math.max(prev[1], box[1]) >= Math.min(prev[3] - prev[1], box[3] - box[1]) * (adjacent ? .05 : .4) && Math.max(box[0] - prev[2], prev[0] - box[2]) < .025 && !/[^\t ]/u.test(page.text.slice(last.end, start))) {
			last.end = end;
			last.box = [
				Math.min(prev[0], box[0]),
				Math.min(prev[1], box[1]),
				Math.max(prev[2], box[2]),
				Math.max(prev[3], box[3])
			];
		} else rows.push({
			number: 0,
			start,
			end,
			text: "",
			box
		});
	}
	for (const row of rows) row.text = page.text.slice(row.start, row.end);
	rows.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
	const ordered = [], band = [], columns = [], full = [];
	const left = (line) => line.box[0] < .48;
	function flushFull() {
		if (full.length) {
			columns.push(union(full));
			ordered.push(...full);
			full.length = 0;
		}
	}
	function flush() {
		const long = band.filter((r) => r.box[2] - r.box[0] > .17);
		const n = long.filter(left).length;
		if (n >= 3 && long.length - n >= 3) {
			flushFull();
			const l = band.filter(left), r = band.filter((line) => !left(line));
			columns.push(union(l), union(r));
			ordered.push(...l, ...r);
		} else full.push(...band);
		band.length = 0;
	}
	for (const row of rows) if (row.box[0] < .45 && row.box[2] > .55) {
		flush();
		full.push(row);
	} else band.push(row);
	flush();
	flushFull();
	ordered.forEach((r, i) => {
		r.number = i + 1;
	});
	return {
		lines: ordered,
		columns
	};
}

const emptyOptions = {};
function toString(value, options) {
	const settings = options || emptyOptions;
	return one(value, typeof settings.includeImageAlt === "boolean" ? settings.includeImageAlt : true, typeof settings.includeHtml === "boolean" ? settings.includeHtml : true);
}
function one(value, includeImageAlt, includeHtml) {
	if (node(value)) {
		if ("value" in value) return value.type === "html" && !includeHtml ? "" : value.value;
		if (includeImageAlt && "alt" in value && value.alt) return value.alt;
		if ("children" in value) return all(value.children, includeImageAlt, includeHtml);
	}
	if (Array.isArray(value)) return all(value, includeImageAlt, includeHtml);
	return "";
}
function all(values, includeImageAlt, includeHtml) {
	const result = [];
	let index = -1;
	while (++index < values.length) result[index] = one(values[index], includeImageAlt, includeHtml);
	return result.join("");
}
function node(value) {
	return Boolean(value && typeof value === "object");
}

const characterEntities = {
	AElig: "Æ",
	AMP: "&",
	Aacute: "Á",
	Abreve: "Ă",
	Acirc: "Â",
	Acy: "А",
	Afr: "𝔄",
	Agrave: "À",
	Alpha: "Α",
	Amacr: "Ā",
	And: "⩓",
	Aogon: "Ą",
	Aopf: "𝔸",
	ApplyFunction: "⁡",
	Aring: "Å",
	Ascr: "𝒜",
	Assign: "≔",
	Atilde: "Ã",
	Auml: "Ä",
	Backslash: "∖",
	Barv: "⫧",
	Barwed: "⌆",
	Bcy: "Б",
	Because: "∵",
	Bernoullis: "ℬ",
	Beta: "Β",
	Bfr: "𝔅",
	Bopf: "𝔹",
	Breve: "˘",
	Bscr: "ℬ",
	Bumpeq: "≎",
	CHcy: "Ч",
	COPY: "©",
	Cacute: "Ć",
	Cap: "⋒",
	CapitalDifferentialD: "ⅅ",
	Cayleys: "ℭ",
	Ccaron: "Č",
	Ccedil: "Ç",
	Ccirc: "Ĉ",
	Cconint: "∰",
	Cdot: "Ċ",
	Cedilla: "¸",
	CenterDot: "·",
	Cfr: "ℭ",
	Chi: "Χ",
	CircleDot: "⊙",
	CircleMinus: "⊖",
	CirclePlus: "⊕",
	CircleTimes: "⊗",
	ClockwiseContourIntegral: "∲",
	CloseCurlyDoubleQuote: "”",
	CloseCurlyQuote: "’",
	Colon: "∷",
	Colone: "⩴",
	Congruent: "≡",
	Conint: "∯",
	ContourIntegral: "∮",
	Copf: "ℂ",
	Coproduct: "∐",
	CounterClockwiseContourIntegral: "∳",
	Cross: "⨯",
	Cscr: "𝒞",
	Cup: "⋓",
	CupCap: "≍",
	DD: "ⅅ",
	DDotrahd: "⤑",
	DJcy: "Ђ",
	DScy: "Ѕ",
	DZcy: "Џ",
	Dagger: "‡",
	Darr: "↡",
	Dashv: "⫤",
	Dcaron: "Ď",
	Dcy: "Д",
	Del: "∇",
	Delta: "Δ",
	Dfr: "𝔇",
	DiacriticalAcute: "´",
	DiacriticalDot: "˙",
	DiacriticalDoubleAcute: "˝",
	DiacriticalGrave: "`",
	DiacriticalTilde: "˜",
	Diamond: "⋄",
	DifferentialD: "ⅆ",
	Dopf: "𝔻",
	Dot: "¨",
	DotDot: "⃜",
	DotEqual: "≐",
	DoubleContourIntegral: "∯",
	DoubleDot: "¨",
	DoubleDownArrow: "⇓",
	DoubleLeftArrow: "⇐",
	DoubleLeftRightArrow: "⇔",
	DoubleLeftTee: "⫤",
	DoubleLongLeftArrow: "⟸",
	DoubleLongLeftRightArrow: "⟺",
	DoubleLongRightArrow: "⟹",
	DoubleRightArrow: "⇒",
	DoubleRightTee: "⊨",
	DoubleUpArrow: "⇑",
	DoubleUpDownArrow: "⇕",
	DoubleVerticalBar: "∥",
	DownArrow: "↓",
	DownArrowBar: "⤓",
	DownArrowUpArrow: "⇵",
	DownBreve: "̑",
	DownLeftRightVector: "⥐",
	DownLeftTeeVector: "⥞",
	DownLeftVector: "↽",
	DownLeftVectorBar: "⥖",
	DownRightTeeVector: "⥟",
	DownRightVector: "⇁",
	DownRightVectorBar: "⥗",
	DownTee: "⊤",
	DownTeeArrow: "↧",
	Downarrow: "⇓",
	Dscr: "𝒟",
	Dstrok: "Đ",
	ENG: "Ŋ",
	ETH: "Ð",
	Eacute: "É",
	Ecaron: "Ě",
	Ecirc: "Ê",
	Ecy: "Э",
	Edot: "Ė",
	Efr: "𝔈",
	Egrave: "È",
	Element: "∈",
	Emacr: "Ē",
	EmptySmallSquare: "◻",
	EmptyVerySmallSquare: "▫",
	Eogon: "Ę",
	Eopf: "𝔼",
	Epsilon: "Ε",
	Equal: "⩵",
	EqualTilde: "≂",
	Equilibrium: "⇌",
	Escr: "ℰ",
	Esim: "⩳",
	Eta: "Η",
	Euml: "Ë",
	Exists: "∃",
	ExponentialE: "ⅇ",
	Fcy: "Ф",
	Ffr: "𝔉",
	FilledSmallSquare: "◼",
	FilledVerySmallSquare: "▪",
	Fopf: "𝔽",
	ForAll: "∀",
	Fouriertrf: "ℱ",
	Fscr: "ℱ",
	GJcy: "Ѓ",
	GT: ">",
	Gamma: "Γ",
	Gammad: "Ϝ",
	Gbreve: "Ğ",
	Gcedil: "Ģ",
	Gcirc: "Ĝ",
	Gcy: "Г",
	Gdot: "Ġ",
	Gfr: "𝔊",
	Gg: "⋙",
	Gopf: "𝔾",
	GreaterEqual: "≥",
	GreaterEqualLess: "⋛",
	GreaterFullEqual: "≧",
	GreaterGreater: "⪢",
	GreaterLess: "≷",
	GreaterSlantEqual: "⩾",
	GreaterTilde: "≳",
	Gscr: "𝒢",
	Gt: "≫",
	HARDcy: "Ъ",
	Hacek: "ˇ",
	Hat: "^",
	Hcirc: "Ĥ",
	Hfr: "ℌ",
	HilbertSpace: "ℋ",
	Hopf: "ℍ",
	HorizontalLine: "─",
	Hscr: "ℋ",
	Hstrok: "Ħ",
	HumpDownHump: "≎",
	HumpEqual: "≏",
	IEcy: "Е",
	IJlig: "Ĳ",
	IOcy: "Ё",
	Iacute: "Í",
	Icirc: "Î",
	Icy: "И",
	Idot: "İ",
	Ifr: "ℑ",
	Igrave: "Ì",
	Im: "ℑ",
	Imacr: "Ī",
	ImaginaryI: "ⅈ",
	Implies: "⇒",
	Int: "∬",
	Integral: "∫",
	Intersection: "⋂",
	InvisibleComma: "⁣",
	InvisibleTimes: "⁢",
	Iogon: "Į",
	Iopf: "𝕀",
	Iota: "Ι",
	Iscr: "ℐ",
	Itilde: "Ĩ",
	Iukcy: "І",
	Iuml: "Ï",
	Jcirc: "Ĵ",
	Jcy: "Й",
	Jfr: "𝔍",
	Jopf: "𝕁",
	Jscr: "𝒥",
	Jsercy: "Ј",
	Jukcy: "Є",
	KHcy: "Х",
	KJcy: "Ќ",
	Kappa: "Κ",
	Kcedil: "Ķ",
	Kcy: "К",
	Kfr: "𝔎",
	Kopf: "𝕂",
	Kscr: "𝒦",
	LJcy: "Љ",
	LT: "<",
	Lacute: "Ĺ",
	Lambda: "Λ",
	Lang: "⟪",
	Laplacetrf: "ℒ",
	Larr: "↞",
	Lcaron: "Ľ",
	Lcedil: "Ļ",
	Lcy: "Л",
	LeftAngleBracket: "⟨",
	LeftArrow: "←",
	LeftArrowBar: "⇤",
	LeftArrowRightArrow: "⇆",
	LeftCeiling: "⌈",
	LeftDoubleBracket: "⟦",
	LeftDownTeeVector: "⥡",
	LeftDownVector: "⇃",
	LeftDownVectorBar: "⥙",
	LeftFloor: "⌊",
	LeftRightArrow: "↔",
	LeftRightVector: "⥎",
	LeftTee: "⊣",
	LeftTeeArrow: "↤",
	LeftTeeVector: "⥚",
	LeftTriangle: "⊲",
	LeftTriangleBar: "⧏",
	LeftTriangleEqual: "⊴",
	LeftUpDownVector: "⥑",
	LeftUpTeeVector: "⥠",
	LeftUpVector: "↿",
	LeftUpVectorBar: "⥘",
	LeftVector: "↼",
	LeftVectorBar: "⥒",
	Leftarrow: "⇐",
	Leftrightarrow: "⇔",
	LessEqualGreater: "⋚",
	LessFullEqual: "≦",
	LessGreater: "≶",
	LessLess: "⪡",
	LessSlantEqual: "⩽",
	LessTilde: "≲",
	Lfr: "𝔏",
	Ll: "⋘",
	Lleftarrow: "⇚",
	Lmidot: "Ŀ",
	LongLeftArrow: "⟵",
	LongLeftRightArrow: "⟷",
	LongRightArrow: "⟶",
	Longleftarrow: "⟸",
	Longleftrightarrow: "⟺",
	Longrightarrow: "⟹",
	Lopf: "𝕃",
	LowerLeftArrow: "↙",
	LowerRightArrow: "↘",
	Lscr: "ℒ",
	Lsh: "↰",
	Lstrok: "Ł",
	Lt: "≪",
	Map: "⤅",
	Mcy: "М",
	MediumSpace: " ",
	Mellintrf: "ℳ",
	Mfr: "𝔐",
	MinusPlus: "∓",
	Mopf: "𝕄",
	Mscr: "ℳ",
	Mu: "Μ",
	NJcy: "Њ",
	Nacute: "Ń",
	Ncaron: "Ň",
	Ncedil: "Ņ",
	Ncy: "Н",
	NegativeMediumSpace: "​",
	NegativeThickSpace: "​",
	NegativeThinSpace: "​",
	NegativeVeryThinSpace: "​",
	NestedGreaterGreater: "≫",
	NestedLessLess: "≪",
	NewLine: "\n",
	Nfr: "𝔑",
	NoBreak: "⁠",
	NonBreakingSpace: "\xA0",
	Nopf: "ℕ",
	Not: "⫬",
	NotCongruent: "≢",
	NotCupCap: "≭",
	NotDoubleVerticalBar: "∦",
	NotElement: "∉",
	NotEqual: "≠",
	NotEqualTilde: "≂̸",
	NotExists: "∄",
	NotGreater: "≯",
	NotGreaterEqual: "≱",
	NotGreaterFullEqual: "≧̸",
	NotGreaterGreater: "≫̸",
	NotGreaterLess: "≹",
	NotGreaterSlantEqual: "⩾̸",
	NotGreaterTilde: "≵",
	NotHumpDownHump: "≎̸",
	NotHumpEqual: "≏̸",
	NotLeftTriangle: "⋪",
	NotLeftTriangleBar: "⧏̸",
	NotLeftTriangleEqual: "⋬",
	NotLess: "≮",
	NotLessEqual: "≰",
	NotLessGreater: "≸",
	NotLessLess: "≪̸",
	NotLessSlantEqual: "⩽̸",
	NotLessTilde: "≴",
	NotNestedGreaterGreater: "⪢̸",
	NotNestedLessLess: "⪡̸",
	NotPrecedes: "⊀",
	NotPrecedesEqual: "⪯̸",
	NotPrecedesSlantEqual: "⋠",
	NotReverseElement: "∌",
	NotRightTriangle: "⋫",
	NotRightTriangleBar: "⧐̸",
	NotRightTriangleEqual: "⋭",
	NotSquareSubset: "⊏̸",
	NotSquareSubsetEqual: "⋢",
	NotSquareSuperset: "⊐̸",
	NotSquareSupersetEqual: "⋣",
	NotSubset: "⊂⃒",
	NotSubsetEqual: "⊈",
	NotSucceeds: "⊁",
	NotSucceedsEqual: "⪰̸",
	NotSucceedsSlantEqual: "⋡",
	NotSucceedsTilde: "≿̸",
	NotSuperset: "⊃⃒",
	NotSupersetEqual: "⊉",
	NotTilde: "≁",
	NotTildeEqual: "≄",
	NotTildeFullEqual: "≇",
	NotTildeTilde: "≉",
	NotVerticalBar: "∤",
	Nscr: "𝒩",
	Ntilde: "Ñ",
	Nu: "Ν",
	OElig: "Œ",
	Oacute: "Ó",
	Ocirc: "Ô",
	Ocy: "О",
	Odblac: "Ő",
	Ofr: "𝔒",
	Ograve: "Ò",
	Omacr: "Ō",
	Omega: "Ω",
	Omicron: "Ο",
	Oopf: "𝕆",
	OpenCurlyDoubleQuote: "“",
	OpenCurlyQuote: "‘",
	Or: "⩔",
	Oscr: "𝒪",
	Oslash: "Ø",
	Otilde: "Õ",
	Otimes: "⨷",
	Ouml: "Ö",
	OverBar: "‾",
	OverBrace: "⏞",
	OverBracket: "⎴",
	OverParenthesis: "⏜",
	PartialD: "∂",
	Pcy: "П",
	Pfr: "𝔓",
	Phi: "Φ",
	Pi: "Π",
	PlusMinus: "±",
	Poincareplane: "ℌ",
	Popf: "ℙ",
	Pr: "⪻",
	Precedes: "≺",
	PrecedesEqual: "⪯",
	PrecedesSlantEqual: "≼",
	PrecedesTilde: "≾",
	Prime: "″",
	Product: "∏",
	Proportion: "∷",
	Proportional: "∝",
	Pscr: "𝒫",
	Psi: "Ψ",
	QUOT: "\"",
	Qfr: "𝔔",
	Qopf: "ℚ",
	Qscr: "𝒬",
	RBarr: "⤐",
	REG: "®",
	Racute: "Ŕ",
	Rang: "⟫",
	Rarr: "↠",
	Rarrtl: "⤖",
	Rcaron: "Ř",
	Rcedil: "Ŗ",
	Rcy: "Р",
	Re: "ℜ",
	ReverseElement: "∋",
	ReverseEquilibrium: "⇋",
	ReverseUpEquilibrium: "⥯",
	Rfr: "ℜ",
	Rho: "Ρ",
	RightAngleBracket: "⟩",
	RightArrow: "→",
	RightArrowBar: "⇥",
	RightArrowLeftArrow: "⇄",
	RightCeiling: "⌉",
	RightDoubleBracket: "⟧",
	RightDownTeeVector: "⥝",
	RightDownVector: "⇂",
	RightDownVectorBar: "⥕",
	RightFloor: "⌋",
	RightTee: "⊢",
	RightTeeArrow: "↦",
	RightTeeVector: "⥛",
	RightTriangle: "⊳",
	RightTriangleBar: "⧐",
	RightTriangleEqual: "⊵",
	RightUpDownVector: "⥏",
	RightUpTeeVector: "⥜",
	RightUpVector: "↾",
	RightUpVectorBar: "⥔",
	RightVector: "⇀",
	RightVectorBar: "⥓",
	Rightarrow: "⇒",
	Ropf: "ℝ",
	RoundImplies: "⥰",
	Rrightarrow: "⇛",
	Rscr: "ℛ",
	Rsh: "↱",
	RuleDelayed: "⧴",
	SHCHcy: "Щ",
	SHcy: "Ш",
	SOFTcy: "Ь",
	Sacute: "Ś",
	Sc: "⪼",
	Scaron: "Š",
	Scedil: "Ş",
	Scirc: "Ŝ",
	Scy: "С",
	Sfr: "𝔖",
	ShortDownArrow: "↓",
	ShortLeftArrow: "←",
	ShortRightArrow: "→",
	ShortUpArrow: "↑",
	Sigma: "Σ",
	SmallCircle: "∘",
	Sopf: "𝕊",
	Sqrt: "√",
	Square: "□",
	SquareIntersection: "⊓",
	SquareSubset: "⊏",
	SquareSubsetEqual: "⊑",
	SquareSuperset: "⊐",
	SquareSupersetEqual: "⊒",
	SquareUnion: "⊔",
	Sscr: "𝒮",
	Star: "⋆",
	Sub: "⋐",
	Subset: "⋐",
	SubsetEqual: "⊆",
	Succeeds: "≻",
	SucceedsEqual: "⪰",
	SucceedsSlantEqual: "≽",
	SucceedsTilde: "≿",
	SuchThat: "∋",
	Sum: "∑",
	Sup: "⋑",
	Superset: "⊃",
	SupersetEqual: "⊇",
	Supset: "⋑",
	THORN: "Þ",
	TRADE: "™",
	TSHcy: "Ћ",
	TScy: "Ц",
	Tab: "	",
	Tau: "Τ",
	Tcaron: "Ť",
	Tcedil: "Ţ",
	Tcy: "Т",
	Tfr: "𝔗",
	Therefore: "∴",
	Theta: "Θ",
	ThickSpace: "  ",
	ThinSpace: " ",
	Tilde: "∼",
	TildeEqual: "≃",
	TildeFullEqual: "≅",
	TildeTilde: "≈",
	Topf: "𝕋",
	TripleDot: "⃛",
	Tscr: "𝒯",
	Tstrok: "Ŧ",
	Uacute: "Ú",
	Uarr: "↟",
	Uarrocir: "⥉",
	Ubrcy: "Ў",
	Ubreve: "Ŭ",
	Ucirc: "Û",
	Ucy: "У",
	Udblac: "Ű",
	Ufr: "𝔘",
	Ugrave: "Ù",
	Umacr: "Ū",
	UnderBar: "_",
	UnderBrace: "⏟",
	UnderBracket: "⎵",
	UnderParenthesis: "⏝",
	Union: "⋃",
	UnionPlus: "⊎",
	Uogon: "Ų",
	Uopf: "𝕌",
	UpArrow: "↑",
	UpArrowBar: "⤒",
	UpArrowDownArrow: "⇅",
	UpDownArrow: "↕",
	UpEquilibrium: "⥮",
	UpTee: "⊥",
	UpTeeArrow: "↥",
	Uparrow: "⇑",
	Updownarrow: "⇕",
	UpperLeftArrow: "↖",
	UpperRightArrow: "↗",
	Upsi: "ϒ",
	Upsilon: "Υ",
	Uring: "Ů",
	Uscr: "𝒰",
	Utilde: "Ũ",
	Uuml: "Ü",
	VDash: "⊫",
	Vbar: "⫫",
	Vcy: "В",
	Vdash: "⊩",
	Vdashl: "⫦",
	Vee: "⋁",
	Verbar: "‖",
	Vert: "‖",
	VerticalBar: "∣",
	VerticalLine: "|",
	VerticalSeparator: "❘",
	VerticalTilde: "≀",
	VeryThinSpace: " ",
	Vfr: "𝔙",
	Vopf: "𝕍",
	Vscr: "𝒱",
	Vvdash: "⊪",
	Wcirc: "Ŵ",
	Wedge: "⋀",
	Wfr: "𝔚",
	Wopf: "𝕎",
	Wscr: "𝒲",
	Xfr: "𝔛",
	Xi: "Ξ",
	Xopf: "𝕏",
	Xscr: "𝒳",
	YAcy: "Я",
	YIcy: "Ї",
	YUcy: "Ю",
	Yacute: "Ý",
	Ycirc: "Ŷ",
	Ycy: "Ы",
	Yfr: "𝔜",
	Yopf: "𝕐",
	Yscr: "𝒴",
	Yuml: "Ÿ",
	ZHcy: "Ж",
	Zacute: "Ź",
	Zcaron: "Ž",
	Zcy: "З",
	Zdot: "Ż",
	ZeroWidthSpace: "​",
	Zeta: "Ζ",
	Zfr: "ℨ",
	Zopf: "ℤ",
	Zscr: "𝒵",
	aacute: "á",
	abreve: "ă",
	ac: "∾",
	acE: "∾̳",
	acd: "∿",
	acirc: "â",
	acute: "´",
	acy: "а",
	aelig: "æ",
	af: "⁡",
	afr: "𝔞",
	agrave: "à",
	alefsym: "ℵ",
	aleph: "ℵ",
	alpha: "α",
	amacr: "ā",
	amalg: "⨿",
	amp: "&",
	and: "∧",
	andand: "⩕",
	andd: "⩜",
	andslope: "⩘",
	andv: "⩚",
	ang: "∠",
	ange: "⦤",
	angle: "∠",
	angmsd: "∡",
	angmsdaa: "⦨",
	angmsdab: "⦩",
	angmsdac: "⦪",
	angmsdad: "⦫",
	angmsdae: "⦬",
	angmsdaf: "⦭",
	angmsdag: "⦮",
	angmsdah: "⦯",
	angrt: "∟",
	angrtvb: "⊾",
	angrtvbd: "⦝",
	angsph: "∢",
	angst: "Å",
	angzarr: "⍼",
	aogon: "ą",
	aopf: "𝕒",
	ap: "≈",
	apE: "⩰",
	apacir: "⩯",
	ape: "≊",
	apid: "≋",
	apos: "'",
	approx: "≈",
	approxeq: "≊",
	aring: "å",
	ascr: "𝒶",
	ast: "*",
	asymp: "≈",
	asympeq: "≍",
	atilde: "ã",
	auml: "ä",
	awconint: "∳",
	awint: "⨑",
	bNot: "⫭",
	backcong: "≌",
	backepsilon: "϶",
	backprime: "‵",
	backsim: "∽",
	backsimeq: "⋍",
	barvee: "⊽",
	barwed: "⌅",
	barwedge: "⌅",
	bbrk: "⎵",
	bbrktbrk: "⎶",
	bcong: "≌",
	bcy: "б",
	bdquo: "„",
	becaus: "∵",
	because: "∵",
	bemptyv: "⦰",
	bepsi: "϶",
	bernou: "ℬ",
	beta: "β",
	beth: "ℶ",
	between: "≬",
	bfr: "𝔟",
	bigcap: "⋂",
	bigcirc: "◯",
	bigcup: "⋃",
	bigodot: "⨀",
	bigoplus: "⨁",
	bigotimes: "⨂",
	bigsqcup: "⨆",
	bigstar: "★",
	bigtriangledown: "▽",
	bigtriangleup: "△",
	biguplus: "⨄",
	bigvee: "⋁",
	bigwedge: "⋀",
	bkarow: "⤍",
	blacklozenge: "⧫",
	blacksquare: "▪",
	blacktriangle: "▴",
	blacktriangledown: "▾",
	blacktriangleleft: "◂",
	blacktriangleright: "▸",
	blank: "␣",
	blk12: "▒",
	blk14: "░",
	blk34: "▓",
	block: "█",
	bne: "=⃥",
	bnequiv: "≡⃥",
	bnot: "⌐",
	bopf: "𝕓",
	bot: "⊥",
	bottom: "⊥",
	bowtie: "⋈",
	boxDL: "╗",
	boxDR: "╔",
	boxDl: "╖",
	boxDr: "╓",
	boxH: "═",
	boxHD: "╦",
	boxHU: "╩",
	boxHd: "╤",
	boxHu: "╧",
	boxUL: "╝",
	boxUR: "╚",
	boxUl: "╜",
	boxUr: "╙",
	boxV: "║",
	boxVH: "╬",
	boxVL: "╣",
	boxVR: "╠",
	boxVh: "╫",
	boxVl: "╢",
	boxVr: "╟",
	boxbox: "⧉",
	boxdL: "╕",
	boxdR: "╒",
	boxdl: "┐",
	boxdr: "┌",
	boxh: "─",
	boxhD: "╥",
	boxhU: "╨",
	boxhd: "┬",
	boxhu: "┴",
	boxminus: "⊟",
	boxplus: "⊞",
	boxtimes: "⊠",
	boxuL: "╛",
	boxuR: "╘",
	boxul: "┘",
	boxur: "└",
	boxv: "│",
	boxvH: "╪",
	boxvL: "╡",
	boxvR: "╞",
	boxvh: "┼",
	boxvl: "┤",
	boxvr: "├",
	bprime: "‵",
	breve: "˘",
	brvbar: "¦",
	bscr: "𝒷",
	bsemi: "⁏",
	bsim: "∽",
	bsime: "⋍",
	bsol: "\\",
	bsolb: "⧅",
	bsolhsub: "⟈",
	bull: "•",
	bullet: "•",
	bump: "≎",
	bumpE: "⪮",
	bumpe: "≏",
	bumpeq: "≏",
	cacute: "ć",
	cap: "∩",
	capand: "⩄",
	capbrcup: "⩉",
	capcap: "⩋",
	capcup: "⩇",
	capdot: "⩀",
	caps: "∩︀",
	caret: "⁁",
	caron: "ˇ",
	ccaps: "⩍",
	ccaron: "č",
	ccedil: "ç",
	ccirc: "ĉ",
	ccups: "⩌",
	ccupssm: "⩐",
	cdot: "ċ",
	cedil: "¸",
	cemptyv: "⦲",
	cent: "¢",
	centerdot: "·",
	cfr: "𝔠",
	chcy: "ч",
	check: "✓",
	checkmark: "✓",
	chi: "χ",
	cir: "○",
	cirE: "⧃",
	circ: "ˆ",
	circeq: "≗",
	circlearrowleft: "↺",
	circlearrowright: "↻",
	circledR: "®",
	circledS: "Ⓢ",
	circledast: "⊛",
	circledcirc: "⊚",
	circleddash: "⊝",
	cire: "≗",
	cirfnint: "⨐",
	cirmid: "⫯",
	cirscir: "⧂",
	clubs: "♣",
	clubsuit: "♣",
	colon: ":",
	colone: "≔",
	coloneq: "≔",
	comma: ",",
	commat: "@",
	comp: "∁",
	compfn: "∘",
	complement: "∁",
	complexes: "ℂ",
	cong: "≅",
	congdot: "⩭",
	conint: "∮",
	copf: "𝕔",
	coprod: "∐",
	copy: "©",
	copysr: "℗",
	crarr: "↵",
	cross: "✗",
	cscr: "𝒸",
	csub: "⫏",
	csube: "⫑",
	csup: "⫐",
	csupe: "⫒",
	ctdot: "⋯",
	cudarrl: "⤸",
	cudarrr: "⤵",
	cuepr: "⋞",
	cuesc: "⋟",
	cularr: "↶",
	cularrp: "⤽",
	cup: "∪",
	cupbrcap: "⩈",
	cupcap: "⩆",
	cupcup: "⩊",
	cupdot: "⊍",
	cupor: "⩅",
	cups: "∪︀",
	curarr: "↷",
	curarrm: "⤼",
	curlyeqprec: "⋞",
	curlyeqsucc: "⋟",
	curlyvee: "⋎",
	curlywedge: "⋏",
	curren: "¤",
	curvearrowleft: "↶",
	curvearrowright: "↷",
	cuvee: "⋎",
	cuwed: "⋏",
	cwconint: "∲",
	cwint: "∱",
	cylcty: "⌭",
	dArr: "⇓",
	dHar: "⥥",
	dagger: "†",
	daleth: "ℸ",
	darr: "↓",
	dash: "‐",
	dashv: "⊣",
	dbkarow: "⤏",
	dblac: "˝",
	dcaron: "ď",
	dcy: "д",
	dd: "ⅆ",
	ddagger: "‡",
	ddarr: "⇊",
	ddotseq: "⩷",
	deg: "°",
	delta: "δ",
	demptyv: "⦱",
	dfisht: "⥿",
	dfr: "𝔡",
	dharl: "⇃",
	dharr: "⇂",
	diam: "⋄",
	diamond: "⋄",
	diamondsuit: "♦",
	diams: "♦",
	die: "¨",
	digamma: "ϝ",
	disin: "⋲",
	div: "÷",
	divide: "÷",
	divideontimes: "⋇",
	divonx: "⋇",
	djcy: "ђ",
	dlcorn: "⌞",
	dlcrop: "⌍",
	dollar: "$",
	dopf: "𝕕",
	dot: "˙",
	doteq: "≐",
	doteqdot: "≑",
	dotminus: "∸",
	dotplus: "∔",
	dotsquare: "⊡",
	doublebarwedge: "⌆",
	downarrow: "↓",
	downdownarrows: "⇊",
	downharpoonleft: "⇃",
	downharpoonright: "⇂",
	drbkarow: "⤐",
	drcorn: "⌟",
	drcrop: "⌌",
	dscr: "𝒹",
	dscy: "ѕ",
	dsol: "⧶",
	dstrok: "đ",
	dtdot: "⋱",
	dtri: "▿",
	dtrif: "▾",
	duarr: "⇵",
	duhar: "⥯",
	dwangle: "⦦",
	dzcy: "џ",
	dzigrarr: "⟿",
	eDDot: "⩷",
	eDot: "≑",
	eacute: "é",
	easter: "⩮",
	ecaron: "ě",
	ecir: "≖",
	ecirc: "ê",
	ecolon: "≕",
	ecy: "э",
	edot: "ė",
	ee: "ⅇ",
	efDot: "≒",
	efr: "𝔢",
	eg: "⪚",
	egrave: "è",
	egs: "⪖",
	egsdot: "⪘",
	el: "⪙",
	elinters: "⏧",
	ell: "ℓ",
	els: "⪕",
	elsdot: "⪗",
	emacr: "ē",
	empty: "∅",
	emptyset: "∅",
	emptyv: "∅",
	emsp13: " ",
	emsp14: " ",
	emsp: " ",
	eng: "ŋ",
	ensp: " ",
	eogon: "ę",
	eopf: "𝕖",
	epar: "⋕",
	eparsl: "⧣",
	eplus: "⩱",
	epsi: "ε",
	epsilon: "ε",
	epsiv: "ϵ",
	eqcirc: "≖",
	eqcolon: "≕",
	eqsim: "≂",
	eqslantgtr: "⪖",
	eqslantless: "⪕",
	equals: "=",
	equest: "≟",
	equiv: "≡",
	equivDD: "⩸",
	eqvparsl: "⧥",
	erDot: "≓",
	erarr: "⥱",
	escr: "ℯ",
	esdot: "≐",
	esim: "≂",
	eta: "η",
	eth: "ð",
	euml: "ë",
	euro: "€",
	excl: "!",
	exist: "∃",
	expectation: "ℰ",
	exponentiale: "ⅇ",
	fallingdotseq: "≒",
	fcy: "ф",
	female: "♀",
	ffilig: "ﬃ",
	fflig: "ﬀ",
	ffllig: "ﬄ",
	ffr: "𝔣",
	filig: "ﬁ",
	fjlig: "fj",
	flat: "♭",
	fllig: "ﬂ",
	fltns: "▱",
	fnof: "ƒ",
	fopf: "𝕗",
	forall: "∀",
	fork: "⋔",
	forkv: "⫙",
	fpartint: "⨍",
	frac12: "½",
	frac13: "⅓",
	frac14: "¼",
	frac15: "⅕",
	frac16: "⅙",
	frac18: "⅛",
	frac23: "⅔",
	frac25: "⅖",
	frac34: "¾",
	frac35: "⅗",
	frac38: "⅜",
	frac45: "⅘",
	frac56: "⅚",
	frac58: "⅝",
	frac78: "⅞",
	frasl: "⁄",
	frown: "⌢",
	fscr: "𝒻",
	gE: "≧",
	gEl: "⪌",
	gacute: "ǵ",
	gamma: "γ",
	gammad: "ϝ",
	gap: "⪆",
	gbreve: "ğ",
	gcirc: "ĝ",
	gcy: "г",
	gdot: "ġ",
	ge: "≥",
	gel: "⋛",
	geq: "≥",
	geqq: "≧",
	geqslant: "⩾",
	ges: "⩾",
	gescc: "⪩",
	gesdot: "⪀",
	gesdoto: "⪂",
	gesdotol: "⪄",
	gesl: "⋛︀",
	gesles: "⪔",
	gfr: "𝔤",
	gg: "≫",
	ggg: "⋙",
	gimel: "ℷ",
	gjcy: "ѓ",
	gl: "≷",
	glE: "⪒",
	gla: "⪥",
	glj: "⪤",
	gnE: "≩",
	gnap: "⪊",
	gnapprox: "⪊",
	gne: "⪈",
	gneq: "⪈",
	gneqq: "≩",
	gnsim: "⋧",
	gopf: "𝕘",
	grave: "`",
	gscr: "ℊ",
	gsim: "≳",
	gsime: "⪎",
	gsiml: "⪐",
	gt: ">",
	gtcc: "⪧",
	gtcir: "⩺",
	gtdot: "⋗",
	gtlPar: "⦕",
	gtquest: "⩼",
	gtrapprox: "⪆",
	gtrarr: "⥸",
	gtrdot: "⋗",
	gtreqless: "⋛",
	gtreqqless: "⪌",
	gtrless: "≷",
	gtrsim: "≳",
	gvertneqq: "≩︀",
	gvnE: "≩︀",
	hArr: "⇔",
	hairsp: " ",
	half: "½",
	hamilt: "ℋ",
	hardcy: "ъ",
	harr: "↔",
	harrcir: "⥈",
	harrw: "↭",
	hbar: "ℏ",
	hcirc: "ĥ",
	hearts: "♥",
	heartsuit: "♥",
	hellip: "…",
	hercon: "⊹",
	hfr: "𝔥",
	hksearow: "⤥",
	hkswarow: "⤦",
	hoarr: "⇿",
	homtht: "∻",
	hookleftarrow: "↩",
	hookrightarrow: "↪",
	hopf: "𝕙",
	horbar: "―",
	hscr: "𝒽",
	hslash: "ℏ",
	hstrok: "ħ",
	hybull: "⁃",
	hyphen: "‐",
	iacute: "í",
	ic: "⁣",
	icirc: "î",
	icy: "и",
	iecy: "е",
	iexcl: "¡",
	iff: "⇔",
	ifr: "𝔦",
	igrave: "ì",
	ii: "ⅈ",
	iiiint: "⨌",
	iiint: "∭",
	iinfin: "⧜",
	iiota: "℩",
	ijlig: "ĳ",
	imacr: "ī",
	image: "ℑ",
	imagline: "ℐ",
	imagpart: "ℑ",
	imath: "ı",
	imof: "⊷",
	imped: "Ƶ",
	in: "∈",
	incare: "℅",
	infin: "∞",
	infintie: "⧝",
	inodot: "ı",
	int: "∫",
	intcal: "⊺",
	integers: "ℤ",
	intercal: "⊺",
	intlarhk: "⨗",
	intprod: "⨼",
	iocy: "ё",
	iogon: "į",
	iopf: "𝕚",
	iota: "ι",
	iprod: "⨼",
	iquest: "¿",
	iscr: "𝒾",
	isin: "∈",
	isinE: "⋹",
	isindot: "⋵",
	isins: "⋴",
	isinsv: "⋳",
	isinv: "∈",
	it: "⁢",
	itilde: "ĩ",
	iukcy: "і",
	iuml: "ï",
	jcirc: "ĵ",
	jcy: "й",
	jfr: "𝔧",
	jmath: "ȷ",
	jopf: "𝕛",
	jscr: "𝒿",
	jsercy: "ј",
	jukcy: "є",
	kappa: "κ",
	kappav: "ϰ",
	kcedil: "ķ",
	kcy: "к",
	kfr: "𝔨",
	kgreen: "ĸ",
	khcy: "х",
	kjcy: "ќ",
	kopf: "𝕜",
	kscr: "𝓀",
	lAarr: "⇚",
	lArr: "⇐",
	lAtail: "⤛",
	lBarr: "⤎",
	lE: "≦",
	lEg: "⪋",
	lHar: "⥢",
	lacute: "ĺ",
	laemptyv: "⦴",
	lagran: "ℒ",
	lambda: "λ",
	lang: "⟨",
	langd: "⦑",
	langle: "⟨",
	lap: "⪅",
	laquo: "«",
	larr: "←",
	larrb: "⇤",
	larrbfs: "⤟",
	larrfs: "⤝",
	larrhk: "↩",
	larrlp: "↫",
	larrpl: "⤹",
	larrsim: "⥳",
	larrtl: "↢",
	lat: "⪫",
	latail: "⤙",
	late: "⪭",
	lates: "⪭︀",
	lbarr: "⤌",
	lbbrk: "❲",
	lbrace: "{",
	lbrack: "[",
	lbrke: "⦋",
	lbrksld: "⦏",
	lbrkslu: "⦍",
	lcaron: "ľ",
	lcedil: "ļ",
	lceil: "⌈",
	lcub: "{",
	lcy: "л",
	ldca: "⤶",
	ldquo: "“",
	ldquor: "„",
	ldrdhar: "⥧",
	ldrushar: "⥋",
	ldsh: "↲",
	le: "≤",
	leftarrow: "←",
	leftarrowtail: "↢",
	leftharpoondown: "↽",
	leftharpoonup: "↼",
	leftleftarrows: "⇇",
	leftrightarrow: "↔",
	leftrightarrows: "⇆",
	leftrightharpoons: "⇋",
	leftrightsquigarrow: "↭",
	leftthreetimes: "⋋",
	leg: "⋚",
	leq: "≤",
	leqq: "≦",
	leqslant: "⩽",
	les: "⩽",
	lescc: "⪨",
	lesdot: "⩿",
	lesdoto: "⪁",
	lesdotor: "⪃",
	lesg: "⋚︀",
	lesges: "⪓",
	lessapprox: "⪅",
	lessdot: "⋖",
	lesseqgtr: "⋚",
	lesseqqgtr: "⪋",
	lessgtr: "≶",
	lesssim: "≲",
	lfisht: "⥼",
	lfloor: "⌊",
	lfr: "𝔩",
	lg: "≶",
	lgE: "⪑",
	lhard: "↽",
	lharu: "↼",
	lharul: "⥪",
	lhblk: "▄",
	ljcy: "љ",
	ll: "≪",
	llarr: "⇇",
	llcorner: "⌞",
	llhard: "⥫",
	lltri: "◺",
	lmidot: "ŀ",
	lmoust: "⎰",
	lmoustache: "⎰",
	lnE: "≨",
	lnap: "⪉",
	lnapprox: "⪉",
	lne: "⪇",
	lneq: "⪇",
	lneqq: "≨",
	lnsim: "⋦",
	loang: "⟬",
	loarr: "⇽",
	lobrk: "⟦",
	longleftarrow: "⟵",
	longleftrightarrow: "⟷",
	longmapsto: "⟼",
	longrightarrow: "⟶",
	looparrowleft: "↫",
	looparrowright: "↬",
	lopar: "⦅",
	lopf: "𝕝",
	loplus: "⨭",
	lotimes: "⨴",
	lowast: "∗",
	lowbar: "_",
	loz: "◊",
	lozenge: "◊",
	lozf: "⧫",
	lpar: "(",
	lparlt: "⦓",
	lrarr: "⇆",
	lrcorner: "⌟",
	lrhar: "⇋",
	lrhard: "⥭",
	lrm: "‎",
	lrtri: "⊿",
	lsaquo: "‹",
	lscr: "𝓁",
	lsh: "↰",
	lsim: "≲",
	lsime: "⪍",
	lsimg: "⪏",
	lsqb: "[",
	lsquo: "‘",
	lsquor: "‚",
	lstrok: "ł",
	lt: "<",
	ltcc: "⪦",
	ltcir: "⩹",
	ltdot: "⋖",
	lthree: "⋋",
	ltimes: "⋉",
	ltlarr: "⥶",
	ltquest: "⩻",
	ltrPar: "⦖",
	ltri: "◃",
	ltrie: "⊴",
	ltrif: "◂",
	lurdshar: "⥊",
	luruhar: "⥦",
	lvertneqq: "≨︀",
	lvnE: "≨︀",
	mDDot: "∺",
	macr: "¯",
	male: "♂",
	malt: "✠",
	maltese: "✠",
	map: "↦",
	mapsto: "↦",
	mapstodown: "↧",
	mapstoleft: "↤",
	mapstoup: "↥",
	marker: "▮",
	mcomma: "⨩",
	mcy: "м",
	mdash: "—",
	measuredangle: "∡",
	mfr: "𝔪",
	mho: "℧",
	micro: "µ",
	mid: "∣",
	midast: "*",
	midcir: "⫰",
	middot: "·",
	minus: "−",
	minusb: "⊟",
	minusd: "∸",
	minusdu: "⨪",
	mlcp: "⫛",
	mldr: "…",
	mnplus: "∓",
	models: "⊧",
	mopf: "𝕞",
	mp: "∓",
	mscr: "𝓂",
	mstpos: "∾",
	mu: "μ",
	multimap: "⊸",
	mumap: "⊸",
	nGg: "⋙̸",
	nGt: "≫⃒",
	nGtv: "≫̸",
	nLeftarrow: "⇍",
	nLeftrightarrow: "⇎",
	nLl: "⋘̸",
	nLt: "≪⃒",
	nLtv: "≪̸",
	nRightarrow: "⇏",
	nVDash: "⊯",
	nVdash: "⊮",
	nabla: "∇",
	nacute: "ń",
	nang: "∠⃒",
	nap: "≉",
	napE: "⩰̸",
	napid: "≋̸",
	napos: "ŉ",
	napprox: "≉",
	natur: "♮",
	natural: "♮",
	naturals: "ℕ",
	nbsp: "\xA0",
	nbump: "≎̸",
	nbumpe: "≏̸",
	ncap: "⩃",
	ncaron: "ň",
	ncedil: "ņ",
	ncong: "≇",
	ncongdot: "⩭̸",
	ncup: "⩂",
	ncy: "н",
	ndash: "–",
	ne: "≠",
	neArr: "⇗",
	nearhk: "⤤",
	nearr: "↗",
	nearrow: "↗",
	nedot: "≐̸",
	nequiv: "≢",
	nesear: "⤨",
	nesim: "≂̸",
	nexist: "∄",
	nexists: "∄",
	nfr: "𝔫",
	ngE: "≧̸",
	nge: "≱",
	ngeq: "≱",
	ngeqq: "≧̸",
	ngeqslant: "⩾̸",
	nges: "⩾̸",
	ngsim: "≵",
	ngt: "≯",
	ngtr: "≯",
	nhArr: "⇎",
	nharr: "↮",
	nhpar: "⫲",
	ni: "∋",
	nis: "⋼",
	nisd: "⋺",
	niv: "∋",
	njcy: "њ",
	nlArr: "⇍",
	nlE: "≦̸",
	nlarr: "↚",
	nldr: "‥",
	nle: "≰",
	nleftarrow: "↚",
	nleftrightarrow: "↮",
	nleq: "≰",
	nleqq: "≦̸",
	nleqslant: "⩽̸",
	nles: "⩽̸",
	nless: "≮",
	nlsim: "≴",
	nlt: "≮",
	nltri: "⋪",
	nltrie: "⋬",
	nmid: "∤",
	nopf: "𝕟",
	not: "¬",
	notin: "∉",
	notinE: "⋹̸",
	notindot: "⋵̸",
	notinva: "∉",
	notinvb: "⋷",
	notinvc: "⋶",
	notni: "∌",
	notniva: "∌",
	notnivb: "⋾",
	notnivc: "⋽",
	npar: "∦",
	nparallel: "∦",
	nparsl: "⫽⃥",
	npart: "∂̸",
	npolint: "⨔",
	npr: "⊀",
	nprcue: "⋠",
	npre: "⪯̸",
	nprec: "⊀",
	npreceq: "⪯̸",
	nrArr: "⇏",
	nrarr: "↛",
	nrarrc: "⤳̸",
	nrarrw: "↝̸",
	nrightarrow: "↛",
	nrtri: "⋫",
	nrtrie: "⋭",
	nsc: "⊁",
	nsccue: "⋡",
	nsce: "⪰̸",
	nscr: "𝓃",
	nshortmid: "∤",
	nshortparallel: "∦",
	nsim: "≁",
	nsime: "≄",
	nsimeq: "≄",
	nsmid: "∤",
	nspar: "∦",
	nsqsube: "⋢",
	nsqsupe: "⋣",
	nsub: "⊄",
	nsubE: "⫅̸",
	nsube: "⊈",
	nsubset: "⊂⃒",
	nsubseteq: "⊈",
	nsubseteqq: "⫅̸",
	nsucc: "⊁",
	nsucceq: "⪰̸",
	nsup: "⊅",
	nsupE: "⫆̸",
	nsupe: "⊉",
	nsupset: "⊃⃒",
	nsupseteq: "⊉",
	nsupseteqq: "⫆̸",
	ntgl: "≹",
	ntilde: "ñ",
	ntlg: "≸",
	ntriangleleft: "⋪",
	ntrianglelefteq: "⋬",
	ntriangleright: "⋫",
	ntrianglerighteq: "⋭",
	nu: "ν",
	num: "#",
	numero: "№",
	numsp: " ",
	nvDash: "⊭",
	nvHarr: "⤄",
	nvap: "≍⃒",
	nvdash: "⊬",
	nvge: "≥⃒",
	nvgt: ">⃒",
	nvinfin: "⧞",
	nvlArr: "⤂",
	nvle: "≤⃒",
	nvlt: "<⃒",
	nvltrie: "⊴⃒",
	nvrArr: "⤃",
	nvrtrie: "⊵⃒",
	nvsim: "∼⃒",
	nwArr: "⇖",
	nwarhk: "⤣",
	nwarr: "↖",
	nwarrow: "↖",
	nwnear: "⤧",
	oS: "Ⓢ",
	oacute: "ó",
	oast: "⊛",
	ocir: "⊚",
	ocirc: "ô",
	ocy: "о",
	odash: "⊝",
	odblac: "ő",
	odiv: "⨸",
	odot: "⊙",
	odsold: "⦼",
	oelig: "œ",
	ofcir: "⦿",
	ofr: "𝔬",
	ogon: "˛",
	ograve: "ò",
	ogt: "⧁",
	ohbar: "⦵",
	ohm: "Ω",
	oint: "∮",
	olarr: "↺",
	olcir: "⦾",
	olcross: "⦻",
	oline: "‾",
	olt: "⧀",
	omacr: "ō",
	omega: "ω",
	omicron: "ο",
	omid: "⦶",
	ominus: "⊖",
	oopf: "𝕠",
	opar: "⦷",
	operp: "⦹",
	oplus: "⊕",
	or: "∨",
	orarr: "↻",
	ord: "⩝",
	order: "ℴ",
	orderof: "ℴ",
	ordf: "ª",
	ordm: "º",
	origof: "⊶",
	oror: "⩖",
	orslope: "⩗",
	orv: "⩛",
	oscr: "ℴ",
	oslash: "ø",
	osol: "⊘",
	otilde: "õ",
	otimes: "⊗",
	otimesas: "⨶",
	ouml: "ö",
	ovbar: "⌽",
	par: "∥",
	para: "¶",
	parallel: "∥",
	parsim: "⫳",
	parsl: "⫽",
	part: "∂",
	pcy: "п",
	percnt: "%",
	period: ".",
	permil: "‰",
	perp: "⊥",
	pertenk: "‱",
	pfr: "𝔭",
	phi: "φ",
	phiv: "ϕ",
	phmmat: "ℳ",
	phone: "☎",
	pi: "π",
	pitchfork: "⋔",
	piv: "ϖ",
	planck: "ℏ",
	planckh: "ℎ",
	plankv: "ℏ",
	plus: "+",
	plusacir: "⨣",
	plusb: "⊞",
	pluscir: "⨢",
	plusdo: "∔",
	plusdu: "⨥",
	pluse: "⩲",
	plusmn: "±",
	plussim: "⨦",
	plustwo: "⨧",
	pm: "±",
	pointint: "⨕",
	popf: "𝕡",
	pound: "£",
	pr: "≺",
	prE: "⪳",
	prap: "⪷",
	prcue: "≼",
	pre: "⪯",
	prec: "≺",
	precapprox: "⪷",
	preccurlyeq: "≼",
	preceq: "⪯",
	precnapprox: "⪹",
	precneqq: "⪵",
	precnsim: "⋨",
	precsim: "≾",
	prime: "′",
	primes: "ℙ",
	prnE: "⪵",
	prnap: "⪹",
	prnsim: "⋨",
	prod: "∏",
	profalar: "⌮",
	profline: "⌒",
	profsurf: "⌓",
	prop: "∝",
	propto: "∝",
	prsim: "≾",
	prurel: "⊰",
	pscr: "𝓅",
	psi: "ψ",
	puncsp: " ",
	qfr: "𝔮",
	qint: "⨌",
	qopf: "𝕢",
	qprime: "⁗",
	qscr: "𝓆",
	quaternions: "ℍ",
	quatint: "⨖",
	quest: "?",
	questeq: "≟",
	quot: "\"",
	rAarr: "⇛",
	rArr: "⇒",
	rAtail: "⤜",
	rBarr: "⤏",
	rHar: "⥤",
	race: "∽̱",
	racute: "ŕ",
	radic: "√",
	raemptyv: "⦳",
	rang: "⟩",
	rangd: "⦒",
	range: "⦥",
	rangle: "⟩",
	raquo: "»",
	rarr: "→",
	rarrap: "⥵",
	rarrb: "⇥",
	rarrbfs: "⤠",
	rarrc: "⤳",
	rarrfs: "⤞",
	rarrhk: "↪",
	rarrlp: "↬",
	rarrpl: "⥅",
	rarrsim: "⥴",
	rarrtl: "↣",
	rarrw: "↝",
	ratail: "⤚",
	ratio: "∶",
	rationals: "ℚ",
	rbarr: "⤍",
	rbbrk: "❳",
	rbrace: "}",
	rbrack: "]",
	rbrke: "⦌",
	rbrksld: "⦎",
	rbrkslu: "⦐",
	rcaron: "ř",
	rcedil: "ŗ",
	rceil: "⌉",
	rcub: "}",
	rcy: "р",
	rdca: "⤷",
	rdldhar: "⥩",
	rdquo: "”",
	rdquor: "”",
	rdsh: "↳",
	real: "ℜ",
	realine: "ℛ",
	realpart: "ℜ",
	reals: "ℝ",
	rect: "▭",
	reg: "®",
	rfisht: "⥽",
	rfloor: "⌋",
	rfr: "𝔯",
	rhard: "⇁",
	rharu: "⇀",
	rharul: "⥬",
	rho: "ρ",
	rhov: "ϱ",
	rightarrow: "→",
	rightarrowtail: "↣",
	rightharpoondown: "⇁",
	rightharpoonup: "⇀",
	rightleftarrows: "⇄",
	rightleftharpoons: "⇌",
	rightrightarrows: "⇉",
	rightsquigarrow: "↝",
	rightthreetimes: "⋌",
	ring: "˚",
	risingdotseq: "≓",
	rlarr: "⇄",
	rlhar: "⇌",
	rlm: "‏",
	rmoust: "⎱",
	rmoustache: "⎱",
	rnmid: "⫮",
	roang: "⟭",
	roarr: "⇾",
	robrk: "⟧",
	ropar: "⦆",
	ropf: "𝕣",
	roplus: "⨮",
	rotimes: "⨵",
	rpar: ")",
	rpargt: "⦔",
	rppolint: "⨒",
	rrarr: "⇉",
	rsaquo: "›",
	rscr: "𝓇",
	rsh: "↱",
	rsqb: "]",
	rsquo: "’",
	rsquor: "’",
	rthree: "⋌",
	rtimes: "⋊",
	rtri: "▹",
	rtrie: "⊵",
	rtrif: "▸",
	rtriltri: "⧎",
	ruluhar: "⥨",
	rx: "℞",
	sacute: "ś",
	sbquo: "‚",
	sc: "≻",
	scE: "⪴",
	scap: "⪸",
	scaron: "š",
	sccue: "≽",
	sce: "⪰",
	scedil: "ş",
	scirc: "ŝ",
	scnE: "⪶",
	scnap: "⪺",
	scnsim: "⋩",
	scpolint: "⨓",
	scsim: "≿",
	scy: "с",
	sdot: "⋅",
	sdotb: "⊡",
	sdote: "⩦",
	seArr: "⇘",
	searhk: "⤥",
	searr: "↘",
	searrow: "↘",
	sect: "§",
	semi: ";",
	seswar: "⤩",
	setminus: "∖",
	setmn: "∖",
	sext: "✶",
	sfr: "𝔰",
	sfrown: "⌢",
	sharp: "♯",
	shchcy: "щ",
	shcy: "ш",
	shortmid: "∣",
	shortparallel: "∥",
	shy: "­",
	sigma: "σ",
	sigmaf: "ς",
	sigmav: "ς",
	sim: "∼",
	simdot: "⩪",
	sime: "≃",
	simeq: "≃",
	simg: "⪞",
	simgE: "⪠",
	siml: "⪝",
	simlE: "⪟",
	simne: "≆",
	simplus: "⨤",
	simrarr: "⥲",
	slarr: "←",
	smallsetminus: "∖",
	smashp: "⨳",
	smeparsl: "⧤",
	smid: "∣",
	smile: "⌣",
	smt: "⪪",
	smte: "⪬",
	smtes: "⪬︀",
	softcy: "ь",
	sol: "/",
	solb: "⧄",
	solbar: "⌿",
	sopf: "𝕤",
	spades: "♠",
	spadesuit: "♠",
	spar: "∥",
	sqcap: "⊓",
	sqcaps: "⊓︀",
	sqcup: "⊔",
	sqcups: "⊔︀",
	sqsub: "⊏",
	sqsube: "⊑",
	sqsubset: "⊏",
	sqsubseteq: "⊑",
	sqsup: "⊐",
	sqsupe: "⊒",
	sqsupset: "⊐",
	sqsupseteq: "⊒",
	squ: "□",
	square: "□",
	squarf: "▪",
	squf: "▪",
	srarr: "→",
	sscr: "𝓈",
	ssetmn: "∖",
	ssmile: "⌣",
	sstarf: "⋆",
	star: "☆",
	starf: "★",
	straightepsilon: "ϵ",
	straightphi: "ϕ",
	strns: "¯",
	sub: "⊂",
	subE: "⫅",
	subdot: "⪽",
	sube: "⊆",
	subedot: "⫃",
	submult: "⫁",
	subnE: "⫋",
	subne: "⊊",
	subplus: "⪿",
	subrarr: "⥹",
	subset: "⊂",
	subseteq: "⊆",
	subseteqq: "⫅",
	subsetneq: "⊊",
	subsetneqq: "⫋",
	subsim: "⫇",
	subsub: "⫕",
	subsup: "⫓",
	succ: "≻",
	succapprox: "⪸",
	succcurlyeq: "≽",
	succeq: "⪰",
	succnapprox: "⪺",
	succneqq: "⪶",
	succnsim: "⋩",
	succsim: "≿",
	sum: "∑",
	sung: "♪",
	sup1: "¹",
	sup2: "²",
	sup3: "³",
	sup: "⊃",
	supE: "⫆",
	supdot: "⪾",
	supdsub: "⫘",
	supe: "⊇",
	supedot: "⫄",
	suphsol: "⟉",
	suphsub: "⫗",
	suplarr: "⥻",
	supmult: "⫂",
	supnE: "⫌",
	supne: "⊋",
	supplus: "⫀",
	supset: "⊃",
	supseteq: "⊇",
	supseteqq: "⫆",
	supsetneq: "⊋",
	supsetneqq: "⫌",
	supsim: "⫈",
	supsub: "⫔",
	supsup: "⫖",
	swArr: "⇙",
	swarhk: "⤦",
	swarr: "↙",
	swarrow: "↙",
	swnwar: "⤪",
	szlig: "ß",
	target: "⌖",
	tau: "τ",
	tbrk: "⎴",
	tcaron: "ť",
	tcedil: "ţ",
	tcy: "т",
	tdot: "⃛",
	telrec: "⌕",
	tfr: "𝔱",
	there4: "∴",
	therefore: "∴",
	theta: "θ",
	thetasym: "ϑ",
	thetav: "ϑ",
	thickapprox: "≈",
	thicksim: "∼",
	thinsp: " ",
	thkap: "≈",
	thksim: "∼",
	thorn: "þ",
	tilde: "˜",
	times: "×",
	timesb: "⊠",
	timesbar: "⨱",
	timesd: "⨰",
	tint: "∭",
	toea: "⤨",
	top: "⊤",
	topbot: "⌶",
	topcir: "⫱",
	topf: "𝕥",
	topfork: "⫚",
	tosa: "⤩",
	tprime: "‴",
	trade: "™",
	triangle: "▵",
	triangledown: "▿",
	triangleleft: "◃",
	trianglelefteq: "⊴",
	triangleq: "≜",
	triangleright: "▹",
	trianglerighteq: "⊵",
	tridot: "◬",
	trie: "≜",
	triminus: "⨺",
	triplus: "⨹",
	trisb: "⧍",
	tritime: "⨻",
	trpezium: "⏢",
	tscr: "𝓉",
	tscy: "ц",
	tshcy: "ћ",
	tstrok: "ŧ",
	twixt: "≬",
	twoheadleftarrow: "↞",
	twoheadrightarrow: "↠",
	uArr: "⇑",
	uHar: "⥣",
	uacute: "ú",
	uarr: "↑",
	ubrcy: "ў",
	ubreve: "ŭ",
	ucirc: "û",
	ucy: "у",
	udarr: "⇅",
	udblac: "ű",
	udhar: "⥮",
	ufisht: "⥾",
	ufr: "𝔲",
	ugrave: "ù",
	uharl: "↿",
	uharr: "↾",
	uhblk: "▀",
	ulcorn: "⌜",
	ulcorner: "⌜",
	ulcrop: "⌏",
	ultri: "◸",
	umacr: "ū",
	uml: "¨",
	uogon: "ų",
	uopf: "𝕦",
	uparrow: "↑",
	updownarrow: "↕",
	upharpoonleft: "↿",
	upharpoonright: "↾",
	uplus: "⊎",
	upsi: "υ",
	upsih: "ϒ",
	upsilon: "υ",
	upuparrows: "⇈",
	urcorn: "⌝",
	urcorner: "⌝",
	urcrop: "⌎",
	uring: "ů",
	urtri: "◹",
	uscr: "𝓊",
	utdot: "⋰",
	utilde: "ũ",
	utri: "▵",
	utrif: "▴",
	uuarr: "⇈",
	uuml: "ü",
	uwangle: "⦧",
	vArr: "⇕",
	vBar: "⫨",
	vBarv: "⫩",
	vDash: "⊨",
	vangrt: "⦜",
	varepsilon: "ϵ",
	varkappa: "ϰ",
	varnothing: "∅",
	varphi: "ϕ",
	varpi: "ϖ",
	varpropto: "∝",
	varr: "↕",
	varrho: "ϱ",
	varsigma: "ς",
	varsubsetneq: "⊊︀",
	varsubsetneqq: "⫋︀",
	varsupsetneq: "⊋︀",
	varsupsetneqq: "⫌︀",
	vartheta: "ϑ",
	vartriangleleft: "⊲",
	vartriangleright: "⊳",
	vcy: "в",
	vdash: "⊢",
	vee: "∨",
	veebar: "⊻",
	veeeq: "≚",
	vellip: "⋮",
	verbar: "|",
	vert: "|",
	vfr: "𝔳",
	vltri: "⊲",
	vnsub: "⊂⃒",
	vnsup: "⊃⃒",
	vopf: "𝕧",
	vprop: "∝",
	vrtri: "⊳",
	vscr: "𝓋",
	vsubnE: "⫋︀",
	vsubne: "⊊︀",
	vsupnE: "⫌︀",
	vsupne: "⊋︀",
	vzigzag: "⦚",
	wcirc: "ŵ",
	wedbar: "⩟",
	wedge: "∧",
	wedgeq: "≙",
	weierp: "℘",
	wfr: "𝔴",
	wopf: "𝕨",
	wp: "℘",
	wr: "≀",
	wreath: "≀",
	wscr: "𝓌",
	xcap: "⋂",
	xcirc: "◯",
	xcup: "⋃",
	xdtri: "▽",
	xfr: "𝔵",
	xhArr: "⟺",
	xharr: "⟷",
	xi: "ξ",
	xlArr: "⟸",
	xlarr: "⟵",
	xmap: "⟼",
	xnis: "⋻",
	xodot: "⨀",
	xopf: "𝕩",
	xoplus: "⨁",
	xotime: "⨂",
	xrArr: "⟹",
	xrarr: "⟶",
	xscr: "𝓍",
	xsqcup: "⨆",
	xuplus: "⨄",
	xutri: "△",
	xvee: "⋁",
	xwedge: "⋀",
	yacute: "ý",
	yacy: "я",
	ycirc: "ŷ",
	ycy: "ы",
	yen: "¥",
	yfr: "𝔶",
	yicy: "ї",
	yopf: "𝕪",
	yscr: "𝓎",
	yucy: "ю",
	yuml: "ÿ",
	zacute: "ź",
	zcaron: "ž",
	zcy: "з",
	zdot: "ż",
	zeetrf: "ℨ",
	zeta: "ζ",
	zfr: "𝔷",
	zhcy: "ж",
	zigrarr: "⇝",
	zopf: "𝕫",
	zscr: "𝓏",
	zwj: "‍",
	zwnj: "‌"
};

const own$1 = {}.hasOwnProperty;
function decodeNamedCharacterReference(value) {
	return own$1.call(characterEntities, value) ? characterEntities[value] : false;
}

function splice(list, start, remove, items) {
	const end = list.length;
	let chunkStart = 0;
	let parameters;
	if (start < 0) start = -start > end ? 0 : end + start;
	else start = start > end ? end : start;
	remove = remove > 0 ? remove : 0;
	if (items.length < 1e4) {
		parameters = Array.from(items);
		parameters.unshift(start, remove);
		list.splice(...parameters);
	} else {
		if (remove) list.splice(start, remove);
		while (chunkStart < items.length) {
			parameters = items.slice(chunkStart, chunkStart + 1e4);
			parameters.unshift(start, 0);
			list.splice(...parameters);
			chunkStart += 1e4;
			start += 1e4;
		}
	}
}
function push(list, items) {
	if (list.length > 0) {
		splice(list, list.length, 0, items);
		return list;
	}
	return items;
}

const hasOwnProperty = {}.hasOwnProperty;
function combineExtensions(extensions) {
	const all = {};
	let index = -1;
	while (++index < extensions.length) syntaxExtension(all, extensions[index]);
	return all;
}
function syntaxExtension(all, extension) {
	let hook;
	for (hook in extension) {
		const left = (hasOwnProperty.call(all, hook) ? all[hook] : void 0) || (all[hook] = {});
		const right = extension[hook];
		let code;
		if (right) for (code in right) {
			if (!hasOwnProperty.call(left, code)) left[code] = [];
			const value = right[code];
			constructs(left[code], Array.isArray(value) ? value : value ? [value] : []);
		}
	}
}
function constructs(existing, list) {
	let index = -1;
	const before = [];
	while (++index < list.length) (list[index].add === "after" ? existing : before).push(list[index]);
	splice(existing, 0, 0, before);
}

function decodeNumericCharacterReference(value, base) {
	const code = Number.parseInt(value, base);
	if (code < 9 || code === 11 || code > 13 && code < 32 || code > 126 && code < 160 || code > 55295 && code < 57344 || code > 64975 && code < 65008 || (code & 65535) === 65535 || (code & 65535) === 65534 || code > 1114111) return "�";
	return String.fromCodePoint(code);
}

function normalizeIdentifier(value) {
	return value.replace(/[\t\n\r ]+/g, " ").replace(/^ | $/g, "").toLowerCase().toUpperCase();
}

const asciiAlpha = regexCheck(/[A-Za-z]/);
const asciiAlphanumeric = regexCheck(/[\dA-Za-z]/);
const asciiAtext = regexCheck(/[#-'*+\--9=?A-Z^-~]/);
function asciiControl(code) {
	return code !== null && (code < 32 || code === 127);
}
const asciiDigit = regexCheck(/\d/);
const asciiHexDigit = regexCheck(/[\dA-Fa-f]/);
const asciiPunctuation = regexCheck(/[!-/:-@[-`{-~]/);
function markdownLineEnding(code) {
	return code !== null && code < -2;
}
function markdownLineEndingOrSpace(code) {
	return code !== null && (code < 0 || code === 32);
}
function markdownSpace(code) {
	return code === -2 || code === -1 || code === 32;
}
const unicodePunctuation = regexCheck(/\p{P}|\p{S}/u);
const unicodeWhitespace = regexCheck(/\s/);
function regexCheck(regex) {
	return check;
	function check(code) {
		return code !== null && code > -1 && regex.test(String.fromCharCode(code));
	}
}

function factorySpace(effects, ok, type, max) {
	const limit = max ? max - 1 : Infinity;
	let size = 0;
	return start;
	function start(code) {
		if (markdownSpace(code)) {
			effects.enter(type);
			return prefix(code);
		}
		return ok(code);
	}
	function prefix(code) {
		if (markdownSpace(code) && size++ < limit) {
			effects.consume(code);
			return prefix;
		}
		effects.exit(type);
		return ok(code);
	}
}
function factorySpaceMinMax(effects, ok, nok, type, min, max) {
	let size = 0;
	return start;
	function start(code) {
		if (max > 0 && markdownSpace(code)) {
			effects.enter(type);
			return prefix(code);
		}
		return after(code);
	}
	function prefix(code) {
		if (markdownSpace(code) && size < max) {
			effects.consume(code);
			size++;
			return prefix;
		}
		effects.exit(type);
		return after(code);
	}
	function after(code) {
		return size >= min ? ok(code) : nok(code);
	}
}

const content$1 = { tokenize: initializeContent };
function initializeContent(effects) {
	const contentStart = effects.attempt(this.parser.constructs.contentInitial, afterContentStartConstruct, paragraphInitial);
	let previous;
	return contentStart;
	function afterContentStartConstruct(code) {
		if (code === null) {
			effects.consume(code);
			return;
		}
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return factorySpace(effects, contentStart, "linePrefix");
	}
	function paragraphInitial(code) {
		effects.enter("paragraph");
		return lineStart(code);
	}
	function lineStart(code) {
		const token = effects.enter("chunkText", {
			contentType: "text",
			previous
		});
		if (previous) previous.next = token;
		previous = token;
		return data(code);
	}
	function data(code) {
		if (code === null) {
			effects.exit("chunkText");
			effects.exit("paragraph");
			effects.consume(code);
			return;
		}
		if (markdownLineEnding(code)) {
			effects.consume(code);
			effects.exit("chunkText");
			return lineStart;
		}
		effects.consume(code);
		return data;
	}
}

var EditMap$1 = class {
	constructor() {
		this.index = /* @__PURE__ */ new Map();
		this.map = [];
	}
	add(index, remove, add) {
		addImplementation$1(this, index, remove, add, false);
	}
	addBefore(index, remove, add) {
		addImplementation$1(this, index, remove, add, true);
	}
	consume(events) {
		this.map.sort(function(a, b) {
			return a[0] - b[0];
		});
		if (this.map.length === 0) return;
		let index = this.map.length;
		const vecs = [];
		while (index > 0) {
			index -= 1;
			vecs.push(events.slice(this.map[index][0] + this.map[index][1]), this.map[index][2]);
			events.length = this.map[index][0];
		}
		vecs.push(events.slice());
		events.length = 0;
		let slice = vecs.pop();
		while (slice) {
			for (const element of slice) events.push(element);
			slice = vecs.pop();
		}
		this.map.length = 0;
		this.index.clear();
	}
};
function addImplementation$1(editMap, at, remove, add, before) {
	if (remove === 0 && add.length === 0) return;
	const existing = editMap.index.get(at);
	if (existing) {
		existing[1] += remove;
		if (before) {
			add.push(...existing[2]);
			existing[2] = add;
		} else existing[2].push(...add);
		return;
	}
	const change = [
		at,
		remove,
		add
	];
	editMap.map.push(change);
	editMap.index.set(at, change);
}

const document$2 = { tokenize: initializeDocument };
const containerConstruct = { tokenize: tokenizeContainer };
function initializeDocument(effects) {
	const self = this;
	const stack = [];
	let continued = 0;
	let childFlow;
	let childToken;
	let lineStartOffset;
	return start;
	function start(code) {
		if (continued < stack.length) {
			const item = stack[continued];
			self.containerState = item[1];
			return effects.attempt(item[0].continuation, documentContinue, checkNewContainers)(code);
		}
		return checkNewContainers(code);
	}
	function documentContinue(code) {
		continued++;
		if (self.containerState._closeFlow) {
			self.containerState._closeFlow = void 0;
			if (childFlow) closeFlow();
			const indexBeforeExits = self.events.length;
			let indexBeforeFlow = indexBeforeExits;
			let point;
			while (indexBeforeFlow--) if (self.events[indexBeforeFlow][0] === "exit" && self.events[indexBeforeFlow][1].type === "chunkFlow") {
				point = self.events[indexBeforeFlow][1].end;
				break;
			}
			exitContainers(continued);
			let index = indexBeforeExits;
			while (index < self.events.length) {
				self.events[index][1].end = { ...point };
				index++;
			}
			const editMap = new EditMap$1();
			editMap.add(indexBeforeFlow + 1, 0, self.events.slice(indexBeforeExits));
			editMap.add(indexBeforeExits, index - indexBeforeExits, []);
			editMap.consume(self.events);
			return checkNewContainers(code);
		}
		return start(code);
	}
	function checkNewContainers(code) {
		if (continued === stack.length) {
			if (!childFlow) return documentContinued(code);
			if (childFlow.currentConstruct && childFlow.currentConstruct.concrete) return flowStart(code);
			self.interrupt = Boolean(childFlow.currentConstruct && !childFlow._gfmTableDynamicInterruptHack);
		}
		self.containerState = {};
		return effects.check(containerConstruct, thereIsANewContainer, thereIsNoNewContainer)(code);
	}
	function thereIsANewContainer(code) {
		if (childFlow) closeFlow();
		exitContainers(continued);
		return documentContinued(code);
	}
	function thereIsNoNewContainer(code) {
		self.parser.lazy[self.now().line] = continued !== stack.length;
		lineStartOffset = self.now().offset;
		return flowStart(code);
	}
	function documentContinued(code) {
		self.containerState = {};
		return effects.attempt(containerConstruct, containerContinue, flowStart)(code);
	}
	function containerContinue(code) {
		continued++;
		stack.push([self.currentConstruct, self.containerState]);
		return documentContinued(code);
	}
	function flowStart(code) {
		if (code === null) {
			if (childFlow) closeFlow();
			exitContainers(0);
			effects.consume(code);
			return;
		}
		childFlow = childFlow || self.parser.flow(self.now());
		effects.enter("chunkFlow", {
			_tokenizer: childFlow,
			contentType: "flow",
			previous: childToken
		});
		return flowContinue(code);
	}
	function flowContinue(code) {
		if (code === null) {
			writeToChild(effects.exit("chunkFlow"), true);
			exitContainers(0);
			effects.consume(code);
			return;
		}
		if (markdownLineEnding(code)) {
			effects.consume(code);
			writeToChild(effects.exit("chunkFlow"));
			continued = 0;
			self.interrupt = void 0;
			return start;
		}
		effects.consume(code);
		return flowContinue;
	}
	function writeToChild(token, endOfFile) {
		const stream = self.sliceStream(token);
		if (endOfFile) stream.push(null);
		token.previous = childToken;
		if (childToken) childToken.next = token;
		childToken = token;
		childFlow.defineSkip(token.start);
		childFlow.write(stream);
		if (self.parser.lazy[token.start.line]) {
			let index = childFlow.events.length;
			while (index--) if (childFlow.events[index][1].start.offset < lineStartOffset && (!childFlow.events[index][1].end || childFlow.events[index][1].end.offset > lineStartOffset)) return;
			const indexBeforeExits = self.events.length;
			let indexBeforeFlow = indexBeforeExits;
			let seen;
			let point;
			while (indexBeforeFlow--) if (self.events[indexBeforeFlow][0] === "exit" && self.events[indexBeforeFlow][1].type === "chunkFlow") {
				if (seen) {
					point = self.events[indexBeforeFlow][1].end;
					break;
				}
				seen = true;
			}
			exitContainers(continued);
			index = indexBeforeExits;
			while (index < self.events.length) {
				self.events[index][1].end = { ...point };
				index++;
			}
			const editMap = new EditMap$1();
			editMap.add(indexBeforeFlow + 1, 0, self.events.slice(indexBeforeExits));
			editMap.add(indexBeforeExits, index - indexBeforeExits, []);
			editMap.consume(self.events);
		}
	}
	function exitContainers(size) {
		let index = stack.length;
		while (index-- > size) {
			const entry = stack[index];
			self.containerState = entry[1];
			entry[0].exit.call(self, effects);
		}
		stack.length = size;
	}
	function closeFlow() {
		childFlow.write([null]);
		childToken = void 0;
		childFlow = void 0;
		self.containerState._closeFlow = void 0;
	}
}
function tokenizeContainer(effects, ok, nok) {
	return factorySpace(effects, effects.attempt(this.parser.constructs.document, ok, nok), "linePrefix", this.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4);
}

function classifyCharacter(code) {
	if (code === null || markdownLineEndingOrSpace(code) || unicodeWhitespace(code)) return 1;
	if (unicodePunctuation(code)) return 2;
}

function resolveAll(constructs, events, context) {
	const called = [];
	let index = -1;
	while (++index < constructs.length) {
		const resolve = constructs[index].resolveAll;
		if (resolve && !called.includes(resolve)) {
			events = resolve(events, context);
			called.push(resolve);
		}
	}
	return events;
}

const attention = {
	name: "attention",
	resolveAll: resolveAllAttention,
	tokenize: tokenizeAttention
};
function resolveAllAttention(events, context) {
	let index = -1;
	let nextEvents;
	while (++index < events.length) if (events[index][0] === "enter" && events[index][1].type === "attentionSequence" && events[index][1]._close) {
		let open = index;
		while (open--) if (events[open][0] === "exit" && events[open][1].type === "attentionSequence" && events[open][1]._open && context.sliceSerialize(events[open][1]).charCodeAt(0) === context.sliceSerialize(events[index][1]).charCodeAt(0)) {
			if ((events[open][1]._close || events[index][1]._open) && (events[index][1].end.offset - events[index][1].start.offset) % 3 && !((events[open][1].end.offset - events[open][1].start.offset + events[index][1].end.offset - events[index][1].start.offset) % 3)) continue;
			const use = events[open][1].end.offset - events[open][1].start.offset > 1 && events[index][1].end.offset - events[index][1].start.offset > 1 ? 2 : 1;
			const start = { ...events[open][1].end };
			const end = { ...events[index][1].start };
			movePoint(start, -use);
			movePoint(end, use);
			const openingSequence = {
				type: use > 1 ? "strongSequence" : "emphasisSequence",
				start,
				end: { ...events[open][1].end }
			};
			const closingSequence = {
				type: use > 1 ? "strongSequence" : "emphasisSequence",
				start: { ...events[index][1].start },
				end
			};
			const text = {
				type: use > 1 ? "strongText" : "emphasisText",
				start: { ...events[open][1].end },
				end: { ...events[index][1].start }
			};
			const group = {
				type: use > 1 ? "strong" : "emphasis",
				start: { ...openingSequence.start },
				end: { ...closingSequence.end }
			};
			events[open][1].end = { ...openingSequence.start };
			events[index][1].start = { ...closingSequence.end };
			nextEvents = [];
			if (events[open][1].end.offset - events[open][1].start.offset) nextEvents = push(nextEvents, [[
				"enter",
				events[open][1],
				context
			], [
				"exit",
				events[open][1],
				context
			]]);
			nextEvents = push(nextEvents, [
				[
					"enter",
					group,
					context
				],
				[
					"enter",
					openingSequence,
					context
				],
				[
					"exit",
					openingSequence,
					context
				],
				[
					"enter",
					text,
					context
				]
			]);
			nextEvents = push(nextEvents, resolveAll(context.parser.constructs.insideSpan.null, events.slice(open + 1, index), context));
			nextEvents = push(nextEvents, [
				[
					"exit",
					text,
					context
				],
				[
					"enter",
					closingSequence,
					context
				],
				[
					"exit",
					closingSequence,
					context
				],
				[
					"exit",
					group,
					context
				]
			]);
			let offset = 0;
			if (events[index][1].end.offset - events[index][1].start.offset) {
				offset = 2;
				nextEvents = push(nextEvents, [[
					"enter",
					events[index][1],
					context
				], [
					"exit",
					events[index][1],
					context
				]]);
			}
			splice(events, open - 1, index - open + 3, nextEvents);
			index = open + nextEvents.length - offset - 2;
			break;
		}
	}
	index = -1;
	while (++index < events.length) if (events[index][1].type === "attentionSequence") events[index][1].type = "data";
	return events;
}
function tokenizeAttention(effects, ok) {
	const attentionMarkers = this.parser.constructs.attentionMarkers.null;
	const previous = this.previous;
	const before = classifyCharacter(previous);
	let marker;
	return start;
	function start(code) {
		marker = code;
		effects.enter("attentionSequence");
		return inside(code);
	}
	function inside(code) {
		if (code === marker) {
			effects.consume(code);
			return inside;
		}
		const token = effects.exit("attentionSequence");
		const after = classifyCharacter(code);
		const open = !after || after === 2 && before || attentionMarkers.includes(code) && code !== 42 && code !== 95;
		const close = !before || before === 2 && after || attentionMarkers.includes(previous) && previous !== 42 && previous !== 95;
		token._open = Boolean(marker === 42 ? open : open && (before || !close));
		token._close = Boolean(marker === 42 ? close : close && (after || !open));
		return ok(code);
	}
}
function movePoint(point, offset) {
	point.column += offset;
	point.offset += offset;
	point._bufferIndex += offset;
}

const autolink = {
	name: "autolink",
	tokenize: tokenizeAutolink
};
function tokenizeAutolink(effects, ok, nok) {
	let size = 0;
	return start;
	function start(code) {
		effects.enter("autolink");
		effects.enter("autolinkMarker");
		effects.consume(code);
		effects.exit("autolinkMarker");
		effects.enter("autolinkProtocol");
		return open;
	}
	function open(code) {
		if (asciiAlpha(code)) {
			effects.consume(code);
			return schemeOrEmailAtext;
		}
		if (code === 64) return nok(code);
		return emailAtext(code);
	}
	function schemeOrEmailAtext(code) {
		if (code === 43 || code === 45 || code === 46 || asciiAlphanumeric(code)) {
			size = 1;
			return schemeInsideOrEmailAtext(code);
		}
		return emailAtext(code);
	}
	function schemeInsideOrEmailAtext(code) {
		if (code === 58) {
			effects.consume(code);
			size = 0;
			return urlInside;
		}
		if ((code === 43 || code === 45 || code === 46 || asciiAlphanumeric(code)) && size++ < 32) {
			effects.consume(code);
			return schemeInsideOrEmailAtext;
		}
		size = 0;
		return emailAtext(code);
	}
	function urlInside(code) {
		if (code === 62) {
			effects.exit("autolinkProtocol");
			effects.enter("autolinkMarker");
			effects.consume(code);
			effects.exit("autolinkMarker");
			effects.exit("autolink");
			return ok;
		}
		if (code === null || code === 32 || code === 60 || asciiControl(code)) return nok(code);
		effects.consume(code);
		return urlInside;
	}
	function emailAtext(code) {
		if (code === 64) {
			effects.consume(code);
			return emailAtSignOrDot;
		}
		if (asciiAtext(code)) {
			effects.consume(code);
			return emailAtext;
		}
		return nok(code);
	}
	function emailAtSignOrDot(code) {
		return asciiAlphanumeric(code) ? emailLabel(code) : nok(code);
	}
	function emailLabel(code) {
		if (code === 46) {
			effects.consume(code);
			size = 0;
			return emailAtSignOrDot;
		}
		if (code === 62) {
			effects.exit("autolinkProtocol").type = "autolinkEmail";
			effects.enter("autolinkMarker");
			effects.consume(code);
			effects.exit("autolinkMarker");
			effects.exit("autolink");
			return ok;
		}
		return emailValue(code);
	}
	function emailValue(code) {
		if ((code === 45 || asciiAlphanumeric(code)) && size++ < 63) {
			const next = code === 45 ? emailValue : emailLabel;
			effects.consume(code);
			return next;
		}
		return nok(code);
	}
}

const blankLine = {
	partial: true,
	tokenize: tokenizeBlankLine
};
function tokenizeBlankLine(effects, ok, nok) {
	return start;
	function start(code) {
		return markdownSpace(code) ? factorySpace(effects, after, "linePrefix")(code) : after(code);
	}
	function after(code) {
		return code === null || markdownLineEnding(code) ? ok(code) : nok(code);
	}
}

const blockQuote = {
	continuation: { tokenize: tokenizeBlockQuoteContinuation },
	exit: exit$1,
	name: "blockQuote",
	tokenize: tokenizeBlockQuoteStart
};
function tokenizeBlockQuoteStart(effects, ok, nok) {
	const self = this;
	return start;
	function start(code) {
		if (code === 62) {
			const state = self.containerState;
			if (!state.open) {
				effects.enter("blockQuote", { _container: true });
				state.open = true;
			}
			effects.enter("blockQuotePrefix");
			effects.enter("blockQuoteMarker");
			effects.consume(code);
			effects.exit("blockQuoteMarker");
			return after;
		}
		return nok(code);
	}
	function after(code) {
		if (markdownSpace(code)) {
			effects.enter("blockQuotePrefixWhitespace");
			effects.consume(code);
			effects.exit("blockQuotePrefixWhitespace");
			effects.exit("blockQuotePrefix");
			return ok;
		}
		effects.exit("blockQuotePrefix");
		return ok(code);
	}
}
function tokenizeBlockQuoteContinuation(effects, ok, nok) {
	const self = this;
	return contStart;
	function contStart(code) {
		if (markdownSpace(code)) return factorySpace(effects, contBefore, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code);
		return contBefore(code);
	}
	function contBefore(code) {
		return effects.attempt(blockQuote, ok, nok)(code);
	}
}
function exit$1(effects) {
	effects.exit("blockQuote");
}

const characterEscape = {
	name: "characterEscape",
	tokenize: tokenizeCharacterEscape
};
function tokenizeCharacterEscape(effects, ok, nok) {
	return start;
	function start(code) {
		effects.enter("characterEscape");
		effects.enter("escapeMarker");
		effects.consume(code);
		effects.exit("escapeMarker");
		return inside;
	}
	function inside(code) {
		if (asciiPunctuation(code)) {
			effects.enter("characterEscapeValue");
			effects.consume(code);
			effects.exit("characterEscapeValue");
			effects.exit("characterEscape");
			return ok;
		}
		return nok(code);
	}
}

const characterReference = {
	name: "characterReference",
	tokenize: tokenizeCharacterReference
};
function tokenizeCharacterReference(effects, ok, nok) {
	const self = this;
	let size = 0;
	let max;
	let test;
	return start;
	function start(code) {
		effects.enter("characterReference");
		effects.enter("characterReferenceMarker");
		effects.consume(code);
		effects.exit("characterReferenceMarker");
		return open;
	}
	function open(code) {
		if (code === 35) {
			effects.enter("characterReferenceMarkerNumeric");
			effects.consume(code);
			effects.exit("characterReferenceMarkerNumeric");
			return numeric;
		}
		effects.enter("characterReferenceValue");
		max = 31;
		test = asciiAlphanumeric;
		return value(code);
	}
	function numeric(code) {
		if (code === 88 || code === 120) {
			effects.enter("characterReferenceMarkerHexadecimal");
			effects.consume(code);
			effects.exit("characterReferenceMarkerHexadecimal");
			effects.enter("characterReferenceValue");
			max = 6;
			test = asciiHexDigit;
			return value;
		}
		effects.enter("characterReferenceValue");
		max = 7;
		test = asciiDigit;
		return value(code);
	}
	function value(code) {
		if (code === 59 && size) {
			const token = effects.exit("characterReferenceValue");
			if (test === asciiAlphanumeric && !decodeNamedCharacterReference(self.sliceSerialize(token))) return nok(code);
			effects.enter("characterReferenceMarker");
			effects.consume(code);
			effects.exit("characterReferenceMarker");
			effects.exit("characterReference");
			return ok;
		}
		if (test(code) && size++ < max) {
			effects.consume(code);
			return value;
		}
		return nok(code);
	}
}

const nonLazyContinuation$1 = {
	partial: true,
	tokenize: tokenizeNonLazyContinuation$1
};
function tokenizeNonLazyContinuation$1(effects, ok, nok) {
	const self = this;
	return start;
	function start(code) {
		if (code === null) return nok(code);
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return after;
	}
	function after(code) {
		return self.parser.lazy[self.now().line] ? nok(code) : ok(code);
	}
}

const codeFenced = {
	concrete: true,
	name: "codeFenced",
	tokenize: tokenizeCodeFenced
};
function tokenizeCodeFenced(effects, ok, nok) {
	const self = this;
	const closeStart = {
		partial: true,
		tokenize: tokenizeCloseStart
	};
	let initialPrefix = 0;
	let sizeOpen = 0;
	let marker;
	return start;
	function start(code) {
		return beforeSequenceOpen(code);
	}
	function beforeSequenceOpen(code) {
		const tail = self.events[self.events.length - 1];
		initialPrefix = tail && tail[1].type === "linePrefix" ? tail[2].sliceSerialize(tail[1], true).length : 0;
		marker = code;
		effects.enter("codeFenced");
		effects.enter("codeFencedFence");
		effects.enter("codeFencedFenceSequence");
		return sequenceOpen(code);
	}
	function sequenceOpen(code) {
		if (code === marker) {
			sizeOpen++;
			effects.consume(code);
			return sequenceOpen;
		}
		if (sizeOpen < 3) return nok(code);
		effects.exit("codeFencedFenceSequence");
		return markdownSpace(code) ? factorySpace(effects, infoBefore, "whitespace")(code) : infoBefore(code);
	}
	function infoBefore(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("codeFencedFence");
			return self.interrupt ? ok(code) : effects.check(nonLazyContinuation$1, atNonLazyBreak, after)(code);
		}
		effects.enter("codeFencedFenceInfo");
		effects.enter("chunkString", { contentType: "string" });
		return info(code);
	}
	function info(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("chunkString");
			effects.exit("codeFencedFenceInfo");
			return infoBefore(code);
		}
		if (markdownSpace(code)) {
			effects.exit("chunkString");
			effects.exit("codeFencedFenceInfo");
			return factorySpace(effects, metaBefore, "whitespace")(code);
		}
		if (code === 96 && code === marker) return nok(code);
		effects.consume(code);
		return info;
	}
	function metaBefore(code) {
		if (code === null || markdownLineEnding(code)) return infoBefore(code);
		effects.enter("codeFencedFenceMeta");
		effects.enter("chunkString", { contentType: "string" });
		return meta(code);
	}
	function meta(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("chunkString");
			effects.exit("codeFencedFenceMeta");
			return infoBefore(code);
		}
		if (code === 96 && code === marker) return nok(code);
		effects.consume(code);
		return meta;
	}
	function atNonLazyBreak(code) {
		return effects.attempt(closeStart, after, contentBefore)(code);
	}
	function contentBefore(code) {
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return contentStart;
	}
	function contentStart(code) {
		return initialPrefix > 0 && markdownSpace(code) ? factorySpace(effects, beforeContentChunk, "linePrefix", initialPrefix + 1)(code) : beforeContentChunk(code);
	}
	function beforeContentChunk(code) {
		if (code === null || markdownLineEnding(code)) return effects.check(nonLazyContinuation$1, atNonLazyBreak, after)(code);
		effects.enter("codeFlowValue");
		return contentChunk(code);
	}
	function contentChunk(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("codeFlowValue");
			return beforeContentChunk(code);
		}
		effects.consume(code);
		return contentChunk;
	}
	function after(code) {
		effects.exit("codeFenced");
		return ok(code);
	}
	function tokenizeCloseStart(effects, ok, nok) {
		let size = 0;
		return startBefore;
		function startBefore(code) {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return start;
		}
		function start(code) {
			effects.enter("codeFencedFence");
			return markdownSpace(code) ? factorySpace(effects, beforeSequenceClose, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code) : beforeSequenceClose(code);
		}
		function beforeSequenceClose(code) {
			if (code === marker) {
				effects.enter("codeFencedFenceSequence");
				return sequenceClose(code);
			}
			return nok(code);
		}
		function sequenceClose(code) {
			if (code === marker) {
				size++;
				effects.consume(code);
				return sequenceClose;
			}
			if (size >= sizeOpen) {
				effects.exit("codeFencedFenceSequence");
				return markdownSpace(code) ? factorySpace(effects, sequenceCloseAfter, "whitespace")(code) : sequenceCloseAfter(code);
			}
			return nok(code);
		}
		function sequenceCloseAfter(code) {
			if (code === null || markdownLineEnding(code)) {
				effects.exit("codeFencedFence");
				return ok(code);
			}
			return nok(code);
		}
	}
}

const codeIndented = {
	name: "codeIndented",
	tokenize: tokenizeCodeIndented
};
const furtherStart = {
	partial: true,
	tokenize: tokenizeFurtherStart
};
function tokenizeCodeIndented(effects, ok, nok) {
	return start;
	function start(code) {
		effects.enter("codeIndented");
		return factorySpaceMinMax(effects, atBreak, nok, "linePrefix", 4, 4)(code);
	}
	function atBreak(code) {
		if (code === null) return after(code);
		if (markdownLineEnding(code)) return effects.attempt(furtherStart, atBreak, after)(code);
		effects.enter("codeFlowValue");
		return inside(code);
	}
	function inside(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("codeFlowValue");
			return atBreak(code);
		}
		effects.consume(code);
		return inside;
	}
	function after(code) {
		effects.exit("codeIndented");
		return ok(code);
	}
}
function tokenizeFurtherStart(effects, ok, nok) {
	const self = this;
	return furtherStart;
	function furtherStart(code) {
		if (self.parser.lazy[self.now().line]) return nok(code);
		if (markdownLineEnding(code)) {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return furtherStart;
		}
		return factorySpaceMinMax(effects, ok, onNotEnoughPrefix, "linePrefix", 4, 4)(code);
	}
	function onNotEnoughPrefix(code) {
		return markdownLineEnding(code) ? furtherStart(code) : nok(code);
	}
}

const codeText = {
	name: "codeText",
	previous: previous$2,
	resolve: resolveCodeText,
	tokenize: tokenizeCodeText
};
function resolveCodeText(events) {
	let tailExitIndex = events.length - 4;
	let headEnterIndex = 3;
	let index;
	let enter;
	if ((events[headEnterIndex][1].type === "lineEnding" || events[headEnterIndex][1].type === "space") && (events[tailExitIndex][1].type === "lineEnding" || events[tailExitIndex][1].type === "space")) {
		index = headEnterIndex;
		while (++index < tailExitIndex) if (events[index][1].type === "codeTextData") {
			events[headEnterIndex][1].type = "codeTextPadding";
			events[tailExitIndex][1].type = "codeTextPadding";
			headEnterIndex += 2;
			tailExitIndex -= 2;
			break;
		}
	}
	index = headEnterIndex - 1;
	tailExitIndex++;
	while (++index <= tailExitIndex) if (enter === void 0) {
		if (index !== tailExitIndex && events[index][1].type !== "lineEnding") enter = index;
	} else if (index === tailExitIndex || events[index][1].type === "lineEnding") {
		events[enter][1].type = "codeTextData";
		if (index !== enter + 2) {
			events[enter][1].end = events[index - 1][1].end;
			events.splice(enter + 2, index - enter - 2);
			tailExitIndex -= index - enter - 2;
			index = enter + 2;
		}
		enter = void 0;
	}
	return events;
}
function previous$2(code) {
	return code !== 96 || this.events[this.events.length - 1][1].type === "characterEscape";
}
function tokenizeCodeText(effects, ok, nok) {
	let sizeOpen = 0;
	let size;
	let token;
	return start;
	function start(code) {
		effects.enter("codeText");
		effects.enter("codeTextSequence");
		return sequenceOpen(code);
	}
	function sequenceOpen(code) {
		if (code === 96) {
			effects.consume(code);
			sizeOpen++;
			return sequenceOpen;
		}
		effects.exit("codeTextSequence");
		return between(code);
	}
	function between(code) {
		if (code === null) return nok(code);
		if (code === 32) {
			effects.enter("space");
			effects.consume(code);
			effects.exit("space");
			return between;
		}
		if (code === 96) {
			token = effects.enter("codeTextSequence");
			size = 0;
			return sequenceClose(code);
		}
		if (markdownLineEnding(code)) {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return between;
		}
		effects.enter("codeTextData");
		return data(code);
	}
	function data(code) {
		if (code === null || code === 32 || code === 96 || markdownLineEnding(code)) {
			effects.exit("codeTextData");
			return between(code);
		}
		effects.consume(code);
		return data;
	}
	function sequenceClose(code) {
		if (code === 96) {
			effects.consume(code);
			size++;
			return sequenceClose;
		}
		if (size === sizeOpen) {
			effects.exit("codeTextSequence");
			effects.exit("codeText");
			return ok(code);
		}
		token.type = "codeTextData";
		return data(code);
	}
}

var SpliceBuffer = class {
	constructor(initial) {
		this.left = initial ? [...initial] : [];
		this.right = [];
	}
	get(index) {
		if (index < 0 || index >= this.left.length + this.right.length) throw new RangeError("Cannot access index `" + index + "` in a splice buffer of size `" + (this.left.length + this.right.length) + "`");
		if (index < this.left.length) return this.left[index];
		return this.right[this.right.length - index + this.left.length - 1];
	}
	get length() {
		return this.left.length + this.right.length;
	}
	shift() {
		this.setCursor(0);
		return this.right.pop();
	}
	slice(start, end) {
		const stop = end === null || end === void 0 ? Number.POSITIVE_INFINITY : end;
		if (stop < this.left.length) return this.left.slice(start, stop);
		if (start > this.left.length) return this.right.slice(this.right.length - stop + this.left.length, this.right.length - start + this.left.length).reverse();
		return this.left.slice(start).concat(this.right.slice(this.right.length - stop + this.left.length).reverse());
	}
	splice(start, deleteCount, items) {
		const count = deleteCount || 0;
		this.setCursor(Math.trunc(start));
		const removed = this.right.splice(this.right.length - count, Number.POSITIVE_INFINITY);
		if (items) chunkedPush(this.left, items);
		return removed.reverse();
	}
	pop() {
		this.setCursor(Number.POSITIVE_INFINITY);
		return this.left.pop();
	}
	push(item) {
		this.setCursor(Number.POSITIVE_INFINITY);
		this.left.push(item);
	}
	pushMany(items) {
		this.setCursor(Number.POSITIVE_INFINITY);
		chunkedPush(this.left, items);
	}
	unshift(item) {
		this.setCursor(0);
		this.right.push(item);
	}
	unshiftMany(items) {
		this.setCursor(0);
		chunkedPush(this.right, items.reverse());
	}
	setCursor(n) {
		if (n === this.left.length || n > this.left.length && this.right.length === 0 || n < 0 && this.left.length === 0) return;
		if (n < this.left.length) {
			const removed = this.left.splice(n, Number.POSITIVE_INFINITY);
			chunkedPush(this.right, removed.reverse());
		} else {
			const removed = this.right.splice(this.left.length + this.right.length - n, Number.POSITIVE_INFINITY);
			chunkedPush(this.left, removed.reverse());
		}
	}
};
function chunkedPush(list, right) {
	let chunkStart = 0;
	if (right.length < 1e4) list.push(...right);
	else while (chunkStart < right.length) {
		list.push(...right.slice(chunkStart, chunkStart + 1e4));
		chunkStart += 1e4;
	}
}

function subtokenize(eventsArray) {
	const jumps = {};
	let index = -1;
	let event;
	let lineIndex;
	let otherIndex;
	let otherEvent;
	let parameters;
	let subevents;
	let more;
	const events = new SpliceBuffer(eventsArray);
	while (++index < events.length) {
		while (index in jumps) index = jumps[index];
		event = events.get(index);
		if (index && event[1].type === "chunkFlow" && events.get(index - 1)[1].type === "listItemPrefix") {
			subevents = event[1]._tokenizer.events;
			otherIndex = 0;
			if (otherIndex < subevents.length && subevents[otherIndex][1].type === "lineEndingBlank") otherIndex += 2;
			if (otherIndex < subevents.length && subevents[otherIndex][1].type === "content") while (++otherIndex < subevents.length) {
				if (subevents[otherIndex][1].type === "content") break;
				if (subevents[otherIndex][1].type === "chunkText") {
					subevents[otherIndex][1]._isInFirstContentOfListItem = true;
					otherIndex++;
				}
			}
		}
		if (event[0] === "enter") {
			if (event[1].contentType) {
				Object.assign(jumps, subcontent(events, index));
				index = jumps[index];
				more = true;
			}
		} else if (event[1]._container) {
			otherIndex = index;
			lineIndex = void 0;
			while (otherIndex--) {
				otherEvent = events.get(otherIndex);
				if (otherEvent[1].type === "lineEnding" || otherEvent[1].type === "lineEndingBlank") {
					if (otherEvent[0] === "enter") {
						if (lineIndex) events.get(lineIndex)[1].type = "lineEndingBlank";
						otherEvent[1].type = "lineEnding";
						lineIndex = otherIndex;
					}
				} else if (otherEvent[1].type === "linePrefix" || otherEvent[1].type === "listItemIndent") {} else break;
			}
			if (lineIndex) {
				event[1].end = { ...events.get(lineIndex)[1].start };
				parameters = events.slice(lineIndex, index);
				parameters.unshift(event);
				events.splice(lineIndex, index - lineIndex + 1, parameters);
			}
		}
	}
	splice(eventsArray, 0, Number.POSITIVE_INFINITY, events.slice(0));
	return !more;
}
function subcontent(events, eventIndex) {
	const token = events.get(eventIndex)[1];
	const context = events.get(eventIndex)[2];
	let startPosition = eventIndex - 1;
	const startPositions = [];
	let tokenizer = token._tokenizer;
	if (!tokenizer) {
		tokenizer = context.parser[token.contentType](token.start);
		if (token._contentTypeTextTrailing) tokenizer._contentTypeTextTrailing = true;
	}
	const childEvents = tokenizer.events;
	const jumps = [];
	const gaps = {};
	let stream;
	let previous;
	let index = -1;
	let current = token;
	let adjust = 0;
	let start = 0;
	const breaks = [start];
	while (current) {
		while (events.get(++startPosition)[1] !== current);
		startPositions.push(startPosition);
		if (!current._tokenizer) {
			stream = context.sliceStream(current);
			if (!current.next) stream.push(null);
			if (previous) tokenizer.defineSkip(current.start);
			if (current._isInFirstContentOfListItem) tokenizer._gfmTasklistFirstContentOfListItem = true;
			tokenizer.write(stream);
			if (current._isInFirstContentOfListItem) tokenizer._gfmTasklistFirstContentOfListItem = void 0;
		}
		previous = current;
		current = current.next;
	}
	current = token;
	while (++index < childEvents.length) if (childEvents[index][0] === "exit" && childEvents[index - 1][0] === "enter" && childEvents[index][1].type === childEvents[index - 1][1].type && childEvents[index][1].start.line !== childEvents[index][1].end.line) {
		start = index + 1;
		breaks.push(start);
		current._tokenizer = void 0;
		current.previous = void 0;
		current = current.next;
	}
	tokenizer.events = [];
	if (current) {
		current._tokenizer = void 0;
		current.previous = void 0;
	} else breaks.pop();
	index = breaks.length;
	while (index--) {
		const slice = childEvents.slice(breaks[index], breaks[index + 1]);
		const start = startPositions.pop();
		jumps.push([start, start + slice.length - 1]);
		events.splice(start, 2, slice);
	}
	jumps.reverse();
	index = -1;
	while (++index < jumps.length) {
		gaps[adjust + jumps[index][0]] = adjust + jumps[index][1];
		adjust += jumps[index][1] - jumps[index][0] - 1;
	}
	return gaps;
}

const content = {
	resolve: resolveContent,
	tokenize: tokenizeContent
};
const continuationConstruct = {
	partial: true,
	tokenize: tokenizeContinuation
};
function resolveContent(events) {
	subtokenize(events);
	return events;
}
function tokenizeContent(effects, ok) {
	let previous;
	return chunkStart;
	function chunkStart(code) {
		effects.enter("content");
		previous = effects.enter("chunkContent", { contentType: "content" });
		return chunkInside(code);
	}
	function chunkInside(code) {
		if (code === null) return contentEnd(code);
		if (markdownLineEnding(code)) return effects.check(continuationConstruct, contentContinue, contentEnd)(code);
		effects.consume(code);
		return chunkInside;
	}
	function contentEnd(code) {
		effects.exit("chunkContent");
		effects.exit("content");
		return ok(code);
	}
	function contentContinue(code) {
		effects.consume(code);
		effects.exit("chunkContent");
		previous.next = effects.enter("chunkContent", {
			contentType: "content",
			previous
		});
		previous = previous.next;
		return chunkInside;
	}
}
function tokenizeContinuation(effects, ok, nok) {
	const self = this;
	return startLookahead;
	function startLookahead(code) {
		effects.exit("chunkContent");
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return factorySpace(effects, prefixed, "linePrefix");
	}
	function prefixed(code) {
		if (code === null || markdownLineEnding(code)) return nok(code);
		const tail = self.events[self.events.length - 1];
		if (!self.parser.constructs.disable.null.includes("codeIndented") && tail && tail[1].type === "linePrefix" && tail[2].sliceSerialize(tail[1], true).length >= 4) return ok(code);
		return effects.interrupt(self.parser.constructs.flow, nok, ok)(code);
	}
}

function factoryDestination(effects, ok, nok, type, literalType, literalMarkerType, rawType, stringType, max) {
	const limit = max || Number.POSITIVE_INFINITY;
	let balance = 0;
	return start;
	function start(code) {
		if (code === 60) {
			effects.enter(type);
			effects.enter(literalType);
			effects.enter(literalMarkerType);
			effects.consume(code);
			effects.exit(literalMarkerType);
			return enclosedBefore;
		}
		if (code === null || code === 32 || code === 41 || asciiControl(code)) return nok(code);
		effects.enter(type);
		effects.enter(rawType);
		effects.enter(stringType);
		effects.enter("chunkString", { contentType: "string" });
		return raw(code);
	}
	function enclosedBefore(code) {
		if (code === 62) {
			effects.enter(literalMarkerType);
			effects.consume(code);
			effects.exit(literalMarkerType);
			effects.exit(literalType);
			effects.exit(type);
			return ok;
		}
		effects.enter(stringType);
		effects.enter("chunkString", { contentType: "string" });
		return enclosed(code);
	}
	function enclosed(code) {
		if (code === 62) {
			effects.exit("chunkString");
			effects.exit(stringType);
			return enclosedBefore(code);
		}
		if (code === null || code === 60 || markdownLineEnding(code)) return nok(code);
		effects.consume(code);
		return code === 92 ? enclosedEscape : enclosed;
	}
	function enclosedEscape(code) {
		if (code === 60 || code === 62 || code === 92) {
			effects.consume(code);
			return enclosed;
		}
		return enclosed(code);
	}
	function raw(code) {
		if (!balance && (code === null || code === 41 || markdownLineEndingOrSpace(code))) {
			effects.exit("chunkString");
			effects.exit(stringType);
			effects.exit(rawType);
			effects.exit(type);
			return ok(code);
		}
		if (balance < limit && code === 40) {
			effects.consume(code);
			balance++;
			return raw;
		}
		if (code === 41) {
			effects.consume(code);
			balance--;
			return raw;
		}
		if (code === null || code === 32 || code === 40 || asciiControl(code)) return nok(code);
		effects.consume(code);
		return code === 92 ? rawEscape : raw;
	}
	function rawEscape(code) {
		if (code === 40 || code === 41 || code === 92) {
			effects.consume(code);
			return raw;
		}
		return raw(code);
	}
}

function factoryLabel(effects, ok, nok, type, markerType, stringType) {
	const self = this;
	let size = 0;
	let seen;
	return start;
	function start(code) {
		effects.enter(type);
		effects.enter(markerType);
		effects.consume(code);
		effects.exit(markerType);
		effects.enter(stringType);
		return atBreak;
	}
	function atBreak(code) {
		if (size > 999 || code === null || code === 91 || code === 93 && !seen ||
		/* c8 ignore next 3 */
		code === 94 && !size && "_hiddenFootnoteSupport" in self.parser.constructs) return nok(code);
		if (code === 93) {
			effects.exit(stringType);
			effects.enter(markerType);
			effects.consume(code);
			effects.exit(markerType);
			effects.exit(type);
			return ok;
		}
		if (markdownLineEnding(code)) {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return atBreak;
		}
		effects.enter("chunkString", { contentType: "string" });
		return labelInside(code);
	}
	function labelInside(code) {
		if (code === null || code === 91 || code === 93 || markdownLineEnding(code) || size++ > 999) {
			effects.exit("chunkString");
			return atBreak(code);
		}
		effects.consume(code);
		if (!seen) seen = !markdownSpace(code);
		return code === 92 ? labelEscape : labelInside;
	}
	function labelEscape(code) {
		if (code === 91 || code === 92 || code === 93) {
			effects.consume(code);
			size++;
			return labelInside;
		}
		return labelInside(code);
	}
}

function factoryTitle(effects, ok, nok, type, markerType, stringType) {
	let marker;
	return start;
	function start(code) {
		if (code === 34 || code === 39 || code === 40) {
			effects.enter(type);
			effects.enter(markerType);
			effects.consume(code);
			effects.exit(markerType);
			marker = code === 40 ? 41 : code;
			return begin;
		}
		return nok(code);
	}
	function begin(code) {
		if (code === marker) {
			effects.enter(markerType);
			effects.consume(code);
			effects.exit(markerType);
			effects.exit(type);
			return ok;
		}
		effects.enter(stringType);
		return atBreak(code);
	}
	function atBreak(code) {
		if (code === marker) {
			effects.exit(stringType);
			return begin(marker);
		}
		if (code === null) return nok(code);
		if (markdownLineEnding(code)) {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return factorySpace(effects, atBreak, "linePrefix");
		}
		effects.enter("chunkString", { contentType: "string" });
		return inside(code);
	}
	function inside(code) {
		if (code === marker || code === null || markdownLineEnding(code)) {
			effects.exit("chunkString");
			return atBreak(code);
		}
		effects.consume(code);
		return code === 92 ? escape : inside;
	}
	function escape(code) {
		if (code === marker || code === 92) {
			effects.consume(code);
			return inside;
		}
		return inside(code);
	}
}

function factoryWhitespace(effects, ok) {
	let seen;
	return start;
	function start(code) {
		if (markdownLineEnding(code)) {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			seen = true;
			return start;
		}
		if (markdownSpace(code)) return factorySpace(effects, start, seen ? "linePrefix" : "lineSuffix")(code);
		return ok(code);
	}
}

const definition = {
	name: "definition",
	tokenize: tokenizeDefinition
};
const titleBefore = {
	partial: true,
	tokenize: tokenizeTitleBefore
};
function tokenizeDefinition(effects, ok, nok) {
	const self = this;
	let identifier;
	return start;
	function start(code) {
		effects.enter("definition");
		return before(code);
	}
	function before(code) {
		return factoryLabel.call(self, effects, labelAfter, nok, "definitionLabel", "definitionLabelMarker", "definitionLabelString")(code);
	}
	function labelAfter(code) {
		identifier = normalizeIdentifier(self.sliceSerialize(self.events[self.events.length - 1][1]).slice(1, -1));
		if (code === 58) {
			effects.enter("definitionMarker");
			effects.consume(code);
			effects.exit("definitionMarker");
			return markerAfter;
		}
		return nok(code);
	}
	function markerAfter(code) {
		return markdownLineEndingOrSpace(code) ? factoryWhitespace(effects, destinationBefore)(code) : destinationBefore(code);
	}
	function destinationBefore(code) {
		return factoryDestination(effects, destinationAfter, nok, "definitionDestination", "definitionDestinationLiteral", "definitionDestinationLiteralMarker", "definitionDestinationRaw", "definitionDestinationString")(code);
	}
	function destinationAfter(code) {
		return effects.attempt(titleBefore, after, after)(code);
	}
	function after(code) {
		return markdownSpace(code) ? factorySpace(effects, afterWhitespace, "whitespace")(code) : afterWhitespace(code);
	}
	function afterWhitespace(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("definition");
			self.parser.defined.push(identifier);
			return ok(code);
		}
		return nok(code);
	}
}
function tokenizeTitleBefore(effects, ok, nok) {
	return titleBefore;
	function titleBefore(code) {
		return markdownLineEndingOrSpace(code) ? factoryWhitespace(effects, beforeMarker)(code) : nok(code);
	}
	function beforeMarker(code) {
		return factoryTitle(effects, titleAfter, nok, "definitionTitle", "definitionTitleMarker", "definitionTitleString")(code);
	}
	function titleAfter(code) {
		return markdownSpace(code) ? factorySpace(effects, titleAfterOptionalWhitespace, "whitespace")(code) : titleAfterOptionalWhitespace(code);
	}
	function titleAfterOptionalWhitespace(code) {
		return code === null || markdownLineEnding(code) ? ok(code) : nok(code);
	}
}

const hardBreakEscape = {
	name: "hardBreakEscape",
	tokenize: tokenizeHardBreakEscape
};
function tokenizeHardBreakEscape(effects, ok, nok) {
	return start;
	function start(code) {
		effects.enter("hardBreakEscape");
		effects.consume(code);
		return after;
	}
	function after(code) {
		if (markdownLineEnding(code)) {
			effects.exit("hardBreakEscape");
			return ok(code);
		}
		return nok(code);
	}
}

const headingAtx = {
	name: "headingAtx",
	resolve: resolveHeadingAtx,
	tokenize: tokenizeHeadingAtx
};
function resolveHeadingAtx(events, context) {
	let contentEnd = events.length - 2;
	let contentStart = 3;
	if (events[contentStart][1].type === "whitespace") contentStart += 2;
	if (contentEnd - 2 > contentStart && events[contentEnd][1].type === "whitespace") contentEnd -= 2;
	if (events[contentEnd][1].type === "atxHeadingSequence" && (contentStart === contentEnd - 1 || contentEnd - 4 > contentStart && events[contentEnd - 2][1].type === "whitespace")) contentEnd -= contentStart + 1 === contentEnd ? 2 : 4;
	if (contentEnd > contentStart) {
		const content = {
			type: "atxHeadingText",
			start: events[contentStart][1].start,
			end: events[contentEnd][1].end
		};
		const text = {
			type: "chunkText",
			start: events[contentStart][1].start,
			end: events[contentEnd][1].end,
			contentType: "text"
		};
		splice(events, contentStart, contentEnd - contentStart + 1, [
			[
				"enter",
				content,
				context
			],
			[
				"enter",
				text,
				context
			],
			[
				"exit",
				text,
				context
			],
			[
				"exit",
				content,
				context
			]
		]);
	}
	return events;
}
function tokenizeHeadingAtx(effects, ok, nok) {
	let size = 0;
	return start;
	function start(code) {
		effects.enter("atxHeading");
		return before(code);
	}
	function before(code) {
		effects.enter("atxHeadingSequence");
		return sequenceOpen(code);
	}
	function sequenceOpen(code) {
		if (code === 35 && size++ < 6) {
			effects.consume(code);
			return sequenceOpen;
		}
		if (code === null || markdownLineEndingOrSpace(code)) {
			effects.exit("atxHeadingSequence");
			return atBreak(code);
		}
		return nok(code);
	}
	function atBreak(code) {
		if (code === 35) {
			effects.enter("atxHeadingSequence");
			return sequenceFurther(code);
		}
		if (code === null || markdownLineEnding(code)) {
			effects.exit("atxHeading");
			return ok(code);
		}
		if (markdownSpace(code)) return factorySpace(effects, atBreak, "whitespace")(code);
		effects.enter("atxHeadingText");
		return data(code);
	}
	function sequenceFurther(code) {
		if (code === 35) {
			effects.consume(code);
			return sequenceFurther;
		}
		effects.exit("atxHeadingSequence");
		return atBreak(code);
	}
	function data(code) {
		if (code === null || code === 35 || markdownLineEndingOrSpace(code)) {
			effects.exit("atxHeadingText");
			return atBreak(code);
		}
		effects.consume(code);
		return data;
	}
}

const htmlBlockNames = [
	"address",
	"article",
	"aside",
	"base",
	"basefont",
	"blockquote",
	"body",
	"caption",
	"center",
	"col",
	"colgroup",
	"dd",
	"details",
	"dialog",
	"dir",
	"div",
	"dl",
	"dt",
	"fieldset",
	"figcaption",
	"figure",
	"footer",
	"form",
	"frame",
	"frameset",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"head",
	"header",
	"hr",
	"html",
	"iframe",
	"legend",
	"li",
	"link",
	"main",
	"menu",
	"menuitem",
	"nav",
	"noframes",
	"ol",
	"optgroup",
	"option",
	"p",
	"param",
	"search",
	"section",
	"summary",
	"table",
	"tbody",
	"td",
	"tfoot",
	"th",
	"thead",
	"title",
	"tr",
	"track",
	"ul"
];
const htmlRawNames = [
	"pre",
	"script",
	"style",
	"textarea"
];

const htmlFlow = {
	concrete: true,
	name: "htmlFlow",
	resolveTo: resolveToHtmlFlow,
	tokenize: tokenizeHtmlFlow
};
const blankLineBefore = {
	partial: true,
	tokenize: tokenizeBlankLineBefore
};
function resolveToHtmlFlow(events) {
	let index = events.length;
	while (index--) if (events[index][0] === "enter" && events[index][1].type === "htmlFlow") break;
	if (index > 1 && events[index - 2][1].type === "linePrefix") {
		events[index][1].start = events[index - 2][1].start;
		events[index + 1][1].start = events[index - 2][1].start;
		events.splice(index - 2, 2);
	}
	return events;
}
function tokenizeHtmlFlow(effects, ok, nok) {
	const self = this;
	let marker;
	let closingTag;
	let buffer;
	let index;
	let markerB;
	return start;
	function start(code) {
		return before(code);
	}
	function before(code) {
		effects.enter("htmlFlow");
		effects.enter("htmlFlowData");
		effects.consume(code);
		return open;
	}
	function open(code) {
		if (code === 33) {
			effects.consume(code);
			return declarationOpen;
		}
		if (code === 47) {
			effects.consume(code);
			closingTag = true;
			return tagCloseStart;
		}
		if (code === 63) {
			effects.consume(code);
			marker = 3;
			return self.interrupt ? ok : continuationDeclarationInside;
		}
		if (asciiAlpha(code)) {
			effects.consume(code);
			buffer = String.fromCharCode(code);
			return tagName;
		}
		return nok(code);
	}
	function declarationOpen(code) {
		if (code === 45) {
			effects.consume(code);
			marker = 2;
			return commentOpenInside;
		}
		if (code === 91) {
			effects.consume(code);
			marker = 5;
			index = 0;
			return cdataOpenInside;
		}
		if (asciiAlpha(code)) {
			effects.consume(code);
			marker = 4;
			return self.interrupt ? ok : continuationDeclarationInside;
		}
		return nok(code);
	}
	function commentOpenInside(code) {
		if (code === 45) {
			effects.consume(code);
			return self.interrupt ? ok : continuationDeclarationInside;
		}
		return nok(code);
	}
	function cdataOpenInside(code) {
		if (code === "CDATA[".charCodeAt(index++)) {
			effects.consume(code);
			if (index === 6) return self.interrupt ? ok : continuation;
			return cdataOpenInside;
		}
		return nok(code);
	}
	function tagCloseStart(code) {
		if (asciiAlpha(code)) {
			effects.consume(code);
			buffer = String.fromCharCode(code);
			return tagName;
		}
		return nok(code);
	}
	function tagName(code) {
		if (code === null || code === 47 || code === 62 || markdownLineEndingOrSpace(code)) {
			const slash = code === 47;
			const name = buffer.toLowerCase();
			if (!slash && !closingTag && htmlRawNames.includes(name)) {
				marker = 1;
				return self.interrupt ? ok(code) : continuation(code);
			}
			if (htmlBlockNames.includes(buffer.toLowerCase())) {
				marker = 6;
				if (slash) {
					effects.consume(code);
					return basicSelfClosing;
				}
				return self.interrupt ? ok(code) : continuation(code);
			}
			marker = 7;
			return self.interrupt && !self.parser.lazy[self.now().line] ? nok(code) : closingTag ? completeClosingTagAfter(code) : completeAttributeNameBefore(code);
		}
		if (code === 45 || asciiAlphanumeric(code)) {
			effects.consume(code);
			buffer += String.fromCharCode(code);
			return tagName;
		}
		return nok(code);
	}
	function basicSelfClosing(code) {
		if (code === 62) {
			effects.consume(code);
			return self.interrupt ? ok : continuation;
		}
		return nok(code);
	}
	function completeClosingTagAfter(code) {
		if (markdownSpace(code)) {
			effects.consume(code);
			return completeClosingTagAfter;
		}
		return completeEnd(code);
	}
	function completeAttributeNameBefore(code) {
		if (code === 47) {
			effects.consume(code);
			return completeEnd;
		}
		if (code === 58 || code === 95 || asciiAlpha(code)) {
			effects.consume(code);
			return completeAttributeName;
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return completeAttributeNameBefore;
		}
		return completeEnd(code);
	}
	function completeAttributeName(code) {
		if (code === 45 || code === 46 || code === 58 || code === 95 || asciiAlphanumeric(code)) {
			effects.consume(code);
			return completeAttributeName;
		}
		return completeAttributeNameAfter(code);
	}
	function completeAttributeNameAfter(code) {
		if (code === 61) {
			effects.consume(code);
			return completeAttributeValueBefore;
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return completeAttributeNameAfter;
		}
		return completeAttributeNameBefore(code);
	}
	function completeAttributeValueBefore(code) {
		if (code === null || code === 60 || code === 61 || code === 62 || code === 96) return nok(code);
		if (code === 34 || code === 39) {
			effects.consume(code);
			markerB = code;
			return completeAttributeValueQuoted;
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return completeAttributeValueBefore;
		}
		return completeAttributeValueUnquoted(code);
	}
	function completeAttributeValueQuoted(code) {
		if (code === markerB) {
			effects.consume(code);
			markerB = null;
			return completeAttributeValueQuotedAfter;
		}
		if (code === null || markdownLineEnding(code)) return nok(code);
		effects.consume(code);
		return completeAttributeValueQuoted;
	}
	function completeAttributeValueUnquoted(code) {
		if (code === null || code === 34 || code === 39 || code === 47 || code === 60 || code === 61 || code === 62 || code === 96 || markdownLineEndingOrSpace(code)) return completeAttributeNameAfter(code);
		effects.consume(code);
		return completeAttributeValueUnquoted;
	}
	function completeAttributeValueQuotedAfter(code) {
		if (code === 47 || code === 62 || markdownSpace(code)) return completeAttributeNameBefore(code);
		return nok(code);
	}
	function completeEnd(code) {
		if (code === 62) {
			effects.consume(code);
			return completeAfter;
		}
		return nok(code);
	}
	function completeAfter(code) {
		if (code === null || markdownLineEnding(code)) return continuation(code);
		if (markdownSpace(code)) {
			effects.consume(code);
			return completeAfter;
		}
		return nok(code);
	}
	function continuation(code) {
		if (code === 45 && marker === 2) {
			effects.consume(code);
			return continuationCommentInside;
		}
		if (code === 60 && marker === 1) {
			effects.consume(code);
			return continuationRawTagOpen;
		}
		if (code === 62 && marker === 4) {
			effects.consume(code);
			return continuationClose;
		}
		if (code === 63 && marker === 3) {
			effects.consume(code);
			return continuationDeclarationInside;
		}
		if (code === 93 && marker === 5) {
			effects.consume(code);
			return continuationCdataInside;
		}
		if (markdownLineEnding(code) && (marker === 6 || marker === 7)) {
			effects.exit("htmlFlowData");
			return effects.check(blankLineBefore, continuationAfter, continuationStart)(code);
		}
		if (code === null || markdownLineEnding(code)) {
			effects.exit("htmlFlowData");
			return continuationStart(code);
		}
		effects.consume(code);
		return continuation;
	}
	function continuationStart(code) {
		return effects.check(nonLazyContinuation$1, continuationStartNonLazy, continuationAfter)(code);
	}
	function continuationStartNonLazy(code) {
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return continuationBefore;
	}
	function continuationBefore(code) {
		if (code === null || markdownLineEnding(code)) return continuationStart(code);
		effects.enter("htmlFlowData");
		return continuation(code);
	}
	function continuationCommentInside(code) {
		if (code === 45) {
			effects.consume(code);
			return continuationDeclarationInside;
		}
		return continuation(code);
	}
	function continuationRawTagOpen(code) {
		if (code === 47) {
			effects.consume(code);
			buffer = "";
			return continuationRawEndTag;
		}
		return continuation(code);
	}
	function continuationRawEndTag(code) {
		if (code === 62) {
			const name = buffer.toLowerCase();
			if (htmlRawNames.includes(name)) {
				effects.consume(code);
				return continuationClose;
			}
			return continuation(code);
		}
		if (asciiAlpha(code) && buffer.length < 8) {
			effects.consume(code);
			buffer += String.fromCharCode(code);
			return continuationRawEndTag;
		}
		return continuation(code);
	}
	function continuationCdataInside(code) {
		if (code === 93) {
			effects.consume(code);
			return continuationDeclarationInside;
		}
		return continuation(code);
	}
	function continuationDeclarationInside(code) {
		if (code === 62) {
			effects.consume(code);
			return continuationClose;
		}
		if (code === 45 && marker === 2) {
			effects.consume(code);
			return continuationDeclarationInside;
		}
		return continuation(code);
	}
	function continuationClose(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("htmlFlowData");
			return continuationAfter(code);
		}
		effects.consume(code);
		return continuationClose;
	}
	function continuationAfter(code) {
		effects.exit("htmlFlow");
		return ok(code);
	}
}
function tokenizeBlankLineBefore(effects, ok, nok) {
	return start;
	function start(code) {
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return effects.attempt(blankLine, ok, nok);
	}
}

const htmlText = {
	name: "htmlText",
	tokenize: tokenizeHtmlText
};
function tokenizeHtmlText(effects, ok, nok) {
	const self = this;
	let marker;
	let index;
	let returnState;
	return start;
	function start(code) {
		effects.enter("htmlText");
		effects.enter("htmlTextData");
		effects.consume(code);
		return open;
	}
	function open(code) {
		if (code === 33) {
			effects.consume(code);
			return declarationOpen;
		}
		if (code === 47) {
			effects.consume(code);
			return tagCloseStart;
		}
		if (code === 63) {
			effects.consume(code);
			return instruction;
		}
		if (asciiAlpha(code)) {
			effects.consume(code);
			return tagOpen;
		}
		return nok(code);
	}
	function declarationOpen(code) {
		if (code === 45) {
			effects.consume(code);
			return commentOpenInside;
		}
		if (code === 91) {
			effects.consume(code);
			index = 0;
			return cdataOpenInside;
		}
		if (asciiAlpha(code)) {
			effects.consume(code);
			return declaration;
		}
		return nok(code);
	}
	function commentOpenInside(code) {
		if (code === 45) {
			effects.consume(code);
			return commentEnd;
		}
		return nok(code);
	}
	function comment(code) {
		if (code === null) return nok(code);
		if (code === 45) {
			effects.consume(code);
			return commentClose;
		}
		if (markdownLineEnding(code)) {
			returnState = comment;
			return lineEndingBefore(code);
		}
		effects.consume(code);
		return comment;
	}
	function commentClose(code) {
		if (code === 45) {
			effects.consume(code);
			return commentEnd;
		}
		return comment(code);
	}
	function commentEnd(code) {
		return code === 62 ? end(code) : code === 45 ? commentClose(code) : comment(code);
	}
	function cdataOpenInside(code) {
		if (code === "CDATA[".charCodeAt(index++)) {
			effects.consume(code);
			return index === 6 ? cdata : cdataOpenInside;
		}
		return nok(code);
	}
	function cdata(code) {
		if (code === null) return nok(code);
		if (code === 93) {
			effects.consume(code);
			return cdataClose;
		}
		if (markdownLineEnding(code)) {
			returnState = cdata;
			return lineEndingBefore(code);
		}
		effects.consume(code);
		return cdata;
	}
	function cdataClose(code) {
		if (code === 93) {
			effects.consume(code);
			return cdataEnd;
		}
		return cdata(code);
	}
	function cdataEnd(code) {
		if (code === 62) return end(code);
		if (code === 93) {
			effects.consume(code);
			return cdataEnd;
		}
		return cdata(code);
	}
	function declaration(code) {
		if (code === null || code === 62) return end(code);
		if (markdownLineEnding(code)) {
			returnState = declaration;
			return lineEndingBefore(code);
		}
		effects.consume(code);
		return declaration;
	}
	function instruction(code) {
		if (code === null) return nok(code);
		if (code === 63) {
			effects.consume(code);
			return instructionClose;
		}
		if (markdownLineEnding(code)) {
			returnState = instruction;
			return lineEndingBefore(code);
		}
		effects.consume(code);
		return instruction;
	}
	function instructionClose(code) {
		return code === 62 ? end(code) : instruction(code);
	}
	function tagCloseStart(code) {
		if (asciiAlpha(code)) {
			effects.consume(code);
			return tagClose;
		}
		return nok(code);
	}
	function tagClose(code) {
		if (code === 45 || asciiAlphanumeric(code)) {
			effects.consume(code);
			return tagClose;
		}
		return tagCloseBetween(code);
	}
	function tagCloseBetween(code) {
		if (markdownLineEnding(code)) {
			returnState = tagCloseBetween;
			return lineEndingBefore(code);
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return tagCloseBetween;
		}
		return end(code);
	}
	function tagOpen(code) {
		if (code === 45 || asciiAlphanumeric(code)) {
			effects.consume(code);
			return tagOpen;
		}
		if (code === 47 || code === 62 || markdownLineEndingOrSpace(code)) return tagOpenBetween(code);
		return nok(code);
	}
	function tagOpenBetween(code) {
		if (code === 47) {
			effects.consume(code);
			return end;
		}
		if (code === 58 || code === 95 || asciiAlpha(code)) {
			effects.consume(code);
			return tagOpenAttributeName;
		}
		if (markdownLineEnding(code)) {
			returnState = tagOpenBetween;
			return lineEndingBefore(code);
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return tagOpenBetween;
		}
		return end(code);
	}
	function tagOpenAttributeName(code) {
		if (code === 45 || code === 46 || code === 58 || code === 95 || asciiAlphanumeric(code)) {
			effects.consume(code);
			return tagOpenAttributeName;
		}
		return tagOpenAttributeNameAfter(code);
	}
	function tagOpenAttributeNameAfter(code) {
		if (code === 61) {
			effects.consume(code);
			return tagOpenAttributeValueBefore;
		}
		if (markdownLineEnding(code)) {
			returnState = tagOpenAttributeNameAfter;
			return lineEndingBefore(code);
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return tagOpenAttributeNameAfter;
		}
		return tagOpenBetween(code);
	}
	function tagOpenAttributeValueBefore(code) {
		if (code === null || code === 60 || code === 61 || code === 62 || code === 96) return nok(code);
		if (code === 34 || code === 39) {
			effects.consume(code);
			marker = code;
			return tagOpenAttributeValueQuoted;
		}
		if (markdownLineEnding(code)) {
			returnState = tagOpenAttributeValueBefore;
			return lineEndingBefore(code);
		}
		if (markdownSpace(code)) {
			effects.consume(code);
			return tagOpenAttributeValueBefore;
		}
		effects.consume(code);
		return tagOpenAttributeValueUnquoted;
	}
	function tagOpenAttributeValueQuoted(code) {
		if (code === marker) {
			effects.consume(code);
			marker = void 0;
			return tagOpenAttributeValueQuotedAfter;
		}
		if (code === null) return nok(code);
		if (markdownLineEnding(code)) {
			returnState = tagOpenAttributeValueQuoted;
			return lineEndingBefore(code);
		}
		effects.consume(code);
		return tagOpenAttributeValueQuoted;
	}
	function tagOpenAttributeValueUnquoted(code) {
		if (code === null || code === 34 || code === 39 || code === 60 || code === 61 || code === 96) return nok(code);
		if (code === 47 || code === 62 || markdownLineEndingOrSpace(code)) return tagOpenBetween(code);
		effects.consume(code);
		return tagOpenAttributeValueUnquoted;
	}
	function tagOpenAttributeValueQuotedAfter(code) {
		if (code === 47 || code === 62 || markdownLineEndingOrSpace(code)) return tagOpenBetween(code);
		return nok(code);
	}
	function end(code) {
		if (code === 62) {
			effects.consume(code);
			effects.exit("htmlTextData");
			effects.exit("htmlText");
			return ok;
		}
		return nok(code);
	}
	function lineEndingBefore(code) {
		effects.exit("htmlTextData");
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return lineEndingAfter;
	}
	function lineEndingAfter(code) {
		return markdownSpace(code) ? factorySpace(effects, lineEndingAfterPrefix, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code) : lineEndingAfterPrefix(code);
	}
	function lineEndingAfterPrefix(code) {
		effects.enter("htmlTextData");
		return returnState(code);
	}
}

const labelEnd = {
	name: "labelEnd",
	resolveAll: resolveAllLabelEnd,
	resolveTo: resolveToLabelEnd,
	tokenize: tokenizeLabelEnd
};
const resourceConstruct = { tokenize: tokenizeResource };
const referenceFullConstruct = { tokenize: tokenizeReferenceFull };
const referenceCollapsedConstruct = { tokenize: tokenizeReferenceCollapsed };
function resolveAllLabelEnd(events) {
	let index = -1;
	const newEvents = [];
	while (++index < events.length) {
		const token = events[index][1];
		newEvents.push(events[index]);
		if (token.type === "labelImage" || token.type === "labelLink" || token.type === "labelEnd") {
			const offset = token.type === "labelImage" ? 4 : 2;
			token.type = "data";
			index += offset;
		}
	}
	if (events.length !== newEvents.length) splice(events, 0, events.length, newEvents);
	return events;
}
function resolveToLabelEnd(events, context) {
	let index = events.length;
	let offset = 0;
	let open;
	let close;
	let media;
	while (index--) {
		const token = events[index][1];
		if (open) {
			if (token.type === "link" || token.type === "labelLink" && token._inactive) break;
			if (events[index][0] === "enter" && token.type === "labelLink") token._inactive = true;
		} else if (close) {
			if (events[index][0] === "enter" && (token.type === "labelImage" || token.type === "labelLink") && !token._balanced) {
				open = index;
				if (token.type !== "labelLink") {
					offset = 2;
					break;
				}
			}
		} else if (token.type === "labelEnd") close = index;
	}
	const group = {
		type: events[open][1].type === "labelLink" ? "link" : "image",
		start: { ...events[open][1].start },
		end: { ...events[events.length - 1][1].end }
	};
	const label = {
		type: "label",
		start: { ...events[open][1].start },
		end: { ...events[close][1].end }
	};
	const text = {
		type: "labelText",
		start: { ...events[open + offset + 2][1].end },
		end: { ...events[close - 2][1].start }
	};
	media = [[
		"enter",
		group,
		context
	], [
		"enter",
		label,
		context
	]];
	media = push(media, events.slice(open + 1, open + offset + 3));
	media = push(media, [[
		"enter",
		text,
		context
	]]);
	media = push(media, resolveAll(context.parser.constructs.insideSpan.null, events.slice(open + offset + 4, close - 3), context));
	media = push(media, [
		[
			"exit",
			text,
			context
		],
		events[close - 2],
		events[close - 1],
		[
			"exit",
			label,
			context
		]
	]);
	media = push(media, events.slice(close + 1));
	media = push(media, [[
		"exit",
		group,
		context
	]]);
	splice(events, open, events.length, media);
	return events;
}
function tokenizeLabelEnd(effects, ok, nok) {
	const self = this;
	const labelStarts = self._labelStarts;
	let labelStart;
	let defined;
	if (labelStarts) {
		while (labelStarts.length > 0 && labelStarts[labelStarts.length - 1]._balanced) labelStarts.pop();
		labelStart = labelStarts[labelStarts.length - 1];
	}
	return start;
	function start(code) {
		if (!labelStart) return nok(code);
		if (labelStart._inactive) return labelEndNok(code);
		defined = self.parser.defined.includes(normalizeIdentifier(self.sliceSerialize({
			start: labelStart.end,
			end: self.now()
		})));
		effects.enter("labelEnd");
		effects.enter("labelMarker");
		effects.consume(code);
		effects.exit("labelMarker");
		effects.exit("labelEnd");
		return after;
	}
	function after(code) {
		if (code === 40) return effects.attempt(resourceConstruct, labelEndOk, defined ? labelEndOk : labelEndNok)(code);
		if (code === 91) return effects.attempt(referenceFullConstruct, labelEndOk, defined ? referenceNotFull : labelEndNok)(code);
		return defined ? labelEndOk(code) : labelEndNok(code);
	}
	function referenceNotFull(code) {
		return effects.attempt(referenceCollapsedConstruct, labelEndOk, labelEndNok)(code);
	}
	function labelEndOk(code) {
		labelStarts.pop();
		return ok(code);
	}
	function labelEndNok(code) {
		labelStart._balanced = true;
		return nok(code);
	}
}
function tokenizeResource(effects, ok, nok) {
	return resourceStart;
	function resourceStart(code) {
		effects.enter("resource");
		effects.enter("resourceMarker");
		effects.consume(code);
		effects.exit("resourceMarker");
		return resourceBefore;
	}
	function resourceBefore(code) {
		return markdownLineEndingOrSpace(code) ? factoryWhitespace(effects, resourceOpen)(code) : resourceOpen(code);
	}
	function resourceOpen(code) {
		if (code === 41) return resourceEnd(code);
		return factoryDestination(effects, resourceDestinationAfter, resourceDestinationMissing, "resourceDestination", "resourceDestinationLiteral", "resourceDestinationLiteralMarker", "resourceDestinationRaw", "resourceDestinationString", 32)(code);
	}
	function resourceDestinationAfter(code) {
		return markdownLineEndingOrSpace(code) ? factoryWhitespace(effects, resourceBetween)(code) : resourceEnd(code);
	}
	function resourceDestinationMissing(code) {
		return nok(code);
	}
	function resourceBetween(code) {
		if (code === 34 || code === 39 || code === 40) return factoryTitle(effects, resourceTitleAfter, nok, "resourceTitle", "resourceTitleMarker", "resourceTitleString")(code);
		return resourceEnd(code);
	}
	function resourceTitleAfter(code) {
		return markdownLineEndingOrSpace(code) ? factoryWhitespace(effects, resourceEnd)(code) : resourceEnd(code);
	}
	function resourceEnd(code) {
		if (code === 41) {
			effects.enter("resourceMarker");
			effects.consume(code);
			effects.exit("resourceMarker");
			effects.exit("resource");
			return ok;
		}
		return nok(code);
	}
}
function tokenizeReferenceFull(effects, ok, nok) {
	const self = this;
	return referenceFull;
	function referenceFull(code) {
		return factoryLabel.call(self, effects, referenceFullAfter, referenceFullMissing, "reference", "referenceMarker", "referenceString")(code);
	}
	function referenceFullAfter(code) {
		return self.parser.defined.includes(normalizeIdentifier(self.sliceSerialize(self.events[self.events.length - 1][1]).slice(1, -1))) ? ok(code) : nok(code);
	}
	function referenceFullMissing(code) {
		return nok(code);
	}
}
function tokenizeReferenceCollapsed(effects, ok, nok) {
	return referenceCollapsedStart;
	function referenceCollapsedStart(code) {
		effects.enter("reference");
		effects.enter("referenceMarker");
		effects.consume(code);
		effects.exit("referenceMarker");
		return referenceCollapsedOpen;
	}
	function referenceCollapsedOpen(code) {
		if (code === 93) {
			effects.enter("referenceMarker");
			effects.consume(code);
			effects.exit("referenceMarker");
			effects.exit("reference");
			return ok;
		}
		return nok(code);
	}
}

const labelStartImage = {
	name: "labelStartImage",
	resolveAll: labelEnd.resolveAll,
	tokenize: tokenizeLabelStartImage
};
function tokenizeLabelStartImage(effects, ok, nok) {
	const self = this;
	let labelImage;
	return start;
	function start(code) {
		effects.enter("labelImage");
		effects.enter("labelImageMarker");
		effects.consume(code);
		effects.exit("labelImageMarker");
		return open;
	}
	function open(code) {
		if (code === 91) {
			effects.enter("labelMarker");
			effects.consume(code);
			effects.exit("labelMarker");
			labelImage = effects.exit("labelImage");
			return after;
		}
		return nok(code);
	}
	function after(code) {
		/* c8 ignore next 6 */
		if (code === 94 && "_hiddenFootnoteSupport" in self.parser.constructs) return nok(code);
		self._labelStarts = self._labelStarts || [];
		self._labelStarts.push(labelImage);
		return ok(code);
	}
}

const labelStartLink = {
	name: "labelStartLink",
	resolveAll: labelEnd.resolveAll,
	tokenize: tokenizeLabelStartLink
};
function tokenizeLabelStartLink(effects, ok, nok) {
	const self = this;
	let labelLink;
	return start;
	function start(code) {
		effects.enter("labelLink");
		effects.enter("labelMarker");
		effects.consume(code);
		effects.exit("labelMarker");
		labelLink = effects.exit("labelLink");
		return after;
	}
	function after(code) {
		/* c8 ignore next 6 */
		if (code === 94 && "_hiddenFootnoteSupport" in self.parser.constructs) return nok(code);
		self._labelStarts = self._labelStarts || [];
		self._labelStarts.push(labelLink);
		return ok(code);
	}
}

const lineEnding = {
	name: "lineEnding",
	tokenize: tokenizeLineEnding
};
function tokenizeLineEnding(effects, ok) {
	return start;
	function start(code) {
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return factorySpace(effects, ok, "linePrefix");
	}
}

const thematicBreak = {
	name: "thematicBreak",
	tokenize: tokenizeThematicBreak
};
function tokenizeThematicBreak(effects, ok, nok) {
	let size = 0;
	let marker;
	return start;
	function start(code) {
		effects.enter("thematicBreak");
		return before(code);
	}
	function before(code) {
		marker = code;
		return atBreak(code);
	}
	function atBreak(code) {
		if (code === marker) {
			effects.enter("thematicBreakSequence");
			return sequence(code);
		}
		if (size >= 3 && (code === null || markdownLineEnding(code))) {
			effects.exit("thematicBreak");
			return ok(code);
		}
		return nok(code);
	}
	function sequence(code) {
		if (code === marker) {
			effects.consume(code);
			size++;
			return sequence;
		}
		effects.exit("thematicBreakSequence");
		return markdownSpace(code) ? factorySpace(effects, atBreak, "whitespace")(code) : atBreak(code);
	}
}

const list = {
	continuation: { tokenize: tokenizeListContinuation },
	exit: tokenizeListEnd,
	name: "list",
	tokenize: tokenizeListStart
};
const listItemPrefixWhitespaceConstruct = {
	partial: true,
	tokenize: tokenizeListItemPrefixWhitespace
};
const indentConstruct = {
	partial: true,
	tokenize: tokenizeIndent$1
};
function tokenizeListStart(effects, ok, nok) {
	const self = this;
	const tail = self.events[self.events.length - 1];
	let initialSize = tail && tail[1].type === "linePrefix" ? tail[2].sliceSerialize(tail[1], true).length : 0;
	let size = 0;
	return start;
	function start(code) {
		const kind = self.containerState.type || (code === 42 || code === 43 || code === 45 ? "listUnordered" : "listOrdered");
		if (kind === "listUnordered" ? !self.containerState.marker || code === self.containerState.marker : asciiDigit(code)) {
			if (!self.containerState.type) {
				self.containerState.type = kind;
				effects.enter(kind, { _container: true });
			}
			if (kind === "listUnordered") {
				effects.enter("listItemPrefix");
				return code === 42 || code === 45 ? effects.check(thematicBreak, nok, atMarker)(code) : atMarker(code);
			}
			if (!self.interrupt || code === 49) {
				effects.enter("listItemPrefix");
				effects.enter("listItemValue");
				return inside(code);
			}
		}
		return nok(code);
	}
	function inside(code) {
		if (asciiDigit(code) && ++size < 10) {
			effects.consume(code);
			return inside;
		}
		if ((!self.interrupt || size < 2) && (self.containerState.marker ? code === self.containerState.marker : code === 41 || code === 46)) {
			effects.exit("listItemValue");
			return atMarker(code);
		}
		return nok(code);
	}
	function atMarker(code) {
		effects.enter("listItemMarker");
		effects.consume(code);
		effects.exit("listItemMarker");
		self.containerState.marker = self.containerState.marker || code;
		return effects.check(blankLine, self.interrupt ? nok : onBlank, effects.attempt(listItemPrefixWhitespaceConstruct, endOfPrefix, otherPrefix));
	}
	function onBlank(code) {
		self.containerState.initialBlankLine = true;
		initialSize++;
		return endOfPrefix(code);
	}
	function otherPrefix(code) {
		if (markdownSpace(code)) {
			effects.enter("listItemPrefixWhitespace");
			effects.consume(code);
			effects.exit("listItemPrefixWhitespace");
			return endOfPrefix;
		}
		return nok(code);
	}
	function endOfPrefix(code) {
		self.containerState.size = initialSize + self.sliceSerialize(effects.exit("listItemPrefix"), true).length;
		return ok(code);
	}
}
function tokenizeListContinuation(effects, ok, nok) {
	const self = this;
	self.containerState._closeFlow = void 0;
	return effects.check(blankLine, onBlank, notBlank);
	function onBlank(code) {
		self.containerState.furtherBlankLines = self.containerState.furtherBlankLines || self.containerState.initialBlankLine;
		return factorySpace(effects, ok, "listItemIndent", self.containerState.size + 1)(code);
	}
	function notBlank(code) {
		if (self.containerState.furtherBlankLines || !markdownSpace(code)) {
			self.containerState.furtherBlankLines = void 0;
			self.containerState.initialBlankLine = void 0;
			return notInCurrentItem(code);
		}
		self.containerState.furtherBlankLines = void 0;
		self.containerState.initialBlankLine = void 0;
		return effects.attempt(indentConstruct, ok, notInCurrentItem)(code);
	}
	function notInCurrentItem(code) {
		self.containerState._closeFlow = true;
		self.interrupt = void 0;
		return factorySpace(effects, effects.attempt(list, ok, nok), "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code);
	}
}
function tokenizeIndent$1(effects, ok, nok) {
	const self = this;
	return factorySpace(effects, afterPrefix, "listItemIndent", self.containerState.size + 1);
	function afterPrefix(code) {
		const tail = self.events[self.events.length - 1];
		return tail && tail[1].type === "listItemIndent" && tail[2].sliceSerialize(tail[1], true).length === self.containerState.size ? ok(code) : nok(code);
	}
}
function tokenizeListEnd(effects) {
	effects.exit(this.containerState.type);
}
function tokenizeListItemPrefixWhitespace(effects, ok, nok) {
	const self = this;
	return factorySpace(effects, afterPrefix, "listItemPrefixWhitespace", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 5);
	function afterPrefix(code) {
		const tail = self.events[self.events.length - 1];
		return !markdownSpace(code) && tail && tail[1].type === "listItemPrefixWhitespace" ? ok(code) : nok(code);
	}
}

const setextUnderline = {
	name: "setextUnderline",
	resolveTo: resolveToSetextUnderline,
	tokenize: tokenizeSetextUnderline
};
function resolveToSetextUnderline(events, context) {
	const editMap = new EditMap$1();
	let index = events.length;
	let content;
	let text;
	let definition;
	while (index--) if (events[index][0] === "enter") {
		if (events[index][1].type === "content") {
			content = index;
			break;
		}
		if (events[index][1].type === "paragraph") text = index;
	} else {
		if (events[index][1].type === "content") editMap.add(index, 1, []);
		if (!definition && events[index][1].type === "definition") definition = index;
	}
	const heading = {
		type: "setextHeading",
		start: { ...events[content][1].start },
		end: { ...events[events.length - 1][1].end }
	};
	events[text][1].type = "setextHeadingText";
	if (definition) {
		editMap.add(text, 0, [[
			"enter",
			heading,
			context
		]]);
		editMap.add(definition + 1, 0, [[
			"exit",
			events[content][1],
			context
		]]);
		events[content][1].end = { ...events[definition][1].end };
	} else events[content][1] = heading;
	editMap.add(events.length, 0, [[
		"exit",
		heading,
		context
	]]);
	editMap.consume(events);
	return events;
}
function tokenizeSetextUnderline(effects, ok, nok) {
	const self = this;
	let marker;
	return start;
	function start(code) {
		let index = self.events.length;
		let paragraph;
		while (index--) if (self.events[index][1].type !== "lineEnding" && self.events[index][1].type !== "linePrefix" && self.events[index][1].type !== "content") {
			paragraph = self.events[index][1].type === "paragraph";
			break;
		}
		if (!self.parser.lazy[self.now().line] && (self.interrupt || paragraph)) {
			effects.enter("setextHeadingLine");
			marker = code;
			return before(code);
		}
		return nok(code);
	}
	function before(code) {
		effects.enter("setextHeadingLineSequence");
		return inside(code);
	}
	function inside(code) {
		if (code === marker) {
			effects.consume(code);
			return inside;
		}
		effects.exit("setextHeadingLineSequence");
		return markdownSpace(code) ? factorySpace(effects, after, "lineSuffix")(code) : after(code);
	}
	function after(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("setextHeadingLine");
			return ok(code);
		}
		return nok(code);
	}
}

const flow$1 = { tokenize: initializeFlow };
function initializeFlow(effects) {
	const self = this;
	const initial = effects.attempt(blankLine, atBlankEnding, effects.attempt(this.parser.constructs.flowInitial, afterConstruct, factorySpace(effects, effects.attempt(this.parser.constructs.flow, afterConstruct, effects.attempt(content, afterConstruct)), "linePrefix")));
	return initial;
	function atBlankEnding(code) {
		if (code === null) {
			effects.consume(code);
			return;
		}
		effects.enter("lineEndingBlank");
		effects.consume(code);
		effects.exit("lineEndingBlank");
		self.currentConstruct = void 0;
		return initial;
	}
	function afterConstruct(code) {
		if (code === null) {
			effects.consume(code);
			return;
		}
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		self.currentConstruct = void 0;
		return initial;
	}
}

const resolver = { resolveAll: createResolver() };
const string$1 = initializeFactory("string");
const text$2 = initializeFactory("text");
function initializeFactory(field) {
	return {
		resolveAll: createResolver(field === "text" ? resolveAllLineSuffixes : void 0),
		tokenize: initializeText
	};
	function initializeText(effects) {
		const self = this;
		const constructs = this.parser.constructs[field];
		const text = effects.attempt(constructs, start, notText);
		return start;
		function start(code) {
			return atBreak(code) ? text(code) : notText(code);
		}
		function notText(code) {
			if (code === null) {
				effects.consume(code);
				return;
			}
			effects.enter("data");
			effects.consume(code);
			return data;
		}
		function data(code) {
			if (atBreak(code)) {
				effects.exit("data");
				return text(code);
			}
			effects.consume(code);
			return data;
		}
		function atBreak(code) {
			if (code === null) return true;
			const list = constructs[code];
			let index = -1;
			if (list) while (++index < list.length) {
				const item = list[index];
				if (!item.previous || item.previous.call(self, self.previous)) return true;
			}
			return false;
		}
	}
}
function createResolver(extraResolver) {
	return resolveAllText;
	function resolveAllText(events, context) {
		let index = -1;
		let enter;
		while (++index <= events.length) if (enter === void 0) {
			if (events[index] && events[index][1].type === "data") {
				enter = index;
				index++;
			}
		} else if (!events[index] || events[index][1].type !== "data") {
			if (index !== enter + 2) {
				events[enter][1].end = events[index - 1][1].end;
				events.splice(enter + 2, index - enter - 2);
				index = enter + 2;
			}
			enter = void 0;
		}
		return extraResolver ? extraResolver(events, context) : events;
	}
}
function resolveAllLineSuffixes(events, context) {
	const editMap = new EditMap$1();
	let eventIndex = 0;
	while (++eventIndex <= events.length) if ((eventIndex === events.length || events[eventIndex][1].type === "lineEnding") && events[eventIndex - 1][1].type === "data") {
		const data = events[eventIndex - 1][1];
		const chunks = context.sliceStream(data);
		let index = chunks.length;
		let bufferIndex = -1;
		let size = 0;
		let tabs;
		while (index--) {
			const chunk = chunks[index];
			if (typeof chunk === "string") {
				bufferIndex = chunk.length;
				while (chunk.charCodeAt(bufferIndex - 1) === 32) {
					size++;
					bufferIndex--;
				}
				if (bufferIndex) break;
				bufferIndex = -1;
			} else if (chunk === -2) {
				tabs = true;
				size++;
			} else if (chunk === -1) {} else {
				index++;
				break;
			}
		}
		if (context._contentTypeTextTrailing && eventIndex === events.length) size = 0;
		if (size) {
			const token = {
				type: eventIndex === events.length || tabs || size < 2 ? "lineSuffix" : "hardBreakTrailing",
				start: {
					_bufferIndex: index ? bufferIndex : data.start._bufferIndex + bufferIndex,
					_index: data.start._index + index,
					line: data.end.line,
					column: data.end.column - size,
					offset: data.end.offset - size
				},
				end: { ...data.end }
			};
			data.end = { ...token.start };
			if (data.start.offset === data.end.offset) Object.assign(data, token);
			else editMap.add(eventIndex, 0, [[
				"enter",
				token,
				context
			], [
				"exit",
				token,
				context
			]]);
		}
		eventIndex++;
	}
	editMap.consume(events);
	return events;
}

var constructs_exports = /* @__PURE__ */ require_board_page.__exportAll({
	attentionMarkers: () => attentionMarkers,
	contentInitial: () => contentInitial,
	disable: () => disable,
	document: () => document$1,
	flow: () => flow,
	flowInitial: () => flowInitial,
	insideSpan: () => insideSpan,
	string: () => string,
	text: () => text$1
});
const document$1 = {
	[42]: list,
	[43]: list,
	[45]: list,
	[48]: list,
	[49]: list,
	[50]: list,
	[51]: list,
	[52]: list,
	[53]: list,
	[54]: list,
	[55]: list,
	[56]: list,
	[57]: list,
	[62]: blockQuote
};
const contentInitial = { [91]: definition };
const flowInitial = {
	[-2]: codeIndented,
	[-1]: codeIndented,
	[32]: codeIndented
};
const flow = {
	[35]: headingAtx,
	[42]: thematicBreak,
	[45]: [setextUnderline, thematicBreak],
	[60]: htmlFlow,
	[61]: setextUnderline,
	[95]: thematicBreak,
	[96]: codeFenced,
	[126]: codeFenced
};
const string = {
	[38]: characterReference,
	[92]: characterEscape
};
const text$1 = {
	[-5]: lineEnding,
	[-4]: lineEnding,
	[-3]: lineEnding,
	[33]: labelStartImage,
	[38]: characterReference,
	[42]: attention,
	[60]: [autolink, htmlText],
	[91]: labelStartLink,
	[92]: [hardBreakEscape, characterEscape],
	[93]: labelEnd,
	[95]: attention,
	[96]: codeText
};
const insideSpan = { null: [attention, resolver] };
const attentionMarkers = { null: [42, 95] };
const disable = { null: [] };

function createTokenizer(parser, initialize, from) {
	let point = {
		_bufferIndex: -1,
		_index: 0,
		line: from && from.line || 1,
		column: from && from.column || 1,
		offset: from && from.offset || 0
	};
	const columnStart = {};
	const resolveAllConstructs = [];
	let chunks = [];
	let stack = [];
	const effects = {
		attempt: constructFactory(onsuccessfulconstruct),
		check: constructFactory(onsuccessfulcheck),
		consume,
		enter,
		exit,
		interrupt: constructFactory(onsuccessfulcheck, { interrupt: true })
	};
	const context = {
		code: null,
		containerState: {},
		defineSkip,
		events: [],
		now,
		parser,
		previous: null,
		sliceSerialize,
		sliceStream,
		write
	};
	let state = initialize.tokenize.call(context, effects);
	if (initialize.resolveAll) resolveAllConstructs.push(initialize);
	return context;
	function write(slice) {
		chunks = push(chunks, slice);
		main();
		if (chunks[chunks.length - 1] !== null) return [];
		addResult(initialize, 0);
		context.events = resolveAll(resolveAllConstructs, context.events, context);
		return context.events;
	}
	function sliceSerialize(token, expandTabs) {
		return serializeChunks(sliceStream(token), expandTabs);
	}
	function sliceStream(token) {
		return sliceChunks(chunks, token);
	}
	function now() {
		const { _bufferIndex, _index, line, column, offset } = point;
		return {
			_bufferIndex,
			_index,
			line,
			column,
			offset
		};
	}
	function defineSkip(value) {
		columnStart[value.line] = value.column;
		accountForPotentialSkip();
	}
	function main() {
		while (point._index < chunks.length) {
			const chunk = chunks[point._index];
			if (typeof chunk === "string") {
				const chunkIndex = point._index;
				if (point._bufferIndex < 0) point._bufferIndex = 0;
				while (point._index === chunkIndex && point._bufferIndex < chunk.length) go(chunk.charCodeAt(point._bufferIndex));
			} else go(chunk);
		}
	}
	function go(code) {
		state = state(code);
	}
	function consume(code) {
		if (markdownLineEnding(code)) {
			point.line++;
			point.column = 1;
			point.offset += code === -3 ? 2 : 1;
			accountForPotentialSkip();
		} else if (code !== -1) {
			point.column++;
			point.offset++;
		}
		if (point._bufferIndex < 0) point._index++;
		else {
			point._bufferIndex++;
			if (point._bufferIndex === chunks[point._index].length) {
				point._bufferIndex = -1;
				point._index++;
			}
		}
		context.previous = code;
	}
	function enter(type, fields) {
		const token = fields || {};
		token.type = type;
		token.start = now();
		context.events.push([
			"enter",
			token,
			context
		]);
		stack.push(token);
		return token;
	}
	function exit(type) {
		const token = stack.pop();
		token.end = now();
		context.events.push([
			"exit",
			token,
			context
		]);
		return token;
	}
	function onsuccessfulconstruct(construct, info) {
		addResult(construct, info.from);
	}
	function onsuccessfulcheck(_, info) {
		info.restore();
	}
	function constructFactory(onreturn, fields) {
		return hook;
		function hook(constructs, returnState, bogusState) {
			let listOfConstructs;
			let constructIndex;
			let currentConstruct;
			let info;
			return Array.isArray(constructs) ? handleListOfConstructs(constructs) : "tokenize" in constructs ? handleListOfConstructs([constructs]) : handleMapOfConstructs(constructs);
			function handleMapOfConstructs(map) {
				return start;
				function start(code) {
					const left = code !== null && map[code];
					const all = code !== null && map.null;
					return handleListOfConstructs([...Array.isArray(left) ? left : left ? [left] : [], ...Array.isArray(all) ? all : all ? [all] : []])(code);
				}
			}
			function handleListOfConstructs(list) {
				listOfConstructs = list;
				constructIndex = 0;
				if (list.length === 0) return bogusState;
				return handleConstruct(list[constructIndex]);
			}
			function handleConstruct(construct) {
				return start;
				function start(code) {
					info = store();
					currentConstruct = construct;
					if (!construct.partial) context.currentConstruct = construct;
					if (construct.name && context.parser.constructs.disable.null.includes(construct.name)) return nok(code);
					return construct.tokenize.call(fields ? Object.assign(Object.create(context), fields) : context, effects, ok, nok)(code);
				}
			}
			function ok(code) {
				onreturn(currentConstruct, info);
				return returnState;
			}
			function nok(code) {
				info.restore();
				if (++constructIndex < listOfConstructs.length) return handleConstruct(listOfConstructs[constructIndex]);
				return bogusState;
			}
		}
	}
	function addResult(construct, from) {
		if (construct.resolveAll && !resolveAllConstructs.includes(construct)) resolveAllConstructs.push(construct);
		if (construct.resolve) splice(context.events, from, context.events.length - from, construct.resolve(context.events.slice(from), context));
		if (construct.resolveTo) context.events = construct.resolveTo(context.events, context);
	}
	function store() {
		const startPoint = now();
		const startPrevious = context.previous;
		const startCurrentConstruct = context.currentConstruct;
		const startEventsIndex = context.events.length;
		const startStack = Array.from(stack);
		return {
			from: startEventsIndex,
			restore
		};
		function restore() {
			point = startPoint;
			context.previous = startPrevious;
			context.currentConstruct = startCurrentConstruct;
			context.events.length = startEventsIndex;
			stack = startStack;
			accountForPotentialSkip();
		}
	}
	function accountForPotentialSkip() {
		if (point.line in columnStart && point.column < 2) {
			point.column = columnStart[point.line];
			point.offset += columnStart[point.line] - 1;
		}
	}
}
function sliceChunks(chunks, token) {
	const startIndex = token.start._index;
	const startBufferIndex = token.start._bufferIndex;
	const endIndex = token.end._index;
	const endBufferIndex = token.end._bufferIndex;
	let view;
	if (startIndex === endIndex) view = [chunks[startIndex].slice(startBufferIndex, endBufferIndex)];
	else {
		view = chunks.slice(startIndex, endIndex);
		if (startBufferIndex > -1) {
			const head = view[0];
			if (typeof head === "string") view[0] = head.slice(startBufferIndex);
			else view.shift();
		}
		if (endBufferIndex > 0) view.push(chunks[endIndex].slice(0, endBufferIndex));
	}
	return view;
}
function serializeChunks(chunks, expandTabs) {
	let index = -1;
	const result = [];
	let atTab;
	while (++index < chunks.length) {
		const chunk = chunks[index];
		let value;
		if (typeof chunk === "string") value = chunk;
		else switch (chunk) {
			case -5:
				value = "\r";
				break;
			case -4:
				value = "\n";
				break;
			case -3:
				value = "\r\n";
				break;
			case -2:
				value = expandTabs ? " " : "	";
				break;
			case -1:
				if (!expandTabs && atTab) continue;
				value = " ";
				break;
			default: value = String.fromCharCode(chunk);
		}
		atTab = chunk === -2;
		result.push(value);
	}
	return result.join("");
}

function parse(options) {
	const parser = {
		constructs: combineExtensions([constructs_exports, ...(options || {}).extensions || []]),
		content: create(content$1),
		defined: [],
		document: create(document$2),
		flow: create(flow$1),
		lazy: {},
		string: create(string$1),
		text: create(text$2)
	};
	return parser;
	function create(initial) {
		return creator;
		function creator(from) {
			return createTokenizer(parser, initial, from);
		}
	}
}

function postprocess(events) {
	while (!subtokenize(events));
	return events;
}

const search = /[\0\t\n\r]/g;
function preprocess() {
	let column = 1;
	let buffer = "";
	let start = true;
	let atCarriageReturn;
	return preprocessor;
	function preprocessor(value, encoding, end) {
		value = buffer + (typeof value === "string" ? value.toString() : new TextDecoder(encoding || void 0).decode(value));
		const chunks = [];
		let startPosition = 0;
		buffer = "";
		if (start) {
			if (value.charCodeAt(0) === 65279) startPosition++;
			start = void 0;
		}
		while (startPosition < value.length) {
			search.lastIndex = startPosition;
			const match = search.exec(value);
			const endPosition = match && match.index !== void 0 ? match.index : value.length;
			const code = value.charCodeAt(endPosition);
			if (!match) {
				buffer = value.slice(startPosition);
				break;
			}
			if (code === 10 && startPosition === endPosition && atCarriageReturn) {
				chunks.push(-3);
				atCarriageReturn = void 0;
			} else {
				if (atCarriageReturn) {
					chunks.push(-5);
					atCarriageReturn = void 0;
				}
				if (startPosition < endPosition) {
					chunks.push(value.slice(startPosition, endPosition));
					column += endPosition - startPosition;
				}
				switch (code) {
					case 0:
						chunks.push(65533);
						column++;
						break;
					case 9: {
						const next = Math.ceil(column / 4) * 4;
						chunks.push(-2);
						while (column++ < next) chunks.push(-1);
						break;
					}
					case 10:
						chunks.push(-4);
						column = 1;
						break;
					default:
						atCarriageReturn = true;
						column = 1;
				}
			}
			startPosition = endPosition + 1;
		}
		if (end) {
			if (atCarriageReturn) chunks.push(-5);
			if (buffer) chunks.push(buffer);
			chunks.push(null);
		}
		return chunks;
	}
}

const characterEscapeOrReference = /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;
function decodeString(value) {
	return value.replace(characterEscapeOrReference, decode);
}
function decode($0, $1, $2) {
	if ($1) return $1;
	if ($2.charCodeAt(0) === 35) {
		const head = $2.charCodeAt(1);
		const hex = head === 120 || head === 88;
		return decodeNumericCharacterReference($2.slice(hex ? 2 : 1), hex ? 16 : 10);
	}
	return decodeNamedCharacterReference($2) || $0;
}

function stringifyPosition(value) {
	if (!value || typeof value !== "object") return "";
	if ("position" in value || "type" in value) return position(value.position);
	if ("start" in value || "end" in value) return position(value);
	if ("line" in value || "column" in value) return point$1(value);
	return "";
}
function point$1(point) {
	return index(point && point.line) + ":" + index(point && point.column);
}
function position(pos) {
	return point$1(pos && pos.start) + "-" + point$1(pos && pos.end);
}
function index(value) {
	return value && typeof value === "number" ? value : 1;
}

const own = {}.hasOwnProperty;
function fromMarkdown(value, encoding, options) {
	if (typeof encoding !== "string") {
		options = encoding;
		encoding = void 0;
	}
	return compiler(options)(postprocess(parse(options).document().write(preprocess()(value, encoding, true))));
}
function compiler(options) {
	const config = {
		transforms: [],
		canContainEols: [
			"emphasis",
			"fragment",
			"heading",
			"paragraph",
			"strong"
		],
		enter: {
			autolink: opener(link),
			autolinkProtocol: onenterdata,
			autolinkEmail: onenterdata,
			atxHeading: opener(heading),
			blockQuote: opener(blockQuote),
			characterEscape: onenterdata,
			characterReference: onenterdata,
			codeFenced: opener(codeFlow),
			codeFencedFenceInfo: buffer,
			codeFencedFenceMeta: buffer,
			codeIndented: opener(codeFlow, buffer),
			codeText: opener(codeText, buffer),
			codeTextData: onenterdata,
			data: onenterdata,
			codeFlowValue: onenterdata,
			definition: opener(definition),
			definitionDestinationString: buffer,
			definitionLabelString: buffer,
			definitionTitleString: buffer,
			emphasis: opener(emphasis),
			hardBreakEscape: opener(hardBreak),
			hardBreakTrailing: opener(hardBreak),
			htmlFlow: opener(html, buffer),
			htmlFlowData: onenterdata,
			htmlText: opener(html, buffer),
			htmlTextData: onenterdata,
			image: opener(image),
			label: buffer,
			link: opener(link),
			listItem: opener(listItem),
			listItemValue: onenterlistitemvalue,
			listOrdered: opener(list, onenterlistordered),
			listUnordered: opener(list),
			paragraph: opener(paragraph),
			reference: onenterreference,
			referenceString: buffer,
			resourceDestinationString: buffer,
			resourceTitleString: buffer,
			setextHeading: opener(heading),
			strong: opener(strong),
			thematicBreak: opener(thematicBreak)
		},
		exit: {
			atxHeading: closer(),
			atxHeadingSequence: onexitatxheadingsequence,
			autolink: closer(),
			autolinkEmail: onexitautolinkemail,
			autolinkProtocol: onexitautolinkprotocol,
			blockQuote: closer(),
			characterEscapeValue: onexitdata,
			characterReferenceMarkerHexadecimal: onexitcharacterreferencemarker,
			characterReferenceMarkerNumeric: onexitcharacterreferencemarker,
			characterReferenceValue: onexitcharacterreferencevalue,
			characterReference: onexitcharacterreference,
			codeFenced: closer(onexitcodefenced),
			codeFencedFence: onexitcodefencedfence,
			codeFencedFenceInfo: onexitcodefencedfenceinfo,
			codeFencedFenceMeta: onexitcodefencedfencemeta,
			codeFlowValue: onexitdata,
			codeIndented: closer(onexitcodeindented),
			codeText: closer(onexitcodetext),
			codeTextData: onexitdata,
			data: onexitdata,
			definition: closer(),
			definitionDestinationString: onexitdefinitiondestinationstring,
			definitionLabelString: onexitdefinitionlabelstring,
			definitionTitleString: onexitdefinitiontitlestring,
			emphasis: closer(),
			hardBreakEscape: closer(onexithardbreak),
			hardBreakTrailing: closer(onexithardbreak),
			htmlFlow: closer(onexithtmlflow),
			htmlFlowData: onexitdata,
			htmlText: closer(onexithtmltext),
			htmlTextData: onexitdata,
			image: closer(onexitimage),
			label: onexitlabel,
			labelText: onexitlabeltext,
			lineEnding: onexitlineending,
			link: closer(onexitlink),
			listItem: closer(),
			listOrdered: closer(),
			listUnordered: closer(),
			paragraph: closer(),
			referenceString: onexitreferencestring,
			resourceDestinationString: onexitresourcedestinationstring,
			resourceTitleString: onexitresourcetitlestring,
			resource: onexitresource,
			setextHeading: closer(onexitsetextheading),
			setextHeadingLineSequence: onexitsetextheadinglinesequence,
			setextHeadingText: onexitsetextheadingtext,
			strong: closer(),
			thematicBreak: closer()
		}
	};
	configure(config, (options || {}).mdastExtensions || []);
	const data = {};
	return compile;
	function compile(events) {
		let tree = {
			type: "root",
			children: []
		};
		const context = {
			stack: [tree],
			tokenStack: [],
			config,
			enter,
			exit,
			buffer,
			resume,
			data
		};
		const listStack = [];
		let index = -1;
		while (++index < events.length) if (events[index][1].type === "listOrdered" || events[index][1].type === "listUnordered") {
			if (events[index][0] === "enter") listStack.push(index);
			else index = prepareList(events, listStack.pop(), index);
		}
		index = -1;
		while (++index < events.length) {
			const handler = config[events[index][0]];
			if (own.call(handler, events[index][1].type)) handler[events[index][1].type].call(Object.assign({ sliceSerialize: events[index][2].sliceSerialize }, context), events[index][1]);
		}
		if (context.tokenStack.length > 0) {
			const tail = context.tokenStack[context.tokenStack.length - 1];
			(tail[1] || defaultOnError).call(context, void 0, tail[0]);
		}
		tree.position = {
			start: point(events.length > 0 ? events[0][1].start : {
				line: 1,
				column: 1,
				offset: 0
			}),
			end: point(events.length > 0 ? events[events.length - 2][1].end : {
				line: 1,
				column: 1,
				offset: 0
			})
		};
		index = -1;
		while (++index < config.transforms.length) tree = config.transforms[index](tree) || tree;
		return tree;
	}
	function prepareList(events, start, length) {
		let index = start - 1;
		let containerBalance = -1;
		let listSpread = false;
		let listItem;
		let lineIndex;
		let firstBlankLineIndex;
		let atMarker;
		while (++index <= length) {
			const event = events[index];
			switch (event[1].type) {
				case "listUnordered":
				case "listOrdered":
				case "blockQuote":
					if (event[0] === "enter") containerBalance++;
					else containerBalance--;
					atMarker = void 0;
					break;
				case "lineEndingBlank":
					if (event[0] === "enter") {
						if (listItem && !atMarker && !containerBalance && !firstBlankLineIndex) firstBlankLineIndex = index;
						atMarker = void 0;
					}
					break;
				case "linePrefix":
				case "listItemValue":
				case "listItemMarker":
				case "listItemPrefix":
				case "listItemPrefixWhitespace": break;
				default: atMarker = void 0;
			}
			if (!containerBalance && event[0] === "enter" && event[1].type === "listItemPrefix" || containerBalance === -1 && event[0] === "exit" && (event[1].type === "listUnordered" || event[1].type === "listOrdered")) {
				if (listItem) {
					let tailIndex = index;
					lineIndex = void 0;
					while (tailIndex--) {
						const tailEvent = events[tailIndex];
						if (tailEvent[1].type === "lineEnding" || tailEvent[1].type === "lineEndingBlank") {
							if (tailEvent[0] === "exit") continue;
							if (lineIndex) {
								events[lineIndex][1].type = "lineEndingBlank";
								listSpread = true;
							}
							tailEvent[1].type = "lineEnding";
							lineIndex = tailIndex;
						} else if (tailEvent[1].type === "linePrefix" || tailEvent[1].type === "blockQuotePrefix" || tailEvent[1].type === "blockQuotePrefixWhitespace" || tailEvent[1].type === "blockQuoteMarker" || tailEvent[1].type === "listItemIndent") {} else break;
					}
					if (firstBlankLineIndex && (!lineIndex || firstBlankLineIndex < lineIndex)) listItem._spread = true;
					listItem.end = Object.assign({}, lineIndex ? events[lineIndex][1].start : event[1].end);
					events.splice(lineIndex || index, 0, [
						"exit",
						listItem,
						event[2]
					]);
					index++;
					length++;
				}
				if (event[1].type === "listItemPrefix") {
					const item = {
						type: "listItem",
						_spread: false,
						start: Object.assign({}, event[1].start),
						end: void 0
					};
					listItem = item;
					events.splice(index, 0, [
						"enter",
						item,
						event[2]
					]);
					index++;
					length++;
					firstBlankLineIndex = void 0;
					atMarker = true;
				}
			}
		}
		events[start][1]._spread = listSpread;
		return length;
	}
	function opener(create, and) {
		return open;
		function open(token) {
			enter.call(this, create(token), token);
			if (and) and.call(this, token);
		}
	}
	function buffer() {
		this.stack.push({
			type: "fragment",
			children: []
		});
	}
	function enter(node, token, errorHandler) {
		this.stack[this.stack.length - 1].children.push(node);
		this.stack.push(node);
		this.tokenStack.push([token, errorHandler || void 0]);
		node.position = {
			start: point(token.start),
			end: void 0
		};
	}
	function closer(and) {
		return close;
		function close(token) {
			if (and) and.call(this, token);
			exit.call(this, token);
		}
	}
	function exit(token, onExitError) {
		const node = this.stack.pop();
		const open = this.tokenStack.pop();
		if (!open) throw new Error("Cannot close `" + token.type + "` (" + stringifyPosition({
			start: token.start,
			end: token.end
		}) + "): it’s not open");
		else if (open[0].type !== token.type) {
			if (onExitError) onExitError.call(this, token, open[0]);
			else (open[1] || defaultOnError).call(this, token, open[0]);
		}
		node.position.end = point(token.end);
	}
	function resume() {
		return toString(this.stack.pop());
	}
	function onenterlistordered() {
		this.data.expectingFirstListItemValue = true;
	}
	function onenterlistitemvalue(token) {
		if (this.data.expectingFirstListItemValue) {
			const ancestor = this.stack[this.stack.length - 2];
			ancestor.start = Number.parseInt(this.sliceSerialize(token), 10);
			this.data.expectingFirstListItemValue = void 0;
		}
	}
	function onexitcodefencedfenceinfo() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.lang = data;
	}
	function onexitcodefencedfencemeta() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.meta = data;
	}
	function onexitcodefencedfence() {
		if (this.data.flowCodeInside) return;
		this.buffer();
		this.data.flowCodeInside = true;
	}
	function onexitcodefenced() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.value = data.replace(/^(\r?\n|\r)|(\r?\n|\r)$/g, "");
		this.data.flowCodeInside = void 0;
	}
	function onexitcodeindented() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.value = data.replace(/(\r?\n|\r)$/g, "");
	}
	function onexitdefinitionlabelstring(token) {
		const label = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.label = label;
		node.identifier = normalizeIdentifier(this.sliceSerialize(token)).toLowerCase();
	}
	function onexitdefinitiontitlestring() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.title = data;
	}
	function onexitdefinitiondestinationstring() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.url = data;
	}
	function onexitatxheadingsequence(token) {
		const node = this.stack[this.stack.length - 1];
		if (!node.depth) node.depth = this.sliceSerialize(token).length;
	}
	function onexitsetextheadingtext() {
		this.data.setextHeadingSlurpLineEnding = true;
	}
	function onexitsetextheadinglinesequence(token) {
		const node = this.stack[this.stack.length - 1];
		node.depth = this.sliceSerialize(token).codePointAt(0) === 61 ? 1 : 2;
	}
	function onexitsetextheading() {
		this.data.setextHeadingSlurpLineEnding = void 0;
	}
	function onenterdata(token) {
		const siblings = this.stack[this.stack.length - 1].children;
		let tail = siblings[siblings.length - 1];
		if (!tail || tail.type !== "text") {
			tail = text();
			tail.position = {
				start: point(token.start),
				end: void 0
			};
			siblings.push(tail);
		}
		this.stack.push(tail);
	}
	function onexitdata(token) {
		const tail = this.stack.pop();
		tail.value += this.sliceSerialize(token);
		tail.position.end = point(token.end);
	}
	function onexitlineending(token) {
		const context = this.stack[this.stack.length - 1];
		if (this.data.atHardBreak) {
			const tail = context.children[context.children.length - 1];
			tail.position.end = point(token.end);
			this.data.atHardBreak = void 0;
			return;
		}
		if (!this.data.setextHeadingSlurpLineEnding && config.canContainEols.includes(context.type)) {
			onenterdata.call(this, token);
			onexitdata.call(this, token);
		}
	}
	function onexithardbreak() {
		this.data.atHardBreak = true;
	}
	function onexithtmlflow() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.value = data;
	}
	function onexithtmltext() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.value = data;
	}
	function onexitcodetext() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.value = data;
	}
	function onexitlink() {
		const node = this.stack[this.stack.length - 1];
		if (this.data.inReference) {
			const referenceType = this.data.referenceType || "shortcut";
			node.type += "Reference";
			node.referenceType = referenceType;
			delete node.url;
			delete node.title;
		} else {
			delete node.identifier;
			delete node.label;
		}
		this.data.referenceType = void 0;
	}
	function onexitimage() {
		const node = this.stack[this.stack.length - 1];
		if (this.data.inReference) {
			const referenceType = this.data.referenceType || "shortcut";
			node.type += "Reference";
			node.referenceType = referenceType;
			delete node.url;
			delete node.title;
		} else {
			delete node.identifier;
			delete node.label;
		}
		this.data.referenceType = void 0;
	}
	function onexitlabeltext(token) {
		const string = this.sliceSerialize(token);
		const ancestor = this.stack[this.stack.length - 2];
		ancestor.label = decodeString(string);
		ancestor.identifier = normalizeIdentifier(string).toLowerCase();
	}
	function onexitlabel() {
		const fragment = this.stack[this.stack.length - 1];
		const value = this.resume();
		const node = this.stack[this.stack.length - 1];
		this.data.inReference = true;
		if (node.type === "link") node.children = fragment.children;
		else node.alt = value;
	}
	function onexitresourcedestinationstring() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.url = data;
	}
	function onexitresourcetitlestring() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.title = data;
	}
	function onexitresource() {
		this.data.inReference = void 0;
	}
	function onenterreference() {
		this.data.referenceType = "collapsed";
	}
	function onexitreferencestring(token) {
		const label = this.resume();
		const node = this.stack[this.stack.length - 1];
		node.label = label;
		node.identifier = normalizeIdentifier(this.sliceSerialize(token)).toLowerCase();
		this.data.referenceType = "full";
	}
	function onexitcharacterreferencemarker(token) {
		this.data.characterReferenceType = token.type;
	}
	function onexitcharacterreferencevalue(token) {
		const data = this.sliceSerialize(token);
		const type = this.data.characterReferenceType;
		let value;
		if (type) {
			value = decodeNumericCharacterReference(data, type === "characterReferenceMarkerNumeric" ? 10 : 16);
			this.data.characterReferenceType = void 0;
		} else value = decodeNamedCharacterReference(data);
		const tail = this.stack[this.stack.length - 1];
		tail.value += value;
	}
	function onexitcharacterreference(token) {
		const tail = this.stack.pop();
		tail.position.end = point(token.end);
	}
	function onexitautolinkprotocol(token) {
		onexitdata.call(this, token);
		const node = this.stack[this.stack.length - 1];
		node.url = this.sliceSerialize(token);
	}
	function onexitautolinkemail(token) {
		onexitdata.call(this, token);
		const node = this.stack[this.stack.length - 1];
		node.url = "mailto:" + this.sliceSerialize(token);
	}
	function blockQuote() {
		return {
			type: "blockquote",
			children: []
		};
	}
	function codeFlow() {
		return {
			type: "code",
			lang: null,
			meta: null,
			value: ""
		};
	}
	function codeText() {
		return {
			type: "inlineCode",
			value: ""
		};
	}
	function definition() {
		return {
			type: "definition",
			identifier: "",
			label: null,
			title: null,
			url: ""
		};
	}
	function emphasis() {
		return {
			type: "emphasis",
			children: []
		};
	}
	function heading() {
		return {
			type: "heading",
			depth: 0,
			children: []
		};
	}
	function hardBreak() {
		return { type: "break" };
	}
	function html() {
		return {
			type: "html",
			value: ""
		};
	}
	function image() {
		return {
			type: "image",
			title: null,
			url: "",
			alt: null
		};
	}
	function link() {
		return {
			type: "link",
			title: null,
			url: "",
			children: []
		};
	}
	function list(token) {
		return {
			type: "list",
			ordered: token.type === "listOrdered",
			start: null,
			spread: token._spread,
			children: []
		};
	}
	function listItem(token) {
		return {
			type: "listItem",
			spread: token._spread,
			checked: null,
			children: []
		};
	}
	function paragraph() {
		return {
			type: "paragraph",
			children: []
		};
	}
	function strong() {
		return {
			type: "strong",
			children: []
		};
	}
	function text() {
		return {
			type: "text",
			value: ""
		};
	}
	function thematicBreak() {
		return { type: "thematicBreak" };
	}
}
function point(d) {
	return {
		line: d.line,
		column: d.column,
		offset: d.offset
	};
}
function configure(combined, extensions) {
	let index = -1;
	while (++index < extensions.length) {
		const value = extensions[index];
		if (Array.isArray(value)) configure(combined, value);
		else extension(combined, value);
	}
}
function extension(combined, extension) {
	let key;
	for (key in extension) if (own.call(extension, key)) switch (key) {
		case "canContainEols": {
			const right = extension[key];
			if (right) combined[key].push(...right);
			break;
		}
		case "transforms": {
			const right = extension[key];
			if (right) combined[key].push(...right);
			break;
		}
		case "enter":
		case "exit": {
			const right = extension[key];
			if (right) Object.assign(combined[key], right);
			break;
		}
	}
}
function defaultOnError(left, right) {
	if (left) throw new Error("Cannot close `" + left.type + "` (" + stringifyPosition({
		start: left.start,
		end: left.end
	}) + "): a different token (`" + right.type + "`, " + stringifyPosition({
		start: right.start,
		end: right.end
	}) + ") is open");
	else throw new Error("Cannot close document, a token (`" + right.type + "`, " + stringifyPosition({
		start: right.start,
		end: right.end
	}) + ") is still open");
}

function ccount(value, character) {
	const source = String(value);
	if (typeof character !== "string") throw new TypeError("Expected character");
	let count = 0;
	let index = source.indexOf(character);
	while (index !== -1) {
		count++;
		index = source.indexOf(character, index + character.length);
	}
	return count;
}

function ok$1() {}

function escapeStringRegexp(string) {
	if (typeof string !== "string") throw new TypeError("Expected a string");
	return string.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&").replace(/-/g, "\\x2d");
}

const convert = (function(test) {
	if (test === null || test === void 0) return ok;
	if (typeof test === "function") return castFactory(test);
	if (typeof test === "object") return Array.isArray(test) ? anyFactory(test) : propertiesFactory(test);
	if (typeof test === "string") return typeFactory(test);
	throw new Error("Expected function, string, or object as test");
});
function anyFactory(tests) {
	const checks = [];
	let index = -1;
	while (++index < tests.length) checks[index] = convert(tests[index]);
	return castFactory(any);
	function any(...parameters) {
		let index = -1;
		while (++index < checks.length) if (checks[index].apply(this, parameters)) return true;
		return false;
	}
}
function propertiesFactory(check) {
	const checkAsRecord = check;
	return castFactory(all);
	function all(node) {
		const nodeAsRecord = node;
		let key;
		for (key in check) if (nodeAsRecord[key] !== checkAsRecord[key]) return false;
		return true;
	}
}
function typeFactory(check) {
	return castFactory(type);
	function type(node) {
		return node && node.type === check;
	}
}
function castFactory(testFunction) {
	return check;
	function check(value, index, parent) {
		return Boolean(looksLikeANode(value) && testFunction.call(this, value, typeof index === "number" ? index : void 0, parent || void 0));
	}
}
function ok() {
	return true;
}
function looksLikeANode(value) {
	return value !== null && typeof value === "object" && "type" in value;
}

function color(d) {
	return "\x1B[33m" + d + "\x1B[39m";
}

const empty = [];
const CONTINUE = true;
const EXIT = false;
const SKIP = "skip";
function visitParents(tree, test, visitor, reverse) {
	let check;
	if (typeof test === "function" && typeof visitor !== "function") {
		reverse = visitor;
		visitor = test;
	} else check = test;
	const is = convert(check);
	const step = reverse ? -1 : 1;
	factory(tree, void 0, [])();
	function factory(node, index, parents) {
		const value = node && typeof node === "object" ? node : {};
		if (typeof value.type === "string") {
			const name = typeof value.tagName === "string" ? value.tagName : typeof value.name === "string" ? value.name : void 0;
			Object.defineProperty(visit, "name", { value: "node (" + color(node.type + (name ? "<" + name + ">" : "")) + ")" });
		}
		return visit;
		function visit() {
			let result = empty;
			let subresult;
			let offset;
			let grandparents;
			if (!test || is(node, index, parents[parents.length - 1] || void 0)) {
				result = toResult(visitor(node, parents));
				if (result[0] === false) return result;
			}
			if ("children" in node && node.children) {
				const nodeAsParent = node;
				if (nodeAsParent.children && result[0] !== "skip") {
					offset = (reverse ? nodeAsParent.children.length : -1) + step;
					grandparents = parents.concat(nodeAsParent);
					while (offset > -1 && offset < nodeAsParent.children.length) {
						const child = nodeAsParent.children[offset];
						subresult = factory(child, offset, grandparents)();
						if (subresult[0] === false) return subresult;
						offset = typeof subresult[1] === "number" ? subresult[1] : offset + step;
					}
				}
			}
			return result;
		}
	}
}
function toResult(value) {
	if (Array.isArray(value)) return value;
	if (typeof value === "number") return [true, value];
	return value === null || value === void 0 ? empty : [value];
}

function findAndReplace(tree, list, options) {
	const ignored = convert((options || {}).ignore || []);
	const pairs = toPairs(list);
	let pairIndex = -1;
	while (++pairIndex < pairs.length) visitParents(tree, "text", visitor);
	function visitor(node, parents) {
		let index = -1;
		let grandparent;
		while (++index < parents.length) {
			const parent = parents[index];
			const siblings = grandparent ? grandparent.children : void 0;
			if (ignored(parent, siblings ? siblings.indexOf(parent) : void 0, grandparent)) return;
			grandparent = parent;
		}
		if (grandparent) return handler(node, parents);
	}
	function handler(node, parents) {
		const parent = parents[parents.length - 1];
		const find = pairs[pairIndex][0];
		const replace = pairs[pairIndex][1];
		let start = 0;
		const index = parent.children.indexOf(node);
		let change = false;
		let nodes = [];
		find.lastIndex = 0;
		let match = find.exec(node.value);
		while (match) {
			const position = match.index;
			const matchObject = {
				index: match.index,
				input: match.input,
				stack: [...parents, node]
			};
			let value = replace(...match, matchObject);
			if (typeof value === "string") value = value.length > 0 ? {
				type: "text",
				value
			} : void 0;
			if (value === false) find.lastIndex = position + 1;
			else {
				if (start !== position) add({
					type: "text",
					value: node.value.slice(start, position)
				});
				if (Array.isArray(value)) for (const child of value) add(child);
				else if (value) add(value);
				start = position + match[0].length;
				change = true;
			}
			if (!find.global) break;
			match = find.exec(node.value);
		}
		if (change) {
			if (start < node.value.length) add({
				type: "text",
				value: node.value.slice(start)
			});
			parent.children.splice(index, 1, ...nodes);
		} else nodes = [node];
		return index + nodes.length;
		function add(child) {
			const previous = nodes[nodes.length - 1];
			if (previous && previous.type === "text" && child.type === "text") previous.value += child.value;
			else nodes.push(child);
		}
	}
}
function toPairs(tupleOrList) {
	if (!Array.isArray(tupleOrList)) throw new TypeError("Expected find and replace tuple or list of tuples");
	const result = [];
	const list = !tupleOrList[0] || Array.isArray(tupleOrList[0]) ? tupleOrList : [tupleOrList];
	let index = -1;
	while (++index < list.length) {
		const tuple = list[index];
		result.push([toExpression(tuple[0]), toFunction(tuple[1])]);
	}
	return result;
}
function toExpression(find) {
	return typeof find === "string" ? new RegExp(escapeStringRegexp(find), "g") : find;
}
function toFunction(replace) {
	return typeof replace === "function" ? replace : function() {
		return replace;
	};
}

function gfmAutolinkLiteralFromMarkdown() {
	return {
		transforms: [transformGfmAutolinkLiterals],
		enter: {
			literalAutolink: enterLiteralAutolink,
			literalAutolinkEmail: enterLiteralAutolinkValue,
			literalAutolinkHttp: enterLiteralAutolinkValue,
			literalAutolinkWww: enterLiteralAutolinkValue
		},
		exit: {
			literalAutolink: exitLiteralAutolink,
			literalAutolinkEmail: exitLiteralAutolinkEmail,
			literalAutolinkHttp: exitLiteralAutolinkHttp,
			literalAutolinkWww: exitLiteralAutolinkWww
		}
	};
}
function enterLiteralAutolink(token) {
	this.enter({
		type: "link",
		title: null,
		url: "",
		children: []
	}, token);
}
function enterLiteralAutolinkValue(token) {
	this.config.enter.autolinkProtocol.call(this, token);
}
function exitLiteralAutolinkHttp(token) {
	this.config.exit.autolinkProtocol.call(this, token);
}
function exitLiteralAutolinkWww(token) {
	this.config.exit.data.call(this, token);
	const node = this.stack[this.stack.length - 1];
	/* @__PURE__ */ ok$1(node.type === "link");
	node.url = "http://" + this.sliceSerialize(token);
}
function exitLiteralAutolinkEmail(token) {
	this.config.exit.autolinkEmail.call(this, token);
}
function exitLiteralAutolink(token) {
	this.exit(token);
}
function transformGfmAutolinkLiterals(tree) {
	findAndReplace(tree, [[/(https?:\/\/|www(?=\.))([-.\w]+)([^ \t\r\n]*)/gi, findUrl], [/(?<=^|\s|\p{P}|\p{S})([-.\w+]+)@([-\w]+(?:\.[-\w]+)+)/gu, findEmail]], { ignore: ["link", "linkReference"] });
}
function findUrl(_, protocol, domain, path, match) {
	let prefix = "";
	if (!previous$1(match)) return false;
	if (/^w/i.test(protocol)) {
		domain = protocol + domain;
		protocol = "";
		prefix = "http://";
	}
	if (!isCorrectDomain(domain)) return false;
	const parts = splitUrl(domain + path);
	if (!parts[0]) return false;
	const result = {
		type: "link",
		title: null,
		url: prefix + protocol + parts[0],
		children: [{
			type: "text",
			value: protocol + parts[0]
		}]
	};
	if (parts[1]) return [result, {
		type: "text",
		value: parts[1]
	}];
	return result;
}
function findEmail(_, atext, label, match) {
	if (!previous$1(match, true) || /[-\d_]$/.test(label)) return false;
	return {
		type: "link",
		title: null,
		url: "mailto:" + atext + "@" + label,
		children: [{
			type: "text",
			value: atext + "@" + label
		}]
	};
}
function isCorrectDomain(domain) {
	const parts = domain.split(".");
	if (parts.length < 2 || parts[parts.length - 1] && (/_/.test(parts[parts.length - 1]) || !/[a-zA-Z\d]/.test(parts[parts.length - 1])) || parts[parts.length - 2] && (/_/.test(parts[parts.length - 2]) || !/[a-zA-Z\d]/.test(parts[parts.length - 2]))) return false;
	return true;
}
function splitUrl(url) {
	const trailExec = /[!"&'),.:;<>?\]}]+$/.exec(url);
	if (!trailExec) return [url, void 0];
	url = url.slice(0, trailExec.index);
	let trail = trailExec[0];
	let closingParenIndex = trail.indexOf(")");
	const openingParens = ccount(url, "(");
	let closingParens = ccount(url, ")");
	while (closingParenIndex !== -1 && openingParens > closingParens) {
		url += trail.slice(0, closingParenIndex + 1);
		trail = trail.slice(closingParenIndex + 1);
		closingParenIndex = trail.indexOf(")");
		closingParens++;
	}
	return [url, trail];
}
function previous$1(match, email) {
	const code = match.input.charCodeAt(match.index - 1);
	return (match.index === 0 || unicodeWhitespace(code) || unicodePunctuation(code)) && (!email || code !== 47);
}

footnoteReference.peek = footnoteReferencePeek;
function enterFootnoteCallString() {
	this.buffer();
}
function enterFootnoteCall(token) {
	this.enter({
		type: "footnoteReference",
		identifier: "",
		label: ""
	}, token);
}
function enterFootnoteDefinitionLabelString() {
	this.buffer();
}
function enterFootnoteDefinition(token) {
	this.enter({
		type: "footnoteDefinition",
		identifier: "",
		label: "",
		children: []
	}, token);
}
function exitFootnoteCallString(token) {
	const label = this.resume();
	const node = this.stack[this.stack.length - 1];
	/* @__PURE__ */ ok$1(node.type === "footnoteReference");
	node.identifier = normalizeIdentifier(this.sliceSerialize(token)).toLowerCase();
	node.label = label;
}
function exitFootnoteCall(token) {
	this.exit(token);
}
function exitFootnoteDefinitionLabelString(token) {
	const label = this.resume();
	const node = this.stack[this.stack.length - 1];
	/* @__PURE__ */ ok$1(node.type === "footnoteDefinition");
	node.identifier = normalizeIdentifier(this.sliceSerialize(token)).toLowerCase();
	node.label = label;
}
function exitFootnoteDefinition(token) {
	this.exit(token);
}
function footnoteReferencePeek() {
	return "[";
}
function footnoteReference(node, _, state, info) {
	const tracker = state.createTracker(info);
	let value = tracker.move("[^");
	const exit = state.enter("footnoteReference");
	const subexit = state.enter("reference");
	value += tracker.move(state.safe(state.associationId(node), {
		after: "]",
		before: value
	}));
	subexit();
	exit();
	value += tracker.move("]");
	return value;
}
function gfmFootnoteFromMarkdown() {
	return {
		enter: {
			gfmFootnoteCallString: enterFootnoteCallString,
			gfmFootnoteCall: enterFootnoteCall,
			gfmFootnoteDefinitionLabelString: enterFootnoteDefinitionLabelString,
			gfmFootnoteDefinition: enterFootnoteDefinition
		},
		exit: {
			gfmFootnoteCallString: exitFootnoteCallString,
			gfmFootnoteCall: exitFootnoteCall,
			gfmFootnoteDefinitionLabelString: exitFootnoteDefinitionLabelString,
			gfmFootnoteDefinition: exitFootnoteDefinition
		}
	};
}

handleDelete.attention = attentionDelete;
handleDelete.peek = peekDelete;
function gfmStrikethroughFromMarkdown() {
	return {
		canContainEols: ["delete"],
		enter: { strikethrough: enterStrikethrough },
		exit: { strikethrough: exitStrikethrough }
	};
}
function enterStrikethrough(token) {
	this.enter({
		type: "delete",
		children: [],
		position: void 0
	}, token);
}
function exitStrikethrough(token) {
	this.exit(token);
}
function handleDelete(node, _, state, info) {
	const tracker = state.createTracker(info);
	const sequence = state.stack.includes("strikethrough") ? "~" : "~~";
	const exit = state.enter("strikethrough");
	let value = tracker.move(sequence);
	value += state.containerPhrasing(node, {
		...tracker.current(),
		before: value,
		after: "~"
	});
	value += tracker.move(sequence);
	exit();
	return value;
}
function attentionDelete() {
	return {
		construct: "strikethrough",
		markers: ["~"],
		sizes: [2, 1]
	};
}
function peekDelete() {
	return "~";
}

function gfmTableFromMarkdown() {
	return {
		enter: {
			table: enterTable,
			tableData: enterCell,
			tableHeader: enterCell,
			tableRow: enterRow
		},
		exit: {
			codeText: exitCodeText,
			table: exitTable,
			tableData: exit,
			tableHeader: exit,
			tableRow: exit
		}
	};
}
function enterTable(token) {
	const align = token._align;
	/* @__PURE__ */ ok$1(align, "expected `_align` on table");
	this.enter({
		type: "table",
		align: align.map(function(d) {
			return d === "none" ? null : d;
		}),
		children: []
	}, token);
	this.data.inTable = true;
}
function exitTable(token) {
	this.exit(token);
	this.data.inTable = void 0;
}
function enterRow(token) {
	this.enter({
		type: "tableRow",
		children: []
	}, token);
}
function exit(token) {
	this.exit(token);
}
function enterCell(token) {
	this.enter({
		type: "tableCell",
		children: []
	}, token);
}
function exitCodeText(token) {
	let value = this.resume();
	if (this.data.inTable) value = value.replace(/\\([\\|])/g, replace);
	const node = this.stack[this.stack.length - 1];
	/* @__PURE__ */ ok$1(node.type === "inlineCode");
	node.value = value;
	this.exit(token);
}
function replace($0, $1) {
	return $1 === "|" ? $1 : $0;
}

function gfmTaskListItemFromMarkdown() {
	return { exit: {
		taskListCheckValueChecked: exitCheck,
		taskListCheckValueUnchecked: exitCheck,
		paragraph: exitParagraphWithTaskListItem
	} };
}
function exitCheck(token) {
	const node = this.stack[this.stack.length - 2];
	/* @__PURE__ */ ok$1(node.type === "listItem");
	node.checked = token.type === "taskListCheckValueChecked";
}
function exitParagraphWithTaskListItem(token) {
	const parent = this.stack[this.stack.length - 2];
	if (parent && parent.type === "listItem" && typeof parent.checked === "boolean") {
		const node = this.stack[this.stack.length - 1];
		/* @__PURE__ */ ok$1(node.type === "paragraph");
		const head = node.children[0];
		if (head && head.type === "text") {
			const siblings = parent.children;
			let index = -1;
			let firstParaghraph;
			while (++index < siblings.length) {
				const sibling = siblings[index];
				if (sibling.type === "paragraph") {
					firstParaghraph = sibling;
					break;
				}
			}
			if (firstParaghraph === node) {
				head.value = head.value.slice(1);
				if (head.value.length === 0) node.children.shift();
				else if (node.position && head.position && typeof head.position.start.offset === "number") {
					head.position.start.column++;
					head.position.start.offset++;
					node.position.start = Object.assign({}, head.position.start);
				}
			}
		}
	}
	this.exit(token);
}

function gfmFromMarkdown() {
	return [
		gfmAutolinkLiteralFromMarkdown(),
		gfmFootnoteFromMarkdown(),
		gfmStrikethroughFromMarkdown(),
		gfmTableFromMarkdown(),
		gfmTaskListItemFromMarkdown()
	];
}

function mathFromMarkdown() {
	return {
		enter: {
			mathFlow: enterMathFlow,
			mathFlowFenceMeta: enterMathFlowMeta,
			mathText: enterMathText
		},
		exit: {
			mathFlow: exitMathFlow,
			mathFlowFence: exitMathFlowFence,
			mathFlowFenceMeta: exitMathFlowMeta,
			mathFlowValue: exitMathData,
			mathText: exitMathText,
			mathTextData: exitMathData
		}
	};
	function enterMathFlow(token) {
		this.enter({
			type: "math",
			meta: null,
			value: "",
			data: {
				hName: "pre",
				hChildren: [{
					type: "element",
					tagName: "code",
					properties: { className: ["language-math", "math-display"] },
					children: []
				}]
			}
		}, token);
	}
	function enterMathFlowMeta() {
		this.buffer();
	}
	function exitMathFlowMeta() {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		/* @__PURE__ */ ok$1(node.type === "math");
		node.meta = data;
	}
	function exitMathFlowFence() {
		if (this.data.mathFlowInside) return;
		this.buffer();
		this.data.mathFlowInside = true;
	}
	function exitMathFlow(token) {
		const data = this.resume().replace(/^(\r?\n|\r)|(\r?\n|\r)$/g, "");
		const node = this.stack[this.stack.length - 1];
		/* @__PURE__ */ ok$1(node.type === "math");
		this.exit(token);
		node.value = data;
		const code = node.data.hChildren[0];
		/* @__PURE__ */ ok$1(code.type === "element");
		/* @__PURE__ */ ok$1(code.tagName === "code");
		code.children.push({
			type: "text",
			value: data
		});
		this.data.mathFlowInside = void 0;
	}
	function enterMathText(token) {
		this.enter({
			type: "inlineMath",
			value: "",
			data: {
				hName: "code",
				hProperties: { className: ["language-math", "math-inline"] },
				hChildren: []
			}
		}, token);
		this.buffer();
	}
	function exitMathText(token) {
		const data = this.resume();
		const node = this.stack[this.stack.length - 1];
		/* @__PURE__ */ ok$1(node.type === "inlineMath");
		this.exit(token);
		node.value = data;
		node.data.hChildren.push({
			type: "text",
			value: data
		});
	}
	function exitMathData(token) {
		this.config.enter.data.call(this, token);
		this.config.exit.data.call(this, token);
	}
}

const wwwPrefix = {
	tokenize: tokenizeWwwPrefix,
	partial: true
};
const domain = {
	tokenize: tokenizeDomain,
	partial: true
};
const path = {
	tokenize: tokenizePath,
	partial: true
};
const trail = {
	tokenize: tokenizeTrail,
	partial: true
};
const emailDomainDotTrail = {
	tokenize: tokenizeEmailDomainDotTrail,
	partial: true
};
const wwwAutolink = {
	name: "wwwAutolink",
	tokenize: tokenizeWwwAutolink,
	previous: previousWww
};
const protocolAutolink = {
	name: "protocolAutolink",
	tokenize: tokenizeProtocolAutolink,
	previous: previousProtocol
};
const emailAutolink = {
	name: "emailAutolink",
	tokenize: tokenizeEmailAutolink,
	previous: previousEmail
};
const text = {};
function gfmAutolinkLiteral() {
	return { text };
}
let code = 48;
while (code < 123) {
	text[code] = emailAutolink;
	code++;
	if (code === 58) code = 65;
	else if (code === 91) code = 97;
}
text[43] = emailAutolink;
text[45] = emailAutolink;
text[46] = emailAutolink;
text[95] = emailAutolink;
text[72] = [emailAutolink, protocolAutolink];
text[104] = [emailAutolink, protocolAutolink];
text[87] = [emailAutolink, wwwAutolink];
text[119] = [emailAutolink, wwwAutolink];
function tokenizeEmailAutolink(effects, ok, nok) {
	const self = this;
	let dot;
	let data;
	return start;
	function start(code) {
		if (!gfmAtext(code) || !previousEmail.call(self, self.previous) || previousUnbalanced(self.events)) return nok(code);
		effects.enter("literalAutolink");
		effects.enter("literalAutolinkEmail");
		return atext(code);
	}
	function atext(code) {
		if (gfmAtext(code)) {
			effects.consume(code);
			return atext;
		}
		if (code === 64) {
			effects.consume(code);
			return emailDomain;
		}
		return nok(code);
	}
	function emailDomain(code) {
		if (code === 46) return effects.check(emailDomainDotTrail, emailDomainAfter, emailDomainDot)(code);
		if (code === 45 || code === 95 || asciiAlphanumeric(code)) {
			data = true;
			effects.consume(code);
			return emailDomain;
		}
		return emailDomainAfter(code);
	}
	function emailDomainDot(code) {
		effects.consume(code);
		dot = true;
		return emailDomain;
	}
	function emailDomainAfter(code) {
		if (data && dot && asciiAlpha(self.previous)) {
			effects.exit("literalAutolinkEmail");
			effects.exit("literalAutolink");
			return ok(code);
		}
		return nok(code);
	}
}
function tokenizeWwwAutolink(effects, ok, nok) {
	const self = this;
	return wwwStart;
	function wwwStart(code) {
		if (code !== 87 && code !== 119 || !previousWww.call(self, self.previous) || previousUnbalanced(self.events)) return nok(code);
		effects.enter("literalAutolink");
		effects.enter("literalAutolinkWww");
		return effects.check(wwwPrefix, effects.attempt(domain, effects.attempt(path, wwwAfter), nok), nok)(code);
	}
	function wwwAfter(code) {
		effects.exit("literalAutolinkWww");
		effects.exit("literalAutolink");
		return ok(code);
	}
}
function tokenizeProtocolAutolink(effects, ok, nok) {
	const self = this;
	let buffer = "";
	let seen = false;
	return protocolStart;
	function protocolStart(code) {
		if ((code === 72 || code === 104) && previousProtocol.call(self, self.previous) && !previousUnbalanced(self.events)) {
			effects.enter("literalAutolink");
			effects.enter("literalAutolinkHttp");
			buffer += String.fromCodePoint(code);
			effects.consume(code);
			return protocolPrefixInside;
		}
		return nok(code);
	}
	function protocolPrefixInside(code) {
		if (asciiAlpha(code) && buffer.length < 5) {
			buffer += String.fromCodePoint(code);
			effects.consume(code);
			return protocolPrefixInside;
		}
		if (code === 58) {
			const protocol = buffer.toLowerCase();
			if (protocol === "http" || protocol === "https") {
				effects.consume(code);
				return protocolSlashesInside;
			}
		}
		return nok(code);
	}
	function protocolSlashesInside(code) {
		if (code === 47) {
			effects.consume(code);
			if (seen) return afterProtocol;
			seen = true;
			return protocolSlashesInside;
		}
		return nok(code);
	}
	function afterProtocol(code) {
		return code === null || asciiControl(code) || markdownLineEndingOrSpace(code) || unicodeWhitespace(code) || unicodePunctuation(code) ? nok(code) : effects.attempt(domain, effects.attempt(path, protocolAfter), nok)(code);
	}
	function protocolAfter(code) {
		effects.exit("literalAutolinkHttp");
		effects.exit("literalAutolink");
		return ok(code);
	}
}
function tokenizeWwwPrefix(effects, ok, nok) {
	let size = 0;
	return wwwPrefixInside;
	function wwwPrefixInside(code) {
		if ((code === 87 || code === 119) && size < 3) {
			size++;
			effects.consume(code);
			return wwwPrefixInside;
		}
		if (code === 46 && size === 3) {
			effects.consume(code);
			return wwwPrefixAfter;
		}
		return nok(code);
	}
	function wwwPrefixAfter(code) {
		return code === null ? nok(code) : ok(code);
	}
}
function tokenizeDomain(effects, ok, nok) {
	let underscoreInLastSegment;
	let underscoreInLastLastSegment;
	let seen;
	return domainInside;
	function domainInside(code) {
		if (code === 46 || code === 95) return effects.check(trail, domainAfter, domainAtPunctuation)(code);
		if (code === null || markdownLineEndingOrSpace(code) || unicodeWhitespace(code) || code !== 45 && unicodePunctuation(code)) return domainAfter(code);
		seen = true;
		effects.consume(code);
		return domainInside;
	}
	function domainAtPunctuation(code) {
		if (code === 95) underscoreInLastSegment = true;
		else {
			underscoreInLastLastSegment = underscoreInLastSegment;
			underscoreInLastSegment = void 0;
		}
		effects.consume(code);
		return domainInside;
	}
	function domainAfter(code) {
		if (underscoreInLastLastSegment || underscoreInLastSegment || !seen) return nok(code);
		return ok(code);
	}
}
function tokenizePath(effects, ok) {
	let sizeOpen = 0;
	let sizeClose = 0;
	return pathInside;
	function pathInside(code) {
		if (code === 40) {
			sizeOpen++;
			effects.consume(code);
			return pathInside;
		}
		if (code === 41 && sizeClose < sizeOpen) return pathAtPunctuation(code);
		if (code === 33 || code === 34 || code === 38 || code === 39 || code === 41 || code === 42 || code === 44 || code === 46 || code === 58 || code === 59 || code === 60 || code === 63 || code === 93 || code === 95 || code === 126) return effects.check(trail, ok, pathAtPunctuation)(code);
		if (code === null || markdownLineEndingOrSpace(code) || unicodeWhitespace(code)) return ok(code);
		effects.consume(code);
		return pathInside;
	}
	function pathAtPunctuation(code) {
		if (code === 41) sizeClose++;
		effects.consume(code);
		return pathInside;
	}
}
function tokenizeTrail(effects, ok, nok) {
	return trail;
	function trail(code) {
		if (code === 33 || code === 34 || code === 39 || code === 41 || code === 42 || code === 44 || code === 46 || code === 58 || code === 59 || code === 63 || code === 95 || code === 126) {
			effects.consume(code);
			return trail;
		}
		if (code === 38) {
			effects.consume(code);
			return trailCharacterReferenceStart;
		}
		if (code === 93) {
			effects.consume(code);
			return trailBracketAfter;
		}
		if (code === 60 || code === null || markdownLineEndingOrSpace(code) || unicodeWhitespace(code)) return ok(code);
		return nok(code);
	}
	function trailBracketAfter(code) {
		if (code === null || code === 40 || code === 91 || markdownLineEndingOrSpace(code) || unicodeWhitespace(code)) return ok(code);
		return trail(code);
	}
	function trailCharacterReferenceStart(code) {
		return asciiAlpha(code) ? trailCharacterReferenceInside(code) : nok(code);
	}
	function trailCharacterReferenceInside(code) {
		if (code === 59) {
			effects.consume(code);
			return trail;
		}
		if (asciiAlpha(code)) {
			effects.consume(code);
			return trailCharacterReferenceInside;
		}
		return nok(code);
	}
}
function tokenizeEmailDomainDotTrail(effects, ok, nok) {
	return start;
	function start(code) {
		effects.consume(code);
		return after;
	}
	function after(code) {
		return asciiAlphanumeric(code) ? nok(code) : ok(code);
	}
}
function previousWww(code) {
	return code === null || code === 40 || code === 42 || code === 95 || code === 91 || code === 93 || code === 126 || markdownLineEndingOrSpace(code);
}
function previousProtocol(code) {
	return !asciiAlpha(code);
}
function previousEmail(code) {
	return !(code === 47 || gfmAtext(code));
}
function gfmAtext(code) {
	return code === 43 || code === 45 || code === 46 || code === 95 || asciiAlphanumeric(code);
}
function previousUnbalanced(events) {
	let index = events.length;
	let result = false;
	while (index--) {
		const token = events[index][1];
		if ((token.type === "labelLink" || token.type === "labelImage") && !token._balanced) {
			result = true;
			break;
		}
		if (token._gfmAutolinkLiteralWalkedInto) {
			result = false;
			break;
		}
	}
	if (events.length > 0 && !result) events[events.length - 1][1]._gfmAutolinkLiteralWalkedInto = true;
	return result;
}

const indent = {
	tokenize: tokenizeIndent,
	partial: true
};
function gfmFootnote() {
	return {
		document: { [91]: {
			name: "gfmFootnoteDefinition",
			tokenize: tokenizeDefinitionStart,
			continuation: { tokenize: tokenizeDefinitionContinuation },
			exit: gfmFootnoteDefinitionEnd
		} },
		text: {
			[91]: {
				name: "gfmFootnoteCall",
				tokenize: tokenizeGfmFootnoteCall
			},
			[93]: {
				name: "gfmPotentialFootnoteCall",
				add: "after",
				tokenize: tokenizePotentialGfmFootnoteCall,
				resolveTo: resolveToPotentialGfmFootnoteCall
			}
		}
	};
}
function tokenizePotentialGfmFootnoteCall(effects, ok, nok) {
	const self = this;
	let index = self.events.length;
	const defined = self.parser.gfmFootnotes || (self.parser.gfmFootnotes = []);
	let labelStart;
	while (index--) {
		const token = self.events[index][1];
		if (token.type === "labelImage") {
			labelStart = token;
			break;
		}
		if (token.type === "gfmFootnoteCall" || token.type === "labelLink" || token.type === "label" || token.type === "image" || token.type === "link") break;
	}
	return start;
	function start(code) {
		if (!labelStart || !labelStart._balanced) return nok(code);
		const id = normalizeIdentifier(self.sliceSerialize({
			start: labelStart.end,
			end: self.now()
		}));
		if (id.codePointAt(0) !== 94 || !defined.includes(id.slice(1))) return nok(code);
		effects.enter("gfmFootnoteCallLabelMarker");
		effects.consume(code);
		effects.exit("gfmFootnoteCallLabelMarker");
		return ok(code);
	}
}
function resolveToPotentialGfmFootnoteCall(events, context) {
	let index = events.length;
	while (index--) if (events[index][1].type === "labelImage" && events[index][0] === "enter") {
		events[index][1];
		break;
	}
	events[index + 1][1].type = "data";
	events[index + 3][1].type = "gfmFootnoteCallLabelMarker";
	const call = {
		type: "gfmFootnoteCall",
		start: Object.assign({}, events[index + 3][1].start),
		end: Object.assign({}, events[events.length - 1][1].end)
	};
	const marker = {
		type: "gfmFootnoteCallMarker",
		start: Object.assign({}, events[index + 3][1].end),
		end: Object.assign({}, events[index + 3][1].end)
	};
	marker.end.column++;
	marker.end.offset++;
	marker.end._bufferIndex++;
	const string = {
		type: "gfmFootnoteCallString",
		start: Object.assign({}, marker.end),
		end: Object.assign({}, events[events.length - 1][1].start)
	};
	const chunk = {
		type: "chunkString",
		contentType: "string",
		start: Object.assign({}, string.start),
		end: Object.assign({}, string.end)
	};
	const replacement = [
		events[index + 1],
		events[index + 2],
		[
			"enter",
			call,
			context
		],
		events[index + 3],
		events[index + 4],
		[
			"enter",
			marker,
			context
		],
		[
			"exit",
			marker,
			context
		],
		[
			"enter",
			string,
			context
		],
		[
			"enter",
			chunk,
			context
		],
		[
			"exit",
			chunk,
			context
		],
		[
			"exit",
			string,
			context
		],
		events[events.length - 2],
		events[events.length - 1],
		[
			"exit",
			call,
			context
		]
	];
	events.splice(index, events.length - index + 1, ...replacement);
	return events;
}
function tokenizeGfmFootnoteCall(effects, ok, nok) {
	const self = this;
	const defined = self.parser.gfmFootnotes || (self.parser.gfmFootnotes = []);
	let size = 0;
	let data;
	return start;
	function start(code) {
		effects.enter("gfmFootnoteCall");
		effects.enter("gfmFootnoteCallLabelMarker");
		effects.consume(code);
		effects.exit("gfmFootnoteCallLabelMarker");
		return callStart;
	}
	function callStart(code) {
		if (code !== 94) return nok(code);
		effects.enter("gfmFootnoteCallMarker");
		effects.consume(code);
		effects.exit("gfmFootnoteCallMarker");
		effects.enter("gfmFootnoteCallString");
		effects.enter("chunkString").contentType = "string";
		return callData;
	}
	function callData(code) {
		if (size > 999 || code === 93 && !data || code === null || code === 91 || markdownLineEndingOrSpace(code)) return nok(code);
		if (code === 93) {
			effects.exit("chunkString");
			const token = effects.exit("gfmFootnoteCallString");
			if (!defined.includes(normalizeIdentifier(self.sliceSerialize(token)))) return nok(code);
			effects.enter("gfmFootnoteCallLabelMarker");
			effects.consume(code);
			effects.exit("gfmFootnoteCallLabelMarker");
			effects.exit("gfmFootnoteCall");
			return ok;
		}
		if (!markdownLineEndingOrSpace(code)) data = true;
		size++;
		effects.consume(code);
		return code === 92 ? callEscape : callData;
	}
	function callEscape(code) {
		if (code === 91 || code === 92 || code === 93) {
			effects.consume(code);
			size++;
			return callData;
		}
		return callData(code);
	}
}
function tokenizeDefinitionStart(effects, ok, nok) {
	const self = this;
	const defined = self.parser.gfmFootnotes || (self.parser.gfmFootnotes = []);
	let identifier;
	let size = 0;
	let data;
	return start;
	function start(code) {
		effects.enter("gfmFootnoteDefinition")._container = true;
		effects.enter("gfmFootnoteDefinitionLabel");
		effects.enter("gfmFootnoteDefinitionLabelMarker");
		effects.consume(code);
		effects.exit("gfmFootnoteDefinitionLabelMarker");
		return labelAtMarker;
	}
	function labelAtMarker(code) {
		if (code === 94) {
			effects.enter("gfmFootnoteDefinitionMarker");
			effects.consume(code);
			effects.exit("gfmFootnoteDefinitionMarker");
			effects.enter("gfmFootnoteDefinitionLabelString");
			effects.enter("chunkString").contentType = "string";
			return labelInside;
		}
		return nok(code);
	}
	function labelInside(code) {
		if (size > 999 || code === 93 && !data || code === null || code === 91 || markdownLineEndingOrSpace(code)) return nok(code);
		if (code === 93) {
			effects.exit("chunkString");
			const token = effects.exit("gfmFootnoteDefinitionLabelString");
			identifier = normalizeIdentifier(self.sliceSerialize(token));
			effects.enter("gfmFootnoteDefinitionLabelMarker");
			effects.consume(code);
			effects.exit("gfmFootnoteDefinitionLabelMarker");
			effects.exit("gfmFootnoteDefinitionLabel");
			return labelAfter;
		}
		if (!markdownLineEndingOrSpace(code)) data = true;
		size++;
		effects.consume(code);
		return code === 92 ? labelEscape : labelInside;
	}
	function labelEscape(code) {
		if (code === 91 || code === 92 || code === 93) {
			effects.consume(code);
			size++;
			return labelInside;
		}
		return labelInside(code);
	}
	function labelAfter(code) {
		if (code === 58) {
			effects.enter("definitionMarker");
			effects.consume(code);
			effects.exit("definitionMarker");
			if (!defined.includes(identifier)) defined.push(identifier);
			return factorySpace(effects, whitespaceAfter, "gfmFootnoteDefinitionWhitespace");
		}
		return nok(code);
	}
	function whitespaceAfter(code) {
		return ok(code);
	}
}
function tokenizeDefinitionContinuation(effects, ok, nok) {
	return effects.check(blankLine, ok, effects.attempt(indent, ok, nok));
}
function gfmFootnoteDefinitionEnd(effects) {
	effects.exit("gfmFootnoteDefinition");
}
function tokenizeIndent(effects, ok, nok) {
	const self = this;
	return factorySpace(effects, afterPrefix, "gfmFootnoteDefinitionIndent", 5);
	function afterPrefix(code) {
		const tail = self.events[self.events.length - 1];
		return tail && tail[1].type === "gfmFootnoteDefinitionIndent" && tail[2].sliceSerialize(tail[1], true).length === 4 ? ok(code) : nok(code);
	}
}

function gfmStrikethrough(options) {
	let single = (options || {}).singleTilde;
	const tokenizer = {
		name: "strikethrough",
		tokenize: tokenizeStrikethrough,
		resolveAll: resolveAllStrikethrough
	};
	if (single === null || single === void 0) single = true;
	return {
		text: { [126]: tokenizer },
		insideSpan: { null: [tokenizer] },
		attentionMarkers: { null: [126] }
	};
	function resolveAllStrikethrough(events, context) {
		let index = -1;
		while (++index < events.length) if (events[index][0] === "enter" && events[index][1].type === "strikethroughSequenceTemporary" && events[index][1]._close) {
			let open = index;
			while (open--) if (events[open][0] === "exit" && events[open][1].type === "strikethroughSequenceTemporary" && events[open][1]._open && events[index][1].end.offset - events[index][1].start.offset === events[open][1].end.offset - events[open][1].start.offset) {
				events[index][1].type = "strikethroughSequence";
				events[open][1].type = "strikethroughSequence";
				const strikethrough = {
					type: "strikethrough",
					start: Object.assign({}, events[open][1].start),
					end: Object.assign({}, events[index][1].end)
				};
				const text = {
					type: "strikethroughText",
					start: Object.assign({}, events[open][1].end),
					end: Object.assign({}, events[index][1].start)
				};
				const nextEvents = [
					[
						"enter",
						strikethrough,
						context
					],
					[
						"enter",
						events[open][1],
						context
					],
					[
						"exit",
						events[open][1],
						context
					],
					[
						"enter",
						text,
						context
					]
				];
				const insideSpan = context.parser.constructs.insideSpan.null;
				if (insideSpan) splice(nextEvents, nextEvents.length, 0, resolveAll(insideSpan, events.slice(open + 1, index), context));
				splice(nextEvents, nextEvents.length, 0, [
					[
						"exit",
						text,
						context
					],
					[
						"enter",
						events[index][1],
						context
					],
					[
						"exit",
						events[index][1],
						context
					],
					[
						"exit",
						strikethrough,
						context
					]
				]);
				splice(events, open - 1, index - open + 3, nextEvents);
				index = open + nextEvents.length - 2;
				break;
			}
		}
		index = -1;
		while (++index < events.length) if (events[index][1].type === "strikethroughSequenceTemporary") events[index][1].type = "data";
		return events;
	}
	function tokenizeStrikethrough(effects, ok, nok) {
		const previous = this.previous;
		const events = this.events;
		let size = 0;
		return start;
		function start(code) {
			if (previous === 126 && events[events.length - 1][1].type !== "characterEscape") return nok(code);
			effects.enter("strikethroughSequenceTemporary");
			return more(code);
		}
		function more(code) {
			const before = classifyCharacter(previous);
			if (code === 126) {
				if (size > 1) return nok(code);
				effects.consume(code);
				size++;
				return more;
			}
			if (size < 2 && !single) return nok(code);
			const token = effects.exit("strikethroughSequenceTemporary");
			const after = classifyCharacter(code);
			token._open = !after || after === 2 && Boolean(before);
			token._close = !before || before === 2 && Boolean(after);
			return ok(code);
		}
	}
}

var EditMap = class {
	constructor() {
		this.map = [];
		this.index = /* @__PURE__ */ new Map();
	}
	add(index, remove, add) {
		addImplementation(this, index, remove, add);
	}
	consume(events) {
		this.map.sort(function(a, b) {
			return a[0] - b[0];
		});
		/* c8 ignore next 3 -- `resolve` is never called without tables, so without edits. */
		if (this.map.length === 0) return;
		let index = this.map.length;
		const vecs = [];
		while (index > 0) {
			index -= 1;
			vecs.push(events.slice(this.map[index][0] + this.map[index][1]), this.map[index][2]);
			events.length = this.map[index][0];
		}
		vecs.push(events.slice());
		events.length = 0;
		let slice = vecs.pop();
		while (slice) {
			for (const element of slice) events.push(element);
			slice = vecs.pop();
		}
		this.map.length = 0;
		this.index.clear();
	}
};
function addImplementation(editMap, at, remove, add) {
	/* c8 ignore next 3 -- `resolve` is never called without tables, so without edits. */
	if (remove === 0 && add.length === 0) return;
	const existing = editMap.index.get(at);
	if (existing) {
		existing[1] += remove;
		existing[2].push(...add);
		return;
	}
	const change = [
		at,
		remove,
		add
	];
	editMap.map.push(change);
	editMap.index.set(at, change);
}

function gfmTableAlign(events, index) {
	let inDelimiterRow = false;
	const align = [];
	while (index < events.length) {
		const event = events[index];
		if (inDelimiterRow) {
			if (event[0] === "enter") {
				if (event[1].type === "tableContent") align.push(events[index + 1][1].type === "tableDelimiterMarker" ? "left" : "none");
			} else if (event[1].type === "tableContent") {
				if (events[index - 1][1].type === "tableDelimiterMarker") {
					const alignIndex = align.length - 1;
					align[alignIndex] = align[alignIndex] === "left" ? "center" : "right";
				}
			} else if (event[1].type === "tableDelimiterRow") break;
		} else if (event[0] === "enter" && event[1].type === "tableDelimiterRow") inDelimiterRow = true;
		index += 1;
	}
	return align;
}

function gfmTable() {
	return { flow: { null: {
		name: "table",
		tokenize: tokenizeTable,
		resolveAll: resolveTable
	} } };
}
function tokenizeTable(effects, ok, nok) {
	const self = this;
	let size = 0;
	let sizeB = 0;
	let seen;
	return start;
	function start(code) {
		let index = self.events.length - 1;
		while (index > -1) {
			const { type } = self.events[index][1];
			if (type === "lineEnding" || type === "linePrefix") index--;
			else break;
		}
		const tail = index > -1 ? self.events[index][1].type : null;
		const next = tail === "tableHead" || tail === "tableRow" ? bodyRowStart : headRowBefore;
		if (next === bodyRowStart && self.parser.lazy[self.now().line]) return nok(code);
		return next(code);
	}
	function headRowBefore(code) {
		effects.enter("tableHead");
		effects.enter("tableRow");
		return headRowStart(code);
	}
	function headRowStart(code) {
		if (code === 124) return headRowBreak(code);
		seen = true;
		sizeB += 1;
		return headRowBreak(code);
	}
	function headRowBreak(code) {
		if (code === null) return nok(code);
		if (markdownLineEnding(code)) {
			if (sizeB > 1) {
				sizeB = 0;
				self.interrupt = true;
				effects.exit("tableRow");
				effects.enter("lineEnding");
				effects.consume(code);
				effects.exit("lineEnding");
				return headDelimiterStart;
			}
			return nok(code);
		}
		if (markdownSpace(code)) return factorySpace(effects, headRowBreak, "whitespace")(code);
		sizeB += 1;
		if (seen) {
			seen = false;
			size += 1;
		}
		if (code === 124) {
			effects.enter("tableCellDivider");
			effects.consume(code);
			effects.exit("tableCellDivider");
			seen = true;
			return headRowBreak;
		}
		effects.enter("data");
		return headRowData(code);
	}
	function headRowData(code) {
		if (code === null || code === 124 || markdownLineEndingOrSpace(code)) {
			effects.exit("data");
			return headRowBreak(code);
		}
		effects.consume(code);
		return code === 92 ? headRowEscape : headRowData;
	}
	function headRowEscape(code) {
		if (code === 92 || code === 124) {
			effects.consume(code);
			return headRowData;
		}
		return headRowData(code);
	}
	function headDelimiterStart(code) {
		self.interrupt = false;
		if (self.parser.lazy[self.now().line]) return nok(code);
		effects.enter("tableDelimiterRow");
		seen = false;
		if (markdownSpace(code)) return factorySpace(effects, headDelimiterBefore, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code);
		return headDelimiterBefore(code);
	}
	function headDelimiterBefore(code) {
		if (code === 45 || code === 58) return headDelimiterValueBefore(code);
		if (code === 124) {
			seen = true;
			effects.enter("tableCellDivider");
			effects.consume(code);
			effects.exit("tableCellDivider");
			return headDelimiterCellBefore;
		}
		return headDelimiterNok(code);
	}
	function headDelimiterCellBefore(code) {
		if (markdownSpace(code)) return factorySpace(effects, headDelimiterValueBefore, "whitespace")(code);
		return headDelimiterValueBefore(code);
	}
	function headDelimiterValueBefore(code) {
		if (code === 58) {
			sizeB += 1;
			seen = true;
			effects.enter("tableDelimiterMarker");
			effects.consume(code);
			effects.exit("tableDelimiterMarker");
			return headDelimiterLeftAlignmentAfter;
		}
		if (code === 45) {
			sizeB += 1;
			return headDelimiterLeftAlignmentAfter(code);
		}
		if (code === null || markdownLineEnding(code)) return headDelimiterCellAfter(code);
		return headDelimiterNok(code);
	}
	function headDelimiterLeftAlignmentAfter(code) {
		if (code === 45) {
			effects.enter("tableDelimiterFiller");
			return headDelimiterFiller(code);
		}
		return headDelimiterNok(code);
	}
	function headDelimiterFiller(code) {
		if (code === 45) {
			effects.consume(code);
			return headDelimiterFiller;
		}
		if (code === 58) {
			seen = true;
			effects.exit("tableDelimiterFiller");
			effects.enter("tableDelimiterMarker");
			effects.consume(code);
			effects.exit("tableDelimiterMarker");
			return headDelimiterRightAlignmentAfter;
		}
		effects.exit("tableDelimiterFiller");
		return headDelimiterRightAlignmentAfter(code);
	}
	function headDelimiterRightAlignmentAfter(code) {
		if (markdownSpace(code)) return factorySpace(effects, headDelimiterCellAfter, "whitespace")(code);
		return headDelimiterCellAfter(code);
	}
	function headDelimiterCellAfter(code) {
		if (code === 124) return headDelimiterBefore(code);
		if (code === null || markdownLineEnding(code)) {
			if (!seen || size !== sizeB) return headDelimiterNok(code);
			effects.exit("tableDelimiterRow");
			effects.exit("tableHead");
			return ok(code);
		}
		return headDelimiterNok(code);
	}
	function headDelimiterNok(code) {
		return nok(code);
	}
	function bodyRowStart(code) {
		effects.enter("tableRow");
		return bodyRowBreak(code);
	}
	function bodyRowBreak(code) {
		if (code === 124) {
			effects.enter("tableCellDivider");
			effects.consume(code);
			effects.exit("tableCellDivider");
			return bodyRowBreak;
		}
		if (code === null || markdownLineEnding(code)) {
			effects.exit("tableRow");
			return ok(code);
		}
		if (markdownSpace(code)) return factorySpace(effects, bodyRowBreak, "whitespace")(code);
		effects.enter("data");
		return bodyRowData(code);
	}
	function bodyRowData(code) {
		if (code === null || code === 124 || markdownLineEndingOrSpace(code)) {
			effects.exit("data");
			return bodyRowBreak(code);
		}
		effects.consume(code);
		return code === 92 ? bodyRowEscape : bodyRowData;
	}
	function bodyRowEscape(code) {
		if (code === 92 || code === 124) {
			effects.consume(code);
			return bodyRowData;
		}
		return bodyRowData(code);
	}
}
function resolveTable(events, context) {
	let index = -1;
	let inFirstCellAwaitingPipe = true;
	let rowKind = 0;
	let lastCell = [
		0,
		0,
		0,
		0
	];
	let cell = [
		0,
		0,
		0,
		0
	];
	let afterHeadAwaitingFirstBodyRow = false;
	let lastTableEnd = 0;
	let currentTable;
	let currentBody;
	let currentCell;
	const map = new EditMap();
	while (++index < events.length) {
		const event = events[index];
		const token = event[1];
		if (event[0] === "enter") {
			if (token.type === "tableHead") {
				afterHeadAwaitingFirstBodyRow = false;
				if (lastTableEnd !== 0) {
					flushTableEnd(map, context, lastTableEnd, currentTable, currentBody);
					currentBody = void 0;
					lastTableEnd = 0;
				}
				currentTable = {
					type: "table",
					start: Object.assign({}, token.start),
					end: Object.assign({}, token.end)
				};
				map.add(index, 0, [[
					"enter",
					currentTable,
					context
				]]);
			} else if (token.type === "tableRow" || token.type === "tableDelimiterRow") {
				inFirstCellAwaitingPipe = true;
				currentCell = void 0;
				lastCell = [
					0,
					0,
					0,
					0
				];
				cell = [
					0,
					index + 1,
					0,
					0
				];
				if (afterHeadAwaitingFirstBodyRow) {
					afterHeadAwaitingFirstBodyRow = false;
					currentBody = {
						type: "tableBody",
						start: Object.assign({}, token.start),
						end: Object.assign({}, token.end)
					};
					map.add(index, 0, [[
						"enter",
						currentBody,
						context
					]]);
				}
				rowKind = token.type === "tableDelimiterRow" ? 2 : currentBody ? 3 : 1;
			} else if (rowKind && (token.type === "data" || token.type === "tableDelimiterMarker" || token.type === "tableDelimiterFiller")) {
				inFirstCellAwaitingPipe = false;
				if (cell[2] === 0) {
					if (lastCell[1] !== 0) {
						cell[0] = cell[1];
						currentCell = flushCell(map, context, lastCell, rowKind, void 0, currentCell);
						lastCell = [
							0,
							0,
							0,
							0
						];
					}
					cell[2] = index;
				}
			} else if (token.type === "tableCellDivider") {
				if (inFirstCellAwaitingPipe) inFirstCellAwaitingPipe = false;
				else {
					if (lastCell[1] !== 0) {
						cell[0] = cell[1];
						currentCell = flushCell(map, context, lastCell, rowKind, void 0, currentCell);
					}
					lastCell = cell;
					cell = [
						lastCell[1],
						index,
						0,
						0
					];
				}
			}
		} else if (token.type === "tableHead") {
			afterHeadAwaitingFirstBodyRow = true;
			lastTableEnd = index;
		} else if (token.type === "tableRow" || token.type === "tableDelimiterRow") {
			lastTableEnd = index;
			if (lastCell[1] !== 0) {
				cell[0] = cell[1];
				currentCell = flushCell(map, context, lastCell, rowKind, index, currentCell);
			} else if (cell[1] !== 0) currentCell = flushCell(map, context, cell, rowKind, index, currentCell);
			rowKind = 0;
		} else if (rowKind && (token.type === "data" || token.type === "tableDelimiterMarker" || token.type === "tableDelimiterFiller")) cell[3] = index;
	}
	if (lastTableEnd !== 0) flushTableEnd(map, context, lastTableEnd, currentTable, currentBody);
	map.consume(context.events);
	index = -1;
	while (++index < context.events.length) {
		const event = context.events[index];
		if (event[0] === "enter" && event[1].type === "table") event[1]._align = gfmTableAlign(context.events, index);
	}
	return events;
}
function flushCell(map, context, range, rowKind, rowEnd, previousCell) {
	const groupName = rowKind === 1 ? "tableHeader" : rowKind === 2 ? "tableDelimiter" : "tableData";
	const valueName = "tableContent";
	if (range[0] !== 0) {
		previousCell.end = Object.assign({}, getPoint(context.events, range[0]));
		map.add(range[0], 0, [[
			"exit",
			previousCell,
			context
		]]);
	}
	const now = getPoint(context.events, range[1]);
	previousCell = {
		type: groupName,
		start: Object.assign({}, now),
		end: Object.assign({}, now)
	};
	map.add(range[1], 0, [[
		"enter",
		previousCell,
		context
	]]);
	if (range[2] !== 0) {
		const relatedStart = getPoint(context.events, range[2]);
		const relatedEnd = getPoint(context.events, range[3]);
		const valueToken = {
			type: valueName,
			start: Object.assign({}, relatedStart),
			end: Object.assign({}, relatedEnd)
		};
		map.add(range[2], 0, [[
			"enter",
			valueToken,
			context
		]]);
		if (rowKind !== 2) {
			const start = context.events[range[2]];
			const end = context.events[range[3]];
			start[1].end = Object.assign({}, end[1].end);
			start[1].type = "chunkText";
			start[1].contentType = "text";
			if (range[3] > range[2] + 1) {
				const a = range[2] + 1;
				const b = range[3] - range[2] - 1;
				map.add(a, b, []);
			}
		}
		map.add(range[3] + 1, 0, [[
			"exit",
			valueToken,
			context
		]]);
	}
	if (rowEnd !== void 0) {
		previousCell.end = Object.assign({}, getPoint(context.events, rowEnd));
		map.add(rowEnd, 0, [[
			"exit",
			previousCell,
			context
		]]);
		previousCell = void 0;
	}
	return previousCell;
}
function flushTableEnd(map, context, index, table, tableBody) {
	const exits = [];
	const related = getPoint(context.events, index);
	if (tableBody) {
		tableBody.end = Object.assign({}, related);
		exits.push([
			"exit",
			tableBody,
			context
		]);
	}
	table.end = Object.assign({}, related);
	exits.push([
		"exit",
		table,
		context
	]);
	map.add(index + 1, 0, exits);
}
function getPoint(events, index) {
	const event = events[index];
	const side = event[0] === "enter" ? "start" : "end";
	return event[1][side];
}

const tasklistCheck = {
	name: "tasklistCheck",
	tokenize: tokenizeTasklistCheck
};
function gfmTaskListItem() {
	return { text: { [91]: tasklistCheck } };
}
function tokenizeTasklistCheck(effects, ok, nok) {
	const self = this;
	return open;
	function open(code) {
		if (self.previous !== null || !self._gfmTasklistFirstContentOfListItem) return nok(code);
		effects.enter("taskListCheck");
		effects.enter("taskListCheckMarker");
		effects.consume(code);
		effects.exit("taskListCheckMarker");
		return inside;
	}
	function inside(code) {
		if (markdownLineEndingOrSpace(code)) {
			effects.enter("taskListCheckValueUnchecked");
			effects.consume(code);
			effects.exit("taskListCheckValueUnchecked");
			return close;
		}
		if (code === 88 || code === 120) {
			effects.enter("taskListCheckValueChecked");
			effects.consume(code);
			effects.exit("taskListCheckValueChecked");
			return close;
		}
		return nok(code);
	}
	function close(code) {
		if (code === 93) {
			effects.enter("taskListCheckMarker");
			effects.consume(code);
			effects.exit("taskListCheckMarker");
			effects.exit("taskListCheck");
			return after;
		}
		return nok(code);
	}
	function after(code) {
		if (markdownLineEnding(code)) return ok(code);
		if (markdownSpace(code)) return effects.check({ tokenize: spaceThenNonSpace }, ok, nok)(code);
		return nok(code);
	}
}
function spaceThenNonSpace(effects, ok, nok) {
	return factorySpace(effects, after, "whitespace");
	function after(code) {
		return code === null ? nok(code) : ok(code);
	}
}

function gfm(options) {
	return combineExtensions([
		gfmAutolinkLiteral(),
		gfmFootnote(),
		gfmStrikethrough(options),
		gfmTable(),
		gfmTaskListItem()
	]);
}

const mathFlow = {
	tokenize: tokenizeMathFenced,
	concrete: true,
	name: "mathFlow"
};
const nonLazyContinuation = {
	tokenize: tokenizeNonLazyContinuation,
	partial: true
};
function tokenizeMathFenced(effects, ok, nok) {
	const self = this;
	const tail = self.events[self.events.length - 1];
	const initialSize = tail && tail[1].type === "linePrefix" ? tail[2].sliceSerialize(tail[1], true).length : 0;
	let sizeOpen = 0;
	return start;
	function start(code) {
		effects.enter("mathFlow");
		effects.enter("mathFlowFence");
		effects.enter("mathFlowFenceSequence");
		return sequenceOpen(code);
	}
	function sequenceOpen(code) {
		if (code === 36) {
			effects.consume(code);
			sizeOpen++;
			return sequenceOpen;
		}
		if (sizeOpen < 2) return nok(code);
		effects.exit("mathFlowFenceSequence");
		return factorySpace(effects, metaBefore, "whitespace")(code);
	}
	function metaBefore(code) {
		if (code === null || markdownLineEnding(code)) return metaAfter(code);
		effects.enter("mathFlowFenceMeta");
		effects.enter("chunkString", { contentType: "string" });
		return meta(code);
	}
	function meta(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("chunkString");
			effects.exit("mathFlowFenceMeta");
			return metaAfter(code);
		}
		if (code === 36) return nok(code);
		effects.consume(code);
		return meta;
	}
	function metaAfter(code) {
		effects.exit("mathFlowFence");
		if (self.interrupt) return ok(code);
		return effects.attempt(nonLazyContinuation, beforeNonLazyContinuation, after)(code);
	}
	function beforeNonLazyContinuation(code) {
		return effects.attempt({
			tokenize: tokenizeClosingFence,
			partial: true
		}, after, contentStart)(code);
	}
	function contentStart(code) {
		return (initialSize ? factorySpace(effects, beforeContentChunk, "linePrefix", initialSize + 1) : beforeContentChunk)(code);
	}
	function beforeContentChunk(code) {
		if (code === null) return after(code);
		if (markdownLineEnding(code)) return effects.attempt(nonLazyContinuation, beforeNonLazyContinuation, after)(code);
		effects.enter("mathFlowValue");
		return contentChunk(code);
	}
	function contentChunk(code) {
		if (code === null || markdownLineEnding(code)) {
			effects.exit("mathFlowValue");
			return beforeContentChunk(code);
		}
		effects.consume(code);
		return contentChunk;
	}
	function after(code) {
		effects.exit("mathFlow");
		return ok(code);
	}
	function tokenizeClosingFence(effects, ok, nok) {
		let size = 0;
		return factorySpace(effects, beforeSequenceClose, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4);
		function beforeSequenceClose(code) {
			effects.enter("mathFlowFence");
			effects.enter("mathFlowFenceSequence");
			return sequenceClose(code);
		}
		function sequenceClose(code) {
			if (code === 36) {
				size++;
				effects.consume(code);
				return sequenceClose;
			}
			if (size < sizeOpen) return nok(code);
			effects.exit("mathFlowFenceSequence");
			return factorySpace(effects, afterSequenceClose, "whitespace")(code);
		}
		function afterSequenceClose(code) {
			if (code === null || markdownLineEnding(code)) {
				effects.exit("mathFlowFence");
				return ok(code);
			}
			return nok(code);
		}
	}
}
function tokenizeNonLazyContinuation(effects, ok, nok) {
	const self = this;
	return start;
	function start(code) {
		if (code === null) return ok(code);
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return lineStart;
	}
	function lineStart(code) {
		return self.parser.lazy[self.now().line] ? nok(code) : ok(code);
	}
}

function mathText(options) {
	let single = (options || {}).singleDollarTextMath;
	if (single === null || single === void 0) single = true;
	return {
		tokenize: tokenizeMathText,
		resolve: resolveMathText,
		previous,
		name: "mathText"
	};
	function tokenizeMathText(effects, ok, nok) {
		let sizeOpen = 0;
		let size;
		let token;
		return start;
		function start(code) {
			effects.enter("mathText");
			effects.enter("mathTextSequence");
			return sequenceOpen(code);
		}
		function sequenceOpen(code) {
			if (code === 36) {
				effects.consume(code);
				sizeOpen++;
				return sequenceOpen;
			}
			if (sizeOpen < 2 && !single) return nok(code);
			effects.exit("mathTextSequence");
			return between(code);
		}
		function between(code) {
			if (code === null) return nok(code);
			if (code === 36) {
				token = effects.enter("mathTextSequence");
				size = 0;
				return sequenceClose(code);
			}
			if (code === 32) {
				effects.enter("space");
				effects.consume(code);
				effects.exit("space");
				return between;
			}
			if (markdownLineEnding(code)) {
				effects.enter("lineEnding");
				effects.consume(code);
				effects.exit("lineEnding");
				return between;
			}
			effects.enter("mathTextData");
			return data(code);
		}
		function data(code) {
			if (code === null || code === 32 || code === 36 || markdownLineEnding(code)) {
				effects.exit("mathTextData");
				return between(code);
			}
			effects.consume(code);
			return data;
		}
		function sequenceClose(code) {
			if (code === 36) {
				effects.consume(code);
				size++;
				return sequenceClose;
			}
			if (size === sizeOpen) {
				effects.exit("mathTextSequence");
				effects.exit("mathText");
				return ok(code);
			}
			token.type = "mathTextData";
			return data(code);
		}
	}
}
function resolveMathText(events) {
	let tailExitIndex = events.length - 4;
	let headEnterIndex = 3;
	let index;
	let enter;
	if ((events[headEnterIndex][1].type === "lineEnding" || events[headEnterIndex][1].type === "space") && (events[tailExitIndex][1].type === "lineEnding" || events[tailExitIndex][1].type === "space")) {
		index = headEnterIndex;
		while (++index < tailExitIndex) if (events[index][1].type === "mathTextData") {
			events[tailExitIndex][1].type = "mathTextPadding";
			events[headEnterIndex][1].type = "mathTextPadding";
			headEnterIndex += 2;
			tailExitIndex -= 2;
			break;
		}
	}
	index = headEnterIndex - 1;
	tailExitIndex++;
	while (++index <= tailExitIndex) if (enter === void 0) {
		if (index !== tailExitIndex && events[index][1].type !== "lineEnding") enter = index;
	} else if (index === tailExitIndex || events[index][1].type === "lineEnding") {
		events[enter][1].type = "mathTextData";
		if (index !== enter + 2) {
			events[enter][1].end = events[index - 1][1].end;
			events.splice(enter + 2, index - enter - 2);
			tailExitIndex -= index - enter - 2;
			index = enter + 2;
		}
		enter = void 0;
	}
	return events;
}
function previous(code) {
	return code !== 36 || this.events[this.events.length - 1][1].type === "characterEscape";
}

function math(options) {
	return {
		flow: { [36]: mathFlow },
		text: { [36]: mathText(options) }
	};
}

function decodeFlow(bytes) {
	if (!bytes.length || bytes.length > 16777216) throw new RangeError("Invalid text size");
	const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	if (text.includes("\0")) throw new Error("NUL in text");
	return text;
}
const SLICE = 16384;
const key = (offset) => `u${offset}`;
function headingText(node, level = 0) {
	if (level > 48) return "";
	if ("children" in node) return node.children.map((child) => headingText(child, level + 1)).join("");
	if ("alt" in node) return node.alt ?? "";
	return "value" in node && node.type !== "html" ? node.value : "";
}
function buildFlow(source, format) {
	if (!source.length || source.length > 16777216 || !source.isWellFormed() || source.includes("\0") || new TextEncoder().encode(source).length > 16777216) throw new RangeError("Invalid text");
	const starts = [], ends = [], lines = [];
	const nodes = /* @__PURE__ */ new Map(), outline = [];
	const parents = [];
	let fallback = false;
	function add(start, end, line, node) {
		if (starts.length >= 25e4) throw new RangeError("Too many display rows");
		if (node) nodes.set(starts.length, node);
		starts.push(start);
		ends.push(end);
		lines.push(line);
	}
	function literal() {
		let start = 0, line = 1;
		function emit(end) {
			while (end - start > SLICE) {
				let cut = start + SLICE;
				if (!boundary(source, cut) || source[cut - 1] === "\r" && source[cut] === "\n") cut--;
				add(start, cut, line);
				start = cut;
			}
			add(start, end, line++);
			start = end;
		}
		for (const match of source.matchAll(/\r\n?|\n/gu)) emit(match.index + match[0].length);
		if (start < source.length) emit(source.length);
	}
	if (format === "markdown" && source.length <= 1048576 && !/^[^\r\n]{16385}/mu.test(source)) {
		const tree = fromMarkdown(source, {
			extensions: [gfm(), math()],
			mdastExtensions: [gfmFromMarkdown(), mathFromMarkdown()]
		});
		for (const node of tree.children) {
			const { start, end } = node.position;
			if (end.offset - start.offset > SLICE) {
				fallback = true;
				break;
			}
			if (node.type === "heading") {
				const id = key(start.offset);
				while (parents.length && parents.at(-1).depth >= node.depth) parents.pop();
				const text = headingText(node).trim();
				const length = Math.min(text.length, 512);
				const title = text.slice(0, boundary(text, length) ? length : length - 1);
				outline.push({
					id,
					parent: parents.at(-1)?.id,
					first: id,
					title: title || "#",
					inferred: false
				});
				parents.push({
					id,
					depth: node.depth
				});
			}
			add(start.offset, end.offset, start.line, node);
		}
	}
	if (!starts.length || fallback) {
		starts.length = ends.length = lines.length = outline.length = 0;
		nodes.clear();
		fallback = format === "markdown";
		literal();
	}
	function unit(index) {
		const offset = starts[index];
		if (offset === void 0) throw new RangeError("Unknown flow unit");
		return key(offset);
	}
	const hashes = [];
	function shard(index) {
		const absoluteStart = starts[index];
		if (absoluteStart === void 0) throw new RangeError("Unknown flow unit");
		const text = source.slice(absoluteStart, ends[index]);
		return {
			unit: key(absoluteStart),
			absoluteStart,
			text,
			line: lines[index],
			textHash: hashes[index] ??= textHash(text)
		};
	}
	return {
		length: starts.length,
		format,
		outline,
		fallback,
		shard,
		unit,
		block(index) {
			const node = nodes.get(index);
			return {
				...shard(index),
				...node && { node }
			};
		},
		index(unit) {
			const offset = Number(unit.slice(1));
			let lo = 0, hi = starts.length;
			while (lo < hi) {
				const mid = lo + hi >>> 1;
				if (starts[mid] < offset) lo = mid + 1;
				else hi = mid;
			}
			return lo < starts.length && key(starts[lo]) === unit ? lo : -1;
		}
	};
}

var Heights = class {
	length;
	#tree;
	#values;
	constructor(count, estimate) {
		if (!Number.isInteger(count) || count < 1 || count > 25e4 || !Number.isFinite(estimate) || estimate <= 0) throw new RangeError("Invalid layout");
		this.length = count;
		this.#values = new Float64Array(count).fill(estimate);
		this.#tree = new Float64Array(count + 1);
		for (let i = 1; i <= count; i++) this.#tree[i] = (i & -i) * estimate;
	}
	set(index, height) {
		if (!Number.isInteger(index) || index < 0 || index >= this.length || !Number.isFinite(height) || height <= 0) throw new RangeError("Invalid row");
		const delta = height - this.#values[index];
		if (Math.abs(delta) < .1) return false;
		this.#values[index] = height;
		for (let i = index + 1; i <= this.length; i += i & -i) this.#tree[i] = this.#tree[i] + delta;
		return true;
	}
	height(index) {
		return this.#values[index];
	}
	top(index) {
		let y = 0;
		for (let i = index; i > 0; i -= i & -i) y += this.#tree[i];
		return y;
	}
	at(y) {
		let index = 0;
		for (let bit = 1 << Math.floor(Math.log2(this.length)); bit; bit >>= 1) {
			const next = index + bit;
			if (next <= this.length && this.#tree[next] <= y) {
				y -= this.#tree[next];
				index = next;
			}
		}
		return Math.min(index, this.length - 1);
	}
};
function resolvePage(input, count, labels, asLabel = false) {
	const s = input.trim();
	if (!asLabel && /^[1-9]\d*$/u.test(s)) return Number(s) <= count ? Number(s) : void 0;
	const at = labels?.indexOf(s) ?? -1;
	return s && at >= 0 && at < count && labels?.lastIndexOf(s) === at ? at + 1 : void 0;
}

const CHUNK = 262144;
const WINDOW = 4 * CHUNK;
var ByteWindows = class {
	#source;
	#abort = new AbortController();
	#queue = [];
	#busy = 0;
	constructor(source) {
		if (!Number.isInteger(source.length) || source.length <= 0 || source.length > 134217728) throw new RangeError("Invalid byte source");
		this.#source = source;
	}
	async read(begin, end) {
		if (!Number.isInteger(begin) || !Number.isInteger(end) || begin < 0 || end > this.#source.length || end <= begin) throw new RangeError("Invalid byte window");
		this.#abort.signal.throwIfAborted();
		const result = new Uint8Array(end - begin);
		const jobs = [];
		for (let pos = begin; pos < end; pos += WINDOW) {
			const deferred = Promise.withResolvers();
			this.#queue.push({
				begin: pos,
				end: Math.min(end, pos + WINDOW),
				...deferred
			});
			jobs.push(deferred.promise.then((bytes) => {
				result.set(bytes, pos - begin);
			}));
		}
		queueMicrotask(() => this.#pump());
		await Promise.all(jobs);
		return result;
	}
	#pump() {
		while (this.#busy < 2 && this.#queue.length) {
			const first = this.#queue.shift(), batch = [first];
			let end = first.end;
			while (this.#queue[0]?.begin === end && this.#queue[0].end - first.begin <= WINDOW) {
				end = this.#queue[0].end;
				batch.push(this.#queue.shift());
			}
			this.#busy++;
			const signal = this.#abort.signal;
			Promise.resolve().then(() => {
				signal.throwIfAborted();
				return this.#source.read(first.begin, end - first.begin, signal);
			}).then((bytes) => {
				signal.throwIfAborted();
				if (!(bytes instanceof Uint8Array) || bytes.byteLength !== end - first.begin) throw new Error("Invalid byte reply");
				for (const r of batch) r.resolve(bytes.subarray(r.begin - first.begin, r.end - first.begin));
			}).catch((error) => {
				for (const r of batch) r.reject(error);
			}).finally(() => {
				this.#busy--;
				this.#pump();
			});
		}
	}
	close() {
		this.#abort.abort();
		for (const job of this.#queue.splice(0)) job.reject(this.#abort.signal.reason);
	}
};

function rotateBox([l, t, r, b], degrees) {
	switch ((degrees % 360 + 360) % 360) {
		case 0: return [
			l,
			t,
			r,
			b
		];
		case 90: return [
			1 - b,
			l,
			1 - t,
			r
		];
		case 180: return [
			1 - r,
			1 - b,
			1 - l,
			1 - t
		];
		case 270: return [
			t,
			1 - r,
			b,
			1 - l
		];
		default: throw new RangeError("Invalid rotation");
	}
}
function planCrop(box, width, height, rotation, detail = "detail") {
	const [l, t, r, b] = require_model.BoxSchema.parse(box);
	const w = r - l, h = b - t;
	const toPage = rotation === 90 ? [
		0,
		-h,
		w,
		0,
		l,
		b
	] : rotation === 180 ? [
		-w,
		0,
		0,
		-h,
		r,
		b
	] : rotation === 270 ? [
		0,
		h,
		-w,
		0,
		r,
		t
	] : [
		w,
		0,
		0,
		h,
		l,
		t
	];
	const [x, y, right, bottom] = rotateBox(box, rotation);
	const cw = (right - x) * width, ch = (bottom - y) * height;
	if (!(cw >= .1 && ch >= .1) || !Number.isFinite(cw + ch)) throw new RangeError("Crop too small");
	const scale = Math.min((detail === "detail" ? 1600 : detail === "paper" ? 1568 : 1024) / Math.max(cw, ch), Math.sqrt(2e6 / (cw * ch)));
	const pixels = {
		width: Math.max(1, Math.floor(cw * scale)),
		height: Math.max(1, Math.floor(ch * scale))
	};
	const sx = pixels.width / cw, sy = pixels.height / ch;
	const transform = [
		sx,
		0,
		0,
		sy,
		-x * width * sx,
		-y * height * sy
	];
	return {
		...pixels,
		transform,
		toPage
	};
}
const RASTER_LIMIT = 12e6;
const PAGE_LIMIT = 3e6;
function untilAborted(work, signal) {
	return new Promise((resolve, reject) => {
		const stop = () => {
			reject(signal.reason);
		};
		if (signal.aborted) stop();
		else signal.addEventListener("abort", stop, { once: true });
		work.then(resolve, reject).finally(() => {
			signal.removeEventListener("abort", stop);
		});
	});
}
var RasterPool = class {
	#leases = /* @__PURE__ */ new Set();
	#queue = [];
	#busy = false;
	#pixels = 0;
	#thumbnails = 0;
	#peak = 0;
	stats() {
		return {
			pixels: this.#pixels,
			peak: this.#peak,
			canvases: this.#leases.size,
			pending: this.#queue.length,
			busy: this.#busy
		};
	}
	schedule(priority, signal, task) {
		const result = Promise.withResolvers();
		this.#queue.push({
			priority,
			signal,
			reject: result.reject,
			run: async () => {
				result.resolve(await task());
			}
		});
		if (!this.#busy) queueMicrotask(() => {
			this.#pump();
		});
		return result.promise;
	}
	async #pump() {
		if (this.#busy) return;
		this.#busy = true;
		while (this.#queue.length) {
			this.#queue.sort((a, b) => a.priority - b.priority);
			const task = this.#queue.shift();
			try {
				task.signal.throwIfAborted();
				await task.run();
			} catch (error) {
				task.reject(error);
			}
		}
		this.#busy = false;
	}
	acquire(width, height, priority, evict) {
		const pixels = width * height;
		if (!Number.isSafeInteger(pixels) || pixels < 1 || pixels > 3e6) throw new RangeError("Invalid raster size");
		const thumbnail = priority() === 3;
		const ceiling = priority() === 1 ? RASTER_LIMIT : 1e7;
		const fits = () => this.#pixels + pixels <= ceiling && (!thumbnail || this.#thumbnails + pixels <= 1e6);
		for (const lease of [...this.#leases].sort((a, b) => b.priority() - a.priority())) {
			if (fits() || lease.priority() <= priority()) break;
			this.release(lease);
			lease.evict();
		}
		if (!fits()) throw new Error("Raster budget exhausted");
		this.#pixels += pixels;
		this.#peak = Math.max(this.#pixels, this.#peak);
		if (thumbnail) this.#thumbnails += pixels;
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const lease = {
			canvas,
			pixels,
			priority,
			thumbnail,
			evict
		};
		this.#leases.add(lease);
		return lease;
	}
	release(lease) {
		if (!this.#leases.delete(lease)) return;
		lease.canvas.width = lease.canvas.height = 0;
		this.#pixels -= lease.pixels;
		if (lease.thumbnail) this.#thumbnails -= lease.pixels;
	}
};
var RenderCleanup = class {
	#released = /* @__PURE__ */ new Set();
	#count = 0;
	release(page) {
		this.#released.add(page);
	}
	async beforePaint(doc) {
		for (const page of this.#released) if (page.cleanup()) this.#released.delete(page);
		if (++this.#count <= 24 || this.#released.size) return;
		this.#count = 1;
		try {
			await doc.cleanup();
		} catch (pagesStillBusy) {}
	}
};
const rasters = new RasterPool();

function printedSign(path) {
	if (path.length !== 13 && path.length !== 22 || path[0] !== 0 || path[path.length - 1] !== 4) return;
	const xs = [], ys = [];
	for (let i = 0; i < path.length - 1; i += 3) {
		if (i && path[i] !== 1) return;
		xs.push(path[i + 1]);
		ys.push(path[i + 2]);
	}
	const left = Math.min(...xs), low = Math.min(...ys), w = Math.max(...xs) - left, h = Math.max(...ys) - low;
	if (!(w >= .38 && w <= 1.05 && left >= -.05 && low + h / 2 >= .16 && low + h / 2 <= .45)) return;
	function polygon(vertices, tolerance) {
		return xs.some((_, i) => [1, -1].some((step) => vertices.every(([x, y], j) => {
			const k = (i + step * j + xs.length) % xs.length;
			return Math.abs((xs[k] - left) / w - x) < tolerance && Math.abs((ys[k] - low) / h - y) < tolerance;
		})));
	}
	if (xs.length === 4) {
		if (h > .018 && h < .13 && w >= h * 6 && polygon([
			[0, 0],
			[0, 1],
			[1, 1],
			[1, 0]
		], .02)) return "−";
		return;
	}
	if (h < .35 || h > .85 || w < h * .8 || w > h * 1.6) return;
	const chevron = [
		[1, 0],
		[1, .08],
		[.09, .5],
		[1, .92],
		[1, 1],
		[0, .54],
		[0, .46]
	];
	if (polygon(chevron, .035)) return "<";
	if (polygon(chevron.map(([x, y]) => [1 - x, y]), .035)) return ">";
}
async function outlines(page, font, chars) {
	const { commonObjs, _transport } = page;
	const pathId = (c) => `${font}_path_${c}`;
	if ([...chars].some((c) => !commonObjs.has(pathId(c)))) await _transport?.messageHandler?.sendWithPromise("FontFallback", { id: font });
	return (c) => commonObjs.has(pathId(c)) ? commonObjs.get(pathId(c)).path : void 0;
}
function candidates(content, runs) {
	const byFont = /* @__PURE__ */ new Map();
	for (let i = 0; i + 1 < runs.length; i++) {
		const run = runs[i], a = content.items[run.item];
		if (run.dir !== "ltr" || a.hasEOL || !/^[0-9.,]$/u.test(a.str) || !(a.height > 0 && a.width >= a.height * .63)) continue;
		const b = content.items[runs[i + 1].item];
		if (a.fontName === b.fontName || !/^[.,]?\d/u.test(b.str) || Math.abs(a.transform[5] - b.transform[5]) > a.height * .15 || Math.abs(b.transform[4] - a.transform[4] - a.width) > a.height * .12) continue;
		let list = byFont.get(a.fontName);
		if (!list) byFont.set(a.fontName, list = []);
		list.push(run);
	}
	return byFont;
}
function charMap(ops, fonts, measure) {
	const maps = /* @__PURE__ */ new Map();
	const stack = [];
	let font = "";
	for (let i = 0; i < ops.fnArray.length; i++) {
		const args = ops.argsArray[i];
		switch (ops.fnArray[i]) {
			case 10:
			case 74:
				stack.push(font);
				break;
			case 11:
			case 75:
				font = stack.pop() ?? "";
				break;
			case 37:
				font = args[0];
				break;
			case 44: {
				if (!measure && !fonts.has(font)) break;
				let map = maps.get(font);
				if (!map) maps.set(font, map = /* @__PURE__ */ new Map());
				for (const g of args[0]) {
					if (typeof g === "number" || !measure && !/^[0-9.,]$/u.test(g.unicode)) continue;
					const prior = map.get(g.unicode);
					map.set(g.unicode, prior === void 0 || prior?.fontChar === g.fontChar && prior.width === g.width ? g : null);
				}
			}
		}
	}
	return maps;
}
function measureRuns(runs, content, maps) {
	for (const run of runs) {
		const item = content.items[run.item], font = maps.get(item.fontName);
		if (!font || run.dir !== "ltr" || item.str.length < 2 || item.height <= 0 || item.transform[0] <= 0 || Math.abs(item.transform[1]) > item.height * .02) continue;
		const widths = [];
		let total = 0, spaces = 0;
		for (const c of item.str) {
			const width = font.get(c)?.width;
			if (c === " " && !width) {
				spaces++;
				widths.push(0);
				continue;
			}
			if (!width || width < 0 || !Number.isFinite(width)) break;
			if (c.length === 2) widths.push(width / 2);
			widths.push(width / c.length);
			total += width;
		}
		if (widths.length !== item.str.length || !total) continue;
		const gap = spaces ? (item.width * 1e3 / item.height - total) / spaces : 0;
		if (spaces && !(gap > 0 && gap < 2e3)) continue;
		total += gap * spaces;
		let x = 0;
		run.advances = widths.slice(0, -1).map((w) => (x += w || gap) / total);
	}
}
function scan(ops, view) {
	const stack = [];
	let matrix = [
		1,
		0,
		0,
		1,
		0,
		0
	];
	const [x, y, r, t] = view;
	for (let i = 0; i < ops.fnArray.length; i++) {
		const op = ops.fnArray[i], args = ops.argsArray[i];
		if (op === 10 || op === 74) stack.push(matrix);
		if (op === 11 || op === 75) {
			matrix = stack.pop() ?? [
				1,
				0,
				0,
				1,
				0,
				0
			];
			continue;
		}
		const [a, b, c, d, e, f] = matrix;
		if (op === 12 || op === 74 && args[0]) {
			const [u, v, w, z, l, k] = op === 12 ? args : args[0];
			matrix = [
				a * u + c * v,
				b * u + d * v,
				a * w + c * z,
				b * w + d * z,
				a * l + c * k + e,
				b * l + d * k + f
			];
		} else if (op === 85 || op === 86 || op === 83) {
			const width = Math.min(r, e + Math.max(0, a) + Math.max(0, c)) - Math.max(x, e + Math.min(0, a) + Math.min(0, c));
			const height = Math.min(t, f + Math.max(0, b) + Math.max(0, d)) - Math.max(y, f + Math.min(0, b) + Math.min(0, d));
			if (width > (r - x) * .8 && height > (t - y) * .8 && Math.abs(a * d - b * c) > .7 * (r - x) * (t - y)) return true;
		}
	}
	return false;
}
async function checkGlyphs(page, content, runs, text, measure) {
	const fonts = candidates(content, runs);
	const margin = text.length <= 512 && !!text.trim() && runs.length > 0 && runs.every((r) => r.box[3] < .09 || r.box[1] > .91 || !text.slice(r.start, r.end).trim());
	if (!fonts.size && !margin && !measure) return {
		text,
		suspect: false,
		scan: false
	};
	for (const list of fonts.values()) for (const run of list) run.unreliable = true;
	try {
		const ops = await page.getOperatorList({ annotationMode: 0 });
		if (margin && scan(ops, page.view)) return {
			text,
			suspect: false,
			scan: true
		};
		const maps = charMap(ops, fonts, measure);
		if (measure) measureRuns(runs, content, maps);
		if (fonts.size && fonts.size <= 8) {
			const output = text.split("");
			for (const [font, list] of fonts) {
				const map = maps.get(font);
				if (!map) continue;
				const signs = /* @__PURE__ */ new Set();
				for (const run of list) {
					const g = map.get(text[run.start]);
					if (g?.isInFont && !g.accent) signs.add(g.fontChar);
				}
				const path = await outlines(page, font, signs);
				for (const run of list) {
					const item = content.items[run.item], g = map.get(item.str);
					const shape = g?.isInFont && !g.accent && path(g.fontChar);
					const sign = shape && printedSign(shape);
					if (!sign) continue;
					run.original = item.str;
					item.str = output[run.start] = sign;
				}
			}
			text = output.join("");
		}
	} catch (unavailableOutline) {
		text = content.items.map((i) => "str" in i ? i.str + (i.hasEOL ? "\n" : "") : "").join("");
		return {
			text,
			suspect: true,
			scan: false
		};
	}
	return {
		text,
		suspect: !!fonts.size,
		scan: false
	};
}

const pdfOptions = {
	enableXfa: false,
	useWorkerFetch: false,
	maxImageSize: 16e6,
	canvasMaxAreaInBytes: 16e6,
	cMapPacked: true,
	stopAtErrors: true,
	useSystemFonts: false,
	disableAutoFetch: true,
	disableStream: true
};
function checkPdfVersion(library, assets) {
	if (library !== "6.3.289" || assets !== "cmaps-fonts-wasm-f12ee329a6bace00") throw new Error("Incompatible PDF.js runtime or offline assets");
}
function truncate(text, max) {
	if (text.length <= max) return text;
	return text.slice(0, boundary(text, max) ? max : max - 1);
}
var CopyRestrictedError = class extends Error {};
var PageLimitError = class extends Error {};
async function checkPdf(doc, copyPermission) {
	if (doc.numPages > 5e3) throw new PageLimitError(`PDF_PAGE_LIMIT: maximum ${require_model.MAX_PAGES} pages`);
	if (doc.numPages < 1) throw new Error("Invalid page count");
	const permissions = await doc.getPermissions();
	if (permissions && !permissions.has(copyPermission)) throw new CopyRestrictedError("PDF copying is restricted");
}
async function pdfInfo(doc) {
	const labels = await doc.getPageLabels().catch((_missingLabels) => null);
	const outline = [];
	let left = 4096;
	async function visit(entries, depth, parent) {
		if (depth > 32) return;
		for (const entry of entries) {
			if (--left < 0) break;
			let id = parent;
			try {
				const ref = (typeof entry.dest === "string" ? await doc.getDestination(entry.dest) : entry.dest)?.[0];
				if (ref !== void 0 && ref !== null) {
					const first = (typeof ref === "number" ? ref : await doc.getPageIndex(ref)) + 1;
					if (Number.isInteger(first) && first > 0 && first <= doc.numPages && entry.title.trim()) {
						id = `b${outline.length}`;
						outline.push({
							id,
							parent,
							title: truncate(entry.title, 512),
							first,
							inferred: false
						});
					}
				}
			} catch (invalidDestination) {}
			await visit(entry.items, depth + 1, id);
		}
	}
	await visit(await doc.getOutline().catch((_missingOutline) => []) ?? [], 0);
	return require_model.PdfInfoSchema.parse({
		pageCount: doc.numPages,
		labels: labels?.length === doc.numPages ? labels.map((s) => truncate(s, 128)) : null,
		outline
	});
}
const clamp = (n) => Math.min(1, Math.max(0, n));
function runBox(item, style, [l, b, r, t]) {
	const [a, d, , , x, y] = item.transform;
	const angle = Math.atan2(d, a) - (style?.vertical ? Math.PI / 2 : 0);
	const cos = Math.cos(angle), sin = Math.sin(angle);
	const w = Math.abs(style?.vertical ? item.height : item.width);
	const h = Math.abs(style?.vertical ? item.width : item.height) || Math.hypot(a, d);
	const ascend = (style?.ascent || .85) * h, descend = (style?.descent || -.2) * h;
	const us = [], vs = [];
	for (const dx of [0, w || h * .1]) for (const dy of [descend, ascend]) {
		us.push(clamp((x + cos * dx - sin * dy - l) / (r - l)));
		vs.push(clamp((t - y - sin * dx - cos * dy) / (t - b)));
	}
	const box = [
		Math.min(...us),
		Math.min(...vs),
		Math.max(...us),
		Math.max(...vs)
	];
	return box[0] < box[2] && box[1] < box[3] ? box : null;
}
async function projectPage(page, signal, measure = false) {
	const view = page.view;
	const reader = page.streamTextContent({
		disableNormalization: true,
		includeMarkedContent: false
	}).getReader();
	const content = {
		items: [],
		styles: Object.create(null),
		lang: null
	};
	const runs = [];
	let text = "", suspect = false;
	const cancel = () => {
		reader.cancel(/* @__PURE__ */ new Error("Page no longer needed")).catch((_streamAlreadyClosed) => void 0);
	};
	signal?.addEventListener("abort", cancel, { once: true });
	try {
		while (true) {
			signal?.throwIfAborted();
			const { done, value } = await reader.read();
			if (done) break;
			Object.assign(content.styles, value.styles);
			content.lang ??= value.lang;
			for (const item of value.items) {
				if (!("str" in item)) continue;
				if (content.items.length >= 16384 || text.length + item.str.length + Number(item.hasEOL) > 262144) throw new Error("Page text budget exceeded");
				const start = text.length, index = content.items.push(item) - 1;
				text += item.str;
				if (item.str.length) {
					const box = runBox(item, content.styles[item.fontName], view);
					if (box) {
						const previous = runs.at(-1);
						if (previous && (previous.box[1] - box[1] > .08 || box[0] - previous.box[2] > .2)) suspect = true;
						const unreliable = /[\p{Co}\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(item.str);
						if (unreliable) suspect = true;
						runs.push({
							start,
							end: text.length,
							item: index,
							box,
							dir: item.dir,
							eol: item.hasEOL,
							...unreliable && { unreliable: true }
						});
					} else suspect = true;
				}
				if (item.hasEOL) text += "\n";
			}
		}
		signal?.throwIfAborted();
	} catch (error) {
		cancel();
		throw error;
	} finally {
		signal?.removeEventListener("abort", cancel);
	}
	const audit = await checkGlyphs(page, content, runs, text, measure);
	signal?.throwIfAborted();
	text = audit.text;
	suspect ||= audit.suspect || text.trim().length < 12 || /[\u0000\uFFFD\p{Co}]/u.test(text) || !text.isWellFormed();
	return {
		shard: require_model.PageShardSchema.parse({
			page: page.pageNumber,
			view,
			userUnit: page.userUnit,
			rotate: page.rotate,
			text,
			textHash: textHash(text),
			runs,
			quality: !text.trim() || audit.scan ? "no-text" : suspect ? "suspect" : "text"
		}),
		content
	};
}

function asError(error) {
	return error instanceof Error ? error : new Error(String(error));
}
function useSelectionEmitter(callback) {
	const last = (0, react.useRef)(void 0);
	return (selection) => {
		const key = selection && JSON.stringify(selection);
		if (last.current === key) return;
		last.current = key;
		if (selection) callback?.(selection);
	};
}
function destination({ edition, target }) {
	if (!target) return;
	if ("anchor" in target) {
		const a = target.anchor;
		if (!sameRevision(a, edition) || a.projectionId !== edition.projectionId && !canUpgradeSigns(a, edition)) return;
		const p = a.parts[0];
		return {
			unit: p.kind === "page" ? p.page : p.unit,
			anchor: a,
			yFraction: 0
		};
	}
	if ("place" in target) return sameRevision(target.place, edition) ? target.place : void 0;
	return target;
}
function useRows(props, count, estimate, max, overscan, target, fraction, toUnit, zoom, rotation, identity, locateOffset) {
	const scroller = (0, react.useRef)(null);
	const heights = (0, react.useMemo)(() => new Heights(count, estimate), [
		count,
		estimate,
		identity
	]);
	const latest = (0, react.useRef)({
		props,
		toUnit,
		zoom,
		rotation,
		locateOffset
	});
	latest.current = {
		props,
		toUnit,
		zoom,
		rotation,
		locateOffset
	};
	const [viewport, setViewport] = (0, react.useState)({
		y: 0,
		width: 0,
		height: 0
	});
	const [pin, setPin] = (0, react.useState)();
	const timer = (0, react.useRef)(void 0);
	const wasScrolled = (0, react.useRef)(false);
	const sync = (0, react.useCallback)(() => {
		const node = scroller.current;
		setViewport({
			y: node.scrollTop,
			width: node.clientWidth,
			height: node.clientHeight
		});
	}, []);
	const save = (0, react.useCallback)(() => {
		clearTimeout(timer.current);
		if (!wasScrolled.current) return;
		wasScrolled.current = false;
		const { props, toUnit, zoom, rotation, locateOffset } = latest.current;
		const { documentId, revision, rendition } = props.edition;
		const node = scroller.current;
		const y = node?.scrollTop ?? 0;
		const index = heights.at(y + (props.edition.layout === "fixed" ? Math.min(64, (node?.clientHeight ?? 0) / 4) : 0));
		const yFraction = Math.max(0, Math.min(1, (y - heights.top(index)) / heights.height(index)));
		const offset = node ? locateOffset?.(node, index) : void 0;
		props.onPlace?.({
			documentId,
			revision,
			rendition,
			unit: toUnit(index),
			offset,
			yFraction,
			zoom,
			rotation,
			updatedAt: Date.now()
		});
	}, [heights]);
	(0, react.useLayoutEffect)(() => {
		const node = scroller.current;
		const observer = new ResizeObserver(sync);
		observer.observe(node);
		sync();
		const hide = () => {
			if (document.hidden) save();
		};
		document.addEventListener("visibilitychange", hide);
		return () => {
			observer.disconnect();
			document.removeEventListener("visibilitychange", hide);
			save();
		};
	}, [sync, save]);
	const move = (0, react.useCallback)((index, yFraction) => {
		if (!Number.isInteger(index) || index < 0 || index >= count || !Number.isFinite(yFraction)) return;
		scroller.current.scrollTop = heights.top(index) + heights.height(index) * yFraction;
		sync();
	}, [
		count,
		heights,
		sync
	]);
	(0, react.useLayoutEffect)(() => {
		if (props.target && target < 0) {
			latest.current.props.onError?.(/* @__PURE__ */ new Error("Invalid or stale destination"));
			return;
		}
		setPin(void 0);
		if (target >= 0) move(target, fraction);
	}, [props.target?.revision, move]);
	const measure = (0, react.useCallback)((index, height) => {
		const node = scroller.current;
		if (!node || !height) return;
		const i = heights.at(node.scrollTop);
		const fraction = (node.scrollTop - heights.top(i)) / heights.height(i);
		if (!heights.set(index, height)) return;
		if (index <= i) node.scrollTop = heights.top(i) + fraction * heights.height(i);
		sync();
	}, [heights, sync]);
	const first = heights.at(viewport.y), last = heights.at(viewport.y + viewport.height);
	const current = heights.at(viewport.y + Math.min(64, viewport.height / 4));
	(0, react.useEffect)(() => {
		latest.current.props.onVisible?.(latest.current.toUnit(current));
	}, [current]);
	const start = Math.max(0, first - Math.min(overscan, Math.max(0, max - (last - first + 1))));
	const end = Math.min(count, last + overscan + 1, start + max);
	const rows = Array.from({ length: end - start }, (_, i) => start + i);
	if (pin !== void 0 && !rows.includes(pin)) {
		if (pin < start) rows.unshift(pin);
		else rows.push(pin);
	}
	function scroll() {
		sync();
		wasScrolled.current = true;
		clearTimeout(timer.current);
		timer.current = setTimeout(save, 750);
	}
	function key(event) {
		if (props.onFind && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
			event.preventDefault();
			event.stopPropagation();
			props.onFind();
		}
	}
	return {
		scroller,
		heights,
		rows,
		first,
		last,
		current,
		width: viewport.width,
		height: viewport.height,
		measure,
		sync,
		move,
		scroll,
		key,
		setPin
	};
}

function textBounds(shard) {
	if (!shard.runs.length || shard.quality === "no-text") return;
	let l = 1, t = 1, r = 0, b = 0;
	for (const { box } of shard.runs) {
		l = Math.min(l, box[0]);
		t = Math.min(t, box[1]);
		r = Math.max(r, box[2]);
		b = Math.max(b, box[3]);
	}
	return [
		l,
		t,
		r,
		b
	];
}
function boxStyle([x, y, right, bottom]) {
	return {
		left: `${x * 100}%`,
		top: `${y * 100}%`,
		width: `${(right - x) * 100}%`,
		height: `${(bottom - y) * 100}%`
	};
}
function capture(range, surfaces, labels) {
	const parts = [];
	for (const [page, { root, shard, rotation }] of [...surfaces].sort(([a], [b]) => a - b)) {
		if (!range.intersectsNode(root)) continue;
		const bounds = root.getBoundingClientRect();
		let start = -1, end = 0, boxes = [];
		function finish() {
			if (start >= 0 && start < end && boxes.length) parts.push(pagePart(shard, {
				start,
				end
			}, boxes, labels?.[page - 1]));
			start = -1;
			boxes = [];
		}
		const runs = new Map(shard.runs.map((run) => [run.item, run]));
		for (const node of root.querySelectorAll("[data-run]")) {
			const text = node.firstChild;
			if (!(text instanceof Text) || !range.intersectsNode(text)) continue;
			const run = runs.get(Number(node.dataset.run));
			const a = range.startContainer === text ? range.startOffset : 0;
			const b = range.endContainer === text ? range.endOffset : text.length;
			if (a >= b || !text.data.slice(a, b).trim()) continue;
			const fragment = new Range();
			fragment.setStart(text, a);
			fragment.setEnd(text, b);
			const rect = fragment.getBoundingClientRect();
			const box = rotateBox([
				clamp((rect.left - bounds.left) / bounds.width),
				clamp((rect.top - bounds.top) / bounds.height),
				clamp((rect.right - bounds.left) / bounds.width),
				clamp((rect.bottom - bounds.top) / bounds.height)
			], -rotation);
			const prev = boxes.at(-1);
			if (prev && (box[1] < prev[1] - .05 || box[0] - prev[2] > .12 || prev[0] - box[2] > .12)) finish();
			if (start < 0) start = run.start + a;
			end = run.start + b;
			boxes.push(box);
		}
		finish();
	}
	return parts;
}
function Region({ submit }) {
	const [box, setBox] = (0, react.useState)();
	const origin = (0, react.useRef)(void 0);
	function point(e) {
		const r = e.currentTarget.getBoundingClientRect();
		return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
	}
	function drag(e) {
		if (!origin.current) return;
		const [x, y] = origin.current, [u, v] = point(e);
		const rect = [
			Math.min(x, u),
			Math.min(y, v),
			Math.max(x, u),
			Math.max(y, v)
		];
		setBox(rect);
		return rect;
	}
	function adjust(e) {
		const rect = box ?? [
			.2,
			.2,
			.8,
			.8
		];
		if (e.key === "Enter") {
			submit(rect);
			return;
		}
		if (e.key === "Escape") {
			setBox(void 0);
			return;
		}
		if (!e.key.startsWith("Arrow")) return;
		e.preventDefault();
		const dx = (Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")) * .005;
		const dy = (Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")) * .005;
		const [a, b, c, d] = rect;
		const x = e.shiftKey ? 0 : Math.max(-a, Math.min(dx, 1 - c));
		const y = e.shiftKey ? 0 : Math.max(-b, Math.min(dy, 1 - d));
		setBox([
			a + x,
			b + y,
			e.shiftKey ? Math.max(a + .01, clamp(c + dx)) : c + x,
			e.shiftKey ? Math.max(b + .01, clamp(d + dy)) : d + y
		]);
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		tabIndex: 0,
		className: "cr-region",
		role: "group",
		"aria-label": "Select area",
		onKeyDown: adjust,
		onFocus: () => setBox((current) => current ?? [
			.2,
			.2,
			.8,
			.8
		]),
		onPointerDown: (e) => {
			e.currentTarget.setPointerCapture(e.pointerId);
			origin.current = point(e);
			setBox(void 0);
		},
		onPointerMove: drag,
		onPointerCancel: () => {
			origin.current = void 0;
			setBox(void 0);
		},
		onPointerUp: (e) => {
			const rect = drag(e);
			origin.current = void 0;
			if (rect && rect[2] - rect[0] > .002 && rect[3] - rect[1] > .002) submit(rect);
		},
		children: box && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "cr-box",
			style: boxStyle(box)
		})
	});
}
function Page(args) {
	const { open, props, number, top, width, height, zoom, rotation, surfaces, measure, highlight, priority } = args;
	const [page, setPage] = (0, react.useState)();
	const [layout, setLayout] = (0, react.useState)();
	const [length, setLength] = (0, react.useState)();
	const measured = (0, react.useRef)(void 0);
	const [error, setError] = (0, react.useState)();
	const [generation, setGeneration] = (0, react.useState)(0);
	const evicted = (0, react.useRef)(false);
	const current = (0, react.useRef)(args);
	current.current = args;
	const root = (0, react.useRef)(null);
	const cache = (0, react.useRef)(void 0);
	const cropTask = (0, react.useRef)(void 0);
	(0, react.useEffect)(() => {
		let live = true;
		open.doc.getPage(number).then((result) => {
			if (live) setPage(result);
		}).catch((error) => {
			if (live) {
				setError(asError(error));
				current.current.props.onError?.(asError(error));
			}
		});
		return () => {
			live = false;
			cropTask.current?.abort();
		};
	}, [open, number]);
	const angle = ((page?.rotate ?? 0) + rotation) % 360;
	const size = page?.getViewport({
		scale: 1,
		rotation: angle
	});
	const trim = zoom === "fit" && layout?.text && props.trim && props.trim.right > props.trim.left ? rotateBox([
		clamp(Math.min(props.trim.left, layout.text[0] - .01)),
		0,
		clamp(Math.max(props.trim.right, layout.text[2] + .01)),
		1
	], angle) : void 0;
	const visibleX = trim ? trim[2] - trim[0] : 1, visibleY = trim ? trim[3] - trim[1] : 1;
	const requested = zoom === "fit" ? Math.max(1, width - 24) / ((size?.width ?? 612) * visibleX) : zoom * 96 / 72;
	const scale = Math.min(requested, 12e3 / Math.max(size?.width ?? 612, size?.height ?? 792));
	const [fitted, setFitted] = (0, react.useState)();
	(0, react.useEffect)(() => {
		if (!page || zoom !== "fit") {
			setFitted(void 0);
			return;
		}
		if (!fitted) {
			setFitted(scale);
			return;
		}
		if (fitted === scale) return;
		const timer = setTimeout(() => setFitted(scale), 100);
		return () => clearTimeout(timer);
	}, [
		page,
		zoom,
		fitted,
		scale
	]);
	const paintedScale = zoom === "fit" && fitted ? fitted : scale;
	const ratio = scale / paintedScale;
	const w = size ? size.width * scale : Math.max(1, width - 24), h = size ? size.height * scale : height - 12;
	const shown = w * visibleX, shownHeight = h * visibleY;
	const origin = trim ? [-w * trim[0], -h * trim[1]] : [0, 0];
	const whole = {
		position: "absolute",
		left: origin[0],
		top: origin[1],
		width: w,
		height: h
	};
	(0, react.useLayoutEffect)(() => {
		if (page && width && shownHeight > 0) measure(number - 1, shownHeight + 12);
	}, [
		page,
		number,
		width,
		shownHeight,
		measure
	]);
	(0, react.useEffect)(() => {
		if (priority === 0 && evicted.current) setGeneration((g) => g + 1);
	}, [priority]);
	(0, react.useEffect)(() => {
		if (!page || !width) return;
		const controller = new AbortController(), { signal } = controller;
		evicted.current = false;
		setError(void 0);
		const priority = current.current.priority;
		rasters.schedule(priority, signal, () => open.runtime.paint({
			doc: open.doc,
			page,
			surface: root.current,
			scale: paintedScale,
			rotation: angle,
			cache,
			signal,
			priority: () => current.current.priority,
			onPaint: () => current.current.props.onPaint?.(number),
			onText: (shard) => {
				surfaces.set(number, {
					root: root.current,
					shard,
					rotation: angle
				});
				if (measured.current !== shard) {
					measured.current = shard;
					setLength(shard.text.length);
					const text = textBounds(shard);
					setLayout(text ? {
						text,
						...current.current.props.renderPage && { columns: pageLayout(shard).columns }
					} : void 0);
				}
			},
			onTextError: () => current.current.props.onTextError?.(number),
			onEvict: () => {
				evicted.current = true;
				surfaces.delete(number);
				controller.abort();
			}
		})).catch((error) => {
			if (!signal.aborted && priority !== 0 && asError(error).message === "Raster budget exhausted") evicted.current = true;
			else if (!signal.aborted) {
				setError(asError(error));
				current.current.props.onError?.(asError(error));
			}
		});
		return () => {
			controller.abort();
			surfaces.delete(number);
		};
	}, [
		page,
		open,
		surfaces,
		number,
		paintedScale,
		angle,
		generation,
		!!width,
		priority === 3
	]);
	function region(box) {
		if (!page) return;
		cropTask.current?.abort();
		const controller = cropTask.current = new AbortController();
		const original = rotateBox(box, -angle);
		const selection = anchor(props.edition, [{
			kind: "page",
			page: number,
			boxes: [original]
		}]);
		props.onSelection?.(selection);
		if (!props.onCrop) return;
		open.runtime.crop(open.doc, page, original, controller.signal).then((result) => {
			if (!controller.signal.aborted) current.current.props.onCrop?.({
				...result,
				anchor: selection
			});
		}).catch((error) => {
			if (!controller.signal.aborted) current.current.props.onError?.(asError(error));
		});
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		"data-page": number,
		role: "group",
		"aria-label": String(number),
		className: "cr-page",
		onPointerDown: () => args.pin(number - 1),
		style: {
			top,
			width: shown,
			height: shownHeight,
			left: Math.max(12, (width - shown) / 2)
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "cr-clip",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: whole,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						ref: root,
						className: "cr-surface",
						style: ratio === 1 ? void 0 : {
							width: w / ratio,
							height: h / ratio,
							transformOrigin: "0 0",
							transform: `scale(${ratio})`
						}
					}), highlight.flatMap((part) => litBoxes(part, length)).map((box, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "cr-box",
						style: boxStyle(rotateBox(box, angle))
					}, i))]
				})
			}),
			page && props.renderPage?.({
				number,
				angle,
				width: w,
				height: h,
				origin,
				visible: shown,
				visibleHeight: shownHeight,
				...layout
			}),
			props.region && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "cr-clip",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: whole,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Region, { submit: region })
				})
			}),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				role: "alert",
				className: "cr-error",
				children: error.message
			})
		]
	});
}
function Pages({ open, props }) {
	const dest = destination(props);
	const place = dest && "zoom" in dest ? dest : void 0;
	const zoom = props.zoom ?? place?.zoom ?? "fit", rotation = props.rotation ?? place?.rotation ?? 0;
	const count = open.doc.numPages;
	const index = typeof dest?.unit === "number" && dest.unit <= count ? dest.unit - 1 : -1;
	const overview = typeof zoom === "number" && zoom < .5;
	const state = useRows(props, count, 840, overview ? 11 : 5, 1, index, dest?.yFraction ?? 0, (i) => i + 1, zoom, rotation);
	const surfaces = (0, react.useRef)(/* @__PURE__ */ new Map()).current;
	const [info, setInfo] = (0, react.useState)();
	const latest = (0, react.useRef)(props);
	latest.current = props;
	(0, react.useEffect)(() => {
		const receive = props.onRenderer;
		if (!receive) return;
		const controller = new AbortController();
		receive(async (number, box, detail, request) => {
			const signal = AbortSignal.any([request, controller.signal]);
			signal.throwIfAborted();
			if (!Number.isInteger(number) || number < 1 || number > count) throw new RangeError("Invalid page");
			const region = anchor(latest.current.edition, [{
				kind: "page",
				page: number,
				boxes: [box]
			}]);
			const page = await untilAborted(open.doc.getPage(number), signal);
			return {
				...await open.runtime.crop(open.doc, page, box, signal, detail),
				anchor: region
			};
		});
		return () => {
			controller.abort();
			receive(void 0);
		};
	}, [
		props.onRenderer,
		open,
		count
	]);
	(0, react.useEffect)(() => {
		let live = true;
		pdfInfo(open.doc).then((value) => {
			if (live) {
				setInfo(value);
				latest.current.onInfo?.(value);
			}
		}).catch((error) => {
			if (live) latest.current.onError?.(asError(error));
		});
		return () => {
			live = false;
		};
	}, [open]);
	const highlight = dest && "anchor" in dest ? dest.anchor : void 0;
	const move = state.move;
	(0, react.useEffect)(() => {
		const part = highlight?.parts[0];
		if (part?.kind !== "page" || !part.boxes[0]) return;
		let live = true;
		open.doc.getPage(part.page).then((page) => {
			if (!live) return;
			const [x, y] = rotateBox(part.boxes[0], page.rotate + rotation);
			move(part.page - 1, Math.max(0, y - .08));
			const node = state.scroller.current;
			node.scrollLeft = Math.max(0, x * node.scrollWidth - node.clientWidth / 3);
		}).catch((error) => {
			if (live) latest.current.onError?.(asError(error));
		});
		return () => {
			live = false;
		};
	}, [
		props.target?.revision,
		open,
		move
	]);
	const emit = useSelectionEmitter(props.onSelection);
	function select() {
		state.setPin(void 0);
		const s = window.getSelection();
		if (props.region || !s?.rangeCount || s.isCollapsed) return emit();
		const range = s.getRangeAt(0);
		if (!state.scroller.current?.contains(range.commonAncestorContainer)) return;
		try {
			const parts = capture(range, surfaces, info?.labels);
			if (parts.length) emit(anchor(props.edition, parts));
		} catch (error) {
			props.onError?.(asError(error));
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "cr-reader cr-pdf",
		"aria-label": props.ariaLabel ?? props.edition.title,
		role: "region",
		tabIndex: 0,
		ref: state.scroller,
		onScroll: state.scroll,
		onKeyDown: state.key,
		onKeyUp: select,
		onPointerUp: select,
		onPointerCancel: () => state.setPin(void 0),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "cr-track",
			style: { height: state.heights.top(count) + 12 },
			children: state.width > 0 && state.rows.map((i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Page, {
				number: i + 1,
				props,
				open,
				highlight: highlight?.parts.filter((p) => p.kind === "page" && p.page === i + 1) ?? [],
				priority: overview && i !== state.current ? 3 : i >= state.first && i <= state.last ? 0 : 2,
				width: Math.max(1, state.width - Math.max(0, props.gutter ?? 0)),
				height: state.heights.height(i),
				top: state.heights.top(i) + 12,
				zoom,
				rotation,
				pin: state.setPin,
				surfaces,
				measure: state.measure
			}, i))
		})
	});
}
function ActivePdf({ restore, ...props }) {
	const { source, assets, edition } = props;
	const initial = (0, react.useRef)({
		restore,
		revision: props.target?.revision
	});
	const [open, setOpen] = (0, react.useState)();
	const [error, setError] = (0, react.useState)();
	const latest = (0, react.useRef)(props);
	latest.current = props;
	const fail = (0, react.useCallback)((reason) => {
		setOpen(void 0);
		setError(asError(reason));
		latest.current.onError?.(asError(reason));
	}, []);
	(0, react.useEffect)(() => {
		setOpen(void 0);
		setError(void 0);
		if (source.rendition !== edition.rendition || source.length !== edition.bytes || edition.projectionId !== require_model.PDF_PROJECTION) {
			fail(/* @__PURE__ */ new Error("Wrong PDF rendition or projection"));
			return;
		}
		const controller = new AbortController(), { signal } = controller;
		const reject = (reason) => {
			if (!signal.aborted) {
				controller.abort();
				fail(reason);
			}
		};
		const pinned = {
			length: source.length,
			rendition: source.rendition,
			read: (offset, length, signal) => latest.current.source.read(offset, length, signal)
		};
		require.async("./client.browser-pdf.js", { deps: ["./client.workspace-reader-src-model.js","./client.shared-ids.js","./client.workspace-reader-src-search.js","./client.client-follow-ups.js","./client.client-streams.js","./client.client-topic-title.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-new-id.js","./client.workspace-lecture-engine-src-version.js","./client.workspace-lecture-engine-src-code-types.js","./client.client-ui-controls.module.css.js","./client.client-ui-glue.js","./client.client-board-board-model.js","./client.client-voice.js","./client.workspace-lecture-engine-src-player-feed.js","./client.board-page.js","./client.client-topic-icons.js","./client.client-page-places.js","./client.page.js"] }).then(async (runtime) => {
			const doc = await runtime.openBrowserPdf(pinned, signal, reject, assets);
			if (doc.numPages !== edition.pageCount) throw new Error("PDF page count changed");
			if (!signal.aborted) setOpen({
				runtime,
				doc
			});
		}).catch(reject);
		return () => controller.abort();
	}, [
		source.rendition,
		source.length,
		assets?.version,
		edition.rendition,
		edition.projectionId,
		edition.bytes,
		edition.pageCount,
		fail
	]);
	if (error) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		role: "alert",
		className: "cr-error",
		children: error.message
	});
	if (!open) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "cr-reader",
		"aria-busy": "true"
	});
	const { restore: place, revision } = initial.current;
	const target = place && revision === props.target?.revision ? {
		revision: revision ?? -1,
		place
	} : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Pages, {
		props: target ? {
			...props,
			target
		} : props,
		open
	});
}
function PdfViewer(props) {
	const [hidden, setHidden] = (0, react.useState)(false);
	const { edition, active = true } = props;
	const key = `${edition.documentId}:${edition.revision}:${edition.rendition}`;
	const last = (0, react.useRef)(void 0);
	(0, react.useEffect)(() => {
		let timer;
		const visibility = () => {
			clearTimeout(timer);
			if (document.hidden) timer = setTimeout(() => setHidden(true), 3e4);
			else setHidden(false);
		};
		visibility();
		document.addEventListener("visibilitychange", visibility);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("visibilitychange", visibility);
		};
	}, []);
	if (!active || hidden) return null;
	const revision = props.target?.revision;
	const restore = last.current?.key === key && last.current.revision === revision ? last.current.place : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivePdf, {
		...props,
		restore,
		onPlace: (place) => {
			last.current = {
				key,
				revision,
				place
			};
			props.onPlace?.(place);
		}
	}, key);
}

function markup(block, renderMath, highlights) {
	function leaf(start, end, value, atomic = false) {
		const match = highlights.find((s) => s.start < end && s.end > start);
		if (match) {
			if (atomic || typeof value !== "string") value = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("mark", { children: value });
			else {
				const a = Math.max(match.start - start, 0), b = Math.min(end, match.end) - start;
				value = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					value.slice(0, a),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("mark", { children: value.slice(a, b) }),
					value.slice(b)
				] });
			}
		}
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"data-start": start,
			"data-end": end,
			"data-atom": atomic || void 0,
			children: value
		}, start);
	}
	function node(n, depth) {
		const start = n.position.start.offset - block.absoluteStart;
		const end = n.position.end.offset - block.absoluteStart;
		const raw = block.text.slice(start, end);
		const literal = () => leaf(start, end, raw);
		if (depth > 48) return literal();
		const children = () => "children" in n ? n.children.map((child) => node(child, depth + 1)) : null;
		switch (n.type) {
			case "heading": return (0, react.createElement)(`h${n.depth}`, { key: start }, children());
			case "paragraph": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: children() }, start);
			case "strong": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: children() }, start);
			case "emphasis": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("em", { children: children() }, start);
			case "delete": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("del", { children: children() }, start);
			case "blockquote": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("blockquote", { children: children() }, start);
			case "list": return n.ordered ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ol", {
				start: n.start ?? 1,
				children: children()
			}, start) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: children() }, start);
			case "listItem": return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [n.checked != null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "checkbox",
				disabled: true,
				checked: n.checked
			}), children()] }, start);
			case "table": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("table", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: children() }) }, start);
			case "tableRow": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: children() }, start);
			case "tableCell": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: children() }, start);
			case "thematicBreak": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("hr", {}, start);
			case "break": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}, start);
			case "link":
			case "linkReference":
			case "footnoteDefinition": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: children() }, start);
			case "image":
			case "imageReference": {
				const at = raw.indexOf(n.alt ?? "", 2);
				return n.alt && at === 2 ? leaf(start + at, start + at + n.alt.length, n.alt) : null;
			}
			case "definition": return null;
			case "inlineMath":
			case "math": {
				const display = n.type === "math";
				let value = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: n.value });
				if (renderMath && n.value.length <= 4096) try {
					value = renderMath(n.value, display);
				} catch (invalidMath) {}
				return leaf(start, end, value, true);
			}
			case "inlineCode":
			case "code": {
				const skip = n.type === "inlineCode" ? /^`+/u.exec(raw)?.[0].length ?? 0 : /^(?:`{3,}|~{3,})[^\r\n]*(?:\r\n?|\n)/u.exec(raw)?.[0].length ?? 0;
				const at = raw.indexOf(n.value, skip);
				const content = at < 0 ? literal() : leaf(start + at, start + at + n.value.length, n.value);
				return n.type === "code" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: content }) }, start) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: content }, start);
			}
			case "text": {
				if (raw === n.value) return literal();
				const leaves = [];
				let cursor = 0, decoded = "";
				for (const m of raw.matchAll(/\\[!-/:-@[-`{-~]|&(?:#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/giu)) {
					const value = decodeString(m[0]);
					if (m.index > cursor) leaves.push(leaf(start + cursor, start + m.index, raw.slice(cursor, m.index)));
					leaves.push(leaf(start + m.index, start + m.index + m[0].length, value, true));
					decoded += raw.slice(cursor, m.index) + value;
					cursor = m.index + m[0].length;
				}
				if (decoded + raw.slice(cursor) !== n.value) return literal();
				if (cursor < raw.length) leaves.push(leaf(start + cursor, end, raw.slice(cursor)));
				return leaves;
			}
			default: return literal();
		}
	}
	return block.node ? node(block.node, 0) : leaf(0, block.text.length, block.text);
}
const Row = (0, react.memo)(function Row({ book, index, top, measure, renderMath, highlight, pin }) {
	const el = (0, react.useRef)(null);
	const block = (0, react.useMemo)(() => book.block(index), [book, index]);
	const content = (0, react.useMemo)(() => markup(block, renderMath, highlight?.parts.flatMap((p) => p.kind === "flow" && p.unit === block.unit ? [p.quote] : []) ?? []), [
		block,
		renderMath,
		highlight
	]);
	(0, react.useLayoutEffect)(() => {
		const row = el.current;
		const observer = new ResizeObserver(() => measure(index, row.getBoundingClientRect().height));
		observer.observe(row);
		measure(index, row.getBoundingClientRect().height);
		return () => observer.disconnect();
	}, [index, measure]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: el,
		"data-row": index,
		"data-unit": block.unit,
		"data-line": block.line,
		style: { top },
		onPointerDown: () => pin(index),
		className: block.node ? "cr-block" : "cr-line",
		children: content
	});
});
function select(root, range, book) {
	const parts = [];
	function offset(leaf, end) {
		const node = end ? range.endContainer : range.startContainer;
		if (leaf.dataset.atom || !leaf.contains(node)) return Number(end ? leaf.dataset.end : leaf.dataset.start);
		const prefix = new Range();
		prefix.selectNodeContents(leaf);
		prefix.setEnd(node, end ? range.endOffset : range.startOffset);
		return Number(leaf.dataset.start) + prefix.toString().length;
	}
	let prior;
	for (const row of root.querySelectorAll("[data-row]")) {
		if (!range.intersectsNode(row)) continue;
		const i = Number(row.dataset.row);
		if (prior !== void 0 && prior + 1 !== i) throw new Error("Selection exceeds visible window");
		prior = i;
		const block = book.block(i);
		const spans = [];
		for (const leaf of row.querySelectorAll("[data-start]")) {
			if (!range.intersectsNode(leaf)) continue;
			const start = offset(leaf, false), end = offset(leaf, true);
			if (start >= end) continue;
			spans.push({
				start,
				end
			});
		}
		const part = flowSelection(block, spans);
		if (part) parts.push(part);
	}
	return parts;
}
function caretAt(leaf, local) {
	if (leaf.dataset.atom) return leaf.getBoundingClientRect();
	const walker = document.createTreeWalker(leaf, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const length = node.textContent.length;
		if (local > length) {
			local -= length;
			continue;
		}
		const range = new Range();
		range.setStart(node, local);
		range.collapse(true);
		return range.getClientRects()[0] ?? leaf.getBoundingClientRect();
	}
	return leaf.getBoundingClientRect();
}
function visibleOffset(root, index) {
	const top = root.getBoundingClientRect().top;
	for (const leaf of root.querySelectorAll(`[data-row="${index}"] [data-start]`)) {
		if (leaf.getBoundingClientRect().bottom <= top) continue;
		const start = Number(leaf.dataset.start);
		if (leaf.dataset.atom || leaf.getBoundingClientRect().top >= top) return start;
		const text = leaf.textContent;
		let lo = 0, hi = Math.max(0, text.length - 1);
		while (lo < hi) {
			const mid = lo + hi >>> 1;
			if (caretAt(leaf, mid).bottom > top) hi = mid;
			else lo = mid + 1;
		}
		return start + (boundary(text, lo) ? lo : lo - 1);
	}
}
function FlowViewer(props) {
	const { book } = props;
	const dest = destination(props);
	const index = typeof dest?.unit === "string" ? book.index(dest.unit) : -1;
	const highlight = dest && "anchor" in dest ? dest.anchor : void 0;
	const text = book.format === "text" || book.fallback;
	const state = useRows(props, book.length, text ? 24 : 60, text ? 300 : 100, text ? 10 : 4, index, dest?.yFraction ?? 0, (i) => book.unit(i), "fit", 0, book, visibleOffset);
	const emit = useSelectionEmitter(props.onSelection);
	function capture() {
		state.setPin(void 0);
		const selection = window.getSelection(), root = state.scroller.current;
		if (!root || selection?.isCollapsed || !selection?.rangeCount) return emit();
		const range = selection.getRangeAt(0);
		if (!root.contains(range.commonAncestorContainer)) return;
		try {
			const parts = select(root, range, book);
			if (parts.length) emit(anchor(props.edition, parts));
		} catch (error) {
			props.onError?.(asError(error));
		}
	}
	const revealed = (0, react.useRef)(void 0);
	(0, react.useLayoutEffect)(() => {
		const root = state.scroller.current;
		if (props.target?.revision === revealed.current) return;
		if (!highlight && dest && "offset" in dest && dest.offset !== void 0) {
			for (const leaf of root.querySelectorAll(`[data-row="${index}"] [data-start]`)) {
				const start = Number(leaf.dataset.start);
				if (start > dest.offset || Number(leaf.dataset.end) <= dest.offset) continue;
				root.scrollTop += caretAt(leaf, dest.offset - start).top - root.getBoundingClientRect().top;
				revealed.current = props.target?.revision;
				break;
			}
			return;
		}
		if (!highlight) return;
		const mark = root.querySelector("mark");
		if (!mark) return;
		const delta = mark.getBoundingClientRect().top - root.getBoundingClientRect().top;
		if (delta > root.clientHeight * .8 || delta < 0) root.scrollTop += delta - root.clientHeight / 3;
		revealed.current = props.target?.revision;
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: state.scroller,
		className: "cr-reader cr-flow",
		tabIndex: 0,
		role: "region",
		"aria-label": props.ariaLabel ?? props.edition.title,
		onScroll: state.scroll,
		onKeyDown: state.key,
		onPointerUp: capture,
		onKeyUp: capture,
		onPointerCancel: () => state.setPin(void 0),
		children: [book.fallback && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "status",
			className: "cr-warning",
			children: "Markdown size limit · source view"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "cr-track",
			style: { height: state.heights.top(book.length) },
			children: state.rows.map((i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
				book,
				index: i,
				top: state.heights.top(i),
				highlight,
				renderMath: props.renderMath,
				measure: state.measure,
				pin: state.setPin
			}, i))
		})]
	});
}

var page_module_css_default = {
	"actions": "Yh8U3W_actions",
	"area": "Yh8U3W_area",
	"body": "Yh8U3W_body",
	"book": "Yh8U3W_book",
	"bookOpen": "Yh8U3W_bookOpen",
	"column": "Yh8U3W_column",
	"contents": "Yh8U3W_contents",
	"error": "Yh8U3W_error",
	"excerpt": "Yh8U3W_excerpt",
	"field": "Yh8U3W_field",
	"frame": "Yh8U3W_frame",
	"grow": "Yh8U3W_grow",
	"header": "Yh8U3W_header",
	"hint": "Yh8U3W_hint",
	"jump": "Yh8U3W_jump",
	"library": "Yh8U3W_library",
	"libraryBar": "Yh8U3W_libraryBar",
	"link": "Yh8U3W_link",
	"loading": "Yh8U3W_loading",
	"menu": "Yh8U3W_menu",
	"menuLabel": "Yh8U3W_menuLabel",
	"more": "Yh8U3W_more",
	"muted": "Yh8U3W_muted",
	"note": "Yh8U3W_note",
	"paper": "Yh8U3W_paper",
	"preview": "Yh8U3W_preview",
	"quote": "Yh8U3W_quote",
	"rail": "Yh8U3W_rail",
	"reader": "Yh8U3W_reader",
	"row": "Yh8U3W_row",
	"runLine": "Yh8U3W_runLine",
	"search": "Yh8U3W_search",
	"selection": "Yh8U3W_selection",
	"selectionBar": "Yh8U3W_selectionBar",
	"status": "Yh8U3W_status",
	"symbol": "Yh8U3W_symbol",
	"target": "Yh8U3W_target",
	"title": "Yh8U3W_title",
	"tools": "Yh8U3W_tools",
	"topic": "Yh8U3W_topic",
	"topicGo": "Yh8U3W_topicGo",
	"topicMenu": "Yh8U3W_topicMenu",
	"upload": "Yh8U3W_upload",
	"viewer": "Yh8U3W_viewer",
	"zoom": "Yh8U3W_zoom"
};

function CloseIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4l8 8m0-8-8 8" }) });
}
function DeleteIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2 4h12M6 4V2.3h4V4M3.5 4l.6 9.2a1 1 0 0 0 1 .9h5.8a1 1 0 0 0 1-.9l.6-9.2M6.6 6.6v5m2.8-5v5" }) });
}
function DocumentIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9.3 1.6H4A1.4 1.4 0 0 0 2.6 3v10A1.4 1.4 0 0 0 4 14.4h8a1.4 1.4 0 0 0 1.4-1.4V5.7zM9 2v4h4M5.5 8.5h5m-5 2.7h3.3" }) });
}
function AreaIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M1.8 5V2h3m6 0h3v3m0 6v3h-3m-6 0h-3v-3M1.8 8H2m12 0h.2M8 2h.2M8 14h.2" }) });
}
function HighlightIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m3.3 9.3 4 3.9 7-7L10.4 2l-7.1 7.3Zm1 1.1-2 2V14H4l2-2M8.8 14h5" }) });
}
function NoteIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9 2H3.8A1.8 1.8 0 0 0 2 3.8v8.4A1.8 1.8 0 0 0 3.8 14h8.4a1.8 1.8 0 0 0 1.8-1.8V8m-1.5-6.6L6 8l-.6 2.7 2.6-.8 6.5-6.5z" }) });
}
function QuoteIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2 4h4.5v4.5c0 2.6-1.3 3.6-3.4 4.1M2 4v4.5h4M9.5 4H14v4.5c0 2.6-1.3 3.6-3.4 4.1M9.5 4v4.5h4" }) });
}
function CodeIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5.5 4 1.8 8l3.7 4m5-8 3.7 4-3.7 4M9.2 2.8 6.8 13.2" }) });
}
function ChatIcon() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.5 4.2c0-1 .8-1.7 1.7-1.7h7.6c1 0 1.7.8 1.7 1.7v5c0 1-.8 1.7-1.7 1.7H7l-3 2.6v-2.6h0c-.9 0-1.5-.7-1.5-1.7z" }) });
}
const more = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
	strokeWidth: "2.4",
	d: "M3 8h.01M8 8h.01M13 8h.01"
}) });
const outline = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.3 3.5h.4M2.3 8h.4m-.4 4.5h.4M6 3.5h8M6 8h8m-8 4.5h8" }) });
const fit = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M1.5 3v10m13-10v10M4 8h8m-6-2.3L3.7 8 6 10.3m4-4.6L12.3 8 10 10.3" }) });
const minus = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 8h10" }) });
const rotate = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13.5 6A5.8 5.8 0 1 0 13 11M13.5 2.5V6H10" }) });
function menuKeys(event) {
	const move = {
		ArrowDown: (i, n) => (i + 1) % n,
		ArrowUp: (i, n) => (i - 1 + n) % n,
		Home: () => 0,
		End: (_i, n) => n - 1
	}[event.key];
	if (!move) return;
	event.preventDefault();
	const rows = [...event.currentTarget.querySelectorAll("button")].filter((b) => b.offsetWidth);
	if (rows.length) rows[move(rows.indexOf(event.target), rows.length)]?.focus();
}
function Actions({ label, items, portal, target }) {
	const id = (0, react.useId)();
	const trigger = (0, react.useRef)(null);
	const [open, setOpen] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
		label,
		portal,
		side: target ? "top" : "bottom",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			ref: trigger,
			size: "sm",
			className: target ? page_module_css_default.target : page_module_css_default.more,
			popoverTarget: id,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			"aria-label": label,
			"data-citer-more": target ? void 0 : "",
			children: target ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: target }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ChevronDownIcon, {})] }) : more
		})
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		id,
		role: "menu",
		className: page_module_css_default.menu,
		popover: "auto",
		"aria-label": label,
		onBeforeToggle: (event) => {
			if (event.newState !== "open" || !trigger.current) return;
			const rect = trigger.current.getBoundingClientRect(), style = event.currentTarget.style;
			if (target) {
				style.left = `${rect.left}px`;
				style.bottom = `${window.innerHeight - rect.top + 4}px`;
			} else {
				style.right = `${window.innerWidth - rect.right}px`;
				style.top = `${rect.bottom + 4}px`;
			}
		},
		onToggle: (event) => {
			setOpen(event.newState === "open");
			if (event.newState === "open") [...event.currentTarget.querySelectorAll("button")].find((b) => b.offsetWidth)?.focus();
		},
		onKeyDown: menuKeys,
		children: items.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			role: target ? "menuitemradio" : item.selected === void 0 ? "menuitem" : "menuitemcheckbox",
			"aria-checked": item.selected,
			onClick: (e) => {
				e.currentTarget.parentElement?.hidePopover();
				item.action();
			},
			children: [
				item.icon,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: page_module_css_default.menuLabel,
					children: item.label
				}),
				item.selected && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.CheckIcon, {})
			]
		}, item.label))
	})] });
}
function TopicLink({ t, portal, link, compact }) {
	const id = (0, react.useId)();
	const trigger = (0, react.useRef)(null);
	const [open, setOpen] = (0, react.useState)(false);
	const label = link.topicId ? t("topicGo", { title: link.title }) : t("topicNew");
	const pick = (event, action) => {
		event.currentTarget.closest("[popover]")?.hidePopover();
		action();
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: trigger,
		className: page_module_css_default.topic,
		role: "group",
		"aria-label": t("topicChange"),
		"data-citer-topic-link": "",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
				label,
				portal,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
					size: "sm",
					className: page_module_css_default.topicGo,
					"aria-label": label,
					"data-compact": compact ? "" : void 0,
					...link.topicId ? { onClick: link.go } : { popoverTarget: id },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatIcon, {}), !compact && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: link.title })]
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
				label: t("topicChange"),
				portal,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					className: page_module_css_default.topicMenu,
					popoverTarget: id,
					"aria-haspopup": "menu",
					"aria-expanded": open,
					"aria-label": t("topicChange"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ChevronDownIcon, {})
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				id,
				role: "menu",
				className: page_module_css_default.menu,
				popover: "auto",
				"aria-label": t("topicChange"),
				onBeforeToggle: (event) => {
					if (event.newState !== "open" || !trigger.current) return;
					const rect = trigger.current.getBoundingClientRect(), style = event.currentTarget.style;
					style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 268))}px`;
					style.top = `${rect.bottom + 4}px`;
				},
				onToggle: (event) => {
					setOpen(event.newState === "open");
					if (event.newState === "open") event.currentTarget.querySelector("button[aria-checked=true], button")?.focus();
				},
				onKeyDown: menuKeys,
				children: [link.choices.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					role: "menuitemradio",
					"aria-checked": row.topicId === link.topicId,
					onClick: (event) => pick(event, () => link.choose(row.topicId)),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatIcon, {}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: page_module_css_default.menuLabel,
							children: row.title
						}),
						row.topicId === link.topicId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.CheckIcon, {})
					]
				}, row.topicId)), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					role: "menuitemradio",
					"aria-checked": !link.topicId,
					onClick: (event) => pick(event, () => link.choose("new")),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: page_module_css_default.menuLabel,
							children: t("fresh")
						}),
						!link.topicId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.CheckIcon, {})
					]
				})]
			})
		]
	});
}
const FOLDS = [
	"status",
	"zoom",
	"areaIcon",
	"rails",
	"find",
	"area",
	"topic",
	"title",
	"wrap"
];
function useFold(parts, header, watch, steps, wrapped) {
	const [fit, setFit] = (0, react.useState)({
		fold: 0,
		round: 0
	});
	(0, react.useLayoutEffect)(() => {
		const element = header.current;
		if (element && fit.fold < steps.length && (element.scrollWidth > element.clientWidth || wrapped?.())) setFit({
			fold: fit.fold + 1,
			round: fit.round
		});
	}, [fit]);
	(0, react.useLayoutEffect)(() => {
		const observer = new ResizeObserver(() => setFit((old) => ({
			fold: 0,
			round: old.round + 1
		})));
		for (const part of [header, ...parts]) if (part.current) observer.observe(part.current);
		return () => observer.disconnect();
	}, [watch]);
	return (step) => fit.fold > steps.indexOf(step);
}
function ReaderHeader(props) {
	const { t, portal, region, fixed, title, field, zoom, rail, setRail, setZoom } = props;
	const header = (0, react.useRef)(null), paperPart = (0, react.useRef)(null), tools = (0, react.useRef)(null);
	const folded = useFold([paperPart, tools], header, !!props.paper, FOLDS);
	const railButton = (key, icon) => ({
		label: t(key),
		icon,
		selected: rail === key,
		action: () => setRail(rail === key ? void 0 : key)
	});
	const contents = railButton("outline", outline);
	const notes = railButton("notes", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NoteIcon, {}));
	const search = railButton("find", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}));
	const zooms = [
		{
			icon: minus,
			label: t("zoomOut"),
			action: () => setZoom(Math.max(.25, (zoom === "fit" ? 1 : zoom) - .25))
		},
		{
			icon: zoom === "fit" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					fontSize: 12,
					fontVariantNumeric: "tabular-nums"
				},
				children: "1:1"
			}) : fit,
			label: zoom === "fit" ? t("actual") : t("fit"),
			action: () => setZoom(zoom === "fit" ? 1 : "fit")
		},
		{
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
			label: t("zoomIn"),
			action: () => setZoom(Math.min(5, (zoom === "fit" ? 1 : zoom) + .25))
		}
	];
	const area = t("area");
	const choices = [...props.extra ?? []];
	if (folded("rails")) choices.push(contents);
	if (folded("find")) choices.push(search);
	if (folded("rails")) choices.push(notes);
	if (props.previous) choices.push({
		label: t("previous"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.SendBackIcon, {}),
		action: props.previous
	});
	if (fixed && folded("zoom")) choices.push(...zooms);
	if (fixed && folded("area")) choices.push({
		label: t("areaFull"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AreaIcon, {}),
		selected: region,
		action: props.area
	});
	if (fixed) choices.push({
		label: t("rotate"),
		icon: rotate,
		action: props.rotate
	});
	const railTool = (item, key) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
		label: item.label,
		portal,
		icon: item.icon,
		"aria-pressed": rail === key,
		onClick: item.action
	}, key);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
		ref: header,
		className: page_module_css_default.header,
		"data-citer-reader-bar": "",
		"data-quiet": folded("status") ? "" : void 0,
		"data-wrap": folded("wrap") ? "" : void 0,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
				portal,
				label: folded("title") ? t("libraryTitle", { title }) : t("library"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.BackIcon, {}),
				onClick: props.library
			}),
			!folded("title") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
				portal,
				label: title,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
					className: page_module_css_default.title,
					tabIndex: 0,
					children: title
				})
			}),
			props.topic && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicLink, {
				t,
				portal,
				link: props.topic,
				compact: !!props.narrow || folded("topic")
			}),
			props.paper && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: paperPart,
				className: page_module_css_default.paper,
				children: props.paper
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: tools,
				className: page_module_css_default.tools,
				children: [
					!folded("rails") && railTool(contents, "outline"),
					!folded("find") && railTool(search, "find"),
					!folded("rails") && railTool(notes, "notes"),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: page_module_css_default.jump,
						onSubmit: props.jump,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							ref: field,
							"aria-label": fixed ? t("page") : t("line"),
							placeholder: String(props.page),
							autoComplete: "off"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["/ ", props.total ?? "…"] })]
					}),
					fixed && !folded("zoom") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: page_module_css_default.zoom,
						children: zooms.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							label: item.label,
							portal,
							icon: item.icon,
							onClick: item.action
						}, item.label))
					}),
					fixed && !folded("area") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
						label: t("areaFull"),
						portal,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
							size: "sm",
							className: page_module_css_default.area,
							"data-icon": folded("areaIcon") ? "" : void 0,
							"aria-label": t("areaFull"),
							"aria-pressed": region,
							onClick: props.area,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AreaIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: area })]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Actions, {
						portal,
						label: t("more"),
						items: choices
					})
				]
			})
		]
	});
}
const STAGE_FOLDS = [
	"status",
	"wrap",
	"zoom",
	"rails",
	"icons",
	"rows"
];
function StageHeader(props) {
	const { t, portal, region, fixed, field, zoom, rail, setRail, setZoom } = props;
	const header = (0, react.useRef)(null), middle = (0, react.useRef)(null), line = (0, react.useRef)(null), tools = (0, react.useRef)(null);
	const wrapped = () => {
		const first = header.current?.firstElementChild, last = tools.current;
		return !!first && !!last && last.offsetTop >= first.offsetTop + first.offsetHeight;
	};
	const folded = useFold([
		middle,
		line,
		tools
	], header, `${!!props.modes} ${!!props.status}`, STAGE_FOLDS, wrapped);
	const railItem = (key, icon) => ({
		label: t(key),
		icon,
		selected: rail === key,
		action: () => setRail(rail === key ? void 0 : key)
	});
	const contents = railItem("outline", outline), search = railItem("find", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}));
	const step = (by) => setZoom(Math.min(5, Math.max(.25, (zoom === "fit" ? 1 : zoom) + by)));
	const zooms = [{
		icon: minus,
		label: t("zoomOut"),
		action: () => step(-.25)
	}, {
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
		label: t("zoomIn"),
		action: () => step(.25)
	}];
	const choices = [...props.extra ?? []];
	if (folded("rails")) choices.push(contents, search);
	choices.push(railItem("notes", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NoteIcon, {})));
	if (fixed) {
		if (folded("zoom")) choices.push(...zooms);
		choices.push({
			icon: fit,
			label: t("fit"),
			selected: zoom === "fit",
			action: () => setZoom(zoom === "fit" ? 1 : "fit")
		}, {
			label: t("areaFull"),
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AreaIcon, {}),
			selected: region,
			action: props.area
		});
	}
	if (props.previous) choices.push({
		label: t("previous"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.SendBackIcon, {}),
		action: props.previous
	});
	if (fixed) choices.push({
		label: t("rotate"),
		icon: rotate,
		action: props.rotate
	});
	const tool = (item, key, pressed) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
		label: item.label,
		portal,
		icon: item.icon,
		"aria-pressed": pressed,
		onClick: item.action
	}, key);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
		ref: header,
		className: page_module_css_default.header,
		"data-citer-reader-bar": "",
		"data-stage": "",
		"data-quiet": folded("status") ? "" : void 0,
		"data-line-below": props.status && folded("wrap") ? "" : void 0,
		"data-icons": folded("icons") ? "" : void 0,
		"data-wrap": folded("rows") ? "" : void 0,
		children: [
			props.leading,
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: page_module_css_default.grow }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: middle,
				className: page_module_css_default.paper,
				children: props.modes
			}),
			props.status && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: line,
				className: page_module_css_default.runLine,
				children: props.status
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: page_module_css_default.grow }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: tools,
				className: page_module_css_default.tools,
				children: [
					!folded("rails") && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [tool(contents, "outline", rail === "outline"), tool(search, "find", rail === "find")] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: page_module_css_default.jump,
						onSubmit: props.jump,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							ref: field,
							"aria-label": fixed ? t("page") : t("line"),
							placeholder: String(props.page),
							autoComplete: "off"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["/ ", props.total ?? "…"] })]
					}),
					fixed && !folded("zoom") && zooms.map((item) => tool(item, item.label)),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Actions, {
						portal,
						label: t("more"),
						items: choices
					})
				]
			})
		]
	});
}
function SelectionActions({ portal, t, working, pending, act, note, setNote, teach, code, topic }) {
	const [editing, setEditing] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: page_module_css_default.selectionBar,
		"data-citer-selection-actions": "",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Actions, {
				portal,
				target: topic.title,
				label: `${t("to")}: ${topic.title}`,
				items: [...topic.choices.slice(0, 4).map((row) => ({
					label: row.title,
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatIcon, {}),
					selected: row.topicId === topic.topicId,
					action: () => topic.choose(row.topicId)
				})), {
					label: t("fresh"),
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
					selected: !topic.topicId,
					action: () => topic.choose("new")
				}]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				disabled: working || pending,
				onClick: () => act("ask"),
				children: t("ask")
			}),
			teach && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
				portal,
				label: t("teachTip"),
				side: "top",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "outline",
					disabled: working || pending,
					onClick: () => act("teach"),
					children: t("teach")
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: page_module_css_default.actions,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
						portal,
						label: t("quote"),
						side: "top",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
							size: "sm",
							"aria-label": t("quote"),
							disabled: working || pending,
							onClick: () => act("quote"),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(QuoteIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("quote") })]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
						portal,
						label: t("highlight"),
						side: "top",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
							size: "sm",
							"aria-label": t("highlight"),
							disabled: working,
							onClick: () => act("highlight"),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(HighlightIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("highlight") })]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
						portal,
						label: t("addNote"),
						side: "top",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
							size: "sm",
							"aria-label": t("note"),
							"aria-expanded": editing,
							disabled: working,
							onClick: () => setEditing(!editing),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(NoteIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("note") })]
						})
					}),
					code && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
						portal,
						label: t("pickCode"),
						side: "top",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_buttons.Button, {
							size: "sm",
							"aria-label": t("pickCode"),
							disabled: working || pending,
							onClick: code,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("pickCode") })]
						})
					})
				]
			})
		]
	}), editing && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: page_module_css_default.note,
		onSubmit: (e) => {
			e.preventDefault();
			if (note.trim()) act("highlight");
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			autoFocus: true,
			className: page_module_css_default.field,
			"aria-label": t("note"),
			placeholder: t("addNote"),
			value: note,
			onChange: (e) => setNote(e.target.value)
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			type: "submit",
			variant: "outline",
			disabled: working || !note.trim(),
			children: t("saveNote")
		})]
	})] });
}
function ReaderStatus({ t, error, retry, message, reason, children }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: page_module_css_default.status,
		role: error ? "alert" : "status",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: page_module_css_default.symbol,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: error ? t("errorTitle") : message ?? t("opening") }),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: reason ?? t("failed") }),
			retry && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "outline",
				onClick: retry,
				children: t("retry")
			}),
			children
		]
	});
}

const SHOWN = 8;
function offered(row) {
	return !row.archived && !row.deletionPending && !row.code;
}
function topicChoices(rows, current, untitled) {
	const live = rows.filter(offered).sort((a, b) => (b.usedAt ?? b.updatedAt) - (a.usedAt ?? a.updatedAt));
	const shown = live.slice(0, SHOWN);
	const own = live.find((row) => row.topicId === current);
	if (own && !shown.includes(own)) shown[7] = own;
	return shown.map((row) => ({
		topicId: row.topicId,
		title: require_title.topicTitle(row, untitled)
	}));
}
function linkedTopic(rows, loaded, link, deleted) {
	if (deleted) return {
		link: void 0,
		loss: "deleted"
	};
	if (link === void 0 || link === "new" || !loaded) return { link };
	const row = rows.find((item) => item.topicId === link);
	if (!row) return { link: void 0 };
	if (row.deletionPending) return {
		link: void 0,
		loss: "deleted"
	};
	if (row.archived) return {
		link: void 0,
		loss: "archived"
	};
	return offered(row) ? { link } : { link: void 0 };
}
function linksRun(result, sourceId) {
	return result.elsewhere !== true && (result.set?.origin?.sourceId ?? sourceId) === sourceId;
}

function fresh(hint) {
	return hint?.used ? void 0 : hint;
}
function takeHint(hint) {
	const value = fresh(hint);
	if (value) value.used = true;
	return value;
}

const PDF_LIMITS = [
	"PDF_PAGE_LIMIT",
	"PDF_ENCRYPTED",
	"PDF_DAMAGED",
	"PDF_COPY_RESTRICTED"
];
function pdfLimit(failure) {
	const message = typeof failure === "string" ? failure : typeof failure === "object" && failure !== null && "message" in failure && typeof failure.message === "string" ? failure.message : "";
	return PDF_LIMITS.find((code) => message.includes(code));
}
function snippetParts({ text, match, snippet }) {
	const first = Math.max(0, match.start - snippet.start);
	const last = Math.min(text.length, match.end - snippet.start);
	const start = Math.max(0, first - 36), end = Math.min(text.length, last + 36);
	let before = text.slice(start, first), after = text.slice(last, end);
	if (start || snippet.start) before = before.replace(/^[\p{Script=Latin}\p{N}_]+\b/u, "").replace(/^[\s\p{P}\d]+/u, "");
	if (end < text.length) after = after.replace(/\b[\p{Script=Latin}\p{N}_]+$/u, "");
	const clean = (value) => value.replace(/\s+/gu, " ");
	return {
		before: clean(before).trimStart(),
		match: text.slice(first, last),
		after: clean(after).trimEnd()
	};
}
function unitLabel(t, flow, unit, line) {
	if (typeof unit === "number") return t("pageNumber", { n: unit });
	const index = flow?.index(unit) ?? -1;
	return index >= 0 ? t("blockNumber", { n: index + 1 }) : t("lineNumber", { n: line ?? 1 });
}
function selectionLabel(t, flow, anchor) {
	return [...new Set(anchor.parts.map((p) => p.kind === "page" ? unitLabel(t, flow, p.page) : unitLabel(t, flow, p.unit, p.line)))].join(", ");
}
function lastRead(t, at, now) {
	const minutes = Math.floor((now - at) / 6e4);
	if (minutes < 1) return t("readNow");
	if (minutes < 60) return t("readMinutes", { n: minutes });
	if (minutes < 1440) return t("readHours", { n: Math.floor(minutes / 60) });
	return t("readDays", { n: Math.floor(minutes / 1440) });
}

const TONES = {
	method: "blue",
	definition: "blue",
	reason: "orange",
	pitfall: "orange",
	question: "orange",
	detail: "green",
	example: "green",
	result: "magenta",
	theorem: "magenta",
	limit: "grey",
	term: "grey"
};
const toneOf = (kind) => TONES[kind];
const PART_TONES = [
	"blue",
	"orange",
	"green",
	"magenta"
];
const partTone = (part) => part === void 0 ? "grey" : PART_TONES[part % PART_TONES.length];
function pairMarks(pair) {
	const parts = pair.parts.flatMap((part, i) => part.boxes.length ? [{
		boxes: [...part.boxes],
		tone: partTone(i)
	}] : []);
	if (parts.length) return parts;
	const boxes = pair.place?.anchor.parts.flatMap((part) => part.kind === "page" && part.page === pair.page ? part.boxes : []) ?? [];
	return boxes.length ? [{
		boxes,
		tone: "grey"
	}] : [];
}
function pairTop(pair) {
	const box = pair.place?.anchor.parts.flatMap((part) => part.kind === "page" ? part.boxes : [])[0] ?? pair.parts.flatMap((part) => part.boxes)[0];
	return box ? [box[1], box[0]] : [1, 1];
}
function pairOrder(pairs) {
	return [...pairs].sort((a, b) => a.page - b.page || pairTop(a)[0] - pairTop(b)[0] || pairTop(a)[1] - pairTop(b)[1]);
}
function pairsByPage(pairs) {
	const pages = /* @__PURE__ */ new Map();
	for (const pair of pairOrder(pairs)) pages.set(pair.page, [...pages.get(pair.page) ?? [], pair]);
	return pages;
}
function lineSpan(rows) {
	const lines = rows.flatMap((row) => row.new ?? row.old ?? []);
	if (!lines.length) return "";
	const from = Math.min(...lines), to = Math.max(...lines);
	return from === to ? `${from}` : `${from}-${to}`;
}
function notePage(note) {
	const part = note.place.anchor.parts[0];
	return part.kind === "page" ? part.page : 0;
}
function top(note) {
	const box = note.place.anchor.parts.flatMap((part) => part.kind === "page" ? part.boxes : [])[0];
	return box ? [box[1], box[0]] : [1, 1];
}
function byPage(notes) {
	const pages = /* @__PURE__ */ new Map();
	for (const note of notes) for (const page of new Set(note.place.anchor.parts.flatMap((part) => part.kind === "page" ? [part.page] : []))) {
		const list = pages.get(page) ?? [];
		list.push(note);
		pages.set(page, list);
	}
	for (const list of pages.values()) list.sort((a, b) => notePage(a) - notePage(b) || top(a)[0] - top(b)[0] || top(a)[1] - top(b)[1]);
	return pages;
}
function numbering(notes) {
	return new Map(readingOrder(notes).map((note, i) => [note.id, i + 1]));
}
function readingOrder(notes) {
	return [...notes].sort((a, b) => notePage(a) - notePage(b) || top(a)[0] - top(b)[0] || top(a)[1] - top(b)[1]);
}
function pageMarks(notes, page, numbers) {
	return (notes ?? []).map((note) => ({
		note,
		number: numbers.get(note.id) ?? 0,
		first: notePage(note) === page,
		boxes: note.place.anchor.parts.flatMap((part) => part.kind === "page" && part.page === page ? part.boxes : [])
	}));
}
function displayBoxes(boxes, angle, width, height) {
	return boxes.map((box) => {
		const [l, t, r, b] = rotateBox(box, angle);
		return [
			l * width,
			t * height,
			r * width,
			b * height
		];
	});
}
function markPort(boxes) {
	const last = boxes[boxes.length - 1];
	return [last[2], (last[1] + last[3]) / 2];
}
function dotOffsets(ports, spacing, tolerance) {
	return ports.map((port, i) => ports.slice(0, i).filter((other) => Math.abs(other[1] - port[1]) <= tolerance).length * spacing);
}
function columnEdge(port, columns, fallback, pageWidth) {
	const [x, y] = port;
	const own = columns.filter((c) => x >= c[0] - 2 && x <= c[2] + 2 && y >= c[1] - 2 && y <= c[3] + 2).sort((a, b) => a[2] - a[0] - (b[2] - b[0]))[0] ?? columns.filter((c) => y >= c[1] - 2 && y <= c[3] + 2 && c[0] <= x).sort((a, b) => b[0] - a[0])[0];
	if (!own) return {
		edge: fallback,
		wire: true,
		room: pageWidth - fallback
	};
	const next = columns.filter((c) => c !== own && c[0] >= own[2] - 2 && c[1] <= y + 2 && c[3] >= y - 2).sort((a, b) => a[0] - b[0])[0];
	return {
		edge: own[2],
		wire: !next,
		room: (next ? next[0] : pageWidth) - own[2]
	};
}
function subtractBox(box, cut) {
	const [l, t, r, b] = box, [cl, ct, cr, cb] = cut;
	if (cl >= r || cr <= l || ct >= b || cb <= t) return [box];
	const top = Math.max(t, ct), bottom = Math.min(b, cb);
	return [
		[
			l,
			t,
			r,
			top
		],
		[
			l,
			bottom,
			r,
			b
		],
		[
			l,
			top,
			Math.min(r, cl),
			bottom
		],
		[
			Math.max(l, cr),
			top,
			r,
			bottom
		]
	].filter(([x0, y0, x1, y1]) => x1 - x0 >= 1 && y1 - y0 >= 1);
}
function ownPaint(items, first) {
	const area = (item) => item.marks.reduce((sum, mark) => sum + mark.boxes.reduce((s, [l, t, r, b]) => s + (r - l) * (b - t), 0), 0);
	const rank = (item) => {
		const at = first.indexOf(item.id);
		return at < 0 ? first.length : at;
	};
	const order = items.map((item, i) => ({
		item,
		i,
		rank: rank(item),
		area: area(item)
	})).sort((a, b) => a.rank - b.rank || a.area - b.area || a.i - b.i);
	const painted = [];
	const paint = /* @__PURE__ */ new Map();
	for (const { item } of order) {
		const own = item.marks.map((mark) => mark.boxes.flatMap((box) => painted.reduce((pieces, cut) => pieces.flatMap((piece) => subtractBox(piece, cut)), [box])));
		paint.set(item.id, own);
		for (const mark of item.marks) painted.push(...mark.boxes);
	}
	return paint;
}
function badgeSpots(wants, pageWidth, full = 18, gap = 2) {
	const groups = [];
	wants.forEach((want, i) => {
		const group = groups.find((list) => Math.abs(wants[list[0]].edge - want.edge) <= 2 && Math.abs(wants[list[0]].y - want.y) <= 4);
		if (group) group.push(i);
		else groups.push([i]);
	});
	const spots = wants.map(() => ({
		x: 0,
		y: 0,
		size: full,
		tight: false
	}));
	for (const group of groups) {
		const { edge, room, y } = wants[group[0]];
		const n = group.length, tight = room < full + 6;
		const size = tight ? Math.max(12, Math.min(full, Math.floor(room) - 4)) : full;
		const step = size + gap, row = step * n - gap, fits = !tight && room - row >= 2;
		const span = fits ? row : size;
		const left = Math.min(pageWidth - 1 - span, edge + (tight ? Math.max(0, (room - size) / 2) : Math.max(2, Math.min(room - span - 2, 6))));
		group.forEach((index, k) => {
			spots[index] = {
				x: fits ? left + k * step : left,
				y: y - size / 2 + (fits ? 0 : (k - (n - 1) / 2) * step),
				size,
				tight
			};
		});
	}
	const order = spots.map((_, i) => i).sort((a, b) => spots[a].y - spots[b].y || spots[a].x - spots[b].x);
	order.forEach((index, k) => {
		for (const other of order.slice(0, k)) {
			const spot = spots[index], above = spots[other];
			if (spot.x < above.x + above.size && above.x < spot.x + spot.size && spot.y < above.y + above.size + gap && spot.y > above.y - spot.size - gap) spots[index] = {
				...spot,
				y: above.y + above.size + gap
			};
		}
	});
	return spots;
}
function wire([x1, y1], [x2, y2], edge = x1) {
	const start = Math.max(x1, Math.min(edge, x2));
	const c = Math.max(8, (x2 - start) / 2);
	const r = (n) => Math.round(n * 10) / 10;
	return `M${r(x1)} ${r(y1)}${start > x1 ? `H${r(start)}` : ""}C${r(start + c)} ${r(y1)} ${r(x2 - c)} ${r(y2)} ${r(x2)} ${r(y2)}`;
}
function stack(slots, top, bottom, gap, counter) {
	const order = [...slots].sort((a, b) => a.want - b.want || slots.indexOf(a) - slots.indexOf(b));
	const kept = [...order];
	const need = (list) => list.reduce((sum, slot) => sum + slot.height, 0) + gap * Math.max(0, list.length - 1);
	let limit = bottom;
	while (kept.length && need(kept) > limit - top) {
		if (limit === bottom) {
			limit = bottom - counter - gap;
			continue;
		}
		let worst = -1;
		for (let i = 0; i < kept.length; i++) if (kept[i].rank >= 0 && (worst < 0 || kept[i].rank >= kept[worst].rank)) worst = i;
		if (worst < 0) break;
		kept.splice(worst, 1);
	}
	const y = [];
	kept.forEach((slot, i) => {
		y.push(Math.max(slot.want, top, i ? y[i - 1] + kept[i - 1].height + gap : top));
	});
	for (let i = kept.length - 1; i >= 0; i--) {
		const end = i === kept.length - 1 ? limit : y[i + 1] - gap;
		y[i] = Math.max(top, Math.min(y[i], end - kept[i].height));
	}
	return {
		placed: kept.map((slot, i) => ({
			id: slot.id,
			y: y[i]
		})),
		hidden: order.filter((slot) => !kept.includes(slot)).map((slot) => slot.id),
		counter: limit
	};
}
function outlineRows(outline) {
	const depth = /* @__PURE__ */ new Map();
	const rows = [];
	for (const node of outline) {
		const level = node.parent === void 0 ? 0 : (depth.get(node.parent) ?? 0) + 1;
		depth.set(node.id, level);
		if (typeof node.first === "number") rows.push({
			id: node.id,
			title: node.title,
			depth: level,
			first: node.first
		});
	}
	return rows;
}
function rowAt(rows, page, maxDepth = Infinity) {
	let found = -1;
	for (let i = 0; i < rows.length; i++) {
		const row = rows[i];
		if (row.depth > maxDepth) continue;
		if (row.first < page || row.first === page && found < 0) found = i;
		else if (row.first > page) break;
	}
	return found;
}
function outlineDots(rows, notes) {
	const dots = /* @__PURE__ */ new Map();
	for (const note of [...notes].sort((a, b) => notePage(a) - notePage(b) || top(a)[0] - top(b)[0])) {
		const row = rows[rowAt(rows, notePage(note))];
		if (!row) continue;
		const list = dots.get(row.id) ?? [];
		list.push(toneOf(note.kind));
		dots.set(row.id, list);
	}
	return dots;
}
function sectionPages(rows, index, pageCount) {
	const row = rows[index];
	const next = rows.slice(index + 1).find((other) => other.depth <= row.depth);
	return [row.first, Math.min(pageCount, Math.max(row.first, next ? next.first : pageCount))];
}
function defaultRange(rows, page, pageCount) {
	const index = rowAt(rows, page, 1);
	if (index < 0) return {
		kind: "page",
		pages: [page, page]
	};
	return {
		kind: "section",
		pages: sectionPages(rows, index, pageCount),
		row: rows[index]
	};
}
function stepMark(notes, current, page, step) {
	const order = readingOrder(notes);
	const at = current === void 0 ? -1 : order.findIndex((note) => note.id === current);
	if (at >= 0) return order[at + step];
	return step > 0 ? order.find((note) => notePage(note) >= page) : order.findLast((note) => notePage(note) <= page);
}
function applyFrame(sets, frame) {
	if (frame.type === "baseline") return frame.sets;
	if (frame.type === "topic") return [...sets];
	if (frame.type === "remove") return sets.filter((set) => set.id !== frame.id);
	if (frame.type === "set") {
		const old = sets.find((set) => set.id === frame.set.id);
		const next = {
			...frame.set,
			notes: old?.notes ?? [],
			pairs: old?.pairs ?? []
		};
		return old ? sets.map((set) => set === old ? next : set) : [...sets, next];
	}
	return sets.map((set) => {
		if (set.id !== frame.id) return set;
		if (frame.type === "notes") return {
			...set,
			notes: merge(set.notes, frame.notes)
		};
		return {
			...set,
			pairs: merge(set.pairs, frame.pairs)
		};
	});
}
function merge(old, added) {
	const ids = new Set(added.map((item) => item.id));
	return [...old.filter((item) => !ids.has(item.id)), ...added];
}

const ALL = {
	hidden: /* @__PURE__ */ new Set(),
	off: false
};
const SPAN = 5e3;
function asked(set) {
	if (set.selectedPages?.length) return [...new Set(set.selectedPages)];
	const [from, to] = set.pages, out = [];
	for (let page = from; page <= to && out.length < SPAN; page++) out.push(page);
	return out;
}
const itemPages = (set) => set.kind === "code" ? set.pairs.map((pair) => pair.page) : set.notes.map(notePage);
function coverage(set) {
	const complete = set.state === "writing" || set.state === "ready" && asked(set).every((page) => set.done.includes(page));
	const strong = new Set(complete ? asked(set) : set.done);
	for (const page of itemPages(set)) if (page > 0) strong.add(page);
	return {
		strong,
		weak: complete ? /* @__PURE__ */ new Set() : new Set(asked(set).filter((page) => !strong.has(page)))
	};
}
const newer = (a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const included = (set, choice) => !choice.off && !choice.hidden.has(set.id) && (choice.solo === void 0 || choice.solo === set.id);
const present = (choice, sets) => choice.solo === void 0 || sets.some((set) => set.id === choice.solo) ? choice : {
	...choice,
	solo: void 0
};
function visible(all, kind, choice) {
	const sets = all.filter((set) => set.kind === kind && included(set, choice)).sort((a, b) => newer(b, a));
	const owner = /* @__PURE__ */ new Map(), weak = /* @__PURE__ */ new Map();
	for (const set of sets) {
		const cover = coverage(set);
		for (const page of cover.strong) if (!owner.has(page)) owner.set(page, set);
		for (const page of cover.weak) if (!weak.has(page)) weak.set(page, set);
	}
	for (const [page, set] of weak) if (!owner.has(page)) owner.set(page, set);
	const newest = sets[0];
	const notes = sets.flatMap((set) => set.notes.filter((note) => {
		const page = notePage(note);
		return page > 0 ? owner.get(page) === set : set === newest;
	}));
	const pairs = sets.flatMap((set) => set.pairs.filter((pair) => owner.get(pair.page) === set));
	const pending = /* @__PURE__ */ new Map();
	for (const [page, set] of owner) if (!set.done.includes(page)) pending.set(page, set.state === "writing" ? "waiting" : "skipped");
	return {
		sets,
		newest,
		owner,
		notes,
		pairs,
		pages: byPage(notes),
		pairPages: pairsByPage(pairs),
		pending
	};
}
function runState(set, choice, view) {
	if (!included(set, choice)) return "hidden";
	for (const owner of view.owner.values()) if (owner.id === set.id) return "shown";
	return "covered";
}

function roundTokens(n) {
	if (n < 100) return n;
	const step = 10 ** (Math.floor(Math.log10(n)) - 1);
	return Math.round(n / step) * step;
}
function tokenCount(t, n) {
	const rounded = roundTokens(n);
	if (t("language") === "en") return rounded.toLocaleString("en");
	return rounded >= 1e4 ? `${Number((rounded / 1e4).toPrecision(2))} 万` : String(rounded);
}
function planLine(t, model, pages, folder) {
	return folder === void 0 ? t("planNotes", {
		model,
		pages
	}) : t("planCode", {
		model,
		pages,
		folder
	});
}
function pagesLabel(t, set) {
	const list = set.selectedPages;
	if (!list?.length) return set.pages[0] === set.pages[1] ? t("pageOne", { n: set.pages[0] }) : t("pageRange", {
		a: set.pages[0],
		b: set.pages[1]
	});
	const sorted = [...new Set(list)].sort((a, b) => a - b), spans = [];
	if (sorted.length === 1) return t("pageOne", { n: sorted[0] });
	for (let i = 0; i < sorted.length; i++) {
		let j = i;
		while (sorted[j + 1] === sorted[j] + 1) j++;
		spans.push(i === j ? String(sorted[i]) : `${sorted[i]}–${sorted[j]}`);
		i = j;
	}
	return t("pageList", { list: spans.join(t("language") === "en" ? ", " : "、") });
}
function deleteWords(set) {
	return `groupDelete${set.kind === "code" ? "Code" : "Notes"}${(set.kind === "code" ? set.pairs.length : set.notes.length) ? "" : "Empty"}`;
}
function explain(t, set) {
	const code = set.kind === "code";
	const empty = code ? !set.pairs.length : !set.notes.length;
	if (set.state === "stopped" && set.reason === "budget") return {
		next: "outcome_smaller",
		text: [set.limit ? t("outcome_budget", { limit: tokenCount(t, set.limit) }) : t("outcome_budgetAny"), t(code ? "keptPairs" : "keptNotes")]
	};
	if (code && set.remark && set.state !== "writing") return {
		next: "outcome_otherFolder",
		text: [t("remark", { text: set.remark })],
		searched: set.searched
	};
	if (!empty) return void 0;
	if (set.state === "failed" && set.reason === "files") return {
		next: "outcome_otherFolder",
		text: [t("outcome_files"), ...set.folder ? [t("outcome_folder", { folder: set.folder })] : []]
	};
	if (set.state === "failed" && set.reason === "refused") return {
		next: "outcome_again",
		text: [t(code ? "outcome_refusedPairs" : "outcome_refusedNotes")]
	};
	if (set.state !== "ready") return void 0;
	return code ? {
		next: "outcome_otherFolder",
		text: [t("outcome_noPairs")],
		searched: set.searched
	} : {
		next: "outcome_otherRange",
		text: [t("outcome_noMarks")]
	};
}

var paper_module_css_default = {
	"about": "_2qbXIW_about",
	"actions": "_2qbXIW_actions",
	"badge": "_2qbXIW_badge",
	"bar": "_2qbXIW_bar",
	"body": "_2qbXIW_body",
	"card": "_2qbXIW_card",
	"cardText": "_2qbXIW_cardText",
	"chip": "_2qbXIW_chip",
	"choice": "_2qbXIW_choice",
	"code": "_2qbXIW_code",
	"codeLines": "_2qbXIW_codeLines",
	"codeRow": "_2qbXIW_codeRow",
	"codeScroll": "_2qbXIW_codeScroll",
	"contents": "_2qbXIW_contents",
	"counter": "_2qbXIW_counter",
	"dot": "_2qbXIW_dot",
	"dots": "_2qbXIW_dots",
	"empty": "_2qbXIW_empty",
	"facts": "_2qbXIW_facts",
	"file": "_2qbXIW_file",
	"flag": "_2qbXIW_flag",
	"folder": "_2qbXIW_folder",
	"glue": "_2qbXIW_glue",
	"group": "_2qbXIW_group",
	"groupActions": "_2qbXIW_groupActions",
	"groupConfirm": "_2qbXIW_groupConfirm",
	"groupFrom": "_2qbXIW_groupFrom",
	"groupText": "_2qbXIW_groupText",
	"groups": "_2qbXIW_groups",
	"head": "_2qbXIW_head",
	"headRow": "_2qbXIW_headRow",
	"headText": "_2qbXIW_headText",
	"hint": "_2qbXIW_hint",
	"hit": "_2qbXIW_hit",
	"kind": "_2qbXIW_kind",
	"layer": "_2qbXIW_layer",
	"linkButton": "_2qbXIW_linkButton",
	"mark": "_2qbXIW_mark",
	"meta": "_2qbXIW_meta",
	"note": "_2qbXIW_note",
	"number": "_2qbXIW_number",
	"pairBody": "_2qbXIW_pairBody",
	"panel": "_2qbXIW_panel",
	"panelActions": "_2qbXIW_panelActions",
	"pending": "_2qbXIW_pending",
	"problem": "_2qbXIW_problem",
	"progress": "_2qbXIW_progress",
	"row": "_2qbXIW_row",
	"searched": "_2qbXIW_searched",
	"segment": "_2qbXIW_segment",
	"sheet": "_2qbXIW_sheet",
	"sheetNav": "_2qbXIW_sheetNav",
	"side": "_2qbXIW_side",
	"sideHead": "_2qbXIW_sideHead",
	"span": "_2qbXIW_span",
	"status": "_2qbXIW_status",
	"text": "_2qbXIW_text",
	"title": "_2qbXIW_title",
	"verdict": "_2qbXIW_verdict",
	"where": "_2qbXIW_where",
	"wires": "_2qbXIW_wires"
};

const count = (set) => set.kind === "code" ? set.pairs.length : set.notes.length;
const STATE = {
	shown: "groupShowing",
	covered: "groupCovered",
	hidden: "groupHidden"
};
function Groups({ t, sets, choice, view, toggle, solo, remove, open }) {
	const [confirm, setConfirm] = (0, react.useState)();
	const [busy, setBusy] = (0, react.useState)(false);
	const [failed, setFailed] = (0, react.useState)();
	if (!sets.length) return null;
	const code = sets[0].kind === "code";
	const when = new Intl.DateTimeFormat(t("language") === "en" ? "en" : "zh-CN", {
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit"
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.groups,
		role: "group",
		"aria-label": t(code ? "groupsCode" : "groupsNotes"),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t(code ? "groupsCode" : "groupsNotes") }), sets.map((set) => {
			const pages = pagesLabel(t, set), n = count(set), state = runState(set, choice, view), on = state !== "hidden";
			const alone = choice.solo === set.id && !choice.off;
			const writing = set.state === "writing";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: paper_module_css_default.group,
				"data-shown": on,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: paper_module_css_default.groupText,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: pages }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: [
								writing ? t("running", {
									done: set.done.length,
									total: set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1
								}) : code ? t("codeSummary", { n }) : t("groupNotes", { n }),
								" · ",
								when.format(set.createdAt),
								" · ",
								t(alone ? "groupAlone" : STATE[state])
							] }),
							set.origin && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
								className: paper_module_css_default.groupFrom,
								children: t("groupFrom", { title: set.origin.title || t("untitledTopic") })
							})
						]
					}),
					confirm !== set.id && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: paper_module_css_default.groupActions,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								"aria-label": `${t(on ? "groupHide" : "groupShow")} ${pages}`,
								onClick: () => toggle(set.id, !on),
								children: t(on ? "groupHide" : "groupShow")
							}),
							sets.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								"aria-label": `${t(alone ? "groupAll" : "groupSolo")} ${pages}`,
								onClick: () => solo(alone ? void 0 : set.id),
								children: t(alone ? "groupAll" : "groupSolo")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								"aria-label": `${t("openTopic")} ${pages}`,
								onClick: () => open(set),
								children: t("groupTopic")
							}),
							!writing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								"aria-label": `${t("remove")} ${pages}`,
								onClick: () => setConfirm(set.id),
								children: t("remove")
							})
						]
					}),
					confirm === set.id && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: paper_module_css_default.groupConfirm,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t(deleteWords(set), {
								n,
								pages
							}) }),
							failed === set.id && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "alert",
								children: t("groupRemoveFailed")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: paper_module_css_default.panelActions,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
										size: "sm",
										onClick: () => {
											setConfirm(void 0);
											setFailed(void 0);
										},
										children: t("cancel")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
										size: "sm",
										variant: "danger",
										disabled: busy,
										onClick: () => {
											setBusy(true);
											setFailed(void 0);
											remove(set.id).then(() => {
												setBusy(false);
												setConfirm(void 0);
											}, (_refused) => {
												setBusy(false);
												setFailed(set.id);
											});
										},
										children: t("remove")
									})
								]
							})
						]
					})
				]
			}, set.id);
		})]
	});
}

const FAILURES = {
	"no-text": "start_noText",
	"model-unavailable": "start_noModel",
	failed: "start_failed",
	"workspace-unavailable": "start_noWorkspace",
	running: "start_running",
	archived: "start_archived",
	gone: "start_gone"
};
const textless = (plan, pages) => typeof plan === "object" && plan.pagesWithoutText > pages[1] - pages[0];
function Where({ t, where }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
		className: paper_module_css_default.where,
		"data-citer-where": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: where.title === void 0 ? t("runWhereNew") : t("runWhere", { title: where.title }) }), where.useNew && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: paper_module_css_default.linkButton,
			onClick: where.useNew,
			children: t("runUseNew")
		})]
	}), where.busy && where.title !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		className: paper_module_css_default.hint,
		role: "status",
		children: t("runTopicBusy", { title: where.title })
	})] });
}
function ranges(rows, page, pageCount) {
	const section = defaultRange(rows, page, pageCount);
	const index = rowAt(rows, page, 1);
	return {
		page: [page, page],
		section: section.kind === "section" ? sectionPages(rows, index, pageCount) : void 0,
		all: [1, pageCount],
		title: section.row?.title
	};
}
const runInHeader = (sets) => !sets.some((set) => set.kind === "notes" && set.notes.length);
function RunStatus({ t, set, stop, open }) {
	const total = set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1;
	const done = set.done.length, reading = set.reading ?? [];
	const found = set.kind === "code" ? t("runResults", { n: set.pairs.length }) : t("groupNotes", { n: set.notes.length });
	const where = reading.length === 1 ? t("pageOne", { n: reading[0] }) : t("pageList", { list: reading.join(t("language") === "en" ? ", " : "、") });
	const starting = !reading.length && !done && !set.tokens;
	const now = starting ? t("runStarting") : reading.length ? t("runReading", { pages: where }) : t("running", {
		done,
		total
	});
	const facts = starting ? [now] : [
		...reading.length ? [now] : [],
		t("running", {
			done,
			total
		}),
		found,
		...set.tokens ? [t("runTokens", { n: tokenCount(t, set.tokens) })] : []
	];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: paper_module_css_default.status,
			role: "status",
			"data-citer-status": "",
			children: facts.join(" · ")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: paper_module_css_default.status,
			"data-citer-short": "",
			"aria-hidden": "true",
			children: [now, set.tokens ? ` · ${t("runTokens", { n: tokenCount(t, set.tokens) })}` : ""]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("progress", {
			className: paper_module_css_default.progress,
			max: total,
			value: done,
			"aria-hidden": "true",
			"data-citer-status": ""
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			onClick: () => stop(set.id),
			children: t("stop")
		}),
		open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "ghost",
			onClick: () => open(set),
			children: t("openTopic")
		})
	] });
}
function placePanel(style, rect, align) {
	const width = Math.min(300, window.innerWidth - 16);
	const left = align === "left" ? rect.left : rect.right - width;
	style.right = "auto";
	style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
	const below = window.innerHeight - rect.bottom - 14, above = rect.top - 14;
	if (below >= 320 || below >= above) {
		style.bottom = "auto";
		style.top = `${rect.bottom + 6}px`;
		style.maxHeight = `${below}px`;
	} else {
		style.top = "auto";
		style.bottom = `${window.innerHeight - rect.top + 6}px`;
		style.maxHeight = `${above}px`;
	}
}
function RunPanel(props) {
	const { t, view, side } = props;
	const own = (0, react.useRef)(null);
	const panel = props.panelRef ?? own;
	const [shown, setShown] = (0, react.useState)(false);
	const open = side !== void 0 || shown;
	const [choice, setChoice] = (0, react.useState)("section");
	const [plan, setPlan] = (0, react.useState)();
	const [problem, setProblem] = (0, react.useState)();
	const [starting, setStarting] = (0, react.useState)(false);
	const options = ranges(props.rows, props.page, props.pageCount);
	const [from, setFrom] = (0, react.useState)(String(props.page));
	const [to, setTo] = (0, react.useState)(String(Math.min(props.pageCount, props.page + 4)));
	const custom = Number.isInteger(+from) && Number.isInteger(+to) && +from >= 1 && +to >= +from && +to <= props.pageCount ? [+from, +to] : void 0;
	const choices = {
		page: options.page,
		section: options.section,
		pages: custom,
		all: options.all
	};
	const picked = choice === "section" && !options.section ? "page" : choice;
	const pages = choices[picked] ?? options.page;
	const allowed = !!choices[picked];
	(0, react.useEffect)(() => {
		if (!open || !allowed) return;
		const controller = new AbortController();
		setPlan("busy");
		props.plan(pages, controller.signal).then((value) => {
			if (!controller.signal.aborted) setPlan(value);
		}).catch((_unavailable) => {
			if (!controller.signal.aborted) setPlan("failed");
		});
		return () => controller.abort();
	}, [
		open,
		pages[0],
		pages[1],
		allowed
	]);
	const writing = props.groups.some((item) => item.state === "writing");
	const range = (value) => value[0] === value[1] ? t("pageOne", { n: value[0] }) : t("pageRange", {
		a: value[0],
		b: value[1]
	});
	const model = plan && typeof plan === "object" ? plan.model : void 0;
	async function go() {
		setStarting(true);
		setProblem(void 0);
		const result = await props.start(pages).catch((_failed) => "failed");
		setStarting(false);
		if (result !== "started") setProblem(result);
		else if (side) side();
		else panel.current?.hidePopover();
	}
	const body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		[
			"page",
			"section",
			"pages",
			"all"
		].map((key) => {
			if (key === "section" && !options.section) return null;
			const label = t(key === "page" ? "runPage" : key === "section" ? "runSection" : key === "pages" ? "runPages" : "runAll");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				className: paper_module_css_default.choice,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "radio",
					name: props.id ?? "run",
					checked: picked === key,
					onChange: () => setChoice(key)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [label, key === "pages" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: paper_module_css_default.span,
					onClick: () => setChoice("pages"),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							"aria-label": t("fromPage"),
							inputMode: "numeric",
							value: from,
							onChange: (e) => setFrom(e.target.value.trim())
						}),
						"–",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							"aria-label": t("toPage"),
							inputMode: "numeric",
							value: to,
							onChange: (e) => setTo(e.target.value.trim())
						})
					]
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: [key === "section" && options.title ? `${options.title} · ` : "", range(choices[key])] })] })]
			}, key);
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Where, {
			t,
			where: props.where
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: paper_module_css_default.facts,
			"aria-live": "polite",
			children: plan === "busy" || plan === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("estimating") }) : plan === "failed" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("start_failed") }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: model ? planLine(t, props.modelName(model), range(pages)) : t("noModel") }), textless(plan, pages) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: paper_module_css_default.hint,
				children: t("start_noText")
			}) : plan.pagesWithoutText > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: plan.pagesWithoutText === 1 ? t("noTextPage") : t("noTextPages", { n: plan.pagesWithoutText }) })] })
		}),
		problem && problem !== "started" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: paper_module_css_default.problem,
			role: "alert",
			children: t(FAILURES[problem])
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: paper_module_css_default.panelActions,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				disabled: starting || !model || writing || !allowed || props.where.busy || textless(plan, pages),
				onClick: () => void go(),
				children: t(starting ? "runStarting" : "start")
			})]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Groups, {
			t,
			sets: props.groups,
			choice: props.choice,
			view,
			toggle: props.toggle,
			solo: props.solo,
			remove: props.remove,
			open: props.open
		})
	] });
	if (side) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: paper_module_css_default.side,
		"aria-label": t("runTitle"),
		"data-citer-start": "notes",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: paper_module_css_default.sideHead,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("runTitle") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
					label: t("close"),
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseGlyph, {}),
					onClick: side
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: paper_module_css_default.about,
				children: t("runAbout")
			}),
			body
		]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: panel,
		id: props.id,
		role: "dialog",
		"aria-label": t("runTitle"),
		className: paper_module_css_default.panel,
		popover: "auto",
		onBeforeToggle: (event) => {
			const anchor = props.trigger?.current ?? event.currentTarget.closest("[data-citer-reader-bar]")?.querySelector("[data-citer-more]");
			if (event.newState !== "open" || !anchor) return;
			setFrom(String(props.page));
			setTo(String(Math.min(props.pageCount, props.page + 4)));
			placePanel(event.currentTarget.style, anchor.getBoundingClientRect(), "right");
		},
		onToggle: (event) => {
			const opened = event.newState === "open", element = event.currentTarget;
			setShown(opened);
			props.onOpen?.(opened);
			if (!opened) setProblem(void 0);
			if (props.trigger?.current) return;
			if (opened) element.querySelector("input:checked, input, button")?.focus();
			else if (!document.activeElement || document.activeElement === document.body) element.closest("[data-citer-reader-bar]")?.querySelector("[data-citer-more]")?.focus();
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("runTitle") }), body]
	});
}
function CloseGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4l8 8m0-8-8 8" }) });
}
function PaperBar(props) {
	const { t, view } = props;
	const set = view.newest;
	const live = props.groups.find((item) => item.state === "writing");
	const showing = view.sets.length > 0;
	const id = (0, react.useId)();
	const trigger = (0, react.useRef)(null);
	const [open, setOpen] = (0, react.useState)(false);
	const total = set ? set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1 : 0;
	const done = set?.done.length ?? 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.bar,
		"data-citer-paper-bar": "",
		children: [
			props.groups.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: paper_module_css_default.segment,
				role: "group",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					"aria-pressed": !showing,
					onClick: () => props.original(true),
					children: t("paperOriginal")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					"aria-pressed": showing,
					onClick: () => props.original(false),
					children: t("paperMarks")
				})]
			}),
			live ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunStatus, {
				t,
				set: live,
				stop: props.stop,
				open: props.open
			}) }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				set && set.state !== "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.status,
					role: "status",
					"data-citer-status": "",
					children: t(set.state === "stopped" ? "stopped" : "runFailed", {
						done,
						total
					})
				}),
				set?.state === "ready" && !view.notes.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.status,
					role: "status",
					"data-citer-status": "",
					children: t("noMarks")
				}),
				set?.state === "ready" && view.notes.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.status,
					role: "status",
					"data-citer-status": "",
					children: t("groupNotes", { n: view.notes.length })
				}),
				runInHeader(props.groups) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					ref: trigger,
					size: "sm",
					popoverTarget: id,
					"aria-haspopup": "dialog",
					"aria-expanded": open,
					children: t("paperRun")
				})
			] }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunPanel, {
				...props,
				id,
				panelRef: props.panelRef,
				trigger,
				onOpen: setOpen
			})
		]
	});
}

function CardText({ text, labels }) {
	const root = (0, react.useRef)(null);
	const version = (0, react.useRef)({
		text,
		labels,
		key: 0
	});
	if (version.current.text !== text || version.current.labels !== labels) version.current = {
		text,
		labels,
		key: version.current.key + 1
	};
	const key = version.current.key;
	(0, react.useLayoutEffect)(() => {
		if (root.current) require_glue.glueFormulas(root.current, paper_module_css_default.glue);
	}, [key]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: root,
		className: paper_module_css_default.cardText,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.MarkdownText, {
			text,
			labels,
			variant: "compact"
		}, key)
	});
}

const SHOWN_DOTS = 5;
function Contents({ rows, dots, current, go, label }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
		className: paper_module_css_default.contents,
		"aria-label": label,
		children: rows.map((row, i) => row.depth > 2 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			className: paper_module_css_default.row,
			"data-depth": row.depth,
			"aria-current": i === current,
			onClick: () => go(row),
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: row.title }), dots.has(row.id) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: paper_module_css_default.dots,
				"aria-hidden": "true",
				children: [dots.get(row.id).slice(0, SHOWN_DOTS).map((tone, n) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
					className: paper_module_css_default.dot,
					"data-tone": tone
				}, n)), dots.get(row.id).length > SHOWN_DOTS && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["+", dots.get(row.id).length - SHOWN_DOTS] })]
			})]
		}, row.id))
	});
}

const MID = 21;
const ROW = 58;
const GAP = 8;
const COUNTER = 28;
const SPACE = 24;
const EDGE = 16;
function reveal(from, id) {
	const mark = from.closest("[data-paper-layer]")?.querySelector(`[data-mark="${CSS.escape(id)}"]`);
	const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
	mark?.scrollIntoView({
		block: "nearest",
		inline: "nearest",
		behavior: still ? "instant" : "smooth"
	});
}
function markAt(target, x, y, current, cycle = false) {
	const page = target instanceof Element ? target.closest("[data-page]") : null;
	if (!page) return void 0;
	const hits = [];
	for (const box of ["[data-paint]", "[data-note]"].flatMap((name) => [...page.querySelectorAll(`[data-paper-layer] ${name}`)])) {
		const r = box.getBoundingClientRect();
		const id = box.dataset.paint ?? box.dataset.note;
		if (id && !hits.includes(id) && x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 2 && y <= r.bottom + 3) hits.push(id);
	}
	const at = current === void 0 ? -1 : hits.indexOf(current);
	return at < 0 ? hits[0] : hits[cycle ? (at + 1) % hits.length : at];
}
function CardBody({ note, context }) {
	const { t, actions, kept, busy } = context;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.body,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: paper_module_css_default.text,
				children: context.render(note.text)
			}),
			(note.verify || note.place.certainty === "estimated") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: paper_module_css_default.flag,
				children: [note.verify && t("verify"), note.place.certainty === "estimated" && t("estimated")].filter(Boolean).join(" · ")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: paper_module_css_default.actions,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						disabled: busy,
						onClick: () => actions.ask(note),
						children: t("askThis")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						disabled: busy || kept.has(note.id),
						onClick: () => actions.keep(note),
						children: t(kept.has(note.id) ? "keptNote" : "keepNote")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						disabled: busy,
						onClick: () => actions.explain(note),
						children: t("explainBoard")
					})
				]
			})
		]
	});
}
function Card({ id, number, tone, title, label, y, left, width, open, hot, activate, size, extra, children, aria }) {
	const root = (0, react.useRef)(null);
	const pending = (0, react.useRef)(false);
	const show = () => {
		if (pending.current) root.current?.scrollIntoView({
			block: "nearest",
			inline: "nearest",
			behavior: "instant"
		});
	};
	(0, react.useLayoutEffect)(() => {
		const node = root.current;
		const observer = new ResizeObserver(() => {
			size(id, node.offsetHeight);
			show();
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, [id, size]);
	(0, react.useEffect)(() => {
		pending.current = open;
		if (!open) return;
		show();
		const area = root.current?.closest("[data-citer-reader]");
		const stop = () => {
			pending.current = false;
		};
		const own = [
			"wheel",
			"touchmove",
			"pointerdown",
			"keydown"
		];
		for (const name of own) area?.addEventListener(name, stop, {
			once: true,
			passive: true
		});
		return () => {
			for (const name of own) area?.removeEventListener(name, stop);
		};
	}, [open]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
		ref: root,
		className: paper_module_css_default.card,
		"data-card": id,
		"data-tone": tone,
		"data-open": open,
		"data-hot": hot,
		style: {
			top: y,
			left,
			width
		},
		"aria-label": aria,
		onTransitionEnd: (event) => {
			if (event.target === event.currentTarget && event.propertyName === "top") show();
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: paper_module_css_default.headRow,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: paper_module_css_default.head,
				"aria-expanded": open,
				onClick: (e) => {
					activate(id);
					reveal(e.currentTarget, id);
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.number,
					children: number
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: paper_module_css_default.headText,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: paper_module_css_default.title,
						children: title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: paper_module_css_default.meta,
						children: label
					})]
				})]
			}), extra]
		}), open && children]
	});
}
function NoteCard({ note, number, context, ...place }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, {
		id: note.id,
		number,
		tone: toneOf(note.kind),
		title: note.title,
		...place,
		activate: context.actions.activate,
		label: context.t(`kind_${note.kind}`),
		aria: context.t("markLabel", {
			n: number,
			title: note.title
		}),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBody, {
			note,
			context
		})
	});
}
function Sheet({ tone, title, label, children, number, t, step, close, closeLabel, away, back }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: paper_module_css_default.sheet,
		"data-tone": tone,
		"aria-label": t("markLabel", {
			n: number,
			title
		}),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: paper_module_css_default.head,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.number,
					children: number
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.title,
					children: title
				}),
				label,
				away && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "outline",
					onClick: back,
					children: away
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: paper_module_css_default.sheetNav,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							label: t("previousMark"),
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m4 10 4-4 4 4" }) }),
							onClick: () => step(-1)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							label: t("nextMark"),
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m4 6 4 4 4-4" }) }),
							onClick: () => step(1)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							label: closeLabel,
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4l8 8m0-8-8 8" }) }),
							onClick: close
						})
					]
				})
			]
		}), children]
	});
}
function Margin({ angle, width, height, origin, visible, onText, text, columns, items, active, hovered, gutter, pending, t, more, card }) {
	(0, react.useEffect)(() => {
		if (text) onText?.(text, width);
	}, [
		text,
		width,
		onText
	]);
	const right = visible === void 0 ? width : visible - (origin?.[0] ?? 0);
	const ox = origin?.[0] ?? 0, oy = origin?.[1] ?? 0;
	const [sizes, setSizes] = (0, react.useState)({});
	const size = (0, react.useMemo)(() => (id, value) => setSizes((old) => old[id] === value ? old : {
		...old,
		[id]: value
	}), []);
	const compact = gutter <= 0;
	const owned = items.filter((item) => item.owned);
	const layout = compact ? void 0 : stack(owned.map((item) => ({
		id: item.id,
		want: item.port[1] - MID,
		rank: item.id === active ? -1 : item.weight,
		height: sizes[item.id] ?? (item.id === active ? 168 : ROW)
	})), GAP, height - GAP, GAP, COUNTER);
	const left = right + SPACE, cardWidth = Math.max(160, gutter - SPACE - EDGE);
	const edge = Math.min(width - 4, 8 + (text ? rotateBox(text, angle)[2] * width : Math.max(width * .86, ...items.map((item) => item.port[0]))));
	const blocks = (0, react.useMemo)(() => displayBoxes(columns ?? [], angle, width, height), [
		columns,
		angle,
		width,
		height
	]);
	const places = owned.map((item) => columnEdge(item.port, blocks, edge - 8, right));
	const offsets = dotOffsets(owned.map((item, i) => [places[i].edge, item.port[1]]), compact ? 20 : 7, compact ? 12 : 4);
	const numbered = owned.flatMap((item, i) => compact || !places[i].wire ? [{
		item,
		place: places[i]
	}] : []);
	const spots = badgeSpots(numbered.map(({ item, place }) => ({
		edge: place.edge,
		room: place.room,
		y: item.port[1]
	})), right);
	const badges = numbered.map(({ item }, i) => ({
		...item,
		...spots[i]
	}));
	const state = (id) => id === active ? "active" : id === hovered ? "hot" : void 0;
	const paint = (0, react.useMemo)(() => ownPaint(items, [active, hovered]), [
		items,
		active,
		hovered
	]);
	const at = (box) => ({
		left: box[0] + ox,
		top: box[1] + oy,
		width: box[2] - box[0],
		height: box[3] - box[1]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.layer,
		"data-paper-layer": "",
		"data-angle": angle,
		children: [
			pending && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: paper_module_css_default.pending,
				"data-on-page": compact,
				style: compact ? {
					right: 8,
					top: 8
				} : {
					left: left + ox + 12,
					top: 12
				},
				role: "status",
				children: t(pending === "waiting" ? "pageWaiting" : "pageSkipped")
			}),
			items.map((item) => item.marks.map((mark, m) => mark.boxes.map((box, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
				className: paper_module_css_default.hit,
				"data-note": item.id,
				"data-mark": m === 0 && i === 0 ? item.id : void 0,
				style: at(box)
			}, `${item.id}:${m}:${i}`)))),
			items.map((item) => paint.get(item.id).map((boxes, m) => boxes.map((box, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
				className: paper_module_css_default.mark,
				"data-paint": item.id,
				"data-tone": item.marks[m].tone,
				"data-estimated": item.marks[m].estimated || void 0,
				"data-state": state(item.id),
				style: at(box)
			}, `${item.id}:${m}:${i}:paint`)))),
			badges.map(({ id, number, x, y, size, tight, tone }) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: paper_module_css_default.badge,
				"data-note": id,
				"data-tone": tone,
				"data-state": state(id),
				"data-tight": tight || void 0,
				style: {
					left: x + ox,
					top: y + oy,
					width: size,
					height: size,
					fontSize: size * .61,
					lineHeight: `${size}px`
				},
				children: number
			}, id)),
			layout && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
					className: paper_module_css_default.wires,
					width: right + gutter,
					height,
					style: {
						left: ox,
						top: oy
					},
					"aria-hidden": "true",
					children: layout.placed.map(({ id, y }) => {
						const index = owned.findIndex((item) => item.id === id), item = owned[index];
						if (!places[index].wire) return null;
						const from = [Math.max(places[index].edge + 8, item.port[0] + 6) + offsets[index], item.port[1]], to = [left, y + MID];
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("g", {
							"data-tone": item.tone,
							"data-state": state(id),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: wire(from, to) }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
									cx: from[0],
									cy: from[1],
									r: 3
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
									cx: to[0],
									cy: to[1],
									r: 2.5
								})
							]
						}, id);
					})
				}),
				layout.placed.map(({ id, y }) => {
					const item = owned.find((entry) => entry.id === id);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Fragment, { children: card(item, {
						y: y + oy,
						left: left + ox,
						width: cardWidth,
						open: id === active,
						hot: id === hovered,
						size
					}) }, id);
				}),
				layout.hidden.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: paper_module_css_default.counter,
					style: {
						top: layout.counter + GAP + oy,
						left: left + ox,
						width: cardWidth
					},
					onClick: () => more(layout.hidden),
					children: t("moreMarks", { n: layout.hidden.length })
				})
			] })
		]
	});
}
const PaperPage = (0, react.memo)(function PaperPage({ number, notes, numbers, context, visibleHeight: _shown, ...rest }) {
	const { angle, width, height } = rest;
	const items = (0, react.useMemo)(() => pageMarks(notes, number, numbers).filter((mark) => mark.boxes.length).map((mark) => {
		const boxes = displayBoxes(mark.boxes, angle, width, height);
		return {
			id: mark.note.id,
			number: mark.number,
			weight: mark.note.weight,
			tone: toneOf(mark.note.kind),
			owned: mark.first,
			port: markPort(boxes),
			marks: [{
				boxes,
				tone: toneOf(mark.note.kind),
				estimated: mark.note.place.certainty === "estimated"
			}]
		};
	}), [
		notes,
		number,
		numbers,
		angle,
		width,
		height
	]);
	const byId = (0, react.useMemo)(() => new Map(notes?.map((note) => [note.id, note])), [notes]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Margin, {
		...rest,
		items,
		t: context.t,
		card: (item, place) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NoteCard, {
			note: byId.get(item.id),
			number: item.number,
			context,
			...place
		})
	});
});

const VERDICT_TONES = {
	same: "green",
	variant: "orange",
	differs: "magenta",
	missing: "grey",
	extra: "grey"
};
function basename(path) {
	return path.split(/[\\/]/u).at(-1) || path;
}
function CodeBlock({ block, t }) {
	const marks = new Map(block.marks.map((mark) => [mark.line, mark]));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: require_buttons.classes(require_diff.editor_module_css_default.editor, paper_module_css_default.code),
		role: "group",
		"aria-label": block.path,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_buttons.classes(require_diff.editor_module_css_default.scroll, paper_module_css_default.codeScroll),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: paper_module_css_default.codeLines,
				children: block.rows.map((row, i) => {
					const line = row.new ?? row.old;
					const mark = line === void 0 ? void 0 : marks.get(line);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_buttons.classes(require_diff.editor_module_css_default.row, paper_module_css_default.codeRow),
						"data-line": line,
						"data-kind": row.kind,
						tabIndex: mark ? 0 : void 0,
						"data-tone": mark ? partTone(mark.part) : void 0,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: require_diff.editor_module_css_default.source,
							children: require_diff.lineSpans(row).map((span, n) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"data-token": span.token,
								"data-changed": span.changed || void 0,
								children: span.text
							}, n))
						}), mark && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: paper_module_css_default.chip,
							children: mark.label || (mark.part === void 0 ? t("notInPaper") : "")
						})]
					}, i);
				})
			})
		})
	});
}
function PairBody({ pair, context }) {
	const { t } = context;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.pairBody,
		children: [pair.code.map((block) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBlock, {
			block,
			t
		}, block.path)), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: paper_module_css_default.body,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: paper_module_css_default.text,
					children: context.render(pair.text)
				}),
				pair.verdict === "missing" && pair.searched?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
					className: paper_module_css_default.searched,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("searched", { n: pair.searched.length }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: pair.searched.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
						title: path,
						children: path
					}, path)) })]
				}) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: paper_module_css_default.note,
					children: t("pairChecked")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: paper_module_css_default.actions,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						disabled: context.busy,
						onClick: () => context.ask(pair),
						children: t("askThis")
					})
				})
			]
		})]
	});
}
function FileChip({ pair }) {
	const block = pair.code[0];
	if (!block) return null;
	const span = lineSpan(block.rows);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: paper_module_css_default.file,
		title: block.path,
		children: [
			basename(block.path),
			span && `:${span}`,
			pair.code.length > 1 && ` +${pair.code.length - 1}`
		]
	});
}
const CodePage = (0, react.memo)(function CodePage({ pairs, numbers, context, number: _page, visibleHeight: _shown, ...rest }) {
	const { angle, width, height } = rest;
	const items = (0, react.useMemo)(() => (pairs ?? []).flatMap((pair) => {
		const marks = pairMarks(pair).map((mark) => ({
			tone: mark.tone,
			boxes: displayBoxes(mark.boxes, angle, width, height)
		}));
		const place = pair.place?.anchor.parts.flatMap((part) => part.kind === "page" && part.page === pair.page ? part.boxes : []);
		const anchor = place?.length ? displayBoxes(place, angle, width, height) : marks.flatMap((mark) => mark.boxes);
		if (!anchor.length) return [];
		return [{
			id: pair.id,
			number: numbers.get(pair.id) ?? 0,
			weight: pair.verdict === "same" ? 2 : 1,
			tone: VERDICT_TONES[pair.verdict],
			marks,
			port: markPort(anchor),
			owned: true
		}];
	}), [
		pairs,
		numbers,
		angle,
		width,
		height
	]);
	const byId = (0, react.useMemo)(() => new Map(pairs?.map((pair) => [pair.id, pair])), [pairs]);
	const { t } = context;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Margin, {
		...rest,
		items,
		t,
		card: (item, place) => {
			const pair = byId.get(item.id);
			const block = pair.code[0], first = block?.marks[0]?.line ?? block?.rows[0]?.new ?? 1;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, {
				id: pair.id,
				number: item.number,
				tone: item.tone,
				title: pair.title,
				...place,
				activate: context.activate,
				aria: t("markLabel", {
					n: item.number,
					title: pair.title
				}),
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.verdict,
					"data-tone": VERDICT_TONES[pair.verdict],
					children: t(`verdict_${pair.verdict}`)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileChip, { pair })] }),
				extra: place.open && block ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => context.open(block.path, first),
					children: t("openFile")
				}) : void 0,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PairBody, {
					pair,
					context
				})
			});
		}
	});
});
const verdictTone = (pair) => VERDICT_TONES[pair.verdict];
function CodeEmpty({ t, panel, width, start }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.empty,
		"data-compact": width === void 0,
		style: width === void 0 ? void 0 : { width },
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("modeCode") }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("codeEmpty") }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				...start ? { onClick: start } : { popoverTarget: panel },
				"data-code-start": "",
				children: t("codeStart")
			})
		]
	});
}

function folderChoice(value) {
	const document = value.startsWith("document:");
	const folder = value.slice(document ? 9 : 7);
	return {
		...folder && { folder },
		...document && { root: "document" }
	};
}
function CodeStart(props) {
	const { t, picked, folders } = props;
	const [shown, setOpen] = (0, react.useState)(false);
	const open = props.side !== void 0 || shown;
	const options = ranges(props.rows, props.page, props.pageCount);
	const [choice, setChoice] = (0, react.useState)(picked.length ? "picked" : "section");
	const [from, setFrom] = (0, react.useState)(String(props.page));
	const [to, setTo] = (0, react.useState)(String(props.page));
	const [folder, setFolder] = (0, react.useState)("source:");
	const [plan, setPlan] = (0, react.useState)();
	const [problem, setProblem] = (0, react.useState)();
	const [starting, setStarting] = (0, react.useState)(false);
	const custom = Number.isInteger(+from) && Number.isInteger(+to) && +from >= 1 && +to >= +from && +to <= props.pageCount ? [+from, +to] : void 0;
	const picks = picked.length ? picked : void 0;
	const pickPages = picks ? [Math.min(...picks.map((pick) => pick.page)), Math.max(...picks.map((pick) => pick.page))] : void 0;
	const selected = choice === "picked" && !picks ? "section" : choice === "section" && !options.section ? "pages" : choice;
	const pages = selected === "picked" ? pickPages : selected === "section" ? options.section : custom ?? options.page;
	const allowed = selected !== "pages" || !!custom;
	const request = {
		pages,
		...selected === "picked" && { selections: picks.map((pick) => pick.selectionId) },
		...folderChoice(folder)
	};
	const key = JSON.stringify(request);
	(0, react.useEffect)(() => {
		if (!open || !allowed) return;
		const controller = new AbortController();
		setPlan("busy");
		props.plan(request, controller.signal).then((value) => {
			if (!controller.signal.aborted) setPlan(value);
		}).catch((_unavailable) => {
			if (!controller.signal.aborted) setPlan("failed");
		});
		return () => controller.abort();
	}, [
		open,
		allowed,
		key
	]);
	const model = plan && typeof plan === "object" ? plan.model : void 0;
	const folderName = request.folder ?? (request.root === "document" ? folders.document?.root : folders.root) ?? t("workspace");
	const range = (value) => value[0] === value[1] ? t("pageOne", { n: value[0] }) : t("pageRange", {
		a: value[0],
		b: value[1]
	});
	const body = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		picks && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: paper_module_css_default.choice,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "radio",
				name: props.id,
				checked: selected === "picked",
				onChange: () => setChoice("picked")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [t("pickedCount", { n: picks.length }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: picks.map((pick) => pick.label).join(" · ") })] })]
		}),
		options.section && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: paper_module_css_default.choice,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "radio",
				name: props.id,
				checked: selected === "section",
				onChange: () => setChoice("section")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [t("runSection"), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: [options.title ? `${options.title} · ` : "", range(options.section)] })] })]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: paper_module_css_default.choice,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "radio",
				name: props.id,
				checked: selected === "pages",
				onChange: () => setChoice("pages")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [t("runPages"), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: paper_module_css_default.span,
				onClick: () => setChoice("pages"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						"aria-label": t("fromPage"),
						inputMode: "numeric",
						value: from,
						onChange: (e) => setFrom(e.target.value.trim())
					}),
					"–",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						"aria-label": t("toPage"),
						inputMode: "numeric",
						value: to,
						onChange: (e) => setTo(e.target.value.trim())
					})
				]
			})] })]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: paper_module_css_default.folder,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("codeFolder") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
				value: folder,
				onChange: (e) => setFolder(e.target.value),
				children: folders.document ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [folders.root !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("optgroup", {
					label: t("folderSource"),
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: "source:",
						children: folders.root
					}), folders.folders.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: `source:${path}`,
						children: path
					}, path))]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("optgroup", {
					label: t("folderDocument"),
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: "document:",
						children: folders.document.root
					}), folders.document.folders.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: `document:${path}`,
						children: path
					}, path))]
				})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value: "source:",
					children: folders.root ?? t("workspace")
				}), folders.folders.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
					value: `source:${path}`,
					children: path
				}, path))] })
			})]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Where, {
			t,
			where: props.where
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: paper_module_css_default.facts,
			"aria-live": "polite",
			children: [!allowed ? null : plan === "busy" || plan === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("estimating") }) : plan === "failed" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("start_failed") }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: model ? planLine(t, props.modelName(model), range(pages), folderName) : t("noModel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("codeReads") })]
		}),
		problem && problem !== "started" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: paper_module_css_default.problem,
			role: "alert",
			children: t(FAILURES[problem])
		}),
		props.running && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: paper_module_css_default.hint,
			children: t("runBusy")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: paper_module_css_default.panelActions,
			children: [picks ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: props.clearPicked,
				children: t("clearPicked")
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				disabled: starting || props.running || !model || !allowed || props.where.busy,
				onClick: () => {
					setStarting(true);
					setProblem(void 0);
					props.start(request).catch((_failed) => "failed").then((result) => {
						setStarting(false);
						if (result === "started") {
							props.clearPicked();
							if (props.side) props.side();
							else document.getElementById(props.id)?.hidePopover();
						} else setProblem(result);
					});
				},
				children: t(starting ? "runStarting" : "codeStart")
			})]
		}),
		props.children
	] });
	if (props.side) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: paper_module_css_default.side,
		"aria-label": t("codeTitle"),
		"data-citer-start": "code",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: paper_module_css_default.sideHead,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("codeTitle") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
					label: t("close"),
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 4l8 8m0-8-8 8" }) }),
					onClick: props.side
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: paper_module_css_default.about,
				children: t("codeEmpty")
			}),
			body
		]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		id: props.id,
		role: "dialog",
		"aria-label": t("codeTitle"),
		className: paper_module_css_default.panel,
		popover: "auto",
		onBeforeToggle: (event) => {
			if (event.newState !== "open") return;
			const rect = props.anchor()?.getBoundingClientRect();
			if (rect) placePanel(event.currentTarget.style, rect, "left");
			if (picked.length) setChoice("picked");
			setFrom(String(props.page));
			setTo(String(props.page));
		},
		onToggle: (event) => {
			setOpen(event.newState === "open");
			if (event.newState !== "open") setProblem(void 0);
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("codeTitle") }), body]
	});
}

function Outcome({ t, set, width, again }) {
	const [closed, setClosed] = (0, react.useState)();
	const said = explain(t, set);
	if (!said || closed === set.id) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: paper_module_css_default.empty,
		"data-compact": width === void 0,
		style: width === void 0 ? void 0 : { width },
		role: "status",
		"data-citer-outcome": "",
		children: [
			said.text.map((line) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: line }, line)),
			said.searched && said.searched.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				className: paper_module_css_default.searched,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("outcome_searched", { n: said.searched.length }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: said.searched.map((file) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: file }, file)) })]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: paper_module_css_default.panelActions,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					variant: "primary",
					onClick: again,
					children: t(said.next)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => setClosed(set.id),
					children: t("close")
				})]
			})
		]
	});
}

const KEY = "citeciter.reader.runs";
function storage() {
	try {
		return window.localStorage;
	} catch (_blocked) {
		return;
	}
}
function rows(store) {
	try {
		const value = JSON.parse(store?.getItem(KEY) ?? "[]");
		return Array.isArray(value) ? value.filter((row) => typeof row?.[0] === "string" && typeof row[1] === "object" && row[1] !== null) : [];
	} catch (_corrupt) {
		return [];
	}
}
function choice(kept) {
	if (!kept) return ALL;
	const hidden = Array.isArray(kept.hidden) ? kept.hidden.filter((id) => typeof id === "string") : [];
	return {
		hidden: new Set(hidden),
		solo: typeof kept.solo === "string" ? kept.solo : void 0,
		off: false
	};
}
function readChoices(documentId, store = storage()) {
	const kept = rows(store).find((row) => row[0] === documentId)?.[1];
	return {
		notes: choice(kept?.notes),
		code: choice(kept?.code)
	};
}
function writeChoices(documentId, choices, store = storage()) {
	const kept = rows(store).filter((row) => row[0] !== documentId);
	const row = ({ hidden, solo }) => ({
		hidden: [...hidden].slice(-50),
		...solo && { solo }
	});
	if ([choices.notes, choices.code].some((item) => item.hidden.size || item.solo)) kept.push([documentId, {
		notes: row(choices.notes),
		code: row(choices.code)
	}]);
	try {
		store?.setItem(KEY, JSON.stringify(kept.slice(-60)));
	} catch (_quota) {}
}

function usePaper(client, handle, sourceId, enabled, edition, link, retry = (run) => run(handle)) {
	const [sets, setSets] = (0, react.useState)([]);
	const [available, setAvailable] = (0, react.useState)(false);
	const [chosen, setChoice] = (0, react.useState)(() => readChoices(edition.documentId));
	const [folders, setFolders] = (0, react.useState)({
		root: null,
		folders: [],
		code: false
	});
	const [topic, setTopic] = (0, react.useState)(null);
	const [lost, setLost] = (0, react.useState)();
	const { documentId, revision } = edition;
	const kept = (0, react.useRef)(chosen);
	(0, react.useEffect)(() => {
		if (kept.current === chosen) return;
		kept.current = chosen;
		writeChoices(documentId, chosen);
	}, [chosen, documentId]);
	const choice = (0, react.useMemo)(() => ({
		notes: present(chosen.notes, sets),
		code: present(chosen.code, sets)
	}), [chosen, sets]);
	(0, react.useEffect)(() => {
		if (!enabled) return;
		const controller = new AbortController(), { signal } = controller;
		client.follow("paperFollow", {
			handle,
			sourceId
		}, signal, (frame) => {
			setAvailable(true);
			if (frame.type === "topic") setTopic(frame.topic);
			else setSets((old) => applyFrame(old, frame));
		}).catch((_unavailable) => {
			if (!signal.aborted) setAvailable(false);
		});
		client.paper("paperFolders", {
			sourceId,
			handle
		}, signal).then((value) => {
			if (!signal.aborted) setFolders(value);
		}).catch((_noWorkspace) => void 0);
		return () => controller.abort();
	}, [
		client,
		handle,
		sourceId,
		enabled,
		documentId,
		revision
	]);
	const marks = (0, react.useMemo)(() => visible(sets, "notes", choice.notes), [sets, choice.notes]);
	const code = (0, react.useMemo)(() => visible(sets, "code", choice.code), [sets, choice.code]);
	const listed = (0, react.useMemo)(() => [...sets].sort((a, b) => b.createdAt - a.createdAt), [sets]);
	const groups = (0, react.useMemo)(() => ({
		notes: listed.filter((set) => set.kind === "notes"),
		code: listed.filter((set) => set.kind === "code")
	}), [listed]);
	const topicId = link === "new" ? void 0 : link ?? topic?.topicId;
	const target = (0, react.useMemo)(() => topicId === void 0 ? "new" : { topicId }, [topicId]);
	return {
		available,
		marks,
		code,
		choice,
		folders,
		topic,
		topicId,
		groups,
		lost,
		dismissLost: () => setLost(void 0),
		plan: (0, react.useCallback)(async (range, signal) => retry((current) => client.paper("paperPlan", {
			handle: current,
			pages: range,
			...topicId && { topicId }
		}, signal)), [
			client,
			retry,
			topicId
		]),
		planCode: (0, react.useCallback)(async (request, signal) => retry((current) => client.paper("paperPlan", {
			handle: current,
			kind: "code",
			...request,
			...topicId && { topicId }
		}, signal)), [
			client,
			retry,
			topicId
		]),
		start: (0, react.useCallback)(async (range, language, saved, code) => {
			const kind = code ? "code" : "notes";
			const requestId = require_new_id.newId();
			const result = await retry((current) => client.paper("paperStart", {
				requestId,
				handle: current,
				sourceId,
				kind,
				target,
				language,
				...code,
				pages: range
			}));
			if (!result.accepted) return result.reason;
			if (linksRun(result, sourceId)) client.links.set(sourceId, saved.documentId, result.topicId);
			const set = result.set;
			if (!set || set.documentId !== saved.documentId || set.revision !== saved.revision) {
				setLost(result.topicId);
				return "started";
			}
			setLost(void 0);
			setSets((old) => old.some((item) => item.id === set.id) ? old : [...old, {
				...set,
				notes: [],
				pairs: []
			}]);
			setChoice((old) => ({
				...old,
				[kind]: {
					hidden: without(old[kind].hidden, result.id),
					off: false
				}
			}));
			return "started";
		}, [
			client,
			retry,
			sourceId,
			target
		]),
		stop: (0, react.useCallback)((id) => {
			const set = sets.find((item) => item.id === id);
			if (set) client.paper("paperStop", {
				topicId: set.topicId,
				id
			}).catch((_ended) => void 0);
		}, [client, sets]),
		toggle: (0, react.useCallback)((kind, id, show) => setChoice((old) => {
			const was = old[kind];
			return {
				...old,
				[kind]: show ? {
					hidden: without(was.hidden, id),
					solo: was.solo === id ? id : void 0,
					off: false
				} : {
					...was,
					hidden: new Set(was.hidden).add(id),
					solo: was.solo === id ? void 0 : was.solo
				}
			};
		}), []),
		solo: (0, react.useCallback)((kind, id) => setChoice((old) => ({
			...old,
			[kind]: id === void 0 ? {
				...old[kind],
				solo: void 0,
				off: false
			} : {
				hidden: without(old[kind].hidden, id),
				solo: id,
				off: false
			}
		})), []),
		original: (0, react.useCallback)((kind, off) => setChoice((old) => {
			const was = old[kind], back = sets.some((set) => set.kind === kind && !was.hidden.has(set.id) && (was.solo === void 0 || was.solo === set.id));
			return {
				...old,
				[kind]: off ? {
					...was,
					off
				} : back ? {
					...was,
					off
				} : ALL
			};
		}), [sets]),
		remove: (0, react.useCallback)(async (id) => {
			const set = sets.find((item) => item.id === id);
			if (set) await client.paper("paperRemove", {
				topicId: set.topicId,
				id
			});
		}, [client, sets])
	};
}
function without(set, id) {
	if (!set.has(id)) return set;
	const next = new Set(set);
	next.delete(id);
	return next;
}

var page_exports = /* @__PURE__ */ require_board_page.__exportAll({ default: () => ReaderPage });
const handleGone = (failure) => failure instanceof Error && failure.message.includes("Reader handle unavailable");
const reasonOf = (t, failure) => {
	if (require_streams.unreachable(failure)) return ` (${t("unreachable")})`;
	const message = failure instanceof Error ? failure.message.trim() : "";
	return message === "" || message === "Draft unavailable" ? "" : ` (${message.slice(0, 160)})`;
};
async function base64(blob) {
	const data = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
	return btoa(binary);
}
function Library({ client, sourceId, entry, t, portal }) {
	const [rows, setRows] = (0, react.useState)();
	const [removing, setRemoving] = (0, react.useState)();
	const [failed, setFailed] = (0, react.useState)(false);
	const [progress, setProgress] = (0, react.useState)();
	const [query, setQuery] = (0, react.useState)("");
	const input = (0, react.useRef)(null);
	const upload = (0, react.useRef)(void 0);
	(0, react.useEffect)(() => {
		const controller = new AbortController();
		client.follow("library", {}, controller.signal, (frame) => {
			if (frame.type === "baseline") setRows(frame.documents);
			else if (frame.type === "remove") setRows((current) => current?.filter((row) => row.edition.documentId !== frame.documentId));
			else setRows((current) => [frame.document, ...current?.filter((row) => row.edition.documentId !== frame.document.edition.documentId) ?? []]);
		}).catch((_streamFailure) => {
			if (!controller.signal.aborted) setFailed(true);
		});
		return () => {
			controller.abort();
			upload.current?.abort();
		};
	}, [client]);
	async function add(file) {
		const format = require_reader.readerFormat(file.name);
		if (!format || upload.current) {
			setFailed(true);
			return;
		}
		const { signal } = upload.current = new AbortController();
		setProgress(0);
		setFailed(false);
		let uploadId;
		try {
			let state = await client.call("importBegin", {
				requestId: require_new_id.newId(),
				format,
				name: file.name,
				size: file.size
			}, signal);
			uploadId = state.uploadId;
			while (state.nextByte < file.size) {
				const offset = state.nextByte;
				const bytes = await base64(file.slice(offset, offset + state.maxChunk));
				state = await client.call("importPut", {
					uploadId,
					offset,
					base64: bytes
				}, signal);
				if (state.nextByte <= offset || state.nextByte > file.size) throw new Error("Invalid upload acknowledgement");
				setProgress(Math.round(100 * state.nextByte / file.size));
			}
			const edition = await client.call("importFinish", { uploadId }, signal);
			uploadId = void 0;
			if (!signal.aborted) entry.openDocument(sourceId, edition.documentId, edition.revision);
		} catch (failure) {
			if (uploadId) await client.call("importCancel", { uploadId }).catch((_disconnected) => void 0);
			if (!signal.aborted) setFailed(pdfLimit(failure) ?? true);
		} finally {
			upload.current = void 0;
			setProgress(void 0);
		}
	}
	const matches = rows?.filter((row) => row.edition.title.toLowerCase().includes(query.toLowerCase()));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: page_module_css_default.library,
		"data-citer-library": "",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: page_module_css_default.column,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: page_module_css_default.libraryBar,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("library") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							ref: input,
							type: "file",
							accept: ".pdf,.txt,.md,.markdown",
							hidden: true,
							onChange: (event) => {
								const file = event.currentTarget.files?.[0];
								event.currentTarget.value = "";
								if (file) add(file);
							}
						}),
						progress === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							variant: "primary",
							size: "sm",
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
							onClick: () => input.current?.click(),
							children: t("importFile")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							onClick: () => upload.current?.abort(),
							children: t("cancel")
						})
					]
				}),
				progress !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: page_module_css_default.upload,
					role: "status",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
						t("uploading"),
						" · ",
						progress,
						"%"
					] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("progress", {
						max: 100,
						value: progress
					})]
				}),
				failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "alert",
					className: page_module_css_default.error,
					children: t(failed === true ? "failedAction" : failed)
				}),
				rows?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					className: page_module_css_default.search,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						"aria-label": t("searchBooks"),
						placeholder: t("searchBooks"),
						value: query,
						onChange: (event) => setQuery(event.target.value)
					})]
				}), !matches?.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: page_module_css_default.muted,
					children: t("none")
				})] }) : !failed && (rows ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: page_module_css_default.status,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: page_module_css_default.symbol,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("emptyTitle") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("empty") })
					]
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStatus, {
					t,
					message: t("loading")
				})),
				matches?.map(({ edition, progress, folder, readAt, indexing }) => {
					const segments = edition.title.split(/[\\/]/u);
					const name = segments.at(-1) || edition.title;
					const parent = folder ?? segments.at(-2);
					const format = edition.format === "text" ? t("text") : edition.format === "markdown" ? "Markdown" : "PDF";
					return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: page_module_css_default.book,
						children: removing === edition.documentId ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("confirm") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								onClick: () => setRemoving(void 0),
								children: t("cancel")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								variant: "danger",
								size: "sm",
								onClick: () => {
									client.call("readerDelete", {
										documentId: edition.documentId,
										revision: edition.revision,
										confirm: edition.documentId
									}).catch((_failed) => setFailed(true)).finally(() => setRemoving(void 0));
								},
								children: t("remove")
							})
						] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: page_module_css_default.bookOpen,
							onClick: () => entry.openDocument(sourceId, edition.documentId, edition.revision, void 0, name),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DocumentIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
									title: name,
									children: name
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: [
									format,
									edition.pageCount && t(edition.pageCount === 1 ? "onePage" : "pageCount", { n: edition.pageCount }),
									parent,
									readAt && lastRead(t, readAt, Date.now())
								].filter(Boolean).join(" · ") }),
								progress.pending > 0 && (indexing ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: [
									t("indexing"),
									" ",
									progress.indexed,
									"/",
									progress.total
								] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("progress", {
									"aria-label": t("indexing"),
									value: progress.indexed,
									max: progress.total
								})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t("indexPart", {
									n: progress.indexed,
									total: progress.total
								}) }))
							] })]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DeleteIcon, {}),
							portal,
							label: t("remove"),
							onClick: () => setRemoving(edition.documentId)
						})] })
					}, edition.documentId);
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: page_module_css_default.muted,
					children: t("disclosure")
				})
			]
		})
	});
}
let cachedWorker;
function codeSummary(pairs, t) {
	const matched = pairs.filter((pair) => pair.verdict !== "missing" && pair.verdict !== "extra").length;
	const extra = pairs.filter((pair) => pair.verdict === "extra" || pair.code.some((block) => block.marks.some((mark) => mark.part === void 0))).length;
	return extra ? t("codeSummaryExtra", {
		n: matched,
		m: extra
	}) : t("codeSummary", { n: matched });
}
const renderMath = (tex) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.FenceMathBlock, { code: tex });
function destinationTarget(hint, revision) {
	if (hint?.anchor) return {
		revision,
		anchor: hint.anchor
	};
	if (hint?.page) return {
		revision,
		unit: hint.page
	};
}
const NARROW = 660;
const WIDE = 1200;
const CONTENTS = 208;
const SIDE = 300;
const TOPIC_ICON = 900;
function useWidth() {
	const [width, setWidth] = (0, react.useState)(0);
	const observer = (0, react.useRef)(void 0);
	return [width, (0, react.useCallback)((node) => {
		observer.current?.disconnect();
		if (!node) return;
		observer.current = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
		observer.current.observe(node);
	}, [])];
}
function Preview({ crop }) {
	const [url, setUrl] = (0, react.useState)();
	(0, react.useEffect)(() => {
		const url = URL.createObjectURL(crop.blob);
		setUrl(url);
		return () => URL.revokeObjectURL(url);
	}, [crop]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
		className: page_module_css_default.preview,
		src: url,
		alt: ""
	});
}
function Reader(props) {
	const { client, document: info, t, entry, sourceId, update, portal } = props;
	const { edition, handle } = info;
	const { reopen, held } = props;
	const withHandle = (0, react.useCallback)(async (run) => {
		const used = held.current ?? handle;
		try {
			return await run(used);
		} catch (failure) {
			if (!handleGone(failure)) throw failure;
			return run(held.current !== void 0 && held.current !== used ? held.current : (await reopen()).handle);
		}
	}, [
		reopen,
		held,
		handle
	]);
	const call = (0, react.useMemo)(() => (method, input, signal) => withHandle((current) => client.call(method, "handle" in input ? {
		...input,
		handle: current
	} : input, signal)), [client, withHandle]);
	const life = (0, react.useRef)(void 0);
	(0, react.useEffect)(() => {
		const controller = new AbortController();
		life.current = controller;
		return () => controller.abort();
	}, []);
	const fixed = edition.layout === "fixed";
	const [rail, setRail] = (0, react.useState)();
	const [outline, setOutline] = (0, react.useState)();
	const [flow, setFlow] = (0, react.useState)();
	const [selection, setSelection] = (0, react.useState)();
	const [crop, setCrop] = (0, react.useState)();
	const [region, setRegion] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)();
	const [working, setWorking] = (0, react.useState)(false);
	const [searching, setSearching] = (0, react.useState)(false);
	const [rendered, setRendered] = (0, react.useState)(false);
	const [visible$1, setVisible] = (0, react.useState)(1);
	const [zoom, setZoom] = (0, react.useState)(info.place?.zoom ?? "fit");
	const [zoomed, setZoomed] = (0, react.useState)(false);
	const [pageWide, setPageWide] = (0, react.useState)(0);
	const [rotation, setRotation] = (0, react.useState)(info.place?.rotation ?? 0);
	const [target, setTarget] = (0, react.useState)(() => destinationTarget(fresh(props.destination), 1) ?? (info.place ? {
		revision: 1,
		place: info.place
	} : void 0));
	const [results, setResults] = (0, react.useState)();
	const [query, setQuery] = (0, react.useState)("");
	const [note, setNote] = (0, react.useState)("");
	const nav = (0, react.useRef)(1), seq = (0, react.useRef)(0), last = (0, react.useRef)(info.place);
	const history = (0, react.useRef)([]);
	const [hasBack, setBack] = (0, react.useState)(false);
	const teaching = (0, react.useSyncExternalStore)(client.teaching.subscribe, client.teaching.getSnapshot);
	const [frameWidth, frameRef] = useWidth();
	const linked = (0, react.useSyncExternalStore)(client.links.subscribe, () => client.links.get(sourceId, edition.documentId));
	const deleted = (0, react.useSyncExternalStore)(client.links.subscribe, () => client.links.lost(sourceId, edition.documentId));
	const feed = props.feeds.get(sourceId);
	const topicList = (0, react.useSyncExternalStore)(feed.subscribe, () => feed.getSnapshot().topics);
	const topicRows = topicList.topics;
	const usable = (0, react.useMemo)(() => linkedTopic(topicRows, topicList.loaded, linked, deleted !== void 0), [
		topicRows,
		topicList.loaded,
		linked,
		deleted
	]);
	const paper = usePaper(client, handle, sourceId, fixed, edition, usable.link, withHandle);
	const link = (0, react.useCallback)((topicId) => client.links.set(sourceId, edition.documentId, topicId), [
		client,
		sourceId,
		edition.documentId
	]);
	const lossKey = usable.loss && `${usable.loss} ${linked ?? deleted}`;
	const [quiet, setQuiet] = (0, react.useState)();
	const topicRow = paper.topicId === void 0 ? void 0 : topicRows.find((row) => row.topicId === paper.topicId);
	const topicName = paper.topicId === void 0 ? void 0 : require_title.topicTitle(topicRow ?? (paper.topic?.topicId === paper.topicId ? paper.topic : void 0), t("untitledTopic"));
	const where = {
		title: topicName,
		busy: topicRow?.running === true,
		useNew: paper.topicId === void 0 ? void 0 : () => link("new")
	};
	const draftTarget = () => paper.topicId ? { topicId: paper.topicId } : true;
	const topicLink = {
		title: topicName ?? t("fresh"),
		topicId: paper.topicId,
		go: () => {
			if (paper.topicId) openTopic(paper.topicId);
		},
		choices: topicChoices(topicRows, paper.topicId, t("untitledTopic")),
		choose: link
	};
	const openTopic = (topicId) => props.openTopic(sourceId, topicId);
	const openRun = (set) => props.openTopic(set.origin?.sourceId ?? sourceId, set.topicId);
	const [active, setActive] = (0, react.useState)();
	const [hovered, setHovered] = (0, react.useState)();
	const [kept, setKept] = (0, react.useState)(/* @__PURE__ */ new Set());
	const [contentsOpen, setContentsOpen] = (0, react.useState)(true);
	const [mode, setMode] = (0, react.useState)(fresh(props.destination)?.code ? "code" : "read");
	const [trim, setTrim] = (0, react.useState)();
	const onText = (0, react.useCallback)((text, width) => setTrim((old) => {
		if (old !== void 0) return old;
		const pad = 24 / width, left = Math.max(0, text[0] - pad), right = Math.min(1, text[2] + pad);
		return right - left < .92 ? {
			left,
			right
		} : null;
	}), []);
	const [picked, setPicked] = (0, react.useState)([]);
	const onStage = props.stage === true;
	const [side, setSideState] = (0, react.useState)();
	const [endedHere, setEndedHere] = (0, react.useState)();
	const writingHere = (0, react.useRef)(/* @__PURE__ */ new Set());
	const setSide = (value) => {
		setEndedHere(void 0);
		setSideState(value);
	};
	const codePanel = (0, react.useId)();
	const viewer = (0, react.useRef)(null);
	const field = (0, react.useRef)(null), searchField = (0, react.useRef)(null);
	const search = (0, react.useRef)(void 0);
	const runPanel = (0, react.useRef)(null);
	const current = (0, react.useRef)(void 0);
	const renderer = (0, react.useRef)(void 0);
	const onRenderer = (0, react.useCallback)((render) => {
		renderer.current = render;
	}, []);
	const bytes = (0, react.useCallback)((offset, length, signal) => call("readerBytes", {
		handle,
		offset,
		length
	}, signal), [call, handle]);
	const assets = {
		version: require_model.PDF_ASSET_VERSION,
		workerSource: async (signal) => cachedWorker ??= new TextDecoder().decode(await call("readerAsset", {
			kind: "worker",
			filename: "pdf.worker.min.mjs"
		}, signal)),
		fetchBinary: (kind, filename, signal) => call("readerAsset", {
			kind,
			filename
		}, signal)
	};
	const remember = () => {
		if (last.current) {
			history.current = [...history.current.slice(-15), last.current];
			setBack(true);
		}
	};
	const navigate = (unit) => {
		remember();
		setTarget({
			revision: ++nav.current,
			unit
		});
		setRail(void 0);
	};
	const show = (anchor) => {
		remember();
		setTarget({
			revision: ++nav.current,
			anchor
		});
		setRail(void 0);
	};
	(0, react.useEffect)(() => {
		const hint = takeHint(props.destination);
		if (!hint) return;
		const next = destinationTarget(hint, ++nav.current);
		if (next) setTarget(next);
		if (hint.code) setMode("code");
		if (hint.topicId) link(hint.topicId);
	}, [props.revision]);
	(0, react.useEffect)(() => {
		const controller = new AbortController(), { signal } = controller;
		current.current = controller;
		function unavailable(failure) {
			if (!signal.aborted) setError(t("failed") + reasonOf(t, failure));
		}
		call("readerOutline", { handle }, signal).then(setOutline).catch(unavailable);
		if (!fixed) (async () => {
			const data = new Uint8Array(edition.bytes);
			for (let i = 0; i < data.length; i += require_reader.BYTE_WINDOW) data.set(await bytes(i, Math.min(require_reader.BYTE_WINDOW, data.length - i), signal), i);
			signal.throwIfAborted();
			setFlow(buildFlow(decodeFlow(data), edition.format === "text" ? "text" : "markdown"));
		})().catch(unavailable);
		return () => {
			controller.abort();
			search.current?.abort();
		};
	}, [
		call,
		fixed,
		edition.documentId,
		edition.revision
	]);
	(0, react.useEffect)(() => {
		const controller = new AbortController(), { signal } = controller;
		client.follow("readerFollow", { handle }, signal, (job) => {
			if (job.type === "deleted") {
				setError(t("unavailable"));
				controller.abort();
				return;
			}
			if (job.type !== "crop") return;
			const render = renderer.current;
			(render ? render(job.page, job.box, job.detail, signal).then((value) => base64(value.blob)).catch((_failure) => null) : Promise.resolve(null)).then((value) => call("readerCrop", {
				handle,
				jobId: job.jobId,
				png: value
			}, signal)).catch((_expired) => void 0);
		}).catch((failure) => {
			if (signal.aborted) return;
			if (handleGone(failure)) reopen().catch((_shownByPage) => void 0);
			else setError(t("failed") + reasonOf(t, failure));
		});
		return () => controller.abort();
	}, [
		client,
		handle,
		reopen
	]);
	(0, react.useEffect)(() => {
		if (!rendered || !fixed || info.transient || info.cover) return;
		const controller = new AbortController(), { signal } = controller;
		(async () => {
			const render = renderer.current;
			if (!render) return;
			const bitmap = await createImageBitmap((await render(1, [
				0,
				0,
				1,
				1
			], "overview", signal)).blob);
			const canvas = document.createElement("canvas");
			canvas.width = 240;
			canvas.height = Math.max(1, Math.min(960, Math.round(bitmap.height * 240 / bitmap.width)));
			canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			bitmap.close();
			const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
			if (!png || signal.aborted) return;
			await call("readerCoverPut", {
				documentId: edition.documentId,
				revision: edition.revision,
				base64: await base64(png)
			}, signal);
		})().catch((_noCover) => void 0);
		return () => controller.abort();
	}, [
		rendered,
		fixed,
		info.transient,
		info.cover,
		edition.documentId,
		edition.revision
	]);
	function place(seen) {
		const place = {
			...seen,
			zoom
		};
		last.current = place;
		if (!info.transient) call("readerPlace", {
			handle,
			place,
			seq: ++seq.current
		}).catch((_closed) => void 0);
	}
	const drawn = rendered || flow !== void 0;
	(0, react.useEffect)(() => {
		if (!drawn) return;
		const { documentId, revision, rendition } = edition;
		place({
			...last.current ?? {
				documentId,
				revision,
				rendition,
				unit: flow?.unit(0) ?? 1,
				yFraction: 0,
				zoom,
				rotation
			},
			updatedAt: Date.now()
		});
	}, [drawn]);
	function jump(event) {
		event.preventDefault();
		const raw = field.current.value.trim();
		const unit = fixed ? resolvePage(raw.replace(/^:/u, ""), edition.pageCount, outline?.labels, raw.startsWith(":")) : flow && Number.isInteger(+raw) && +raw > 0 && +raw <= flow.length ? flow.unit(+raw - 1) : void 0;
		if (unit !== void 0) {
			navigate(unit);
			field.current.value = "";
			setError(void 0);
		} else setError(t("failedAction"));
	}
	function find(next) {
		if (!query.trim()) return;
		search.current?.abort();
		const controller = search.current = new AbortController();
		setSearching(true);
		call("readerFind", {
			handle,
			query: {
				query: query.trim(),
				limit: 10
			},
			cursor: next
		}, controller.signal).then((result) => {
			if (!controller.signal.aborted) setResults(result);
		}).catch((_failure) => {
			if (!controller.signal.aborted) setError(t("failedAction"));
		}).finally(() => {
			if (search.current === controller) setSearching(false);
		});
	}
	const selectedUnits = selection ? selectionLabel(t, flow, selection) : "";
	const preview = crop?.anchor === selection ? crop : void 0;
	const regionSelected = !!selection && !selection.parts[0]?.quote;
	async function act(intent) {
		const signal = life.current?.signal;
		if (!signal || working) return;
		setWorking(true);
		setError(void 0);
		try {
			const saved = info.transient ? await call("readerSave", { handle }, signal) : info;
			if (saved !== info) update(saved);
			if (!selection || intent === "save") return;
			const selected = anchor(saved.edition, selection.parts);
			if (intent === "highlight") {
				const id = require_new_id.newId();
				const { notes } = await call("readerNote", {
					handle,
					id,
					expectedRev: 0,
					note: {
						id,
						anchor: selected,
						kind: note.trim() ? "note" : "highlight",
						body: note.trim(),
						rev: 0,
						updatedAt: Date.now()
					}
				}, signal);
				update({
					...saved,
					notes
				});
				setTarget({
					revision: ++nav.current,
					anchor: selected
				});
				setNote("");
				setRail("notes");
			} else {
				const png = preview ? await base64(preview.blob) : void 0;
				const valid = await call("readerValidate", {
					handle,
					anchor: selected,
					png
				}, signal);
				if (intent === "teach") {
					const request = await client.prepare(sourceId, valid, "ask", draftTarget(), signal, selectedUnits);
					link(request.topicId);
					if (!await client.teach(request)) return;
				} else link(await client.draft(sourceId, valid, intent, draftTarget(), signal, selectedUnits));
			}
			setSelection(void 0);
			setCrop(void 0);
			setRegion(false);
		} catch (failure) {
			if (!signal.aborted) setError((intent === "ask" || intent === "quote" ? t("issue") : t(intent === "teach" ? "teachIssue" : "failedAction")) + reasonOf(t, failure));
		} finally {
			setWorking(false);
		}
	}
	const openFind = () => {
		setRail("find");
		searchField.current?.focus();
	};
	const page = typeof visible$1 === "number" ? visible$1 : (flow?.index(visible$1) ?? 0) + 1;
	const rows = (0, react.useMemo)(() => outlineRows(outline?.outline ?? []), [outline]);
	const marks = paper.marks, code = paper.code;
	const codeLive = paper.groups.code.find((item) => item.state === "writing");
	const wide = frameWidth >= WIDE;
	const canCode = fixed && (paper.groups.code.length > 0 || paper.folders.code || paper.folders.document?.code === true);
	const coding = canCode && mode === "code";
	const marking = fixed && marks.sets.length > 0 && !coding;
	const contents = fixed && wide && contentsOpen && !rail && rows.length > 0 && !coding;
	const sideOpen = onStage && side !== void 0;
	const room = frameWidth - (contents ? CONTENTS : 0) - (rail ? Math.min(frameWidth * .34, 260) : 0) - (sideOpen ? Math.min(SIDE, frameWidth * .46) : 0);
	const shownZoom = onStage && (marking || coding) && !zoomed ? "fit" : zoom;
	const cards = coding ? Math.round(Math.min(680, Math.max(320, room * .46))) : marking ? wide ? 360 : Math.round(Math.min(360, Math.max(260, room * .4))) : 0;
	const compact = frameWidth > 0 && (room < NARROW || shownZoom !== "fit" && pageWide > 0 && pageWide + 24 + cards > room);
	const gutter = compact ? 0 : cards;
	const dots = (0, react.useMemo)(() => outlineDots(rows, marks.notes), [rows, marks.notes]);
	const numbers = (0, react.useMemo)(() => numbering(marks.notes), [marks.notes]);
	const readPages = (0, react.useMemo)(() => new Set(visible(paper.groups.notes, "notes", ALL).owner.keys()), [paper.groups.notes]);
	const markCount = (0, react.useMemo)(() => {
		const back = visible(paper.groups.notes, "notes", {
			...paper.choice.notes,
			off: false
		});
		return (back.notes.length ? back : visible(paper.groups.notes, "notes", ALL)).notes.length;
	}, [paper.groups.notes, paper.choice.notes]);
	const pairNumbers = (0, react.useMemo)(() => new Map(pairOrder(code.pairs).map((pair, i) => [pair.id, i + 1])), [code.pairs]);
	async function paperDraft(note, explain) {
		const signal = life.current?.signal;
		if (!signal || working || !marks.sets.length) return;
		setWorking(true);
		setError(void 0);
		try {
			const valid = await call("readerValidate", {
				handle,
				anchor: note.place.anchor
			}, signal);
			const where = selectionLabel(t, flow, note.place.anchor);
			const prompt = explain ? t("explainPrompt", { title: note.title }) : void 0;
			link(await client.draft(sourceId, valid, "quote", draftTarget(), signal, where, prompt));
		} catch (failure) {
			if (!signal.aborted) setError(t("issue") + reasonOf(t, failure));
		} finally {
			setWorking(false);
		}
	}
	async function keep(note) {
		const signal = life.current?.signal;
		if (!signal || working) return;
		setWorking(true);
		setError(void 0);
		try {
			const saved = info.transient ? await call("readerSave", { handle }, signal) : info;
			const id = require_new_id.newId();
			const { notes } = await call("readerNote", {
				handle,
				id,
				expectedRev: 0,
				note: {
					id,
					anchor: anchor(saved.edition, note.place.anchor.parts),
					kind: "note",
					body: `${note.title}\n${note.text}`,
					rev: 0,
					updatedAt: Date.now()
				}
			}, signal);
			update({
				...saved,
				notes
			});
			setKept((old) => new Set(old).add(note.id));
		} catch (failure) {
			if (!signal.aborted) setError(t("failedAction") + reasonOf(t, failure));
		} finally {
			setWorking(false);
		}
	}
	async function askPair(pair) {
		const signal = life.current?.signal;
		if (!signal || working || !pair.place) return;
		setWorking(true);
		setError(void 0);
		try {
			const valid = await call("readerValidate", {
				handle,
				anchor: pair.place.anchor
			}, signal);
			link(await client.draft(sourceId, valid, "quote", draftTarget(), signal, selectionLabel(t, flow, pair.place.anchor)));
		} catch (failure) {
			if (!signal.aborted) setError(t("issue") + reasonOf(t, failure));
		} finally {
			setWorking(false);
		}
	}
	async function pick() {
		const signal = life.current?.signal;
		if (!signal || working || !selection || picked.length >= 12) return;
		setWorking(true);
		setError(void 0);
		try {
			const saved = info.transient ? await call("readerSave", { handle }, signal) : info;
			if (saved !== info) update(saved);
			const png = preview ? await base64(preview.blob) : void 0;
			const valid = await call("readerValidate", {
				handle: saved.handle,
				anchor: anchor(saved.edition, selection.parts),
				png
			}, signal);
			const first = selection.parts[0];
			setPicked((old) => [...old, {
				selectionId: valid.selectionId,
				label: selectedUnits,
				page: first?.kind === "page" ? first.page : 1
			}]);
			setSelection(void 0);
			setCrop(void 0);
			setRegion(false);
			setMode("code");
			if (onStage) setSide("code");
			else requestAnimationFrame(() => document.getElementById(codePanel)?.showPopover());
		} catch (failure) {
			if (!signal.aborted) setError(t("failedAction") + reasonOf(t, failure));
		} finally {
			setWorking(false);
		}
	}
	const latest = (0, react.useRef)({
		paperDraft,
		keep,
		askPair
	});
	latest.current = {
		paperDraft,
		keep,
		askPair
	};
	const labels = (0, react.useMemo)(() => ({
		code: {
			copyLabel: t("copy"),
			copiedLabel: t("copied")
		},
		footnotes: t("footnotes")
	}), [t]);
	const context = (0, react.useMemo)(() => ({
		t,
		kept,
		busy: working,
		render: (text) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardText, {
			text,
			labels
		}),
		actions: {
			activate: setActive,
			ask: (note) => void latest.current.paperDraft(note, false),
			keep: (note) => void latest.current.keep(note),
			explain: (note) => void latest.current.paperDraft(note, true)
		}
	}), [
		t,
		kept,
		working,
		labels
	]);
	const codeContext = (0, react.useMemo)(() => ({
		t,
		busy: working,
		activate: setActive,
		render: (text) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardText, {
			text,
			labels
		}),
		open: (path, line) => props.openFile?.(sourceId, path, line),
		ask: (pair) => void latest.current.askPair(pair)
	}), [
		t,
		working,
		labels,
		props.openFile,
		sourceId
	]);
	const more = (0, react.useCallback)((ids) => setActive(ids[0]), []);
	const placeOf = (id) => id === void 0 ? void 0 : coding ? code.pairs.find((pair) => pair.id === id)?.place?.anchor : marking ? marks.notes.find((note) => note.id === id)?.place.anchor : void 0;
	const { highlight, onPlace } = props;
	const linkLit = (0, react.useMemo)(() => highlight === void 0 ? void 0 : coding ? code.pairs.find((pair) => pair.place && require_places.samePlace(pair.place.anchor, highlight))?.id : marking ? marks.notes.find((note) => require_places.samePlace(note.place.anchor, highlight))?.id : void 0, [
		highlight,
		coding,
		marking,
		code.pairs,
		marks.notes
	]);
	const lit = hovered ?? linkLit;
	const lastActive = (0, react.useRef)(active);
	(0, react.useEffect)(() => {
		const opened = active !== void 0 && active !== lastActive.current;
		lastActive.current = active;
		onPlace?.(placeOf(hovered ?? active), opened);
	}, [
		hovered,
		active,
		coding,
		marking,
		onPlace
	]);
	const renderPage = (0, react.useCallback)((layer) => {
		if (coding) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodePage, {
			...layer,
			pairs: code.pairPages.get(layer.number),
			numbers: pairNumbers,
			onText,
			active,
			hovered: lit,
			gutter,
			context: codeContext,
			more
		});
		if (!marking) return null;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaperPage, {
			...layer,
			notes: marks.pages.get(layer.number),
			numbers,
			onText,
			pending: marks.pending.get(layer.number),
			active,
			hovered: lit,
			gutter,
			context,
			more
		});
	}, [
		onText,
		coding,
		marking,
		marks,
		code,
		numbers,
		pairNumbers,
		active,
		lit,
		gutter,
		context,
		codeContext,
		more
	]);
	const activeNote = active && marking ? marks.notes.find((note) => note.id === active) : void 0;
	const activePair = active && coding ? code.pairs.find((pair) => pair.id === active) : void 0;
	(0, react.useLayoutEffect)(() => {
		if (active && !activeNote && !activePair) setActive(void 0);
	}, [
		active,
		activeNote,
		activePair
	]);
	const [away, setAway] = (0, react.useState)(false);
	const checkAway = (0, react.useCallback)(() => {
		if (!compact || !active || !viewer.current) return;
		const mark = viewer.current.querySelector(`[data-mark="${CSS.escape(active)}"]`);
		const box = viewer.current.getBoundingClientRect(), r = mark?.getBoundingClientRect();
		setAway(!r || r.bottom < box.top || r.top > box.bottom);
	}, [compact, active]);
	(0, react.useLayoutEffect)(checkAway, [checkAway]);
	function step(direction) {
		if (coding) {
			const order = pairOrder(code.pairs), at = order.findIndex((pair) => pair.id === active);
			const pair = at >= 0 ? order[at + direction] : direction > 0 ? order.find((item) => item.page >= page) : order.findLast((item) => item.page <= page);
			if (!pair) return;
			setActive(pair.id);
			const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(pair.id)}"]`);
			if (mark) reveal(mark, pair.id);
			else setTarget({
				revision: ++nav.current,
				unit: pair.page,
				yFraction: 0
			});
			return;
		}
		const next = stepMark(marks.notes, active, page, direction);
		if (!next) return;
		setActive(next.id);
		const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(next.id)}"]`);
		if (mark) {
			reveal(mark, next.id);
			return;
		}
		const part = next.place.anchor.parts[0];
		if (part?.kind === "page") setTarget({
			revision: ++nav.current,
			unit: part.page,
			yFraction: Math.max(0, (part.boxes[0]?.[1] ?? 0) - .15)
		});
	}
	function keys(event) {
		if (!(marking || coding) || event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.target.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
		const key = event.key.toLowerCase();
		if (key === "j" || key === "k") {
			event.preventDefault();
			step(key === "j" ? 1 : -1);
		} else if (event.key === "Escape" && active) setActive(void 0);
	}
	function point(event) {
		if (!(marking || coding) || event.pointerType === "touch") return;
		const card = event.target.closest("[data-card]");
		const id = card ? card.dataset.card : markAt(event.target, event.clientX, event.clientY, hovered);
		if (id !== hovered) setHovered(id);
	}
	function click(event) {
		if (!(marking || coding) || !window.getSelection()?.isCollapsed) return;
		const id = markAt(event.target, event.clientX, event.clientY, active, true);
		if (id) setActive(id);
	}
	const go = (unit) => {
		remember();
		setTarget({
			revision: ++nav.current,
			unit
		});
	};
	const again = fixed && paper.available && !coding && !paper.groups.notes.some((item) => item.state === "writing") && !runInHeader(paper.groups.notes);
	const contentsList = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Contents, {
		rows,
		dots,
		current: rowAt(rows, page, 2),
		label: t("outline"),
		go: (row) => {
			go(row.first);
			if (!wide) setRail(void 0);
		}
	});
	const common = {
		edition,
		...target && { target },
		onVisible: setVisible,
		onPlace: place,
		onFind: openFind,
		onSelection(value) {
			setSelection(value);
			setCrop(void 0);
			setError(void 0);
		},
		onError() {
			setError(t("failedAction"));
		}
	};
	const startNotes = () => {
		if (onStage) setSide("notes");
		else runPanel.current?.showPopover();
	};
	const startCode = () => {
		if (onStage) setSide("code");
		else document.getElementById(codePanel)?.showPopover();
	};
	const runProps = {
		t,
		view: marks,
		choice: paper.choice.notes,
		page,
		pageCount: edition.pageCount ?? 1,
		rows,
		plan: paper.plan,
		stop: paper.stop,
		open: openRun,
		start: async (pages) => {
			const saved = info.transient ? await call("readerSave", { handle }) : info;
			if (saved !== info) update(saved);
			return paper.start(pages, t("language") === "en" ? "en" : "zh", saved.edition);
		},
		groups: paper.groups.notes,
		toggle: (id, show) => paper.toggle("notes", id, show),
		solo: (id) => paper.solo("notes", id),
		remove: paper.remove,
		modelName: (model) => require_model$1.modelLabel(model, props.groups),
		where
	};
	const tools = {
		t,
		portal,
		fixed,
		region,
		area: () => {
			setRegion(!region);
			setSelection(void 0);
			setCrop(void 0);
		},
		zoom: shownZoom,
		setZoom: (value) => {
			setZoomed(true);
			setZoom(value);
		},
		page,
		total: edition.pageCount ?? flow?.length,
		field,
		jump,
		rail: rail ?? (contents ? "outline" : void 0),
		setRail: (value) => {
			if (value === void 0 && contents) setContentsOpen(false);
			else if (value === "outline" && wide && rows.length) {
				setRail(void 0);
				setContentsOpen(true);
			} else setRail(value);
		},
		previous: hasBack ? () => {
			const place = history.current.pop();
			setBack(!!history.current.length);
			setTarget({
				revision: ++nav.current,
				place
			});
		} : void 0,
		rotate: () => setRotation((rotation + 90) % 360)
	};
	const notesLive = paper.groups.notes.find((item) => item.state === "writing");
	const elsewhere = (set) => set.topicId === paper.topicId ? void 0 : openRun;
	const ended = (set) => set && set.id === endedHere && (set.state === "stopped" || set.state === "failed") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: paper_module_css_default.status,
		role: "status",
		children: [t(set.state === "stopped" ? "stopped" : "runFailed", {
			done: set.done.length,
			total: set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1
		}), ...set.tokens ? [t("runTokens", { n: tokenCount(t, set.tokens) })] : []].join(" · ")
	});
	const unmarked = fixed && paper.available ? require_places.unmarkedFrom(page, edition.pageCount ?? 0, readPages) : void 0;
	const stageExtra = [];
	if (fixed && paper.available && !coding && paper.groups.notes.length > 0 && !notesLive) stageExtra.push({
		label: t("paperAgain"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HighlightIcon, {}),
		action: startNotes
	});
	if (coding && paper.groups.code.length > 0 && !codeLive) stageExtra.push({
		label: t("codeAgain"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HighlightIcon, {}),
		action: startCode
	});
	const codeStart = (close) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeStart, {
		t,
		id: codePanel,
		side: close,
		page,
		pageCount: edition.pageCount ?? 1,
		rows,
		folders: paper.folders,
		picked,
		running: !!codeLive,
		where,
		clearPicked: () => setPicked([]),
		plan: paper.planCode,
		modelName: (model) => require_model$1.modelLabel(model, props.groups),
		anchor: () => {
			const invoker = document.activeElement?.closest("[data-code-start]");
			if (invoker) return invoker;
			const bar = viewer.current?.closest("[data-citer-reader]")?.querySelector("[data-citer-reader-bar]");
			return bar?.querySelector("[data-code-start]") ?? bar ?? null;
		},
		start: async (request) => {
			const saved = info.transient ? await call("readerSave", { handle }) : info;
			if (saved !== info) update(saved);
			return paper.start(request.pages, t("language") === "en" ? "en" : "zh", saved.edition, request);
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Groups, {
			t,
			sets: paper.groups.code,
			choice: paper.choice.code,
			view: code,
			toggle: (id, show) => paper.toggle("code", id, show),
			solo: (id) => paper.solo("code", id),
			remove: paper.remove,
			open: openRun
		})
	});
	(0, react.useLayoutEffect)(() => {
		setPageWide(shownZoom === "fit" || !rendered ? 0 : Math.round(viewer.current?.querySelector("[data-page]")?.getBoundingClientRect().width ?? 0));
	}, [
		shownZoom,
		rendered,
		frameWidth,
		rotation
	]);
	(0, react.useEffect)(() => {
		for (const set of [...paper.groups.notes, ...paper.groups.code]) if (set.state === "writing") writingHere.current.add(set.id);
		else if (writingHere.current.delete(set.id)) setEndedHere(set.id);
	}, [paper.groups]);
	const { onReading } = props;
	(0, react.useEffect)(() => {
		onReading?.({
			page,
			pageCount: fixed ? edition.pageCount ?? 0 : 0,
			unmarked,
			code: canCode
		});
	}, [
		onReading,
		page,
		fixed,
		edition.pageCount,
		unmarked?.[0],
		unmarked?.[1],
		canCode
	]);
	const newest = coding ? code.newest : marking ? marks.newest : void 0, beside = coding ? code.pairs.length : marks.notes.length;
	const endedCode = ended(code.newest);
	const runLine = !fixed || !paper.available ? void 0 : coding ? codeLive ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunStatus, {
		t,
		set: codeLive,
		stop: paper.stop,
		open: elsewhere(codeLive)
	}) : (endedCode || picked.length > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [endedCode, picked.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: paper_module_css_default.status,
		children: t("picked", { n: picked.length })
	})] }) : notesLive ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunStatus, {
		t,
		set: notesLive,
		stop: paper.stop,
		open: elsewhere(notesLive)
	}) : ended(marks.newest);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: frameRef,
		className: page_module_css_default.frame,
		"data-citer-reader": "",
		children: [
			onStage ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StageHeader, {
				...tools,
				leading: props.leading,
				extra: stageExtra,
				modes: fixed && paper.available && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: paper_module_css_default.segment,
					role: "group",
					"aria-label": t("stageMode"),
					"data-citer-modes": "",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"aria-pressed": !coding && !marking && side !== "notes",
							onClick: () => {
								setMode("read");
								setActive(void 0);
								paper.original("notes", true);
								setSide(void 0);
							},
							children: t("paperOriginal")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							"aria-pressed": !coding && (marking || side === "notes"),
							onClick: () => {
								setMode("read");
								setActive(void 0);
								if (paper.groups.notes.length) {
									paper.original("notes", false);
									setSide((old) => old === "code" ? void 0 : old);
								} else setSide("notes");
							},
							children: [t("paperMarks"), markCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("b", { children: markCount })]
						}),
						canCode && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							"aria-pressed": coding,
							onClick: () => {
								setMode("code");
								setActive(void 0);
								setSide(paper.groups.code.length ? void 0 : "code");
							},
							children: [t("stageCode"), code.pairs.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("b", { children: code.pairs.length })]
						})
					]
				}) }),
				status: runLine
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderHeader, {
				...tools,
				title: edition.title.split(/[\\/]/u).at(-1) || edition.title,
				library: () => entry.openLibrary(sourceId),
				topic: topicLink,
				narrow: frameWidth > 0 && frameWidth < TOPIC_ICON,
				extra: again ? [{
					label: t("paperAgain"),
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HighlightIcon, {}),
					action: startNotes
				}] : void 0,
				paper: (props.leading || fixed && paper.available) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [props.leading, fixed && paper.available && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [canCode && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: paper_module_css_default.segment,
					role: "group",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": !coding,
						onClick: () => {
							setMode("read");
							setActive(void 0);
						},
						children: t("modeRead")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": coding,
						onClick: () => {
							setMode("code");
							setActive(void 0);
						},
						children: t("modeCode")
					})]
				}), coding ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: paper_module_css_default.bar,
					children: [
						codeLive ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunStatus, {
							t,
							set: codeLive,
							stop: paper.stop,
							open: openRun
						}) : code.newest && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: paper_module_css_default.status,
							"data-citer-status": "",
							children: codeSummary(code.pairs, t)
						}),
						picked.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: paper_module_css_default.status,
							"data-citer-status": "",
							children: t("picked", { n: picked.length })
						}),
						(paper.groups.code.length > 0 || picked.length > 0) && !codeLive && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							popoverTarget: codePanel,
							"data-code-start": "",
							children: t("codeStart")
						})
					]
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaperBar, {
					...runProps,
					original: (off) => paper.original("notes", off),
					panelRef: runPanel
				})] })] })
			}),
			info.transient && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: page_module_css_default.row,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t("transient") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					disabled: working,
					onClick: () => void act("save"),
					children: t("save")
				})]
			}),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: page_module_css_default.error,
				children: [error, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
					portal,
					label: t("close"),
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {}),
					onClick: () => setError(void 0)
				})]
			}),
			paper.lost && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: page_module_css_default.error,
				children: [
					t("startLost"),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
						size: "sm",
						onClick: () => openTopic(paper.lost),
						children: t("openTopic")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
						portal,
						label: t("close"),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {}),
						onClick: paper.dismissLost
					})
				]
			}),
			lossKey && quiet !== lossKey && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: page_module_css_default.row,
				role: "status",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t(usable.loss === "deleted" ? "linkDeleted" : "linkArchived", { next: topicName === void 0 ? t("linkNextNew") : t("linkNext", { title: topicName }) }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
					portal,
					label: t("close"),
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {}),
					onClick: () => setQuiet(lossKey)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: page_module_css_default.body,
				children: [
					contents && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("aside", {
						className: page_module_css_default.contents,
						children: contentsList
					}),
					rail && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
						className: page_module_css_default.rail,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: page_module_css_default.row,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t(rail) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
									portal,
									label: t("close"),
									icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {}),
									onClick: () => setRail(void 0)
								})]
							}),
							rail === "outline" && (rows.length ? contentsList : outline?.outline.length ? outline.outline.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								className: page_module_css_default.link,
								"data-child": !!row.parent,
								onClick: () => navigate(row.first),
								children: row.title
							}, row.id)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: page_module_css_default.muted,
								children: t(outline ? "noOutline" : "loading")
							})),
							rail === "find" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
									className: page_module_css_default.row,
									onSubmit: (e) => {
										e.preventDefault();
										find();
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										autoFocus: true,
										maxLength: 160,
										ref: searchField,
										className: page_module_css_default.field,
										value: query,
										placeholder: t("searchText"),
										"aria-label": t("searchText"),
										onChange: (e) => {
											setQuery(e.target.value);
											setResults(void 0);
											search.current?.abort();
										}
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
										portal,
										type: "submit",
										icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}),
										label: t("find"),
										disabled: !query.trim() || searching
									})]
								}),
								searching && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: page_module_css_default.muted,
									role: "status",
									children: t("loading")
								}),
								results && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
									results.coverage.pending > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
										className: page_module_css_default.muted,
										children: [
											t("indexing"),
											" ",
											results.coverage.indexed,
											"/",
											results.coverage.total
										]
									}) : results.coverage.noText > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: page_module_css_default.muted,
										children: t(results.coverage.noText === 1 ? "oneScan" : "scan", { n: results.coverage.noText })
									}),
									!results.items.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: page_module_css_default.muted,
										children: t("none")
									}),
									results.items.map((hit) => {
										const snippet = snippetParts(hit);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
											className: page_module_css_default.link,
											onClick: () => hit.anchor ? show(hit.anchor) : navigate(hit.unit),
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: unitLabel(t, flow, hit.unit) }),
												"…",
												snippet.before,
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("mark", { children: snippet.match }),
												snippet.after,
												"…"
											]
										}, `${hit.unit}:${hit.match.start}`);
									}),
									results.next && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
										size: "sm",
										onClick: () => find(results.next),
										children: t("next")
									})
								] })
							] }),
							rail === "notes" && (info.notes.length ? info.notes.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: page_module_css_default.row,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									className: page_module_css_default.link,
									onClick: () => show(item.anchor),
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: selectionLabel(t, flow, item.anchor) }), item.body || item.anchor.parts[0]?.quote?.exact || t("region")]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
									portal,
									icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DeleteIcon, {}),
									label: t("remove"),
									onClick: () => {
										call("readerNote", {
											handle,
											id: item.id,
											note: null,
											expectedRev: item.rev
										}).then((result) => update({
											...info,
											...result
										})).catch((_failure) => setError(t("failedAction")));
									}
								})]
							}, item.id)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: page_module_css_default.muted,
								children: t("noNotes")
							}))
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						ref: viewer,
						className: page_module_css_default.viewer,
						"data-over": hovered !== void 0 && (marking || coding) ? "" : void 0,
						onScrollCapture: checkAway,
						onKeyDown: keys,
						onPointerMove: point,
						onPointerLeave: () => setHovered(void 0),
						onClick: click,
						onFocusCapture: (event) => {
							const id = event.target.closest("[data-card]")?.dataset.card;
							if (id) setHovered(id);
						},
						onBlurCapture: (event) => {
							if (!(event.relatedTarget instanceof Element && event.relatedTarget.closest("[data-card]"))) setHovered(void 0);
						},
						children: [
							fixed ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PdfViewer, {
								...common,
								source: {
									length: edition.bytes,
									rendition: edition.rendition,
									read: bytes
								},
								assets,
								zoom: shownZoom,
								rotation,
								region,
								onPaint: () => setRendered(true),
								onCrop: setCrop,
								onRenderer,
								onTextError: () => setError(t("noText")),
								gutter,
								renderPage,
								...trim && (marking || coding) && shownZoom === "fit" && { trim }
							}) : flow ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FlowViewer, {
								...common,
								book: flow,
								renderMath
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStatus, { t }),
							fixed && !rendered && !error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: page_module_css_default.loading,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStatus, { t })
							}),
							region && !selection && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: page_module_css_default.hint,
								role: "status",
								children: t("regionHint")
							}),
							coding && !paper.groups.code.length && rendered && side !== "code" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeEmpty, {
								t,
								panel: codePanel,
								width: compact ? void 0 : gutter - 40,
								start: onStage ? () => setSide("code") : void 0
							}),
							rendered && newest && (beside === 0 || newest.id === endedHere) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Outcome, {
								t,
								set: newest,
								width: compact || gutter < 260 || beside > 0 ? void 0 : gutter - 40,
								again: () => coding ? startCode() : startNotes()
							})
						]
					}),
					onStage && side === "notes" && fixed && paper.available && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunPanel, {
						...runProps,
						side: () => setSide(void 0)
					}),
					onStage && side === "code" && canCode && codeStart(() => setSide(void 0))
				]
			}),
			coding && compact && activePair && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Sheet, {
				tone: verdictTone(activePair),
				title: activePair.title,
				t,
				closeLabel: t("close"),
				step,
				close: () => setActive(void 0),
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.kind,
					"data-tone": verdictTone(activePair),
					children: t(`verdict_${activePair.verdict}`)
				}),
				number: pairNumbers.get(activePair.id) ?? 1,
				away: away ? t("pageNumber", { n: activePair.page }) : void 0,
				back: () => setTarget({
					revision: ++nav.current,
					unit: activePair.page,
					yFraction: 0
				}),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PairBody, {
					pair: activePair,
					context: codeContext
				})
			}),
			marking && compact && activeNote && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Sheet, {
				tone: toneOf(activeNote.kind),
				title: activeNote.title,
				t,
				closeLabel: t("close"),
				step,
				close: () => setActive(void 0),
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: paper_module_css_default.kind,
					children: t(`kind_${activeNote.kind}`)
				}),
				number: numbers.get(activeNote.id) ?? 1,
				away: away ? t("pageNumber", { n: notePage(activeNote) }) : void 0,
				back: () => {
					const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(activeNote.id)}"]`);
					if (mark) reveal(mark, activeNote.id);
					else setTarget({
						revision: ++nav.current,
						unit: notePage(activeNote),
						yFraction: 0
					});
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBody, {
					note: activeNote,
					context
				})
			}),
			canCode && !onStage && codeStart(void 0),
			selection && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: page_module_css_default.selection,
				"data-citer-selection": "",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: page_module_css_default.quote,
						children: [
							preview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Preview, { crop: preview }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: page_module_css_default.excerpt,
								children: regionSelected ? t(preview ? "region" : "regionPreparing") : selection.parts.map((p) => p.quote?.exact).join("\n")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
								portal,
								label: t("clear"),
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseIcon, {}),
								onClick: () => {
									setSelection(void 0);
									setCrop(void 0);
									setNote("");
								}
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t(regionSelected ? "areaSends" : "selectionSends") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SelectionActions, {
						t,
						portal,
						topic: topicLink,
						working,
						pending: regionSelected && !preview,
						note,
						setNote,
						act,
						teach: teaching,
						code: canCode ? () => void pick() : void 0
					})
				]
			})
		]
	});
}
function ReaderPage(props) {
	const { input, client, t } = props;
	const [document, setDocument] = (0, react.useState)();
	const [failed, setFailed] = (0, react.useState)(false);
	const [because, setBecause] = (0, react.useState)("");
	const [retry, setRetry] = (0, react.useState)(0);
	const held = (0, react.useRef)(void 0);
	const gone = (0, react.useRef)(false);
	const close = (handle) => {
		client.call("readerClose", { handle }).catch((_disconnected) => void 0);
	};
	const latestInput = (0, react.useRef)(input);
	latestInput.current = input;
	const reopening = (0, react.useRef)(void 0);
	const reopen = (0, react.useCallback)(() => reopening.current ??= (async () => {
		const current = latestInput.current;
		if (!current) throw new Error("No document to open again");
		try {
			const value = await client.call("readerOpen", current);
			if (gone.current) {
				close(value.handle);
				return value;
			}
			held.current = value.handle;
			setDocument((old) => old && old.edition.documentId === value.edition.documentId ? {
				...value,
				place: old.place
			} : value);
			return value;
		} catch (failure) {
			setBecause(reasonOf(t, failure));
			setFailed(pdfLimit(failure) ?? true);
			throw failure;
		} finally {
			reopening.current = void 0;
		}
	})(), [client]);
	(0, react.useEffect)(() => {
		if (!input) return;
		const controller = new AbortController();
		gone.current = false;
		client.call("readerOpen", input, controller.signal).then((value) => {
			if (controller.signal.aborted) close(value.handle);
			else {
				held.current = value.handle;
				props.title(value.edition.title.split(/[\\/]/u).at(-1) || value.edition.title);
				setDocument(value);
			}
		}).catch((failure) => {
			if (controller.signal.aborted) return;
			setBecause(reasonOf(t, failure));
			setFailed(pdfLimit(failure) ?? true);
		});
		return () => {
			gone.current = true;
			controller.abort();
			if (held.current) close(held.current);
			held.current = void 0;
		};
	}, [client, retry]);
	if (props.lost) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStatus, {
		t,
		error: true,
		reason: t("previewLost"),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			onClick: () => props.entry.openLibrary(props.sourceId),
			children: t("openLibrary")
		})
	});
	if (!input) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Library, { ...props });
	if (failed) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStatus, {
		t,
		error: true,
		reason: failed === true ? t("failed") + because : t(failed),
		retry: failed === true ? () => {
			setFailed(false);
			setBecause("");
			setRetry((v) => v + 1);
		} : void 0
	});
	return document ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Reader, {
		...props,
		document,
		update: setDocument,
		reopen,
		held
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ReaderStatus, { t });
}

exports.ByteWindows = ByteWindows;
exports.CHUNK = CHUNK;
exports.RenderCleanup = RenderCleanup;
exports.checkPdf = checkPdf;
exports.checkPdfVersion = checkPdfVersion;
exports.default = ReaderPage;
Object.defineProperty(exports, 'page_exports', {
  enumerable: true,
  get: function () {
    return page_exports;
  }
});
exports.pdfOptions = pdfOptions;
exports.planCrop = planCrop;
exports.projectPage = projectPage;
exports.rasters = rasters;
exports.untilAborted = untilAborted;
return module.exports; },
meta: () => ({ stylesheets: {
  "workspace/reader/src/reader.css": { text: (context) => `.cr-reader{box-sizing:border-box;overflow-anchor:none;overscroll-behavior:contain;width:100%;height:100%;min-height:0;color:var(--dsw-alias-label-primary,#242629);background:var(--dsw-alias-bg-base,#fff);font-family:var(--dsw-font-family,inherit);font-size:var(--dsh-content-font-size,14px);line-height:calc(24px + var(--dsh-content-font-delta,0px));--cr-focus:var(--dsw-alias-state-business-primary,#54617b);position:relative;overflow:auto}.cr-reader:focus-visible,.cr-region:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--cr-focus));outline-offset:-2px}.cr-track{position:relative}.cr-pdf{background:var(--dsw-specific-sidebar-fill,#efeff1)}.cr-page{color-scheme:light only;box-shadow:0 0 0 1px var(--dsw-alias-border-l2,#0002);background:#fff;position:absolute}.cr-clip,.cr-surface,.cr-region,.cr-text{position:absolute;inset:0;overflow:clip}.cr-surface>canvas{width:100%;height:100%;display:block}.cr-text{--scale-round-x:1px;--scale-round-y:1px;--min-font-size:1;transform-origin:0 0;text-align:initial;letter-spacing:normal;word-spacing:normal;text-size-adjust:none;forced-color-adjust:none;caret-color:canvastext;line-height:1}.cr-text[data-main-rotation="90"]{transform:rotate(90deg)translateY(-100%)}.cr-text[data-main-rotation="180"]{transform:rotate(180deg)translate(-100%,-100%)}.cr-text[data-main-rotation="270"]{transform:rotate(270deg)translate(-100%)}.cr-text :is(span,br){color:#0000;white-space:pre;cursor:text;transform-origin:0 0;user-select:text;font-size:calc(var(--total-scale-factor) * var(--min-font-size) * var(--font-height,0px));transform:rotate(var(--rotate,0deg)) scaleX(var(--scale-x,1)) scale(calc(1 / var(--min-font-size)));position:absolute}.cr-text span::selection{color:#0000;background:color-mix(in srgb, var(--cr-focus) 30%, transparent)}.cr-text br::selection{background:0 0}.cr-region{cursor:crosshair;touch-action:none;user-select:none}.cr-box,.cr-flow mark{color:inherit;background:color-mix(in srgb, var(--cr-focus) 22%, transparent)}.cr-box{pointer-events:none;outline:1px solid var(--cr-focus);position:absolute}.cr-error{color:var(--dsw-alias-state-error-primary,#842928);background:var(--dsw-alias-bg-layer-1,white);position:relative}.cr-block,.cr-line{box-sizing:border-box;overflow-wrap:anywhere;position:absolute;left:0;right:0}.cr-block{max-width:78ch;margin:auto;padding:6px 16px;overflow-x:auto}.cr-block>:first-child{margin-top:0}.cr-block>:last-child{margin-bottom:0}.cr-block :is(h1,h2,h3,h4){line-height:1.3}.cr-block table{border-collapse:collapse}.cr-block td{border:1px solid var(--dsw-alias-border-l2,#8886);padding:4px 8px}.cr-block blockquote{border-inline-start:2px solid var(--dsw-alias-border-l2,#8886);margin-inline:0;padding-inline-start:12px}.cr-line,.cr-block code{font-family:var(--ds-font-family-code,monospace);white-space:pre-wrap}.cr-line{min-height:1lh;padding:0 12px 0 8ch}.cr-line:before{content:attr(data-line);text-align:right;user-select:none;width:6ch;color:var(--dsw-alias-label-secondary,#777);position:absolute;left:0}.cr-warning{color:var(--dsw-alias-label-secondary,#777);font-size:var(--dsh-content-font-size-secondary,13px);display:block}` },
  "src/client/reader/page.module.css": { text: (context) => `.Yh8U3W_frame,.Yh8U3W_library,.Yh8U3W_status,.Yh8U3W_menu{box-sizing:border-box;min-width:0;min-height:0;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(22px + var(--dsh-content-font-delta,0px))}.Yh8U3W_frame,.Yh8U3W_library{background:var(--dsw-alias-bg-base);width:100%;height:100%;container:Yh8U3W_reader/inline-size}.Yh8U3W_frame{flex-direction:column;display:flex;overflow:hidden}.Yh8U3W_header,.Yh8U3W_tools,.Yh8U3W_zoom,.Yh8U3W_row,.Yh8U3W_selectionBar,.Yh8U3W_actions,.Yh8U3W_note,.Yh8U3W_quote,.Yh8U3W_book,.Yh8U3W_bookOpen,.Yh8U3W_search,.Yh8U3W_libraryBar,.Yh8U3W_error,.Yh8U3W_upload{align-items:center;gap:4px;min-width:0;display:flex}.Yh8U3W_header{white-space:nowrap;border-bottom:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);flex:none;padding:6px 12px}.Yh8U3W_title,.Yh8U3W_libraryBar>strong,.Yh8U3W_bookOpen strong,.Yh8U3W_row>strong{font-size:14px;font-weight:500;line-height:20px}.Yh8U3W_title{text-overflow:ellipsis;flex:1 1 0;min-width:5em;padding:4px;overflow:hidden}.Yh8U3W_tools{flex:none;margin-left:auto}.Yh8U3W_header>:not(.Yh8U3W_title),.Yh8U3W_paper>*,.Yh8U3W_paper>*>*{flex-shrink:0}.Yh8U3W_paper{align-items:center;gap:4px;display:flex}.Yh8U3W_grow{flex:1 1 0;min-width:8px}.Yh8U3W_header[data-stage]{box-sizing:border-box;gap:6px;min-height:48px;padding:8px 16px}.Yh8U3W_header[data-stage] .Yh8U3W_paper{gap:10px}.Yh8U3W_runLine{flex:none;align-items:center;gap:6px;display:flex}.Yh8U3W_header[data-line-below]{flex-wrap:wrap;row-gap:6px}.Yh8U3W_header[data-line-below] .Yh8U3W_runLine{flex:100%;order:1;justify-content:center}.Yh8U3W_header[data-quiet] [data-citer-status],.Yh8U3W_header:not([data-quiet]) [data-citer-short]{display:none}.Yh8U3W_header[data-wrap]{flex-wrap:wrap;row-gap:6px}.Yh8U3W_header[data-wrap] .Yh8U3W_paper{flex-wrap:wrap;flex:100%;order:1;row-gap:6px}.Yh8U3W_header[data-wrap] .Yh8U3W_paper>*{flex-wrap:wrap;row-gap:6px}.Yh8U3W_header svg,.Yh8U3W_actions svg,.Yh8U3W_library svg,.Yh8U3W_menu svg,.Yh8U3W_target svg{flex:none}.Yh8U3W_tools button[aria-pressed=true],.Yh8U3W_actions button[aria-expanded=true],.Yh8U3W_more[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary)}.Yh8U3W_header button.Yh8U3W_more{width:28px;padding:0}.Yh8U3W_topic{min-width:0;color:var(--dsw-alias-label-secondary);align-items:center;display:flex}.Yh8U3W_header button.Yh8U3W_topicGo{max-width:10em;color:inherit;gap:5px;padding:0 4px 0 7px;font-weight:400;display:inline-flex}.Yh8U3W_header button.Yh8U3W_topicGo[data-compact]{justify-content:center;width:28px;padding:0}.Yh8U3W_topicGo>span{text-overflow:ellipsis;min-width:0;overflow:hidden}.Yh8U3W_header button.Yh8U3W_topicMenu{width:20px;color:inherit;padding:0}.Yh8U3W_topic button:hover,.Yh8U3W_topicMenu[aria-expanded=true]{color:var(--dsw-alias-label-primary)}.Yh8U3W_header button.Yh8U3W_area{gap:5px;padding:0 7px;font-weight:400;display:inline-flex}.Yh8U3W_header button.Yh8U3W_area[data-icon]{justify-content:center;width:28px;padding:0}.Yh8U3W_area[data-icon]>span{display:none}.Yh8U3W_jump{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);align-items:center;gap:5px;margin-inline:6px;display:flex}.Yh8U3W_jump input,.Yh8U3W_field,.Yh8U3W_search{font:inherit;color:inherit;box-sizing:border-box;border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);min-width:0;max-width:100%;height:28px;padding:2px 8px}.Yh8U3W_jump input{text-align:center;width:6ch;color:var(--dsw-alias-label-primary);padding-inline:2px}.Yh8U3W_jump input::placeholder{color:inherit;opacity:1}.Yh8U3W_field:focus-visible,.Yh8U3W_jump input:focus-visible,.Yh8U3W_search:focus-within,.Yh8U3W_link:focus-visible,.Yh8U3W_bookOpen:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}.Yh8U3W_menu{white-space:normal;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);min-width:174px;max-height:min(76vh,390px);box-shadow:var(--dsw-elevation-prominent);border:0;margin:0;padding:5px;position:fixed;inset:auto;overflow:auto}.Yh8U3W_menu button,.Yh8U3W_link,.Yh8U3W_bookOpen{color:inherit;text-align:left;font:inherit;cursor:pointer;border-radius:var(--dsw-radius-sm);overflow-wrap:anywhere;background:0 0;border:none;width:100%;padding:7px 8px}.Yh8U3W_menu button{align-items:center;gap:10px;padding:6px 9px;display:flex}.Yh8U3W_menuLabel{flex:1}.Yh8U3W_menu button:is(:focus-visible,:hover),.Yh8U3W_link:hover,.Yh8U3W_book:hover{background:var(--dsw-alias-interactive-bg-hover)}.Yh8U3W_library{overflow:auto}.Yh8U3W_column{max-width:720px;margin:0 auto;padding:12px 16px}.Yh8U3W_libraryBar{gap:8px;margin-bottom:12px}.Yh8U3W_libraryBar>strong,.Yh8U3W_row>strong,.Yh8U3W_book>span{flex:1;min-width:0}.Yh8U3W_search{width:100%;height:32px;color:var(--dsw-alias-label-secondary);gap:8px;margin-bottom:12px}.Yh8U3W_search input{min-width:0;color:var(--dsw-alias-label-primary);font:inherit;background:0 0;border:none;outline:none;flex:1;padding:0}.Yh8U3W_book{border-radius:var(--dsw-radius-sm);margin-inline:-6px;padding-right:4px}.Yh8U3W_bookOpen{flex:1;gap:12px;padding:8px}.Yh8U3W_bookOpen>span{flex:1;min-width:0}.Yh8U3W_bookOpen>svg{color:var(--dsw-alias-label-secondary);width:18px;height:18px}.Yh8U3W_bookOpen strong,.Yh8U3W_bookOpen small{text-overflow:ellipsis;white-space:nowrap;display:block;overflow:hidden}.Yh8U3W_bookOpen progress,.Yh8U3W_upload progress{width:100%;height:3px;accent-color:var(--dsw-alias-state-business-primary);display:block}.Yh8U3W_upload{gap:12px;padding:4px 0 12px}.Yh8U3W_upload progress{flex:1;min-width:0}.Yh8U3W_status{text-align:center;flex-direction:column;justify-content:center;align-items:center;gap:8px;width:100%;height:100%;padding:24px;display:flex}.Yh8U3W_status strong{font-size:var(--dsh-content-font-size,14px);font-weight:500;line-height:22px}.Yh8U3W_status p{max-width:40ch;color:var(--dsw-alias-label-secondary);text-wrap:balance;margin:0 0 4px}.Yh8U3W_library .Yh8U3W_status{height:auto;padding-block:clamp(32px,18vh,180px)}.Yh8U3W_symbol{border-radius:var(--dsw-radius-md);width:42px;height:42px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover);place-items:center;margin-bottom:4px;display:grid}.Yh8U3W_symbol svg{width:22px;height:22px}.Yh8U3W_muted,.Yh8U3W_frame small,.Yh8U3W_library small{font-size:var(--dsh-content-font-size-secondary,13px);color:var(--dsw-alias-label-secondary);line-height:20px}.Yh8U3W_muted{margin:8px 0}.Yh8U3W_column>.Yh8U3W_muted:last-child{border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l1);margin-top:12px;padding-top:12px}.Yh8U3W_row{padding:6px 8px}.Yh8U3W_body{flex:1;min-height:0;display:flex;position:relative}.Yh8U3W_viewer{flex:1;min-width:0;min-height:0;position:relative}.Yh8U3W_loading{background:var(--dsw-alias-bg-base);position:absolute;inset:0}.Yh8U3W_hint{white-space:nowrap;pointer-events:none;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-soft);padding:5px 12px;position:absolute;bottom:12px;left:50%;transform:translate(-50%)}.Yh8U3W_rail{border-right:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);width:min(34%,260px);padding:4px 8px;overflow:auto}.Yh8U3W_contents{border-right:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);flex:none;width:208px;min-height:0;display:flex}.Yh8U3W_contents>nav{flex:1}.Yh8U3W_viewer[data-over] .cr-text span{cursor:pointer}.Yh8U3W_rail .Yh8U3W_muted{padding-inline:8px}.Yh8U3W_rail .Yh8U3W_link{max-height:9em;display:block;overflow:hidden}.Yh8U3W_link>strong{margin-bottom:2px;font-weight:500;display:block}.Yh8U3W_link mark{color:inherit;border-radius:var(--dsw-radius-xs);background:color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, transparent);font-weight:500}.Yh8U3W_row>.Yh8U3W_link{flex:1}.Yh8U3W_link[data-child=true]{padding-inline-start:22px}@container Yh8U3W_reader (width<=660px){.Yh8U3W_rail{z-index:2;width:min(80%,300px);box-shadow:var(--dsw-elevation-panel);position:absolute;inset:0 auto 0 0}}.Yh8U3W_selection{border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);flex:none;max-height:38%;padding:6px 14px 10px;overflow:auto}.Yh8U3W_quote{gap:8px}.Yh8U3W_preview{object-fit:contain;max-width:min(35%,220px);max-height:78px}.Yh8U3W_excerpt{overflow-wrap:anywhere;white-space:pre-wrap;min-width:0;max-height:4.8em;font-size:var(--dsh-content-font-size,14px);flex:1;overflow:auto}.Yh8U3W_selection>small{overflow-wrap:anywhere;font-size:12px;line-height:18px;display:block}.Yh8U3W_selectionBar{white-space:nowrap;gap:8px;margin-top:6px}.Yh8U3W_selectionBar button.Yh8U3W_target{background:var(--dsw-alias-interactive-bg-hover);align-items:center;gap:4px;min-width:0;max-width:45%;padding-inline:8px;font-weight:400;display:inline-flex}.Yh8U3W_target>span{white-space:nowrap;text-overflow:ellipsis;min-width:0;overflow:hidden}.Yh8U3W_actions{flex:none;margin-left:auto}.Yh8U3W_actions button{gap:5px;font-weight:400}.Yh8U3W_note{margin-top:8px}.Yh8U3W_note input{flex:1}.Yh8U3W_error{color:var(--dsw-alias-state-error-primary);justify-content:space-between;padding:4px 12px}@container Yh8U3W_reader (width<=579px){.Yh8U3W_selection{padding-inline:10px}.Yh8U3W_selectionBar{gap:5px}.Yh8U3W_actions{gap:1px}.Yh8U3W_actions button{width:28px;padding:0}.Yh8U3W_actions button>span{display:none}}` },
  "src/client/reader/paper/paper.module.css": { text: (context) => `._2qbXIW_layer,._2qbXIW_card,._2qbXIW_badge,._2qbXIW_contents,._2qbXIW_sheet,._2qbXIW_dot,._2qbXIW_panel,._2qbXIW_side{--t-blue:#2f6bd8;--t-orange:#d4761c;--t-green:#1f8f57;--t-magenta:#bf3389;--t-grey:#7d838c}[data-tone=blue]{--tone:var(--t-blue)}[data-tone=orange]{--tone:var(--t-orange)}[data-tone=green]{--tone:var(--t-green)}[data-tone=magenta]{--tone:var(--t-magenta)}[data-tone=grey]{--tone:var(--t-grey)}._2qbXIW_card,._2qbXIW_sheet,._2qbXIW_dot,._2qbXIW_panel,._2qbXIW_kind,._2qbXIW_codeRow{--ink:var(--tone)}body[data-ds-dark-theme] :is(._2qbXIW_card,._2qbXIW_sheet,._2qbXIW_dot,._2qbXIW_panel,._2qbXIW_kind,._2qbXIW_codeRow){--ink:color-mix(in srgb, var(--tone) 62%, white)}._2qbXIW_layer{pointer-events:none;position:absolute;inset:0}._2qbXIW_hit{display:block;position:absolute}._2qbXIW_mark{mix-blend-mode:darken;background:color-mix(in srgb, var(--tone) 20%, white);box-shadow:inset 0 -2px 0 var(--tone);border-radius:2px;display:block;position:absolute}._2qbXIW_mark[data-state=hot]{background:color-mix(in srgb, var(--tone) 28%, white)}._2qbXIW_mark[data-state=active]{background:color-mix(in srgb, var(--tone) 34%, white)}._2qbXIW_mark[data-estimated=true]{box-shadow:none;outline:1.5px dashed var(--tone);outline-offset:1px;background:color-mix(in srgb, var(--tone) 7%, white)}._2qbXIW_badge{corner-shape:round;pointer-events:auto;cursor:pointer;width:18px;height:18px;font:600 11px/18px var(--dsw-font-family);color:#fff;background:var(--tone);font-variant-numeric:tabular-nums;border-radius:50%;place-items:center;display:grid;position:absolute;box-shadow:0 0 0 2px #fff}._2qbXIW_badge[data-state=active]{box-shadow:0 0 0 2px white, 0 0 0 4px color-mix(in srgb, var(--tone) 35%, white)}._2qbXIW_badge[data-tight]{box-shadow:none}._2qbXIW_badge[data-tight][data-state=active]{box-shadow:0 0 0 1.5px color-mix(in srgb, var(--tone) 40%, white)}._2qbXIW_wires{pointer-events:none;position:absolute;top:0;left:0;overflow:visible}._2qbXIW_wires g{color:var(--tone);opacity:.5}._2qbXIW_wires g[data-state]{opacity:1}._2qbXIW_wires path{fill:none;stroke:currentColor;stroke-width:1.25px}._2qbXIW_wires g[data-state=active] path{stroke-width:2px}._2qbXIW_wires circle{fill:currentColor}._2qbXIW_card{box-sizing:border-box;pointer-events:auto;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-soft,0 1px 3px #0002);transition:top var(--ds-transition-duration,.2s) var(--ds-ease-in-out,ease);scroll-margin:8px;position:absolute;overflow:hidden}._2qbXIW_card[data-hot=true],._2qbXIW_card[data-open=true]{box-shadow:var(--dsw-elevation-soft,0 1px 3px #0002), 0 0 0 1.5px color-mix(in srgb, var(--tone) 55%, transparent)}._2qbXIW_head{box-sizing:border-box;min-width:0;min-height:40px;color:inherit;font:inherit;text-align:left;cursor:pointer;background:0 0;border:0;flex:1;align-items:flex-start;gap:10px;padding:10px 10px 8px 12px;display:flex}._2qbXIW_headRow{align-items:flex-start;padding-right:6px;display:flex}._2qbXIW_headRow>button:not(._2qbXIW_head){flex:none;margin-top:7px;font-weight:400}._2qbXIW_headText{flex-direction:column;flex:1;gap:1px;min-width:0;display:flex}._2qbXIW_headText>._2qbXIW_title{white-space:normal;-webkit-line-clamp:2;line-clamp:2;overflow-wrap:anywhere;-webkit-box-orient:vertical;line-height:20px;display:-webkit-box}._2qbXIW_card[data-open=true] ._2qbXIW_headText>._2qbXIW_title{-webkit-line-clamp:unset;line-clamp:none}._2qbXIW_meta{min-width:0;color:var(--ink);align-items:baseline;gap:8px;font-size:12px;line-height:18px;display:flex}._2qbXIW_meta>._2qbXIW_file{margin-left:0}._2qbXIW_verdict{color:var(--ink);flex:none}._2qbXIW_file{text-overflow:ellipsis;white-space:nowrap;min-width:0;font:12px/18px var(--ds-font-family-code,Consolas, monospace);color:var(--dsw-alias-label-secondary);flex:0 auto;overflow:hidden}._2qbXIW_code._2qbXIW_code{border-block:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);border-radius:0;height:auto;display:block}._2qbXIW_codeScroll{max-height:320px;padding:6px 0}._2qbXIW_codeLines{width:max-content;min-width:100%}._2qbXIW_codeRow._2qbXIW_codeRow{padding-right:8px;display:flex}._2qbXIW_codeRow>:first-child{flex:none}._2qbXIW_codeRow[data-tone]{background:color-mix(in srgb, var(--tone) 14%, var(--paper,white));box-shadow:inset 3px 0 0 var(--tone)}._2qbXIW_codeRow:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}._2qbXIW_chip{corner-shape:round;height:18px;font:11px/18px var(--dsw-font-family);color:var(--ink);background:color-mix(in srgb, var(--tone) 20%, var(--paper,white));transition:opacity var(--ds-transition-duration-fast,.1s);border-radius:9px;flex:none;align-self:center;margin-left:auto;padding-inline:7px;position:sticky;right:8px}._2qbXIW_codeRow:is(:hover,:focus-visible)>._2qbXIW_chip{opacity:0}._2qbXIW_searched{color:var(--dsw-alias-label-secondary);margin:6px 0 0;font-size:12px;line-height:18px}._2qbXIW_searched summary{cursor:pointer}._2qbXIW_searched ul{font-family:var(--ds-font-family-code,Consolas, monospace);overflow-wrap:anywhere;margin:4px 0 0;padding-left:18px}._2qbXIW_empty{box-sizing:border-box;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-soft,0 1px 3px #0002);padding:14px 16px;font-size:13px;line-height:20px;position:absolute;top:16px;right:16px}._2qbXIW_empty[data-compact=true]{inset:auto 12px 12px}._2qbXIW_empty strong{font-size:14px;font-weight:600;display:block}._2qbXIW_empty p{color:var(--dsw-alias-label-secondary);margin:4px 0 10px}._2qbXIW_empty ._2qbXIW_searched{margin:-4px 0 10px}._2qbXIW_folder{align-items:center;gap:8px;margin:8px 0 0;font-size:13px;display:flex}._2qbXIW_folder select{min-width:0;height:28px;font:inherit;font-family:var(--ds-font-family-code,Consolas, monospace);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-sm);border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);flex:1;font-size:12px}@media (prefers-reduced-motion:reduce){._2qbXIW_chip{transition:none}}._2qbXIW_pairBody>._2qbXIW_body{padding-top:8px}._2qbXIW_note{color:var(--dsw-alias-label-secondary);margin:6px 0 0;font-size:12px;line-height:18px}._2qbXIW_head:focus-visible,._2qbXIW_row:focus-visible,._2qbXIW_counter:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}._2qbXIW_number{corner-shape:round;color:#fff;background:var(--tone);font-variant-numeric:tabular-nums;border-radius:50%;flex:none;place-items:center;width:20px;height:20px;font-size:12px;font-weight:600;line-height:1;display:grid}._2qbXIW_title{text-overflow:ellipsis;white-space:nowrap;min-width:0;font-weight:600;font-size:var(--dsh-content-font-size,14px);flex:1;overflow:hidden}._2qbXIW_kind{border-radius:var(--dsw-radius-xs);color:var(--ink);background:color-mix(in srgb, var(--tone) 12%, transparent);flex:none;padding:0 7px;font-size:12px;line-height:22px}._2qbXIW_body{padding:0 14px 8px 42px}._2qbXIW_text{font-size:var(--dsh-content-font-size,14px);line-height:calc(24px + var(--dsh-content-font-delta,0px));overflow-wrap:anywhere}._2qbXIW_text>:first-child{margin-top:0}._2qbXIW_text>:last-child{margin-bottom:0}._2qbXIW_cardText{display:contents}._2qbXIW_glue{white-space:nowrap}._2qbXIW_flag{color:var(--dsw-alias-label-secondary);margin:6px 0 0;font-size:12px;line-height:18px}._2qbXIW_flag:before{content:"";vertical-align:1px;corner-shape:round;background:var(--dsw-alias-state-warn-primary,#b7791f);border-radius:50%;width:6px;height:6px;margin-right:6px;display:inline-block}._2qbXIW_actions{flex-wrap:wrap;gap:2px;margin:6px 0 0 -8px;display:flex}._2qbXIW_actions button{color:var(--dsw-alias-label-primary);font-weight:400}._2qbXIW_counter{pointer-events:auto;text-align:left;cursor:pointer;border-radius:var(--dsw-radius-sm);height:28px;font:inherit;color:var(--dsw-alias-label-secondary);background:0 0;border:0;padding:0 12px;font-size:13px;position:absolute}._2qbXIW_counter:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}._2qbXIW_pending{white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;position:absolute}._2qbXIW_pending[data-on-page=true]{border-radius:var(--dsw-radius-xs);color:#5c6168;background:#ffffffe6;padding:2px 8px}._2qbXIW_contents{box-sizing:border-box;padding:10px 8px;overflow:auto}._2qbXIW_row{box-sizing:border-box;border-radius:var(--dsw-radius-sm);width:100%;min-height:32px;color:var(--dsw-alias-label-secondary);font:inherit;text-align:left;cursor:pointer;background:0 0;border:0;align-items:center;gap:8px;padding:5px 8px;font-size:13px;line-height:18px;display:flex}._2qbXIW_row[data-depth="0"]{color:var(--dsw-alias-label-primary)}._2qbXIW_row[data-depth="1"]{padding-left:20px}._2qbXIW_row[data-depth="2"]{padding-left:32px}._2qbXIW_row:hover{background:var(--dsw-alias-interactive-bg-hover)}._2qbXIW_row[aria-current=true]{background:var(--dsw-alias-interactive-bg-active,var(--dsw-alias-interactive-bg-hover));color:var(--dsw-alias-label-primary);font-weight:500}._2qbXIW_row>span:first-child{overflow-wrap:anywhere;flex:1;min-width:0}._2qbXIW_dots{color:var(--dsw-alias-label-secondary);flex:none;align-items:center;gap:3px;font-size:11px;display:flex}._2qbXIW_dot{corner-shape:round;background:var(--ink);border-radius:50%;width:6px;height:6px}._2qbXIW_bar{align-items:center;gap:6px;min-width:0;display:flex}._2qbXIW_segment{border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover);padding:2px;display:inline-flex}._2qbXIW_segment:has(+._2qbXIW_bar){margin-right:12px}._2qbXIW_segment button{height:24px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;white-space:nowrap;background:0 0;border:0;border-radius:6px;padding:0 10px;font-size:13px}._2qbXIW_segment button>b{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);margin-left:5px;font-weight:500}._2qbXIW_segment button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft,0 1px 2px #0002);font-weight:500}body[data-ds-dark-theme] ._2qbXIW_segment button[aria-pressed=true]{background:color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent)}._2qbXIW_status{color:var(--dsw-alias-label-secondary);white-space:nowrap;font-variant-numeric:tabular-nums;text-overflow:ellipsis;font-size:12px;overflow:hidden}._2qbXIW_progress{width:48px;height:3px;accent-color:var(--dsw-alias-state-business-primary)}._2qbXIW_panel{box-sizing:border-box;white-space:normal;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);width:300px;max-width:calc(100vw - 16px);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent);border:0;margin:0;padding:12px;font-size:13px;line-height:20px;position:fixed;inset:auto;overflow:auto}._2qbXIW_panel>strong{margin:0 0 8px;font-size:14px;font-weight:600;display:block}._2qbXIW_side{box-sizing:border-box;border-left:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);width:300px;max-width:46%;color:var(--dsw-alias-label-primary);flex:none;padding:10px 12px 12px;font-size:13px;line-height:20px;overflow:auto}._2qbXIW_sideHead{justify-content:space-between;align-items:center;gap:8px;margin:0 -4px 4px 0;display:flex}._2qbXIW_sideHead>strong{font-size:14px;font-weight:600}._2qbXIW_about{color:var(--dsw-alias-label-secondary);margin:0 0 8px}._2qbXIW_choice{border-radius:var(--dsw-radius-sm);cursor:pointer;align-items:flex-start;gap:8px;margin:0 -4px;padding:6px 8px;display:flex}._2qbXIW_choice:hover{background:var(--dsw-alias-interactive-bg-hover)}._2qbXIW_choice input{accent-color:var(--dsw-alias-state-business-primary);margin:3px 0 0}._2qbXIW_choice small{color:var(--dsw-alias-label-secondary);font-size:12px;display:block}._2qbXIW_choice[data-disabled=true]{opacity:.5;cursor:default}._2qbXIW_span{color:var(--dsw-alias-label-secondary);align-items:center;gap:4px;margin-top:2px;display:flex}._2qbXIW_span input{box-sizing:border-box;text-align:center;width:6ch;height:24px;font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-xs);border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);font-variant-numeric:tabular-nums;padding:0 4px;font-size:12px}._2qbXIW_hint{color:var(--dsw-alias-label-secondary);margin:4px 0 0;font-size:12px}._2qbXIW_facts{border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);margin:8px 0 10px;padding:8px 0 0;font-size:12px;line-height:18px}._2qbXIW_facts p{margin:0}._2qbXIW_where{color:var(--dsw-alias-label-primary);flex-wrap:wrap;align-items:baseline;gap:2px 8px;margin:8px 0 0;font-size:12px;line-height:18px;display:flex}._2qbXIW_where>span{overflow-wrap:anywhere;min-width:0}._2qbXIW_linkButton{font:inherit;color:var(--dsw-alias-label-secondary);cursor:pointer;text-underline-offset:2px;border-radius:var(--dsw-radius-xs);background:0 0;border:0;padding:0;text-decoration:underline}._2qbXIW_linkButton:hover{color:var(--dsw-alias-label-primary)}._2qbXIW_panelActions{justify-content:flex-end;align-items:center;gap:6px;display:flex}._2qbXIW_panelActions>:first-child{margin-right:auto}._2qbXIW_problem{color:var(--dsw-alias-state-error-primary);margin:0 0 8px;font-size:12px}._2qbXIW_groups{border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);margin:12px 0 0;padding:10px 0 0}._2qbXIW_groups>strong{color:var(--dsw-alias-label-secondary);margin:0 0 4px;font-size:12px;font-weight:500;display:block}._2qbXIW_group{border-radius:var(--dsw-radius-sm);flex-wrap:wrap;align-items:center;gap:4px 8px;margin:0 -4px;padding:6px 8px;display:flex}._2qbXIW_group[data-shown=true]{background:var(--dsw-alias-interactive-bg-hover)}._2qbXIW_groupText{flex-direction:column;flex:160px;min-width:0;display:flex}._2qbXIW_groupText small{color:var(--dsw-alias-label-secondary);font-size:12px}._2qbXIW_groupText ._2qbXIW_groupFrom{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}._2qbXIW_groupActions{flex-wrap:wrap;flex:none;gap:4px;max-width:100%;display:flex}._2qbXIW_groupConfirm{flex:100%}._2qbXIW_groupConfirm p{margin:4px 0 6px;font-size:12px;line-height:18px}._2qbXIW_sheet{background:var(--dsw-alias-bg-layer-1);border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);flex:none;max-height:46%;overflow:auto;box-shadow:0 -6px 20px #0000000f}._2qbXIW_sheet ._2qbXIW_head{background:inherit;height:44px;position:sticky;top:0}._2qbXIW_sheetNav{flex:none;gap:2px;display:flex}._2qbXIW_sheet ._2qbXIW_body{padding-bottom:12px;padding-left:42px}@media (prefers-reduced-motion:reduce){._2qbXIW_card{transition:none}}` },
} }) });
