import type { CiteCiterResponse, TopicSnapshot } from '../topic.ts'

/**
 * Polls return fresh JSON objects even when nothing changed. Compare outside the store's
 * draft proxies, without serializing a second copy of the transcript. A streaming tail,
 * question or board can change without advancing the Topic's metadata timestamp.
 */
export function sameWireValue(left: unknown, right: unknown, depth = 0): boolean {
  if (Object.is(left, right)) return true
  // Deep or non-JSON tool metadata: prefer a redundant update over suppressing a change.
  if (depth >= 32 || left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left)) {
    if (!Array.isArray(right) || left.length !== right.length) return false
    for (let i = left.length - 1; i >= 0; i--) {
      if (!sameWireValue(left[i], right[i], depth + 1)) return false
    }
    return true
  }
  if (Object.getPrototypeOf(left) !== Object.prototype || Object.getPrototypeOf(right) !== Object.prototype) return false
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  for (const key of keys) {
    if (!Object.hasOwn(right, key) || !sameWireValue(Reflect.get(left, key), Reflect.get(right, key), depth + 1)) return false
  }
  return true
}

/** A full read can replace old tool results anywhere, not just append to the transcript. */
export function shareHistory(previous: TopicSnapshot | null, next: TopicSnapshot): TopicSnapshot {
  if (previous?.topic.sessionId !== next.topic.sessionId) return next
  const rows = previous.messages
  let changed = rows.length !== next.messages.length
  const messages = next.messages.map((row, index) => {
    const old = rows[index]
    if (old !== undefined && sameWireValue(old, row)) return old
    changed = true
    return row
  })
  return {
    ...next, messages: changed ? messages : rows,
    ...(previous.board !== undefined && sameWireValue(previous.board, next.board) ? { board: previous.board } : {}),
  }
}

/** Apply a durable suffix against the exact displayed base before replacing the ephemeral tail. */
export function applyTopicUpdate(previous: TopicSnapshot, update: Extract<CiteCiterResponse, { kind: 'topic-update' }>): TopicSnapshot {
  const { state, liveMessage, historyRevision, splice } = update
  if (previous.historyRevision !== (splice?.base ?? historyRevision) || previous.topic.sessionId !== state.topic.sessionId
    || previous.topic.sourceSessionId !== state.topic.sourceSessionId
    || (liveMessage !== undefined && (liveMessage.role !== 'assistant' || !liveMessage.streaming))) {
    throw new Error('Mismatched Citer history update')
  }
  let messages = previous.messages
  const tail = messages.at(-1)
  const streaming = tail?.role === 'assistant' && tail.streaming
  if (splice !== undefined) {
    if (splice.count !== messages.length - (streaming ? 1 : 0) || splice.keep > splice.count
      || splice.base === historyRevision || splice.messages.some(row => row.role === 'assistant' && row.streaming)) {
      throw new Error('Invalid Citer history range')
    }
    if (splice.keep !== splice.count || splice.messages.length > 0 || !sameWireValue(streaming ? tail : undefined, liveMessage)) {
      messages = messages.slice(0, splice.keep).concat(splice.messages)
      if (liveMessage !== undefined) messages.push(liveMessage)
    }
  } else if (!sameWireValue(streaming ? tail : undefined, liveMessage)) {
    messages = messages.slice(0, streaming ? -1 : messages.length)
    if (liveMessage !== undefined) messages.push(liveMessage)
  }
  const { error, usage } = splice ?? previous
  const board = splice?.board ?? previous.board
  return {
    ...state, messages, historyRevision, error,
    ...(usage === undefined ? {} : { usage }),
    ...(board === undefined ? {} : { board }),
  }
}

/** Return whether an asynchronous Topic response still belongs to the visible source and request. */
export function isCurrentTopicResponse(
  operationEpoch: number,
  currentEpoch: number,
  currentSourceSessionId: string | null,
  responseSourceSessionId: string,
  responseSessionId: string,
  expectedSessionId?: string,
): boolean {
  return operationEpoch === currentEpoch
    && responseSourceSessionId === currentSourceSessionId
    && (expectedSessionId === undefined || responseSessionId === expectedSessionId)
}

/** Return whether an idle source may restore its remembered Topic. */
export function shouldReopenLastTopic(
  hasActiveTopic: boolean,
  phaseIsIdle: boolean,
  reopenLastTopic: boolean,
  showingArchived = false,
  attempted = false,
  suppressed = false,
): boolean {
  return !hasActiveTopic
    && phaseIsIdle
    && reopenLastTopic
    && !showingArchived
    && !attempted
    && !suppressed
}
