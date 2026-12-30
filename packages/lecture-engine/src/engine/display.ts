/**
 * Display list: backend-neutral drawing commands built from a frame sample. Canvas, SVG and any future backend read
 * only this. Coordinates are board units; each element is a group whose transform maps its local ink to its box.
 */
import type { Rect, Vec2 } from '../protocol/types.ts'
import type { ElementModel, FrameItem, FrameState, Glyph, GlyphRun, Ink, InkColor } from './model.ts'
import type { TimedScene } from './timeline.ts'
import { type Flat, flatten, parsePath, pathBounds, pointAtLength } from '../util/path.ts'
import { hashString } from '../util/hash.ts'

export type DrawOp =
  | {
    readonly op: 'stroke'
    readonly d: string
    readonly color: InkColor
    readonly width: number
    readonly alpha: number
    readonly length: number
    /** Revealed fraction of the path length (1 = whole path). */
    readonly prefix: number
    readonly dash: boolean
    readonly fill?: InkColor
    readonly fillAlpha?: number
    readonly seed: number
  }
  | { readonly op: 'fill'; readonly d: string; readonly color: InkColor; readonly alpha: number; readonly seed: number }
  | {
    readonly op: 'glyphs'
    readonly run: GlyphRun
    readonly alpha: number
    /** Revealed glyphs: whole glyphs plus a fraction of the next (sweep). */
    readonly reveal: number
    readonly seed: number
  }
  | { readonly op: 'image'; readonly asset: string; readonly rect: Rect; readonly alpha: number; readonly reveal: number }
  | { readonly op: 'placeholder'; readonly rect: Rect; readonly label: string; readonly alpha: number }

export interface ElementOp {
  readonly key: string
  /**
   * Content identity: changes whenever the drawn content changes under the same key (a key reused after
   * `replaceFrom` or in a later scene, inks rebuilt for new parameter values). Caches key on it, not on `key`.
   */
  readonly rev: string
  /** Local → board: x' = tx + x·sx, y' = ty + y·sy. */
  readonly tx: number
  readonly ty: number
  readonly sx: number
  readonly sy: number
  readonly alpha: number
  /** Board x left of which the eraser has wiped the element. */
  readonly erasedBefore?: number
  /** Box in board units (culling, static-layer bookkeeping). */
  readonly box: Rect
  /** Fully drawn and not moving: renderers may cache it. */
  readonly settled: boolean
  readonly ops: readonly DrawOp[]
}

export interface DisplayList {
  readonly camera: Rect
  readonly elements: readonly ElementOp[]
  readonly pointer: { readonly at: Vec2; readonly tap: number; readonly alpha: number; readonly writing: boolean } | null
  readonly eraser: { readonly at: Vec2; readonly alpha: number } | null
  /** A converted earlier board: filled panels and small print, drawn without chalk grain. */
  readonly plain?: true
}

const flatCache = new Map<string, Flat>()

/** Flattened path with a bounded cache (glyph and stroke paths repeat every frame). */
export function flatOf(d: string): Flat {
  let flat = flatCache.get(d)
  if (flat === undefined) {
    flat = flatten(parsePath(d))
    if (flatCache.size > 4000) flatCache.delete(flatCache.keys().next().value!)
    flatCache.set(d, flat)
  }
  return flat
}

const weight = (ink: Ink): number => Math.max(1, ink.ms)

/** Where the chalk is while revealing an element (element-local), or null. */
export function revealFront(model: ElementModel, r: number): Vec2 | null {
  const inks = model.inks
  if (inks.length === 0) return null
  const total = inks.reduce((s, i) => s + weight(i), 0)
  let pos = Math.min(1, Math.max(0, r)) * total
  for (const ink of inks) {
    const w = weight(ink)
    if (pos > w && ink !== inks[inks.length - 1]) { pos -= w; continue }
    const f = Math.min(1, pos / w)
    switch (ink.t) {
      case 'glyphs': {
        const run = ink.run
        const n = run.glyphs.length
        if (n === 0) return [run.x, run.y]
        const exact = f * n
        const i = Math.min(n - 1, Math.floor(exact))
        const g = run.glyphs[i]!
        const within = exact - i
        const top = g.v !== undefined ? g.v[0] + g.v[1] * 0.5 : -0.3 * run.size
        return [run.x + g.x + g.w * within, run.y + top]
      }
      case 'stroke': {
        const p = pointAtLength(flatOf(ink.d), f * ink.length)
        return [p.x, p.y]
      }
      case 'fill': {
        const b = pathBounds(parsePath(ink.d))
        return [b[0] + b[2] / 2, b[1] + b[3] / 2]
      }
      default: return [ink.rect[0] + ink.rect[2] * f, ink.rect[1] + ink.rect[3] / 2]
    }
  }
  return null
}

function sliceInks(inks: readonly Ink[], mode: ElementModel['reveal'], r: number, seedBase: number): DrawOp[] {
  const out: DrawOp[] = []
  const total = inks.reduce((s, i) => s + weight(i), 0)
  let pos = mode === 'fade' ? total : Math.min(1, Math.max(0, r)) * total
  for (let k = 0; k < inks.length; k += 1) {
    const ink = inks[k]!
    const w = weight(ink)
    if (pos <= 0) break
    const f = pos >= w ? 1 : pos / w
    pos -= w
    const seed = (seedBase + k * 7919) >>> 0
    switch (ink.t) {
      case 'glyphs': out.push({ op: 'glyphs', run: ink.run, alpha: 1, reveal: f * ink.run.glyphs.length, seed }); break
      case 'stroke': out.push({ op: 'stroke', d: ink.d, color: ink.color, width: ink.width, alpha: ink.alpha ?? 1, length: ink.length, prefix: f, dash: ink.dash === true, ...(ink.fill === undefined || f < 1 ? {} : { fill: ink.fill, fillAlpha: ink.fillAlpha ?? 0.22 }), seed }); break
      case 'fill': out.push({ op: 'fill', d: ink.d, color: ink.color, alpha: (ink.alpha ?? 1) * f, seed }); break
      case 'image': out.push({ op: 'image', asset: ink.asset, rect: ink.rect, alpha: 1, reveal: f }); break
      case 'placeholder': out.push({ op: 'placeholder', rect: ink.rect, label: ink.label, alpha: f }); break
    }
  }
  return out
}

