import { createHash } from 'node:crypto'
import { lstat, readFile, rename, rm } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { z } from 'zod'
import type { MigrationFrame, MigrationInput } from '../../shared/migration.ts'
import { topicRecordSchema, writeFileAtomic, type TopicRecord } from '../catalog.ts'
import type { TopicHost } from '../feature.ts'
import { absent, directory, readJson } from '../reader/files.ts'
import type { ReaderLibrary } from '../reader/library.ts'
import { detailsFor, migrateAssets } from './assets.ts'
import { discover, folder, type LegacyItem, type TopicItem } from './discover.ts'
import { copyLog } from './log.ts'

const receiptSchema = z.discriminatedUnion('kind', [
  z.strictObject({ version: z.literal(1), kind: z.literal('document'), id: z.uuid(), revision: z.string().regex(/^[a-f0-9]{64}$/u) }),
  z.strictObject({ version: z.literal(1), kind: z.literal('topic'), id: z.string().min(1), events: z.int().nonnegative(),
    repair: z.strictObject({ kind: z.literal('interrupted'), seq: z.int().nonnegative(), turn: z.int().positive() }).optional() }),
])
type Receipt = z.infer<typeof receiptSchema>
type Host = Pick<TopicHost, 'root' | 'assetsDir' | 'importTopic'>
type ItemResult = Omit<Extract<MigrationFrame, { type: 'item' }>, 'type' | 'index' | 'total' | 'kind' | 'id'>
function filename(kind: string, id: string) { return `${kind}-${createHash('sha256').update(id).digest('hex')}.json` }

async function exists(path: string) {
  try { await lstat(path); return true } catch (error) { if (!absent(error)) throw error; return false }
}

/** Explicit, cancellable migration. Construction, idle time and Topic restores never enumerate legacy storage. */
export class Migration {
  readonly #ctx: Context
  readonly #host: Host
  readonly #library: ReaderLibrary
  readonly #root: string
  readonly #shutdown = new AbortController()
  #busy = false
  #step: Promise<unknown> | undefined

  constructor(ctx: Context, host: Host, library: ReaderLibrary) {
    this.#ctx = ctx; this.#host = host; this.#library = library
    this.#root = join(host.root, 'migration')
  }

