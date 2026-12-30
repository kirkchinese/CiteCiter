/** Page tabs have no resource address of their own. Pin exactly their selected Topic until Back, switch or close. */
import type { Context } from '@deepseek-ai/cordis'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { HOME_TAB_KIND, topicAddress } from '../shared/addresses.ts'
import type { TopicSeats } from './topic/seats.ts'

/** One current Topic per source. Separate resource tabs keep their own host-managed pins. */
export class Selection implements ObservableSnapshot<string | undefined> {
  readonly #listeners = new Set<() => void>()
  #held: { topicId: string; owner: AbortController } | undefined

  getSnapshot = (): string | undefined => this.#held?.topicId
  signal(topicId: string): AbortSignal | undefined {
    return this.#held?.topicId === topicId ? this.#held.owner.signal : undefined
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  select(topicId: string, pin: (address: string, signal: AbortSignal) => void): void {
    if (this.#held?.topicId === topicId) return
    const owner = new AbortController()
    pin(topicAddress(topicId), owner.signal)
    this.#held?.owner.abort()
    this.#held = { topicId, owner }
    for (const listener of this.#listeners) listener()
  }

  clear(only?: string): void {
    if (this.#held === undefined || (only !== undefined && this.#held.topicId !== only)) return
    this.#held.owner.abort()
    this.#held = undefined
    for (const listener of this.#listeners) listener()
  }
}

/** Follow tab membership, not panel visibility: hiding a still-open tab must not discard its draft. */
export function createWorkspaces(ctx: Context) {
  // One Selection per source for the page's lifetime: DSH injects it into the tab once per session, so a replaced
  // object would leave a reopened tab watching the old one.
  const selections = new Map<string, Selection>()
  const { openTabs } = ctx.sidebarRight
  const isOpen = (sourceId: string): boolean =>
    openTabs.getSnapshot().some(tab => tab.kind === HOME_TAB_KIND && tab.sessionId === sourceId)
  const get = (sourceId: string): Selection => {
    let selection = selections.get(sourceId)
    if (selection === undefined) selections.set(sourceId, selection = new Selection())
    return selection
  }
  const select = (sourceId: string, topicId: string): void => {
    get(sourceId).select(topicId, (address, signal) => { ctx.resources.pin(address, signal) })
  }
  ctx.effect(() => {
    const unsubscribe = openTabs.subscribe(() => {
      for (const [sourceId, selection] of selections) if (!isOpen(sourceId)) selection.clear()
    })
    return () => {
      unsubscribe()
      for (const selection of selections.values()) selection.clear()
      selections.clear()
    }
  }, 'citeciter: workspace Topic pins')
  const workspaces = {
    /** The one seat per Topic that renders its native conversation, made by the first seat so its code stays out of the entry. */
    seats: {} as { current?: TopicSeats },
    /**
     * Set by the page "Citer": whether it shows the Topic (or home, without one) because it is on screen, where DSH has
     * no right sidebar. `talk`: a draft goes into the Topic's composer.
     */
    claims: (_sourceId: string, _topicId?: string, _talk?: boolean): boolean => false,
    get,
    select,
    /** Whether the source's Citer tab is open, visible or not. */
    isOpen,
    show(sourceId: string, topicId?: string, talk?: boolean): void {
      const source = sourceId as SessionId
      // The page shows the same pinned Topic, so a draft still waits for the Session the page renders.
      if (workspaces.claims(sourceId, topicId, talk)) {
        if (topicId !== undefined) select(source, topicId)
        return
      }
      const existing = ctx.sidebarRight.tabsIn(source).find(tab => tab.kind === HOME_TAB_KIND)
      if (existing !== undefined && ctx.sidebarRight.mounted.getSnapshot() === source) {
        if (!ctx.sidebarRight.isExpanded()) ctx.sidebarRight.toggleExpanded()
        ctx.sidebarRight.focus(existing.id)
      } else ctx.sidebarRight.openTabIn(source, HOME_TAB_KIND)
      if (!ctx.sidebarRight.tabsIn(source).some(tab => tab.kind === HOME_TAB_KIND)) return
      if (topicId === undefined) get(source).clear()
      else select(source, topicId)
    },
  }
  return workspaces
}