interface PlacedGlyph { readonly g: Glyph; readonly run: GlyphRun; readonly x: number; readonly y: number; readonly norm: string }

function placedGlyphs(model: ElementModel, box: Rect): PlacedGlyph[] {
  const sx = model.box[2] === 0 ? 1 : box[2] / model.box[2]
  const sy = model.box[3] === 0 ? 1 : box[3] / model.box[3]
  const out: PlacedGlyph[] = []
  for (const ink of model.inks) {
    if (ink.t !== 'glyphs') continue
    for (const g of ink.run.glyphs) {
      if (g.ch.trim() === '' && g.d === undefined) continue
      out.push({ g, run: ink.run, x: box[0] + (ink.run.x + g.x) * sx, y: box[1] + ink.run.y * sy, norm: g.ch.normalize('NFKC') })
    }
  }
  return out
}

/** Longest common subsequence pairs of normalized characters. */
function matchGlyphs(a: readonly PlacedGlyph[], b: readonly PlacedGlyph[]): Map<number, number> {
  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) dp[i]![j] = a[i]!.norm === b[j]!.norm && a[i]!.norm !== '' ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
  const pairs = new Map<number, number>()
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i]!.norm === b[j]!.norm && a[i]!.norm !== '') { pairs.set(i, j); i += 1; j += 1 }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i += 1
    else j += 1
  }
  return pairs
}

function glyphOp(p: PlacedGlyph, x: number, y: number, alpha: number, seed: number): DrawOp {
  return { op: 'glyphs', run: { ...p.run, x: x - p.g.x, y, glyphs: [p.g] }, alpha, reveal: 1, seed }
}

function morphOps(from: ElementModel, fromBox: Rect, to: ElementModel, p: number, seedBase: number): DrawOp[] {
  const a = placedGlyphs(from, fromBox)
  const b = placedGlyphs(to, to.box)
  const pairs = matchGlyphs(a, b)
  const matchedB = new Set(pairs.values())
  const out: DrawOp[] = []
  a.forEach((ga, i) => {
    const j = pairs.get(i)
    if (j === undefined) { if (p < 1) out.push(glyphOp(ga, ga.x, ga.y, 1 - p, seedBase + i)); return }
    const gb = b[j]!
    out.push(glyphOp(gb, ga.x + (gb.x - ga.x) * p, ga.y + (gb.y - ga.y) * p, 1, seedBase + i))
  })
  b.forEach((gb, j) => { if (!matchedB.has(j) && p > 0) out.push(glyphOp(gb, gb.x, gb.y, p, seedBase + 1000 + j)) })
  return out
}

const contentRevs = new WeakMap<ElementModel, string>()

/**
 * Deterministic content digest of an element model, computed once per (immutable) model: equal inputs give equal
 * revisions in every process, and a reused key with other content gives another one.
 */
function contentRev(model: ElementModel): string {
  let rev = contentRevs.get(model)
  if (rev === undefined) {
    rev = hashString(JSON.stringify([model.key, model.kind, model.box, model.reveal, model.inks])).toString(36)
    contentRevs.set(model, rev)
  }
  return rev
}

function elementOp(timed: TimedScene, item: FrameItem): ElementOp | null {
  if (item.sheet) return item.sheet
  const model = timed.model.elements.get(item.key)
  if (model === undefined) return null
  const seedBase = hashString(item.key)
  // Parameter-driven inks are rebuilt every frame; the parameter values they were made for identify them.
  const rev = item.inkRev === undefined ? contentRev(model) : `${contentRev(model)}:${item.inkRev}`
  if (item.morph !== undefined) {
    const next = timed.model.elements.get(item.morph.next)
    if (next !== undefined) {
      return { key: item.key, rev, tx: 0, ty: 0, sx: 1, sy: 1, alpha: item.opacity, box: item.box, settled: false, ops: morphOps(model, item.box, next, item.morph.p, seedBase) }
    }
  }
  const inks = item.inks ?? model.inks
  const ops = sliceInks(inks, model.reveal, item.reveal, seedBase)
  // Rebuilt ink is already localized to the new box, unlike a scaled copy of the creation ink.
  const sx = item.inks !== undefined || model.box[2] === 0 ? 1 : item.box[2] / model.box[2]
  const sy = item.inks !== undefined || model.box[3] === 0 ? 1 : item.box[3] / model.box[3]
  const alpha = item.opacity * (model.reveal === 'fade' ? item.reveal : 1)
  return {
    key: item.key, rev, tx: item.box[0], ty: item.box[1], sx, sy, alpha, box: item.box,
    ...(item.eraseFront === undefined ? {} : { erasedBefore: item.eraseFront }),
    settled: item.settled, ops,
  }
}

/** Build the display list of a frame. */
export function displayList(timed: TimedScene, frame: FrameState): DisplayList {
  const elements: ElementOp[] = []
  for (const item of frame.items) {
    const op = elementOp(timed, item)
    if (op !== null && op.ops.length > 0 && op.alpha > 0.001) elements.push(op)
  }
  return { camera: frame.camera, elements, pointer: frame.pointer, eraser: frame.eraser, ...timed.model.legacy === true && { plain: true } }
}
