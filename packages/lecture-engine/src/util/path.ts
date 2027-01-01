/**
 * SVG path utilities shared by the engine and the renderers: parse to absolute segments (M L C Q Z; arcs become
 * cubics), affine transforms, flattening with arc length, point at length, bounding boxes and deterministic
 * serialization. Ported and extended from the v4 board sampler.
 */

/** Absolute path segment. */
export type Seg =
  | readonly ['M', number, number]
  | readonly ['L', number, number]
  | readonly ['C', number, number, number, number, number, number]
  | readonly ['Q', number, number, number, number]
  | readonly ['Z']

/** Affine matrix `[a, b, c, d, e, f]`: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = readonly [number, number, number, number, number, number]

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0]

export function multiply(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y]
export const scale = (sx: number, sy = sx): Mat => [sx, 0, 0, sy, 0, 0]
export const rotate = (degrees: number): Mat => {
  const r = degrees * Math.PI / 180
  return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]
}

export function apply(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/**
 * Parse an SVG transform attribute (matrix, translate, scale, rotate, skewX, skewY).
 * @throws an Error for unsupported syntax.
 */
export function parseTransform(value: string): Mat {
  let m: Mat = IDENTITY
  const re = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/gu
  let consumed = 0
  for (let match = re.exec(value); match !== null; match = re.exec(value)) {
    if (match.index !== consumed) throw new Error(`unsupported transform "${value}"`)
    consumed = re.lastIndex
    const args = (match[2]!.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/giu) ?? []).map(Number)
    const a = (i: number, fallback = 0) => args[i] ?? fallback
    switch (match[1]) {
      case 'matrix': m = multiply(m, [a(0, 1), a(1), a(2), a(3, 1), a(4), a(5)]); break
      case 'translate': m = multiply(m, translate(a(0), a(1))); break
      case 'scale': m = multiply(m, scale(a(0, 1), args.length > 1 ? a(1) : a(0, 1))); break
      case 'rotate': {
        if (args.length >= 3) m = multiply(m, multiply(translate(a(1), a(2)), multiply(rotate(a(0)), translate(-a(1), -a(2)))))
        else m = multiply(m, rotate(a(0)))
        break
      }
      case 'skewX': m = multiply(m, [1, 0, Math.tan(a(0) * Math.PI / 180), 1, 0, 0]); break
      case 'skewY': m = multiply(m, [1, Math.tan(a(0) * Math.PI / 180), 0, 1, 0, 0]); break
      default: break
    }
  }
  if (value.slice(consumed).trim() !== '') throw new Error(`unsupported transform "${value}"`)
  return m
}

function arcToCubics(x0: number, y0: number, rxIn: number, ryIn: number, phiDeg: number, large: boolean, sweep: boolean, x: number, y: number): Seg[] {
  if (rxIn === 0 || ryIn === 0 || (x0 === x && y0 === y)) return [['L', x, y]]
  const phi = phiDeg * Math.PI / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x0 - x) / 2
  const dy = (y0 - y) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  let rx = Math.abs(rxIn)
  let ry = Math.abs(ryIn)
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda) }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den))
  const cx1 = factor * (rx * y1) / ry
  const cy1 = factor * -(ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (x0 + x) / 2
  const cy = sin * cx1 + cos * cy1 + (y0 + y) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const theta1 = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && delta > 0) delta -= Math.PI * 2
  if (sweep && delta < 0) delta += Math.PI * 2
  const parts = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9))
  const step = delta / parts
  const k = 4 / 3 * Math.tan(step / 4)
  const point = (t: number): [number, number] => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]
  const deriv = (t: number): [number, number] => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos]
  const out: Seg[] = []
  for (let i = 0; i < parts; i += 1) {
    const a = theta1 + step * i
    const b = a + step
    const [ax, ay] = point(a)
    const [bx, by] = i === parts - 1 ? [x, y] : point(b)
    const [dax, day] = deriv(a)
    const [dbx, dby] = deriv(b)
    out.push(['C', ax + k * dax, ay + k * day, bx - k * dbx, by - k * dby, bx, by])
  }
  return out
}

/**
 * Parse SVG path data (M L H V C S Q T A Z, absolute and relative) into absolute M/L/C/Q/Z segments.
 * @throws an Error for unsupported commands or malformed numbers.
 */
