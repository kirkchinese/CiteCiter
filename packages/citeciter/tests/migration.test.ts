import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { buildSessionHeader, SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import * as Backend from '@deepseek-ai/dsh-session-persistence-jsonl'
import { textMathProvider } from '@citeciter/lecture-engine'
import { Conversion } from '../src/client/migration/run.ts'
import { TopicLecture } from '../src/host/board/lecture.ts'
import { TopicStore, type TopicRecord } from '../src/host/catalog.ts'
import { Migration } from '../src/host/migration/migration.ts'
import { ReaderLibrary } from '../src/host/reader/library.ts'
import { MIGRATION_SCHEMAS } from '../src/shared/migration.ts'

const signal = new AbortController().signal

async function json(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(value) + '\n')
}

async function fixture(t: TestContext, withOwner = true) {
  const home = await mkdtemp(join(tmpdir(), 'citer-migration-test-'))
  const base = join(home, 'citeciter'), root = join(base, 'v1')
  const ctx = new Context()
  const backend = ctx.plugin(Backend, { root: join(root, 'topics'), compression: 'none' })
  await backend.await()
  const library = new ReaderLibrary(root)
  const store = new TopicStore(root)
  const records: TopicRecord[] = []
  const host = { root, assetsDir: (id: string) => join(root, 'assets', id), async importTopic(record: TopicRecord) {
    await store.write(record); records.push(record)
  } }
  let consumer!: Context
  const plugin = ctx.inject(['sessionPersistence'], scope => { consumer = scope })
  await plugin.await()
  const migration = new Migration(consumer, host, library)
  t.after(async () => {
    await migration.close(); await plugin.dispose(); await library.close(); await backend.dispose(); await rm(home, { recursive: true, force: true })
  })
  const sourceSessionId = `session-${randomUUID()}`
  const owner = join(home, 'sessions', '--project--', sourceSessionId, 'citeciter')
  if (withOwner) await json(join(owner, 'owner.json'), { kind: 'citeciter-source', version: 1, sourceSessionId })
  async function addDocument(text: string, documentId = randomUUID()) {
    const path = join(base, 'documents', documentId)
    await json(join(path, 'document.json'), { schemaVersion: 1, documentId, title: 'Chapter 1', size: Buffer.byteLength(text), importedAt: 234, format: 'markdown' })
    await writeFile(join(path, 'content.txt'), text)
    return documentId
  }
  async function addTopic(number: number, options: { storage?: 'central' | 'hosted'; compressed?: boolean; meta?: Record<string, unknown> } = {}) {
    const id = `citeciter-${randomUUID()}`
    const where = options.storage ? join(base, 'workspaces', Buffer.from(sourceSessionId).toString('base64url')) : owner
    const path = join(where, String(number))
    await json(join(path, 'topic.json'), { schemaVersion: 2, topicId: number, sessionId: id, sourceSessionId, sourceCwd: process.cwd(),
      hosted: options.storage === 'hosted', modelConfig: { provider: 'test', model: 'example', reasoningEffort: 'low' },
      temporaryTitle: 'Fallback', cachedTitle: 'Saved title', cachedTitleSource: 'user', createdAt: 1, updatedAt: 20, archivedAt: 30,
      ...options.meta })
    const old = new Context()
    const legacy = old.plugin(Backend, { root: join(options.storage === 'hosted' ? home : options.storage ? base : path, 'sessions'),
      compression: options.compressed ? 'zstd' : 'none' })
    await legacy.await()
    try {
      const handle = await old.sessionPersistence.create(buildSessionHeader(SessionId(id), { cwd: process.cwd() }))
      try {
        const step = { turn: 1, step: 1 }
        const tool = { name: 'blackboard_apply', arguments: JSON.stringify({
          ops: [{ op: 'set', id: 'label', kind: 'text', content: 'old board', x: 5, y: 10, w: 30, h: 20 }],
        }) }
        await handle.append([
          { type: 'turn/start', data: { turn: 1 } }, { type: 'step/start', data: step },
          { type: 'assistant/message', surfaceOp: 'append', data: { ...step, stream: [], message: { id: 'a', role: 'assistant',
            source: { kind: 'model', provider: 'test', model: 'example' }, content: [{ type: 'tool-call', id: 'c', ...tool }] } } },
          { type: 'tool/call', data: { ...step, callId: 'c', ...tool } },
          { type: 'tool/result', surfaceOp: 'append', data: { ...step, message: { id: 'r', role: 'tool', source: { kind: 'tool', callId: 'c' }, toolCallId: 'c', isError: false, content: [] } } },
          { type: 'step/end', data: step }, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
        ].map((row, seq) => ({ ...row, seq, time: seq + 1 })) as unknown as SessionEvent[])
      } finally { await handle.close() }
      const file = (await old.sessionPersistence.stat(SessionId(id)))!.location!.path
      return { id, path, file }
    } finally { await legacy.dispose() }
  }
  async function run(action: 'plan' | 'copy' = 'copy') {
    const frames = []
    for await (const frame of migration.run({ action }, signal)) frames.push(MIGRATION_SCHEMAS.MigrationFrame.parse(frame))
    return frames
  }
  return { home, root, base, owner, sourceSessionId, addTopic, addDocument, migration, run, library, records, ctx, store, host }
}

