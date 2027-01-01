import { randomUUID } from 'node:crypto'
import { locatePassage, pageLines, validateAnchor, type Edition, type PageLine, type PageShard } from '@citeciter/reader'
import { z } from 'zod'
import { NOTE_KINDS, type PaperNote, type PaperRecord } from '../../shared/paper.ts'
import { sentenceAnchor } from './sentences.ts'

/** The paper Topics of older releases were created for at most this many pages; their records are still checked against it. */
export const MAX_RUN_PAGES = 40
/**
 * Characters of one page result. DSH shows 12 500 tokens of a result and cuts the middle out of a longer one; the
 * picture of the page and, on the first page of a turn, the guide count into the same result.
 */
export const PAGE_CHARS = 36_000
export const pageNumber = z.int().positive()
export const passage = z.strictObject({ lines: z.array(pageNumber).min(1).max(32), quote: z.string().trim().min(1).max(1200) })
const note = passage.extend({ kind: z.enum(NOTE_KINDS), title: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(1200), weight: z.union([z.literal(1), z.literal(2), z.literal(3)]) })
/** Stray fields beside these are ignored: nothing of them is shown, and refusing the call for one cost a whole step. */
export const noteCall = z.object({ page: pageNumber, none: z.boolean().optional(), notes: z.array(z.unknown()).max(8).optional() })
  .refine(args => args.none ? !args.notes?.length : !!args.notes?.length)

/** What is wrong with a refused call or item, so the model corrects that field: `code.0.marks.1.line: expected number`. */
export function problems(error: z.ZodError): string {
  const shown = error.issues.slice(0, 3).map(({ path, message }) => [path.join('.'), message.replace(/^Invalid input: /u, '')].filter(Boolean).join(': ')).join('; ').slice(0, 600)
  return error.issues.length > 3 ? `${shown}; and ${error.issues.length - 3} more problems, shown once these are fixed` : shown
}

export function within(record: Pick<PaperRecord, 'pages' | 'selectedPages'>, page: number) {
  return Number.isSafeInteger(page) && page >= record.pages[0] && page <= record.pages[1] &&
    (!record.selectedPages || record.selectedPages.includes(page))
}

export function pageNumbers(record: Pick<PaperRecord, 'pages' | 'selectedPages'>) {
  return record.selectedPages?.filter(n => within(record, n)) ??
    Array.from({ length: record.pages[1] - record.pages[0] + 1 }, (_, i) => record.pages[0] + i)
}

export function validRange(edition: Edition, [first, last]: [number, number]) {
  return edition.format === 'pdf' && !!edition.pageCount && Number.isSafeInteger(first) && Number.isSafeInteger(last) &&
    first > 0 && last >= first && last <= edition.pageCount
}

/**
 * Only the complete lines actually returned are citable, including on a page with hostile control characters. A page
 * longer than one result has a broken text layer as a rule; its later lines are named, not shown.
 */
export function pageBody(page: PageShard) {
  const visible: PageLine[] = []
  let size = 0
  const all = pageLines(page)
  const numbered: string[] = []
  for (const line of all) {
    const text = `${line.number}: ${line.text}`
    size += JSON.stringify(text).length + 1
    if (size > PAGE_CHARS - 1024) break
    visible.push(line); numbered.push(text)
  }
  return { visible, body: { page: page.page, quality: page.quality, lines: numbered,
    ...(page.runs.some(r => r.unreliable) && { warning: 'Unreliable glyphs. Check signs, numbers and formulas against the page image.' }),
    ...(visible.length < all.length && { notShown: `Lines ${all[visible.length]!.number}–${all.at(-1)!.number} hold more text than one result and cannot be shown or marked; ` +
      'mark from the lines above and the picture, and tell the user that the rest of this page could not be read as text.' }) } }
}

/** A page with its numbered lines, as `paper_page` shows it. */
export interface Lined { page: PageShard; rows: PageLine[] }
/** The neighbouring page of a submitted one, for a quote that stands there. */
export type Neighbour = (page: number) => Promise<Lined | undefined>

