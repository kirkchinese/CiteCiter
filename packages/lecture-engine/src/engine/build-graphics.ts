/**
 * Builders for graphic elements: shapes, axes, plots, geometric constructions, the SVG subset, images and the
 * annotation elements created by `mark` and `arrow`. Geometry is computed in board units, then localized to the box.
 */
import type { AxesSpec, ColorToken, Dir8, Rect, Vec2 } from '../protocol/types.ts'
import type { FrameMap, GeoValue, Glyph, GlyphRun, Ink, InkColor } from './model.ts'
import { type Mat, type Seg, arcSegs, arrowheadSegs, braceSegs, ellipseSegs, flatten, fmt, parsePath, pathBounds, pathToD, polylineSegs, rectSegs, transformPath, translate } from '../util/path.ts'
import { compileExpression } from '../util/expr.ts'
import { angleDegrees, clipLine } from '../geometry/geo.ts'
import type { SvgDoc } from '../geometry/svg-subset.ts'
import { cssToToken, parseCssColor } from '../util/colors.ts'
import { BASELINE, LINE_HEIGHT, advance, writeMs } from '../text/metrics.ts'
import { alignRuns, typeset, offsetRuns } from '../text/typeset.ts'
import type { MathProvider } from '../math/provider.ts'
import { center, unionAll } from '../util/rect.ts'
import type { Built, Sizer } from './build-text.ts'

/** Ink in board coordinates before localization. */
export type BoardInk = Ink

const DRAW_MS_PER_UNIT = 0.6

export function strokeInk(segs: readonly Seg[], width: number, color: InkColor, extra: { readonly dash?: boolean; readonly fill?: InkColor; readonly fillAlpha?: number; readonly part?: string } = {}): Ink {
  const length = flatten(segs).length
  return { t: 'stroke', d: pathToD(segs), length, width, color, ms: length * DRAW_MS_PER_UNIT, ...(extra.dash === true ? { dash: true } : {}), ...(extra.fill === undefined ? {} : { fill: extra.fill, fillAlpha: extra.fillAlpha ?? 0.22 }), ...(extra.part === undefined ? {} : { part: extra.part }) }
}

export function fillInk(segs: readonly Seg[], color: InkColor, alpha?: number): Ink {
  return { t: 'fill', d: pathToD(segs), color, ms: 60, ...(alpha === undefined ? {} : { alpha }) }
}

/**
 * A single-line label as a glyph run with its baseline-left origin chosen so the label box sits at `box`.
 * @param symbols - measured symbol advances (scenes from engine 0.8, see SYMBOL_ADVANCES).
 */
export function labelRun(text: string, size: number, color: InkColor, x: number, top: number, symbols = false): { readonly run: GlyphRun; readonly box: Rect } {
  const glyphs: Glyph[] = []
  let w = 0
  let o = 0
  for (const ch of text) {
    const a = advance(ch, 'hand', symbols) * size
    glyphs.push({ ch, x: w, w: a, o })
    w += a
    o += ch.length
  }
  return { run: { font: 'hand', size, x, y: top + BASELINE * size, glyphs, color }, box: [x, top, w, LINE_HEIGHT * size] }
}

export function labelSize(text: string, size: number, symbols = false): readonly [number, number] {
  let w = 0
  for (const ch of text) w += advance(ch, 'hand', symbols) * size
  return [w, LINE_HEIGHT * size]
}

/** Measure once with the same inline TeX layout as board text. Reuse the runs when a parameter moves the label. */
/** @param strict - line breaks and symbol widths of scenes from engine 0.8 (see TypesetOptions.strict). */
export function layoutLabel(text: string, size: number, color: InkColor, math: MathProvider, strict = false) {
  const { width, height, runs } = typeset(text, { font: 'hand', size, maxWidth: Infinity, align: 'start', color, math, ...(strict ? { strict } : {}) })
  const at = (x: number, y: number, ms = 200): Ink[] => offsetRuns(runs, x, y).map(run => ({ t: 'glyphs', run, ms: ms / runs.length }))
  return { width, height, at }
}

/** Smallest size a label inside a shape shrinks to. */
const LABEL_MIN = 18

/**
 * A label inside a box of `maxW`×`maxH`: one line at its size when it fits, else wrapped at the box's width, else
 * smaller, down to {@link LABEL_MIN}. Lines are centred.
 */
export function fitLabel(text: string, size: number, color: InkColor, math: MathProvider, maxW: number, maxH: number, strict = false): { readonly width: number; readonly height: number; readonly fits: boolean; readonly at: (x: number, y: number, ms?: number) => Ink[] } {
  let s = size
  const rules = strict ? { strict } : {}
  let t = typeset(text, { font: 'hand', size: s, maxWidth: Math.max(s, maxW), align: 'center', color, math, ...rules })
  while ((t.width > maxW + 0.5 || t.height > maxH + 0.5) && s > LABEL_MIN) {
    s = Math.max(LABEL_MIN, s - 2)
    t = typeset(text, { font: 'hand', size: s, maxWidth: Math.max(s, maxW), align: 'center', color, math, ...rules })
  }
  const runs = alignRuns(t.runs, t.width, 'center')
  const at = (x: number, y: number, ms = 200): Ink[] => offsetRuns(runs, x, y).map(run => ({ t: 'glyphs', run, ms: ms / runs.length }))
  return { width: t.width, height: t.height, fits: t.width <= maxW + 0.5 && t.height <= maxH + 0.5, at }
}

/** Place a w×h label next to an anchor rect in a direction, `gap` units away. */
export function besideRect(anchor: Rect, dir: Dir8, w: number, h: number, gap: number): Rect {
  const [cx, cy] = center(anchor)
  const r = anchor[0] + anchor[2]
  const b = anchor[1] + anchor[3]
  switch (dir) {
    case 'n': return [cx - w / 2, anchor[1] - gap - h, w, h]
    case 's': return [cx - w / 2, b + gap, w, h]
    case 'e': return [r + gap, cy - h / 2, w, h]
    case 'w': return [anchor[0] - gap - w, cy - h / 2, w, h]
    case 'ne': return [r + gap * 0.5, anchor[1] - h + gap * 0.2, w, h]
    case 'nw': return [anchor[0] - gap * 0.5 - w, anchor[1] - h + gap * 0.2, w, h]
    case 'se': return [r + gap * 0.5, b - gap * 0.2, w, h]
    case 'sw': return [anchor[0] - gap * 0.5 - w, b - gap * 0.2, w, h]
  }
}