export function parsePath(d: string): Seg[] {
  const tokens = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu) ?? []
  if (tokens.join('').length < d.replace(/[\s,]/gu, '').length) throw new Error('path contains unsupported characters')
  const out: Seg[] = []
  let i = 0
  let command = ''
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  let lastCubic: [number, number] | null = null
  let lastQuad: [number, number] | null = null
  const isCommand = (token: string | undefined) => token !== undefined && /^[A-Za-z]$/u.test(token)
  const num = (): number => {
    const token = tokens[i]
    if (token === undefined || isCommand(token)) throw new Error(`path command ${command} is missing a number`)
    i += 1
    const value = Number(token)
    if (!Number.isFinite(value)) throw new Error('path has a non-finite number')
    return value
  }
  const flag = (): boolean => {
    // Arc flags may be packed without separators ("a1 1 0 01 2 3").
    const token = tokens[i]
    if (token === undefined) throw new Error('arc flag missing')
    if (token === '0' || token === '1') { i += 1; return token === '1' }
    if (/^[01]\d/u.test(token)) { tokens[i] = token.slice(1); return token[0] === '1' }
    return num() !== 0
  }
  while (i < tokens.length) {
    if (isCommand(tokens[i])) command = tokens[i++]!
    else if (command === '') throw new Error('path must start with a command')
    const rel = command === command.toLowerCase() && command.toUpperCase() !== 'Z'
    const ox = rel ? cx : 0
    const oy = rel ? cy : 0
    switch (command.toUpperCase()) {
      case 'M': {
        cx = ox + num(); cy = oy + num(); sx = cx; sy = cy
        out.push(['M', cx, cy])
        command = rel ? 'l' : 'L'
        lastCubic = null; lastQuad = null
        break
      }
      case 'L': cx = ox + num(); cy = oy + num(); out.push(['L', cx, cy]); lastCubic = null; lastQuad = null; break
      case 'H': cx = (rel ? cx : 0) + num(); out.push(['L', cx, cy]); lastCubic = null; lastQuad = null; break
      case 'V': cy = (rel ? cy : 0) + num(); out.push(['L', cx, cy]); lastCubic = null; lastQuad = null; break
      case 'C': {
        const x1 = ox + num(); const y1 = oy + num(); const x2 = ox + num(); const y2 = oy + num(); const x = ox + num(); const y = oy + num()
        out.push(['C', x1, y1, x2, y2, x, y]); cx = x; cy = y; lastCubic = [x2, y2]; lastQuad = null
        break
      }
      case 'S': {
        const [x1, y1]: [number, number] = lastCubic === null ? [cx, cy] : [2 * cx - lastCubic[0], 2 * cy - lastCubic[1]]
        const x2 = ox + num(); const y2 = oy + num(); const x = ox + num(); const y = oy + num()
        out.push(['C', x1, y1, x2, y2, x, y]); cx = x; cy = y; lastCubic = [x2, y2]; lastQuad = null
        break
      }
      case 'Q': {
        const x1 = ox + num(); const y1 = oy + num(); const x = ox + num(); const y = oy + num()
        out.push(['Q', x1, y1, x, y]); cx = x; cy = y; lastQuad = [x1, y1]; lastCubic = null
        break
      }
      case 'T': {
        const prev: readonly [number, number] | null = lastQuad
        const x1: number = prev === null ? cx : 2 * cx - prev[0]
        const y1: number = prev === null ? cy : 2 * cy - prev[1]
        const x = ox + num(); const y = oy + num()
        out.push(['Q', x1, y1, x, y]); cx = x; cy = y; lastQuad = [x1, y1]; lastCubic = null
        break
      }
      case 'A': {
        const rx = num(); const ry = num(); const rot = num(); const large = flag(); const sweep = flag()
        const x = ox + num(); const y = oy + num()
        out.push(...arcToCubics(cx, cy, rx, ry, rot, large, sweep, x, y)); cx = x; cy = y; lastCubic = null; lastQuad = null
        break
      }
      case 'Z': out.push(['Z']); cx = sx; cy = sy; lastCubic = null; lastQuad = null; break
      default: throw new Error(`unsupported path command ${command}`)
    }
    if (command.toUpperCase() === 'Z' && i < tokens.length && !isCommand(tokens[i])) throw new Error('numbers after Z need a command')
  }
  if (out.length === 0) throw new Error('empty path')
  if (out[0]![0] !== 'M') throw new Error('path must start with M')
  return out
}

/** Apply an affine matrix to every point of a path. */
export function transformPath(segs: readonly Seg[], m: Mat): Seg[] {
  return segs.map((s): Seg => {
    switch (s[0]) {
      case 'M': { const [x, y] = apply(m, s[1], s[2]); return ['M', x, y] }
      case 'L': { const [x, y] = apply(m, s[1], s[2]); return ['L', x, y] }
      case 'C': {
        const [x1, y1] = apply(m, s[1], s[2]); const [x2, y2] = apply(m, s[3], s[4]); const [x, y] = apply(m, s[5], s[6])
        return ['C', x1, y1, x2, y2, x, y]
      }
      case 'Q': { const [x1, y1] = apply(m, s[1], s[2]); const [x, y] = apply(m, s[3], s[4]); return ['Q', x1, y1, x, y] }
      case 'Z': return s
    }
  })
}

