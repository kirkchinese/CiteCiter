import { join } from 'node:path'
import type { Edition } from '@citeciter/reader'
import { z } from 'zod'
import { paperSetSchema, type PaperFrame, type PaperRecord, type PaperSet } from '../../shared/paper.ts'
import type { TopicHost } from '../feature.ts'
import { atomic, directory, readJson, Serial } from '../reader/files.ts'
import { pageNumbers, within } from './notes.ts'

const limit = 8 * 1024 * 1024
export const delta = z.strictObject({ kind: z.literal('paper-update'), page: z.int().positive(),
  notes: paperSetSchema.shape.notes.max(8), pairs: paperSetSchema.shape.pairs.max(8) })
export type Delta = z.infer<typeof delta>
type Listener = (frame: PaperFrame, documentId: string, revision: string) => void

function header(set: PaperSet): PaperFrame {
  const { notes: _notes, pairs: _pairs, ...meta } = set
  return { type: 'set', set: meta }
}

function blank(topicId: string, paper: PaperRecord): PaperSet {
  return { topicId, kind: paper.kind, documentId: paper.documentId, revision: paper.revision, createdAt: Date.now(),
    ...(paper.limit && { limit: paper.limit }), ...(paper.folder && { folder: paper.folder }),
    pages: paper.pages, ...(paper.selectedPages && { selectedPages: paper.selectedPages }), done: [], state: 'writing', notes: [], pairs: [] }
}

/** Persisted projections, not a second in-memory Topic registry. A cold baseline reads only the
 * matching source and edition's own snapshots. A slow subscriber resyncs instead of losing deltas. */
export class PaperSets {
  readonly #host: TopicHost
  readonly #listeners = new Set<Listener>()
  readonly #serial = new Serial()
  constructor(host: TopicHost) { this.#host = host }
  #file(topicId: string) { return join(this.#host.assetsDir(topicId), 'paper.json') }
  #emit(set: PaperSet, frame: PaperFrame) {
    for (const fn of this.#listeners) fn(frame, set.documentId, set.revision)
  }
  async #read(topicId: string, record: PaperRecord) {
    const set = await readJson(this.#file(topicId), paperSetSchema, limit)
    if (set.topicId !== topicId || set.documentId !== record.documentId || set.revision !== record.revision || set.kind !== record.kind ||
      set.pages[0] !== record.pages[0] || set.pages[1] !== record.pages[1] || set.selectedPages?.join() !== record.selectedPages?.join())
      throw new Error('Paper edition changed')
    return set
  }
  async initialize(topicId: string, paper: PaperRecord) {
    await directory(this.#host.assetsDir(topicId))
    await atomic(this.#file(topicId), blank(topicId, paper), limit)
  }
  announce(topicId: string) {
    return this.#serial.run(async () => {
      const paper = this.#host.paperTopic(topicId)
      if (!paper) return
      const set = await this.#read(topicId, paper)
      this.#emit(set, header(set))
    })
  }
  /** Only successfully committed tool results enter a set. Replaying a log is idempotent by page. */
  apply(topicId: string, updates: readonly Delta[], state?: PaperSet['state'], reason?: PaperSet['reason'], searched?: () => Promise<string[]>) {
    return this.#serial.run(async () => {
      const record = this.#host.paperTopic(topicId)
      if (!record) return
      const set = await this.#read(topicId, record)
      const completed = set.done.length
      const frames: PaperFrame[] = []
      for (const update of updates) {
        const { page, notes, pairs } = update
        if (!within(record, page) || set.done.includes(page)) continue
        const places = [...notes.map(n => n.place), ...pairs.flatMap(p => p.place ?? [])]
        if ((record.kind === 'notes' && pairs.length) || (record.kind === 'code' && notes.length) || pairs.some(p => p.page !== page) ||
          places.some(({ anchor: a }) => a.documentId !== record.documentId || a.revision !== record.revision ||
            a.parts[0]?.kind !== 'page' || a.parts[0].page !== page || a.parts.some(part => part.kind !== 'page' ||
              !within(record, part.page) || (part.page !== page && (record.kind !== 'code' || part.page !== page + 1))))) continue
        set.done.push(page); set.notes.push(...notes); set.pairs.push(...pairs)
        if (notes.length) frames.push({ type: 'notes', topicId, notes })
        if (pairs.length) frames.push({ type: 'pairs', topicId, pairs })
      }
      const prior = set.state
      if (state && set.state === 'writing') {
        const empty = record.kind === 'code' && !set.pairs.length
        set.state = state === 'ready' && !empty && set.done.length !== pageNumbers(record).length ? 'failed' : state
        if (reason) set.reason = reason
        if (empty && state === 'ready' && searched) set.searched = await searched().catch((_unavailable: unknown) => [])
      }
      if (completed === set.done.length && prior === set.state) return
      set.done.sort((a, b) => a - b)
      if (!this.#host.paperTopic(topicId)) return
      await atomic(this.#file(topicId), set, limit)
      this.#emit(set, header(set))
      for (const frame of frames) this.#emit(set, frame)
    })
  }
  async remove(topicId: string) {
    await this.#serial.settle()
    // The Topic has already left the catalog. Never use a caller-supplied path or restore an agent.
    const set = await readJson(this.#file(topicId), paperSetSchema, limit).catch((_missing: unknown) => undefined)
    if (set?.topicId === topicId) this.#emit(set, { type: 'remove', topicId })
  }
  async *follow(sourceId: string, edition: Edition, signal: AbortSignal): AsyncGenerator<PaperFrame> {
    await this.#host.ready()
    const queue: PaperFrame[] = []
    let reset = true, wake: (() => void) | undefined
    const visible = new Set<string>()
    const receive: Listener = (frame, doc, revision) => {
      if (doc !== edition.documentId || revision !== edition.revision || frame.type === 'baseline') return
      const id = frame.type === 'set' ? frame.set.topicId : frame.topicId
      if (frame.type === 'remove') { if (!visible.delete(id)) return }
      else if (!visible.has(id)) {
        if (!this.#host.paperTopics(sourceId).some(r => r.topicId === id)) return
        visible.add(id)
      }
      if (queue.length >= 64 || visible.size > 50) { reset = true; queue.length = 0 }
      if (!reset) queue.push(frame)
      wake?.()
    }
    const abort = () => wake?.()
    signal.addEventListener('abort', abort, { once: true })
    this.#listeners.add(receive)
    try {
      while (!signal.aborted) {
        if (reset) {
          const sets = await this.#serial.run(async () => {
            visible.clear()
            const selected = this.#host.paperTopics(sourceId).filter(({ paper }) =>
              paper.documentId === edition.documentId && paper.revision === edition.revision).slice(-50)
            const sets: PaperSet[] = []
            for (const { topicId, paper } of selected) {
              signal.throwIfAborted()
              const set = await this.#read(topicId, paper).catch((_badProjection: unknown) => undefined)
              if (!set || !this.#host.paperTopic(topicId)) continue
              if (set.state === 'writing' && !this.#host.resident(topicId)) set.state = 'stopped'
              sets.push(set); visible.add(topicId)
            }
            reset = false
            return sets.sort((a, b) => b.createdAt - a.createdAt)
          })
          if (!signal.aborted) yield { type: 'baseline', sets }
          continue
        }
        if (!queue.length) await new Promise<void>(resolve => { wake = resolve })
        if (queue.length) yield queue.shift()!
      }
    } finally { this.#listeners.delete(receive); signal.removeEventListener('abort', abort) }
  }
  settle() { return this.#serial.settle() }
}
