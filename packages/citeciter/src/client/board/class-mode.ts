/**
 * Class mode makes a board large with DSH's own fullscreen column and puts the layout back on the way out, so the
 * student returns to where they entered from. Pure bookkeeping over the sidebar's layout verbs; no DOM.
 */
import type { PanelRect } from './board-placement.ts'

/** The layout around a board when class mode began. */
export interface ClassModeBefore {
  /** Whether the column was expanded. */
  readonly expanded: boolean
  /** Whether the column was already fullscreen (the student's own choice, or a narrow window). */
  readonly fullscreen: boolean
  /** Where the board floated; absent when it was docked. */
  readonly float?: PanelRect
}

/** What a board tab sees of its own place. */
export interface BoardPlace {
  readonly sessionId: string
  readonly tabId: string
  readonly paneId: string
  readonly floating: boolean
  /** The tab is the shown one of its pane and its conversation is on screen. */
  readonly visible: boolean
  readonly expanded: boolean
  readonly fullscreen: boolean
}

/** The sidebar verbs class mode uses; they act on the conversation on screen. */
export interface ClassModeLayout {
  /** The conversation on screen. */
  mounted(): string | undefined
  float(tabId: string, rect: PanelRect): void
  dock(paneId: string): void
  enterFullscreen(): void
  exitFullscreen(): void
  /** Collapse the column when it is expanded. */
  collapse(): void
}

interface Entered {
  readonly sessionId: string
  readonly tabId: string
  readonly before: ClassModeBefore
  /** The docked pane class mode showed the board in, once seen. */
  paneId?: string
}

/** Class mode of every board in this window, by `sessionId topicId`. */
export interface ClassModes {
  /** Whether Citer made this board large and has not put it back yet. */
  entered(key: string): boolean
  /** Make the board large; a floating board docks first because DSH's fullscreen shows only the docked column. */
  enter(key: string, place: BoardPlace, float?: PanelRect): void
  /** Put the layout back as it was before, then forget it. Without a record nothing changes. */
  leave(key: string): void
  /**
   * React to the board's place: the student showing another tab (the Citer tab, a file) or leaving DSH's fullscreen
   * leaves class mode; moving the board elsewhere makes the record void.
   */
  observe(key: string, place: BoardPlace): void
  /** The board tab closed: leave fullscreen and collapse as before, if its conversation is on screen. */
  closed(key: string): void
  /** The keys whose boards are recorded, with their tab, so a caller can see which closed. */
  tabs(): ReadonlyMap<string, { readonly sessionId: string; readonly tabId: string }>
}

/**
 * Create the class mode registry.
 * @param layout - the on-screen sidebar's verbs.
 * @returns the registry.
 */
export function classModes(layout: ClassModeLayout): ClassModes {
  const records = new Map<string, Entered>()

  const restore = (record: Entered, steps: { fullscreen: boolean; float: boolean; collapse: boolean }): void => {
    if (layout.mounted() !== record.sessionId) return
    if (steps.fullscreen && !record.before.fullscreen) layout.exitFullscreen()
    if (steps.float && record.before.float !== undefined) layout.float(record.tabId, record.before.float)
    if (steps.collapse && !record.before.expanded) layout.collapse()
  }

  return {
    entered: key => records.has(key),
    enter(key, place, float) {
      records.set(key, {
        sessionId: place.sessionId, tabId: place.tabId,
        before: { expanded: place.expanded, fullscreen: place.fullscreen, ...float === undefined ? {} : { float } },
      })
      if (place.floating) layout.dock(place.paneId)
      layout.enterFullscreen()
    },
    leave(key) {
      const record = records.get(key)
      if (record === undefined) return
      records.delete(key)
      restore(record, { fullscreen: true, float: true, collapse: true })
    },
    observe(key, place) {
      const record = records.get(key)
      if (record === undefined || layout.mounted() !== record.sessionId || place.sessionId !== record.sessionId) return
      if (record.paneId === undefined) {
        // The docking and the fullscreen of `enter` have not rendered yet.
        if (!place.floating && place.fullscreen) record.paneId = place.paneId
        return
      }
      if (place.floating || place.paneId !== record.paneId) {
        records.delete(key)
        return
      }
      if (!place.fullscreen) {
        // DSH's own 退出全屏: the rest of the way back.
        records.delete(key)
        restore(record, { fullscreen: false, float: true, collapse: true })
      } else if (!place.visible) {
        // Another tab took the board's place: show it in the layout he came from, column kept open for that tab.
        records.delete(key)
        restore(record, { fullscreen: true, float: true, collapse: false })
      }
    },
    closed(key) {
      const record = records.get(key)
      if (record === undefined) return
      records.delete(key)
      restore(record, { fullscreen: true, float: false, collapse: true })
    },
    tabs: () => records,
  }
}