/** Round a number for deterministic output (at most `digits` decimals, no trailing zeros, no "-0"). */
export function fmt(value: number, digits = 2): string {
  const f = 10 ** digits
  const r = Math.round(value * f) / f
  return Object.is(r, -0) || r === 0 ? '0' : String(r)
}

/** Serialize segments as compact path data. */
export function pathToD(segs: readonly Seg[], digits = 2): string {
  let out = ''
  for (const s of segs) {
    if (s[0] === 'Z') { out += 'Z'; continue }
    out += s[0]
    for (let k = 1; k < s.length; k += 1) {
      const v = fmt(s[k] as number, digits)
      out += (k > 1 && !v.startsWith('-') ? ' ' : '') + v
    }
  }
  return out
}

/** A flattened subpath with cumulative arc length per vertex. */
export interface Polyline {
  readonly xs: readonly number[]
  readonly ys: readonly number[]
  readonly lengths: readonly number[]
  readonly closed: boolean
}

/** Flattened path: polylines in order and the total length. */
export interface Flat {
  readonly lines: readonly Polyline[]
  readonly length: number
}

/** Flatten curves into polylines; curves get 4–32 steps by control-polygon length. */
export function flatten(segs: readonly Seg[], unit = 6): Flat {
  const lines: Polyline[] = []
  let xs: number[] = []
  let ys: number[] = []
  let ls: number[] = []
  let closed = false
  let total = 0
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  const push = (x: number, y: number) => {
    if (xs.length > 0) {
      const d = Math.hypot(x - xs[xs.length - 1]!, y - ys[ys.length - 1]!)
      total += d
      ls.push(ls[ls.length - 1]! + d)
    } else ls.push(0)
    xs.push(x); ys.push(y)
  }
  const end = () => {
    if (xs.length > 1) lines.push({ xs, ys, lengths: ls, closed })
    xs = []; ys = []; ls = []; closed = false
  }
  for (const s of segs) {
    switch (s[0]) {
      case 'M': end(); cx = s[1]; cy = s[2]; sx = cx; sy = cy; push(cx, cy); break
      case 'L': if (xs.length === 0) push(cx, cy); cx = s[1]; cy = s[2]; push(cx, cy); break
      case 'C': {
        if (xs.length === 0) push(cx, cy)
        const poly = Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[1], s[4] - s[2]) + Math.hypot(s[5] - s[3], s[6] - s[4])
        const n = Math.max(4, Math.min(32, Math.ceil(poly / unit)))
        for (let k = 1; k <= n; k += 1) {
          const t = k / n
          const u = 1 - t
          push(u * u * u * cx + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * cy + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6])
        }
        cx = s[5]; cy = s[6]
        break
      }
      case 'Q': {
        if (xs.length === 0) push(cx, cy)
        const poly = Math.hypot(s[1] - cx, s[2] - cy) + Math.hypot(s[3] - s[1], s[4] - s[2])
        const n = Math.max(4, Math.min(32, Math.ceil(poly / unit)))
        for (let k = 1; k <= n; k += 1) {
          const t = k / n
          const u = 1 - t
          push(u * u * cx + 2 * u * t * s[1] + t * t * s[3], u * u * cy + 2 * u * t * s[2] + t * t * s[4])
        }
        cx = s[3]; cy = s[4]
        break
      }
      case 'Z': {
        if (xs.length > 0 && (cx !== sx || cy !== sy)) push(sx, sy)
        closed = true
        cx = sx; cy = sy
        end()
        break
      }
    }
  }
  end()
  return { lines, length: total }
}

/** Point and tangent angle (radians) at an arc length along a flattened path. */
export function pointAtLength(flat: Flat, length: number): { readonly x: number; readonly y: number; readonly angle: number } {
  let remaining = Math.max(0, Math.min(flat.length, length))
  for (let l = 0; l < flat.lines.length; l += 1) {
    const line = flat.lines[l]!
    const lineLength = line.lengths[line.lengths.length - 1]!
    if (remaining > lineLength && l < flat.lines.length - 1) { remaining -= lineLength; continue }
    let i = 1
    while (i < line.xs.length - 1 && line.lengths[i]! < remaining) i += 1
    const ax = line.xs[i - 1]!
    const ay = line.ys[i - 1]!
    const bx = line.xs[i]!
    const by = line.ys[i]!
    const span = line.lengths[i]! - line.lengths[i - 1]!
    const p = span === 0 ? 0 : Math.max(0, Math.min(1, (remaining - line.lengths[i - 1]!) / span))
    return { x: ax + (bx - ax) * p, y: ay + (by - ay) * p, angle: Math.atan2(by - ay, bx - ax) }
  }
  return { x: 0, y: 0, angle: 0 }
}

