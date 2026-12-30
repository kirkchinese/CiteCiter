/**
 * Which runs of a document the user put away or shows alone, kept in this browser: without it every put-away run is back
 * the next time the document opens. 原文 is not kept; a document opens with its marks.
 */
import type { PaperSet } from '../../../shared/paper.ts'
import { ALL, type Choice } from './visible.ts'

const KEY = 'citeciter.reader.runs'
/** Documents remembered, newest last, and runs per kind and document. */
export const KEPT_DOCUMENTS = 60
const KEPT_RUNS = 50

export type Choices = Record<PaperSet['kind'], Choice>
type Store = Pick<Storage, 'getItem' | 'setItem'> | undefined
type Row = [documentId: string, kept: Partial<Record<PaperSet['kind'], { hidden?: unknown; solo?: unknown }>>]

function storage(): Store {
  try { return window.localStorage } catch (_blocked: unknown) { return undefined }
}

function rows(store: Store): Row[] {
  try {
    const value: unknown = JSON.parse(store?.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((row): row is Row => typeof row?.[0] === 'string' && typeof row[1] === 'object' && row[1] !== null) : []
  } catch (_corrupt: unknown) { return [] }
}

function choice(kept: { hidden?: unknown; solo?: unknown } | undefined): Choice {
  if (!kept) return ALL
  const hidden = Array.isArray(kept.hidden) ? kept.hidden.filter((id): id is string => typeof id === 'string') : []
  return { hidden: new Set(hidden), solo: typeof kept.solo === 'string' ? kept.solo : undefined, off: false }
}

/** The kept choices of a document; everything shown where none were kept. */
export function readChoices(documentId: string, store: Store = storage()): Choices {
  const kept = rows(store).find(row => row[0] === documentId)?.[1]
  return { notes: choice(kept?.notes), code: choice(kept?.code) }
}

/** Keep a document's choices; a document that shows everything needs no row. */
export function writeChoices(documentId: string, choices: Choices, store: Store = storage()): void {
  const kept = rows(store).filter(row => row[0] !== documentId)
  const row = ({ hidden, solo }: Choice) => ({ hidden: [...hidden].slice(-KEPT_RUNS), ...(solo && { solo }) })
  if ([choices.notes, choices.code].some(item => item.hidden.size || item.solo)) kept.push([documentId, { notes: row(choices.notes), code: row(choices.code) }])
  try { store?.setItem(KEY, JSON.stringify(kept.slice(-KEPT_DOCUMENTS))) } catch (_quota: unknown) { /* QuotaExceededError: the choice lasts until the tab closes. */ }
}
