import type { MigrationFrame } from '../../shared/migration.ts'

export type ConversionState = MigrationFrame | { type: 'paused' | 'failed' }

/** One explicit copy per window. The initiating tab owns its stream; the list merely subscribes to progress. */
export class Conversion {
  readonly #open: (signal: AbortSignal) => AsyncIterable<MigrationFrame>
  readonly #changed: () => void
  readonly #tabs = new Map<string, AbortSignal>()
  readonly #listeners = new Set<() => void>()
  #current: AbortController | undefined
  #state: ConversionState | undefined

  constructor(open: (signal: AbortSignal) => AsyncIterable<MigrationFrame>, changed: () => void) {
    this.#open = open
    this.#changed = changed
  }

  /** Switching the workspace between list and Topic does not abort the tab's signal. */
  bindTab(sourceId: string, signal: AbortSignal) {
    this.#tabs.set(sourceId, signal)
    return () => { if (this.#tabs.get(sourceId) === signal) this.#tabs.delete(sourceId) }
  }

  readonly snapshot = () => this.#state
  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  #set(state: ConversionState) {
    this.#state = state
    for (const listener of this.#listeners) listener()
  }

  stop() { this.#current?.abort() }

  /** Neither remounting a card nor a dropped connection may start another stream. */
  async start(owner: string | AbortSignal) {
    if (this.#current) return
    const lifetime = typeof owner === 'string' ? this.#tabs.get(owner) : owner
    if (!lifetime || lifetime.aborted) { this.#set({ type: 'failed' }); return }
    this.#current = new AbortController()
    const signal = AbortSignal.any([lifetime, this.#current.signal])
    this.#set({ type: 'discovering' })
    try {
      for await (const frame of this.#open(signal)) {
        if (signal.aborted) break
        this.#set(frame)
        if (frame.type === 'done') { this.#changed(); return }
      }
    } catch (_streamLost) { /* Show the interruption without replaying a request. */ }
    finally { this.#current = undefined }
    this.#set({ type: signal.aborted ? 'paused' : 'failed' })
  }
}
