/** Old releases rewrite the catalog without newer fields. Keep immutable tool scopes with the Topic's assets. */
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { paperRecordSchema } from '../shared/paper.ts'
import { fileStem, topicRecordSchema, writeFileAtomic, type TopicRecord, type TopicStore } from './catalog.ts'
import { MAX_RUN_PAGES } from './paper/notes.ts'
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

/** Must be durable before publishing a special Topic. A failure leaves no catalog row. */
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
        if (record.code || record.paper || !['code', 'paper.json', 'paper-context.json'].some(name => files.has(name))) return record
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
