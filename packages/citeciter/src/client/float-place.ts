/** Where a second floating Citer panel goes so the first one's title bar stays reachable. Pure; no DOM. */
import type { PanelRect } from './board/board-placement.ts'

/** Height of a floating panel's header above the tab body, CSS pixels (DSH's float chrome, measured). */
export const FLOAT_HEADER = 38
/** Clearance below another panel's title bar and above the window's bottom edge. */
const GAP = 8
const MARGIN = 16
/** Lowest panel worth opening; DSH clamps the rest into the window. */
const LOWEST = 240

/** The panel rectangle around a floating tab body, from the body's own box. */
export function panelOf(body: { left: number; top: number; width: number; height: number }): PanelRect {
  return { x: body.left, y: body.top - FLOAT_HEADER, width: body.width, height: body.height + FLOAT_HEADER }
}

/**
 * Move a new floating panel down until the title bars of the panels it would cover show above it. Its own title bar
 * is on top anyway, since DSH raises the newest panel.
 * @param rect - where the new panel would go.
 * @param taken - the panels already floating.
 * @param viewportHeight - window height.
 * @returns the rectangle, shortened by what it moved down.
 */
export function belowTitles(rect: PanelRect, taken: readonly PanelRect[], viewportHeight: number): PanelRect {
  let y = rect.y
  // Repeat, because moving down can bring the next panel's title bar into the way.
  for (let moved = true; moved;) {
    moved = false
    for (const other of taken) {
      const across = other.x < rect.x + rect.width && rect.x < other.x + other.width
      const bar = other.y + FLOAT_HEADER
      // Its title bar lies under the new panel, or too close above its top to grab.
      if (across && bar + GAP > y && other.y < y + rect.height) { y = bar + GAP; moved = true }
    }
  }
  return { ...rect, y, height: Math.max(LOWEST, Math.min(rect.height, viewportHeight - MARGIN - y)) }
}
