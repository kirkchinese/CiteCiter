/** What the paper panels say about pages, tokens and finished runs; pure, so tests can read the sentences. */
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'

/** An estimate shows two significant digits; more would claim a precision it does not have. */
export function roundTokens(n: number): number {
  if (n < 100) return n
  const step = 10 ** (Math.floor(Math.log10(n)) - 1)
  return Math.round(n / step) * step
}

/** Tokens the way people read them: `1.9 万` and `6 万` in Chinese, `19,000` in English. */
export function tokenCount(t: ReaderT, n: number): string {
  const rounded = roundTokens(n)
  if (t('language') === 'en') return rounded.toLocaleString('en')
  return rounded >= 10_000 ? `${Number((rounded / 10_000).toPrecision(2))} 万` : String(rounded)
}

/**
 * The sentence of both start panels: which model reads which pages, and for a comparison in which folder, so the user
 * sees that a start calls the model.
 */
export function planLine(t: ReaderT, model: string, pages: string, folder?: string): string {
  return folder === undefined ? t('planNotes', { model, pages }) : t('planCode', { model, pages, folder })
}

/** `第 3–5 页`, or for picked passages the pages themselves: `第 2、5–7 页`. */
export function pagesLabel(t: ReaderT, set: Pick<PaperSet, 'pages' | 'selectedPages'>): string {
  const list = set.selectedPages
  if (!list?.length) return set.pages[0] === set.pages[1] ? t('pageOne', { n: set.pages[0] }) : t('pageRange', { a: set.pages[0], b: set.pages[1] })
  const sorted = [...new Set(list)].sort((a, b) => a - b), spans: string[] = []
  if (sorted.length === 1) return t('pageOne', { n: sorted[0]! })
  for (let i = 0; i < sorted.length; i++) {
    let j = i
    while (sorted[j + 1] === sorted[j]! + 1) j++
    spans.push(i === j ? String(sorted[i]) : `${sorted[i]}–${sorted[j]}`)
    i = j
  }
  return t('pageList', { list: spans.join(t('language') === 'en' ? ', ' : '、') })
}

/** The delete confirmation of one set; the conversation it came from stays. */
export function deleteWords(set: PaperSet) {
  const kind = set.kind === 'code' ? 'Code' : 'Notes'
  const empty = (set.kind === 'code' ? set.pairs.length : set.notes.length) ? '' : 'Empty'
  return `groupDelete${kind}${empty}` as const
}

/** The next step a finished run offers: a smaller or other range, another folder, or the same again. */
export type Next = 'outcome_smaller' | 'outcome_otherRange' | 'outcome_otherFolder' | 'outcome_again'
export interface Explained { text: string[]; next: Next; searched?: readonly string[] | undefined }

/**
 * Why a run ended the way it did, or `undefined` when its results speak for themselves: stopped at the usage limit,
 * no file the model asked for could be read, nothing it sent passed the check, or a normal end with nothing found.
 */
export function explain(t: ReaderT, set: PaperSet): Explained | undefined {
  const code = set.kind === 'code'
  const empty = code ? !set.pairs.length : !set.notes.length
  if (set.state === 'stopped' && set.reason === 'budget') return { next: 'outcome_smaller', text: [
    set.limit ? t('outcome_budget', { limit: tokenCount(t, set.limit) }) : t('outcome_budgetAny'), t(code ? 'keptPairs' : 'keptNotes')] }
  // The model's own word on the folder decides the next step: most passages had no counterpart there.
  if (code && set.remark && set.state !== 'writing') return { next: 'outcome_otherFolder', text: [t('remark', { text: set.remark })], searched: set.searched }
  if (!empty) return undefined
  if (set.state === 'failed' && set.reason === 'files') return { next: 'outcome_otherFolder',
    text: [t('outcome_files'), ...set.folder ? [t('outcome_folder', { folder: set.folder })] : []] }
  if (set.state === 'failed' && set.reason === 'refused') return { next: 'outcome_again', text: [t(code ? 'outcome_refusedPairs' : 'outcome_refusedNotes')] }
  if (set.state !== 'ready') return undefined
  return code ? { next: 'outcome_otherFolder', text: [t('outcome_noPairs')], searched: set.searched }
    : { next: 'outcome_otherRange', text: [t('outcome_noMarks')] }
}
