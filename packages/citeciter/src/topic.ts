import { z } from 'zod'
import { draftStateSchema, draftFileSchema } from './draft-contract.ts'
import { questionDraftKeySchema, questionDraftStateSchema } from './question-draft-contract.ts'
import { nativeStateSchema, nativeAttachmentRefSchema } from './native-session-contract.ts'
import { boardSnapshotSchema } from './board.ts'
import { boardCaptureJobSchema } from './board-capture-protocol.ts'
import { actionDeliverySchema, actionModelSchema, wheelSlotsSchema, wheelTriggerSchema } from './actions.ts'
import { QUESTION_TOOL_OUTCOME_CODES } from './tool-outcome-contract.ts'
import { questionReplySchema } from './question-reply.ts'

/** Durable Citation version used by Observer Topics. v4 adds the EvidenceRef entry discriminator. */
export const CITATION_SCHEMA_VERSION = 4 as const
/** Navigation metadata version. v2 permits source-bound Topics without a selected Citation. */
export const TOPIC_METADATA_SCHEMA_VERSION = 2 as const
/** Scenario applied when neither the creator nor the stored metadata selects one. */
export const DEFAULT_TOPIC_SCENARIO = 'qa' as const
/** Host settings namespace mirrored by the browser settings scope. */
export const CITECITER_SETTINGS_NAMESPACE = 'citeciter' as const
/** Topic-scoped system prompt section. */
export const TUTOR_SECTION_NAME = '@kirkchinese/dsh-citeciter:tutor' as const

/**
 * Historical on-disk fields. Every Topic is now an Observer Topic; Exact Fork
 * values and scenarios remain readable in metadata written before 0.9.
 */
const topicModeSchema = z.enum(['observer', 'exact-fork'])
const topicScenarioSchema = z.enum(['qa', 'present', 'read', 'investigate'])

/** User preferences applied to new Topics, source reads and the browser panel. */
export const citeCiterSettingsSchema = z.object({
  includeSourceReasoning: z.boolean(),
  panelWidthPercent: z.number().int().min(28).max(55),
  /** Use Citer's own panel instead of a tab in DSH's right sidebar. */
  standalonePanel: z.boolean().optional(),
  /** Show the desktop pet at the window edge while Citer is closed. */
  showPet: z.boolean().optional(),
  reopenLastTopic: z.boolean(),
  tutorPrompt: z.string().max(4000).optional(),
  followupQuestions: z.boolean().optional(),
  shortcutOpenPanel: z.string().max(40).optional(),
  boardAnimations: z.boolean().optional(),
  activeRecall: z.boolean().optional(),
  updateNotifications: z.boolean().optional(),
  selectionToolbar: z.boolean().optional(),
  actionDelivery: actionDeliverySchema.optional(),
  wheelEnabled: z.boolean().optional(),
  wheelSlots: wheelSlotsSchema.optional(),
  wheelTrigger: wheelTriggerSchema.optional(),
  defaultCiterModel: actionModelSchema.nullable().optional(),
  defaultPermission: z.enum(['read-only', 'workspace-write', 'danger-full-access']).optional(),
  learningRoute: z.boolean().optional(),
  autoReadSource: z.boolean().optional(),
  workspaceChanges: z.enum(['off', 'summary', 'diff']).optional(),
  /** After each main-conversation turn, check it for a point worth learning and offer to explain it. */
  teacherMode: z.boolean().optional(),
  /** The model that runs teacher-mode checks; absent uses the Citer model, then the source's. */
  teacherModel: actionModelSchema.nullable().optional(),
}).strict()

export type CiteCiterSettings = z.infer<typeof citeCiterSettingsSchema>

/** Settings used before an optional DSH settings provider becomes available. */
export const DEFAULT_CITECITER_SETTINGS: CiteCiterSettings = Object.freeze({
  includeSourceReasoning: true,
  panelWidthPercent: 34,
  standalonePanel: false,
  showPet: true,
  reopenLastTopic: true,
  followupQuestions: true,
  boardAnimations: true,
  activeRecall: false,
  defaultPermission: 'read-only',
  learningRoute: false,
  autoReadSource: false,
  workspaceChanges: 'summary',
  updateNotifications: true,
  selectionToolbar: true,
  actionDelivery: 'send',
  wheelEnabled: false,
  teacherMode: false,
})

