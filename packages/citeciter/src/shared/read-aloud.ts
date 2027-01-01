/** DSH's optional read-aloud inside a Topic: the plan and segment calls of the bundle's `readAloud` namespace, for Topics. */
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

const target = { sessionId: sessionIdSchema, messageId: z.string().min(1).max(200) }
const offset = z.number().int().nonnegative()
const plan = z.object({
  seq: offset,
  segments: z.array(z.object({ start: offset, end: offset })),
  dispatchBelowMs: z.number().nonnegative(),
  sampleRate: z.number().int().positive(),
  voice: z.string(),
})
const segment = z.strictObject({ ...target, seq: offset, voice: z.string().min(1).max(200), start: offset, end: offset })

export const READ_ALOUD_SCHEMAS = {
  ReadAloudTarget: z.strictObject(target),
  ReadAloudPlan: plan,
  ReadAloudSegment: segment,
  ReadAloudFrame: z.object({ pcm: z.string() }),
} as const

/** Same meaning as the bundle's `readAloud.plan` and `readAloud.synthesize`, for a Topic. */
export const READ_ALOUD_METHODS = {
  readAloudPlan: { mode: 'unary', input: 'ReadAloudTarget', result: 'ReadAloudPlan' },
  readAloudSynthesize: { mode: 'stream', input: 'ReadAloudSegment', result: 'ReadAloudFrame' },
} as const satisfies Record<string, MethodSpec>

export type ReadAloudTarget = z.infer<typeof READ_ALOUD_SCHEMAS.ReadAloudTarget>
export type ReadAloudPlan = z.infer<typeof plan>
export type ReadAloudSegment = z.infer<typeof segment>
export type ReadAloudFrame = z.infer<typeof READ_ALOUD_SCHEMAS.ReadAloudFrame>
