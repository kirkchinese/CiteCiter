/**
 * The floating panels Citer's readers and boards show in, by source. DSH adds tabs only to docked panes, so a second
 * floating reader or board cannot join the first one's panel; it is placed below the first one's title bar instead
 * (`float-place.ts`), so both title bars stay reachable.
 */
import type { PanelRect } from './board/board-placement.ts'

export interface Floats {
  /** Where the Citer panels of this source float now, measured at the call because the user may have moved them. */
  taken(sessionId: string): PanelRect[]
  /** A tab reports how to measure its floating panel, or `undefined` when it is docked or gone. */
  report(sessionId: string, tabId: string, measure: (() => PanelRect | undefined) | undefined): void
}

/** One per plugin lifetime; it holds only mounted floating tabs, so it stays as small as the open floats. */
export function createFloats(): Floats {
  const panels = new Map<string, { sessionId: string; measure: () => PanelRect | undefined }>()
  return {
    taken: sessionId => [...panels.values()].filter(panel => panel.sessionId === sessionId)
      .map(panel => panel.measure()).filter((rect): rect is PanelRect => rect !== undefined && rect.width > 0),
    report(sessionId, tabId, measure) {
      if (measure === undefined) panels.delete(`${sessionId} ${tabId}`)
      else panels.set(`${sessionId} ${tabId}`, { sessionId, measure })
    },
  }
}