/** Shift board-coordinate ink into element-local coordinates. */
export function localize(inks: readonly Ink[], dx: number, dy: number): Ink[] {
  if (dx === 0 && dy === 0) return [...inks]
  const m = translate(-dx, -dy)
  return inks.map((ink): Ink => {
    switch (ink.t) {
      case 'glyphs': return { ...ink, run: { ...ink.run, x: ink.run.x - dx, y: ink.run.y - dy } }
      case 'stroke': return { ...ink, d: pathToD(transformPath(parsePath(ink.d), m)) }
      case 'fill': return { ...ink, d: pathToD(transformPath(parsePath(ink.d), m)) }
      case 'image': return { ...ink, rect: [ink.rect[0] - dx, ink.rect[1] - dy, ink.rect[2], ink.rect[3]] }
      case 'placeholder': return { ...ink, rect: [ink.rect[0] - dx, ink.rect[1] - dy, ink.rect[2], ink.rect[3]] }
    }
  })
}

/** Bounds of board-coordinate ink. */
export function inkBounds(inks: readonly Ink[]): Rect | null {
  const rects: Rect[] = []
  for (const ink of inks) {
    if (ink.t === 'glyphs') {
      const run = ink.run
      const last = run.glyphs[run.glyphs.length - 1]
      if (last === undefined) continue
      const first = run.glyphs[0]!
      rects.push([run.x + first.x, run.y - BASELINE * run.size, last.x + last.w - first.x, LINE_HEIGHT * run.size])
    } else if (ink.t === 'stroke' || ink.t === 'fill') {
      const b = pathBounds(parsePath(ink.d))
      const pad = ink.t === 'stroke' ? ink.width / 2 + 1 : 0
      rects.push([b[0] - pad, b[1] - pad, b[2] + 2 * pad, b[3] + 2 * pad])
    } else rects.push(ink.rect)
  }
  return unionAll(rects)
}

// ---------------------------------------------------------------- frames (axes)

function niceStep(span: number): number {
  const raw = span / 8
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}

/** A tick's label: plain digits, or a mantissa with "×10" and its exponent, written smaller and raised. */
export interface TickText { readonly text: string; readonly exp?: string }

const trimZeros = (s: string) => s.includes('.') ? s.replace(/0+$/u, '').replace(/\.$/u, '') : s
/** Decimals that write `x` exactly (0.125 → 3), at most 12. */
const decimalsOf = (x: number) => {
  if (x === 0) return 0
  for (let d = 0; d <= 12; d += 1) {
    const y = Math.abs(x) * 10 ** d
    const r = Math.round(y)
    if (r !== 0 && Math.abs(y - r) <= 1e-9 * y) return d
  }
  return 12
}

/**
 * Whether an axis writes its ticks as powers of ten: all its numbers below a thousandth with more than three
 * decimals, or reaching a million with a mantissa of at most three decimals; an axis of 10⁸ … 10⁸ + 8 keeps its digits.
 */
export function tickSci(lo: number, hi: number, step: number): boolean {
  const big = Math.max(Math.abs(lo), Math.abs(hi))
  if (big === 0) return false
  if (big < 1e-3) return decimalsOf(step) > 3
  return big >= 1e6 && decimalsOf(step / 10 ** Math.floor(Math.log10(big) + 1e-9)) <= 3
}

/**
 * A tick value with the precision its step needs: 0.25 steps get two decimals, 10⁻⁵ steps no row of zeros. With
 * `sci`, for axes whose numbers reach a million or whose step is below a thousandth, the value is a mantissa times a
 * power of ten (2×10⁻⁵, 1.5×10⁶) instead of zeros or twenty digits.
 */
export function tickText(v: number, step: number, sci: boolean): TickText {
  const s = Math.abs(step)
  if (Math.abs(v) < s * 1e-6) return { text: '0' }
  if (!sci) return { text: trimZeros(v.toFixed(decimalsOf(s))) }
  let exp = Math.floor(Math.log10(Math.abs(v)) + 1e-9)
  const digits = decimalsOf(s / 10 ** exp)
  let mantissa = Number((v / 10 ** exp).toFixed(digits))
  if (Math.abs(mantissa) >= 10) { mantissa /= 10; exp += 1 }
  return { text: `${trimZeros(mantissa.toFixed(digits))}×10`, exp: String(exp) }
}

export function frameToBoard(map: FrameMap, p: Vec2): [number, number] {
  const [ax, ay, aw, ah] = map.area
  return [ax + (p[0] - map.x0) / (map.x1 - map.x0) * aw, ay + ah - (p[1] - map.y0) / (map.y1 - map.y0) * ah]
}

export function boardToFrame(map: FrameMap, p: Vec2): [number, number] {
  const [ax, ay, aw, ah] = map.area
  return [map.x0 + (p[0] - ax) / aw * (map.x1 - map.x0), map.y0 + (ay + ah - p[1]) / ah * (map.y1 - map.y0)]
}

/** Board units per axes unit along x and along y. */
export function frameScale(map: FrameMap): readonly [number, number] {
  return [map.area[2] / (map.x1 - map.x0), map.area[3] / (map.y1 - map.y0)]
}

/** The affine map {@link frameToBoard} applies, for path data written in axes units (y flips). */
export function frameMatrix(map: FrameMap): Mat {
  const [sx, sy] = frameScale(map)
  const [ax, ay, , ah] = map.area
  return [sx, 0, 0, -sy, ax - map.x0 * sx, ay + ah + map.y0 * sy]
}

