/**
 * Wire contract between the Citer Host and its browser face: identities, Remote inputs, results and stream frames.
 * Every Remote call is validated with these schemas at the wire boundary by the Typert strict codecs (see `typert.ts`).
 */
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import { codeOriginSchema } from './code.ts'
import { documentEvidenceSchema, documentPointerSchema } from './reader.ts'
import { teacherEvidenceSchema } from './teacher.ts'

export { PACKAGE, SERVICE, sessionIdSchema } from './ids.ts'

/** Display text the Host stores for a Topic, such as its title. */
const titleSchema = z.string().max(500)

/** Who chose a Topic title: the quoted excerpt, the host title service, or the user. */
export const titleSourceSchema = z.enum(['excerpt', 'provider', 'user'])

/** Cold-list facts. Older v1 records acquire these from the Topic's normal restore, never a catalog-wide log read. */
export const topicFacts = {
  /** User intent, separate from background completion time. Older v1 rows fall back to `updatedAt`. */
  usedAt: z.number().int().nonnegative().optional(),
  /** Last committed DSH tokenUsage projection, absent until the first restore on older v1 Topics. */
  tokens: z.number().int().nonnegative().optional(),
  turns: z.number().int().nonnegative().optional(),
  quote: z.object({
    excerpt: z.string().max(200),
    messageId: z.string().min(1).max(200).optional(),
    seq: z.number().int().nonnegative().optional(),
  }).optional(),
  lecture: z.object({ scenes: z.number().int().nonnegative(), beats: z.number().int().nonnegative() }).optional(),
  /** Made on Citer's page beside no conversation; `sourceId` only gave its folder, model and permission. */
  standalone: z.literal(true).optional(),
}

/** One Topic as catalog rows and the Topic list show it. Times are epoch milliseconds. */
export const topicSummarySchema = z.object({
  topicId: sessionIdSchema,
  sourceId: sessionIdSchema,
  title: titleSchema,
  titleSource: titleSourceSchema,
  archived: z.boolean(),
  /** A durable deletion marker exists. Only a retry is safe; no ordinary operations remain. */
  deletionPending: z.literal(true).optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  running: z.boolean(),
  attention: z.boolean(),
  /** The Topic's model is unavailable; the user must pick one before sending. */
  modelSelectionRequired: z.boolean().optional(),
  code: codeOriginSchema.optional(),
  /** The document last opened, asked about or marked; `revision` is absent for migrated Topics with a numbered edition. */
  document: z.object({ documentId: z.string().min(1).max(200), title: titleSchema, revision: z.string().regex(/^[a-f0-9]{64}$/u).optional() }).optional(),
  ...topicFacts,
})
export type TopicSummary = z.infer<typeof topicSummarySchema>

/** `topics` input: the catalog of one source Session, or of all sources when `sourceId` is absent (the page's home). */
export const topicsInputSchema = z.object({
  sourceId: sessionIdSchema.optional(),
  includeArchived: z.boolean(),
})
export type TopicsInput = z.infer<typeof topicsInputSchema>

/** `topics` frames: one baseline per stream generation, then O(1) changes. A stream of all sources has no active Topic. */
export const topicsFrameSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('baseline'), topics: z.array(topicSummarySchema), activeTopicId: sessionIdSchema.nullable() }),
  z.object({ type: z.literal('upsert'), topic: topicSummarySchema }),
  z.object({ type: z.literal('remove'), topicId: sessionIdSchema }),
  z.object({ type: z.literal('active'), topicId: sessionIdSchema.nullable() }),
])
export type TopicsFrame = z.infer<typeof topicsFrameSchema>

/** Evidence quoted from the source conversation, or with `own` from the Topic itself: the selected text and, when known, the message it came from. */
export const chatEvidenceSchema = z.object({
  kind: z.literal('chat'),
  text: z.string().min(1).max(20_000),
  messageId: z.string().min(1).max(200).optional(),
  own: z.literal(true).optional(),
})

/** Evidence a draft quotes: chat text from the source, a document selection the reader validated, or a teacher marker. */
export const evidenceInputSchema = z.discriminatedUnion('kind', [chatEvidenceSchema, documentEvidenceSchema, teacherEvidenceSchema])
export type EvidenceInput = z.infer<typeof evidenceInputSchema>

