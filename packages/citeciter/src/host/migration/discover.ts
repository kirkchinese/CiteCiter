import { lstat, opendir, readdir } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { MAX_FLOW_BYTES } from '@citeciter/reader'
import { z } from 'zod'
import { sessionIdSchema } from '../../shared/ids.ts'
import { topicRecordSchema } from '../catalog.ts'
import { absent, fileSize, readJson } from '../reader/files.ts'

const date = z.int().nonnegative()
const topicNumber = /^[1-9]\d*$/u
const isProject = (name: string) => name.startsWith('--') || name === '_no-cwd'
const topicName = /^citeciter-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu
const topicId = z.string().regex(topicName)
const owner = z.object({ kind: z.literal('citeciter-source'), version: z.literal(1), sourceSessionId: sessionIdSchema })
const document = z.object({ schemaVersion: z.literal(1), documentId: z.uuid(), title: z.string().min(1).max(512),
  size: z.int().positive().max(MAX_FLOW_BYTES), format: z.enum(['text', 'markdown']), importedAt: date })
const topic = z.object({
  schemaVersion: z.literal([1, 2]), topicId: z.union([z.int().positive(), z.string().regex(topicNumber)]),
  sessionId: topicId, sourceSessionId: sessionIdSchema, sourceCwd: z.string().max(4096).refine(isAbsolute),
  hosted: z.boolean().optional(), documentId: z.uuid().nullish(), citation: z.json().nullish(),
  modelConfig: topicRecordSchema.shape.model, temporaryTitle: z.string().optional(), cachedTitle: z.string().nullish(),
  cachedTitleSource: z.enum(['user', 'provider', 'fallback']).nullish(),
  createdAt: date, updatedAt: date, archivedAt: date.nullish(),
})
export type LegacyTopic = z.infer<typeof topic>
interface Item { id: string; path: string }
export interface Log { project: string; id: string; file: string; path: string }
export type TopicItem = Item & { kind: 'topic'; meta: LegacyTopic; log: Log; children: Log[]; storage: 'source' | 'central' | 'hosted' }
export type LegacyItem = TopicItem | (Item & { kind: 'document'; meta: z.infer<typeof document> })
  | (Item & { kind: 'source' | 'topic' | 'document'; problem: string })

/** Never follow links or junctions from an old storage tree. Missing optional roots are ordinary. */
export async function folder(path: string): Promise<boolean> {
  const stat = await lstat(path).catch((error: unknown) => { if (!absent(error)) throw error })
  if (!stat) return false
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Unsafe legacy directory')
  return true
}

async function* directoryNames(path: string) {
  if (!await folder(path)) return
  for await (const entry of await opendir(path)) {
    if (entry.isDirectory() && !entry.isSymbolicLink()) yield entry.name
  }
}

async function subdirectories(path: string) {
  const names = []
  for await (const name of directoryNames(path)) names.push(name)
  return names.sort()
}

/** A broken or newer generation must never cause fallback to a stale predecessor. DSH validates the version. */
async function generation(path: string): Promise<Log> {
  const files = (await readdir(path)).flatMap(file => {
    const match = /^session(?:\.v([1-9]\d*))?\.jsonl(?:\.zstd)?$/u.exec(file)
    return match ? [{ file, version: Number(match[1] ?? 0) }] : []
  }).sort((a, b) => b.version - a.version)
  const newest = files[0]
  if (!newest || newest.version === files[1]?.version) throw new Error('Missing or ambiguous session log')
  const file = newest.file
  await fileSize(join(path, file), Number.MAX_SAFE_INTEGER)
  return { project: basename(dirname(path)), id: basename(path), file, path: join(path, file) }
}

async function localLogs(path: string) {
  const result: Log[] = []
  for (const key of await subdirectories(path)) {
    const project = join(path, key)
    for (const id of await subdirectories(project)) result.push(await generation(join(project, id)))
  }
  return result
}

/** Validate the storage boundary before discovery or recording the start of a copy. */
export async function legacyRoot(root: string) {
  const central = dirname(root)
  if (basename(root) !== 'v1' || basename(central) !== 'citeciter' || !isAbsolute(root)) throw new Error('Unexpected Citer data root')
  await folder(central)
  return central
}

async function marker(path: string) {
  try { await lstat(path); return true } catch (error) { if (!absent(error)) throw error; return false }
}

/** A lazy, names-only probe for the home offer. Owner markers and orphaned private logs can survive deletion;
 * only an indexed Topic or document is a candidate. Do not hide old data when a directory cannot be inspected. */
export async function hasLegacyData(root: string, signal: AbortSignal): Promise<boolean> {
  async function hasTopic(base: string, local: boolean) {
    const deleted = join(base, 'deleted')
    let checkReceipts: boolean | undefined
    for await (const name of directoryNames(base)) {
      signal.throwIfAborted()
      if (!topicNumber.test(name)) continue
      const path = join(base, name)
      if (!await marker(join(path, 'topic.json')) || await marker(join(path, 'deleting.json'))) continue
      if (!local || !(checkReceipts ??= await folder(deleted))) return true
      // Numeric slots were reusable. Match the log's directory id, not the slot number, to its deletion receipt.
      const logs = join(path, 'sessions')
      for await (const project of directoryNames(logs)) {
        for await (const id of directoryNames(join(logs, project))) {
          signal.throwIfAborted()
          if (topicName.test(id) && !await marker(join(deleted, `${id}.json`))) return true
        }
      }
    }
    return false
  }
  try {
    const central = await legacyRoot(root)
    const documents = join(central, 'documents')
    for await (const id of directoryNames(documents)) {
      signal.throwIfAborted()
      if (await marker(join(documents, id, 'document.json'))) return true
    }
    const workspaces = join(central, 'workspaces')
    for await (const name of directoryNames(workspaces)) {
      signal.throwIfAborted()
      if (await hasTopic(join(workspaces, name), false)) return true
    }
    const sessions = join(dirname(central), 'sessions')
    for await (const key of directoryNames(sessions)) {
      signal.throwIfAborted()
      if (!isProject(key)) continue
      const project = join(sessions, key)
      for await (const name of directoryNames(project)) {
        signal.throwIfAborted()
        if (!topicName.test(name) && await hasTopic(join(project, name, 'citeciter'), true)) return true
      }
    }
    return false
  } catch (_unreadable) { signal.throwIfAborted(); return true }
}