/** Strokes lying on the edge of the axes area are inside it. */
const CLIP_SLACK = 0.5

/** Parameters along p→q of the part inside the rect (Liang–Barsky), or null when it misses. */
function clipSegment(p: Vec2, q: Vec2, x0: number, y0: number, x1: number, y1: number): readonly [number, number] | null {
  const dx = q[0] - p[0]
  const dy = q[1] - p[1]
  let t0 = 0
  let t1 = 1
  for (const [a, b] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]] as const) {
    if (a === 0) { if (b < 0) return null; continue }
    const r = b / a
    if (a < 0) { if (r > t1) return null; if (r > t0) t0 = r } else { if (r < t0) return null; if (r < t1) t1 = r }
  }
  return t1 - t0 > 1e-9 ? [t0, t1] : null
}

/** A closed polygon cut to the rect (Sutherland–Hodgman; the rect is convex, so any polygon works). */
function clipPolygon(points: readonly Vec2[], x0: number, y0: number, x1: number, y1: number): Vec2[] {
  const cut = (pts: readonly Vec2[], inside: (p: Vec2) => boolean, cross: (a: Vec2, b: Vec2) => Vec2): Vec2[] => {
    const out: Vec2[] = []
    for (let i = 0; i < pts.length; i += 1) {
      const cur = pts[i]!
      const prev = pts[(i + pts.length - 1) % pts.length]!
      if (inside(cur)) { if (!inside(prev)) out.push(cross(prev, cur)); out.push(cur) } else if (inside(prev)) out.push(cross(prev, cur))
    }
    return out
  }
  const atX = (x: number) => (a: Vec2, b: Vec2): Vec2 => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])]
  const atY = (y: number) => (a: Vec2, b: Vec2): Vec2 => [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y]
  let pts: readonly Vec2[] = points
  pts = cut(pts, p => p[0] >= x0, atX(x0))
  pts = cut(pts, p => p[0] <= x1, atX(x1))
  pts = cut(pts, p => p[1] >= y0, atY(y0))
  return cut(pts, p => p[1] <= y1, atY(y1))
}

/**
 * A simple polygon moved inward by `by` along its edge normals, each vertex where its two offset edges meet: a fill
 * inside a stroked outline. A polygon too small for it comes back unchanged.
 */
export function insetPolygon(points: readonly Vec2[], by: number): Vec2[] {
  const n = points.length
  const area = (pts: readonly Vec2[]) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p[0] * q[1] - q[0] * p[1] }, 0)
  const a0 = area(points)
  if (n < 3 || Math.abs(a0) < 1e-6) return [...points]
  // With y down, a positive area runs clockwise on screen and its inside lies left of each edge's direction turned by +90°.
  const side = a0 > 0 ? 1 : -1
  const edge = (i: number) => {
    const p = points[i]!
    const q = points[(i + 1) % n]!
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
    const normal: Vec2 = [-u[1] * side, u[0] * side]
    return { p: [p[0] + normal[0] * by, p[1] + normal[1] * by] as Vec2, u, normal }
  }
  const out: Vec2[] = []
  for (let i = 0; i < n; i += 1) {
    const a = edge((i + n - 1) % n)
    const b = edge(i)
    const cross = a.u[0] * b.u[1] - a.u[1] * b.u[0]
    if (Math.abs(cross) < 1e-6) { out.push(b.p); continue }
    const t = ((b.p[0] - a.p[0]) * b.u[1] - (b.p[1] - a.p[1]) * b.u[0]) / cross
    out.push([a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t])
  }
  return Math.sign(area(out)) === Math.sign(a0) && Math.abs(area(out)) < Math.abs(a0) ? out : [...points]
}

/**
 * Geometry cut to the axes area, the way plots are: the visible stroke pieces and, for a closed outline, the visible
 * area to fill. Geometry inside the area comes back unchanged, so most shapes keep their exact curves.
 * @returns `clipped` false when nothing was outside; `empty` when nothing is inside.
 */
export function clipToArea(segs: readonly Seg[], area: Rect, closed: boolean): { readonly stroke: Seg[]; readonly fill?: Seg[]; readonly clipped: boolean; readonly empty: boolean } {
  const x0 = area[0] - CLIP_SLACK
  const y0 = area[1] - CLIP_SLACK
  const x1 = area[0] + area[2] + CLIP_SLACK
  const y1 = area[1] + area[3] + CLIP_SLACK
  const b = pathBounds(segs)
  if (b[0] >= x0 && b[1] >= y0 && b[0] + b[2] <= x1 && b[1] + b[3] <= y1) return { stroke: [...segs], clipped: false, empty: false }
  const stroke: Seg[] = []
  const fill: Seg[] = []
  for (const line of flatten(segs, 3).lines) {
    const pts: Vec2[] = line.xs.map((x, i) => [x, line.ys[i]!])
    const ring = closed || line.closed
    if (ring) {
      const area = clipPolygon(pts, x0, y0, x1, y1)
      if (area.length >= 3) fill.push(...polylineSegs(area, true))
      pts.push(pts[0]!)
    }
    let open = false
    for (let i = 1; i < pts.length; i += 1) {
      const p = pts[i - 1]!
      const q = pts[i]!
      const t = clipSegment(p, q, x0, y0, x1, y1)
      if (t === null) { open = false; continue }
      const at = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
      if (!open || t[0] > 0) stroke.push(['M', ...at(t[0])])
      stroke.push(['L', ...at(t[1])])
      open = t[1] >= 1
    }
  }
  return { stroke, ...(fill.length > 0 ? { fill } : {}), clipped: true, empty: stroke.length === 0 }
}

const AXIS_MARGIN = { left: 58, right: 30, top: 30, bottom: 46 }

/** Axes that draw nothing: hidden as a whole, or both axes hidden. Their units still place what names them. */
export const axesHidden = (spec: AxesSpec): boolean => spec.hidden === true || (spec.x.hidden === true && spec.y.hidden === true)

