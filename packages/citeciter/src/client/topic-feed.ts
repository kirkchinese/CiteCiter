/**
 * Topic lists in the browser: one feed per source Session, reading one reconnecting `topics` stream while at least
 * one component subscribes and closing it when the last one leaves. No timers: every update is a stream frame.
 */
import type { TopicsFrame } from '../shared/protocol.ts'
import { applyTopicsFrame, EMPTY_TOPICS, type TopicsState } from '../shared/topics-state.ts'
import { failureText } from './streams.ts'

/** One delivered frame of a reconnecting stream (the shape of `RemoteStreamItem`). */
export interface FeedItem {
  readonly value: TopicsFrame
  /** Mark the generation's baseline as accepted. */
  accept(): void
}

/** The reconnecting stream a feed reads (the shape of `RemoteStream`). */
export interface FeedStream extends AsyncIterable<FeedItem> {
  dispose(): Promise<void>
}

/** What a Topic list component renders. */
export interface TopicListSnapshot {
  readonly topics: TopicsState
  /** Why the stream ended for good, when it did. */
  readonly failure: string | undefined
}

/** Observable Topic list of one source (the `ObservableSnapshot` shape slot hooks read). */
export interface TopicFeed {
  getSnapshot(): TopicListSnapshot
  subscribe(listener: () => void): () => void
}

/** Feeds of every source a component showed. */
export interface TopicFeeds {
  /**
   * The feed of one source: always the same object for the same source.
   * @param sourceId - source Session id.
   */
  get(sourceId: string): TopicFeed
  /** Close every stream and wait for them; later subscriptions open none. */
  dispose(): Promise<void>
}

const INITIAL: TopicListSnapshot = Object.freeze({ topics: EMPTY_TOPICS, failure: undefined })

interface FeedEntry {
  readonly feed: TopicFeed
  readonly close: () => void
}

/**
 * Create the feed registry.
 * @param open - open the reconnecting `topics` stream of one source.
 * @param removed - discard page state when the Host forgets a Topic in this source.
 * @returns the registry; dispose it with its owner.
 */
export function createTopicFeeds(open: (sourceId: string) => FeedStream, removed?: (sourceId: string, topicId: string) => void): TopicFeeds {
  const entries = new Map<string, FeedEntry>()
  const closing = new Set<Promise<void>>()
  let disposed = false

  function create(sourceId: string): FeedEntry {
    const listeners = new Set<() => void>()
    let snapshot = INITIAL
    let stream: FeedStream | undefined

    const publish = (next: TopicListSnapshot): void => {
      if (next === snapshot) return
      snapshot = next
      for (const listener of [...listeners]) listener()
    }

    const pump = async (current: FeedStream): Promise<void> => {
      try {
        for await (const item of current) {
          if (stream !== current) return
          if (item.value.type === 'baseline') item.accept()
          const topics = applyTopicsFrame(snapshot.topics, item.value)
          if (topics !== snapshot.topics || snapshot.failure !== undefined) publish({ topics, failure: undefined })
          if (item.value.type === 'remove') removed?.(sourceId, item.value.topicId)
        }
      } catch (error: unknown) {
        if (stream === current) publish({ ...snapshot, failure: failureText(error) })
      }
    }

    /** Close the stream; the list returns to its initial state so a later subscriber waits for a fresh baseline. */
    const close = (): void => {
      const current = stream
      if (current === undefined) return
      stream = undefined
      snapshot = INITIAL
      const done = current.dispose().finally(() => { closing.delete(done) })
      closing.add(done)
    }

    const feed: TopicFeed = {
      getSnapshot: () => snapshot,
      subscribe(listener) {
        listeners.add(listener)
        if (stream === undefined && !disposed) {
          const current = open(sourceId)
          stream = current
          void pump(current)
        }
        return () => {
          if (listeners.delete(listener) && listeners.size === 0) close()
        }
      },
    }
    return { feed, close }
  }

  return {
    get(sourceId) {
      let entry = entries.get(sourceId)
      if (entry === undefined) {
        entry = create(sourceId)
        entries.set(sourceId, entry)
      }
      return entry.feed
    },
    async dispose() {
      disposed = true
      for (const entry of entries.values()) entry.close()
      await Promise.all([...closing])
    },
  }
}