/**
 * Read persisted settings field by field. Keys written by other versions are
 * ignored, and an invalid value falls back to its default without discarding the rest.
 * @param raw - settings value from the Host configuration.
 * @returns complete settings for this version.
 */
export function readCiteCiterSettings(raw: unknown): CiteCiterSettings {
  const input = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const settings: Record<string, unknown> = { ...DEFAULT_CITECITER_SETTINGS }
  for (const [key, field] of Object.entries(citeCiterSettingsSchema.shape)) {
    if (input[key] === undefined) continue
    const parsed = field.safeParse(input[key])
    if (parsed.success) settings[key] = parsed.data
  }
  return settings as CiteCiterSettings
}

/** Browser-visible selection resolved by the Host against one committed model call. */
export const citationSelectionClaimSchema = z.object({
  sourceSessionId: z.string().min(1),
  anchorSeq: z.number().int().nonnegative(),
  displayText: z.string().min(1).max(32_000),
  sourceHintText: z.string().min(1).max(32_000).optional(),
  prefixText: z.string().max(1_000),
  suffixText: z.string().max(1_000),
}).strict()

export type CitationSelectionClaim = z.infer<typeof citationSelectionClaimSchema>

/** Host-verifiable Markdown evidence plus the browser-visible quote used by the UI. */
export const citationDraftSchema = z.object({
  sourceSessionId: z.string().min(1),
  anchorSeq: z.number().int().nonnegative(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  sourceText: z.string().min(1).max(32_000),
  displayText: z.string().min(1).max(32_000),
  prefixText: z.string().max(1_000),
  suffixText: z.string().max(1_000),
  selectionFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
}).strict()

/** Host-resolved assistant-message Citation before it becomes a durable record. */
export type CitationDraft = z.infer<typeof citationDraftSchema>

/**
 * Evidence anchor discriminator for one durable Citation. `anchorSeq` mirrors
 * the record-level coordinate; the canonical schema enforces equality.
 */
export const citationEntrySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('assistant-message'),
    anchorSeq: z.number().int().nonnegative(),
  }).strict(),
  z.object({
    kind: z.literal('tool-result'),
    anchorSeq: z.number().int().nonnegative(),
    callId: z.string().min(1),
    toolName: z.string().min(1),
    projection: z.enum(['result-text', 'terminal', 'diff']),
    fileIndex: z.number().int().nonnegative().optional(),
    side: z.enum(['old', 'new']).optional(),
  }).strict(),
  z.object({
    kind: z.literal('document-range'),
    documentId: z.string().min(1),
    startOffset: z.number().int().nonnegative(),
    endOffset: z.number().int().positive(),
  }).strict(),
])

/** One anchor kind plus the tool-result coordinates that identify the evidence. */
export type CitationEntry = z.infer<typeof citationEntrySchema>