/**
 * @param fill - placed by cells or a region made of cells: the axes take their whole height too.
 * @param fine - tick labels with the precision of their step, in scientific notation where needed, and only as many as
 *   have room (scenes from engine 0.8, see Era.fitsAxes).
 */
export function axesSizer(spec: AxesSpec, color: ColorToken, stroke: number, labelSizePx: number, explicit: { readonly w?: number; readonly h?: number }, math: MathProvider, fill = false, fine = false): Sizer & { readonly frameFor: (box: Rect) => FrameMap } {
  const [x0, x1] = spec.x.range[0] <= spec.x.range[1] ? spec.x.range : [spec.x.range[1], spec.x.range[0]]
  const [y0, y1] = spec.y.range[0] <= spec.y.range[1] ? spec.y.range : [spec.y.range[1], spec.y.range[0]]
  const hidden = axesHidden(spec)
  // One hidden axis keeps its range and draws nothing of its own: no line, ticks, numbers, label or grid lines.
  const showX = spec.x.hidden !== true
  const showY = spec.y.hidden !== true
  const m = hidden ? { left: 0, right: 0, top: 0, bottom: 0 } : AXIS_MARGIN
  const ratio = (y1 - y0) / Math.max(1e-9, x1 - x0)
  const frameFor = (box: Rect): FrameMap => {
    let aw = Math.max(10, box[2] - m.left - m.right)
    let ah = Math.max(10, box[3] - m.top - m.bottom)
    if (spec.equal === true) {
      if (ah / aw > ratio) ah = aw * ratio
      else aw = ah / ratio
    }
    return { x0, x1, y0, y1, area: [box[0] + m.left, box[1] + m.top, aw, ah] }
  }
  return {
    frameFor,
    natural(maxW, maxH) {
      let w = explicit.w ?? maxW
      let h = explicit.h ?? (fill && Number.isFinite(maxH) ? maxH : Math.min(Number.isFinite(maxH) ? maxH : w * 0.62, w * 0.75))
      if (spec.equal === true) {
        const aw = w - m.left - m.right
        const ah = h - m.top - m.bottom
        if (ah / aw > ratio) h = aw * ratio + m.top + m.bottom
        else w = ah / ratio + m.left + m.right
      }
      return [Math.ceil(w), Math.ceil(h)]
    },
    build(w, h) {
      const map = frameFor([0, 0, w, h])
      if (hidden) return { inks: [], parts: {}, text: 'frame', revealMs: 0 }
      const inks: Ink[] = []
      const [ax, ay, aw, ah] = map.area
      const toB = (p: Vec2) => frameToBoard(map, p)
      const xAxisY = y0 <= 0 && 0 <= y1 ? 0 : y0
      const yAxisX = x0 <= 0 && 0 <= x1 ? 0 : x0
      const sx = spec.x.step ?? niceStep(x1 - x0)
      const sy = spec.y.step ?? niceStep(y1 - y0)
      const ticks = (lo: number, hi: number, step: number) => {
        const out: number[] = []
        if (fine) {
          // By tick index, so the step's size decides what counts as the last tick, not a fixed 10⁻⁹.
          const first = Math.ceil(lo / step - 1e-6)
          const last = Math.floor(hi / step + 1e-6)
          for (let k = first; k <= last && out.length < 60; k += 1) out.push(k * step)
          return out
        }
        const first = Math.ceil(lo / step - 1e-9) * step
        for (let v = first, k = 0; v <= hi + 1e-9 && k < 60; v += step, k += 1) out.push(Math.round(v / step) * step)
        return out
      }
      const xt = ticks(x0, x1, sx)
      const yt = ticks(y0, y1, sy)
      // Labels: the old two decimals, or the step's precision with every k-th tick labelled, so labels never touch.
      const xSci = tickSci(x0, x1, sx)
      const ySci = tickSci(y0, y1, sy)
      // The tick on the other axis is left unlabelled: within a millionth of a step of it, not of 10⁻⁹.
      const atZero = (v: number, zero: number, step: number) => fine ? Math.abs(v - zero) < Math.abs(step) * 1e-6 : Math.abs(v - zero) < 1e-9
      const text = (v: number, step: number, useSci: boolean): TickText => fine ? tickText(v, step, useSci) : { text: fmt(v) }
      const expSize = labelSizePx * 0.62
      const widthOf = (t: TickText) => labelSize(t.text, labelSizePx, fine)[0] + (t.exp === undefined ? 0 : labelSize(t.exp, expSize, fine)[0])
      const every = (spacing: number, need: number) => !fine ? 1 : [1, 2, 5, 10, 20, 50, 100].find(k => k * spacing >= need) ?? 100
      const xEvery = every(Math.abs(sx) / (x1 - x0) * aw, Math.max(0, ...xt.map(v => widthOf(text(v, sx, xSci)))) + 12)
      const yEvery = every(Math.abs(sy) / (y1 - y0) * ah, labelSizePx * 0.8 + 6)
      const labelAt = (t: TickText, x: number, top: number) => {
        const base = labelRun(t.text, labelSizePx, 'dim', x, top, fine)
        inks.push({ t: 'glyphs', run: base.run, ms: 40 })
        if (t.exp !== undefined) inks.push({ t: 'glyphs', run: labelRun(t.exp, expSize, 'dim', x + base.box[2], top - labelSizePx * 0.12, fine).run, ms: 40 })
      }
      if (spec.grid === true) {
        if (showX) for (const v of xt) { const [bx] = toB([v, 0]); inks.push(strokeInk([['M', bx, ay], ['L', bx, ay + ah]], 1.5, 'dim')) }
        if (showY) for (const v of yt) { const [, by] = toB([0, v]); inks.push(strokeInk([['M', ax, by], ['L', ax + aw, by]], 1.5, 'dim')) }
      }
      const [xa0, xay] = toB([x0, xAxisY])
      const [xa1] = toB([x1, xAxisY])
      const [yax, yay0] = toB([yAxisX, y0])
      const [, yay1] = toB([yAxisX, y1])
      if (showX) inks.push(strokeInk([['M', xa0 - 6, xay], ['L', xa1 + 16, xay], ...arrowheadSegs(xa1 + 18, xay, 0, 14)], stroke, color))
      if (showY) inks.push(strokeInk([['M', yax, yay0 + 6], ['L', yax, yay1 - 16], ...arrowheadSegs(yax, yay1 - 18, -Math.PI / 2, 14)], stroke, color))
      const tick = 7
      // The origin's O stands where both axes cross at zero; with one of them hidden its 0 is a number again.
      const origin = showX && showY && xAxisY === 0 && yAxisX === 0
      for (const v of showX ? xt : []) {
        const [bx, by] = toB([v, xAxisY])
        inks.push(strokeInk([['M', bx, by - tick], ['L', bx, by + tick]], 2, color))
        if (showY && atZero(v, yAxisX, sx) && yAxisX === 0) continue
        if (Math.round(v / sx) % xEvery !== 0) continue
        const label = text(v, sx, xSci)
        labelAt(label, bx - widthOf(label) / 2, by + tick + 2)
      }
      for (const v of showY ? yt : []) {
        const [bx, by] = toB([yAxisX, v])
        inks.push(strokeInk([['M', bx - tick, by], ['L', bx + tick, by]], 2, color))
        if (showX && atZero(v, xAxisY, sy) && xAxisY === 0) continue
        if (Math.round(v / sy) % yEvery !== 0) continue
        const label = text(v, sy, ySci)
        labelAt(label, bx - tick - 6 - widthOf(label), by - LINE_HEIGHT * labelSizePx / 2)
      }
      if (origin) {
        const [ox, oy] = toB([0, 0])
        const { run, box: origin } = labelRun('O', labelSizePx, 'dim', ox - 22, oy + 4, fine)
        // A tick label that would touch the origin's O gives way to it (from engine 0.8).
        if (fine) {
          const touches = (ink: Ink) => {
            if (ink.t !== 'glyphs' || ink.run.size !== labelSizePx) return false
            const last = ink.run.glyphs[ink.run.glyphs.length - 1]
            if (last === undefined) return false
            const x0 = ink.run.x
            const x1 = ink.run.x + last.x + last.w
            const y1 = ink.run.y + 0.2 * labelSizePx
            const y0 = ink.run.y - 0.9 * labelSizePx
            return x0 < origin[0] + origin[2] + 2 && x1 > origin[0] - 2 && y0 < origin[1] + origin[3] - 0.15 * labelSizePx + 2 && y1 > origin[1] + 0.1 * labelSizePx - 2
          }
          const ends: number[] = []
          for (let i = inks.length - 1; i >= 0; i -= 1) {
            const ink = inks[i]!
            if (!touches(ink) || ink.t !== 'glyphs') continue
            const last = ink.run.glyphs[ink.run.glyphs.length - 1]!
            ends.push(ink.run.x + last.x + last.w)
            inks.splice(i, 1)
          }
          // With its exponent, raised after it.
          for (let i = inks.length - 1; i >= 0; i -= 1) {
            const ink = inks[i]!
            if (ink.t === 'glyphs' && ink.run.size < labelSizePx && ends.some(end => Math.abs(ink.run.x - end) < 0.5)) inks.splice(i, 1)
          }
        }
        inks.push({ t: 'glyphs', run, ms: 40 })
      }
      if (spec.x.label !== undefined && showX) {
        // Keep the unit inside the right margin and above the arrow; the last tick sits below it.
        const label = layoutLabel(spec.x.label, labelSizePx + 4, color, math, fine)
        inks.push(...label.at(xa1 + 18 - label.width, xay - tick - label.height - 4, 45 * spec.x.label.length))
      }
      if (spec.y.label !== undefined && showY) {
        const label = layoutLabel(spec.y.label, labelSizePx + 4, color, math, fine)
        inks.push(...label.at(yax + 14, yay1 - 30, 45 * spec.y.label.length))
      }
      return { inks, parts: {}, text: `axes x ${fmt(x0)}..${fmt(x1)}, y ${fmt(y0)}..${fmt(y1)}`, minSize: labelSizePx, revealMs: 900 }
    },
  }
}

