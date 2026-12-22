/**
 * Declarative ruler-and-compass constructions solved by the engine (the model never computes intersections).
 * Everything here works in frame units (y up); callers map results to the board through the frame.
 */
import type { GeoSpec, Id, Vec2 } from '../protocol/types.ts'
import type { GeoValue } from '../engine/model.ts'
import { compileExpression } from '../util/expr.ts'

/** Looks up solved constructions by id; `poly#AB` and `AB` (two point ids) name lines too. */
export interface GeoEnv {
  get(id: string): GeoValue | undefined
}

export type LineLike = { readonly a: Vec2; readonly b: Vec2; readonly extent: 'segment' | 'line' | 'ray' }

const EPS = 1e-9

export function geoDependencies(spec: GeoSpec): string[] {
  if ('point' in spec) return []
  if ('segment' in spec) return [...spec.segment]
  if ('line' in spec) return [...spec.line]
  if ('ray' in spec) return [...spec.ray]
  if ('polygon' in spec) return [...spec.polygon]
  if ('circle' in spec) return [spec.circle.center, ...(spec.circle.through === undefined ? [] : [spec.circle.through])]
  if ('midpoint' in spec) return [...spec.midpoint]
  if ('intersect' in spec) return [...spec.intersect]
  if ('perpendicular' in spec) return [spec.perpendicular.through, spec.perpendicular.to]
  if ('parallel' in spec) return [spec.parallel.through, spec.parallel.to]
  if ('foot' in spec) return [spec.foot.from, spec.foot.to]
  if ('angle' in spec) return [...spec.angle]
  return [spec.on]
}

/** Parameter names read by a point's coordinate expressions or an `on` position. */
export function geoParams(spec: GeoSpec, params: Readonly<Record<string, number>>): string[] {
  const names = Object.keys(params)
  const read = (c: number | string): string[] => typeof c === 'number' ? [] : compileExpression(c, names).vars.slice()
  if ('point' in spec) return [...read(spec.point[0]), ...read(spec.point[1])]
  if ('on' in spec) return read(spec.t)
  return []
}

function point(env: GeoEnv, id: string, what: string): Vec2 {
  const v = env.get(id)
  if (v === undefined) throw new Error(`${what} "${id}" does not exist`)
  if (v.type !== 'point') throw new Error(`${what} "${id}" is a ${v.type}, not a point`)
  return v.p
}

/** Resolve a line-like reference: a segment/line/ray element, a polygon side "poly#AB" or two point ids "AB". */
export function lineOf(env: GeoEnv, ref: string): LineLike {
  const v = env.get(ref)
  if (v !== undefined) {
    if (v.type === 'line') return v
    throw new Error(`"${ref}" is a ${v.type}, not a line`)
  }
  const side = /^([A-Za-z][\w-]*)#([A-Za-z][A-Za-z0-9_']*)$/u.exec(ref)
  if (side !== null) {
    const poly = env.get(side[1]!)
    if (poly === undefined || poly.type !== 'polygon') throw new Error(`"${side[1]}" is not a polygon`)
    const s = sideOf(poly, side[2]!)
    if (s === null) throw new Error(`polygon "${side[1]}" has no side "${side[2]}"`)
    return { a: s[0], b: s[1], extent: 'segment' }
  }
  const pair = splitPair(env, ref)
  if (pair !== null) return { a: pair[0], b: pair[1], extent: 'segment' }
  throw new Error(`"${ref}" does not exist`)
}

/** "AB" → points A and B when both exist (ids may be longer: tries every split). */
function splitPair(env: GeoEnv, ref: string): [Vec2, Vec2] | null {
  for (let k = 1; k < ref.length; k += 1) {
    const a = env.get(ref.slice(0, k))
    const b = env.get(ref.slice(k))
    if (a?.type === 'point' && b?.type === 'point') return [a.p, b.p]
  }
  return null
}

/** Side of a polygon by vertex names, either order: "AB" or "BA". */
export function sideOf(poly: Extract<GeoValue, { type: 'polygon' }>, name: string): [Vec2, Vec2] | null {
  const n = poly.names.length
  for (let i = 0; i < n; i += 1) {
    const a = poly.names[i]!
    const b = poly.names[(i + 1) % n]!
    if (name === a + b || name === b + a) return [poly.points[i]!, poly.points[(i + 1) % n]!]
  }
  return null
}

/** Whether parameter `t` along a line (0 at `a`, 1 at `b`) lies within its extent: a segment, a ray or the full line. */
function within(l: LineLike, t: number): boolean {
  const slack = 1e-7
  if (l.extent === 'segment') return t >= -slack && t <= 1 + slack
  if (l.extent === 'ray') return t >= -slack
  return true
}

