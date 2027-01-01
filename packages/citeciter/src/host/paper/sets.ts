import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Edition } from '@citeciter/reader'
import { z } from 'zod'
import { paperSetSchema, paperUpdateSchema, type PaperFrame, type PaperHeader, type PaperRecord, type PaperSet } from '../../shared/paper.ts'
import type { TopicHost } from '../feature.ts'
import { atomic, directory, readJson, Serial } from '../reader/files.ts'
import { contextFile } from './code.ts'
import { pageNumbers } from './notes.ts'

const limit = 8 * 1024 * 1024
/** Ids of the runs the owner removed from a Topic. The log still names them, so a restored Topic must not rebuild them. */
export const removedSchema = z.strictObject({ ids: z.array(z.uuid()).max(20_000) })
/** What a logged `paper_note` or `paper_code` result adds to its run. */
export const delta = paperUpdateSchema
export type Delta = z.infer<typeof delta>
type Listener = (frame: PaperFrame, documentId: string, revision: string) => void

/** One run: its Topic and its id. */
export interface RunAddress { readonly topicId: string; readonly id: string }
/** The run a paper Topic of alpha.3 or earlier was made for; it has the Topic's id and lies beside the later runs. */
const oldRun = (address: RunAddress) => address.id === address.topicId

/**
 * What a run may hold: its edition and pages. A spoken run grows: each page it reads joins `selectedPages`, so `pages`
 * and `selectedPages` of the set follow the run, not the other way round.
 */
export interface RunGrant extends Pick<PaperRecord, 'kind' | 'documentId' | 'revision' | 'pages' | 'selectedPages' | 'limit' | 'folder'> {
  readonly root?: PaperSet['root']
  /** Pages join the run as they are read (a run the model started itself). */
  readonly growing?: boolean
  /** When the run began; a set the log rebuilds keeps it. */
  readonly createdAt?: number
}

/** What a live run reports besides its marks. */
export interface RunFacts {
  readonly reason: PaperSet['reason']
  searched(): Promise<string[]>
  readonly reading: readonly number[]
  readonly tokens: number
}

/** `paper.json` of an old paper Topic: its set, without the id. It is only read. */
const oldFile = paperSetSchema.omit({ id: true })

function meta(set: PaperSet): PaperHeader {
  const { notes: _notes, pairs: _pairs, ...rest } = set
  return rest
}

function blank(address: RunAddress, grant: RunGrant, createdAt: number): PaperSet {
  return { id: address.id, topicId: address.topicId, kind: grant.kind, documentId: grant.documentId, revision: grant.revision, createdAt,
    ...(grant.limit && { limit: grant.limit }), ...(grant.folder && { folder: grant.folder }), ...(grant.root && { root: grant.root }),
    pages: grant.pages, ...(grant.selectedPages && { selectedPages: grant.selectedPages }), done: [], state: 'writing', notes: [], pairs: [] }
}

/** Persisted projections, not a second in-memory Topic registry. A cold baseline reads only the sets of the edition. A
 * slow subscriber resyncs instead of losing deltas. */
