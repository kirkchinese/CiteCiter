import type { TopicSummary } from '../topic.ts'

/** Match every word across the title and the displayed quote, preserving recency order. */
export function searchTopics(topics: readonly TopicSummary[], query: string): readonly TopicSummary[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return topics
  const terms = needle.split(/\s+/u)
  return topics.filter(topic => {
    const text = `${topic.title}\n${topic.citation?.displayText ?? ''}`.toLowerCase()
    return terms.every(term => text.includes(term))
  })
}
