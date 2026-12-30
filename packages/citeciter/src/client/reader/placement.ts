/** Where a reader the model opened goes beside its Topic. Pure; no DOM. */
import type { PanelRect } from '../board/board-placement.ts'

/** Narrowest docked reader that still shows a page and its header without folding everything, CSS pixels. */
export const READABLE_READER_WIDTH = 560
/** A floating reader is upright: wide enough for a page with its margin cards, never wider. */
const WIDEST = 860
const NARROWEST = 720
/** Smallest floating reader at all; below it the window is too small for two things side by side. */
const SMALLEST = 420
/** Clearance from the window edges and the app header, as the board keeps it. */
const MARGIN = 16
const TOP = 56

/**
 * An upright floating reader left of the Topic column: 720 to 860 px wide and nearly the full height. It narrows to the
 * room left of the column rather than cover the Topic, and only a window too small for both lets it overlap.
 * @param viewport - window size.
 * @param columnLeft - left edge of the Topic column.
 * @returns the panel rectangle (DSH clamps it into the window again).
 */
export function readerFloatRect(viewport: { readonly width: number; readonly height: number }, columnLeft: number): PanelRect {
  const room = columnLeft - 2 * MARGIN
  const width = Math.min(WIDEST, Math.max(viewport.width - 2 * MARGIN, SMALLEST),
    room >= NARROWEST ? room : Math.max(room, SMALLEST))
  const x = Math.max(MARGIN, Math.min(columnLeft - MARGIN - width, viewport.width - MARGIN - width))
  return { x, y: TOP, width, height: Math.max(240, viewport.height - TOP - MARGIN) }
}

/**
 * Whether a reader Citer just docked beside a Topic must float instead: its pane is too narrow to read.
 * @param paneWidth - the reader's own docked width.
 * @param floating - it already floats.
 * @param fullscreen - the sidebar is maximized, where every pane is wide.
 */
export function shouldFloat(paneWidth: number, floating: boolean, fullscreen: boolean): boolean {
  return !floating && !fullscreen && paneWidth > 0 && paneWidth < READABLE_READER_WIDTH
}

/** A reader opens by itself at most once per document and Topic in this window (ms) after it was closed. */
export const AUTO_OPEN_QUIET_MS = 10 * 60_000

/**
 * Whether a document the model opened in a Topic opens the reader by itself now.
 * @param input.enabled - the `boardAutoOpen` setting.
 * @param input.visible - the Topic's row has a box on screen.
 * @param input.open - the reader of this document is already open in the source; then it only turns the page.
 * @param input.last - when it last opened by itself for this document and Topic.
 * @param input.now - the time now.
 * @returns `turn` to navigate the open reader, `open` to open it beside the Topic, or `skip`.
 */
export function autoOpen(input: { enabled: boolean; visible: boolean; open: boolean; last: number | undefined; now: number }): 'turn' | 'open' | 'skip' {
  if (!input.enabled || !input.visible) return 'skip'
  if (input.open) return 'turn'
  return input.last !== undefined && input.now - input.last < AUTO_OPEN_QUIET_MS ? 'skip' : 'open'
}
