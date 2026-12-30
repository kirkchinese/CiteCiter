/**
 * Topic catalog. {@link TopicStore} keeps one durable record per Topic in `<root>/catalog` (atomic writes, one bad
 * file is quarantined and never blocks the others, deletion markers survive a crash, deleted Topics leave an
 * identity-only receipt). {@link TopicRows} holds the rows the browser sees and fans changes out to `topics`
 * streams, one frame per change. Neither class scans session storage; the store lists its own folder once.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, open, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { codeOriginSchema } from '../shared/code.ts'
import { paperRecordSchema, paperRunSchema } from '../shared/paper.ts'
import { sessionIdSchema, titleSourceSchema, topicFacts, type TopicsFrame, type TopicsInput, type TopicSummary } from '../shared/protocol.ts'
import { movePath } from './move-path.ts'

/** Durable record of one Topic. Running and attention are live state and never stored. */
export const topicRecordSchema = z.object({
  version: z.literal(1),
  topicId: sessionIdSchema,
  sourceId: sessionIdSchema,
  sourceCwd: z.string().min(1).max(4096),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  archivedAt: z.number().int().nonnegative().nullable(),
  title: z.object({ text: z.string().max(500), source: titleSourceSchema }),
  ...topicFacts,
  code: z.object({ origin: codeOriginSchema, requestId: z.uuid() }).optional(),
  paper: paperRecordSchema.optional(),
  /**
   * Runs (marks, comparisons) of an ordinary Topic. An index only: old releases drop it when they rewrite the record,
   * so loading rebuilds it from the sets in the Topic's assets.
   */
  papers: z.array(paperRunSchema).max(1000).optional(),
  /** Model the Topic last answered with; `model` stays the one it was created with. */
  lastModel: z.object({ provider: z.string().min(1).max(200), model: z.string().min(1).max(200) }).optional(),
  model: z.object({ provider: z.string().min(1).max(200), model: z.string().min(1).max(200), reasoningEffort: z.string().min(1).max(64).optional() }).optional(),
  /** The document a Topic reads; `revision` is a reader edition number or a SHA-256 content digest. */
  document: z.object({
    documentId: z.string().min(1).max(200),
    revision: z.union([z.number().int().nonnegative(), z.string().regex(/^[0-9a-f]{64}$/u)]),
    title: z.string().max(500).optional(),
  }).optional(),
  migratedFrom: z.object({ kind: z.string().min(1).max(64), path: z.string().min(1).max(4096) }).optional(),
})
export type TopicRecord = z.infer<typeof topicRecordSchema>

/** Identity-only receipt of a deleted Topic, so "deleted" stays answerable. */
export const deletionReceiptSchema = z.object({
  version: z.literal(1),
  topicId: sessionIdSchema,
  sourceId: sessionIdSchema,
  deletedAt: z.number().int().nonnegative(),
})
export type DeletionReceipt = z.infer<typeof deletionReceiptSchema>

/** A catalog file that could not be read, moved aside so the others load. */
export interface QuarantinedRecord {
  readonly file: string
  readonly reason: string
}

/** What one load of the catalog folder found. */
export interface CatalogLoad {
  readonly records: readonly TopicRecord[]
  /** Topics whose deletion started but did not finish; finish it before using them. */
  readonly deleting: readonly TopicRecord[]
  readonly quarantined: readonly QuarantinedRecord[]
  /** Files of a newer record version, left untouched. */
  readonly newer: readonly string[]
}

const RECORD_SUFFIX = '.json'
const DELETING_SUFFIX = '.deleting.json'

/**
 * File stem of a Topic id. Host-minted ids (`session-<uuid>`) are kept verbatim; anything else is encoded.
 * @param topicId - Topic id.
 * @returns a file name stem without separators.
 */
export function fileStem(topicId: string): string {
  return /^[A-Za-z0-9._-]+$/u.test(topicId) && !topicId.startsWith('.') ? topicId : `~${encodeURIComponent(topicId)}`
}

/**
 * Write a file atomically: a unique sibling is written, synced and renamed over the target.
 * @param file - target path.
 * @param text - complete content.
 */
