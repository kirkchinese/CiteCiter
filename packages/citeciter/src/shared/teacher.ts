/** Local evidence, not a model verdict. The excerpt is the exact quote offered to the Topic composer. */
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

export const MARKER_LIMIT = 6
const id = z.string().regex(/^[a-f0-9]{16}$/u)
const marker = z.strictObject({
  id,
  reason: z.enum(['recovered', 'revised', 'corrected', 'interface']),
  subject: z.string().max(512),
  seqs: z.array(z.int().nonnegative()).min(2).max(4),
  quote: z.string().min(1).max(2048),
})

export const teacherEvidenceSchema = z.strictObject({ kind: z.literal('teacher'), markerId: id })
export const TEACHER_SCHEMAS = {
  TeacherInput: z.strictObject({ sourceId: sessionIdSchema }),
  TeacherFrame: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('baseline'), markers: z.array(marker).max(MARKER_LIMIT) }),
    z.strictObject({ type: z.literal('upsert'), marker }),
    z.strictObject({ type: z.literal('remove'), id }),
  ]),
}
export const TEACHER_METHODS = {
  teacher: { mode: 'stream', input: 'TeacherInput', result: 'TeacherFrame' },
} as const satisfies Record<string, MethodSpec>

export type TeacherEvidenceInput = z.infer<typeof teacherEvidenceSchema>
export type TeacherMarker = z.infer<typeof marker>
export type TeacherInput = z.infer<typeof TEACHER_SCHEMAS.TeacherInput>
export type TeacherFrame = z.infer<typeof TEACHER_SCHEMAS.TeacherFrame>
