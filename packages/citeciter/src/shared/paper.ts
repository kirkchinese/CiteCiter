/**
 * Paper view contracts: what a model marked in a document, and which code implements a passage. A set of marks is one
 * run: it belongs to one turn of one Topic and one edition of a document. The model names lines and quotes; the Host
 * turns them into anchors. Releases up to alpha.3 made a Topic per run; the id of such a run is the Topic's.
 */
import { z } from 'zod'
import { AnchorSchema, BoxSchema } from '@citeciter/reader/wire'
import { codeRow } from './code.ts'
import { sessionIdSchema as sessionId } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

const count = z.int().nonnegative()
const page = z.int().positive()
const id = z.string().min(1).max(64)
/** A run: a UUID, or the Topic id for the first run of an old paper Topic. */
const runId = z.string().min(1).max(200)
const title = z.string().trim().min(1).max(80)
const text = z.string().trim().max(1200)
const digest = z.string().regex(/^[a-f0-9]{64}$/u)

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
  id: runId,
  topicId: sessionId,
  kind: z.enum(['notes', 'code']),
  documentId: z.uuid(),
  revision: digest,
  createdAt: count,
  /** Pages the user asked for, and pages the model has finished. */
  pages: z.tuple([page, page]),
  /** Pages that are not one span: picked passages, pages a run added on its own, or a run the model started itself. */
  selectedPages: z.array(page).min(1).max(5000).optional(),
  /**
   * Pages finished. A `ready` run holds every asked page, except a comparison without pairs: "nothing to pair" is an answer
   * for the pages it read, and the pages it never read are not covered by it.
   */
  done: z.array(page).max(5000),
  state: z.enum(['writing', 'ready', 'stopped', 'failed']),
  /** Why a run ended early: only unreadable files, or no submission passed the check; `budget` only in sets of older releases. */
  reason: z.enum(['budget', 'files', 'refused']).optional(),
  /** The token limit of older releases; nothing writes it any more. */
  limit: count.optional(),
  folder: z.string().max(4096).optional(),
  /** For `code`: the folder `folder` is relative to; `document` is the repository the document lies in. */
  root: z.enum(['source', 'document']).optional(),
  /** Files actually inspected in a code comparison with no matches. */
  searched: z.array(z.string().max(4096)).max(40).optional(),
  /** For `code`: the model's sentence on whether the folder looks like the code of the document at all. */
  remark: z.string().max(300).optional(),
  /** While writing: pages the model has asked for and not yet finished. */
  reading: z.array(page).max(5000).optional(),
  /** Tokens the run has used so far, as DSH counts them; older sets lack it. */
  tokens: count.optional(),
  /** Wire only: the conversation the run belongs to, so a reader opened anywhere can name it and go there. */
  origin: z.strictObject({ sourceId: sessionId, title: z.string().max(500) }).optional(),
  notes: z.array(note).max(2000),
  pairs: z.array(pair).max(400),
})

export const paperSetSchema = set
const header = set.omit({ notes: true, pairs: true })

/** One run in the index of a Topic (`TopicRecord.papers`); the set itself lies in the Topic's assets. */
export const paperRunSchema = z.strictObject({
  id: z.uuid(),
  kind: set.shape.kind,
  documentId: set.shape.documentId,
  revision: set.shape.revision,
  pages: set.shape.pages,
  selectedPages: set.shape.selectedPages,
  createdAt: count,
})
export type PaperRunEntry = z.infer<typeof paperRunSchema>

/** What a paper tool result names, so the transcript row and the log fold know the run it belongs to. */
export const paperRunRefSchema = z.strictObject({ id: runId, kind: set.shape.kind, documentId: set.shape.documentId, revision: digest })
export type PaperRunRef = z.infer<typeof paperRunRefSchema>

/** Presentation meta of an accepted `paper_note` or `paper_code`; `run` is absent in logs of releases up to alpha.3. */
export const paperUpdateSchema = z.strictObject({ kind: z.literal('paper-update'), page, notes: set.shape.notes.max(8),
  pairs: set.shape.pairs.max(8), remark: set.shape.remark, run: paperRunRefSchema.optional() })

/** On the catalog record of a paper Topic of alpha.3 or earlier: the run it was made for. Nothing writes it any more. */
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

const target = z.union([z.strictObject({ topicId: sessionId }), z.literal('new')])
/** `archived`: the target Topic is archived and hidden from the tab bar; `gone`: it was deleted. Either way nothing was sent. */
const refusal = z.enum(['running', 'no-text', 'model-unavailable', 'failed', 'workspace-unavailable', 'archived', 'gone'])
const runAddress = z.strictObject({ topicId: sessionId, id: runId })
const folderList = z.strictObject({ root: z.string().nullable(), folders: z.array(z.string().max(4096)).max(300), code: z.boolean() })

