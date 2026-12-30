/**
 * Which run each page shows. Every page shows the newest visible run that covers it, so marks of two runs over
 * different pages stand side by side and a newer run replaces an older one only where it actually read. A run that is
 * writing covers its whole range at once; a stopped or failed run, or an empty comparison that did not read every page,
 * covers only the pages it finished or marked, and its unread rest only where no other run reaches, because an older
 * complete reading is worth more than a blank page.
 */
import type { PaperNote, PaperPair, PaperSet } from '../../../shared/paper.ts'
import { byPage, notePage, pairsByPage } from './layout.ts'

type Kind = PaperSet['kind']
/** What the user chose for one kind: runs put away, one run shown alone, or the original page. */
export interface Choice { hidden: ReadonlySet<string>; solo?: string | undefined; off: boolean }
export const ALL: Choice = { hidden: new Set(), off: false }
/** How one run stands in the list: shown on at least one page, covered everywhere by newer runs, or put away. */
export type RunState = 'shown' | 'covered' | 'hidden'

export interface Visible {
  /** Runs taking part, newest first. */
  sets: PaperSet[]
  /** The newest of them, whose ending the reading area explains. */
  newest: PaperSet | undefined
  /** The run each page shows. */
  owner: ReadonlyMap<number, PaperSet>
  /** Marks on the pages their run owns, in run order; the view numbers them in reading order. */
  notes: PaperNote[]
  pairs: PaperPair[]
  pages: ReadonlyMap<number, PaperNote[]>
  pairPages: ReadonlyMap<number, PaperPair[]>
  /** Pages of an owning run still to be read (`waiting`) or left out (`skipped`). */
  pending: ReadonlyMap<number, 'waiting' | 'skipped'>
}

/** Far beyond any run (40 pages) or legacy set; only guards a corrupt span from a long loop. */
const SPAN = 5000

/** Pages a run was asked to read. */
export function asked(set: Pick<PaperSet, 'pages' | 'selectedPages'>): number[] {
  if (set.selectedPages?.length) return [...new Set(set.selectedPages)]
  const [from, to] = set.pages, out: number[] = []
  for (let page = from; page <= to && out.length < SPAN; page++) out.push(page)
  return out
}

const itemPages = (set: PaperSet) => set.kind === 'code' ? set.pairs.map(pair => pair.page) : set.notes.map(notePage)

/** Pages a run covers for sure, and pages it covers only where nothing else does. */
export function coverage(set: PaperSet): { strong: Set<number>; weak: Set<number> } {
  // A run ends `ready` with unread pages only as an empty comparison: "nothing found" holds for the pages it read.
  const complete = set.state === 'writing' || (set.state === 'ready' && asked(set).every(page => set.done.includes(page)))
  const strong = new Set(complete ? asked(set) : set.done)
  for (const page of itemPages(set)) if (page > 0) strong.add(page)
  return { strong, weak: complete ? new Set() : new Set(asked(set).filter(page => !strong.has(page))) }
}

const newer = (a: PaperSet, b: PaperSet) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Whether a run takes part under a choice; the original page shows none. */
export const included = (set: PaperSet, choice: Choice) => !choice.off && !choice.hidden.has(set.id) && (choice.solo === undefined || choice.solo === set.id)

/** 只看这组 of a run that is gone shows every run again; otherwise the page would stay empty without a reason. */
export const present = (choice: Choice, sets: readonly PaperSet[]): Choice =>
  choice.solo === undefined || sets.some(set => set.id === choice.solo) ? choice : { ...choice, solo: undefined }

export function visible(all: readonly PaperSet[], kind: Kind, choice: Choice): Visible {
  const sets = all.filter(set => set.kind === kind && included(set, choice)).sort((a, b) => newer(b, a))
  const owner = new Map<number, PaperSet>(), weak = new Map<number, PaperSet>()
  for (const set of sets) {
    const cover = coverage(set)
    for (const page of cover.strong) if (!owner.has(page)) owner.set(page, set)
    for (const page of cover.weak) if (!weak.has(page)) weak.set(page, set)
  }
  for (const [page, set] of weak) if (!owner.has(page)) owner.set(page, set)
  const newest = sets[0]
  // A mark without a page part cannot be placed by page; only the newest run keeps such marks.
  const notes = sets.flatMap(set => set.notes.filter(note => { const page = notePage(note); return page > 0 ? owner.get(page) === set : set === newest }))
  const pairs = sets.flatMap(set => set.pairs.filter(pair => owner.get(pair.page) === set))
  const pending = new Map<number, 'waiting' | 'skipped'>()
  for (const [page, set] of owner) if (!set.done.includes(page)) pending.set(page, set.state === 'writing' ? 'waiting' : 'skipped')
  return { sets, newest, owner, notes, pairs, pages: byPage(notes), pairPages: pairsByPage(pairs), pending }
}

/** How a run stands in the list under a choice and what that choice shows. */
export function runState(set: PaperSet, choice: Choice, view: Visible): RunState {
  if (!included(set, choice)) return 'hidden'
  for (const owner of view.owner.values()) if (owner.id === set.id) return 'shown'
  return 'covered'
}