test('a fresh home suppresses the offer without writing files; the negative probe is shared for the host lifetime', async t => {
  const f = await fixture(t, false)
  const empty = { complete: false, empty: true }
  const status = () => f.migration.status().then(reply => MIGRATION_SCHEMAS.MigrationStatus.parse(reply))
  assert.deepEqual(await Promise.all([status(), status()]), [empty, empty])
  assert.deepEqual(await readdir(f.home), [])
  await f.addDocument('Added after the first check')
  assert.deepEqual(await status(), empty)
  // Settings can always initiate a fresh, explicit discovery, even after a cached negative result.
  assert.deepEqual((await f.run()).at(-1), { type: 'done', pending: 0, copied: 1, already: 0, quarantined: 0 })
  assert.deepEqual(await status(), { complete: true })
})

test('empty legacy roots, owner markers, tombstones and unindexed logs alone do not offer conversion', async t => {
  const f = await fixture(t)
  await mkdir(join(f.base, 'documents'), { recursive: true })
  await mkdir(join(f.base, 'workspaces'), { recursive: true })
  await json(join(f.owner, 'deleted', 'old.json'), {})
  const legacy = await f.addTopic(1)
  await json(join(legacy.path, 'deleting.json'), {})
  await json(join(f.base, 'sessions', '--project--', `citeciter-${randomUUID()}`, 'session.v4.jsonl'), {})
  assert.deepEqual(await f.migration.status(), { complete: false, empty: true })
})

test('a surviving Topic index with a deletion receipt never offers conversion or hides another live Topic', async t => {
  for (const live of [false, true]) {
    const f = await fixture(t)
    const removed = await f.addTopic(1)
    await json(join(f.owner, 'deleted', `${removed.id}.json`), {})
    const id = `citeciter-${randomUUID()}`
    await json(join(f.owner, '2', 'topic.json'), { schemaVersion: 2, topicId: 2, sessionId: id,
      sourceSessionId: f.sourceSessionId, sourceCwd: process.cwd(), createdAt: 1, updatedAt: 1 })
    await json(join(f.owner, 'deleted', `${id}.json`), {})
    if (live) await f.addTopic(3)
    assert.deepEqual(await f.migration.status(), live ? { complete: false } : { complete: false, empty: true })
    assert.deepEqual((await f.run('plan')).at(-1), { type: 'done', pending: live ? 1 : 0, copied: 0, already: 0, quarantined: 0 })
  }
})

test('a single source-scoped or centralized Topic is enough to offer conversion without opening its log', async t => {
  for (const storage of ['source', 'central'] as const) {
    const f = await fixture(t, storage === 'source')
    const item = await f.addTopic(1, storage === 'source' ? {} : { storage })
    await writeFile(item.file, 'not a valid session log')
    assert.deepEqual(await f.migration.status(), { complete: false })
    assert.equal(f.records.length, 0)
    await assert.rejects(readdir(f.root), { code: 'ENOENT' })
  }
})