/** Shared verified text projection carried by every Citation evidence record. */
const citationEvidenceFields = {
  sourceSessionId: z.string().min(1),
  anchorSeq: z.number().int().nonnegative(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  sourceText: z.string().min(1).max(32_000),
  displayText: z.string().min(1).max(32_000),
  prefixText: z.string().max(1_000),
  suffixText: z.string().max(1_000),
}

/** Canonical v4 Citation: the shared text projection plus one EvidenceRef entry. */
export const citationRecordSchema = z.object({
  schemaVersion: z.literal(CITATION_SCHEMA_VERSION),
  ...citationEvidenceFields,
  entry: citationEntrySchema,
  selectionFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: z.number().int().nonnegative(),
}).strict().superRefine((citation, context) => {
  if ('anchorSeq' in citation.entry && citation.entry.anchorSeq !== citation.anchorSeq) {
    context.addIssue({
      code: 'custom',
      message: 'citation entry anchorSeq must equal the record anchorSeq',
      path: ['entry', 'anchorSeq'],
    })
  }
  if (citation.entry.kind === 'document-range' && citation.anchorSeq !== 0) {
    context.addIssue({
      code: 'custom',
      message: 'document EvidenceRef records must carry anchorSeq 0',
      path: ['anchorSeq'],
    })
  }
})

/** Immutable EvidenceRef identity owned by one Topic. */
export type CitationRecord = z.infer<typeof citationRecordSchema>

/** Verified evidence fields before the durable record adds version, time, and fingerprint. */
export type CitationEvidence = Omit<CitationRecord, 'schemaVersion' | 'createdAt' | 'selectionFingerprint'>

/** On-disk Citation written by v3 (no entry) or v4. */
const citationRecordFileSchema = z.object({
  schemaVersion: z.union([z.literal(3), z.literal(4)]),
  ...citationEvidenceFields,
  entry: citationEntrySchema.optional(),
  selectionFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: z.number().int().nonnegative(),
}).strict()

type CitationRecordFile = z.infer<typeof citationRecordFileSchema>

/**
 * Normalize one durable Citation file record to canonical v4.
 * @param raw - parsed v3 or v4 file record.
 * @returns canonical v4 record; v3 synthesizes its assistant-message entry.
 */
export function normalizeCitationRecord(raw: CitationRecordFile): CitationRecord {
  if (raw.schemaVersion === CITATION_SCHEMA_VERSION) {
    if (raw.entry === undefined) throw new Error('CiteCiter Citation v4 is missing its evidence entry')
    const { entry, ...rest } = raw
    return citationRecordSchema.parse({ ...rest, entry }) as CitationRecord
  }
  const { entry: _legacyEntry, ...rest } = raw
  return citationRecordSchema.parse({
    ...rest,
    schemaVersion: CITATION_SCHEMA_VERSION,
    entry: { kind: 'assistant-message', anchorSeq: raw.anchorSeq },
  }) as CitationRecord
}

/**
 * Parse a durable Citation written by v3 or v4.
 * @param raw - stored Citation value.
 * @returns canonical v4 CitationRecord.
 */
export function parseCitationRecord(raw: unknown): CitationRecord {
  return normalizeCitationRecord(citationRecordFileSchema.parse(raw) as CitationRecordFile)
}

export const modelConfigSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  reasoningEffort: z.string().optional(),
  temperature: z.number().finite().optional(),
  maxTokens: z.number().int().positive().optional(),
  stop: z.array(z.string()).optional(),
}).strict()

export type TopicModelConfig = z.infer<typeof modelConfigSchema>

/** Fields shared by the canonical Topic metadata schema and its on-disk reader. */
const topicMetadataFields = {
  modelSelectionRequired: z.boolean().optional(),
  hosted: z.boolean().optional(),
  storage: z.literal('source').optional(),
  topicId: z.number().int().positive(),
  createRequestId: z.string().min(1).optional(),
  sessionId: z.string().min(1),
  sourceSessionId: z.string().min(1),
  sourceCwd: z.string(),
  mode: topicModeSchema,
  modelConfig: modelConfigSchema,
  forkThroughSeq: z.number().int().nonnegative().nullable(),
  temporaryTitle: z.string().min(1).max(160),
  cachedTitle: z.string().min(1).max(240).nullable(),
  cachedTitleSource: z.enum(['fallback', 'provider', 'user']).nullable(),
  cachedTitleEventSeq: z.number().int().nonnegative().nullable().optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  archivedAt: z.number().int().nonnegative().nullable(),
  sourceAvailable: z.boolean(),
  /** Cursor from this Topic's last source read, never the source horizon or a permission boundary. */
  observedThroughSeq: z.number().int().nonnegative().nullable().optional().describe('Last source-read scan cursor; not the source horizon or an access limit.'),
}

/** Canonical Topic metadata committed by the current runtime. */
export const topicMetadataSchema = z.object({
  schemaVersion: z.literal(TOPIC_METADATA_SCHEMA_VERSION),
  ...topicMetadataFields,
  citation: citationRecordSchema.nullable(),
  scenario: topicScenarioSchema,
  documentId: z.string().min(1).nullable(),
}).strict()

/** Small navigation record stored outside the standard Topic Session log. */
export type TopicMetadata = z.infer<typeof topicMetadataSchema>

