/**
 * Board space: panels of 1600×900 units, a 16×9 grid of 100-unit cells (columns A–P, rows 1–9), layout templates with
 * named regions. Panel n spans x ∈ [1600(n−1), 1600n); regions of panel n are addressed as `name@n`.
 */
import type { LayoutTemplate, Rect, SceneSpec } from '../protocol/types.ts'

export const BOARD_W = 1600
export const BOARD_H = 900
export const CELL = 100
export const CELL_INSET = 8
/** Margin kept free at panel edges by clamping: nothing is placed closer to an edge. */
export const EDGE = 16
/**
 * The board's margin, as in the layout templates: writing in cells, in regions made of cells, beside other content
 * or near a target stays this far from the panel edges, so it does not sit on the board's frame. Cells give up their
 * part inside it only as far as their content leaves room, so nothing grows out of its cells because of it.
 */
export const MARGIN = 40

export const TEMPLATES: Readonly<Record<LayoutTemplate, readonly { readonly id: string; readonly rect: Rect }[]>> = {
  'full': [{ id: 'main', rect: [40, 40, 1520, 820] }],
  'title-main': [{ id: 'title', rect: [40, 30, 1520, 90] }, { id: 'main', rect: [40, 140, 1520, 720] }],
  'title-2col': [{ id: 'title', rect: [40, 30, 1520, 90] }, { id: 'left', rect: [40, 140, 740, 720] }, { id: 'right', rect: [820, 140, 740, 720] }],
  'title-main-side': [{ id: 'title', rect: [40, 30, 1520, 90] }, { id: 'main', rect: [40, 140, 1000, 720] }, { id: 'side', rect: [1080, 140, 480, 720] }],
  'grid-2x2': [{ id: 'a', rect: [40, 40, 740, 390] }, { id: 'b', rect: [820, 40, 740, 390] }, { id: 'c', rect: [40, 470, 740, 390] }, { id: 'd', rect: [820, 470, 740, 390] }],
}

export const panelRect = (panel: number): Rect => [BOARD_W * (panel - 1), 0, BOARD_W, BOARD_H]
export const panelOf = (r: Rect): number => Math.max(1, Math.floor((r[0] + r[2] / 2) / BOARD_W) + 1)

/** The part of a rect on a panel that lies inside the board margin (unchanged where it keeps clear of it). */
export function insideMargin(r: Rect, panel: number, margin = MARGIN): Rect {
  const p0 = BOARD_W * (panel - 1)
  const x0 = Math.max(r[0], p0 + margin)
  const y0 = Math.max(r[1], margin)
  const x1 = Math.min(r[0] + r[2], p0 + BOARD_W - margin)
  const y1 = Math.min(r[1] + r[3], BOARD_H - margin)
  return x1 - x0 < 1 || y1 - y0 < 1 ? r : [x0, y0, x1 - x0, y1 - y0]
}

/** Parse `"B2:H4"`, `"B2"` or `"B2:H4@2"` into a panel rect (inset by 8 units). */
export function parseCells(value: string): { readonly rect: Rect; readonly panel: number } | null {
  const m = /^([A-Pa-p])([1-9])(?::([A-Pa-p])([1-9]))?(?:@([1-8]))?$/u.exec(value.trim())
  if (m === null) return null
  const col = (c: string) => c.toUpperCase().charCodeAt(0) - 65
  const c0 = col(m[1]!)
  const r0 = Number(m[2]) - 1
  const c1 = m[3] === undefined ? c0 : col(m[3])
  const r1 = m[4] === undefined ? r0 : Number(m[4]) - 1
  const panel = m[5] === undefined ? 1 : Number(m[5])
  const x0 = Math.min(c0, c1) * CELL + BOARD_W * (panel - 1)
  const y0 = Math.min(r0, r1) * CELL
  const x1 = (Math.max(c0, c1) + 1) * CELL + BOARD_W * (panel - 1)
  const y1 = (Math.max(r0, r1) + 1) * CELL
  return { rect: [x0 + CELL_INSET, y0 + CELL_INSET, x1 - x0 - 2 * CELL_INSET, y1 - y0 - 2 * CELL_INSET], panel }
}

/** Grid cell label of a point, e.g. "C3" (panel suffix when not panel 1). */
export function cellLabel(x: number, y: number): string {
  const panel = Math.floor(x / BOARD_W) + 1
  const local = x - BOARD_W * (panel - 1)
  const col = String.fromCharCode(65 + Math.max(0, Math.min(15, Math.floor(local / CELL))))
  const row = Math.max(1, Math.min(9, Math.floor(y / CELL) + 1))
  return `${col}${row}${panel > 1 ? `@${panel}` : ''}`
}

/** Cell range covering a rect, e.g. "C3-G7". */
export function cellRange(r: Rect): string {
  const a = cellLabel(r[0] + 0.5, r[1] + 0.5)
  const b = cellLabel(Math.max(r[0], r[0] + r[2] - 0.5), Math.max(r[1], r[1] + r[3] - 0.5))
  return a === b ? a : `${a}-${b.replace(/@\d+$/u, '')}`
}

export interface RegionDef {
  readonly id: string
  /** Panel-1 rect; other panels shift by 1600 per panel. */
  readonly rect: Rect
}

/**
 * Regions of a scene: template regions plus custom `cells` regions (custom ids win).
 * @param margin - board margin custom regions keep (EDGE for scenes of engines before 0.5, which did not keep one).
 */
export function sceneRegions(spec: SceneSpec, margin = MARGIN): { readonly regions: ReadonlyMap<string, RegionDef>; readonly main: string } {
  const template = TEMPLATES[spec.layout ?? 'title-main']
  const regions = new Map<string, RegionDef>()
  for (const r of template) regions.set(r.id, r)
  for (const custom of spec.regions ?? []) {
    const parsed = parseCells(custom.cells)
    // Content flows inside the board margin, as in the templates.
    if (parsed !== null) regions.set(custom.id, { id: custom.id, rect: margin > EDGE ? insideMargin(parsed.rect, parsed.panel, margin) : parsed.rect })
  }
  const main = regions.has('main') ? 'main' : (spec.regions?.[0]?.id ?? template.find(r => r.id !== 'title')?.id ?? template[0]!.id)
  return { regions, main }
}

/** Resolve `name` or `name@n` to its rect on that panel. */
export function regionRect(regions: ReadonlyMap<string, RegionDef>, name: string): { readonly rect: Rect; readonly panel: number; readonly base: string } | null {
  const m = /^(.+?)(?:@([1-8]))?$/u.exec(name)
  if (m === null) return null
  const def = regions.get(m[1]!)
  if (def === undefined) return null
  const panel = m[2] === undefined ? 1 : Number(m[2])
  return { rect: [def.rect[0] + BOARD_W * (panel - 1), def.rect[1], def.rect[2], def.rect[3]], panel, base: m[1]! }
}