/** Intersection of the supporting lines, with both parameters (`t` along `l`, `u` along `m`). */
function crossLines(l: LineLike, m: LineLike): { readonly p: Vec2; readonly t: number; readonly u: number } | null {
  const [x1, y1] = l.a
  const [x2, y2] = l.b
  const [x3, y3] = m.a
  const [x4, y4] = m.b
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
  if (Math.abs(den) < EPS) return null
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den
  return { p: [x1 + t * (x2 - x1), y1 + t * (y2 - y1)], t, u }
}

function intersectLineCircle(l: LineLike, c: Vec2, r: number): Vec2[] {
  const dx = l.b[0] - l.a[0]
  const dy = l.b[1] - l.a[1]
  const fx = l.a[0] - c[0]
  const fy = l.a[1] - c[1]
  const a = dx * dx + dy * dy
  const b = 2 * (fx * dx + fy * dy)
  const cc = fx * fx + fy * fy - r * r
  const disc = b * b - 4 * a * cc
  if (a < EPS || disc < -EPS) return []
  const s = Math.sqrt(Math.max(0, disc))
  const ts = disc < EPS ? [-b / (2 * a)] : [(-b - s) / (2 * a), (-b + s) / (2 * a)]
  return ts.filter(t => within(l, t)).map(t => [l.a[0] + t * dx, l.a[1] + t * dy] as Vec2)
}

function intersectCircles(c1: Vec2, r1: number, c2: Vec2, r2: number): Vec2[] {
  const dx = c2[0] - c1[0]
  const dy = c2[1] - c1[1]
  const d = Math.hypot(dx, dy)
  if (d < EPS || d > r1 + r2 + EPS || d < Math.abs(r1 - r2) - EPS) return []
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a))
  const mx = c1[0] + a * dx / d
  const my = c1[1] + a * dy / d
  if (h < EPS) return [[mx, my]]
  return [[mx + h * dy / d, my - h * dx / d], [mx - h * dy / d, my + h * dx / d]]
}

type Shape = { readonly kind: 'line'; readonly line: LineLike } | { readonly kind: 'circle'; readonly c: Vec2; readonly r: number }

function shapeOf(env: GeoEnv, ref: string): Shape {
  const v = env.get(ref)
  if (v?.type === 'circle') return { kind: 'circle', c: v.c, r: v.r }
  return { kind: 'line', line: lineOf(env, ref) }
}

/**
 * Solve one construction.
 * @throws an Error naming the problem (missing reference, parallel lines, no intersection).
 */
