/** Rectangle helpers in board units. */
import type { Rect, Vec2 } from '../protocol/types.ts'

export const area = (r: Rect): number => Math.max(0, r[2]) * Math.max(0, r[3])
export const right = (r: Rect): number => r[0] + r[2]
export const bottom = (r: Rect): number => r[1] + r[3]
export const center = (r: Rect): [number, number] => [r[0] + r[2] / 2, r[1] + r[3] / 2]

export function intersection(a: Rect, b: Rect): Rect | null {
  const x0 = Math.max(a[0], b[0])
  const y0 = Math.max(a[1], b[1])
  const x1 = Math.min(right(a), right(b))
  const y1 = Math.min(bottom(a), bottom(b))
  return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null
}

/** Overlap as a fraction of the smaller area (0 when disjoint). */
export function overlapRatio(a: Rect, b: Rect): number {
  const i = intersection(a, b)
  if (i === null) return 0
  const smaller = Math.min(area(a), area(b))
  return smaller <= 0 ? 0 : area(i) / smaller
}

export function union(a: Rect, b: Rect): Rect {
  const x0 = Math.min(a[0], b[0])
  const y0 = Math.min(a[1], b[1])
  return [x0, y0, Math.max(right(a), right(b)) - x0, Math.max(bottom(a), bottom(b)) - y0]
}

export function unionAll(rects: readonly Rect[]): Rect | null {
  let out: Rect | null = null
  for (const r of rects) out = out === null ? r : union(out, r)
  return out
}

export const inset = (r: Rect, d: number): Rect => [r[0] + d, r[1] + d, Math.max(0, r[2] - 2 * d), Math.max(0, r[3] - 2 * d)]
export const expand = (r: Rect, d: number): Rect => [r[0] - d, r[1] - d, r[2] + 2 * d, r[3] + 2 * d]
export const offset = (r: Rect, dx: number, dy: number): Rect => [r[0] + dx, r[1] + dy, r[2], r[3]]
export const contains = (outer: Rect, inner: Rect, slack = 0.5): boolean =>
  inner[0] >= outer[0] - slack && inner[1] >= outer[1] - slack && right(inner) <= right(outer) + slack && bottom(inner) <= bottom(outer) + slack

export const pointRect = (p: Vec2, size = 0): Rect => [p[0] - size / 2, p[1] - size / 2, size, size]

export function lerpRect(a: Rect, b: Rect, t: number): Rect {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]
}

/** Round a rect to 0.1 units for pinning and comparison. */
export const roundRect = (r: Rect): Rect => [Math.round(r[0] * 10) / 10, Math.round(r[1] * 10) / 10, Math.round(r[2] * 10) / 10, Math.round(r[3] * 10) / 10]

/** Point on the border of a rect toward a direction from its center (edge-to-edge connector routing). */
export function borderPoint(r: Rect, toward: Vec2, pad = 0): [number, number] {
  const [cx, cy] = center(r)
  const dx = toward[0] - cx
  const dy = toward[1] - cy
  if (dx === 0 && dy === 0) return [cx, cy]
  const hw = r[2] / 2 + pad
  const hh = r[3] / 2 + pad
  const sx = dx === 0 ? Infinity : hw / Math.abs(dx)
  const sy = dy === 0 ? Infinity : hh / Math.abs(dy)
  const s = Math.min(sx, sy, 1)
  return [cx + dx * s, cy + dy * s]
}
