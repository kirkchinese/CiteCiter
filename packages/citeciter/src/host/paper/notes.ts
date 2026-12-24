import { randomUUID } from 'node:crypto'
import { locatePassage, pageLines, validateAnchor, type Edition, type PageLine, type PageShard } from '@citeciter/reader'
import { z } from 'zod'
import { NOTE_KINDS, type PaperNote, type PaperRecord } from '../../shared/paper.ts'
import { sentenceAnchor } from './sentences.ts'

export const MAX_RUN_PAGES = 40
export const usageLimit = (estimate: number) => Math.max(60_000, 3 * estimate)
export const PAGE_BYTES = 24 * 1024
export const pageNumber = z.int().positive()
export const passage = z.strictObject({ lines: z.array(pageNumber).min(1).max(32), quote: z.string().trim().min(1).max(1200) })
const note = passage.extend({ kind: z.enum(NOTE_KINDS), title: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(1200), weight: z.union([z.literal(1), z.literal(2), z.literal(3)]) })
export const noteCall = z.strictObject({ page: pageNumber, none: z.boolean().optional(), notes: z.array(z.unknown()).max(8).optional() })
  .refine(args => args.none ? !args.notes?.length : !!args.notes?.length)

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
    first > 0 && last >= first && last <= edition.pageCount && last - first < MAX_RUN_PAGES
}

/** Only the complete lines actually returned are citable, including on a page with hostile control characters. */
export function pageBody(page: PageShard) {
  const visible: PageLine[] = []
  let bytes = 0
  const all = pageLines(page)
  const numbered: string[] = []
  for (const line of all) {
    const text = `${line.number}: ${line.text}`
    bytes += Buffer.byteLength(JSON.stringify(text)) + 1
    if (bytes > PAGE_BYTES - 512) break
    visible.push(line); numbered.push(text)
  }
  return { visible, body: { page: page.page, quality: page.quality, lines: numbered,
    ...(page.runs.some(r => r.unreliable) && { warning: 'Unreliable glyphs. Check signs, numbers and formulas against the page image.' }),
    ...(visible.length < all.length && { truncated: true }) } }
}

/** Token estimate includes all prior messages on each new model step, including cached input.
 * Three read calls per batch, then note calls pipelined with the next reads, then a closing sentence. */
export function estimateTokens(pages: readonly string[], visual: boolean, code?: { selections: number }) {
  if (!pages.length) return 0
  let history = 2650, total = 0, previous = 0, dense = 0, fragmented = 0
  for (let i = 0; i < pages.length; i += 3) {
    const batch = pages.slice(i, i + 3)
    const output = 34 * batch.length + 400 * previous
    total += history + output
    history += output + 55 * previous
    for (const text of batch) {
      const cjk = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0
      const tokens = Math.ceil((text.length - cjk) / 3.5 + cjk * .85)
      if (tokens > 1550) dense++
      const lines = text.split('\n')
      if (lines.length > 20 && lines.filter(line => /^\d+: .{0,8}$/u.test(line)).length > lines.length * .4) fragmented++
      history += tokens + 80 + (visual ? 1450 : 0)
    }
    previous = batch.length
  }
  // The final note batch and closing step both resend the context. In lab runs short or dense
  // papers also incurred one or more corrective steps, even when a repeated call was refused.
  const final = history + previous * 455
  // Dense multi-column pages needed about the same total budget even without images: missed
  // quotes and formula fragments cost an additional round over the accumulated text.
  const retry = Math.min(1, 4 / pages.length) + (visual ? 2.5 : 5) * dense / pages.length +
    (!visual && fragmented > pages.length / 2 ? 1 : 0)
  // Code spends its extra steps on workspace searches/reads, not a second set of paper
  // retries. Sixteen lab runs spent 19k to 81k tokens above the one-pass paper cost, 43k on average.
  const overhead = code ? 36_000 + 4_200 * Math.max(pages.length, code.selections) : final * retry
  const accumulated = total + history + previous * 400 + final + overhead + 50
  const longText = !visual && pages.length > 5 ? Math.min(.25, (pages.length - 5) * .025) : 0
  return Math.ceil(accumulated * (1 + longText) / 100) * 100
}

const quantities = (s: string) => s.normalize('NFKC').replaceAll('−', '-').match(/[<>≤≥=±]?\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?%?/gu)?.map(x => x.trim()) ?? []

function verifyNumbers(title: string, text: string, rows: PageLine[], picture: boolean) {
  const evidence = quantities(rows.map(row => row.text).join(' '))
  const stated = quantities(`${title} ${text}`)
  return stated.some(value => !picture || !evidence.includes(value)) ||
    (!picture && /[−<>=≤≥√±∑×÷]|\\(?:frac|sqrt|sum)\b/u.test(`${title} ${text}`))
}

/** Do not let a bad note discard its siblings. Every accepted character comes from Host text. */
export async function checkNotes(edition: Edition, page: PageShard, rows: PageLine[], picture: boolean, raw: unknown[]) {
  const notes: PaperNote[] = [], refused: { index: number; reason: string }[] = []
  for (const [index, item] of raw.entries()) {
    const parsed = note.safeParse(item)
    if (!parsed.success) { refused.push({ index, reason: 'Invalid note fields' }); continue }
    const { lines, quote, kind, title, text, weight } = parsed.data
    try {
      const located = locatePassage(edition, page, rows, lines, quote)
      const original = await validateAnchor(located.anchor, edition, () => page)
      const anchor = await sentenceAnchor(edition, page, rows, original)
      const included = rows.filter(row => anchor.parts.some(p => p.quote && p.quote.start < row.end && p.quote.end > row.start))
      const verify = located.unreliable || page.runs.some(run => run.unreliable && anchor.parts.some(p =>
        p.quote && run.start < p.quote.end && run.end > p.quote.start)) || verifyNumbers(title, text, included, picture)
      notes.push({ id: randomUUID(), kind, title, text, weight,
        place: { anchor, certainty: located.estimated ? 'estimated' : 'text' }, ...(verify && { verify: true }) })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      refused.push({ index, reason: /^(Invalid line range|Quote not found|Ambiguous quote)/u.test(message) ? message : 'Cannot validate this passage' })
    }
  }
  return { notes, refused }
}