test('documents alone offer conversion without reading the document metadata or body', async t => {
  const f = await fixture(t, false)
  const id = await f.addDocument('Sample')
  await writeFile(join(f.base, 'documents', id, 'document.json'), 'bad metadata')
  assert.deepEqual(await f.migration.status(), { complete: false })
  await assert.rejects(readdir(f.root), { code: 'ENOENT' })
})

test('an unreadable legacy directory leaves the offer available; completion still takes precedence', async t => {
  const f = await fixture(t, false)
  await mkdir(f.base, { recursive: true })
  // A regular file at the directory boundary fails on Windows and under privileged POSIX test runners alike.
  await writeFile(join(f.base, 'documents'), 'not a readable directory')
  assert.deepEqual(await f.migration.status(), { complete: false })
  await json(join(f.root, 'migration', 'complete.json'), { version: 1, completedAt: 123 })
  assert.deepEqual(await f.migration.status(), { complete: true })
})

test('copy verifies the DSH log, restores old board calls, pinned title, document range and draft without changing originals', async t => {
  const f = await fixture(t)
  const text = '# 🧭\r\n\r\n旧版文档\n'
  const documentId = await f.addDocument(text)
  const startOffset = text.indexOf('版文')
  const citation = { schemaVersion: 4, sourceText: '版文', entry: { kind: 'document-range', documentId, startOffset, endOffset: startOffset + 2 } }
  const { id, path, file } = await f.addTopic(1, { meta: { documentId, citation } })
  await json(join(path, 'draft', 'state.json'), { version: 1, content: { text: 'Unsent' }, pending: null })
  const original = await readFile(file)
  assert.deepEqual(await f.migration.status(), { complete: false })
  assert.deepEqual((await f.run('plan')).at(-1), { type: 'done', pending: 2, copied: 0, already: 0, quarantined: 0 })
  await assert.rejects(readdir(f.root), { code: 'ENOENT' })
  const result = await f.run()
  const quarantine = join(f.root, 'migration', 'quarantine')
  for (const file of await readdir(quarantine)) assert.fail(await readFile(join(quarantine, file), 'utf8'))
  assert.deepEqual(result.at(-1), { type: 'done', pending: 0, copied: 2, already: 0, quarantined: 0 })
  assert.deepEqual(await f.migration.status(), { complete: true })
  const record = (await f.store.load()).records[0]!
  assert.equal(record.topicId, id); assert.equal(record.archivedAt, 30); assert.equal(record.sourceId, f.sourceSessionId)
  assert.deepEqual(record.title, { text: 'Saved title', source: 'user' })
  assert.deepEqual(record.model, { provider: 'test', model: 'example', reasoningEffort: 'low' })
  assert.equal(record.turns, 1)
  assert.deepEqual(record.lecture, { scenes: 1, beats: 1 })
  assert.deepEqual(record.quote, { excerpt: '版文' })
  assert.equal(record.migratedFrom?.kind, 'source')
  assert.equal(record.document?.documentId, documentId)
  const details = MIGRATION_SCHEMAS.MigrationDetails.parse(await f.migration.details(id))
  assert.equal(details.draft, 'Unsent')
  const book = await f.library.open(documentId, details.document!.revision)
  assert.equal(book.edition.importedAt, 234)
  assert.equal((await book.validate(details.document!.anchor!, signal)).parts[0]?.quote?.exact, '版文')
  assert.equal(await readFile(book.index.path, 'utf8'), text)
  assert.equal(await readFile(join(f.base, 'documents', documentId, 'content.txt'), 'utf8'), text)
  assert.deepEqual(await readFile(file), original)
  await using session = await f.ctx.sessionPersistence.open(SessionId(id), 'read')
  assert.equal(session.header.origin, 'side'); assert.equal(session.header.parentSession, f.sourceSessionId)
  const events = (await session.read()).events
  assert.equal(events.length, 7)
  const board = new TopicLecture({ math: async () => textMathProvider, counted: () => {}, warn: assert.fail })
  for (const event of events) board.fold(event)
  await board.ready()
  assert.deepEqual(board.counts(), { scenes: 1, beats: 1 })
  assert.deepEqual((await f.run()).at(-1), { type: 'done', pending: 0, copied: 0, already: 2, quarantined: 0 })
  assert.equal(f.records.length, 1)
})