/** v1 metadata always carries a Citation; scenario/document fields landed during that version. */
const topicMetadataV1FileSchema = z.object({
  schemaVersion: z.literal(1),
  ...topicMetadataFields,
  citation: citationRecordFileSchema,
  scenario: topicScenarioSchema.optional(),
  documentId: z.string().min(1).nullable().optional(),
}).strict()

/** v2 metadata distinguishes a selected Citation from a source-bound free Topic. */
const topicMetadataV2FileSchema = z.object({
  schemaVersion: z.literal(TOPIC_METADATA_SCHEMA_VERSION),
  ...topicMetadataFields,
  citation: citationRecordFileSchema.nullable(),
  scenario: topicScenarioSchema,
  documentId: z.string().min(1).nullable(),
}).strict()

/**
 * Parse one on-disk Topic metadata record, normalizing legacy v3 Citations and
 * missing scenario/document fields to their current defaults.
 * @param raw - stored metadata value.
 * @returns canonical TopicMetadata.
 */
export function parseTopicMetadataFile(raw: unknown): TopicMetadata {
  const file = z.union([topicMetadataV1FileSchema, topicMetadataV2FileSchema]).parse(raw)
  const { citation, scenario, documentId, ...rest } = file
  return topicMetadataSchema.parse({
    ...rest,
    schemaVersion: TOPIC_METADATA_SCHEMA_VERSION,
    citation: citation === null ? null : parseCitationRecord(citation),
    scenario: scenario ?? DEFAULT_TOPIC_SCENARIO,
    documentId: documentId ?? null,
  }) as TopicMetadata
}

/**
 * The title a Topic shows. DSH's fallback title repeats the first prompt, which for a Topic
 * is Citer's action instructions, so the excerpt or question it started from stays until a
 * provider or the user names the Topic.
 * @param metadata - the Topic's cached and temporary titles.
 * @returns the display title and whether a real title is still pending.
 */
export function topicDisplayTitle(
  metadata: Pick<TopicMetadata, 'temporaryTitle' | 'cachedTitle' | 'cachedTitleSource'>,
): { readonly title: string, readonly pending: boolean } {
  const named = metadata.cachedTitleSource === 'fallback' ? null : metadata.cachedTitle
  return { title: named ?? metadata.temporaryTitle, pending: named === null }
}

export const permissionSchema = z.enum(['read-only', 'workspace-write', 'danger-full-access'])

