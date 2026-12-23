/** Shape check for pinned tool-result meta read back from a Topic log (a file boundary: validate field by field). */
import { z } from 'zod'
import type { LectureCallMeta } from '../protocol/types.ts'
import { compiledArgsSchema } from '../protocol/schema.ts'

const rect = z.tuple([z.number(), z.number(), z.number(), z.number()])
const resolvedBeat = z.object({
  id: z.string().min(1).max(40),
  ms: z.number().nonnegative(),
  sayMs: z.number().nonnegative(),
  cues: z.record(z.string(), z.number()),
  actions: z.array(z.tuple([z.number(), z.number()])),
  boxes: z.record(z.string(), rect),
  moves: z.record(z.string(), rect).optional(),
  camera: rect.optional(),
  warnings: z.array(z.string()).optional(),
})

const metaSchema = z.object({
  v: z.literal(1),
  engine: z.string().min(1).max(80),
  timing: z.literal(1),
  scene: z.string().min(1).max(40),
  newScene: z.boolean(),
  replaceFrom: z.string().optional(),
  accepted: z.number().int().nonnegative(),
  beats: z.array(resolvedBeat),
  compiled: compiledArgsSchema.optional(),
  repairs: z.array(z.string().max(200)).max(120).optional(),
})

/** @returns the meta when it has the expected shape and is internally consistent, otherwise null. */
export function checkMeta(value: unknown): LectureCallMeta | null {
  const parsed = metaSchema.safeParse(value)
  if (!parsed.success) return null
  if (parsed.data.beats.length !== parsed.data.accepted) return null
  if (parsed.data.compiled && parsed.data.compiled.beats.length !== parsed.data.accepted) return null
  return parsed.data as LectureCallMeta
}
