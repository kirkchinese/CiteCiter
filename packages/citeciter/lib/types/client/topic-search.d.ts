import type { TopicSummary } from '../topic.ts';
/** Match every word across the title and the displayed quote, preserving recency order. */
export declare function searchTopics(topics: readonly TopicSummary[], query: string): readonly TopicSummary[];
