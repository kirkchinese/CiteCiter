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

/** The estimate line of both start panels: the expected use and, when the Host sends it, where the run stops by itself. */
export function tokenLine(t: ReaderT, estimate: { tokens: number; limit?: number | undefined }, kind: PaperSet['kind']): string {
  const n = tokenCount(t, estimate.tokens)
  return estimate.limit ? t(kind === 'code' ? 'tokensLimitCode' : 'tokensLimit', { n, limit: tokenCount(t, estimate.limit) }) : t('tokens', { n })
}

/** `第 3–5 页`, or for picked passages the pages themselves: `第 2、5–7 页`. */
export function pagesLabel(t: ReaderT, set: Pick<PaperSet, 'pages' | 'selectedPages'>): string {
  const list = set.selectedPages
  if (!list?.length) return set.pages[0] === set.pages[1] ? t('pageOne', { n: set.pages[0] }) : t('pageRange', { a: set.pages[0], b: set.pages[1] })
  const sorted = [...new Set(list)].sort((a, b) => a - b), spans: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    let j = i
    while (sorted[j + 1] === sorted[j]! + 1) j++
    spans.push(i === j ? String(sorted[i]) : `${sorted[i]}–${sorted[j]}`)
    i = j
  }
  return t('pageList', { list: spans.join(t('language') === 'en' ? ', ' : '、') })
}

/** The next step a finished run offers: a smaller or other range, or another folder. */
export type Next = 'outcome_smaller' | 'outcome_otherRange' | 'outcome_otherFolder'
export interface Explained { text: string[]; next: Next; searched?: readonly string[] | undefined }

/**
 * Why a run ended the way it did, or `undefined` when its results speak for themselves: stopped at the usage limit,
 * no file the model asked for could be read, or a normal end with nothing found.
 */
export function explain(t: ReaderT, set: PaperSet): Explained | undefined {
  const code = set.kind === 'code'
  const empty = code ? !set.pairs.length : !set.notes.length
  if (set.state === 'stopped' && set.reason === 'budget') return { next: 'outcome_smaller', text: [
    set.limit ? t('outcome_budget', { limit: tokenCount(t, set.limit) }) : t('outcome_budgetAny'), t(code ? 'keptPairs' : 'keptNotes')] }
  if (!empty) return undefined
  if (set.state === 'failed' && set.reason === 'files') return { next: 'outcome_otherFolder',
    text: [t('outcome_files'), ...set.folder ? [t('outcome_folder', { folder: set.folder })] : []] }
  if (set.state !== 'ready') return undefined
  return code ? { next: 'outcome_otherFolder', text: [t('outcome_noPairs')], searched: set.searched }
    : { next: 'outcome_otherRange', text: [t('outcome_noMarks')] }
}