test('central and hosted generations copy by identity; damage, deletion and wrong ownership are isolated', async t => {
  const f = await fixture(t)
  const first = await f.addTopic(1, { storage: 'central', compressed: true, meta: { schemaVersion: 1 } })
  const second = await f.addTopic(2, { storage: 'hosted' })
  const torn = await f.addTopic(3)
  await appendFile(torn.file, '{"type":')
  const bytes = await readFile(torn.file)
  const deleted = await f.addTopic(4)
  await json(join(deleted.path, 'deleting.json'), {})
  await f.addTopic(5, { meta: { sourceSessionId: 'wrong-source' } })
  await json(join(second.path, 'draft', 'state.json'), { version: 1, content: { text: 'Do not retry' }, pending: { requestId: randomUUID() } })
  const result = await f.run()
  const folder = join(f.root, 'migration', 'quarantine')
  const problems = await Promise.all((await readdir(folder)).map(name => readFile(join(folder, name), 'utf8')))
  assert.equal(problems.length, 2, problems.join('\n'))
  assert.deepEqual(result.at(-1), { type: 'done', pending: 0, copied: 2, already: 0, quarantined: 2 })
  assert.deepEqual(await readFile(torn.file), bytes)
  assert.deepEqual(f.records.map(r => r.topicId), [first.id, second.id])
  assert.deepEqual(await f.migration.details(second.id), {})
  assert.deepEqual(await f.migration.status(), { complete: true })
  assert.equal(JSON.parse(await readFile(join(f.root, 'migration', 'complete.json'), 'utf8')).version, 1)
  const report = await f.migration.issues(signal)
  assert.equal(report.issues.length, 2)
  assert.ok(report.issues.some(issue => issue.path.endsWith('citeciter/5') && issue.reason === 'Invalid Topic metadata, owner or session layout'))
})

test('alpha.0 with receipts and unresolved items but no completion marker is recognized without a scan or writes', async t => {
  const f = await fixture(t)
  const root = join(f.root, 'migration')
  for (let i = 0; i < 122; i++) {
    await json(join(root, 'receipts', `topic-${i}.json`), { version: 1, kind: 'topic', id: `citeciter-${randomUUID()}`, events: 5 })
  }
  const reason = 'Invalid Topic metadata, owner or session layout'
  for (const id of [1, 2]) await json(join(root, 'quarantine', `topic-${id}.json`), {
    version: 1, kind: 'topic', path: `sessions/--test--/session-a/citeciter/${id}`, reason,
  })
  const before = await readdir(root, { recursive: true })
  assert.deepEqual(await f.migration.status(), { complete: true })
  const report = MIGRATION_SCHEMAS.MigrationIssues.parse(await f.migration.issues(signal))
  assert.deepEqual(report.issues.map(issue => issue.reason), [reason, reason])
  assert.deepEqual(await readdir(root, { recursive: true }), before)
  assert.equal(f.records.length, 0)
})

test('a cancelled copy with a failure stays resumable; explicit retry removes only resolved diagnostics', async t => {
  const f = await fixture(t)
  const item = await f.addTopic(1, { meta: { sourceSessionId: 'not-owner' } })
  await f.addTopic(2)
  const run = f.migration.run({ action: 'copy' }, signal)
  await run.next(); await run.next(); await run.return(undefined)
  assert.deepEqual(await f.migration.status(), { complete: false, interrupted: true })
  assert.equal((await f.migration.issues(signal)).issues.length, 1)
  await f.run()
  assert.deepEqual(await f.migration.status(), { complete: true })
  assert.equal((await f.migration.issues(signal)).issues.length, 1)
  const file = join(item.path, 'topic.json')
  await json(file, { ...JSON.parse(await readFile(file, 'utf8')), sourceSessionId: f.sourceSessionId })
  assert.deepEqual((await f.run()).at(-1), { type: 'done', copied: 1, already: 1, pending: 0, quarantined: 0 })
  assert.deepEqual(await f.migration.issues(signal), { issues: [] })
  assert.equal(f.records.length, 2)
})