/** Enumerate directory names and Citer markers only, never open source conversations or recurse into their assets. */
export async function discover(root: string, signal: AbortSignal): Promise<LegacyItem[]> {
  const central = await legacyRoot(root), sessions = join(dirname(central), 'sessions')
  const items: LegacyItem[] = []
  const known = new Set<string>(), hosted = new Map<string, string[]>(), privateLogs = new Map<string, string[]>()
  const problem = (kind: LegacyItem['kind'], path: string, reason: string) => {
    items.push({ kind, id: basename(path).slice(0, 240), path, problem: reason })
  }
  async function dirs(path: string, kind: LegacyItem['kind']) {
    signal.throwIfAborted()
    try { return await subdirectories(path) } catch (unreadableDirectory) {
      problem(kind, path, 'Unreadable or unsafe directory'); return []
    }
  }
  const docs = join(central, 'documents')
  for (const id of await dirs(docs, 'document')) {
    signal.throwIfAborted()
    const path = join(docs, id)
    try {
      const meta = await readJson(join(path, 'document.json'), document)
      if (meta.documentId !== id || await fileSize(join(path, 'content.txt'), MAX_FLOW_BYTES) !== meta.size) throw new Error('Document mismatch')
      items.push({ kind: 'document', id, path, meta })
    } catch (invalidDocument) { problem('document', path, 'Invalid document metadata or content size') }
  }
  async function topics(base: string, sourceId: string, local: boolean) {
    for (const name of await dirs(base, 'topic')) {
      if (!topicNumber.test(name)) continue
      signal.throwIfAborted()
      const path = join(base, name)
      try {
        const meta = await readJson(join(path, 'topic.json'), topic, 8 * 1024 * 1024)
        const id = meta.sessionId
        if (meta.sourceSessionId !== sourceId || String(meta.topicId) !== name || id === sourceId) throw new Error('Owner mismatch')
        if (known.has(id)) continue
        known.add(id)
        if (await marker(join(path, 'deleting.json'))) continue
        const storage = local ? 'source' : meta.hosted ? 'hosted' : 'central'
        const matches = (storage === 'hosted' ? hosted : privateLogs).get(id) ?? []
        const logs = local ? await localLogs(join(path, 'sessions')) : await Promise.all(matches.map(generation))
        const own = logs.filter(log => log.id === id)
        if (own.length !== 1) throw new Error('Missing or ambiguous Topic log')
        items.push({ kind: 'topic', id, path, meta, storage, log: own[0]!, children: logs.filter(log => log.id !== id) })
      } catch (invalidTopic) { problem('topic', path, 'Invalid Topic metadata, owner or session layout') }
    }
  }
  for (const [base, logs] of [[sessions, hosted], [join(central, 'sessions'), privateLogs]] as const) {
    for (const key of await dirs(base, 'source')) {
      if (!isProject(key)) continue
      const project = join(base, key)
      for (const name of await dirs(project, 'source')) {
        signal.throwIfAborted()
        const path = join(project, name)
        if (topicName.test(name)) { logs.set(name, [...logs.get(name) ?? [], path]); continue }
        if (base !== sessions) continue
        const marker = join(path, 'citeciter')
        try {
          if (!await folder(marker)) continue
          const { sourceSessionId } = await readJson(join(marker, 'owner.json'), owner, 4096)
          if (sourceSessionId !== name.replace(/~([0-9A-F]{4})/gu, (_, code: string) => String.fromCharCode(parseInt(code, 16)))) throw new Error('Owner mismatch')
          const deleted = join(marker, 'deleted')
          if (await folder(deleted)) for (const file of await readdir(deleted)) {
            if (file.endsWith('.json') && topicId.safeParse(file.slice(0, -5)).success) known.add(file.slice(0, -5))
          }
          await topics(marker, sourceSessionId, true)
        } catch (invalidOwner) { problem('source', path, 'Invalid Citer owner or deletion marker') }
      }
    }
  }
  const workspaces = join(central, 'workspaces')
  for (const name of await dirs(workspaces, 'source')) {
    const id = Buffer.from(name, 'base64url').toString('utf8')
    if (Buffer.from(id).toString('base64url') !== name) { problem('source', join(workspaces, name), 'Invalid workspace identity'); continue }
    await topics(join(workspaces, name), id, false)
  }
  // Legacy Citer retained logs after deleting its index entries. An unowned log is not authority to resurrect a Topic.
  for (const [id, paths] of privateLogs) if (!known.has(id)) for (const path of paths) problem('topic', path, 'No surviving Topic index')
  return items
}
