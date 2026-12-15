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