test('switching from list to Topic and back keeps the same stream; closing its tab aborts and does not restart', async () => {
  const tab = new AbortController()
  const opened = Promise.withResolvers<AbortSignal>()
  const progress = Promise.withResolvers<void>()
  let starts = 0
  const run = new Conversion(async function* (signal) {
    starts++
    opened.resolve(signal)
    await progress.promise
    yield { type: 'item', kind: 'topic', index: 1, total: 2, id: 't', status: 'copied' }
    if (!signal.aborted) await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
  }, () => assert.fail('Interrupted copy cannot publish completion'))
  const unbind = run.bindTab('source', tab.signal)
  const leaveList = run.subscribe(() => {})
  const copying = run.start('source')
  const stream = await opened.promise
  leaveList()
  assert.equal(stream.aborted, false)
  const item = Promise.withResolvers<void>()
  const back = run.subscribe(() => { if (run.snapshot()?.type === 'item') item.resolve() })
  progress.resolve(); await item.promise
  assert.equal(run.snapshot()?.type, 'item')
  assert.equal(starts, 1)
  tab.abort(); unbind(); back(); await copying
  assert.equal(stream.aborted, true)
  assert.equal(run.snapshot()?.type, 'paused')
  run.bindTab('source', new AbortController().signal)()
  assert.equal(starts, 1)
})

test('closing during discovery leaves a durable interruption even before the first item', async t => {
  const f = await fixture(t)
  const run = f.migration.run({ action: 'copy' }, signal)
  await run.next(); await run.return(undefined)
  assert.deepEqual(await f.migration.status(), { complete: false, interrupted: true })
  assert.equal(f.records.length, 0)
})

test('a successful owner rediscovery retires its source diagnostic even with no Topic items', async t => {
  const f = await fixture(t)
  await json(join(f.owner, 'owner.json'), {})
  await f.run()
  assert.equal((await f.migration.issues(signal)).issues.length, 1)
  await json(join(f.owner, 'owner.json'), { kind: 'citeciter-source', version: 1, sourceSessionId: f.sourceSessionId })
  await f.run('plan')
  assert.equal((await f.migration.issues(signal)).issues.length, 1)
  assert.deepEqual((await f.run()).at(-1), { type: 'done', pending: 0, already: 0, copied: 0, quarantined: 0 })
  assert.deepEqual(await f.migration.issues(signal), { issues: [] })
})

test('all partial-copy warnings survive a retry, follow renamed Topics and never show after deletion', async t => {
  const f = await fixture(t)
  const first = await f.addTopic(1, { meta: { documentId: randomUUID(), cachedTitle: 'First' } })
  await json(join(first.path, 'draft', 'state.json'), { version: 999 })
  const documentId = await f.addDocument('hello')
  const citation = { entry: { kind: 'document-range', documentId, startOffset: 0, endOffset: 999 } }
  await f.addTopic(2, { meta: { documentId, citation, cachedTitle: 'Second' } })
  assert.deepEqual((await f.run()).at(-1), { type: 'done', pending: 0, copied: 3, already: 0, quarantined: 0 })
  const read = async () => MIGRATION_SCHEMAS.MigrationIssues.parse(await f.migration.issues(signal)).issues
    .map(issue => ['title' in issue ? issue.title : null, issue.reason]).sort()
  assert.deepEqual(await read(), [['First', 'document'], ['First', 'draft'], ['Second', 'citation']])
  await f.run()
  await f.store.write({ ...f.records[0]!, title: { source: 'user', text: 'Renamed' } })
  assert.deepEqual(await read(), [['Renamed', 'document'], ['Renamed', 'draft'], ['Second', 'citation']])
  await f.store.finishDeleting(f.records[0]!, Date.now())
  assert.deepEqual(await read(), [['Second', 'citation']])
})

