import { constants, createReadStream } from 'node:fs'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { textMathProvider } from '@citeciter/lecture-engine'
import type { Context } from '@deepseek-ai/cordis'
import { SessionId, checkSessionLog, interruptedTurnClosers, type SessionEvent } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-persistence'
import * as Backend from '@deepseek-ai/dsh-session-persistence-jsonl'
import { TopicLecture } from '../board/lecture.ts'
import type { TopicRecord } from '../catalog.ts'
import { directory } from '../reader/files.ts'
import type { Log, TopicItem } from './discover.ts'
import { repairInterruptedTurn } from './interruption.ts'

/** Derive list metadata once while the verified log is already in memory, without touching its source conversation. */
async function facts(item: TopicItem, events: readonly SessionEvent[]) {
  const result: Pick<TopicRecord, 'turns' | 'quote' | 'lecture'> = {}
  const citation = item.meta.citation
  if (citation && typeof citation === 'object' && !Array.isArray(citation)) {
    const text = citation.displayText || citation.sourceText
    const entry = citation.entry
    const document = entry && typeof entry === 'object' && !Array.isArray(entry) && entry.kind === 'document-range'
    const seq = citation.anchorSeq
    if (typeof text === 'string' && text.trim()) result.quote = {
      excerpt: text.trim().slice(0, 200).toWellFormed(),
      ...(!document && typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0 && { seq }),
    }
  }
  const board = new TopicLecture({ math: async () => textMathProvider, counted: () => {}, warn: () => {} })
  let turns = 0, changed = false
  for (const event of events) {
    if (event.type === 'turn/end') turns++
    if (board.fold(event)) changed = true
  }
  result.turns = turns
  if (changed) {
    try { await board.ready(); result.lecture = board.counts() }
    catch (_unsupportedBoard) { /* A display-only count must not block copying the conversation. */ }
  }
  return result
}

async function copy(root: string, log: Log) {
  const project = await directory(join(root, log.project))
  const path = join(await directory(join(project, log.id)), log.file)
  await copyFile(log.path, path, constants.COPYFILE_EXCL)
  return path
}

/** Raw V4 has one row per event. Compressed logs use concatenated checked frames; only DSH decodes those. */
async function checkLines(path: string, expected: number, signal: AbortSignal) {
  const file = createReadStream(path, { signal })
  let count = 0, last = -1
  for await (const bytes of file) {
    for (let i = bytes.indexOf(10); i >= 0; i = bytes.indexOf(10, i + 1)) count++
    last = bytes[bytes.length - 1] ?? last
  }
  if (count !== expected + 1 || last !== 10) throw new Error('Incomplete legacy history')
}

/**
 * Write-open ONLY a disposable copy. This lets DSH upgrade historical formats, including seeded cuts and child
 * catalogs, and keeps legacy write leases, successor files and compression out of both live persistence domains.
 */
export async function copyLog(folder: string, item: TopicItem, host: Context, signal: AbortSignal) {
  const destination = host.sessionPersistence
  const root = await mkdtemp(join(folder, 'staging-'))
  try {
    const path = await copy(root, item.log)
    const compressed = path.endsWith('.zstd')
    for (const child of item.children) {
      signal.throwIfAborted()
      if (child.file.endsWith('.zstd') === compressed) await copy(root, child)
    }
    const domain = host.isolate('sessionPersistence')
    const plugin = domain.plugin(Backend, { root, compression: compressed ? 'zstd' : 'none' })
    let ctx!: Context
    const consumer = domain.inject(['sessionPersistence'], scope => { ctx = scope })
    try {
      await plugin.await()
      await consumer.await()
      const id = SessionId(item.id)
      let repair: Awaited<ReturnType<typeof repairInterruptedTurn>> | undefined
      const open = () => ctx.sessionPersistence.open(id, 'write', { signal })
      await using source = await open().catch(async (error: unknown) => {
        if (item.log.file !== 'session.v3.jsonl' || !(error instanceof Error) ||
          !error.message.includes('turn/start does not open the expected turn')) throw error
        repair = await repairInterruptedTurn(path, signal)
        return open()
      })
      if (source.header.id !== id || (source.header.cwd !== undefined && source.header.cwd !== item.meta.sourceCwd)) throw new Error('Legacy Topic identity mismatch')
      const { events, eventState } = await source.read(0, undefined, { signal })
      if (item.log.file === 'session.v4.jsonl') await checkLines(path, events.length, signal)
      const header = { ...source.header, origin: 'side' as const, cwd: item.meta.sourceCwd, parentSession: SessionId(item.meta.sourceSessionId) }
      const inheritedEventCount = source.inheritedEventCount
      // Same validation as the first restore. The actual closers are appended by openTopicData, never during import.
      checkSessionLog(id, header, [...events, ...interruptedTurnClosers(events)], inheritedEventCount, eventState)
      if (!await destination.stat(id, { signal })) {
        await using writer = await destination.create(header, { inheritedEventCount, signal })
        if (events.length) await writer.append(events, { signal })
        await writer.flush({ signal })
      }
      // Also handles a crash between publishing the log and the catalog. Never overwrite a conflicting identity.
      await using verified = await destination.open(id, 'read', { signal })
      if (!isDeepStrictEqual(verified.header, header) || verified.inheritedEventCount !== inheritedEventCount ||
        !isDeepStrictEqual((await verified.read(0, undefined, { signal })).events, events)) throw new Error('Topic log verification failed')
      return { log: { events: events.length, ...(repair && { repair }) }, facts: await facts(item, events) }
    } finally { await consumer.dispose(); await plugin.dispose() }
  } finally { await rm(root, { recursive: true, force: true }) }
}