export function solveGeo(spec: GeoSpec, env: GeoEnv, params: Readonly<Record<string, number>>): GeoValue {
  const names = Object.keys(params)
  const coord = (c: number | string): number => {
    const v = typeof c === 'number' ? c : compileExpression(c, names).evaluate(params)
    if (!Number.isFinite(v)) throw new Error(`coordinate "${String(c)}" is not finite`)
    return v
  }
  if ('point' in spec) return { type: 'point', p: [coord(spec.point[0]), coord(spec.point[1])] }
  if ('segment' in spec) return { type: 'line', a: point(env, spec.segment[0], 'point'), b: point(env, spec.segment[1], 'point'), extent: 'segment' }
  if ('line' in spec) return { type: 'line', a: point(env, spec.line[0], 'point'), b: point(env, spec.line[1], 'point'), extent: 'line' }
  if ('ray' in spec) return { type: 'line', a: point(env, spec.ray[0], 'point'), b: point(env, spec.ray[1], 'point'), extent: 'ray' }
  if ('polygon' in spec) return { type: 'polygon', points: spec.polygon.map(id => point(env, id, 'vertex')), names: spec.polygon }
  if ('circle' in spec) {
    const c = point(env, spec.circle.center, 'center')
    if (spec.circle.through !== undefined) {
      const t = point(env, spec.circle.through, 'point')
      return { type: 'circle', c, r: Math.hypot(t[0] - c[0], t[1] - c[1]) }
    }
    if (spec.circle.r === undefined) throw new Error('circle needs "through" or "r"')
    return { type: 'circle', c, r: spec.circle.r }
  }
  if ('midpoint' in spec) {
    const a = point(env, spec.midpoint[0], 'point')
    const b = point(env, spec.midpoint[1], 'point')
    return { type: 'point', p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
  }
  if ('intersect' in spec) {
    const s = shapeOf(env, spec.intersect[0])
    const t = shapeOf(env, spec.intersect[1])
    let points: Vec2[]
    if (s.kind === 'line' && t.kind === 'line') {
      const cross = crossLines(s.line, t.line)
      if (cross === null) throw new Error(`"${spec.intersect[0]}" and "${spec.intersect[1]}" are parallel and do not intersect`)
      if (!within(s.line, cross.t) || !within(t.line, cross.u)) {
        throw new Error(`"${spec.intersect[0]}" and "${spec.intersect[1]}" meet only on their extensions; intersect {"line":[…]} constructions through them instead`)
      }
      points = [cross.p]
    } else if (s.kind === 'line' && t.kind === 'circle') points = intersectLineCircle(s.line, t.c, t.r)
    else if (s.kind === 'circle' && t.kind === 'line') points = intersectLineCircle(t.line, s.c, s.r)
    else if (s.kind === 'circle' && t.kind === 'circle') points = intersectCircles(s.c, s.r, t.c, t.r)
    else points = []
    if (points.length === 0) throw new Error(`"${spec.intersect[0]}" and "${spec.intersect[1]}" do not intersect`)
    const pick = Math.min(points.length - 1, spec.pick ?? 0)
    return { type: 'point', p: points[pick]! }
  }
  if ('perpendicular' in spec) {
    const p = point(env, spec.perpendicular.through, 'point')
    const l = lineOf(env, spec.perpendicular.to)
    const dx = l.b[0] - l.a[0]
    const dy = l.b[1] - l.a[1]
    return { type: 'line', a: p, b: [p[0] - dy, p[1] + dx], extent: 'line' }
  }
  if ('parallel' in spec) {
    const p = point(env, spec.parallel.through, 'point')
    const l = lineOf(env, spec.parallel.to)
    return { type: 'line', a: p, b: [p[0] + l.b[0] - l.a[0], p[1] + l.b[1] - l.a[1]], extent: 'line' }
  }
  if ('foot' in spec) {
    const p = point(env, spec.foot.from, 'point')
    const l = lineOf(env, spec.foot.to)
    const dx = l.b[0] - l.a[0]
    const dy = l.b[1] - l.a[1]
    const len2 = dx * dx + dy * dy
    if (len2 < EPS) throw new Error(`"${spec.foot.to}" has no direction`)
    const t = ((p[0] - l.a[0]) * dx + (p[1] - l.a[1]) * dy) / len2
    return { type: 'point', p: [l.a[0] + t * dx, l.a[1] + t * dy] }
  }
  if ('angle' in spec) {
    return { type: 'angle', a: point(env, spec.angle[0], 'point'), vertex: point(env, spec.angle[1], 'vertex'), b: point(env, spec.angle[2], 'point') }
  }
  const t = coord(spec.t)
  const target = env.get(spec.on)
  if (target?.type === 'circle') {
    const angle = t * Math.PI * 2
    return { type: 'point', p: [target.c[0] + target.r * Math.cos(angle), target.c[1] + target.r * Math.sin(angle)] }
  }
  const l = lineOf(env, spec.on)
  return { type: 'point', p: [l.a[0] + t * (l.b[0] - l.a[0]), l.a[1] + t * (l.b[1] - l.a[1])] }
}

/** Angle value in degrees (0–180) at the vertex. */
export function angleDegrees(v: Extract<GeoValue, { type: 'angle' }>): number {
  const a1 = Math.atan2(v.a[1] - v.vertex[1], v.a[0] - v.vertex[0])
  const a2 = Math.atan2(v.b[1] - v.vertex[1], v.b[0] - v.vertex[0])
  let d = Math.abs(a1 - a2) * 180 / Math.PI
  if (d > 180) d = 360 - d
  return d
}

/** Clip an infinite line or ray to a frame rectangle (frame units). */
export function clipLine(l: LineLike, x0: number, x1: number, y0: number, y1: number): [Vec2, Vec2] | null {
  if (l.extent === 'segment') return [l.a, l.b]
  const dx = l.b[0] - l.a[0]
  const dy = l.b[1] - l.a[1]
  let tMin = l.extent === 'ray' ? 0 : -Infinity
  let tMax = Infinity
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < EPS) return q >= 0
    const r = q / p
    if (p < 0) { if (r > tMax) return false; if (r > tMin) tMin = r } else { if (r < tMin) return false; if (r < tMax) tMax = r }
    return true
  }
  if (!clip(-dx, l.a[0] - x0) || !clip(dx, x1 - l.a[0]) || !clip(-dy, l.a[1] - y0) || !clip(dy, y1 - l.a[1])) return null
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax)) return null
  return [[l.a[0] + tMin * dx, l.a[1] + tMin * dy], [l.a[0] + tMax * dx, l.a[1] + tMax * dy]]
}

export type { Id }