test('a text-only draft restoration warns about the attachments it cannot insert in the native composer', async t => {
  const f = await fixture(t)
  const topic = await f.addTopic(1)
  const id = randomUUID()
  await json(join(topic.path, 'draft', 'state.json'), { version: 1, content: { text: 'Keep this part', files: [{ id }] }, pending: null })
  await writeFile(join(topic.path, 'draft', `${id}.bin`), 'fixture')
  await f.run()
  assert.deepEqual(await f.migration.details(topic.id), { draft: 'Keep this part' })
  assert.deepEqual((await f.migration.issues(signal)).issues.map(issue => issue.reason), ['draft'])
  assert.equal(await readFile(join(f.host.assetsDir(topic.id), 'draft', `${id}.bin`), 'utf8'), 'fixture')
})

test('dismissing the home offer is durable but never runs a conversion or disables settings', async t => {
  const f = await fixture(t)
  await f.addTopic(1)
  await f.migration.dismiss()
  assert.deepEqual(await f.migration.status(), { complete: false, dismissed: true })
  assert.equal(f.records.length, 0)
  assert.deepEqual((await f.run()).at(-1), { type: 'done', copied: 1, already: 0, pending: 0, quarantined: 0 })
  assert.equal((await f.migration.status()).complete, true)
})

test('cancellation stops work until explicitly resumed; UUIDs remain distinct and document conflicts never overwrite', async t => {
  const f = await fixture(t)
  const bytes = Buffer.from('same text')
  const first = await f.addDocument(bytes.toString()), second = await f.addDocument(bytes.toString())
  const abort = new AbortController()
  const run = f.migration.run({ action: 'copy' }, abort.signal)
  await run.next()
  await assert.rejects(f.run(), /already running/u)
  await run.next(); abort.abort()
  await assert.rejects(run.next(), { name: 'AbortError' })
  assert.equal((await readdir(join(f.root, 'library', 'books'))).length, 1)
  assert.deepEqual((await f.run()).at(-1), { type: 'done', pending: 0, copied: 1, already: 1, quarantined: 0 })
  assert.deepEqual((await readdir(join(f.root, 'library', 'books'))).sort(), [first, second].sort())
  const input = { documentId: first, title: 'Chapter 1', format: 'markdown' as const, importedAt: 234, bytes }
  const book = await f.library.importLegacy(input, signal)
  await assert.rejects(f.library.importLegacy({ ...input, bytes: Buffer.from('new') }, signal), /identity conflict/u)
  assert.deepEqual(await readFile(book.index.path), bytes)
})

test('resume after the log was published but catalog write failed, and never resurrect a deleted Topic', async t => {
  const f = await fixture(t)
  const { id } = await f.addTopic(1)
  const save = f.host.importTopic
  f.host.importTopic = async () => { throw new Error('Interrupted catalog write') }
  assert.equal((await f.run()).some(frame => frame.type === 'item' && frame.status === 'quarantined'), true)
  f.host.importTopic = save
  assert.equal((await f.run()).some(frame => frame.type === 'item' && frame.status === 'copied'), true)
  await f.store.finishDeleting(f.records[0]!, Date.now())
  assert.equal((await f.run()).some(frame => frame.type === 'item' && frame.status === 'already'), true)
  assert.equal((await f.store.load()).records.length, 0)
  assert.deepEqual(await f.migration.details(id), {})
})

test('the installed backend upgrades a v3 predecessor only in staging, including header-only Topics', async t => {
  const f = await fixture(t)
  const id = `citeciter-${randomUUID()}`
  const path = join(f.owner, '1')
  await json(join(path, 'topic.json'), { schemaVersion: 1, topicId: 1, sessionId: id, sourceSessionId: f.sourceSessionId,
    sourceCwd: process.cwd(), temporaryTitle: 'From v3', createdAt: 1, updatedAt: 1 })
  const log = join(path, 'sessions', '_no-cwd', id, 'session.v3.jsonl')
  await json(log, { type: 'session', version: 3, id, createdAt: 1, isSeeded: false, delegationDepth: 0 })
  const before = await readFile(log)
  await f.run()
  const quarantine = join(f.root, 'migration', 'quarantine')
  for (const file of await readdir(quarantine)) assert.fail(await readFile(join(quarantine, file), 'utf8'))
  assert.deepEqual(await readFile(log), before)
  assert.deepEqual(await readdir(dirname(log)), ['session.v3.jsonl'])
  assert.equal(f.records[0]?.title.text, 'From v3')
  await using current = await f.ctx.sessionPersistence.open(SessionId(id), 'write')
  assert.equal(current.header.origin, 'side')
  assert.equal(current.header.cwd, process.cwd())
  assert.equal((await current.read()).events.length, 0)
})

