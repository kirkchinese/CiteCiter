/** A tree is HEAD plus only the non-ignored dirty paths. Eight immutable sparse snapshots share a repository pool. */
import { createHash } from 'node:crypto'
import { setImmediate } from 'node:timers/promises'
import { lstat, mkdir, open, readFile, readdir, realpath, rm, unlink, utimes } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { z } from 'zod'
import { writeFileAtomic } from '../catalog.ts'
import { sensitive } from '../profile/store.ts'
import { CheckFailure, FILE_BYTES, OID, privatePath, validPath, type Status } from './git.ts'

const LIMIT = 12 * 1024 * 1024
const SLOTS = 8
const REF = /^[0-9a-f]{64}$/u
const fileSchema = z.object({ path: z.string().refine(validPath), stamp: z.string().max(256),
  kind: z.enum(['text', 'binary', 'omitted', 'deleted', 'submodule']), text: z.string().max(FILE_BYTES).optional() })
const snapshotSchema = z.object({ head: z.union([z.literal(''), z.string().regex(OID)]), files: z.array(fileSchema).max(20_000) })
const cursorSchema = z.object({ repo: z.string().regex(REF), key: z.string().regex(REF),
  sourceSeq: z.int().nonnegative(), topicSeq: z.int().nonnegative(), message: z.string().max(256) })
export type Entry = z.infer<typeof fileSchema>
export type Snapshot = z.infer<typeof snapshotSchema>
export type Cursor = z.infer<typeof cursorSchema>

export function identity(value: string): string { return createHash('sha256').update(value).digest('hex') }