export const topicSummarySchema = z.object({
  modelSelectionRequired: z.boolean().optional(),
  permission: permissionSchema.optional(),
  topicId: z.number().int().positive(),
  sessionId: z.string().min(1),
  sourceSessionId: z.string().min(1),
  documentId: z.string().min(1).nullable(),
  citation: citationRecordSchema.nullable(),
  title: z.string().min(1),
  titlePending: z.boolean(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  archived: z.boolean(),
  running: z.boolean(),
  sourceAvailable: z.boolean(),
  /** Cursor from this Topic's last source read, never the source horizon or a permission boundary. */
  observedThroughSeq: z.number().int().nonnegative().nullable().describe('Last source-read scan cursor; not the source horizon or an access limit.'),
  modelConfig: modelConfigSchema,
}).strict()

export type TopicSummary = z.infer<typeof topicSummarySchema>

const messageAttachmentSchema = z.object({ kind: z.enum(['image', 'file']), id: z.string().min(1), name: z.string() }).strict()
const topicMessageIdentitySchema = {
  id: z.string().min(1),
  seq: z.number().int().nonnegative(),
}

export const topicMessageSchema = z.discriminatedUnion('role', [
  z.object({
    ...topicMessageIdentitySchema,
    role: z.literal('user'),
    questionReply: questionReplySchema.optional(),
    attachments: z.array(messageAttachmentSchema).optional(),
    text: z.string(),
  }).strict(),
  z.object({
    ...topicMessageIdentitySchema,
    role: z.literal('assistant'),
    // Process-local presentation identity only; never changes a persisted message ID.
    renderKey: z.string().optional(),
    attachments: z.array(messageAttachmentSchema).optional(),
    text: z.string(),
    reasoning: z.string().nullable(),
    streaming: z.boolean(),
  }).strict(),
  z.object({
    ...topicMessageIdentitySchema,
    role: z.literal('context'),
    label: z.string().min(1),
    /** DSH context role: material recalled from another session, or any other injected context. */
    contextRole: z.enum(['inject', 'recall']).optional(),
    /** Producer named by the durable source: a plugin package, a source kind, or Citer's own form. */
    producer: z.string().nullable().optional(),
    /** One-line account a `notice` records for its collapsed row. */
    summary: z.string().optional(),
    text: z.string(),
  }).strict(),
  z.object({
    ...topicMessageIdentitySchema,
    role: z.literal('tool'),
    questionReply: questionReplySchema.optional(),
    attachments: z.array(messageAttachmentSchema).optional(),
    name: z.string().min(1),
    arguments: z.string(),
    result: z.string().nullable(),
    /** Structured result metadata the tool recorded beside its model-facing text (read windows, search hits, exit codes). */
    meta: z.unknown().optional(),
    /** The run_code call that dispatched this one, when it was a programmatic child call. */
    parentCallId: z.string().optional(),
    isError: z.boolean(),
    errorCode: z.enum(QUESTION_TOOL_OUTCOME_CODES).optional(),
    // Derived presentation evidence only; never replaces the native tool result.
    approvalOutcome: z.literal('rejected').optional(),
    interruptionOutcome: z.literal('interrupted').optional(),
    running: z.boolean(),
  }).strict(),
  z.object({
    ...topicMessageIdentitySchema,
    role: z.literal('error'),
    turn: z.number().int().nonnegative().optional(),
    text: z.string(),
    /** DSH's structured failure code, such as TRANSPORT or AUTH. */
    code: z.string().optional(),
    bodyRetained: z.boolean(),
    attempt: z.number().int().positive(),
    status: z.enum(['failed', 'stopped']),
  }).strict(),
  z.object({
    ...topicMessageIdentitySchema,
    /** One model-request retry chain, as DSH's own transcript shows it. */
    role: z.literal('retry'),
    turn: z.number().int().nonnegative(),
    step: z.number().int().nonnegative(),
    /** The newest retry number, counted from 1. */
    retry: z.number().int().positive(),
    /** The policy's retry limit; absent when the policy retries without limit. */
    maxRetries: z.number().int().positive().optional(),
    delayMs: z.number().nonnegative(),
    /** `scheduled` while waiting to retry, `started` once that retry ran, `cancelled` when the turn ended first. */
    state: z.enum(['scheduled', 'started', 'cancelled']),
    failure: z.string(),
    code: z.string().optional(),
  }).strict(),
])

export type TopicMessage = z.infer<typeof topicMessageSchema>

export const questionOptionSchema = z.object({
  label: z.string().min(1),
  description: z.string().optional(),
}).strict()

export const questionItemSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  header: z.string().optional(),
  detail: z.string().optional(),
  options: z.array(questionOptionSchema).optional(),
  multiSelect: z.boolean().optional(),
}).strict()

export const questionAnswerSchema = z.object({
  answers: z.array(z.object({
    id: z.string().min(1),
    selected: z.array(z.string()),
    custom: z.string().optional(),
  }).strict()),
}).strict()

export type QuestionAnswer = z.infer<typeof questionAnswerSchema>

export const pendingQuestionSchema = z.object({
  key: z.string().min(1),
  questions: z.array(questionItemSchema).min(1),
  state: z.enum(['open', 'continued']).optional(),
  callId: z.string().min(1).optional(),
  timed: z.boolean().optional(),
  blocking: z.boolean().optional(),
}).strict()

export type PendingQuestion = z.infer<typeof pendingQuestionSchema>

/** Topic-owned usage totals; context occupancy refers to the latest reported request. */
export const topicUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cachedInputTokens: z.number().int().nonnegative(),
  lastContextTokens: z.number().int().nonnegative().optional(),
  contextWindow: z.number().int().positive().optional(),
}).strict()

export type TopicUsage = z.infer<typeof topicUsageSchema>

const historyRevisionSchema = z.uuid()

// This part can change without appending to the Session log.
const topicStateSchema = z.object({
  captureId: z.string().optional(),
  documentTitle: z.string().optional(),
  /** One-based line of the document where the Topic's citation starts. */
  documentLine: z.number().int().positive().optional(),
  topic: topicSummarySchema,
  pendingQuestion: pendingQuestionSchema.nullable(),
  pendingQuestions: z.array(pendingQuestionSchema).optional(),
}).strict()