// ---------------------------------------------------------------- plots

/** Sample a function plot or a parametric curve into board-space polylines clipped to the frame. */
export function samplePlot(map: FrameMap, f: { readonly y?: string; readonly x?: string; readonly yt?: string; readonly t?: readonly [number, number]; readonly domain?: readonly [number, number] }, params: Readonly<Record<string, number>>): { readonly lines: Vec2[][]; readonly samples: number } {
  const names = Object.keys(params)
  const lines: Vec2[][] = []
  let current: Vec2[] = []
  const lo = map.y0
  const hi = map.y1
  const N = 240
  const push = (p: Vec2 | null) => {
    if (p === null) { if (current.length > 1) lines.push(current); current = []; return }
    current.push(p)
  }
  if (f.y !== undefined) {
    const expr = compileExpression(f.y, ['x', ...names])
    const [d0, d1] = f.domain ?? [map.x0, map.x1]
    let prev: { x: number; y: number } | null = null
    for (let i = 0; i <= N; i += 1) {
      const x = d0 + (d1 - d0) * i / N
      const y = expr.evaluate({ ...params, x })
      const ok = Number.isFinite(y) && y >= lo && y <= hi
      if (ok) {
        if (prev !== null && !(prev.y >= lo && prev.y <= hi) && Number.isFinite(prev.y)) {
          const edge = prev.y > hi ? hi : lo
          const t = (edge - prev.y) / (y - prev.y)
          push(frameToBoard(map, [prev.x + (x - prev.x) * t, edge]))
        }
        push(frameToBoard(map, [x, y]))
      } else {
        if (prev !== null && prev.y >= lo && prev.y <= hi && Number.isFinite(y)) {
          const edge = y > hi ? hi : lo
          const t = (edge - prev.y) / (y - prev.y)
          push(frameToBoard(map, [prev.x + (x - prev.x) * t, edge]))
        }
        push(null)
      }
      prev = { x, y }
    }
  } else if (f.x !== undefined && f.yt !== undefined && f.t !== undefined) {
    const ex = compileExpression(f.x, ['t', ...names])
    const ey = compileExpression(f.yt, ['t', ...names])
    for (let i = 0; i <= N; i += 1) {
      const t = f.t[0] + (f.t[1] - f.t[0]) * i / N
      const x = ex.evaluate({ ...params, t })
      const y = ey.evaluate({ ...params, t })
      push(Number.isFinite(x) && Number.isFinite(y) && y >= lo && y <= hi && x >= map.x0 - 1e-9 && x <= map.x1 + 1e-9 ? frameToBoard(map, [x, y]) : null)
    }
  }
  push(null)
  return { lines, samples: N + 1 }
}