/** Every distinct place of a quote on a page, found in overlapping windows of 32 lines; `many` when one window holds it twice. */
function occurrences(edition: Edition, { page, rows }: Lined, quote: string) {
  const found = new Map<number, ReturnType<typeof locatePassage>>()
  let many = false
  for (let first = 1; first <= rows.length; first += 16) {
    try {
      const located = locatePassage(edition, page, rows, [first, Math.min(rows.length, first + 31)], quote)
      const at = located.anchor.parts[0]
      found.set(at?.kind === 'page' ? at.quote?.start ?? -1 : -1, located)
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Ambiguous')) many = true
    }
  }
  return { places: [...found.values()], many: many || found.size > 1 }
}
const lineNumbers = (rows: PageLine[], lines: number[]) => {
  const [first, last] = [lines[0]!, lines.at(-1)!]
  return rows.slice(Math.max(0, first - 1), Math.min(rows.length, last))
}

/**
 * Where a quote stands: in the named lines, else once anywhere on the page, else once on a neighbouring page. A quote
 * found nowhere or more than once is refused with the reason and the real text of the named lines, so that one
 * correction is enough.
 */
export async function placePassage(edition: Edition, here: Lined, lines: number[], quote: string, neighbour?: Neighbour):
  Promise<Lined & { located: ReturnType<typeof locatePassage> }> {
  try { return { ...here, located: locatePassage(edition, here.page, here.rows, lines, quote) } }
  catch (_notInTheseLines) { /* Searched on the whole page and its neighbours below. */ }
  const onPage = occurrences(edition, here, quote)
  if (onPage.many) throw new Error(`Ambiguous quote: it stands more than once on page ${here.page.page}. Quote more text, or name the exact lines.`)
  if (onPage.places[0]) return { ...here, located: onPage.places[0] }
  for (const page of [here.page.page - 1, here.page.page + 1]) {
    const other = page >= 1 ? await neighbour?.(page) : undefined
    if (!other) continue
    const there = occurrences(edition, other, quote)
    if (!there.many && there.places[0]) return { ...other, located: there.places[0] }
  }
  const named = lineNumbers(here.rows, lines).map(row => `${row.number}: ${row.text}`).join('\n')
  const shown = named.length > 3000 ? `${named.slice(0, 3000).replace(/[\uD800-\uDBFF]$/u, '')}\n… (more lines: name fewer)` : named
  throw new Error(`Quote not found: not in lines ${lines[0]}–${lines.at(-1)} (page ${here.page.page} has ${here.rows.length} lines), nor elsewhere on this page or its neighbours. ` +
    (shown ? `Those lines read:\n${shown}` : 'Copy the quote verbatim from the numbered lines.'))
}

const quantities = (s: string) => s.normalize('NFKC').replaceAll('−', '-').match(/[<>≤≥=±]?\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?%?/gu)?.map(x => x.trim()) ?? []

function verifyNumbers(title: string, text: string, rows: PageLine[], picture: boolean) {
  const evidence = quantities(rows.map(row => row.text).join(' '))
  const stated = quantities(`${title} ${text}`)
  return stated.some(value => !picture || !evidence.includes(value)) ||
    (!picture && /[−<>=≤≥√±∑×÷]|\\(?:frac|sqrt|sum)\b/u.test(`${title} ${text}`))
}

/** Do not let a bad note discard its siblings. Every accepted character comes from Host text. */
export async function checkNotes(edition: Edition, page: PageShard, rows: PageLine[], picture: boolean, raw: unknown[], neighbour?: Neighbour) {
  const notes: PaperNote[] = [], refused: { index: number; reason: string }[] = []
  for (const [index, item] of raw.entries()) {
    const parsed = note.safeParse(item)
    if (!parsed.success) { refused.push({ index, reason: `Invalid note fields: ${problems(parsed.error)}` }); continue }
    const { lines, quote, kind, title, text, weight } = parsed.data
    try {
      const found = await placePassage(edition, { page, rows }, lines, quote, neighbour)
      const { located } = found
      const original = await validateAnchor(located.anchor, edition, () => found.page)
      const anchor = await sentenceAnchor(edition, found.page, found.rows, original)
      const included = found.rows.filter(row => anchor.parts.some(p => p.quote && p.quote.start < row.end && p.quote.end > row.start))
      const verify = located.unreliable || found.page.runs.some(run => run.unreliable && anchor.parts.some(p =>
        p.quote && run.start < p.quote.end && run.end > p.quote.start)) || verifyNumbers(title, text, included, picture && found.page === page)
      notes.push({ id: randomUUID(), kind, title, text, weight,
        place: { anchor, certainty: located.estimated ? 'estimated' : 'text' }, ...(verify && { verify: true }) })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      refused.push({ index, reason: message.slice(0, 3600) || 'This passage could not be placed on the page.' })
    }
  }
  return { notes, refused }
}
