/** Fold of the `topics` stream: the Topic list of one source Session as the browser holds it. */
import type { TopicsFrame, TopicSummary } from './protocol.ts'

/** Topic list of one source. `loaded` stays false until the first baseline of a stream generation arrives. */
export interface TopicsState {
  readonly loaded: boolean
  /** Topics newest first by `updatedAt`, ties by id, so renders are stable. */
  readonly topics: readonly TopicSummary[]
  readonly activeTopicId: string | null
}

/** State before any baseline. */
export const EMPTY_TOPICS: TopicsState = Object.freeze({ loaded: false, topics: Object.freeze([]), activeTopicId: null })

function order(left: TopicSummary, right: TopicSummary): number {
  if (left.updatedAt !== right.updatedAt) return right.updatedAt - left.updatedAt
  return left.topicId < right.topicId ? -1 : left.topicId > right.topicId ? 1 : 0
}

/**
 * Apply one frame. A baseline replaces the whole state; every other frame changes one row or the active id.
 * @param state - current state; never mutated.
 * @param frame - validated stream frame.
 * @returns the next state, or `state` itself when the frame changes nothing.
 */
export function applyTopicsFrame(state: TopicsState, frame: TopicsFrame): TopicsState {
  switch (frame.type) {
    case 'baseline':
      return { loaded: true, topics: [...frame.topics].sort(order), activeTopicId: frame.activeTopicId }
    case 'upsert': {
      const rest = state.topics.filter(topic => topic.topicId !== frame.topic.topicId)
      return { ...state, topics: [...rest, frame.topic].sort(order) }
    }
    case 'remove': {
      if (!state.topics.some(topic => topic.topicId === frame.topicId)) return state
      return {
        ...state,
        topics: state.topics.filter(topic => topic.topicId !== frame.topicId),
        activeTopicId: state.activeTopicId === frame.topicId ? null : state.activeTopicId,
      }
    }
    case 'active':
      return state.activeTopicId === frame.topicId ? state : { ...state, activeTopicId: frame.topicId }
  }
}