export const PAPER_SCHEMAS = {
  /** `handle` is an open document of the reader. Every run of its edition is delivered, from any Topic and source. */
  PaperFollow: z.strictObject({ handle: z.uuid(), sourceId: sessionId }),
  PaperFrame: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('baseline'), sets: z.array(set).max(50) }),
    z.strictObject({ type: z.literal('set'), set: header }),
    z.strictObject({ type: z.literal('notes'), id: runId, notes: z.array(note).max(24) }),
    z.strictObject({ type: z.literal('pairs'), id: runId, pairs: z.array(pair).max(12) }),
    z.strictObject({ type: z.literal('remove'), id: runId }),
    /**
     * The Topic this document belongs to for the following source (product rule 7): the most recently used one in which it
     * was opened, asked about or marked. Sent after the baseline and on change.
     */
    z.strictObject({ type: z.literal('topic'), topic: z.strictObject({ topicId: sessionId, title: z.string().max(500) }).nullable() }),
  ]),
  /**
   * The click is the explicit send: one message into `target` (a new Topic named after the document for `new`). A
   * repeated `requestId`, or a click while a run of the same kind on the same edition is going on, returns that run and
   * never sends again. While the target Topic is answering the click is refused with `running`; nothing is queued.
   */
  PaperStart: z.strictObject({
    requestId: z.uuid(),
    language: z.enum(['zh', 'en']).optional(),
    handle: z.uuid(),
    sourceId: sessionId,
    target,
    kind: z.enum(['notes', 'code']),
    pages: z.tuple([page, page]),
    /** For `code`: passages the user picked, by validated selection; none: the model chooses. */
    selections: z.array(z.uuid()).max(12).optional(),
    /** For `code`: folder inside `root` (default `source`, the workspace of the source conversation). */
    folder: z.string().max(4096).optional(),
    root: set.shape.root,
  }),
  PaperStarted: z.discriminatedUnion('accepted', [
    /** `set` is the run as it stands, so the page can show it before its stream catches up. */
    /** `elsewhere`: the run already writing this kind and edition belongs to another conversation; show it, but never link its Topic to this source. */
    z.strictObject({ accepted: z.literal(true), topicId: sessionId, id: runId, set: header.optional(), elsewhere: z.literal(true).optional() }),
    z.strictObject({ accepted: z.literal(false), topicId: sessionId.optional(), reason: refusal }),
  ]),
  /** With `handle`, also the repository the document lies in, when that is not the source's folder. */
  PaperFolders: z.strictObject({ sourceId: sessionId, handle: z.uuid().optional() }),
  PaperFolderList: folderList.extend({ document: folderList.extend({ root: z.string() }).optional() }),
  /** What a start would do, for the start card. `topicId` is the Topic shown next to the document, if any; the plan fails ("Topic archived", "Topic gone") when that Topic may not take a run, as the start would. */
  PaperPlan: z.strictObject({ handle: z.uuid(), pages: z.tuple([page, page]), kind: set.shape.kind.optional(),
    selections: z.array(z.uuid()).max(12).optional(), folder: z.string().max(4096).optional(), root: set.shape.root,
    topicId: sessionId.optional() }),
  PaperPlanned: z.strictObject({
    /** Chosen pages without a text layer, among the first 40 of them. */
    pagesWithoutText: count,
    /** The model a start would use now, named on the panel; absent when none is available. */
    model: z.strictObject({ provider: z.string(), model: z.string() }).optional(),
    /** The Topic a start with this target would write into; absent: a new Topic named after the document. */
    topic: z.strictObject({ topicId: sessionId, title: z.string().max(500) }).optional(),
  }),
  PaperStop: runAddress,
  /** `false` when no run was going on. The set keeps its marks and becomes `stopped`. */
  PaperStopped: z.strictObject({ stopped: z.boolean() }),
  /** Remove one run with its marks; the Topic stays. */
  PaperRemove: runAddress,
  PaperRemoved: z.strictObject({ removed: z.boolean() }),
} as const

export const PAPER_METHODS = {
  paperFollow: { mode: 'stream', input: 'PaperFollow', result: 'PaperFrame' },
  paperStart: { mode: 'unary', input: 'PaperStart', result: 'PaperStarted' },
  paperFolders: { mode: 'unary', input: 'PaperFolders', result: 'PaperFolderList' },
  paperPlan: { mode: 'unary', input: 'PaperPlan', result: 'PaperPlanned' },
  paperStop: { mode: 'unary', input: 'PaperStop', result: 'PaperStopped' },
  paperRemove: { mode: 'unary', input: 'PaperRemove', result: 'PaperRemoved' },
} as const satisfies Record<string, MethodSpec>

export type NoteKind = typeof NOTE_KINDS[number]
export type PaperNote = z.infer<typeof note>
export type PaperPair = z.infer<typeof pair>
export type PaperSet = z.infer<typeof set>
export type PaperHeader = z.infer<typeof header>
export type PaperFrame = z.infer<typeof PAPER_SCHEMAS.PaperFrame>
export type PaperStart = z.infer<typeof PAPER_SCHEMAS.PaperStart>
export type PaperStarted = z.infer<typeof PAPER_SCHEMAS.PaperStarted>
export type PaperPlanned = z.infer<typeof PAPER_SCHEMAS.PaperPlanned>
export type PaperFolderList = z.infer<typeof PAPER_SCHEMAS.PaperFolderList>
