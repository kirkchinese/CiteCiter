/**
 * Code lecture contracts: the changes one turn of the source conversation made, the click that explains them, and the
 * material a lecture shows. The material is Citer's own frozen copy, because DSH forgets a comparison when the source
 * conversation is closed or the Host restarts.
 */
import { z } from 'zod'
import { sessionIdSchema as sessionId } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

const count = z.int().nonnegative()
const line = z.int().positive()
const path = z.string().min(1).max(4096)
const fileKey = z.string().regex(/^f\d{1,4}$/u)
const hunkId = z.string().regex(/^h\d{1,4}$/u)

/** Why a file has no code in the material; only its name and counts are known, also to the model. */
const omitted = z.enum(['binary', 'oversized', 'protected', 'generated', 'unselected', 'limit', 'unavailable'])

/** What to explain: a turn by its latest `workspace/changes` event, or, for turns DSH has forgotten, the repository. */
const requested = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('turn'), seq: count }),
  z.strictObject({ kind: z.literal('uncommitted') }),
  /** The latest commit. */
  z.strictObject({ kind: z.literal('commit') }),
])

/** The same, as found. */
const origin = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('turn'),
    turn: line,
    seq: count,
    /** DSH had forgotten the comparison; rebuilt from the edit calls in the log, so changes by commands are missing. */
    rebuilt: z.literal(true).optional(),
  }),
  z.strictObject({ kind: z.literal('uncommitted') }),
  z.strictObject({ kind: z.literal('commit'), commit: z.string().max(64), subject: z.string().max(300) }),
])

const changesInput = z.strictObject({ sourceId: sessionId, origin: requested })

const changedFile = z.strictObject({
  /** Position in the DSH summary, the identity `explainChanges` takes. */
  index: count,
  path,
  added: count,
  deleted: count,
  /** Set when the file is sent by name only, or is left out unless the user ticks it (`generated`). */
  omitted: omitted.optional(),
})

const changes = z.discriminatedUnion('state', [
  z.strictObject({
    state: z.literal('ready'),
    origin,
    model: z.strictObject({ provider: z.string(), model: z.string() }).optional(),
    files: z.array(changedFile).max(500),
    /** Includes files beyond the list. */
    total: count,
    added: count,
    deleted: count,
  }),
  /** DSH no longer has the comparison, or this folder has no repository. */
  z.strictObject({ state: z.literal('gone') }),
])

const explainResult = z.discriminatedUnion('accepted', [
  z.strictObject({ accepted: z.literal(true), topicId: sessionId }),
  z.strictObject({
    accepted: z.literal(false),
    /** The Topic that was prepared, when there is one: the user can send from there. */
    topicId: sessionId.optional(),
    reason: z.enum(['gone', 'changed', 'nothing', 'model-unavailable', 'failed']),
    omitted: omitted.optional(),
  }),
])

/** First line and number of lines on each side. */
const hunk = z.strictObject({ id: hunkId, old: z.tuple([count, count]), new: z.tuple([count, count]) })

const codeFile = z.strictObject({
  key: fileKey,
  path,
  /** `unchanged`: loaded for a lecture that talks about code outside the change. */
  status: z.enum(['added', 'modified', 'deleted', 'renamed', 'unchanged']),
  /** Former path only when a recorded move or a Git comparison proves the rename. */
  from: path.optional(),
  added: count,
  deleted: count,
  lang: z.string().max(40),
  /** `full`: the whole file. `hunks`: only the changed places, because the file has changed again since. */
  body: z.enum(['full', 'hunks', 'none']),
  omitted: omitted.optional(),
  hunks: z.array(hunk).max(2000),
})

const material = z.strictObject({
  id: z.uuid(),
  origin,
  /** Grows only when a lecture loads a file outside the change. */
  files: z.array(codeFile).max(600),
  total: count,
  added: count,
  deleted: count,
})

/** `CodeLine` of the lecture engine. */
export const codeRow = z.strictObject({
  kind: z.enum(['context', 'add', 'remove']),
  old: line.optional(),
  new: line.optional(),
  text: z.string().max(20_000),
  tokens: z.array(count).max(8192).optional(),
  marks: z.array(z.tuple([count, count])).max(64).optional(),
})

const fileBody = z.strictObject({ file: fileKey, rows: z.array(codeRow).max(40_000) })

export const CODE_SCHEMAS = {
  CodeChangesInput: changesInput,
  CodeChanges: changes,
  CodeExplainInput: changesInput.extend({
    /** One per click. A repeated request returns the Topic of the first one and never sends again. */
    requestId: z.uuid(),
    /** Localized Topic title supplied by the entry that initiated the lecture. */
    title: z.string().trim().min(1).max(200).optional(),
    /** Indexes of the listed files; omitted: everything the picker preselects. */
    files: z.array(count).min(1).max(500).optional(),
    /** Rebuilt lists may assign different indexes. Reopen the picker if its source has changed. */
    rebuilt: z.boolean().optional(),
  }),
  CodeExplainResult: explainResult,
  CodeFileInput: z.strictObject({ topicId: sessionId, file: fileKey }),
  CodeFileBody: fileBody,
} as const

export const CODE_METHODS = {
  codeChanges: { mode: 'unary', input: 'CodeChangesInput', result: 'CodeChanges' },
  explainChanges: { mode: 'unary', input: 'CodeExplainInput', result: 'CodeExplainResult' },
  codeFile: { mode: 'unary', input: 'CodeFileInput', result: 'CodeFileBody' },
} as const satisfies Record<string, MethodSpec>

/** Travels in the `lecture` stream, so the second screen receives it the same way. */
export const codeMaterialSchema = material
export const codeOriginSchema = origin

export type CodeChangesInput = z.infer<typeof changesInput>
export type CodeOrigin = z.infer<typeof origin>
export type CodeChanges = z.infer<typeof changes>
export type ChangedFile = z.infer<typeof changedFile>
export type ExplainInput = z.infer<typeof CODE_SCHEMAS.CodeExplainInput>
export type ExplainResult = z.infer<typeof explainResult>
export type CodeMaterial = z.infer<typeof material>
export type CodeFile = z.infer<typeof codeFile>
export type CodeFileBody = z.infer<typeof fileBody>
export type CodeOmission = z.infer<typeof omitted>

/** From here on the picker opens before anything is sent, because the cost is no longer obvious. */
export const CHANGES_CONFIRM = { files: 12, lines: 800 } as const

/** Name of the tool that teaches with real code. */
export const CODE_TOOL = 'code_lecture'