export function plotInks(lines: readonly Vec2[][], color: ColorToken, width: number, dash: boolean): Ink[] {
  return lines.map(points => ({ ...strokeInk(polylineSegs(points), width, color, dash ? { dash: true } : {}), ms: 0 }))
}

// ---------------------------------------------------------------- constructions

export interface GeoDrawStyle {
  readonly color: ColorToken
  readonly width: number
  readonly dash: boolean
  readonly fill: ColorToken | 'none'
  readonly labelSize: number
  /** A point outside the axes is not drawn, as a curve is cut there (scenes from engine 0.8, see Era.fitsAxes). */
  readonly clip?: boolean
}

/** Board-space ink for a solved construction (labels excluded). */
export function geoInks(value: GeoValue, map: FrameMap, style: GeoDrawStyle): { readonly inks: Ink[]; readonly parts: Record<string, Rect>; readonly anchor: Rect } {
  const toB = (p: Vec2) => frameToBoard(map, p)
  const parts: Record<string, Rect> = {}
  switch (value.type) {
    case 'point': {
      const [x, y] = toB(value.p)
      const r = Math.max(5, style.width + 2)
      const [ax, ay, aw, ah] = map.area
      if (style.clip === true && (x < ax - 1 || x > ax + aw + 1 || y < ay - 1 || y > ay + ah + 1)) return { inks: [], parts, anchor: [x - r, y - r, 2 * r, 2 * r] }
      return { inks: [fillInk(ellipseSegs(x, y, r, r), style.color)], parts, anchor: [x - r, y - r, 2 * r, 2 * r] }
    }
    case 'line': {
      const clipped = clipLine(value, map.x0, map.x1, map.y0, map.y1)
      if (clipped === null) return { inks: [], parts, anchor: [toB(value.a)[0], toB(value.a)[1], 1, 1] }
      const a = toB(clipped[0])
      const b = toB(clipped[1])
      return { inks: [strokeInk([['M', a[0], a[1]], ['L', b[0], b[1]]], style.width, style.color, style.dash ? { dash: true } : {})], parts, anchor: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])] }
    }
    case 'circle': {
      const [cx, cy] = toB(value.c)
      const rx = value.r / (map.x1 - map.x0) * map.area[2]
      const ry = value.r / (map.y1 - map.y0) * map.area[3]
      return { inks: [strokeInk(ellipseSegs(cx, cy, rx, ry, -Math.PI / 2), style.width, style.color, { ...(style.dash ? { dash: true } : {}), ...(style.fill === 'none' ? {} : { fill: style.fill }) })], parts, anchor: [cx - rx, cy - ry, 2 * rx, 2 * ry] }
    }
    case 'polygon': {
      const pts = value.points.map(toB)
      const n = pts.length
      for (let i = 0; i < n; i += 1) {
        const a = pts[i]!
        const b = pts[(i + 1) % n]!
        const name = value.names[i]! + value.names[(i + 1) % n]!
        parts[name] = [Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.abs(b[0] - a[0]) + 12, Math.abs(b[1] - a[1]) + 12]
      }
      const ink = strokeInk(polylineSegs(pts, true), style.width, style.color, { ...(style.dash ? { dash: true } : {}), ...(style.fill === 'none' ? {} : { fill: style.fill }) })
      const xs = pts.map(p => p[0])
      const ys = pts.map(p => p[1])
      return { inks: [ink], parts, anchor: [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] }
    }
    case 'angle': {
      const v = toB(value.vertex)
      const a = toB(value.a)
      const b = toB(value.b)
      const a1 = Math.atan2(a[1] - v[1], a[0] - v[0])
      let a2 = Math.atan2(b[1] - v[1], b[0] - v[0])
      let delta = a2 - a1
      while (delta > Math.PI) delta -= Math.PI * 2
      while (delta < -Math.PI) delta += Math.PI * 2
      a2 = a1 + delta
      const degrees = angleDegrees(value)
      if (Math.abs(degrees - 90) < 0.5) {
        const s = 24
        const p1: Vec2 = [v[0] + Math.cos(a1) * s, v[1] + Math.sin(a1) * s]
        const p2: Vec2 = [v[0] + Math.cos(a2) * s, v[1] + Math.sin(a2) * s]
        const p3: Vec2 = [p1[0] + Math.cos(a2) * s, p1[1] + Math.sin(a2) * s]
        return { inks: [strokeInk(polylineSegs([p1, p3, p2]), Math.max(2, style.width - 1), style.color)], parts, anchor: [Math.min(v[0], p3[0]), Math.min(v[1], p3[1]), Math.abs(p3[0] - v[0]) + 1, Math.abs(p3[1] - v[1]) + 1] }
      }
      const r = 36
      const segs = arcSegs(v[0], v[1], r, r, a1, a2)
      const mid = (a1 + a2) / 2
      return { inks: [strokeInk(segs, Math.max(2, style.width - 1), style.color)], parts, anchor: [v[0] + Math.cos(mid) * r - 4, v[1] + Math.sin(mid) * r - 4, 8, 8] }
    }
  }
}

// ---------------------------------------------------------------- SVG subset

