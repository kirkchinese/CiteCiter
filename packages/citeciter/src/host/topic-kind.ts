/** Old releases rewrite the catalog without newer fields. Keep immutable tool scopes with the Topic's assets. */
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { paperRecordSchema, paperSetSchema, type PaperRunEntry } from '../shared/paper.ts'
import { fileStem, topicRecordSchema, writeFileAtomic, type TopicRecord, type TopicStore } from './catalog.ts'
import { MAX_RUN_PAGES } from './paper/notes.ts'
import { removedSchema } from './paper/sets.ts'
import { absent, directory, readJson } from './reader/files.ts'

const paper = paperRecordSchema.refine(record => {
  const [first, last] = record.pages
  const selected = record.selectedPages
  return selected ? record.kind === 'code' && selected[0] === first && selected.at(-1) === last &&
    selected.every((n, i) => !i || n > selected[i - 1]!) : first <= last && last - first < MAX_RUN_PAGES
})
const kindSchema = z.union([
  z.strictObject({ version: z.literal(1), code: topicRecordSchema.shape.code.unwrap().strict() }),
  z.strictObject({ version: z.literal(1), paper }),
])
type Kind = z.infer<typeof kindSchema>
type Report = (topicId: string, event: 'invalid' | 'conflict' | 'quarantined' | 'unreadable' | 'write' | 'code' | 'paper') => void

function kindOf({ code, paper }: TopicRecord) {
  return { version: 1, ...(code && { code }), ...(paper && { paper }) }
}

/** Must be durable before a code lecture is published. A failure leaves no catalog row. */
export async function saveKind(root: string, record: TopicRecord): Promise<void> {
  const assets = await directory(join(root, 'assets'))
  const folder = await directory(join(assets, fileStem(record.topicId)))
  await writeFileAtomic(join(folder, 'kind.json'), `${JSON.stringify(kindSchema.parse(kindOf(record)))}\n`)
}

/** Inspect only catalog-owned asset folders. Orphans and deletion markers can never become new Topics. */
export async function recoverKinds(root: string, store: TopicStore, records: readonly TopicRecord[], report: Report): Promise<TopicRecord[]> {
  const assets = join(root, 'assets')
  const names = new Map<string, boolean>()
  const key = (name: string) => process.platform === 'linux' ? name : name.toLowerCase()
  try {
    if (!(await lstat(assets)).isDirectory()) throw new Error('Unsafe Topic assets root')
    for (const entry of await readdir(assets, { withFileTypes: true })) names.set(key(entry.name), entry.isDirectory() && !entry.isSymbolicLink())
  } catch (error) { if (!absent(error)) throw error }
  const recover = async (record: TopicRecord): Promise<TopicRecord | undefined> => {
    const { topicId } = record
    const stem = fileStem(topicId), folder = join(assets, stem)
    const present = names.get(key(stem))
    if (present === undefined) return record
    let backup: Kind
    try {
      if (!present) throw new Error('Unsafe Topic assets directory')
      const files = new Set((await readdir(folder)).map(key))
      if (!files.has('kind.json')) {
        if (record.code || record.paper || !files.has('code')) return record
        throw new Error('Missing Topic kind')
      }
      backup = await readJson(join(folder, 'kind.json'), kindSchema, 64 * 1024)
      if (!record.code && !record.paper && await store.receipt(topicId)) throw new Error('Deleted Topic')
    } catch (error) {
      if (record.code || record.paper) { report(topicId, 'invalid'); return record }
      // A locked or vanished folder says nothing about the Topic. Leave its row in place and look again at the next start.
      if (typeof (error as NodeJS.ErrnoException).code === 'string') { report(topicId, 'unreadable'); return undefined }
      await store.quarantineKind(topicId)
      report(topicId, 'quarantined')
      return undefined
    }
    if (record.code || record.paper) {
      if (!isDeepStrictEqual(backup, kindOf(record))) report(topicId, 'conflict')
      return record
    }
    const recovered = { ...record, ...backup }
    try { await store.write(recovered) }
    catch (_writeFailed) { report(topicId, 'write'); return recovered }
    report(topicId, 'code' in backup ? 'code' : 'paper')
    return recovered
  }
  const result: TopicRecord[] = []
  for (let i = 0; i < records.length; i += 16) {
    for (const record of await Promise.all(records.slice(i, i + 16).map(recover))) if (record) result.push(record)
  }
  return result
}

/**
 * Old releases drop `TopicRecord.papers` when they rewrite a record, but never touch `assets/<topic>/paper/`. Rebuild
 * the index of a Topic from the sets there, once, when its record has none. Damaged sets are skipped. A run
 * named in `removed.json` stays removed even if a crash left its set behind; a damaged `removed.json` rebuilds nothing.
 */
export async function recoverRuns(root: string, store: TopicStore, records: readonly TopicRecord[],
  report: (topicId: string, runs: number) => void): Promise<TopicRecord[]> {
  const assets = join(root, 'assets')
  let names: Set<string>
  try { names = new Set(await readdir(assets)) } catch (error) { if (absent(error)) return [...records]; throw error }
  const recover = async (record: TopicRecord): Promise<TopicRecord> => {
    if (record.code || record.papers?.length || !names.has(fileStem(record.topicId))) return record
    const folder = join(assets, fileStem(record.topicId), 'paper')
    const files = await readdir(folder).catch((_missing: unknown) => [] as string[])
    let removed: ReadonlySet<string>
    try { removed = new Set((await readJson(join(folder, 'removed.json'), removedSchema)).ids) }
    catch (error) { if (!absent(error)) return record; removed = new Set() }
    const papers: PaperRunEntry[] = []
    for (const name of files.sort()) {
      const id = /^([0-9a-f-]{36})\.json$/u.exec(name)?.[1]
      if (!id || !z.uuid().safeParse(id).success || removed.has(id)) continue
      const set = await readJson(join(folder, name), paperSetSchema, 8 * 1024 * 1024).catch((_damaged: unknown) => undefined)
      if (set?.id !== id || set.topicId !== record.topicId) continue
      papers.push({ id, kind: set.kind, documentId: set.documentId, revision: set.revision, pages: set.pages,
        ...(set.selectedPages && { selectedPages: set.selectedPages }), createdAt: set.createdAt })
    }
    if (!papers.length) return record
    const recovered = { ...record, papers: papers.sort((a, b) => a.createdAt - b.createdAt).slice(-1000) }
    await store.write(recovered).catch((_writeFailed: unknown) => undefined /* The index works from memory until the next write. */)
    report(record.topicId, papers.length)
    return recovered
  }
  const result: TopicRecord[] = []
  for (let i = 0; i < records.length; i += 16) result.push(...await Promise.all(records.slice(i, i + 16).map(recover)))
  return result
}
