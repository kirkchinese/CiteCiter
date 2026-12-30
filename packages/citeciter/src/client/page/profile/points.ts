/** Pure grouping of the learner profile into the profile view's cards: one per subject, the general points, pending answers. */
import { pointLine, pointsOf, markdown, type PointState, type ProfilePoint } from '../../../shared/profile-points.ts'
import type { ProfileBody, ProfileEntry } from '../../../shared/profile.ts'
import { newId } from '../../new-id.ts'

/** A subject file as the view holds it. */
export interface SubjectFile {
  readonly entry: ProfileEntry
  readonly file: ProfileBody
}

/** One card of the view. */
export interface Card {
  /** The profile file the points live in. */
  readonly name: string
  readonly kind: 'general' | 'subject' | 'answers'
  /** Subject title; empty for the general card, whose title the view words. */
  readonly title: string
  readonly file: ProfileBody
  /** Points in display order: unclear first, then understood, then preferences. */
  readonly points: readonly ProfilePoint[]
  /** Unclear points of the whole card, before any filter. */
  readonly unsure: number
  readonly total: number
  readonly updatedAt: number
}

/** The filter above the cards. */
export type PointFilter = 'all' | PointState

const RANK: Record<ProfilePoint['state'], number> = { unsure: 0, knows: 1, prefers: 2, answers: 3 }

function ordered(points: readonly ProfilePoint[]): ProfilePoint[] {
  return [...points].sort((a, b) => RANK[a.state] - RANK[b.state] || (b.date ?? '').localeCompare(a.date ?? '') || a.line - b.line)
}

function card(name: string, kind: Card['kind'], title: string, file: ProfileBody, points: readonly ProfilePoint[], updatedAt: number): Card {
  return { name, kind, title, file, points: ordered(points), unsure: points.filter(p => p.state === 'unsure').length, total: points.length, updatedAt }
}

/**
 * Every card, subjects with the most unclear points first, the general points and pending answers last.
 * @param main - the `profile` file.
 * @param subjects - every other profile file.
 */
export function cardsOf(main: ProfileBody, subjects: readonly SubjectFile[]): Card[] {
  const cards = subjects.filter(s => s.entry.kind === 'subject')
    .map(s => card(s.entry.name, 'subject', s.entry.title, s.file, pointsOf(s.file.text).filter(p => p.state !== 'answers'), s.entry.updatedAt))
    .sort((a, b) => b.unsure - a.unsure || b.updatedAt - a.updatedAt)
  const general = pointsOf(main.text).filter(p => p.state !== 'answers')
  if (general.length > 0) cards.push(card(main.name, 'general', '', main, general, 0))
  for (const s of subjects) {
    if (s.entry.kind !== 'answers') continue
    const answers = pointsOf(s.file.text).filter(p => p.state === 'answers')
    if (answers.length > 0) cards.push(card(s.entry.name, 'answers', s.entry.title, s.file, answers, s.entry.updatedAt))
  }
  return cards
}

/**
 * Counts for the filter: every typed point, and each state.
 * @param cards - all cards.
 */
export function counts(cards: readonly Card[]): Record<PointFilter, number> {
  const result: Record<PointFilter, number> = { all: 0, unsure: 0, knows: 0, prefers: 0 }
  for (const c of cards) {
    for (const p of c.points) {
      if (p.state === 'answers') continue
      result.all++
      result[p.state]++
    }
  }
  return result
}

/**
 * Cards narrowed by a state and a search; cards left without points disappear. Pending answers show only under `all`.
 * @param cards - all cards.
 * @param filter - state filter.
 * @param query - text search over point text and subject title.
 */
export function narrowed(cards: readonly Card[], filter: PointFilter, query: string): Card[] {
  const normalize = (value: string): string => value.normalize('NFKC').trim().toLocaleLowerCase()
  const needle = normalize(query)
  const result: Card[] = []
  for (const c of cards) {
    const titleMatch = needle !== '' && normalize(c.title).includes(needle)
    const points = c.points.filter(p => (filter === 'all' || p.state === filter)
      && (needle === '' || titleMatch || normalize(p.text).includes(needle)))
    if (points.length > 0) result.push({ ...c, points })
  }
  return result
}

/**
 * The file text with one new point the learner added himself.
 * @param file - target file; an empty `profile` file gets its frontmatter.
 * @param state - the point's state.
 * @param text - the point, one line.
 * @param id - eight hex digits, unique in the file.
 */
export function withPoint(file: ProfileBody, state: PointState, text: string, id: string): string {
  const line = pointLine(id, state, text.trim().replace(/[\r\n]+/gu, ' '), 'stated')
  if (file.text.trim() === '') return markdown('profile', 'profile', line)
  return `${file.text.trimEnd()}\n${line}\n`
}

/** Eight hex digits for a new point id. */
export function pointId(): string {
  return newId().replace(/-/gu, '').slice(0, 8)
}