export const topicSnapshotSchema = topicStateSchema.extend({
  historyRevision: historyRevisionSchema.optional(),
  usage: topicUsageSchema.optional(),
  messages: z.array(topicMessageSchema),
  error: z.string().nullable(),
  board: boardSnapshotSchema.optional(),
}).strict()

export type TopicSnapshot = z.infer<typeof topicSnapshotSchema>

export const modelOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  reasoningEfforts: z.array(z.object({
    id: z.string().min(1),
    name: z.string().min(1),
  }).strict()),
}).strict()

export const providerOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  models: z.array(modelOptionSchema),
}).strict()

export type ProviderOption = z.infer<typeof providerOptionSchema>

const draftQuestionSchema = z.string().trim().max(12_000)
const questionSchema = z.string().trim().min(1).max(12_000)
const topicSessionIdSchema = z.string().min(1)

/** Tool-result claim of the whole card or a selected part of it; the Host verifies it against the committed `tool/result`. */
export const toolEvidenceClaimSchema = z.object({
  sourceSessionId: z.string().min(1),
  callId: z.string().min(1),
  displayText: z.string().min(1).max(32_000),
  projection: z.enum(['result-text', 'terminal', 'diff']).optional(),
}).strict()

/** Browser-submitted claim that anchors one Topic on a committed tool result. */
export type ToolEvidenceClaim = z.infer<typeof toolEvidenceClaimSchema>

/** Browser-submitted claim that anchors one Topic on a CiteCiter document range. */
export const documentEvidenceClaimSchema = z.object({
  sourceSessionId: z.string().min(1),
  documentId: z.string().min(1),
  displayText: z.string().min(1).max(32_000),
  prefixText: z.string().max(1_000),
  suffixText: z.string().max(1_000),
  /** Source range of the rendered Markdown blocks holding the selection; absent for literal text. */
  sourceRange: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
}).strict()

/** Browser claim whose offsets the Host re-resolves against the stored document text. */
export type DocumentEvidenceClaim = z.infer<typeof documentEvidenceClaimSchema>

/** Document format accepted by the CiteCiter private document library. */
export const documentFormatSchema = z.enum(['text', 'markdown'])
export type DocumentFormat = z.infer<typeof documentFormatSchema>

/** Document-library metadata exposed to the Reader and document Topics. */
export const documentSummarySchema = z.object({
  documentId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  format: documentFormatSchema,
  size: z.number().int().nonnegative(),
  importedAt: z.number().int().nonnegative(),
}).strict()

export type DocumentSummary = z.infer<typeof documentSummarySchema>

/** Bounded document content page returned to the Reader. */
export const documentContentSchema = z.object({
  documentId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  format: documentFormatSchema,
  content: z.string(),
  truncated: z.boolean(),
  page: z.number().int().nonnegative().default(0),
  pageCount: z.number().int().positive().default(1),
}).strict()

export type DocumentContent = z.infer<typeof documentContentSchema>

const createFields = {
  action: z.literal('create'),
  modelRoute: actionModelSchema.optional(),
  requestId: z.string().min(1),
  question: draftQuestionSchema,
}

/** Create a Topic bound to its source Session, optionally anchored on one piece of evidence the Host verifies. */
const createRequestSchema = z.union([
  z.object({ ...createFields, sourceSessionId: z.string().min(1) }).strict(),
  z.object({ ...createFields, selectionClaim: citationSelectionClaimSchema }).strict(),
  z.object({ ...createFields, toolClaim: toolEvidenceClaimSchema }).strict(),
  z.object({ ...createFields, documentClaim: documentEvidenceClaimSchema }).strict(),
])

