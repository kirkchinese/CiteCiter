/** Presentation logic shared only by the lazy workspace's list, caption and switcher. */
import type { TopicSummary } from '../../shared/protocol.ts'

/** A coarse age for list rows, as a dictionary key and its count. */
export interface RelativeAge {
  readonly key: 'time.now' | 'time.minutes' | 'time.hours' | 'time.days'
  readonly count: number
}

/** Rows compute their age when they render; nothing ticks. Both arguments are epoch milliseconds. */
export function relativeAge(now: number, then: number): RelativeAge {
  const minutes = Math.max(0, Math.floor((now - then) / 60_000))
  if (minutes < 1) return { key: 'time.now', count: 0 }
  if (minutes < 60) return { key: 'time.minutes', count: minutes }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { key: 'time.hours', count: hours }
  return { key: 'time.days', count: Math.floor(hours / 24) }
}

/** Wall time between the first and latest catalog activity; reading an idle Topic never starts a clock. */
export function elapsedTime(start: number, end: number): string {
  const seconds = Math.max(0, Math.floor((end - start) / 1000))
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const pad = (count: number): string => String(count).padStart(2, '0')
  return `${hours > 0 ? `${hours}:${pad(minutes % 60)}` : minutes}:${pad(seconds % 60)}`
}

/** Preserve stream order. Search only the catalog, never the logs of closed Topics. */
export function matchingTopics(rows: readonly TopicSummary[], archived: boolean, query: string): TopicSummary[] {
  const normalize = (value: string): string => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
  const needle = normalize(query)
  return rows.filter(row => row.archived === archived && (needle === '' || normalize(row.title).includes(needle)
    || normalize(row.quote?.excerpt ?? '').includes(needle)))
}

/** dsh-token-meter's optional `tokenUsage` projection has four disjoint provider-reported buckets. */
export function totalTokens(usage: unknown): number {
  if (typeof usage !== 'object' || usage === null) return 0
  let total = 0
  for (const key of ['uncachedInputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens']) {
    const count = (usage as Record<string, unknown>)[key]
    if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return 0
    total += count
  }
  return total
}
