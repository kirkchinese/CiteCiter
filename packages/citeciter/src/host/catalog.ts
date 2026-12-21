/**
 * Topic catalog: the rows of every known Topic and the change fan-out behind `topics` streams. Each change reaches a
 * follower as one frame, so a stream costs O(1) per change. This module holds rows in memory only; durable storage
 * is added by the Topic runtime.
 */
import type { TopicsFrame, TopicsInput, TopicSummary } from '../shared/protocol.ts'

type CatalogChange =
  | { readonly type: 'upsert'; readonly topic: TopicSummary; readonly previous: TopicSummary | undefined }
  | { readonly type: 'remove'; readonly topic: TopicSummary }
  | { readonly type: 'active'; readonly sourceId: string; readonly topicId: string | null }

/** In-memory Topic rows grouped by source Session. */
export class TopicCatalog {
  readonly #rows = new Map<string, TopicSummary>()
  readonly #active = new Map<string, string>()
  readonly #listeners = new Set<(change: CatalogChange) => void>()

  /**
   * Insert or replace one row.
   * @param topic - the complete row.
   */
  upsert(topic: TopicSummary): void {
    const previous = this.#rows.get(topic.topicId)
    if (previous !== undefined && previous.sourceId !== topic.sourceId) throw new Error(`Topic "${topic.topicId}" cannot move to another source`)
    this.#rows.set(topic.topicId, topic)
    this.#emit({ type: 'upsert', topic, previous })
  }

  /**
   * Remove one row; the source's active Topic is cleared when it was this one.
   * @param topicId - Topic to forget.
   */
  remove(topicId: string): void {
    const topic = this.#rows.get(topicId)
    if (topic === undefined) return
    this.#rows.delete(topicId)
    if (this.#active.get(topic.sourceId) === topicId) this.setActive(topic.sourceId, null)
    this.#emit({ type: 'remove', topic })
  }

  /**
   * Choose the Topic that `prepare({ target: 'active' })` reuses for a source.
   * @param sourceId - source Session.
   * @param topicId - a Topic of that source, or `null` for none.
   */
  setActive(sourceId: string, topicId: string | null): void {
    if (topicId !== null && this.#rows.get(topicId)?.sourceId !== sourceId) throw new Error(`Topic "${topicId}" does not belong to "${sourceId}"`)
    if ((this.#active.get(sourceId) ?? null) === topicId) return
    if (topicId === null) this.#active.delete(sourceId)
    else this.#active.set(sourceId, topicId)
    this.#emit({ type: 'active', sourceId, topicId })
  }

  /**
   * One row.
   * @param topicId - Topic id.
   * @returns the row, or `undefined` when unknown.
   */
  get(topicId: string): TopicSummary | undefined {
    return this.#rows.get(topicId)
  }

  /**
   * Rows of one source.
   * @param sourceId - source Session.
   * @param includeArchived - whether archived Topics are listed.
   * @returns the matching rows in insertion order.
   */
  list(sourceId: string, includeArchived: boolean): TopicSummary[] {
    return [...this.#rows.values()].filter(topic => topic.sourceId === sourceId && (includeArchived || !topic.archived))
  }

  /**
   * Follow one source: a baseline, then one frame per change, until `signal` aborts.
   * @param input - source and archive filter.
   * @param signal - stream lifetime.
   * @yields `baseline`, then `upsert`, `remove` and `active` frames.
   */
  async *follow(input: TopicsInput, signal: AbortSignal): AsyncGenerator<TopicsFrame> {
    const visible = (topic: TopicSummary): boolean => topic.sourceId === input.sourceId && (input.includeArchived || !topic.archived)
    const queue: TopicsFrame[] = []
    let wake: (() => void) | undefined
    const push = (frame: TopicsFrame): void => {
      queue.push(frame)
      wake?.()
    }
    const listener = (change: CatalogChange): void => {
      switch (change.type) {
        case 'upsert':
          if (visible(change.topic)) push({ type: 'upsert', topic: change.topic })
          else if (change.previous !== undefined && visible(change.previous)) push({ type: 'remove', topicId: change.topic.topicId })
          return
        case 'remove':
          if (visible(change.topic)) push({ type: 'remove', topicId: change.topic.topicId })
          return
        case 'active':
          if (change.sourceId === input.sourceId) push({ type: 'active', topicId: change.topicId })
      }
    }
    const aborted = (): void => { wake?.() }
    this.#listeners.add(listener)
    signal.addEventListener('abort', aborted, { once: true })
    try {
      yield { type: 'baseline', topics: this.list(input.sourceId, input.includeArchived), activeTopicId: this.#active.get(input.sourceId) ?? null }
      while (!signal.aborted) {
        const frame = queue.shift()
        if (frame !== undefined) {
          yield frame
          continue
        }
        await new Promise<void>((resolve) => { wake = resolve })
        wake = undefined
      }
    } finally {
      this.#listeners.delete(listener)
      signal.removeEventListener('abort', aborted)
    }
  }

  #emit(change: CatalogChange): void {
    for (const listener of [...this.#listeners]) listener(change)
  }
}
