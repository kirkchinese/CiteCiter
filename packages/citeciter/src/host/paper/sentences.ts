import { anchor, pagePart, validateAnchor, type Anchor, type Edition, type PageLine, type PageShard } from '@citeciter/reader'

const heading = /^(?:\d+(?:\.\d+)*\.?\s+(?:[A-Z]|\p{Script=Han})|(?:abstract|introduction|references|conclusion|methods|discussion|results|acknowledgments|reminder|example|exercise|summary)\s*[\d.]*$|第[\d一二三四五六七八九十]+[节章篇])/iu
const caption = /^(?:(?:fig(?:ure)?|tab(?:le)?)\.?\s*\d+|[图表]\s*\d+|note\.|doi:|[•▪])/iu
const capital = /^["“‘'(\[]*\s*[\p{Lu}\d\p{Script=Han}]/u
const abbr = /\b(?:figs?|eqs?|refs?|sec|ch|vol|no|dr|prof|mr|mrs|ms|st|etc|vs|cf|e\.g|i\.e|et\s+al)\.$/iu
const complete = /[.!?。！？;；:：]["'”’）)\]」』]*$/u
const tableCells = /(?:^|\s)(?:[-−+]?\d*\.\d+\**|[−–-])(?:\s+(?:[-−+]?\d*\.\d+\**|[−–-])){2,}(?:\s|$)/u

function abbreviation(text: string) {
  return abbr.test(text) || /\b\p{Lu}\.$/u.test(text)
}

/** A formula embedded in a paragraph may have its own tiny PDF.js baseline. Group adjacent
 * inline boxes only to test geometry. Text and offsets always come from the original shard. */
function physicalLines(visible: PageLine[], page: PageShard) {
  const lines: PageLine[] = []
  for (const row of [...visible].sort((a, b) => a.start - b.start)) {
    const prev = lines.at(-1)
    if (prev && row.start - prev.end <= 2 && !page.text.slice(prev.end, row.start).trim()) {
      const [l, t, r, b] = prev.box, [x, y, right, bottom] = row.box
      const height = Math.min(b - t, bottom - y), gap = x - r
      // An inline fraction can be an image. Its empty horizontal advance is not another
      // column; do not manufacture a character for it or cross a possible centre gutter.
      const inlineGap = prev.text.trimEnd().endsWith('=') && (r < .4 || r > .6) ? .045 : .025
      if (Math.abs(bottom - b) < height * .55 && gap >= -.015 && gap < inlineGap && !caption.test(row.text)) {
        prev.end = row.end
        prev.text = page.text.slice(prev.start, row.end)
        prev.box = [l, Math.min(t, y), right, Math.max(b, bottom)]
        continue
      }
    }
    lines.push({ ...row })
  }
  return lines
}

/** Do not extend an anchor from one visual column, paragraph or table cell into the next.
 * Character windows below are slices of the original shard, not a second text projection. */
function continuous(a: PageLine, b: PageLine, page: PageShard) {
  const separator = page.text.slice(a.end, b.start)
  if (a.end > b.start || separator.length > 4 || separator.trim() || /\n\s*\n/u.test(separator)) return false
  const [l, t, r, y] = a.box, [x, top, right, bottom] = b.box
  const h = Math.min(y - t, bottom - top)
  if (h <= 0 || heading.test(a.text) || heading.test(b.text) || caption.test(b.text)) return false
  if (tableCells.test(a.text) || tableCells.test(b.text)) return false
  if (top < t || bottom <= y || top - y > h * .58 || Math.abs(l - x) > .034 || right < l || r < x) return false
  if (x > l + .009 && !/^\s*[•▪（]/u.test(a.text)) return false
  if (capital.test(b.text) && r - l < .72 * (right - x) && !complete.test(a.text)) return false
  if (r - l < .16 || (y - t) / (bottom - top) > 2.25 || (bottom - top) / (y - t) > 2.25) return false
  if (/^(?:[\d.,±−\-+*%\s]+|\w+\s*=\s*(?:torch\.|.*\.(?:sum|mean)\().*)$/u.test(a.text)) return false
  return true
}

/** Only certain terminals. A punctuation glyph inside a decimal, abbreviation, or bracketed
 * formula is not a sentence break. Include any final quotes in the original coordinates. */
function terminals(s: string) {
  const ends: number[] = []
  let depth = 0
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!
    if ('([（【'.includes(ch)) depth++
    if (')]）】'.includes(ch)) depth = Math.max(0, depth - 1)
    if (depth || !'.!?。！？；;:：'.includes(ch)) continue
    if (ch === '.') {
      const before = s.slice(Math.max(0, i - 18), i + 1)
      if (/[.\d]/u.test(s[i + 1] ?? '') || s[i - 1] === '.' || abbreviation(before)) continue
    }
    if ((ch === ':' || ch === '：') && s.slice(i + 1).trim()) continue
    let end = i + 1
    while (end < s.length && /["'”’」』]/u.test(s[end]!)) end++
    if (/[.!?;:]/u.test(ch) && end < s.length && !/\s/u.test(s[end]!)) continue
    ends.push(end)
  }
  return ends
}

/** A quote has already passed exact matching. A failed extension must fall back to that same
 * checked quote, never turn a previously accepted note into a refusal. */
export async function sentenceAnchor(edition: Edition, page: PageShard, visible: PageLine[], original: Anchor, trimTail = true) {
  const part = original.parts[0], q = part?.quote
  if (!q || original.parts.length !== 1 || part.kind !== 'page' || part.page !== page.page) return original
  const closed = complete.test(q.exact.trim()) && !abbreviation(q.exact.trim()) &&
    !(q.exact.endsWith('.') && /[.\d]/u.test(page.text[q.end] ?? ''))
  // A digit or a Chinese character may open a sentence or sit inside one; only the text before it can tell.
  if (closed && capital.test(q.exact) && !/^[\d\p{Script=Han}]/u.test(q.exact)) return original
  const rows = physicalLines(visible, page)
  let first = rows.findIndex(row => row.start <= q.start && q.start < row.end)
  let last = rows.findIndex(row => row.start < q.end && q.end <= row.end)
  if (first < 0 || last < first) return original
  while (first > 0 && q.start - rows[first]!.start < 420 && continuous(rows[first - 1]!, rows[first]!, page)) first--
  while (last + 1 < rows.length && rows[last]!.end - q.end < 420 && continuous(rows[last]!, rows[last + 1]!, page)) last++
  const base = rows[first]!.start, s = page.text.slice(base, rows[last]!.end)
  const a = q.start - base, b = q.end - base
  const limit = /\p{Script=Han}/u.test(q.exact) ? 160 : 420
  const fits = (start: number, end: number) => [...s.slice(start, end)].length <= limit
  if (!fits(a, b)) return original
  const breaks = terminals(s)
  const next = (i: number) => i + (s.slice(i).match(/^\s*/u)?.[0].length ?? 0)
  const previous = next(breaks.findLast(end => end <= a) ?? (s.match(/^[•▪]\s*/u)?.[0].length ?? 0))
  const tail = closed ? b : breaks.find(end => end >= b)
  let start = a, end = b
  const firstEnd = breaks.find(e => e > a && e < b && next(e) < b)
  // A clipped final phrase followed by a new sentence is a common whole-line selection.
  // Never drop a complete sentence, a long primary argument or the only available clause.
  if (trimTail && firstEnd && firstEnd - a <= 60 && !capital.test(q.exact) && (a === 0 || a - previous >= firstEnd - a) &&
      capital.test(s.slice(next(firstEnd))) && tail !== undefined && fits(next(firstEnd), tail)) {
    start = next(firstEnd)
  } else if (previous < a && fits(previous, b) && (previous > 0 || capital.test(s) ||
      // A continuation at the very top of a column may start in lower case. Keep the visible
      // clause (e.g. the estimate preceding a t-statistic) without reaching back to another page.
      /^[a-z].*[,，]\s*$/u.test(s.slice(0, a).replace(/\s+/gu, ' ').trim()))) start = previous
  if (tail && fits(start, tail)) end = tail
  if (start === a && end === b) return original
  const span = { start: base + start, end: base + end }
  // A partial run without measured widths cannot produce a tighter evidence box.
  if (page.runs.some(r => !r.advances && ((start !== a && r.start < span.start && r.end > span.start) ||
    (end !== b && r.start < span.end && r.end > span.end)))) return original
  try {
    return await validateAnchor(anchor(edition, [pagePart(page, span)]), edition, () => page)
  } catch (_unrepresentable) { return original }
}
