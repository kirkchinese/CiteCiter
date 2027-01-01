/**
 * What the engine that made a scene did differently from this one. Every rule that changed the drawing of a lecture
 * reads it here, from the version in the scene's first pinned call, so an old lecture keeps its look through any number
 * of replays, and later calls in an old scene fit the beats already on its board.
 */
import { EDGE, MARGIN } from '../layout/grid.ts'
import { ENGINE_ID, LECTURE_ENGINE_VERSION } from '../version.ts'

export interface Era {
  /** The maker ("lecture-engine@0.3.0"); exports keep it with the scene. */
  readonly engine: string
  /** Minor version of the maker ("lecture-engine@0.3.0" → 3). */
  readonly minor: number
  /**
   * Before 0.4 `frame` was ignored for connector points, path data, a circle's radius and a position: each element
   * is read the way its numbers make sense (see legacyReading in accept.ts).
   */
  readonly frameByNumbers: boolean
  /** Margin kept free at the board's edges by placement: the 40 of the templates from 0.5 on, before that EDGE. */
  readonly margin: number
  /** Before 0.5 bold advanced 3 % more than plain text instead of the width of its outline. */
  readonly legacyBold: boolean
  /**
   * From 0.6 a shape, picture or axes placed only by cells, or by a region the scene made of cells, fills them, and a
   * shape's label fits inside it; before, shapes had a fixed size and labels one line.
   */
  readonly fillCells: boolean
  /** From 0.7 Citer writes the scene's title in the `title` region of the title-* layouts (see sceneTitle in accept.ts). */
  readonly writesTitle: boolean
  /**
   * From 0.8 lines never break after opening or before closing punctuation, also beside Latin words, numbers and
   * text of another weight; symbols take the width they are drawn with (see SYMBOL_ADVANCES); and a formula's own
   * `$…$` around it are dropped.
   */
  readonly typography: boolean
  /**
   * From 0.8 a focus ends where the board must show all of itself: at the end of a beat that asks a question or
   * waits, and at the end of the scene (see focusAt in frame.ts).
   */
  readonly endsFocus: boolean
  /**
   * From 0.8 axes take only spans they can draw and label ticks with the precision of their step, spaced so they
   * never touch; a filled shape may cover the whole plotting area; a path's Z closes only its own subpath;
   * arrowheads and moving points are cut at the axes' edge like curves; and writing placed in axes units stays in or
   * beside the axes, or is refused with their ranges.
   */
  readonly fitsAxes: boolean
}

const CURRENT = Number(/^0\.(\d+)\./u.exec(LECTURE_ENGINE_VERSION)?.[1] ?? 0)

/** The era of an engine id such as "lecture-engine@0.3.0"; anything unreadable is this engine. */
export function eraOf(engine: string | undefined): Era {
  const m = engine === undefined ? null : /@0\.(\d+)\./u.exec(engine)
  const minor = m === null ? CURRENT : Number(m[1])
  return { engine: m === null ? ENGINE_ID : engine!, minor, frameByNumbers: minor < 4, margin: minor < 5 ? EDGE : MARGIN, legacyBold: minor < 5, fillCells: minor >= 6, writesTitle: minor >= 7, typography: minor >= 8, endsFocus: minor >= 8, fitsAxes: minor >= 8 }
}
