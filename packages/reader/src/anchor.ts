import { AnchorSchema, MAX_BOXES, MAX_QUOTE, PDF_PROJECTION, PRIOR_PDF_PROJECTION, type Anchor, type Box, type Edition, type Fixed, type Flow, type FlowShard, type PageShard, type Rev, type Run, type Shard, type Span, type Unit } from './model.ts'
import { boundary, quote, textHash } from './text.ts'

export function sameRevision(a: Rev, b: Rev): boolean {
  return a.documentId === b.documentId && a.revision === b.revision && a.rendition === b.rendition
}

/** This upgrade changes a few single glyphs, never geometry or character offsets. */
export function canUpgradeSigns(value: Anchor, edition: Edition): boolean {
  return value.projectionId === PRIOR_PDF_PROJECTION && edition.projectionId === PDF_PROJECTION && edition.format === 'pdf'
}

export function anchor(edition: Edition, parts: Anchor['parts']): Anchor {
  const { documentId, revision, rendition, projectionId } = edition
  return AnchorSchema.parse({ documentId, revision, rendition, projectionId, parts })
}

export function overlaps(a: Box, b: Box): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
}

/** Preserve column gaps instead of merging everything on a common baseline. */
export function lineBoxes(boxes: Box[]): Box[] {
  const lines: Box[] = []
  for (const b of boxes) {
    const a = lines.at(-1)
    const h = b[3] - b[1]
    if (a && Math.abs(a[1] - b[1]) < h * 0.35 && Math.abs(a[3] - b[3]) < h * 0.35 &&
        b[0] - a[2] < 0.025 && a[0] - b[2] < 0.025) {
      a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1])
      a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3])
    } else lines.push([...b])
  }
  return lines
}

function covered(page: PageShard, span: Span): Run[] {
  return page.runs.filter(r => r.end > span.start && r.start < span.end && page.text.slice(r.start, r.end).trim())
}

/** An on-demand measured shard can clip a partial run. Plain index hits retain the run envelope. */
function measuredBox(run: Run, span: Span): Box {
  const a = run.advances
  if (!a) return run.box
  const [l, t, r, b] = run.box
  const start = span.start > run.start ? a[span.start - run.start - 1]! : 0
  const end = span.end < run.end ? a[span.end - run.start - 1]! : 1
  return start < end ? [l + (r - l) * start, t, l + (r - l) * end, b] : run.box
}

export function pagePart(page: PageShard, span: Span, boxes?: Box[], label?: string): Fixed {
  const runs = covered(page, span)
  return {
    kind: 'page', page: page.page, items: runs.map(r => r.item), quote: quote(page, span.start, span.end),
    boxes: lineBoxes(boxes ?? runs.map(r => measuredBox(r, span))), ...(label !== undefined && { label }),
  }
}

export function flowPart(shard: FlowShard, span: Span): Flow {
  const line = shard.line + (shard.text.slice(0, span.start).match(/\r\n?|\n/gu)?.length ?? 0)
  return { kind: 'flow', unit: shard.unit, line, quote: quote(shard, span.start, span.end),
    source: { absoluteStart: shard.absoluteStart + span.start, absoluteEnd: shard.absoluteStart + span.end } }
}

/**
 * The longest start of a span that fits into one anchor. A whole page may not: a dense two-column page has more lines
 * than an anchor holds boxes. Cite this part of a longer reading; an anchor of all of it would be refused.
 */
export function citable(shard: Shard, { start, end }: Span): Span {
  let last = Math.min(end, start + MAX_QUOTE)
  while (last < end && last > start + 1 && !boundary(shard.text, last)) last--
  if (!('page' in shard)) return { start, end: last }
  const runs = covered(shard, { start, end: last })
  const fits = (count: number) => lineBoxes(runs.slice(0, count).map(run => measuredBox(run, { start, end: last }))).length <= MAX_BOXES
  if (fits(runs.length)) return { start, end: last }
  let low = 1, high = runs.length
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (fits(middle)) low = middle
    else high = middle
  }
  return { start, end: Math.min(last, runs[low - 1]!.end) }
}

/** A continuous selection maps to a single source range per block, including intervening Markdown delimiters. */
export function flowSelection(block: FlowShard, leaves: Iterable<Span>): Flow | undefined {
  let start = block.text.length, end = 0
  for (const leaf of leaves) {
    if (leaf.start >= leaf.end) continue
    start = Math.min(start, leaf.start); end = Math.max(end, leaf.end)
  }
  if (start >= end) return
  const selected = block.text.slice(start, end)
  start += selected.length - selected.trimStart().length
  end -= selected.length - selected.trimEnd().length
  return start < end ? flowPart(block, { start, end }) : undefined
}

function wholePage([left, top, right, bottom]: Box) {
  return (right - left) * (bottom - top) >= 0.98
}

/** Lines a passage may have before it is compared with its page: painting all of a page this short hides nothing. */
const FEW_LINES = 8

/**
 * The boxes to paint for a cited place. A place that is most of its page gets none, because the jump already shows the
 * page and paint over all of its text marks nothing.
 * @param part - the cited part of one page.
 * @param length - characters of the page's text; `undefined` until the page has been read, when a long passage waits.
 */
export function litBoxes(part: Fixed, length: number | undefined): Box[] {
  if (!part.quote) return part.boxes.filter(box => !wholePage(box))
  return part.boxes.length > FEW_LINES && (length === undefined || part.quote.exact.length > length * 0.6) ? [] : part.boxes
}

