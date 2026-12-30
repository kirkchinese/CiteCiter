/** Pure rules of the page that load with the shell: which conversations a Topic can join, what a Topic's stage shows. */
import type { Anchor } from '@citeciter/reader'
import type { TopicSummary } from '../../shared/protocol.ts'
import { isTopicSession } from '../model.ts'
import type { DocumentPointer, PageConversation, StageKind } from './contract.ts'

/** The fields of a Session list row these rules read. */
interface ListRow {
  readonly displayTitle: string
  readonly blank: boolean
  readonly origin?: string | undefined
  readonly updatedAt: number
  readonly retainedBy: Readonly<Partial<Record<string, number>>>
}

/**
 * Conversations a Topic can belong to, newest first: listed, used, not a side or subagent run, not a Topic and not
 * archived. `unused` is DSH's new session, the one he came from if it is one: a Topic beside no conversation takes its
 * folder, model and permission. It is no conversation to belong to, because DSH uses it for whatever he says next.
 */
export function conversationsOf(list: { readonly ids: readonly string[]; readonly byId: Readonly<Record<string, ListRow | undefined>> },
  archived: readonly string[], origin?: string): { readonly used: PageConversation[]; readonly unused: string | undefined } {
  const used: PageConversation[] = [], unused: PageConversation[] = []
  for (const id of list.ids) {
    const row = list.byId[id]
    if (!row || row.origin === 'side' || row.origin === 'subagent' || isTopicSession(row) || archived.includes(id)) continue
    (row.blank ? unused : used).push({ id, title: row.displayTitle, updatedAt: row.updatedAt })
  }
  const newest = (a: PageConversation, b: PageConversation) => b.updatedAt - a.updatedAt
  return { used: used.sort(newest), unused: (unused.find(row => row.id === origin) ?? unused.sort(newest)[0])?.id }
}

/** The stages a Topic has, in the order of the switch: its document, then its lecture (code for a code Topic). */
export function stagesOf(row: TopicSummary | undefined, document: DocumentPointer | undefined): StageKind[] {
  const out: StageKind[] = []
  if (documentOf(row, document) !== undefined) out.push('document')
  if ((row?.lecture?.beats ?? 0) > 0) out.push(row?.code ? 'code' : 'board')
  return out
}

/** The document on the stage: the one the page opened, else the one the Topic reads. */
export function documentOf(row: TopicSummary | undefined, document: DocumentPointer | undefined): DocumentPointer | undefined {
  if (document !== undefined) return document
  const own = row?.document
  return own?.revision === undefined ? undefined : { documentId: own.documentId, revision: own.revision }
}

/** The stage shown: the one asked for when the Topic has it, else its first. */
export function stageOf(stages: readonly StageKind[], wanted: StageKind | undefined): StageKind | undefined {
  return wanted !== undefined && stages.includes(wanted) ? wanted : stages[0]
}

/** What the reader on the stage reports for the chips above the composer. */
export interface ReadingFacts {
  /** The page shown. */
  readonly page: number
  /** Pages of the document; 0 for a document without pages. */
  readonly pageCount: number
  /** The next pages from the one shown that no run has read, at most four. */
  readonly unmarked: readonly [number, number] | undefined
  /** Whether the source has code to compare with. */
  readonly code: boolean
}

/** One local chip: it fills the composer and sends nothing. */
export interface Chip { readonly key: 'this' | 'next' | 'marks' | 'code'; readonly label: string; readonly prompt: string }

type ChipWord = 'page.chip.this' | 'page.chip.thisPrompt' | 'page.chip.next' | 'page.chip.nextPrompt' | 'page.chip.marks' | 'page.chip.marksOne'
  | 'page.chip.marksPrompt' | 'page.chip.marksOnePrompt' | 'page.chip.code' | 'page.chip.codePrompt'

/**
 * The chips of a document on the stage: the page shown, or the one after it when an answer about it just ended
 * (`told`), then the next pages without marks, then the code.
 */
export function chipsOf(facts: ReadingFacts, t: (key: ChipWord, values: Record<string, number>) => string, told: boolean): Chip[] {
  const out: Chip[] = []
  const next = facts.page + 1
  if (!told) out.push({ key: 'this', label: t('page.chip.this', { n: facts.page }), prompt: t('page.chip.thisPrompt', { n: facts.page }) })
  else if (next <= facts.pageCount) out.push({ key: 'next', label: t('page.chip.next', { n: next }), prompt: t('page.chip.nextPrompt', { n: next }) })
  if (facts.unmarked !== undefined) {
    const [a, b] = facts.unmarked, one = a === b
    out.push({ key: 'marks', label: t(one ? 'page.chip.marksOne' : 'page.chip.marks', { a, b }), prompt: t(one ? 'page.chip.marksOnePrompt' : 'page.chip.marksPrompt', { a, b }) })
  }
  if (facts.code) out.push({ key: 'code', label: t('page.chip.code', {}), prompt: t('page.chip.codePrompt', { n: facts.page }) })
  return out
}

/** The pages from `page` on that no run has read, as one range of at most four. */
export function unmarkedFrom(page: number, pageCount: number, read: ReadonlySet<number>): [number, number] | undefined {
  let first = page
  while (first <= pageCount && read.has(first)) first++
  if (first > pageCount) return undefined
  let last = first
  while (last < Math.min(pageCount, first + 3) && !read.has(last + 1)) last++
  return [first, last]
}

/** Two places are one passage when they share a page or block of one edition and their boxes or quotes overlap. */
export function samePlace(a: Anchor, b: Anchor): boolean {
  if (a.documentId !== b.documentId || a.revision !== b.revision) return false
  const overlap = (p: { start: number; end: number } | undefined, q: { start: number; end: number } | undefined) => !!p && !!q && p.start < q.end && q.start < p.end
  return a.parts.some(p => b.parts.some(q => {
    if (p.kind === 'page' && q.kind === 'page') return p.page === q.page && (overlap(p.quote, q.quote)
      || p.boxes.some(x => q.boxes.some(y => x[0] < y[2] && y[0] < x[2] && x[1] < y[3] && y[1] < x[3])))
    return p.kind === 'flow' && q.kind === 'flow' && p.unit === q.unit && overlap(p.quote, q.quote)
  }))
}

const CITATION_LINK = /^https?:\/\/cite\.invalid\/([A-Za-z0-9_-]{1,80})$/u

/** The citation id of an answer's link, or undefined for any other address. */
export function citationIdOf(href: string | null): string | undefined {
  return href === null ? undefined : CITATION_LINK.exec(href)?.[1]
}

/** One rule that lights every link of the conversation pointing to one of these citations. */
export function linkRule(scope: string, ids: readonly string[], declarations: string): string {
  return ids.length ? `${ids.map(id => `${scope} a[href$="cite.invalid/${id}" i]`).join(', ')} { ${declarations} }` : ''
}