/** @param fill - placed by cells or a region made of cells: as large as fits there, not capped at 1.6× its size. */
export function svgSizer(doc: SvgDoc, legacy: boolean, defaultColor: ColorToken, explicit: { readonly w?: number; readonly h?: number }, fill = false): Sizer {
  const [vx, vy, vw, vh] = doc.viewBox
  return {
    natural(maxW, maxH) {
      if (explicit.w !== undefined && explicit.h !== undefined) return [explicit.w, explicit.h]
      const capH = Number.isFinite(maxH) ? maxH : 480
      const k = Math.min((explicit.w ?? maxW) / vw, (explicit.h ?? capH) / vh, fill && Number.isFinite(maxH) ? Infinity : 1.6)
      return [Math.ceil(vw * k), Math.ceil(vh * k)]
    },
    build(w, h) {
      const k = Math.min(w / vw, h / vh)
      const ox = (w - vw * k) / 2 - vx * k
      const oy = (h - vh * k) / 2 - vy * k
      const m: [number, number, number, number, number, number] = [k, 0, 0, k, ox, oy]
      const color = (css: string | null): InkColor | null => {
        if (css === null) return null
        if (legacy) {
          const rgb = parseCssColor(css)
          if (rgb !== null) return `#${rgb.map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`
        }
        return cssToToken(css) ?? defaultColor
      }
      const inks: Ink[] = []
      let ms = 0
      for (const item of doc.items) {
        if (item.kind === 'text') {
          const fill = color(item.fill) ?? defaultColor
          const size = Math.max(14, (item.size ?? 16) * k)
          const tx = (item.x ?? 0) * k + ox
          const ty = (item.y ?? 0) * k + oy
          const glyphs: Glyph[] = []
          let x = 0
          for (const ch of item.text ?? '') { const a = advance(ch, 'hand') * size; glyphs.push({ ch, x, w: a }); x += a }
          const shift = item.anchor === 'middle' ? -x / 2 : item.anchor === 'end' ? -x : 0
          const run: GlyphRun = { font: 'hand', size, x: tx + shift, y: ty, glyphs, color: fill }
          const t = glyphs.reduce((s, g) => s + writeMs(g.ch), 0)
          inks.push({ t: 'glyphs', run, ms: t })
          ms += t
          continue
        }
        const segs = transformPath(item.segs ?? [], m)
        const stroke = color(item.stroke)
        const fill = color(item.fill)
        const width = Math.max(1.5, item.width * k)
        if (stroke !== null) {
          const ink = strokeInk(segs, width, stroke, { ...(item.dash ? { dash: true } : {}), ...(fill !== null ? { fill, fillAlpha: legacy ? 1 : 0.25 } : {}) })
          inks.push(ink)
          ms += ink.ms
          if (item.arrowEnd) {
            const flat = flatten(segs)
            const last = flat.lines[flat.lines.length - 1]
            if (last !== undefined && last.xs.length > 1) {
              const n = last.xs.length
              const angle = Math.atan2(last.ys[n - 1]! - last.ys[n - 2]!, last.xs[n - 1]! - last.xs[n - 2]!)
              inks.push(strokeInk(arrowheadSegs(last.xs[n - 1]!, last.ys[n - 1]!, angle, Math.max(10, width * 3)), width, stroke))
            }
          }
        } else if (fill !== null) {
          inks.push(fillInk(segs, fill, legacy ? 1 : 0.85))
          ms += 120
        }
      }
      return { inks, parts: {}, text: 'svg drawing', revealMs: ms }
    },
  }
}

// ---------------------------------------------------------------- images

/** @param fill - placed by cells or a region made of cells: as large as fits there, not capped at 1.5× its size. */
export function imageSizer(asset: string, width: number, height: number, fit: 'contain' | 'cover', explicit: { readonly w?: number; readonly h?: number }, fill = false): Sizer {
  return {
    natural(maxW, maxH) {
      if (explicit.w !== undefined && explicit.h !== undefined) return [explicit.w, explicit.h]
      const capH = Number.isFinite(maxH) ? maxH : 600
      const k = Math.min((explicit.w ?? maxW) / width, (explicit.h ?? capH) / height, fill && Number.isFinite(maxH) ? Infinity : 1.5)
      return [Math.ceil(width * k), Math.ceil(height * k)]
    },
    build(w, h) {
      const k = fit === 'cover' ? Math.max(w / width, h / height) : Math.min(w / width, h / height)
      const iw = width * k
      const ih = height * k
      const rect: Rect = [(w - iw) / 2, (h - ih) / 2, iw, ih]
      return { inks: [{ t: 'image', asset, rect, ms: 300 }], parts: {}, text: `image ${asset}`, revealMs: 300 }
    },
  }
}

export function placeholderBuilt(label: string, w: number, h: number): Built {
  return { inks: [{ t: 'placeholder', rect: [0, 0, w, h], label, ms: 300 }], parts: {}, text: label, revealMs: 300 }
}

// ---------------------------------------------------------------- shapes, marks and arrows (board space)

export interface ShapeOut {
  readonly inks: Ink[]
  /** Anchor geometry for labels and targets (board). */
  readonly anchor: Rect
  readonly trail?: Vec2[]
}