/** `prepare` input: find or create the Topic a draft goes to. Never sends. */
export const prepareInputSchema = z.object({
  sourceId: sessionIdSchema,
  target: z.union([z.literal('active'), z.literal('new'), z.object({ topicId: sessionIdSchema })]),
  /** Only for a manual empty New Topic. The Host verifies the live model, permissions and source again. */
  blankCandidate: sessionIdSchema.optional(),
  /** The Topic belongs to no conversation. DSH uses the unused session named as `sourceId` for his next conversation, whatever that is about. */
  standalone: z.literal(true).optional(),
  /**
   * The document this Topic is about. `active` then means the Topic of the source that used the document last, and a new
   * Topic is named after it (product rule 7).
   */
  document: documentPointerSchema.optional(),
  evidence: evidenceInputSchema.optional(),
  title: titleSchema.optional(),
})
export type PrepareInput = z.infer<typeof prepareInputSchema>

/** `prepare` result. `draft` is the quote the client inserts when the Host computed it (document evidence). */
export const prepareResultSchema = z.object({
  topicId: sessionIdSchema,
  created: z.boolean(),
  evidenceId: z.string().min(1).max(200).optional(),
  draft: z.object({ quote: z.string().min(1).max(20_000), summary: z.string().max(500).optional() }).optional(),
})
export type PrepareResult = z.infer<typeof prepareResultSchema>

/** Input naming one Topic. */
export const topicInputSchema = z.object({ topicId: sessionIdSchema })
export type TopicInput = z.infer<typeof topicInputSchema>

/** `attach` frames: `ready` once the Topic agent is resident for this lease, then residency changes. */
export const attachFrameSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), topicId: sessionIdSchema, restored: z.boolean() }),
  z.object({ type: z.literal('state'), residency: z.enum(['resident', 'running']) }),
])
export type AttachFrame = z.infer<typeof attachFrameSchema>

/** Preset action identity, such as `explain`. */
export const presetIdSchema = z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/u)

/** `deliver` input: an explicit preset action with direct-send delivery, or with `prompt` the words of 上黑板讲. */
export const deliverInputSchema = z.object({
  topicId: sessionIdSchema,
  preset: presetIdSchema.optional(),
  prompt: z.string().min(1).max(2000).optional(),
  evidenceId: z.string().min(1).max(200).optional(),
  text: z.string().min(1).max(20_000).optional(),
})
export type DeliverInput = z.infer<typeof deliverInputSchema>

/** `deliver` result: accepted with the host request id, or a typed refusal. Never retried by the Host. */
export const deliverResultSchema = z.discriminatedUnion('accepted', [
  z.object({ accepted: z.literal(true), requestId: z.string().min(1).max(200) }),
  z.object({ accepted: z.literal(false), reason: z.enum(['running', 'unavailable', 'unknown-preset']) }),
])
export type DeliverResult = z.infer<typeof deliverResultSchema>

/** `rename` input. */
export const renameInputSchema = z.object({ topicId: sessionIdSchema, title: titleSchema.regex(/\S/u) })
export type RenameInput = z.infer<typeof renameInputSchema>

/** `archive` input. */
export const archiveInputSchema = z.object({ topicId: sessionIdSchema, archived: z.boolean() })
export type ArchiveInput = z.infer<typeof archiveInputSchema>

/** Result of `rename` and `archive`: the updated catalog row. */
export const topicResultSchema = z.object({ topic: topicSummarySchema })
export type TopicResult = z.infer<typeof topicResultSchema>

/** `delete` input: `confirm` must repeat the exact Topic id. */
export const deleteInputSchema = z.object({ topicId: sessionIdSchema, confirm: sessionIdSchema })
export type DeleteInput = z.infer<typeof deleteInputSchema>

/** `delete` result. */
export const deleteResultSchema = z.discriminatedUnion('deleted', [
  z.object({ deleted: z.literal(true) }),
  z.object({ deleted: z.literal(false), state: z.enum(['intact', 'pending']) }),
])
export type DeleteResult = z.infer<typeof deleteResultSchema>