/** One strict direct-RPC command for the private CiteCiter runtime. */
export const citeCiterRequestSchema = z.union([createRequestSchema, z.discriminatedUnion('action', [
  z.object({ action: z.literal('question-draft-get'), topicSessionId: topicSessionIdSchema, key: questionDraftKeySchema }).strict(),
  z.object({ action: z.literal('question-draft-save'), topicSessionId: topicSessionIdSchema, key: questionDraftKeySchema, state: questionDraftStateSchema }).strict(),
  z.object({ action: z.literal('draft-get'), topicSessionId: topicSessionIdSchema }).strict(),
  z.object({ action: z.literal('draft-save'), topicSessionId: topicSessionIdSchema, state: draftStateSchema }).strict(),
  z.object({ action: z.literal('draft-file-put'), topicSessionId: topicSessionIdSchema, file: draftFileSchema, offset: z.number().int().nonnegative(), data: z.string().max(349_528).regex(/^[A-Za-z0-9+/]*={0,2}$/) }).strict(),
  z.object({ action: z.literal('draft-file-get'), topicSessionId: topicSessionIdSchema, fileId: z.uuid(), offset: z.number().int().nonnegative() }).strict(),
  z.object({
    action: z.literal('list'),
    sourceSessionId: z.string().min(1),
    includeArchived: z.boolean().optional(),
  }).strict(),
  z.object({ action: z.literal('board-capture'), topicSessionId: topicSessionIdSchema, id: z.string().min(1), png: z.string().max(8_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(), error: z.string().max(500).optional() }).strict(),
  z.object({ action: z.literal('board-capture-pending') }).strict(),
  z.object({ action: z.literal('get'), topicSessionId: topicSessionIdSchema, historyRevision: historyRevisionSchema.optional() }).strict(),
  z.object({ action: z.literal('native-state'), topicSessionId: topicSessionIdSchema, requestIds: z.array(z.string().min(1).max(100)).max(32) }).strict(),
  z.object({ action: z.literal('native-attachment'), topicSessionId: topicSessionIdSchema, attachmentId: z.string().min(1).max(200) }).strict(),
  z.object({
    action: z.literal('ask'),
    requestId: z.string().min(1).optional(),
    topicSessionId: topicSessionIdSchema,
    question: questionSchema,
  }).strict(),
  z.object({ action: z.literal('stop'), topicSessionId: topicSessionIdSchema }).strict(),
  z.object({
    action: z.literal('answer-question'),
    topicSessionId: topicSessionIdSchema,
    key: z.string().min(1),
    answer: questionAnswerSchema,
    draftRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1).optional(),
  }).strict(),
  z.object({
    action: z.literal('cancel-question'),
    topicSessionId: topicSessionIdSchema,
    key: z.string().min(1),
  }).strict(),
  z.object({
    action: z.literal('timeout-question'),
    topicSessionId: topicSessionIdSchema,
    key: z.string().min(1),
  }).strict(),
  z.object({
    action: z.literal('rename'),
    topicSessionId: topicSessionIdSchema,
    title: z.string().trim().min(1).max(240),
  }).strict(),
  z.object({
    action: z.literal('archive'),
    topicSessionId: topicSessionIdSchema,
    archived: z.boolean(),
  }).strict(),
  z.object({
    action: z.literal('delete'),
    topicSessionId: topicSessionIdSchema,
    confirmSessionId: topicSessionIdSchema,
  }).strict(),
  z.object({ action: z.literal('models') }).strict(),
  z.object({
    action: z.literal('set-permission'),
    topicSessionId: topicSessionIdSchema,
    mode: permissionSchema,
  }).strict(),
  z.object({
    action: z.literal('set-model-route'),
    topicSessionId: topicSessionIdSchema,
    provider: z.string().min(1),
    model: z.string().min(1),
  }).strict(),
  z.object({
    action: z.literal('set-reasoning-effort'),
    topicSessionId: topicSessionIdSchema,
    reasoningEffort: z.string().min(1).nullable(),
  }).strict(),
  z.object({
    action: z.literal('document-import'),
    requestId: z.string().min(1).optional(),
    title: z.string().trim().min(1).max(200),
    format: documentFormatSchema,
    content: z.string().min(1).max(2_000_000),
  }).strict(),
  z.object({ action: z.literal('documents') }).strict(),
  z.object({ action: z.literal('document-get'), documentId: z.string().min(1), page: z.number().int().nonnegative().optional() }).strict(),
  z.object({ action: z.literal('document-delete'), documentId: z.string().min(1) }).strict(),
  /** Teacher mode: look at the source's latest completed turn for one point worth learning. */
  z.object({ action: z.literal('teacher-check'), sourceSessionId: z.string().min(1) }).strict(),
])])

