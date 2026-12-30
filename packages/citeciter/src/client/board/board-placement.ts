/** Where a newly opened board goes when the sidebar would make it too small to read. Pure; no DOM. */

/** Narrowest board pane that keeps board text readable, CSS pixels. */
export const READABLE_BOARD_WIDTH = 640

/** A saved preference applies only to new boards; a board the user already positioned is revealed in place. */
export function openingPlacement(preference: unknown, alreadyOpen: boolean) {
  if (!alreadyOpen && preference === 'float') return { destination: 'float' as const, adjust: false }
  return { preferNewPane: true, adjust: !alreadyOpen }
}

/**
 * Height around the 16:9 canvas: panel header and border (38), page padding (32), caption (22), transport (28)
 * and two gaps (16). Extra lines and questions take space from the canvas only while visible.
 */
const CHROME_HEIGHT = 136
/** The same around a code lecture, with its view switch, links, file line and outline: without this room they take it from the canvas and the code gets too small to read. */
const CODE_CHROME_HEIGHT = 346
/** Horizontal padding around the canvas. */
const PADDING = 24
/** Clearance kept from the window edges and the app header. */
const MARGIN = 16
const TOP = 56

/** A floating panel rectangle in viewport CSS pixels (the DSH `FloatRect`). */
export interface PanelRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Where the Topic shows when a board opens for it, in viewport CSS pixels. */
export interface BoardAnchor {
  readonly left: number
  readonly width: number
}

/**
 * A readable 16:9 floating board: about 60% of the window wide, beside the sidebar column when the room left of it is
 * wide enough, otherwise centered; never taller or wider than the window.
 * @param viewport - window size.
 * @param columnLeft - left edge of the sidebar column, when known.
 * @param code - whether a code lecture plays, which has more lines around its canvas.
 * @returns the panel rectangle (DSH clamps it into the window again).
 */
export function readableFloatRect(viewport: { readonly width: number; readonly height: number }, columnLeft?: number, code = false): PanelRect {
  const widest = Math.max(320, viewport.width - 2 * MARGIN)
  const room = columnLeft === undefined ? 0 : columnLeft - 2 * MARGIN
  let width = Math.min(widest, Math.max(READABLE_BOARD_WIDTH, Math.round(viewport.width * 0.6)))
  const beside = room >= READABLE_BOARD_WIDTH
  if (beside) width = Math.min(width, room)
  const tallest = Math.max(240, viewport.height - TOP - MARGIN)
  // Keep the canvas 16:9: a short window narrows the panel instead of squashing the board.
  if ((width - PADDING) * 9 / 16 + CHROME_HEIGHT > tallest) width = Math.max(320, Math.round((tallest - CHROME_HEIGHT) * 16 / 9 + PADDING))
  const height = Math.min(tallest, Math.round((width - PADDING) * 9 / 16 + (code ? CODE_CHROME_HEIGHT : CHROME_HEIGHT)))
  const x = beside ? Math.max(MARGIN, columnLeft! - MARGIN - width) : Math.max(MARGIN, Math.round((viewport.width - width) / 2))
  return { x, y: TOP, width, height }
}
