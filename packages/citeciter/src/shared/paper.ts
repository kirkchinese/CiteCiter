/**
 * Paper view contracts: what a model marked in a document, and which code implements a passage. A set of marks belongs
 * to one Topic and one edition of a document. The model names lines and quotes; the Host turns them into anchors.
 */
import { z } from 'zod'
import { AnchorSchema, BoxSchema } from '@citeciter/reader/wire'
import { codeRow } from './code.ts'
import { sessionIdSchema as sessionId } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

const count = z.int().nonnegative()
const page = z.int().positive()
const id = z.string().min(1).max(64)
const title = z.string().trim().min(1).max(80)
const text = z.string().trim().max(1200)

/** What a mark is about. The first six suit papers, the others textbooks. */
export const NOTE_KINDS = [
  'question', 'method', 'reason', 'detail', 'result', 'limit', 'definition', 'theorem', 'example', 'pitfall', 'term',
] as const

const place = z.strictObject({
  anchor: AnchorSchema,
  /**
   * `text`: located in the text layer, to the character. `snapped`: a box fitted to printed lines. `estimated`: where
   * the model saw it; the view says so.
   */
  certainty: z.enum(['text', 'snapped', 'estimated']),
})

const note = z.strictObject({
  id,
  kind: z.enum(NOTE_KINDS),
  title,
  text,
  /** 1 is what the page is about; the view may hide 3 on a crowded page. */
  weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  place,
  /**
   * The note states numbers or signs that the text layer cannot confirm, for example because a font maps a minus to a
   * digit. The view asks the reader to compare with the page.
   */
  verify: z.boolean().optional(),
})

/** One part of a formula or sentence, colored the same on the page and in the code. */
const part = z.strictObject({
  label: z.string().trim().min(1).max(40),
  /** Empty when the place of the part is not certain; then only the code shows it. */
  boxes: z.array(BoxSchema).max(8),
})

const codeBlock = z.strictObject({
  path: z.string().min(1).max(4096),
  lang: z.string().max(40),
  /** Real lines from the workspace, read by the Host. */
  rows: z.array(codeRow).min(1).max(120),
  /** `part` is an index into `parts`; without it the line has something the paper does not mention. */
  marks: z.array(z.strictObject({ line: page, part: count.optional(), label: z.string().max(40) })).max(60),
})

const pair = z.strictObject({
  id,
  title,
  text,
  /**
   * `same`, `variant` (another way to the same effect), `differs`, `missing` (not found in the code), `extra` (in the
   * code, not in the paper). The verdict is the model's; only places and lines are checked.
   */
  verdict: z.enum(['same', 'variant', 'differs', 'missing', 'extra']),
  place: place.optional(),
  page,
  parts: z.array(part).max(8),
  code: z.array(codeBlock).max(4),
  /** For `missing`: files that were searched. */
  searched: z.array(z.string().max(4096)).max(40).optional(),
})

const set = z.strictObject({
  topicId: sessionId,
  kind: z.enum(['notes', 'code']),
  documentId: z.uuid(),
  revision: z.string().regex(/^[a-f0-9]{64}$/u),
  createdAt: count,
  /** Pages the user asked for, and pages the model has finished. */
  pages: z.tuple([page, page]),
  /** For picked passages only: the span above is display metadata, not the grant. */
  selectedPages: z.array(page).min(1).max(40).optional(),
  done: z.array(page).max(5000),
  state: z.enum(['writing', 'ready', 'stopped', 'failed']),
  reason: z.enum(['budget', 'files']).optional(),
  limit: count.optional(),
  folder: z.string().max(4096).optional(),
  /** Files actually inspected in a code comparison with no matches. */
  searched: z.array(z.string().max(4096)).max(40).optional(),
  notes: z.array(note).max(2000),
  pairs: z.array(pair).max(400),
})

export const paperSetSchema = set