export type CiteCiterRequest = z.infer<typeof citeCiterRequestSchema>

/** One point worth learning that teacher mode found in a completed main-conversation turn. */
export const teacherSuggestionSchema = z.object({
  sourceSessionId: z.string().min(1),
  /** The source turn it was found in; one suggestion per turn. */
  turn: z.number().int().nonnegative(),
  /** A short name for the point, in the learner's language. */
  title: z.string().min(1).max(80),
  /** Why it is worth noticing, in one or two sentences. */
  point: z.string().min(1).max(600),
}).strict()

export type TeacherSuggestion = z.infer<typeof teacherSuggestionSchema>

/** Strict response union returned by the single Remote command endpoint. */
export const citeCiterResponseSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('question-draft'), state: questionDraftStateSchema, conflict: z.boolean(), closed: z.boolean() }).strict(),
  z.object({ kind: z.literal('draft'), state: draftStateSchema, conflict: z.boolean() }).strict(),
  z.object({ kind: z.literal('draft-file-saved') }).strict(),
  z.object({ kind: z.literal('draft-file'), data: z.string().max(349_528).regex(/^[A-Za-z0-9+/]*={0,2}$/) }).strict(),
  z.object({ kind: z.literal('board-captures'), jobs: z.array(boardCaptureJobSchema) }).strict(),
  z.object({ kind: z.literal('board-capture-accepted') }).strict(),
  z.object({ kind: z.literal('native-state'), state: nativeStateSchema }).strict(),
  z.object({ kind: z.literal('native-attachment'), attachment: nativeAttachmentRefSchema, data: z.string().regex(/^[A-Za-z0-9+/]*={0,2}$/) }).strict(),
  z.object({ kind: z.literal('topic'), topic: topicSnapshotSchema }).strict(),
  z.object({
    kind: z.literal('topic-update'), historyRevision: historyRevisionSchema,
    state: topicStateSchema, liveMessage: topicMessageSchema.optional(),
    // Only durable rows count toward the splice. The live assistant is always replaced separately.
    splice: z.object({
      base: historyRevisionSchema, count: z.number().int().nonnegative(), keep: z.number().int().nonnegative(),
      messages: z.array(topicMessageSchema), usage: topicUsageSchema.optional(), error: z.string().nullable(),
      board: boardSnapshotSchema.optional(),
    }).strict().optional(),
  }).strict(),
  z.object({ kind: z.literal('topics'), topics: z.array(topicSummarySchema) }).strict(),
  z.object({ kind: z.literal('models'), providers: z.array(providerOptionSchema) }).strict(),
  z.object({
    kind: z.literal('deleted'),
    sessionId: z.string().min(1),
    sourceSessionId: z.string().min(1),
    topicId: z.number().int().positive(),
    cleanup: z.enum(['complete', 'pending']),
  }).strict(),
  z.object({ kind: z.literal('document'), document: documentSummarySchema }).strict(),
  z.object({ kind: z.literal('documents'), documents: z.array(documentSummarySchema) }).strict(),
  z.object({ kind: z.literal('document-content'), document: documentContentSchema }).strict(),
  z.object({ kind: z.literal('teacher'), suggestion: teacherSuggestionSchema.nullable() }).strict(),
])

export type CiteCiterResponse = z.infer<typeof citeCiterResponseSchema>

/** Fields whose canonical serialization defines evidence identity. */
export type CitationIdentity = Omit<CitationDraft, 'selectionFingerprint'> & {
  readonly entry?: CitationEntry
}

/** Serialize the identity-bearing fields. Legacy drafts without an entry keep their v3 identity. */
export function canonicalCitationIdentity(citation: CitationIdentity): string {
  return JSON.stringify([
    citation.sourceSessionId,
    citation.anchorSeq,
    citation.startOffset,
    citation.endOffset,
    citation.sourceText,
    citation.displayText,
    citation.prefixText,
    citation.suffixText,
    ...(citation.entry === undefined ? [] : [citation.entry]),
  ])
}
