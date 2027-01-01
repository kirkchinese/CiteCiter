/**
 * Placement: flow in regions, grid cells, absolute positions, relative placement and `near` labels, followed by
 * deterministic repair (push flow elements down past collisions, continue an overflowing region on the next panel,
 * clamp into the panel). Repairs are reported as warnings, never errors.
 */
import type { Anchor, Dir8, Id, PlacementSpec, Rect } from '../protocol/types.ts'
import { BOARD_H, BOARD_W, EDGE, insideMargin, panelOf, panelRect, parseCells } from './grid.ts'
import { bottom, center, overlapRatio, right } from '../util/rect.ts'
import { besideRect } from '../engine/build-graphics.ts'

/** Content boxes may overlap other content by at most 4% of the smaller area. */
export const OVERLAP_LIMIT = 0.04
export const DIR_ORDER: readonly Dir8[] = ['ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'n']

export interface Obstacle {
  readonly id: Id
  readonly box: Rect
  /** How warnings name it, when its id is the engine's own (`text "c"` rather than `_t4`). */
  readonly label?: string
  /** A shape, frame or picture: content placed entirely inside it is a label in a box, not a collision. */
  readonly container?: boolean
  /** A line, arrow or brace: its box is mostly empty, so text beside or across it is not a collision. */
  readonly thin?: boolean
}

export interface PlaceEnv {
  regionRect(name: string): { readonly rect: Rect; readonly panel: number; readonly base: string } | null
  readonly main: string
  /** Margin kept free at the board's edges (the scene's era: 40, or EDGE for scenes of engines before 0.5). */
  readonly margin: number
  /**
   * A `below` chain that reaches the bottom goes on in a second column or on the next panel instead of being clamped
   * onto the writing above it (scenes from engine 0.6 on).
   */
  readonly columns?: boolean
  /** Current flow cursor (y) of a region key such as "main@1". */
  cursor(key: string): number | undefined
  /** Content boxes that new content must not cover. */
  obstacles(exclude: ReadonlySet<Id>): readonly Obstacle[]
  /** Annotation boxes labels should avoid. */
  annotations(exclude: ReadonlySet<Id>): readonly Obstacle[]
  liveBox(id: Id): Rect | undefined
  /** Panel the camera currently shows. */
  readonly panel: number
}

export interface PlaceRequest {
  readonly spec: PlacementSpec
  readonly natural: (maxW: number, maxH: number) => readonly [number, number]
  /** Gap below flow elements. */
  readonly gap: number
  readonly exclude: ReadonlySet<Id>
  readonly label: string
  /** Resolved `near` target rect and a preferred direction (polygon side normal). */
  readonly near?: { readonly rect: Rect; readonly preferred?: Dir8 }
  /** Region used when the spec names none (title-like defaults). */
  readonly region?: string
  /** Graphics that scale to any width (axes, images, SVG): inside the board margin they simply get narrower. */
  readonly elastic?: boolean
  /** Content that fills its cells or region where it can and stands in their middle where it cannot. */
  readonly center?: boolean
  /** Writing in the cells of a box: laid out inside this rect, centred both ways unless `align` says left or right. */
  readonly inside?: Rect
}

export interface Placed {
  readonly box: Rect
  readonly panel: number
  /** Flow region key ("main@1") when placed by flow. */
  readonly flow?: string
  readonly warnings: readonly string[]
  /** Set when an overflowing region or chain continued on another panel. */
  readonly pannedTo?: number
  /** Plain facts that ask for no correction (a chain that went on on another panel). */
  readonly notes?: readonly string[]
}

const regionKey = (base: string, panel: number) => `${base}@${panel}`

function collider(box: Rect, obstacles: readonly Obstacle[]): Obstacle | null {
  let best: Obstacle | null = null
  for (const o of obstacles) {
    if (o.thin === true) continue
    if (o.container === true && contains(o.box, box)) continue
    if (overlapRatio(box, o.box) > OVERLAP_LIMIT && (best === null || bottom(o.box) > bottom(best.box))) best = o
  }
  return best
}

/**
 * Whether `inner` lies inside `outer`, within 2 units.
 * @param outer - the containing box.
 * @param inner - the contained box.
 * @returns true when every edge of `inner` is inside `outer`.
 */
export function contains(outer: Rect, inner: Rect): boolean {
  return inner[0] >= outer[0] - 2 && inner[1] >= outer[1] - 2 && right(inner) <= right(outer) + 2 && bottom(inner) <= bottom(outer) + 2
}

/** Move a box inside a panel, `edge` from its sides. */
export function clampToPanel(box: Rect, panel: number, edge = EDGE): { readonly box: Rect; readonly moved: boolean } {
  const p = panelRect(panel)
  let [x, y] = box
  const [, , w, h] = box
  const x0 = p[0] + edge
  const x1 = p[0] + p[2] - edge
  const y0 = edge
  const y1 = BOARD_H - edge
  if (x + w > x1) x = x1 - w
  if (x < x0) x = x0
  if (y + h > y1) y = y1 - h
  if (y < y0) y = y0
  return { box: [x, y, w, h], moved: Math.abs(x - box[0]) > 0.5 || Math.abs(y - box[1]) > 0.5 }
}

function anchored(pos: readonly [number, number], anchor: Anchor, w: number, h: number): Rect {
  const [x, y] = pos
  switch (anchor) {
    case 'center': return [x - w / 2, y - h / 2, w, h]
    case 'top': return [x - w / 2, y, w, h]
    case 'bottom': return [x - w / 2, y - h, w, h]
    case 'left': return [x, y - h / 2, w, h]
    case 'right': return [x - w, y - h / 2, w, h]
    case 'topLeft': return [x, y, w, h]
    case 'topRight': return [x - w, y, w, h]
    case 'bottomLeft': return [x, y - h, w, h]
    case 'bottomRight': return [x - w, y - h, w, h]
  }
}

function alignX(align: PlacementSpec['align'], x: number, width: number, w: number): number {
  return align === 'center' ? x + (width - w) / 2 : align === 'end' ? x + width - w : x
}

function flowPlace(env: PlaceEnv, req: PlaceRequest, regionName: string, warnings: string[]): Placed {
  const resolved = env.regionRect(regionName)
  if (resolved === null) throw new PlacementError(`region "${regionName}" does not exist`)
  let panel = resolved.panel
  let region = resolved.rect
  const base = resolved.base
  let pannedTo: number | undefined
  const obstacles = env.obstacles(req.exclude)
  for (let guard = 0; guard < 8; guard += 1) {
    const key = regionKey(base, panel)
    const top = env.cursor(key) ?? region[1]
    // A shape that fills its region takes what is left of it, however little; text gets at least 80 to wrap in.
    const maxH = req.center === true ? Math.max(1, bottom(region) - top) : Math.max(80, bottom(region) - top)
    const [w, h] = req.natural(req.spec.w ?? region[2], maxH)
    let y = top
    const x = req.center === true ? region[0] + (region[2] - Math.min(w, region[2])) / 2 : alignX(req.spec.align, region[0], region[2], Math.min(w, region[2]))
    for (let k = 0; k < 40; k += 1) {
      const hit = collider([x, y, w, h], obstacles)
      if (hit === null) break
      y = bottom(hit.box) + req.gap
    }
    const empty = env.cursor(key) === undefined || env.cursor(key) === region[1]
    if (y + h <= bottom(region) + 1 || (empty && y === region[1])) {
      if (y + h > bottom(region) + 1) warnings.push(`${req.label} is taller than region ${base}`)
      return { box: [x, y, w, h], panel, flow: key, warnings, ...(pannedTo === undefined ? {} : { pannedTo }) }
    }
    if (panel >= 8) {
      warnings.push(`${req.label} does not fit in region ${base}; placed below its content`)
      return { box: [x, y, w, h], panel, flow: key, warnings }
    }
    panel += 1
    const next = env.regionRect(`${base}@${panel}`)
    if (next === null) break
    region = next.rect
    pannedTo = panel
    warnings.push(`region ${base} is full; ${req.label} continues on panel ${panel} (camera pans)`)
  }
  throw new PlacementError(`no room for ${req.label}`)
}

export class PlacementError extends Error {}

/** Least width a chain wraps to in a second column: a third of the board. */
const COLUMN_MIN = BOARD_W / 3

/**
 * A `below` element whose chain has reached the bottom: where a teacher would go on. Pushed down past what it would
 * cover it still fits, so it stays; otherwise a second column right of the writing in its column, at the top of its
 * region, if it fits there at its width or wrapped to a third of the board; otherwise the following panels, each at
 * the chain's x below what stands there and then in that panel's second column (the camera pans). A second column
 * needs no word to the model and a new panel only a plain note. Never onto writing: if nothing fits, it says what it
 * covers and how to make room.
 * @returns null when the element fits below its reference as it is.
 */
function continueBelow(env: PlaceEnv, req: PlaceRequest, box: Rect, panel: number, region: Rect, refId: Id): Placed | null {
  const obstacles = env.obstacles(req.exclude)
  const limit = BOARD_H - env.margin
  const pushDown = (b: Rect): { readonly box: Rect; readonly hit: Obstacle | null } => {
    let first: Obstacle | null = null
    for (let k = 0; k < 40; k += 1) {
      const hit = collider(b, obstacles)
      if (hit === null) return { box: b, hit: first }
      first ??= hit
      b = [b[0], bottom(hit.box) + 16, b[2], b[3]]
    }
    return { box: b, hit: first }
  }
  const here = pushDown(box)
  if (bottom(here.box) <= limit + 0.5) return null
  const top = Math.max(region[1], env.margin)
  /** The second column of panel `p` for a chain standing at x … x + width there, or null when it has no room. */
  const column = (p: number, x: number, width: number): Rect | null => {
    const pr = panelRect(p)
    // Writing in this column: everything that shares its horizontal span; writing above the column's top (a title
    // across the board) is not part of it.
    let edge = x + width
    for (const o of obstacles) if (o.thin !== true && o.box[0] < x + width && o.box[0] + o.box[2] > x && o.box[1] < limit && o.box[1] + o.box[3] > top) edge = Math.max(edge, o.box[0] + o.box[2])
    const x2 = Math.max(edge + 60, pr[0] + BOARD_W / 2 <= edge + 60 ? edge + 60 : pr[0] + BOARD_W / 2 > edge ? pr[0] + BOARD_W / 2 : edge + 60)
    const room = pr[0] + pr[2] - env.margin - x2
    if (room < Math.min(COLUMN_MIN, width)) return null
    const [w, h] = req.natural(Math.min(room, Math.max(width, COLUMN_MIN)), BOARD_H)
    if (w > room + 0.5) return null
    const there = pushDown([x2, top, w, h])
    return bottom(there.box) <= limit + 0.5 ? there.box : null
  }
  const second = column(panel, box[0], box[2])
  if (second !== null) return { box: second, panel, warnings: [] }
  // The same chain on a following panel, inside that panel's margins; the last measurement is the one of the box
  // returned, so the build uses its width.
  for (let next = panel + 1; next <= 8; next += 1) {
    const pr = panelRect(next)
    const left = pr[0] + env.margin
    const inner = pr[2] - 2 * env.margin
    const [w, h] = req.natural(Math.min(box[2], inner), BOARD_H)
    const x = Math.max(left, Math.min(box[0] + (next - panel) * BOARD_W, left + inner - w))
    const down = pushDown([x, top, w, h])
    const there = bottom(down.box) <= limit + 0.5 ? down.box : column(next, x, w)
    if (there !== null) return { box: there, panel: next, pannedTo: next, warnings: [], notes: [`${req.label} is now on panel ${next}`] }
  }
  req.natural(box[2], BOARD_H)
  const clamped = clampToPanel(here.box, panel).box
  const covered = collider(clamped, obstacles)
  return { box: clamped, panel, warnings: [`${req.label} does not fit below ${refId}${covered === null ? '' : ` and covers ${covered.label ?? covered.id}`}; erase something, use another region or start a new scene`] }
}

/** Resolve a placement. @throws PlacementError for unknown regions or references. */
export function place(env: PlaceEnv, req: PlaceRequest): Placed {
  const s = req.spec
  const warnings: string[] = []
  const finish = (box: Rect, panel: number, push?: 'down' | 'up' | 'right' | 'left'): Placed => {
    let b = box
    if (push !== undefined) {
      const obstacles = env.obstacles(req.exclude)
      for (let k = 0; k < 40; k += 1) {
        const hit = collider(b, obstacles)
        if (hit === null) break
        if (k === 0) warnings.push(`${req.label} moved to avoid ${hit.label ?? hit.id}`)
        if (push === 'down') b = [b[0], bottom(hit.box) + 16, b[2], b[3]]
        else if (push === 'up') b = [b[0], hit.box[1] - 16 - b[3], b[2], b[3]]
        else if (push === 'right') b = [right(hit.box) + 16, b[1], b[2], b[3]]
        else b = [hit.box[0] - 16 - b[2], b[1], b[2], b[3]]
      }
    } else {
      const hit = collider(b, env.obstacles(req.exclude))
      if (hit !== null) warnings.push(`${req.label} overlaps ${hit.label ?? hit.id}`)
    }
    const clamped = clampToPanel(b, panel)
    if (clamped.moved) warnings.push(`${req.label} was moved inside the board`)
    return { box: clamped.box, panel, warnings }
  }
  if (s.cells !== undefined) {
    const cells = parseCells(s.cells)
    if (cells === null) throw new PlacementError(`cells "${s.cells}" are not like "B2:H4"`)
    if (req.inside !== undefined) {
      const r = req.inside
      const [w, h] = req.natural(s.w ?? r[2], s.h ?? r[3])
      const x = s.align === 'start' ? r[0] : s.align === 'end' ? r[0] + r[2] - w : r[0] + (r[2] - w) / 2
      return finish([x, r[1] + Math.max(0, (r[3] - h) / 2), w, h], cells.panel)
    }
    // Scenes of engines before 0.5 kept no margin: their cells are placed and clamped as those engines did.
    if (env.margin <= EDGE) {
      const [w, h] = req.natural(s.w ?? cells.rect[2], s.h ?? cells.rect[3])
      const x = alignX(s.align, cells.rect[0], cells.rect[2], Math.min(w, cells.rect[2]))
      if (h > cells.rect[3] + 1) warnings.push(`${req.label} is taller than cells ${s.cells}`)
      return finish([x, cells.rect[1], w, h], cells.panel)
    }
    // Content starts inside the board margin where its cells reach into it. Graphics just get smaller; text, lists,
    // tables and code as wide as their cells are laid out again inside the margin when that changes neither their
    // lines nor their size, and otherwise keep their layout and as much of the margin as their cells leave.
    const c = cells.rect
    const room = insideMargin(c, cells.panel, env.margin)
    let [w, h] = req.elastic === true ? req.natural(s.w ?? room[2], s.h ?? room[3]) : req.natural(s.w ?? c[2], s.h ?? c[3])
    if (req.elastic !== true && s.w === undefined && w > room[2] + 0.5) {
      const unbounded = (maxW: number): readonly [number, number] | null => {
        try { return req.natural(maxW, Infinity) } catch (error) { if (error instanceof Error) return null /* a table whose columns cannot be that narrow */; throw error }
      }
      const bounded = (maxW: number): readonly [number, number] | null => {
        try { return req.natural(maxW, s.h ?? c[3]) } catch (error) { if (error instanceof Error) return null; throw error }
      }
      // Text shrinks to fit its cells; a narrower box that it fits only smaller or with another line is no better.
      const full = unbounded(c[2])
      const inside = unbounded(room[2])
      const fullFit = bounded(c[2])
      const insideFit = bounded(room[2])
      // The last measurement decides what is built, so a rejected one is undone by measuring the cells again.
      const same = (a: readonly [number, number] | null, b: readonly [number, number] | null) => a !== null && b !== null && Math.abs(a[1] - b[1]) <= 0.5
      if (same(full, inside) && same(fullFit, insideFit)) [w, h] = req.natural(room[2], s.h ?? c[3])
      else [w, h] = req.natural(c[2], s.h ?? c[3])
    }
    // Within its cells and EDGE from the board's edge, as near the margin as it fits.
    const p = panelRect(cells.panel)
    const fit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)))
    const x = fit(req.center === true ? room[0] + (room[2] - w) / 2 : alignX(s.align, room[0], room[2], Math.min(w, room[2])), Math.max(c[0], p[0] + EDGE), Math.min(right(c), right(p) - EDGE) - w)
    const y = fit(req.center === true ? room[1] + (room[3] - h) / 2 : room[1] + h > bottom(room) ? bottom(room) - h : room[1], Math.max(c[1], EDGE), Math.min(bottom(c), BOARD_H - EDGE) - h)
    if (h > cells.rect[3] + 1) warnings.push(`${req.label} is taller than cells ${s.cells}`)
    return finish([x, y, w, h], cells.panel)
  }
  if (s.pos !== undefined) {
    const panel = Math.max(1, Math.floor(s.pos[0] / BOARD_W) + 1)
    const p = panelRect(panel)
    const [w, h] = req.natural(s.w ?? Math.max(120, p[0] + p[2] - env.margin - s.pos[0]), s.h ?? BOARD_H)
    return finish(anchored(s.pos, s.anchor ?? 'topLeft', w, h), panel)
  }
  const relative = s.below !== undefined ? 'below' : s.above !== undefined ? 'above' : s.rightOf !== undefined ? 'rightOf' : s.leftOf !== undefined ? 'leftOf' : null
  if (relative !== null) {
    const refId = (s.below ?? s.above ?? s.rightOf ?? s.leftOf)!
    const ref = env.liveBox(refId)
    if (ref === undefined) throw new PlacementError(`${relative} "${refId}" is not on the board`)
    const gap = s.gap ?? 24
    const panel = panelOf(ref)
    const p = panelRect(panel)
    if (relative === 'below' || relative === 'above') {
      const region = [...['main', 'side', 'left', 'right', 'title', 'a', 'b', 'c', 'd']].map(n => env.regionRect(`${n}@${panel}`)).find(r => r !== null && center(ref)[0] >= r.rect[0] && center(ref)[0] <= right(r.rect))
      const span = region?.rect ?? [p[0] + env.margin, 0, p[2] - 2 * env.margin, BOARD_H]
      const maxW = s.w ?? Math.max(120, right(span) - (s.align === 'center' || s.align === 'end' ? span[0] : ref[0]))
      const [w, h] = req.natural(maxW, BOARD_H)
      const x = s.align === 'center' ? ref[0] + (ref[2] - w) / 2 : s.align === 'end' ? right(ref) - w : ref[0]
      const y = relative === 'below' ? bottom(ref) + gap : ref[1] - gap - h
      if (relative === 'below' && env.columns === true) {
        const placed = continueBelow(env, req, [x, y, w, h], panel, region?.rect ?? span, refId)
        if (placed !== null) return placed
      }
      return finish([x, y, w, h], panel, relative === 'below' ? 'down' : 'up')
    }
    const maxW = s.w ?? Math.max(120, relative === 'rightOf' ? right(p) - env.margin - right(ref) - gap : ref[0] - gap - p[0] - env.margin)
    const [w, h] = req.natural(maxW, BOARD_H)
    const x = relative === 'rightOf' ? right(ref) + gap : ref[0] - gap - w
    const y = s.align === 'center' ? ref[1] + (ref[3] - h) / 2 : s.align === 'end' ? bottom(ref) - h : ref[1]
    return finish([x, y, w, h], panel, relative === 'rightOf' ? 'right' : 'left')
  }
  if (req.near !== undefined) {
    const [w, h] = req.natural(s.w ?? 600, s.h ?? 300)
    const target = req.near.rect
    const panel = panelOf(target)
    const gap = s.gap ?? 10
    const dirs: Dir8[] = s.dir !== undefined ? [s.dir] : req.near.preferred !== undefined ? [req.near.preferred, ...DIR_ORDER.filter(d => d !== req.near?.preferred)] : [...DIR_ORDER]
    const obstacles = [...env.obstacles(req.exclude), ...env.annotations(req.exclude)]
    let best: { box: Rect; score: number; dir: Dir8 } | null = null
    for (const dir of dirs) {
      const candidate = clampToPanel(besideRect(target, dir, w, h, gap), panel, env.margin).box
      let score = 0
      for (const o of obstacles) score += overlapRatio(candidate, o.box)
      if (s.dir === undefined && overlapRatio(candidate, target) > 0.35) score += 1
      if (best === null || score < best.score - 1e-9) best = { box: candidate, score, dir }
      if (score <= OVERLAP_LIMIT) break
    }
    if (best !== null && best.score > OVERLAP_LIMIT && s.dir !== undefined) {
      // A fixed direction moves the label further out instead of turning it.
      for (let extra = 12; extra <= 72; extra += 12) {
        const candidate = clampToPanel(besideRect(target, s.dir, w, h, gap + extra), panel, env.margin).box
        let score = 0
        for (const o of obstacles) score += overlapRatio(candidate, o.box)
        if (score < best.score) best = { box: candidate, score, dir: s.dir }
        if (score <= OVERLAP_LIMIT) break
      }
    }
    if (best !== null && s.dir === undefined && best.dir !== dirs[0]) warnings.push(`${req.label} placed ${best.dir} of its target to stay clear`)
    if (best !== null && best.score > OVERLAP_LIMIT) warnings.push(`${req.label} overlaps nearby content`)
    return { box: best!.box, panel, warnings }
  }
  const regionName = s.in ?? req.region ?? env.main
  const named = /@\d$/u.test(regionName) ? regionName : `${regionName}@${env.panel}`
  return flowPlace(env, req, named, warnings)
}

/** Nearest of the 8 directions to a vector (y down). */
export function dirOf(dx: number, dy: number): Dir8 {
  const a = Math.atan2(dy, dx) * 180 / Math.PI
  const dirs: Dir8[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
  return dirs[((Math.round(a / 45) % 8) + 8) % 8]!
}

export { BOARD_W, BOARD_H }
