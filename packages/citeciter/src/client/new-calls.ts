/**
 * Which tool calls of a Topic are new for this window, read from the Topic's own event window rather than from a
 * transcript row. A row may mount late or never (a slow page, a finished turn folded by DSH), so a row cannot tell that
 * a lecture or an opened document is what the user just asked for. Everything the window held when this page opened
 * the Topic is history; a durable `tool/call` or `tool/result` with a higher seq is new, however late the page learns
 * of it, and a call that committed while the connection was down arrives with the replaced window and is new once.
 */

import { BOARD_TOOLS } from '../shared/board.ts'
import { CODE_TOOL } from '../shared/code.ts'
import { readerOpenMetaSchema, type ReaderOpenMeta } from '../shared/reader.ts'

/** One entry of a Session event window, as far as this module reads it. */
export interface WindowEntry {
  readonly type: string
  readonly event: { readonly type: string; readonly seq: number; readonly data?: unknown }
}

/** The event window of a Session binding with the change that produced it (DSH `SessionEventWindow`). */
export interface EventWindow {
  readonly entries: readonly WindowEntry[]
  readonly change: { readonly kind: string; readonly entries?: readonly WindowEntry[] }
}

/** A call of a watched tool that is new for this window. `result` carries the logged result. */
export type NewCall =
  | { readonly stage: 'call'; readonly callId: string; readonly name: string }
  | { readonly stage: 'result'; readonly callId: string; readonly name: string; readonly isError: boolean; readonly meta: unknown }

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : undefined

/**
 * The calls of one Topic as one window sees them: history up to `start`, then every new call once.
 */
export class TopicCalls {
  readonly #tools: ReadonlySet<string>
  /** Calls of watched tools without a result yet, by id; a result names only its call. */
  readonly #open = new Map<string, string>()
  #seen: number | undefined

  /** @param tools - names of the tools whose calls matter. */
  constructor(tools: ReadonlySet<string>) {
    this.#tools = tools
  }

