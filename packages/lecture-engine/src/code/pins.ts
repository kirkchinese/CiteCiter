/** Internal wire shapes. None of these keys belong to the board tool the model sees. */
import { z } from 'zod'
import { LIMITS } from '../protocol/limits.ts'

const line = z.int().positive()
const offset = z.int().nonnegative()
const file = z.string().min(1).max(64)
const path = z.string().min(1).max(4096)
const hunk = z.string().min(1).max(64).optional()
const side = z.enum(['old', 'new'])
const columns = z.tuple([offset, offset])
const row = z.strictObject({
  old: line.optional(), new: line.optional(), text: z.string().max(20_000),
  kind: z.enum(['add', 'remove', 'context']), tokens: z.array(offset).max(8192).optional(), marks: z.array(columns).max(64).optional(),
}).refine(r => r.kind === 'remove' ? r.old !== undefined && r.new === undefined : r.new !== undefined && (r.kind !== 'add' || r.old === undefined),
  'use old for removals, new for additions and new or both for context')
export const sheetSchema = z.strictObject({ file, path, hunk, lang: z.string().max(40), rows: z.array(row).min(1).max(120) })
const look = z.strictObject({ side, from: line, to: line, cols: columns.optional() })
export const shotSchema = z.strictObject({
  file, hunk, side, from: line, to: line, state: z.enum(['old', 'diff', 'new']),
  look: look.optional(), note: z.string().max(300).optional(), sketch: z.literal(true).optional(),
})
export const codeSceneSchema = z.strictObject({
  kind: z.enum(['overview', 'change', 'effect']), n: line.optional(),
  before: z.string().max(300).optional(), after: z.string().max(300).optional(),
  plan: z.array(z.string().max(LIMITS.titleChars)).max(LIMITS.scenes).optional(),
  reason: z.strictObject({ text: z.string().max(2000), seq: offset.optional(), quoted: z.boolean() }).optional(),
  effects: z.array(z.strictObject({ file, path, line, name: z.string().max(200).optional(), verdict: z.enum(['ok', 'check']), text: z.string().max(300) })).max(50).optional(),
})