export function shapePaths(kind: string, points: readonly Vec2[], box: Rect | null, r: number | undefined, d: string | undefined): { readonly segs: Seg[]; readonly closed: boolean; readonly filled: boolean } {
  switch (kind) {
    case 'line': case 'arrow': case 'doubleArrow': case 'polyline':
      return { segs: polylineSegs(points), closed: false, filled: false }
    case 'polygon': return { segs: polylineSegs(points, true), closed: true, filled: false }
    case 'rect': {
      if (points.length >= 2) {
        const [a, b] = [points[0]!, points[1]!]
        return { segs: rectSegs(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])), closed: true, filled: false }
      }
      const bx = box ?? [0, 0, 240, 160]
      return { segs: rectSegs(bx[0], bx[1], bx[2], bx[3]), closed: true, filled: false }
    }
    case 'circle': {
      if (points.length >= 1) { const rr = r ?? 60; return { segs: ellipseSegs(points[0]![0], points[0]![1], rr, rr), closed: true, filled: false } }
      const bx = box ?? [0, 0, 120, 120]
      return { segs: ellipseSegs(bx[0] + bx[2] / 2, bx[1] + bx[3] / 2, bx[2] / 2, bx[3] / 2), closed: true, filled: false }
    }
    case 'ellipse': {
      const bx = box ?? (points.length >= 1 ? [points[0]![0] - 120, points[0]![1] - 75, 240, 150] : [0, 0, 240, 150])
      return { segs: ellipseSegs(bx[0] + bx[2] / 2, bx[1] + bx[3] / 2, bx[2] / 2, bx[3] / 2), closed: true, filled: false }
    }
    case 'path': return { segs: parsePath(d ?? 'M0 0'), closed: (d ?? '').toUpperCase().includes('Z'), filled: false }
    case 'brace': {
      const [a, b] = points.length >= 2 ? [points[0]!, points[1]!] : [[0, 0] as Vec2, [200, 0] as Vec2]
      return { segs: braceSegs(a[0], a[1], b[0], b[1], -Math.max(16, Math.min(40, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.08))), closed: false, filled: false }
    }
    case 'dot': {
      const centers = points.length > 0 ? points : [box === null ? [0, 0] as Vec2 : center(box)]
      const rr = r ?? 7
      return { segs: centers.flatMap(p => ellipseSegs(p[0], p[1], rr, rr)), closed: true, filled: true }
    }
    default: return { segs: polylineSegs(points), closed: false, filled: false }
  }
}

/** End tangent of a path (radians) and its end point. */
export function endTangent(segs: readonly Seg[], atStart = false): { readonly x: number; readonly y: number; readonly angle: number } {
  const flat = flatten(segs)
  const line = atStart ? flat.lines[0] : flat.lines[flat.lines.length - 1]
  if (line === undefined || line.xs.length < 2) return { x: 0, y: 0, angle: 0 }
  if (atStart) return { x: line.xs[0]!, y: line.ys[0]!, angle: Math.atan2(line.ys[0]! - line.ys[1]!, line.xs[0]! - line.xs[1]!) }
  const n = line.xs.length
  return { x: line.xs[n - 1]!, y: line.ys[n - 1]!, angle: Math.atan2(line.ys[n - 1]! - line.ys[n - 2]!, line.xs[n - 1]! - line.xs[n - 2]!) }
}

/** Sampled points of a path (trace trails). */
export function trailOf(segs: readonly Seg[]): Vec2[] {
  const flat = flatten(segs)
  const out: Vec2[] = []
  for (const line of flat.lines) for (let i = 0; i < line.xs.length; i += 1) out.push([line.xs[i]!, line.ys[i]!])
  return out
}

export type MarkKind = 'underline' | 'circle' | 'box' | 'highlight' | 'strike' | 'check' | 'cross' | 'brace'

/**
 * Annotation ink around a board rect.
 * @param tight - the rect hugs its ink (a formula, whose fractions reach its edges) instead of a line of text.
 */
/** @param room - free height below the target, for a brace that must not reach what stands there. */
export function markInks(kind: MarkKind, r: Rect, color: ColorToken, width: number, tight = false, room = Infinity): { readonly inks: Ink[]; readonly labelAnchor: Rect; readonly labelDir: Dir8 } {
  const [x, y, w, h] = r
  const right = x + w
  const bottom = y + h
  switch (kind) {
    case 'underline': {
      const yy = bottom + 6
      return { inks: [strokeInk([['M', x - 4, yy + 1], ['Q', x + w * 0.5, yy + 5, right + 4, yy - 1]], width, color)], labelAnchor: [x, yy, w, 4], labelDir: 's' }
    }
    case 'circle': {
      const rx = w / 2 + Math.max(8, Math.min(18, h * 0.16)) + w * 0.03
      const ry = h / 2 + Math.max(6, Math.min(14, h * 0.12))
      const [cx, cy] = center(r)
      return { inks: [strokeInk(ellipseSegs(cx, cy, rx, ry, -Math.PI * 0.8), width, color)], labelAnchor: [cx - rx, cy - ry, 2 * rx, 2 * ry], labelDir: 'ne' }
    }
    case 'box': return { inks: [strokeInk(rectSegs(x - 8, y - 6, w + 16, h + 12), width, color)], labelAnchor: [x - 8, y - 6, w + 16, h + 12], labelDir: 'ne' }
    case 'highlight': return { inks: [fillInk(tight ? rectSegs(x - 6, y - 4, w + 12, h + 8) : rectSegs(x - 4, y + h * 0.08, w + 8, h * 0.88), color, 0.3)], labelAnchor: r, labelDir: 'ne' }
    case 'strike': return { inks: [strokeInk([['M', x - 6, y + h * 0.55], ['L', right + 6, y + h * 0.45]], width, color)], labelAnchor: r, labelDir: 'e' }
    case 'check': {
      const s = Math.max(24, Math.min(60, h))
      const bx = right + 12
      const by = y + h / 2
      return { inks: [strokeInk([['M', bx, by], ['L', bx + s * 0.35, by + s * 0.35], ['L', bx + s, by - s * 0.45]], width + 1, color)], labelAnchor: [bx, by - s * 0.45, s, s * 0.8], labelDir: 'e' }
    }
    case 'cross': {
      return { inks: [strokeInk([['M', x - 4, y - 2], ['L', right + 4, bottom + 2], ['M', right + 4, y - 2], ['L', x - 4, bottom + 2]], width, color)], labelAnchor: r, labelDir: 'e' }
    }
    case 'brace': {
      // Flatter and closer to the box when something stands below it.
      let depth = Math.max(14, Math.min(34, w * 0.08))
      let gap = 8
      if (gap + depth + width > room) { gap = Math.max(2, Math.min(8, room * 0.2)); depth = Math.max(6, room - gap - width) }
      return { inks: [strokeInk(braceSegs(x, bottom + gap, right, bottom + gap, -depth), width, color)], labelAnchor: [x, bottom + gap, w, depth], labelDir: 's' }
    }
  }
}
