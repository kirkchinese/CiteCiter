import type { Anchor, FlowBook, Span, Unit } from '@citeciter/reader'
import type { ReaderT } from './locale.ts'

/** Snippets use original UTF-16 offsets, so folded matches still mark the source glyphs. */
export function snippetParts({ text, match, snippet }: { text: string; match: Span; snippet: Span }) {
  const first = Math.max(0, match.start - snippet.start)
  const last = Math.min(text.length, match.end - snippet.start)
  const start = Math.max(0, first - 36), end = Math.min(text.length, last + 36)
  let before = text.slice(start, first), after = text.slice(last, end)
  if (start || snippet.start) before = before.replace(/^[\p{Script=Latin}\p{N}_]+\b/u, '').replace(/^[\s\p{P}\d]+/u, '')
  if (end < text.length) after = after.replace(/\b[\p{Script=Latin}\p{N}_]+$/u, '')
  const clean = (value: string) => value.replace(/\s+/gu, ' ')
  return { before: clean(before).trimStart(), match: text.slice(first, last), after: clean(after).trimEnd() }
}

export function unitLabel(t: ReaderT, flow: FlowBook | undefined, unit: Unit, line?: number) {
  if (typeof unit === 'number') return t('pageNumber', { n: unit })
  const index = flow?.index(unit) ?? -1
  return index >= 0 ? t('blockNumber', { n: index + 1 }) : t('lineNumber', { n: line ?? 1 })
}

export function selectionLabel(t: ReaderT, flow: FlowBook | undefined, anchor: Anchor) {
  return [...new Set(anchor.parts.map(p => p.kind === 'page' ? unitLabel(t, flow, p.page) : unitLabel(t, flow, p.unit, p.line)))].join(', ')
}

export function lastRead(t: ReaderT, at: number, now: number) {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return t('readNow')
  if (minutes < 60) return t('readMinutes', { n: minutes })
  if (minutes < 1440) return t('readHours', { n: Math.floor(minutes / 60) })
  return t('readDays', { n: Math.floor(minutes / 1440) })
}