  /** Whether the window this page opened the Topic with was taken as history. */
  get started(): boolean { return this.#seen !== undefined }

  /**
   * Take the window as history: nothing in it is new. Calls still running in it may still end with a new result.
   * @param window - the window once the Session is open.
   */
  start(window: EventWindow): void {
    if (this.#seen !== undefined) return
    let seen = 0
    for (const entry of window.entries) {
      if (entry.type !== 'event') continue
      seen = Math.max(seen, entry.event.seq)
      this.#read(entry.event)
    }
    this.#seen = seen
  }

  /**
   * The new calls a window change brought: appended events, or the events above the last seen one in a replaced
   * window (a reconnect). Older pages and emptied windows bring none.
   * @param window - the window after the change.
   * @returns new calls, in log order.
   */
  update(window: EventWindow): NewCall[] {
    if (this.#seen === undefined) return []
    const { change } = window
    let entries: readonly WindowEntry[]
    if (change.kind === 'append') entries = change.entries ?? []
    else if (change.kind === 'replace') {
      const all = window.entries
      let from = all.length
      while (from > 0 && (all[from - 1]!.type !== 'event' || all[from - 1]!.event.seq > this.#seen)) from -= 1
      entries = all.slice(from)
    } else return []
    const out: NewCall[] = []
    for (const entry of entries) {
      if (entry.type !== 'event' || entry.event.seq <= this.#seen) continue
      this.#seen = entry.event.seq
      const call = this.#read(entry.event)
      if (call !== undefined) out.push(call)
    }
    return out
  }

  #read(event: WindowEntry['event']): NewCall | undefined {
    const data = record(event.data)
    if (data === undefined) return undefined
    if (event.type === 'tool/call') {
      const { callId, name } = data
      if (typeof callId !== 'string' || typeof name !== 'string' || !this.#tools.has(name)) return undefined
      this.#open.set(callId, name)
      return { stage: 'call', callId, name }
    }
    if (event.type !== 'tool/result') return undefined
    const message = record(data['message'])
    const callId = message?.['toolCallId']
    const name = typeof callId === 'string' ? this.#open.get(callId) : undefined
    if (name === undefined) return undefined
    this.#open.delete(callId as string)
    return { stage: 'result', callId: callId as string, name, isError: message?.['isError'] === true, meta: data['meta'] }
  }
}

/** What a Topic lease holds of its Session binding: the Session's open state and its event window. */
export interface WatchedBinding {
  readonly session: { getSnapshot(): { readonly openState: string }; subscribe(listener: () => void): () => void }
  readonly eventSource?: { getSnapshot(): EventWindow; subscribe(listener: () => void): () => void } | undefined
}

/** One watcher per Topic in this window, however many leases hold it. */
export interface NewCallWatch {
  /**
   * Watch a Topic while a lease holds it.
   * @param topicId - the Topic.
   * @param binding - its Session binding; a DSH without an event window watches nothing.
   * @returns release, which stops the watcher with the last lease.
   */
  watch(topicId: string, binding: WatchedBinding): () => void
}

/**
 * The watcher of Citer's calls: lectures (board and code) and documents `citer_open` opened, with the logged meta checked.
 * This module loads with the first Topic, so the entry script carries none of it.
 * @param to.list - DSH's Session list, which names each Topic's source conversation.
 * @param to.board - opens and plays a lecture (`BoardEntry.autoOpen`).
 * @param to.reader - opens a document beside its Topic (`ReaderEntry.openBeside`).
 * @param to.shown - whether a Topic is on screen in this window.
 * @returns the watcher.
 */
export function citerCallWatch(to: {
  readonly list: { getSnapshot(): { readonly byId: Readonly<Record<string, { readonly parentId?: string | null | undefined } | undefined>> } }
  readonly board: { autoOpen(sourceId: string, topicId: string, callId: string): void }
  readonly reader: { openBeside(sourceId: string, topicId: string, meta: ReaderOpenMeta, anchor: null): void }
  shown(topicId: string): boolean
}): NewCallWatch {
  return newCallWatch([BOARD_TOOLS.lecture, CODE_TOOL, 'citer_open'], (topicId, call) => {
    const sourceId = to.list.getSnapshot().byId[topicId]?.parentId
    if (typeof sourceId !== 'string') return
    if (call.name !== 'citer_open') { to.board.autoOpen(sourceId, topicId, call.callId); return }
    if (call.stage !== 'result' || call.isError || !to.shown(topicId)) return
    const meta = readerOpenMetaSchema.safeParse(call.meta)
    if (meta.success) to.reader.openBeside(sourceId, topicId, meta.data, null)
  })
}

/**
 * Build the watcher of this window.
 * @param tools - names of the tools whose new calls matter.
 * @param found - called once per new call of a watched tool.
 * @returns the watcher.
 */
export function newCallWatch(tools: readonly string[], found: (topicId: string, call: NewCall) => void): NewCallWatch {
  const names = new Set(tools)
  const watched = new Map<string, { leases: number; stop: () => void }>()
  return {
    watch(topicId, binding) {
      let entry = watched.get(topicId)
      if (entry === undefined) {
        const { session, eventSource } = binding
        if (eventSource === undefined) return () => {}
        const calls = new TopicCalls(names)
        const check = (): void => {
          // The history page is published before the Session reports `open`; until then nothing is new.
          if (!calls.started && session.getSnapshot().openState === 'open') calls.start(eventSource.getSnapshot())
        }
        check()
        const stopSession = session.subscribe(check)
        const stopEvents = eventSource.subscribe(() => {
          if (!calls.started) { check(); return }
          for (const call of calls.update(eventSource.getSnapshot())) found(topicId, call)
        })
        entry = { leases: 0, stop: () => { stopSession(); stopEvents() } }
        watched.set(topicId, entry)
      }
      const held = entry
      held.leases += 1
      let released = false
      return () => {
        if (released) return
        released = true
        held.leases -= 1
        if (held.leases > 0 || watched.get(topicId) !== held) return
        watched.delete(topicId)
        held.stop()
      }
    },
  }
}
