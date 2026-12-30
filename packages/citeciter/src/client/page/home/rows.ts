/** Pure presentation of the home view's rows: what a Topic has, compact numbers and dates. */
import type { TopicsFrame, TopicSummary } from '../../../shared/protocol.ts'
import type { ReaderRow } from '../../../shared/reader.ts'

/** What a Topic holds, in display order. */
export type TopicPart = 'document' | 'board' | 'changes'

/**
 * The parts a Topic row shows.
 * @param topic - catalog row.
 * @returns at most two parts: the stage it reads and whether it has a lecture.
 */
export function topicParts(topic: TopicSummary): TopicPart[] {
  const parts: TopicPart[] = []
  if (topic.code !== undefined) parts.push('changes')
  else if (topic.document !== undefined) parts.push('document')
  if (topic.lecture !== undefined && topic.lecture.beats > 0) parts.push('board')
  return parts.slice(0, 2)
}

/**
 * Topics the home lists: newest activity first, without rows that are being deleted.
 * @param rows - every row of every source.
 * @param query - title search.
 * @param archived - the archived ones instead of the others.
 * @returns matching rows.
 */
export function listedTopics(rows: readonly TopicSummary[], query: string, archived = false): TopicSummary[] {
  const normalize = (value: string): string => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
  const needle = normalize(query)
  return rows.filter(row => row.archived === archived && row.deletionPending !== true && (needle === '' || normalize(row.title).includes(needle)))
}

/**
 * A token count in the reader's language: `69万`, `690K`.
 * @param tokens - count.
 * @param locale - BCP 47 tag.
 */
export function compactNumber(tokens: number, locale: string): string {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: tokens < 10_000 ? 1 : 0 }).format(tokens)
}

/** How a list names a moment: just now, a clock time today, yesterday, a date this year, or a full date. */
export type Moment =
  | { readonly kind: 'now' }
  | { readonly kind: 'yesterday' }
  | { readonly kind: 'time'; readonly text: string }
  | { readonly kind: 'date'; readonly text: string }

/**
 * Name a moment for a list row; rows compute it when they render, nothing ticks.
 * @param now - epoch milliseconds of the render.
 * @param then - epoch milliseconds of the event.
 * @param locale - BCP 47 tag.
 */
export function moment(now: number, then: number, locale: string): Moment {
  if (now - then < 60_000) return { kind: 'now' }
  const day = (at: number): number => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
  const days = Math.round((day(now) - day(then)) / 86_400_000)
  const date = new Date(then)
  if (days <= 0) return { kind: 'time', text: date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false }) }
  if (days === 1) return { kind: 'yesterday' }
  const year = date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' as const }
  return { kind: 'date', text: date.toLocaleDateString(locale, { month: 'short', day: 'numeric', ...year }) }
}

/**
 * Library rows in the order the home shows them: last read first, then last imported.
 * @param rows - every document of the library.
 */
export function documentOrder(rows: Iterable<ReaderRow>): ReaderRow[] {
  const at = (row: ReaderRow): number => row.readAt ?? row.edition.importedAt
  return [...rows].sort((a, b) => at(b) - at(a) || (a.edition.documentId < b.edition.documentId ? -1 : 1))
}

/**
 * The Topic that read this edition last, in any conversation, so a click on its card continues there. The same rule as
 * the Host's `documentTopic`: same document and revision, no code lecture, not archived or being deleted, newest by use.
 * @param topics - rows of every source.
 * @param documentId - stable document id.
 * @param revision - the edition the card shows.
 * @returns the Topic, or `undefined` when the Host should choose (`prepare` with the document).
 */
export function readerOf(topics: readonly TopicSummary[], documentId: string, revision: string): TopicSummary | undefined {
  let best: TopicSummary | undefined
  for (const topic of topics) {
    if (topic.archived || topic.deletionPending === true || topic.code !== undefined) continue
    if (topic.document?.documentId !== documentId || topic.document.revision !== revision) continue
    if (best === undefined || (topic.usedAt ?? topic.updatedAt) > (best.usedAt ?? best.updatedAt)) best = topic
  }
  return best
}

/** The Topics of every source as the home holds them; loaded turns true with the first baseline. */
export interface AllTopics {
  readonly loaded: boolean
  /** Newest activity first. */
  readonly topics: readonly TopicSummary[]
}

export const NO_TOPICS: AllTopics = { loaded: false, topics: [] }

function byActivity(a: TopicSummary, b: TopicSummary): number {
  return b.updatedAt - a.updatedAt || (a.topicId < b.topicId ? -1 : a.topicId > b.topicId ? 1 : 0)
}

/**
 * Apply one frame of the `topics` stream of every source. Its own copy of the side tab's fold, because importing that
 * one from this lazy chunk would split it out of the entry script and grow the entry (budgeted).
 * @param state - current state; never mutated.
 * @param frame - validated frame; `active` frames do not come on this stream.
 */
export function foldTopics(state: AllTopics, frame: TopicsFrame): AllTopics {
  switch (frame.type) {
    case 'baseline': return { loaded: true, topics: [...frame.topics].sort(byActivity) }
    case 'upsert': return { ...state, topics: [...state.topics.filter(t => t.topicId !== frame.topic.topicId), frame.topic].sort(byActivity) }
    case 'remove': return { ...state, topics: state.topics.filter(t => t.topicId !== frame.topicId) }
    case 'active': return state
  }
}