  async close() {
    this.#shutdown.abort()
    if (this.#step) await Promise.allSettled([this.#step])
  }

  /** The home tab checks only this one marker; discovery and resumption always require a click. */
  async status() {
    return { complete: await exists(join(this.#root, 'complete.json')) }
  }

  /** No concurrent copies, no server-side retry, no queued work after closing the stream. */
  async *run(input: MigrationInput, lifetime: AbortSignal): AsyncGenerator<MigrationFrame> {
    const signal = AbortSignal.any([lifetime, this.#shutdown.signal])
    signal.throwIfAborted()
    if (this.#busy) throw new Error('Citer migration already running')
    this.#busy = true
    try {
      yield { type: 'discovering' }
      const items = await (this.#step = discover(this.#host.root, signal))
      const counts = { pending: 0, copied: 0, already: 0, quarantined: 0 }
      signal.throwIfAborted()
      if (input.action === 'copy') await (this.#step = this.#prepare())
      let index = 0
      for (const item of items) {
        signal.throwIfAborted()
        const result = await (this.#step = this.#item(item, input.action === 'copy', signal))
        counts[result.status]++
        yield { type: 'item', index: ++index, total: items.length, kind: item.kind, id: item.id, ...result }
      }
      signal.throwIfAborted()
      if (input.action === 'copy' && counts.quarantined === 0) {
        await (this.#step = writeFileAtomic(join(this.#root, 'complete.json'), JSON.stringify({ version: 1, completedAt: Date.now() }) + '\n'))
      }
      yield { type: 'done', ...counts }
    } finally { this.#busy = false; this.#step = undefined }
  }

  async #prepare() {
    await directory(this.#host.root)
    await directory(this.#root)
    await directory(join(this.#root, 'receipts'))
    await directory(join(this.#root, 'quarantine'))
  }

  async #receipt(kind: Receipt['kind'], id: string) {
    try {
      const record = await readJson(join(this.#root, 'receipts', filename(kind, id)), receiptSchema, 4096)
      if (record.kind !== kind || record.id !== id) throw new Error('Migration receipt identity conflict')
      return record
    } catch (error) { if (!absent(error)) throw error; return undefined }
  }

  #file(kind: Receipt['kind'], id: string) {
    return join(this.#root, 'receipts', filename(kind, id))
  }

  async #item(item: LegacyItem, copy: boolean, signal: AbortSignal): Promise<ItemResult> {
    const path = this.#relative(item.path)
    const quarantine = join(this.#root, 'quarantine', filename(item.kind, path))
    try {
      if ('problem' in item) throw new Error(item.problem)
      const { kind, id } = item
      if (!copy && await exists(quarantine)) return { status: 'quarantined' }
      const receipt = await this.#receipt(kind, id)
      if (copy) await rm(quarantine, { force: true })
      if (receipt) return { status: 'already', ...(receipt.kind === 'topic' && { events: receipt.events }) }
      if (kind === 'topic') {
        if (await exists(join(this.#host.root, 'receipts', 'deleted', `${id}.json`)) ||
          await exists(join(this.#host.root, 'catalog', `${id}.deleting.json`))) return { status: 'already' }
        const path = join(this.#host.root, 'catalog', `${id}.json`)
        if (await exists(path)) {
          const record = await readJson(path, topicRecordSchema)
          if (record.topicId !== id || record.sourceId !== item.meta.sourceSessionId || record.migratedFrom?.path !== this.#relative(item.path)) {
            throw new Error('Existing Topic identity conflict')
          }
          // The catalog is the commit point: never re-read or replace a log that the user may already have continued.
          const receipt = this.#file(kind, id)
          if (copy && await exists(`${receipt}.pending`)) {
            const pending = await readJson(`${receipt}.pending`, receiptSchema, 4096)
            if (pending.kind !== 'topic' || pending.id !== id) throw new Error('Pending migration identity conflict')
            await rename(`${receipt}.pending`, receipt)
          }
          return { status: 'already' }
        }
      }
      if (!copy) return { status: 'pending' }
      signal.throwIfAborted()
      if (kind === 'topic') return await this.#topic(item, signal)
      const bytes = await readFile(join(item.path, 'content.txt'), { signal })
      if (bytes.length !== item.meta.size) throw new Error('Document size changed')
      const { edition } = await this.#library.importLegacy({ ...item.meta, bytes }, signal)
      await writeFileAtomic(this.#file(kind, id), JSON.stringify({ version: 1, kind, id, revision: edition.revision }) + '\n')
      return { status: 'copied' }
    } catch (error) {
      signal.throwIfAborted()
      if (copy) {
        const reason = 'problem' in item ? item.problem : error instanceof SyntaxError ? 'Invalid JSON' :
          error instanceof Error ? error.message.slice(0, 300) : 'Migration error'
        await writeFileAtomic(quarantine, JSON.stringify({ version: 1, kind: item.kind, path, reason }) + '\n')
      }
      return { status: 'quarantined' }
    }
  }

  #relative(path: string) { return relative(dirname(dirname(this.#host.root)), path).split(sep).join('/') }

  async #topic(item: TopicItem, signal: AbortSignal): Promise<ItemResult> {
    const { meta, id } = item
    const log = await copyLog(this.#root, item, this.#ctx, signal)
    await directory(join(this.#host.root, 'assets'))
    const { details, documentId, warning } = await migrateAssets(item, this.#host.assetsDir(id), this.#library, async key => {
      const receipt = await this.#receipt('document', key)
      return receipt?.kind === 'document' ? receipt.revision : undefined
    }, signal)
    const source = meta.cachedTitleSource
    const document = details.document
    const record: TopicRecord = {
      version: 1, topicId: id, sourceId: meta.sourceSessionId, sourceCwd: meta.sourceCwd,
      createdAt: meta.createdAt, updatedAt: meta.updatedAt, archivedAt: meta.archivedAt ?? null,
      title: { text: (meta.cachedTitle || meta.temporaryTitle || '').slice(0, 500),
        source: source === 'user' || source === 'provider' ? source : 'excerpt' },
      ...(meta.modelConfig && { model: meta.modelConfig }),
      ...(documentId && { document: { documentId, revision: document?.revision ?? 1, ...(document && { title: document.title.slice(0, 500) }) } }),
      migratedFrom: { kind: item.storage, path: this.#relative(item.path) },
    }
    signal.throwIfAborted()
    const receipt = this.#file('topic', id)
    await writeFileAtomic(`${receipt}.pending`, JSON.stringify({ version: 1, kind: 'topic', id, ...log }) + '\n')
    await this.#host.importTopic(record)
    await rename(`${receipt}.pending`, receipt)
    return { status: 'copied', events: log.events, ...(warning && { warning }) }
  }

  /** Topic ids are untrusted wire data; only a matching committed migration exposes recovery data. */
  async details(id: string) {
    if (!/^citeciter-[a-f\d-]{36}$/iu.test(id)) return {}
    const path = join(this.#host.root, 'catalog', `${id}.json`)
    if (!await exists(path) || !await folder(join(this.#host.root, 'assets'))) return {}
    const record = await readJson(path, topicRecordSchema)
    if (record.topicId !== id || !record.migratedFrom) return {}
    return detailsFor(this.#host.assetsDir(id))
  }
}