/** Bounding box of a flattened path as `[x, y, w, h]`. */
export function flatBounds(flat: Flat): [number, number, number, number] {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const line of flat.lines) {
    for (let i = 0; i < line.xs.length; i += 1) {
      const x = line.xs[i]!
      const y = line.ys[i]!
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x0 === Infinity) return [0, 0, 0, 0]
  return [x0, y0, x1 - x0, y1 - y0]
}

/** Bounds of path segments (control points of curves are flattened first). */
export function pathBounds(segs: readonly Seg[]): [number, number, number, number] {
  return flatBounds(flatten(segs, 12))
}

// ---------------------------------------------------------------- builders

export function polylineSegs(points: readonly (readonly [number, number])[], closed = false): Seg[] {
  const out: Seg[] = []
  points.forEach(([x, y], i) => { out.push(i === 0 ? ['M', x, y] : ['L', x, y]) })
  if (closed && points.length > 2) out.push(['Z'])
  return out
}

/** Elliptic arc from angle a0 to a1 (radians, y down so positive angles turn clockwise on screen). */
export function arcSegs(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, moveTo = true): Seg[] {
  const parts = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9))
  const step = (a1 - a0) / parts
  const k = 4 / 3 * Math.tan(step / 4)
  const out: Seg[] = []
  if (moveTo) out.push(['M', cx + rx * Math.cos(a0), cy + ry * Math.sin(a0)])
  for (let i = 0; i < parts; i += 1) {
    const a = a0 + step * i
    const b = a + step
    out.push(['C',
      cx + rx * (Math.cos(a) - k * Math.sin(a)), cy + ry * (Math.sin(a) + k * Math.cos(a)),
      cx + rx * (Math.cos(b) + k * Math.sin(b)), cy + ry * (Math.sin(b) - k * Math.cos(b)),
      cx + rx * Math.cos(b), cy + ry * Math.sin(b)])
  }
  return out
}

/** Closed ellipse starting at the top-left-ish angle so a stroke reveal reads like a hand-drawn loop. */
export function ellipseSegs(cx: number, cy: number, rx: number, ry: number, start = -Math.PI * 0.75): Seg[] {
  return [...arcSegs(cx, cy, rx, ry, start, start + Math.PI * 2), ['Z']]
}

export function rectSegs(x: number, y: number, w: number, h: number): Seg[] {
  return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]
}

/**
 * Curly brace from p to q; the tip bulges to the left of the direction p→q (y down: left of "east" is "north"),
 * so a brace from left to right under a formula needs q→p ordering or a negative depth.
 */
export function braceSegs(px: number, py: number, qx: number, qy: number, depth: number): Seg[] {
  const len = Math.hypot(qx - px, qy - py)
  if (len === 0) return [['M', px, py], ['L', qx, qy]]
  const ux = (qx - px) / len
  const uy = (qy - py) / len
  const nx = uy * depth
  const ny = -ux * depth
  const at = (t: number, k: number): [number, number] => [px + ux * len * t + nx * k, py + uy * len * t + ny * k]
  const [ax, ay] = at(0, 0)
  const [c1x, c1y] = at(0, 0.6)
  const [m1x, m1y] = at(0.12, 0.5)
  const [c2x, c2y] = at(0.5, 0.45)
  const [tx, ty] = at(0.5, 1)
  const [c3x, c3y] = at(0.5, 0.45)
  const [m2x, m2y] = at(0.88, 0.5)
  const [c4x, c4y] = at(1, 0.6)
  const [bx, by] = at(1, 0)
  return [
    ['M', ax, ay], ['Q', c1x, c1y, m1x, m1y], ['Q', c2x - ux * len * 0.25, c2y - uy * len * 0.25, tx, ty],
    ['Q', c3x + ux * len * 0.25, c3y + uy * len * 0.25, m2x, m2y], ['Q', c4x, c4y, bx, by],
  ]
}

/** Arrowhead as an open chevron at the end of a direction (radians), returned as its own subpath. */
export function arrowheadSegs(x: number, y: number, angle: number, size: number): Seg[] {
  const a1 = angle + Math.PI - 0.45
  const a2 = angle + Math.PI + 0.45
  return [['M', x + Math.cos(a1) * size, y + Math.sin(a1) * size], ['L', x, y], ['L', x + Math.cos(a2) * size, y + Math.sin(a2) * size]]
}