export async function writeFileAtomic(file: string, text: string): Promise<void> {
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    const handle = await open(temporary, 'wx', 0o600)
    try {
      await handle.writeFile(text, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await movePath(temporary, file)
  } catch (error: unknown) {
    await rm(temporary, { force: true })
    throw error
  }
}

/**
 * Durable Topic records under `<root>/catalog`, deletion markers next to them and receipts under
 * `<root>/receipts/deleted`. Writes to one Topic are serialized, and record writes waiting behind another become one.
 */
export class TopicStore {
  readonly #catalogDir: string
  readonly #receiptsDir: string
  readonly #queues = new Map<string, Promise<void>>()
  /** A record write queued and not yet started, per Topic; a later write replaces its text and shares its promise. */
  readonly #waiting = new Map<string, { text: string; done?: Promise<void> }>()
  #dir: Promise<unknown> | undefined

  /** @param root - Citer's data root. */
  constructor(root: string) {
    this.#catalogDir = join(root, 'catalog')
    this.#receiptsDir = join(root, 'receipts', 'deleted')
  }

  /**
   * List the catalog folder once and parse every record.
   * @returns the records, unfinished deletions, quarantined files and newer-version files.
   */
  async load(): Promise<CatalogLoad> {
    await this.#ensureDir()
    const names = await readdir(this.#catalogDir)
    const records: TopicRecord[] = []
    const deleting: TopicRecord[] = []
    const quarantined: QuarantinedRecord[] = []
    const newer: string[] = []
    const markers = new Set(names.filter(name => name.endsWith(DELETING_SUFFIX)).map(name => name.slice(0, -DELETING_SUFFIX.length)))
    for (const name of names) {
      if (!name.endsWith(RECORD_SUFFIX) || name.endsWith(DELETING_SUFFIX)) continue
      const stem = name.slice(0, -RECORD_SUFFIX.length)
      const file = join(this.#catalogDir, name)
      let value: unknown
      try {
        value = JSON.parse(await readFile(file, 'utf8'))
      } catch (error: unknown) {
        quarantined.push(await this.#quarantine(file, `unreadable: ${String(error)}`))
        continue
      }
      const version = typeof value === 'object' && value !== null ? (value as { version?: unknown }).version : undefined
      if (typeof version === 'number' && version > 1) {
        newer.push(file)
        continue
      }
      const parsed = topicRecordSchema.safeParse(value)
      if (!parsed.success || fileStem(parsed.data.topicId) !== stem) {
        quarantined.push(await this.#quarantine(file, parsed.success ? 'file name does not match the Topic id' : parsed.error.message))
        continue
      }
      ;(markers.has(stem) ? deleting : records).push(parsed.data)
      markers.delete(stem)
    }
    for (const stem of markers) {
      // A marker without its record: the record was already removed, only the marker remains.
      await rm(join(this.#catalogDir, `${stem}${DELETING_SUFFIX}`), { force: true })
    }
    return { records, deleting, quarantined, newer }
  }

  /**
   * Store one record. A write still waiting for an earlier one is replaced by this newer, complete record.
   * @param record - the complete record.
   */
  write(record: TopicRecord): Promise<void> {
    const text = `${JSON.stringify(topicRecordSchema.parse(record), null, 2)}\n`
    const { topicId } = record
    const waiting = this.#waiting.get(topicId)
    if (waiting?.done) { waiting.text = text; return waiting.done }
    const entry: { text: string; done?: Promise<void> } = { text }
    this.#waiting.set(topicId, entry)
    entry.done = this.#serial(topicId, async () => {
      if (this.#waiting.get(topicId) === entry) this.#waiting.delete(topicId)
      await this.#ensureDir()
      await writeFileAtomic(this.#recordFile(topicId), entry.text)
    })
    return entry.done
  }

  /**
   * Mark a Topic as being deleted, so a crash mid-deletion resumes on the next load.
   * @param record - the Topic's record.
   */
  markDeleting(record: TopicRecord): Promise<void> {
    const text = `${JSON.stringify({ version: 1, topicId: record.topicId, startedAt: Date.now() })}\n`
    return this.#serial(record.topicId, async () => {
      await this.#ensureDir()
      await writeFileAtomic(this.#markerFile(record.topicId), text)
    })
  }

  /**
   * Finish a deletion: write the receipt, then remove the record and its marker.
   * @param record - the deleted Topic's record.
   * @param deletedAt - deletion time.
   */
  finishDeleting(record: TopicRecord, deletedAt: number): Promise<void> {
    const receipt: DeletionReceipt = { version: 1, topicId: record.topicId, sourceId: record.sourceId, deletedAt }
    return this.#serial(record.topicId, async () => {
      await mkdir(this.#receiptsDir, { recursive: true })
      await writeFileAtomic(join(this.#receiptsDir, `${fileStem(record.topicId)}.json`), `${JSON.stringify(receipt)}\n`)
      await rm(this.#recordFile(record.topicId), { force: true })
      await rm(this.#markerFile(record.topicId), { force: true })
    })
  }

  /**
   * Receipt of a deleted Topic.
   * @param topicId - Topic id.
   * @returns the receipt, or `undefined` when none is readable.
   */
  async receipt(topicId: string): Promise<DeletionReceipt | undefined> {
    try {
      const parsed = deletionReceiptSchema.safeParse(JSON.parse(await readFile(join(this.#receiptsDir, `${fileStem(topicId)}.json`), 'utf8')))
      return parsed.success && parsed.data.topicId === topicId ? parsed.data : undefined
    } catch (_missing: unknown) {
      // No receipt (or an unreadable one) means the deletion is not on record.
      return undefined
    }
  }

  /** A stripped record with an unreadable scope must not be loaded as a general-purpose Topic. */
  async quarantineKind(topicId: string): Promise<void> {
    await this.#quarantine(this.#recordFile(topicId), 'Cannot recover the Topic kind')
  }

  /** Create the catalog folder once per store. */
  #ensureDir(): Promise<unknown> {
    return this.#dir ??= mkdir(this.#catalogDir, { recursive: true })
  }

  #recordFile(topicId: string): string {
    return join(this.#catalogDir, `${fileStem(topicId)}${RECORD_SUFFIX}`)
  }

  #markerFile(topicId: string): string {
    return join(this.#catalogDir, `${fileStem(topicId)}${DELETING_SUFFIX}`)
  }

  async #quarantine(file: string, reason: string): Promise<QuarantinedRecord> {
    const dir = join(this.#catalogDir, 'quarantine')
    await mkdir(dir, { recursive: true })
    const target = join(dir, `${Date.now()}-${file.slice(this.#catalogDir.length + 1)}`)
    await movePath(file, target)
    return { file: target, reason }
  }

  #serial(topicId: string, operation: () => Promise<void>): Promise<void> {
    const run = (this.#queues.get(topicId) ?? Promise.resolve()).then(operation)
    const settled = run.then(() => undefined, () => undefined)
    this.#queues.set(topicId, settled)
    void settled.then(() => {
      if (this.#queues.get(topicId) === settled) this.#queues.delete(topicId)
    })
    return run
  }
}

type RowChange =
  | { readonly type: 'upsert'; readonly topic: TopicSummary; readonly previous: TopicSummary | undefined }
  | { readonly type: 'remove'; readonly topic: TopicSummary }
  | { readonly type: 'active'; readonly sourceId: string; readonly topicId: string | null }

/**
 * Display order of rows by last activity, including answers that completed in the background.
 * @param a - one row.
 * @param b - another row of the same source.
 * @returns whether `a` was used more recently than `b`.
 */
function newer(a: TopicSummary, b: TopicSummary): boolean {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt
  return a.topicId > b.topicId
}

/** Product rule 7 follows explicit use; a background completion must not redirect the next Ask. */
function moreRecentlyUsed(a: TopicSummary, b: TopicSummary): boolean {
  const left = a.usedAt ?? a.updatedAt
  const right = b.usedAt ?? b.updatedAt
  if (left !== right) return left > right
  return a.createdAt !== b.createdAt ? a.createdAt > b.createdAt : a.topicId > b.topicId
}

/** Whether quotes and questions of a conversation may go into this Topic of it. */
const canBeActive = (topic: TopicSummary): boolean => !topic.archived && !topic.deletionPending && !topic.standalone

/** In-memory Topic rows grouped by source Session, with the active Topic of each source derived from them. */
export class TopicRows {
  readonly #rows = new Map<string, TopicSummary>()
  readonly #bySource = new Map<string, Set<string>>()
  readonly #active = new Map<string, string>()
  readonly #listeners = new Set<(change: RowChange) => void>()

  /**
   * Insert or replace one row.
   * @param topic - the complete row.
   */
  upsert(topic: TopicSummary): void {
    const previous = this.#rows.get(topic.topicId)
    if (previous !== undefined && previous.sourceId !== topic.sourceId) throw new Error(`Topic "${topic.topicId}" cannot move to another source`)
    this.#rows.set(topic.topicId, topic)
    let ids = this.#bySource.get(topic.sourceId)
    if (ids === undefined) this.#bySource.set(topic.sourceId, ids = new Set())
    ids.add(topic.topicId)
    this.#emit({ type: 'upsert', topic, previous })
    const activeId = this.#active.get(topic.sourceId)
    const eligible = canBeActive(topic)
    if (activeId === topic.topicId) {
      // The incumbent only needs a replacement if it left the pool or lost rank.
      if (!eligible || (previous !== undefined && moreRecentlyUsed(previous, topic))) this.#refreshActive(topic.sourceId)
    } else if (eligible && (activeId === undefined || moreRecentlyUsed(topic, this.#rows.get(activeId)!))) {
      this.#setActive(topic.sourceId, topic.topicId)
    }
  }

  /**
   * Remove one row.
   * @param topicId - Topic to forget.
   */
  remove(topicId: string): void {
    const topic = this.#rows.get(topicId)
    if (topic === undefined) return
    this.#rows.delete(topicId)
    const ids = this.#bySource.get(topic.sourceId)
    ids?.delete(topicId)
    if (ids?.size === 0) this.#bySource.delete(topic.sourceId)
    if (this.#active.get(topic.sourceId) === topicId) this.#refreshActive(topic.sourceId)
    this.#emit({ type: 'remove', topic })
  }

  /**
   * One row.
   * @param topicId - Topic id.
   * @returns the row, or `undefined` when unknown.
   */
  get(topicId: string): TopicSummary | undefined {
    return this.#rows.get(topicId)
  }

  /**
   * The Topic that `prepare({ target: 'active' })` reuses: the most recently used unarchived Topic of a source.
   * @param sourceId - source Session.
   * @returns its id, or `undefined` when the source has none.
   */
  active(sourceId: string): string | undefined {
    return this.#active.get(sourceId)
  }

  /**
   * Rows of one source.
   * @param sourceId - source Session.
   * @param includeArchived - whether archived Topics are listed.
   * @returns the matching rows, most recently used first.
   */
  list(sourceId: string, includeArchived: boolean): TopicSummary[] {
    const rows: TopicSummary[] = []
    for (const topicId of this.#bySource.get(sourceId) ?? []) {
      const topic = this.#rows.get(topicId)
      if (topic !== undefined && (includeArchived || !topic.archived)) rows.push(topic)
    }
    return rows.sort((a, b) => (newer(a, b) ? -1 : 1))
  }

  /**
   * Follow one source, or every source when `input.sourceId` is absent: a baseline, then one frame per change, until
   * `signal` aborts. Built from the rows in memory, never from logs; a stream of every source sends no `active` frames.
   * @param input - source and archive filter.
   * @param signal - stream lifetime.
   * @yields `baseline`, then `upsert`, `remove` and `active` frames.
   */
  async *follow(input: TopicsInput, signal: AbortSignal): AsyncGenerator<TopicsFrame> {
    const { sourceId } = input
    const visible = (topic: TopicSummary): boolean => (sourceId === undefined || topic.sourceId === sourceId) && (input.includeArchived || !topic.archived)
    const queue: TopicsFrame[] = []
    let wake: (() => void) | undefined
    const push = (frame: TopicsFrame): void => {
      queue.push(frame)
      wake?.()
    }
    const listener = (change: RowChange): void => {
      switch (change.type) {
        case 'upsert':
          if (visible(change.topic)) push({ type: 'upsert', topic: change.topic })
          else if (change.previous !== undefined && visible(change.previous)) push({ type: 'remove', topicId: change.topic.topicId })
          return
        case 'remove':
          if (visible(change.topic)) push({ type: 'remove', topicId: change.topic.topicId })
          return
        case 'active':
          if (change.sourceId === sourceId) push({ type: 'active', topicId: change.topicId })
      }
    }
    const aborted = (): void => { wake?.() }
    this.#listeners.add(listener)
    signal.addEventListener('abort', aborted, { once: true })
    try {
      yield sourceId === undefined
        ? { type: 'baseline', topics: this.all(input.includeArchived), activeTopicId: null }
        : { type: 'baseline', topics: this.list(sourceId, input.includeArchived), activeTopicId: this.#active.get(sourceId) ?? null }
      while (!signal.aborted) {
        const frame = queue.shift()
        if (frame !== undefined) {
          yield frame
          continue
        }
        await new Promise<void>((resolve) => { wake = resolve })
        wake = undefined
      }
    } finally {
      this.#listeners.delete(listener)
      signal.removeEventListener('abort', aborted)
    }
  }

  /**
   * Rows of every source.
   * @param includeArchived - whether archived Topics are listed.
   * @returns the matching rows, most recently active first.
   */
  all(includeArchived: boolean): TopicSummary[] {
    const rows: TopicSummary[] = []
    for (const topic of this.#rows.values()) if (includeArchived || !topic.archived) rows.push(topic)
    return rows.sort((a, b) => (newer(a, b) ? -1 : 1))
  }

  /** Recompute the active Topic of one source and announce a change. O(Topics of that source). */
  #refreshActive(sourceId: string): void {
    let best: TopicSummary | undefined
    for (const topicId of this.#bySource.get(sourceId) ?? []) {
      const topic = this.#rows.get(topicId)
      if (topic !== undefined && canBeActive(topic) && (best === undefined || moreRecentlyUsed(topic, best))) best = topic
    }
    this.#setActive(sourceId, best?.topicId)
  }

  #setActive(sourceId: string, next: string | undefined): void {
    if (this.#active.get(sourceId) === next) return
    if (next === undefined) this.#active.delete(sourceId)
    else this.#active.set(sourceId, next)
    this.#emit({ type: 'active', sourceId, topicId: next ?? null })
  }

  #emit(change: RowChange): void {
    for (const listener of [...this.#listeners]) listener(change)
  }
}
