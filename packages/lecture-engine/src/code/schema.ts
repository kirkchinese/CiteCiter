/** Model input: the envelope and each beat are checked separately so a bad line cannot discard a good prefix. */
import { z } from 'zod'
import { ID_PATTERN, LIMITS } from '../protocol/limits.ts'
import { beatSchema, checkSchema, elementSchema } from '../protocol/schema.ts'
import type { CodeLook, CodeRef, CodeSlice } from './types.ts'

const text = z.string().trim().min(1).max(300)
const title = text.max(LIMITS.titleChars)
export const headerSchema = z.strictObject({
  part: z.strictObject({
    kind: z.enum(['overview', 'change', 'effect']), title, before: text.optional(), after: text.optional(),
    why: z.strictObject({ quote: z.string().trim().min(1).max(2000), seq: z.int().nonnegative() }).optional(),
  }).optional(),
  plan: z.array(title).max(LIMITS.scenes).optional(),
  effects: z.array(z.strictObject({
    at: z.string().max(4112).regex(/^.+:[1-9]\d{0,8}$/u, 'use path:line, for example src/lib.ts:21'),
    name: text.max(200).optional(), verdict: z.enum(['check', 'ok']), text,
  })).max(50).optional(),
  replaceFrom: z.string().regex(ID_PATTERN).optional(),
}).superRefine(({ part, plan, effects }, ctx) => {
  const issue = (key: string, message: string) => ctx.addIssue({ code: 'custom', path: [key], message })
  if (part?.kind === 'overview') {
    if (!part.before || !part.after) issue('part', 'give before and after in the user’s terms')
    if (!plan?.length) issue('plan', 'list the change titles in teaching order')
  } else if (plan) issue('plan', 'only an overview has a plan')
  if (effects && part?.kind !== 'effect') issue('effects', 'list affected places with part.kind "effect"')
})

// A sketch is not another way of sending code or accessing arbitrary elements of the board.
const sketch = elementSchema.pick({
  id: true, text: true, math: true, shape: true, points: true, r: true, label: true, pos: true, anchor: true,
  w: true, h: true, color: true, font: true, size: true, stroke: true, fill: true, dash: true, align: true,
}).refine(el => !!(el.pos || el.points), 'place a sketch element with pos or points in 480×320')
  .refine(el => [...(el.points ?? []), ...(el.pos ? [el.pos] : [])].every(([x, y]) => x >= 0 && x <= 480 && y >= 0 && y <= 320), 'sketch coordinates must fit 480×320')
export const codeBeatSchema = z.strictObject({
  ...beatSchema.pick({ id: true, say: true, pause: true }).shape,
  then: z.strictObject({ check: checkSchema }).optional(), code: z.string().trim().min(1).max(4120).optional(),
  look: text.optional(), note: text.max(80).optional(), state: z.enum(['old', 'diff', 'new']).optional(),
  show: z.enum(['before', 'after', 'plan']).optional(), draw: z.array(sketch).max(9).optional(),
})

/** Ranges refer to the new side, or the original numbers of a deleted file. */
export function parseCodeRef(value: string): CodeRef | string {
  const hunk = /^(h\d{1,4})(?::(\d{1,9})(?:-(\d{1,9}))?)?$/u.exec(value)
  const match = hunk ?? /^(.+):(\d{1,9})(?:-(\d{1,9}))?$/u.exec(value)
  if (!match && /^[^\r\n\0:]+$/u.test(value)) return { path: value }
  if (!match) return 'name a hunk or a path and line range, e.g. h3, h3:39-44 or src/x.ts:10-30'
  const ref = hunk ? { hunk: match[1]! } : { path: match[1]! }
  if (!match[2]) return ref
  const from = Number(match[2]), to = Number(match[3] ?? from)
  if (!from || to < from) return 'give positive line numbers in reading order'
  return { ...ref, from, to }
}

export function parseLook(value: string): (CodeLook & { text?: string }) | string {
  const match = /^(old|L)([1-9]\d{0,8})(?:\s*-\s*(old|L)?([1-9]\d{0,8}))?(?:\s+`(.+)`)?$/u.exec(value)
  if (!match || (match[3] && match[3] !== match[1])) return 'use L42, L40-L43, old36 or L42 `name`'
  const from = Number(match[2]), to = Number(match[4] ?? from)
  if (to < from || (to !== from && match[5])) return 'give lines in reading order; name text on a single line only'
  return { side: match[1] === 'old' ? 'old' : 'new', from, to, ...(match[5] ? { text: match[5] } : {}) }
}

export function resolveLook(look: CodeLook & { text?: string }, slice: CodeSlice): CodeLook | string {
  const { side, from, to, text } = look
  const rows = slice.rows.filter(r => r[side] !== undefined)
  const first = rows.find(r => r[side] === from)
  if (!first || !rows.some(r => r[side] === to)) {
    const range = rows.length ? `${rows[0]![side]}–${rows.at(-1)![side]}` : 'none'
    return `choose a ${side} line in ${slice.path} (available: ${range}), or change code; use old for removals`
  }
  if (!text) return { side, from, to }
  const start = first.text.indexOf(text)
  if (start < 0) return `line ${from} does not contain ${JSON.stringify(text)}; copy the exact substring or use the line number alone`
  return { side, from, to, cols: [start, start + text.length] }
}