/** A text rectangle is a highlight hint, never crop authority. Keep it within one run line plus font metric tolerance. */
function geometry(runs: Run[], boxes: Box[]): boolean {
  const lines = lineBoxes(runs.map(r => r.box))
  return runs.length > 0 && boxes.every(b => !wholePage(b) && lines.some(line => {
    const margin = Math.min(0.025, (line[3] - line[1]) * 0.6 + 0.003)
    return overlaps(line, b) && b[0] >= line[0] - margin && b[2] <= line[2] + margin &&
      b[1] >= line[1] - margin && b[3] <= line[3] + margin
  })) && runs.every(r => boxes.some(b => overlaps(b, r.box)))
}

/** Trusted lookup must be pinned to the edition. Authorization is the caller's responsibility. */
export type Lookup = (unit: Unit) => Shard | undefined | Promise<Shard | undefined>

async function resolve(lookup: Lookup, part: Fixed | Flow): Promise<Shard> {
  const unit = part.kind === 'page' ? part.page : part.unit
  const s = await lookup(unit)
  if (!s || ('page' in s ? s.page : s.unit) !== unit || textHash(s.text) !== s.textHash) throw new Error('Invalid shard')
  return s
}

/** Reject widened selections. Client labels and CFIs are untrusted; resolve display metadata from the edition. */
export async function validateAnchor(value: unknown, edition: Edition, lookup: Lookup, allowWholePage = false): Promise<Anchor> {
  const result = AnchorSchema.parse(value)
  const upgrade = canUpgradeSigns(result, edition)
  if (!sameRevision(result, edition) || (!upgrade && result.projectionId !== edition.projectionId)) throw new Error('Stale edition or projection')
  result.projectionId = edition.projectionId
  let priorPage = 0, priorEnd = 0
  const cache = new Map<Unit, Shard>()
  for (const p of result.parts) {
    if ((p.kind === 'page') !== (edition.layout === 'fixed')) throw new Error('Wrong layout')
    if (p.kind === 'page') {
      delete p.label
      if (p.page > (edition.pageCount ?? 0) || p.page < priorPage) throw new Error('Invalid page')
      if (priorPage !== p.page) priorEnd = 0
      priorPage = p.page
      if (!p.quote) {
        if ((!p.boxes.length || p.boxes.some(wholePage)) && !allowWholePage) throw new Error('Expected a selection')
        continue
      }
    } else delete p.cfi
    const unit = p.kind === 'page' ? p.page : p.unit
    const s = cache.get(unit) ?? await resolve(lookup, p)
    cache.set(unit, s)
    const q = p.quote!
    // Only the sign projection preserves all item IDs and offsets. Authenticate the entire old page,
    // selection and hidden context before upgrading a stored quote; never trust caller-supplied edits.
    let original = s
    if (upgrade && 'page' in s && s.runs.some(r => r.original)) {
      const chars = s.text.split('')
      for (const run of s.runs) if (run.original && run.end === run.start + 1) chars[run.start] = run.original
      const text = chars.join('')
      original = { ...s, text, textHash: textHash(text) }
    }
    const expected = quote(original, q.start, q.end)
    if (q.textHash !== original.textHash || q.exact !== expected.exact || q.prefix !== expected.prefix || q.suffix !== expected.suffix)
      throw new Error('Quote mismatch')
    if (upgrade && 'page' in s && p.kind === 'page') p.quote = quote(s, q.start, q.end)
    if (p.kind === 'page' && 'page' in s) {
      const items = covered(s, q)
      if (q.start < priorEnd || !geometry(items, p.boxes) || !p.items || p.items.length !== items.length ||
          items.some((r, i) => r.item !== p.items![i])) throw new Error('Run or geometry mismatch')
      priorEnd = q.end
    } else if (p.kind === 'flow' && 'unit' in s) {
      const expected = flowPart(s, q)
      if (p.source?.absoluteStart !== expected.source!.absoluteStart || p.source?.absoluteEnd !== expected.source!.absoluteEnd ||
          p.line !== expected.line || p.source!.absoluteStart < priorEnd) throw new Error('Source mismatch')
      priorEnd = p.source!.absoluteEnd
    } else throw new Error('Wrong shard')
  }
  return result
}

/** Relocate on the same rendition only. A changed book needs an explicit new user link. */
export async function reanchor(value: unknown, edition: Edition, lookup: Lookup, allowWholePage = false): Promise<Anchor | null> {
  const old = AnchorSchema.parse(value)
  if (!sameRevision(old, edition)) return null
  if (canUpgradeSigns(old, edition))
    return validateAnchor(old, edition, lookup, allowWholePage).catch((_invalid: unknown) => null)
  const parts: Anchor['parts'] = []
  for (const p of old.parts) {
    const q = p.quote
    if (!q) { parts.push(p); continue }
    const s = await resolve(lookup, p).catch((_missingShard: unknown) => null)
    if (!s) return null
    let found: Span | undefined, examined = 0
    for (let start = s.text.indexOf(q.exact); start >= 0; start = s.text.indexOf(q.exact, start + 1)) {
      if (++examined > 512) return null
      const end = start + q.exact.length
      if (start < q.prefix.length || !s.text.startsWith(q.prefix, start - q.prefix.length) || !s.text.startsWith(q.suffix, end)) continue
      if (p.kind === 'page' && 'page' in s && !geometry(covered(s, { start, end }), p.boxes)) continue
      if (found) return null
      found = { start, end }
    }
    if (!found) return null
    if ('page' in s && p.kind === 'page') parts.push(pagePart(s, found, p.boxes, p.label))
    else if ('unit' in s) parts.push(flowPart(s, found))
    else return null
  }
  return validateAnchor({ ...old, projectionId: edition.projectionId, parts }, edition, lookup, allowWholePage)
    .catch((_invalidRelocation: unknown) => null)
}