export class PaperSets {
  readonly #host: TopicHost
  readonly #listeners = new Set<Listener>()
  readonly #serial = new Serial()
  /** Removed run ids per Topic, read once from `paper/removed.json`. */
  readonly #removed = new Map<string, Promise<Set<string>>>()
  constructor(host: TopicHost) { this.#host = host }
  #folder(topicId: string) { return join(this.#host.assetsDir(topicId), 'paper') }
  #tombstones(topicId: string): Promise<Set<string>> {
    let ids = this.#removed.get(topicId)
    if (!ids) {
      ids = readJson(join(this.#folder(topicId), 'removed.json'), removedSchema)
        .then(file => new Set(file.ids), (_missingOrDamaged: unknown) => new Set<string>())
      this.#removed.set(topicId, ids)
    }
    return ids
  }
  /** The owner removed this run; its set and index entry stay gone whatever the log says. */
  async removed(address: RunAddress): Promise<boolean> {
    return (await this.#tombstones(address.topicId)).has(address.id)
  }
  #file(address: RunAddress) {
    if (oldRun(address)) return join(this.#host.assetsDir(address.topicId), 'paper.json')
    return join(this.#folder(address.topicId), `${z.uuid().parse(address.id)}.json`)
  }
  /** The grant of a run from the catalog; a live run passes its own. */
  grant(address: RunAddress): RunGrant | undefined {
    return this.#host.topicRuns(address.topicId).find(run => run.id === address.id)
  }
  #origin(set: PaperSet): PaperSet {
    const topic = this.#host.topic(set.topicId)
    return topic ? { ...set, origin: { sourceId: topic.sourceId, title: topic.title } } : set
  }
  #emit(set: PaperSet, frame: PaperFrame) {
    for (const fn of this.#listeners) fn(frame, set.documentId, set.revision)
  }
  #header(set: PaperSet): PaperFrame { return { type: 'set', set: meta(this.#origin(set)) } }
  async #load(address: RunAddress): Promise<PaperSet> {
    const file = this.#file(address)
    return oldRun(address) ? { ...await readJson(file, oldFile, limit), id: address.id } : readJson(file, paperSetSchema, limit)
  }
  async #read(address: RunAddress, grant: RunGrant): Promise<PaperSet> {
    const set = await this.#load(address)
    if (set.id !== address.id || set.topicId !== address.topicId || set.documentId !== grant.documentId || set.revision !== grant.revision ||
      set.kind !== grant.kind) throw new Error('Paper edition changed')
    delete set.origin
    return set
  }
  async #write(address: RunAddress, set: PaperSet) {
    const { origin: _origin, ...rest } = set
    return atomic(this.#file(address), rest, limit)
  }
  /** Write the empty set of a new run; an existing set is kept, so a replayed start changes nothing. */
  async initialize(address: RunAddress, grant: RunGrant, createdAt = Date.now()) {
    await directory(this.#host.assetsDir(address.topicId))
    await directory(this.#folder(address.topicId))
    return this.#serial.run(async () => {
      if (await this.removed(address)) return
      const existing = await this.#read(address, grant).catch((_missing: unknown) => undefined)
      if (!existing) await this.#write(address, blank(address, grant, createdAt))
    })
  }
  announce(address: RunAddress) {
    return this.#serial.run(async () => {
      const grant = this.grant(address)
      if (!grant) return
      const set = await this.#read(address, grant)
      const frame = this.#header(set)
      this.#emit(set, frame)
      return frame.type === 'set' ? frame.set : undefined
    })
  }
  /** The set as a follow would show it now; a writing set without a live run is shown as stopped. */
  current(address: RunAddress, live: (address: RunAddress) => boolean) {
    return this.#serial.run(async () => {
      const grant = this.grant(address)
      const set = grant && await this.#read(address, grant).catch((_badProjection: unknown) => undefined)
      if (!set) return undefined
      if (set.state === 'writing' && !live(address)) set.state = 'stopped'
      return meta(this.#origin(set))
    })
  }
  /**
   * Only successfully committed tool results enter a set. A page may be submitted again: marks and pairs replace by id,
   * so replaying a log is idempotent. A run may mark any page, and a mark may stand on the submitted page or a neighbour.
   * `live` is the grant of a live run; without it the catalog's counts.
   */
  apply(address: RunAddress, updates: readonly Delta[], state?: PaperSet['state'], run?: RunFacts, live?: RunGrant) {
    return this.#serial.run(async () => {
      const grant = live ?? this.grant(address)
      if (!grant) return
      // A live run whose set is missing (the log rebuilds it after a crash) starts from an empty one.
      const set = await this.#read(address, grant).catch(async (error: unknown) => {
        if (!live) throw error
        if (await this.removed(address)) return undefined
        await directory(this.#folder(address.topicId))
        return blank(address, grant, grant.createdAt ?? Date.now())
      })
      if (!set) return
      const completed = set.done.length
      const frames: PaperFrame[] = []
      let moved = false
      for (const update of updates) {
        const { page, notes, pairs } = update
        const near = (other: number) => Math.abs(other - page) <= 1
        const places = [...notes.map(n => n.place), ...pairs.flatMap(p => p.place ?? [])]
        if ((grant.kind === 'notes' && pairs.length) || (grant.kind === 'code' && notes.length) || pairs.some(p => !near(p.page)) ||
          places.some(({ anchor: a }) => a.documentId !== grant.documentId || a.revision !== grant.revision ||
            a.parts[0]?.kind !== 'page' || a.parts.some(part => part.kind !== 'page' || !near(part.page)))) continue
        if (!set.done.includes(page)) set.done.push(page)
        const same = <T extends { id: string }>(list: T[], item: T) => JSON.stringify(list.find(known => known.id === item.id)) === JSON.stringify(item)
        const newNotes = notes.filter(note => !same(set.notes, note)), newPairs = pairs.filter(pair => !same(set.pairs, pair))
        const ids = new Set([...newNotes, ...newPairs].map(item => item.id))
        if (ids.size) { set.notes = [...set.notes.filter(n => !ids.has(n.id)), ...newNotes]; set.pairs = [...set.pairs.filter(p => !ids.has(p.id)), ...newPairs]; moved = true }
        if (update.remark && update.remark !== set.remark) { set.remark = update.remark; moved = true }
        if (newNotes.length) frames.push({ type: 'notes', id: address.id, notes: newNotes })
        if (newPairs.length) frames.push({ type: 'pairs', id: address.id, pairs: newPairs })
      }
      const prior = set.state
      // Pages a run marked outside what was asked join its pages, so the set covers them.
      const asked = grant.growing ? grant.selectedPages ?? [] : pageNumbers(grant)
      if (grant.growing || set.done.some(page => !asked.includes(page))) {
        const pages = [...new Set([...asked, ...set.done])].sort((a, b) => a - b)
        if (pages.length && pages.join() !== (set.selectedPages ?? []).join()) {
          set.selectedPages = pages; set.pages = [pages[0]!, pages.at(-1)!]; moved = true
        }
      }
      if (run && set.state === 'writing') {
        const reading = run.reading.filter(page => !set.done.includes(page))
        if (reading.join() !== (set.reading ?? []).join() || run.tokens !== (set.tokens ?? 0)) moved = true
        if (reading.length) set.reading = reading
        else delete set.reading
        if (run.tokens) set.tokens = run.tokens
      }
      if (state && set.state === 'writing') {
        const empty = grant.kind === 'code' && !set.pairs.length
        if (grant.growing) {
          // A run the model started holds the pages it finished; a page it only looked at is not part of it.
          if (set.done.length) { set.selectedPages = [...set.done].sort((a, b) => a - b); set.pages = [set.selectedPages[0]!, set.selectedPages.at(-1)!] }
          set.state = state === 'ready' && !set.done.length ? 'failed' : state
        } else set.state = state === 'ready' && !empty && !pageNumbers(grant).every(page => set.done.includes(page)) ? 'failed' : state
        if (run?.reason) set.reason = run.reason
        if (empty && state === 'ready' && run) set.searched = await run.searched().catch((_unavailable: unknown) => [])
        delete set.reading
      }
      if (completed === set.done.length && prior === set.state && !moved) return
      set.done.sort((a, b) => a - b)
      if (!this.grant(address) && !live) return
      await this.#write(address, set)
      this.#emit(set, this.#header(set))
      for (const frame of frames) this.#emit(set, frame)
    })
  }
  /**
   * Remove one run: its id joins the tombstones before its files go, because the log still names it; followers drop it.
   * The log of an old paper Topic names no run, so that one needs no tombstone.
   */
  async removeRun(address: RunAddress) {
    await this.#serial.run(async () => {
      const grant = this.grant(address)
      const set = grant && await this.#read(address, grant).catch((_missing: unknown) => undefined)
      const ids = await this.#tombstones(address.topicId)
      if (!oldRun(address) && !ids.has(address.id)) {
        await directory(this.#folder(address.topicId))
        await atomic(join(this.#folder(address.topicId), 'removed.json'), { ids: [...ids, address.id] })
        ids.add(address.id)
      }
      const assets = this.#host.assetsDir(address.topicId)
      for (const file of [this.#file(address), oldRun(address) ? join(assets, 'paper-context.json') : contextFile(assets, address.id)]) await rm(file, { force: true })
      if (set) this.#emit(set, { type: 'remove', id: address.id })
    })
  }
  /** The Topic has already left the catalog. Never use a caller-supplied path or restore an agent. */
  async remove(topicId: string) {
    await this.#serial.settle()
    this.#removed.delete(topicId)
    const names = await readdir(this.#folder(topicId)).catch((_missing: unknown) => [] as string[])
    for (const id of [topicId, ...names.flatMap(name => /^([0-9a-f-]{36})\.json$/u.exec(name)?.[1] ?? [])]) {
      const set = await this.#load({ topicId, id }).catch((_missingOrDamaged: unknown) => undefined)
      if (set?.topicId === topicId && set.id === id) this.#emit(set, { type: 'remove', id })
    }
  }
  /** Every set of the edition, whichever Topic or source it comes from. */
  async *follow(edition: Edition, live: (address: RunAddress) => boolean, signal: AbortSignal): AsyncGenerator<PaperFrame> {
    await this.#host.ready()
    const queue: PaperFrame[] = []
    let reset = true, wake: (() => void) | undefined
    const visible = new Set<string>()
    const receive: Listener = (frame, doc, revision) => {
      if (doc !== edition.documentId || revision !== edition.revision || frame.type === 'baseline' || frame.type === 'topic') return
      const id = frame.type === 'set' ? frame.set.id : frame.id
      if (frame.type === 'remove') { if (!visible.delete(id)) return }
      else visible.add(id)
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
            const sets: PaperSet[] = []
            for (const row of this.#host.paperRuns(edition.documentId, edition.revision).slice(-50)) {
              signal.throwIfAborted()
              const address = { topicId: row.topicId, id: row.run.id }
              const grant = this.grant(address)
              const set = grant && await this.#read(address, grant).catch((_badProjection: unknown) => undefined)
              if (!set) continue
              if (set.state === 'writing' && !live(address)) set.state = 'stopped'
              sets.push(this.#origin(set)); visible.add(set.id)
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
