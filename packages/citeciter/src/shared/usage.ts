/** DSH reports four disjoint billing buckets. Missing or invalid data is unknown, not a zero-token answer. */
export function tokenTotal(usage: unknown): number | undefined {
  if (typeof usage !== 'object' || usage === null) return undefined
  let total = 0
  for (const key of ['uncachedInputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens']) {
    const count = (usage as Record<string, unknown>)[key]
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return undefined
    total += count
  }
  return Number.isSafeInteger(total) ? total : undefined
}
