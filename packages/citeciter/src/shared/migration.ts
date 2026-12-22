import { AnchorSchema } from '@citeciter/reader/wire'
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

const count = z.int().nonnegative()
const input = z.strictObject({ action: z.enum(['plan', 'copy']) })
const frame = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('discovering') }),
  z.strictObject({ type: z.literal('item'), index: count, total: count, kind: z.enum(['document', 'topic', 'source']),
    id: z.string().max(240), status: z.enum(['pending', 'copied', 'already', 'quarantined']), events: count.optional(),
    warning: z.enum(['draft', 'citation', 'document']).optional() }),
  z.strictObject({ type: z.literal('done'), pending: count, copied: count, already: count, quarantined: count }),
])
export const migrationDetailsSchema = z.strictObject({
  document: z.strictObject({ documentId: z.uuid(), revision: z.string().regex(/^[a-f0-9]{64}$/u),
    title: z.string().max(512), anchor: AnchorSchema.optional() }).optional(),
  draft: z.string().max(11_000).optional(),
})
export type MigrationInput = z.infer<typeof input>
export type MigrationFrame = z.infer<typeof frame>
export type MigrationDetails = z.infer<typeof migrationDetailsSchema>

/** No paths, event payloads or document contents in the discovery or progress stream. */
export const MIGRATION_SCHEMAS = {
  MigrationInput: input, MigrationFrame: frame,
  MigrationEmpty: z.strictObject({}), MigrationStatus: z.strictObject({ complete: z.boolean() }),
  MigrationTopic: z.strictObject({ topicId: sessionIdSchema }), MigrationDetails: migrationDetailsSchema,
} as const
export const MIGRATION_METHODS = {
  migrationStatus: { mode: 'unary', input: 'MigrationEmpty', result: 'MigrationStatus' },
  migration: { mode: 'stream', input: 'MigrationInput', result: 'MigrationFrame' },
  migrationDetails: { mode: 'unary', input: 'MigrationTopic', result: 'MigrationDetails' },
} as const satisfies Record<string, MethodSpec>