/** On the catalog record of a paper Topic: what the user started and the edition and pages its tools may read. */
export const paperRecordSchema = z.strictObject({
  requestId: z.uuid(),
  kind: set.shape.kind,
  documentId: set.shape.documentId,
  revision: set.shape.revision,
  pages: set.shape.pages,
  selectedPages: set.shape.selectedPages,
  /** Host estimate at admission; older Topics predate usage limits. */
  estimatedTokens: count.optional(),
  limit: count.optional(),
  folder: set.shape.folder,
})
export type PaperRecord = z.infer<typeof paperRecordSchema>

export const PAPER_SCHEMAS = {
  /** `handle` is an open document of the reader. */
  PaperFollow: z.strictObject({ handle: z.uuid(), sourceId: sessionId }),
  PaperFrame: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('baseline'), sets: z.array(set).max(50) }),
    z.strictObject({ type: z.literal('set'), set: set.omit({ notes: true, pairs: true }) }),
    z.strictObject({ type: z.literal('notes'), topicId: sessionId, notes: z.array(note).max(24) }),
    z.strictObject({ type: z.literal('pairs'), topicId: sessionId, pairs: z.array(pair).max(12) }),
    z.strictObject({ type: z.literal('remove'), topicId: sessionId }),
  ]),
  /** The click is the explicit send. A repeated `requestId` returns the first Topic and never sends again. */
  PaperStart: z.strictObject({
    requestId: z.uuid(),
    language: z.enum(['zh', 'en']).optional(),
    handle: z.uuid(),
    sourceId: sessionId,
    kind: z.enum(['notes', 'code']),
    pages: z.tuple([page, page]),
    /** For `code`: passages the user picked, by validated selection; none: the model chooses. */
    selections: z.array(z.uuid()).max(12).optional(),
    /** For `code`: folder inside the workspace of the source conversation. */
    folder: z.string().max(4096).optional(),
  }),
  PaperStarted: z.discriminatedUnion('accepted', [
    z.strictObject({ accepted: z.literal(true), topicId: sessionId }),
    z.strictObject({ accepted: z.literal(false), topicId: sessionId.optional(), reason: z.enum(['no-text', 'model-unavailable', 'failed', 'too-many', 'workspace-unavailable']) }),
  ]),
  PaperFolders: z.strictObject({ sourceId: sessionId }),
  PaperFolderList: z.strictObject({ root: z.string().nullable(), folders: z.array(z.string().max(4096)).max(300) }),
  PaperEstimate: z.strictObject({ handle: z.uuid(), pages: z.tuple([page, page]), kind: set.shape.kind.optional(),
    selections: z.array(z.uuid()).max(12).optional(), folder: z.string().max(4096).optional() }),
  /** Tokens as DSH counts them, input and output, rounded; an estimate and labelled as one. */
  PaperEstimated: z.strictObject({
    tokens: count,
    /** The running turn is cancelled after a completed model step exceeds this total. */
    limit: count,
    pagesWithoutText: count,
    /** The model a start would use now, named on the panel; absent when none is available. */
    model: z.strictObject({ provider: z.string(), model: z.string() }).optional(),
  }),
  PaperStop: z.strictObject({ topicId: sessionId }),
  /** `false` when no run was going on. The set keeps its marks and becomes `stopped`. */
  PaperStopped: z.strictObject({ stopped: z.boolean() }),
} as const

export const PAPER_METHODS = {
  paperFollow: { mode: 'stream', input: 'PaperFollow', result: 'PaperFrame' },
  paperStart: { mode: 'unary', input: 'PaperStart', result: 'PaperStarted' },
  paperFolders: { mode: 'unary', input: 'PaperFolders', result: 'PaperFolderList' },
  paperEstimate: { mode: 'unary', input: 'PaperEstimate', result: 'PaperEstimated' },
  paperStop: { mode: 'unary', input: 'PaperStop', result: 'PaperStopped' },
} as const satisfies Record<string, MethodSpec>

export type NoteKind = typeof NOTE_KINDS[number]
export type PaperPlace = z.infer<typeof place>
export type PaperNote = z.infer<typeof note>
export type PaperPair = z.infer<typeof pair>
export type PaperSet = z.infer<typeof set>
export type PaperFrame = z.infer<typeof PAPER_SCHEMAS.PaperFrame>
export type PaperStart = z.infer<typeof PAPER_SCHEMAS.PaperStart>