export function within(root: string, file: string): boolean {
  const path = relative(root, file)
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`)
}

/** Never follow a symlink into a protected file, including an intermediate junction. */
async function capture(root: string, path: string, meta: string, prior: Entry | undefined, signal: AbortSignal): Promise<Entry> {
  signal.throwIfAborted()
  const full = resolve(root, path)
  const hidden = privatePath(path)
  try {
    const info = await lstat(full)
    const stamp = `${info.size}:${info.mtimeMs}:${info.ctimeMs}:${info.mode}:${meta}`
    if (hidden || info.size > FILE_BYTES || info.nlink > 1 && info.isFile()) return { path, stamp, kind: 'omitted' }
    if (info.isDirectory()) return { path, stamp: meta, kind: 'submodule' }
    if (!info.isFile() || relative(full, await realpath(full)) !== '') return { path, stamp, kind: 'omitted' }
    if (prior?.stamp === stamp) return prior
    const handle = await open(full, 'r')
    try {
      const now = await handle.stat()
      if (!now.isFile() || now.size !== info.size || now.ino !== info.ino || now.dev !== info.dev) return { path, stamp, kind: 'omitted' }
      const bytes = Buffer.alloc(now.size)
      const { bytesRead } = await handle.read(bytes, 0, now.size, 0)
      if (bytesRead !== now.size) return { path, stamp, kind: 'omitted' }
      const text = normalized(bytes)
      if (text === undefined) return { path, stamp, kind: 'binary' }
      if (sensitive(text, path)) return { path, stamp, kind: 'omitted' }
      return { path, stamp, kind: 'text', text }
    } finally { await handle.close() }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { path, stamp: '', kind: 'deleted' }
    throw error
  }
}

export function normalized(bytes: Buffer): string | undefined {
  if (bytes.includes(0)) return undefined
  const text = bytes.toString('utf8')
  return text.includes('\uFFFD') ? undefined : text.replaceAll('\r\n', '\n')
}

export async function snapshot(root: string, status: Status, previous: Snapshot | undefined, excluded: readonly string[], signal: AbortSignal): Promise<Snapshot> {
  const old = new Map(previous?.files.map(item => [item.path, item]))
  const pending = [...status.dirty].filter(([path]) => validPath(path) && !excluded.some(dir => within(dir, resolve(root, path))))
  if (pending.length > 20_000) throw new CheckFailure('Too many uncommitted files to check safely.')
  const files: Entry[] = []
  let used = 0
  // Bound concurrent file descriptors and live read buffers. Retain metadata only when nearing the pool limit.
  for (let i = 0; i < pending.length; i += 12) {
    const batch = await Promise.all(pending.slice(i, i + 12).map(([path, meta]) => capture(root, path, meta, old.get(path), signal)))
    if (i && i % 240 === 0) await setImmediate(undefined, { signal })
    for (const file of batch) {
      if (file.text !== undefined) {
        const size = Buffer.byteLength(file.text)
        if (used + size > LIMIT / 2) { files.push({ path: file.path, stamp: file.stamp, kind: 'omitted' }); continue }
        used += size
      }
      files.push(file)
    }
  }
  return { head: status.head, files }
}

async function readBounded(file: string, max: number): Promise<string | undefined> {
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.nlink !== 1 || info.size > max) return
    return await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return undefined
  }
}

/** Validate each storage component before descending; a redirected pool must never write to the repository. */
async function directory(path: string, create: boolean): Promise<boolean> {
  try {
    if (create) await mkdir(path, { recursive: true, mode: 0o700 })
    if (!(await lstat(path)).isDirectory()) throw new CheckFailure('Unsafe workspace store.')
    return true
  } catch (error) {
    if (!create && (error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

/** Immutable snapshots are content-addressed. Small per-Topic references outlive a Host restart. */
export class WorkspaceStore {
  readonly dir: string
  #writes = Promise.resolve()

  constructor(root: string) { this.dir = join(root, 'workspace') }

  async previous(topicId: string): Promise<{ cursor?: Cursor; data?: Snapshot }> {
    await this.#writes
    if (!await directory(this.dir, false) || !await directory(join(this.dir, 'topics'), false)) return {}
    const link = await readBounded(join(this.dir, 'topics', identity(topicId)), 4096)
    if (!link) return {}
    let cursor: Cursor
    try { cursor = cursorSchema.parse(JSON.parse(link)) } catch (_invalidLink) { return {} }
    if (!await directory(join(this.dir, cursor.repo), false)) return { cursor }
    const text = await readBounded(join(this.dir, cursor.repo, cursor.key), LIMIT)
    if (!text || identity(text) !== cursor.key) return { cursor }
    try {
      const data = snapshotSchema.parse(JSON.parse(text))
      if (data.files.some(file => file.text !== undefined && (privatePath(file.path) || sensitive(file.text, file.path)))) return { cursor }
      return { cursor, data }
    }
    catch (_invalidSnapshot) { return { cursor } }
  }

  #serialize(operation: () => Promise<void>): Promise<void> {
    const next = this.#writes.then(operation)
    this.#writes = next.catch((_failedWrite: unknown) => { /* Caller reports the failed save. */ })
    return next
  }

  async save(topicId: string, cursor: Omit<Cursor, 'key'>, data: Snapshot, old: Cursor | undefined, signal: AbortSignal): Promise<void> {
    const text = JSON.stringify(data)
    if (Buffer.byteLength(text) > LIMIT) throw new CheckFailure('The private snapshot exceeds the storage limit.')
    const key = identity(text)
    const id = identity(topicId)
    const dir = join(this.dir, cursor.repo)
    return this.#serialize(async () => {
      signal.throwIfAborted()
      await directory(this.dir, true)
      await directory(join(this.dir, 'topics'), true)
      await directory(dir, true)
      await directory(join(dir, 'owners'), true)
      const file = join(dir, key)
      const now = new Date()
      const existing = await lstat(file).catch(() => undefined)
      if (old?.key !== key || old.repo !== cursor.repo || !existing?.isFile() || existing.nlink !== 1) await writeFileAtomic(file, text)
      else await utimes(file, now, now)
      const owner = join(dir, 'owners', id)
      const joined = cursor.repo !== old?.repo || !await lstat(owner).catch(() => undefined)
      try {
        if (joined) await writeFileAtomic(owner, '')
        signal.throwIfAborted()
        await writeFileAtomic(join(this.dir, 'topics', id), JSON.stringify({ ...cursor, key }))
      } catch (error) {
        if (joined) await this.#release(cursor.repo, id)
        throw error
      }
      if (old && old.repo !== cursor.repo) await this.#release(old.repo, id)
      const keys = (await readdir(dir)).filter(item => REF.test(item) && item !== key)
      if (keys.length >= SLOTS) {
        const files = await Promise.all(keys.map(async name => ({ name, time: (await lstat(join(dir, name))).mtimeMs })))
        for (const item of files.sort((a, b) => b.time - a.time).slice(SLOTS - 1)) await unlink(join(dir, item.name))
      }
    })
  }

  async #release(repo: string, id: string): Promise<void> {
    const dir = join(this.dir, repo)
    if (!REF.test(repo) || !await directory(dir, false)) return
    const owners = join(dir, 'owners')
    if (!await directory(owners, false)) return
    await rm(join(owners, id), { force: true })
    if (!(await readdir(owners)).length) await rm(dir, { force: true, recursive: true })
  }

  async remove(topicId: string): Promise<void> {
    const { cursor } = await this.previous(topicId)
    if (!cursor) return
    await this.#serialize(async () => {
      const id = identity(topicId)
      await this.#release(cursor.repo, id)
      await rm(join(this.dir, 'topics', id), { force: true })
    })
  }
}