test('an interrupted v3 step can gain one audited closer; ambiguous gaps still quarantine', async t => {
  const f = await fixture(t)
  async function input(gap: number) {
    const id = `citeciter-${randomUUID()}`
    const path = join(f.owner, String(gap))
    await json(join(path, 'topic.json'), { schemaVersion: 2, topicId: gap, sessionId: id, sourceSessionId: f.sourceSessionId,
      sourceCwd: process.cwd(), createdAt: 1, updatedAt: 1 })
    const file = join(path, 'sessions', '_no-cwd', id, 'session.v3.jsonl')
    await json(file, { type: 'session', version: 3, id, createdAt: 1, isSeeded: false, delegationDepth: 0 })
    const step = { turn: 1, step: 1 }
    const rows = [
      { type: 'turn/start', data: { turn: 1 } }, { type: 'step/start', data: step },
      { type: 'assistant/attempt', data: { ...step, stream: [] } }, { type: 'step/end', data: step },
      { type: 'agent/inbox/spliced', data: { target: 'next-turn', start: 0, inserted: [] } },
      { type: 'turn/start', data: { turn: 1 + gap } },
      { type: 'turn/end', data: { turn: 1 + gap, reason: { kind: 'completed' } } },
    ]
    await appendFile(file, rows.map((event, seq) => JSON.stringify({ ...event, seq, time: seq + 2 })).join('\n') + '\n')
    return { file, id }
  }
  const good = await input(1), bad = await input(2)
  const before = await readFile(good.file)
  const result = await f.run()
  const quarantine = join(f.root, 'migration', 'quarantine')
  const problems = await Promise.all((await readdir(quarantine)).map(name => readFile(join(quarantine, name), 'utf8')))
  assert.equal(problems.length, 1, problems.join('\n'))
  assert.deepEqual(result.at(-1), { type: 'done', copied: 1, pending: 0, already: 0, quarantined: 1 })
  assert.deepEqual(await readFile(good.file), before)
  assert.equal(await f.ctx.sessionPersistence.stat(SessionId(bad.id)), undefined)
  await using current = await f.ctx.sessionPersistence.open(SessionId(good.id), 'read')
  const { events } = await current.read()
  assert.equal(events.length, 8)
  assert.deepEqual(events[4]?.data, { turn: 1, reason: { kind: 'interrupted' } })
  const receipts = join(f.root, 'migration', 'receipts')
  const [file] = await readdir(receipts)
  const receipt = JSON.parse(await readFile(join(receipts, file!), 'utf8'))
  assert.deepEqual(receipt.repair, { kind: 'interrupted', seq: 4, turn: 1 })
})

test('the plan reports unresolved errors and a resume can finalize a committed catalog without rewriting the Topic', async t => {
  const f = await fixture(t)
  await f.addTopic(1)
  const save = f.host.importTopic
  f.host.importTopic = async record => { await save(record); throw new Error('Lost confirmation') }
  await f.run()
  assert.deepEqual((await f.run('plan')).at(-1), { type: 'done', pending: 0, copied: 0, already: 0, quarantined: 1 })
  const receipts = join(f.root, 'migration', 'receipts')
  assert.match((await readdir(receipts))[0]!, /\.pending$/u)
  await f.store.write({ ...f.records[0]!, title: { source: 'user', text: 'Edited after import' } })
  assert.deepEqual((await f.run()).at(-1), { type: 'done', pending: 0, copied: 0, already: 1, quarantined: 0 })
  assert.equal((await f.store.load()).records[0]!.title.text, 'Edited after import')
  assert.match((await readdir(receipts))[0]!, /\.json$/u)
  assert.equal((await readdir(join(f.root, 'migration', 'quarantine'))).length, 0)
})
