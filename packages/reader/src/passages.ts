import { anchor, pagePart } from './anchor.ts'
import type { Box, Edition, PageShard, Span } from './model.ts'
import { normalize } from './text.ts'

export interface PageLine extends Span { number: number; text: string; box: Box }

function union(rows: PageLine[]): Box {
  const box: Box = [1, 1, 0, 0]
  for (const { box: [l, t, r, b] } of rows) {
    box[0] = Math.min(box[0], l); box[1] = Math.min(box[1], t)
    box[2] = Math.max(box[2], r); box[3] = Math.max(box[3], b)
  }
  return box
}

/** Group consecutive source runs, then order the resulting lines. Never permute source offsets or
 * join two columns on the same baseline. A full-width title/caption bounds its own column band. */
export function pageLayout(page: PageShard): { lines: PageLine[]; columns: Box[] } {
  if (page.quality === 'no-text' || page.quality === 'failed') return { lines: [], columns: [] }
  const rows: PageLine[] = []
  for (const run of page.runs) {
    const { start, end, box } = run
    if (!page.text.slice(start, end).trim()) continue
    const last = rows.at(-1), prev = last?.box
    // A radical or a superscript may sit almost a full line above its neighbours. If PDF.js
    // reports no EOL and advances straight to the next glyph, keep that inline source order.
    const adjacent = prev && box[0] >= prev[2] - .002 && box[0] - prev[2] < .009
    if (last && prev && Math.min(prev[3], box[3]) - Math.max(prev[1], box[1]) >=
        Math.min(prev[3] - prev[1], box[3] - box[1]) * (adjacent ? .05 : .4) && Math.max(box[0] - prev[2], prev[0] - box[2]) < .025 &&
        !/[^\t ]/u.test(page.text.slice(last.end, start))) {
      last.end = end
      last.box = [Math.min(prev[0], box[0]), Math.min(prev[1], box[1]), Math.max(prev[2], box[2]), Math.max(prev[3], box[3])]
    } else rows.push({ number: 0, start, end, text: '', box })
  }
  for (const row of rows) row.text = page.text.slice(row.start, row.end)
  rows.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])
  const ordered: PageLine[] = [], band: PageLine[] = [], columns: Box[] = [], full: PageLine[] = []
  const left = (line: PageLine) => line.box[0] < .48
  function flushFull() {
    if (full.length) { columns.push(union(full)); ordered.push(...full); full.length = 0 }
  }
  function flush() {
    const long = band.filter(r => r.box[2] - r.box[0] > .17)
    const n = long.filter(left).length
    if (n >= 3 && long.length - n >= 3) {
      flushFull()
      const l = band.filter(left), r = band.filter(line => !left(line))
      columns.push(union(l), union(r)); ordered.push(...l, ...r)
    } else full.push(...band)
    band.length = 0
  }
  for (const row of rows) {
    if (row.box[0] < .45 && row.box[2] > .55) { flush(); full.push(row) }
    else band.push(row)
  }
  flush(); flushFull()
  ordered.forEach((r, i) => { r.number = i + 1 })
  return { lines: ordered, columns }
}

export function pageLines(page: PageShard): PageLine[] {
  return pageLayout(page).lines
}

/** Reversible case/ligature and line-break folding, with whitespace-free matching for CJK and math. */
function project(text: string) {
  const norm = normalize(text), offsets: number[] = []
  // A line ending in "English-" can be a soft wrap or a hard compound. Ignore only
  // between-letter hyphens on both sides, also at a line's end; never drop numeric minus signs or ranges.
  // Curly and straight quotation marks are one sign, and some PDFs write a double one as two single ones.
  const ignored = /\s|(?<=\p{Script=Latin})[-‐](?=\s*\p{Script=Latin})|(?<=‘)‘|(?<=’)’|(?<=`)`/gu
  const compact = norm.text.replace(ignored, '').replace(/[‘’‛“”„‟"`´]/gu, "'")
  let i = 0
  for (const token of norm.text.matchAll(ignored)) {
    while (i < token.index) offsets.push(i++)
    i += token[0].length
  }
  while (i < norm.text.length) offsets.push(i++)
  return { compact, raw: (a: number, b: number) => norm.raw(offsets[a]!, offsets[b - 1]! + 1) }
}

/** Require a unique quote in the named inclusive physical lines. Reordered columns may give several
 * source parts; never cite the unselected column in between them. No model-supplied geometry. */
export function locatePassage(edition: Edition, page: PageShard, rows: readonly PageLine[], lines: readonly number[], quote: string) {
  const first = lines[0], last = lines.at(-1)
  if (!first || !last || lines.some((n, i) => !Number.isSafeInteger(n) || n < 1 || n > rows.length ||
      (i > 0 && (n < lines[i - 1]! || (lines.length > 2 && n !== lines[i - 1]! + 1)))) || last - first >= 32)
    throw new RangeError('Invalid line range')
  const selected = rows.slice(first - 1, last)
  const projection = project(selected.map(row => row.text).join('\n'))
  const needle = project(quote).compact
  const at = projection.compact.indexOf(needle)
  if (!needle || at < 0) throw new Error('Quote not found in these lines')
  if (projection.compact.indexOf(needle, at + 1) >= 0) throw new Error('Ambiguous quote; include more text')
  const raw = projection.raw(at, at + needle.length)
  let base = 0
  const pieces: Span[] = []
  for (const line of selected) {
    const start = line.start + Math.max(0, raw.start - base), end = Math.min(line.end, line.start + raw.end - base)
    if (start < end) pieces.push({ start, end })
    base += line.text.length + 1
  }
  pieces.sort((a, b) => a.start - b.start)
  const spans: Span[] = []
  for (const s of pieces) {
    const prev = spans.at(-1)
    if (prev && !page.text.slice(prev.end, s.start).trim()) prev.end = s.end
    else spans.push(s)
  }
  let estimated = false, unreliable = false
  for (const run of page.runs) for (const span of spans) {
    if (run.start >= span.end || run.end <= span.start) continue
    if (run.unreliable) unreliable = true
    if (!run.advances && (run.start < span.start || run.end > span.end)) estimated = true
  }
  const value = anchor(edition, spans.map(span => pagePart(page, span)))
  return { anchor: value, estimated, unreliable }
}
