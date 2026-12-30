import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { fileStem, TopicRows, TopicStore, type TopicRecord } from '../src/host/catalog.ts'
import { FirstQuote, restoreCatalogFacts, sameTopicDefaults, withTokenUsage } from '../src/host/catalog-facts.ts'
import { catalogTokens, totalTokens } from '../src/client/topic/presentation.ts'
import { evidenceNotice } from '../src/host/evidence.ts'
import { TopicDeletionError, TopicRuntime } from '../src/host/topics.ts'
import { recoverKinds } from '../src/host/topic-kind.ts'
import { ProfileStore } from '../src/host/profile/store.ts'
import { profileFeature } from '../src/host/profile/feature.ts'
import type { Config } from '../src/host/settings.ts'
import { userEvent } from './source-events.ts'
import type { TopicsFrame, TopicSummary } from '../src/shared/protocol.ts'

function topic(topicId: string, sourceId: string, patch: Partial<TopicSummary> = {}): TopicSummary {
  return { topicId, sourceId, title: topicId, titleSource: 'excerpt', archived: false, createdAt: 1, updatedAt: 1, running: false, attention: false, ...patch }
}

function record(topicId: string, patch: Partial<TopicRecord> = {}): TopicRecord {
  return {
    version: 1, topicId, sourceId: 'session-source', sourceCwd: 'C:\\work', createdAt: 10, updatedAt: 10, archivedAt: null,
    title: { text: 'A title', source: 'excerpt' }, ...patch,
  }
}

/** Read frames from a follower until `count` arrived. */
async function take(frames: AsyncGenerator<TopicsFrame>, count: number): Promise<TopicsFrame[]> {
  const out: TopicsFrame[] = []
  while (out.length < count) {
    const next = await frames.next()
    if (next.done === true) break
    out.push(next.value)
  }
  return out
}

async function tempRoot(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'citer-catalog-'))
}

function runtimeFor(root: string, warnings: string[] = []): TopicRuntime {
  return new TopicRuntime({
    on() {}, sessionPersistence: { stat: async () => undefined }, logger: { warn: (message: string) => { warnings.push(message) } },
  } as unknown as Context, { root } as Config)
}

test('a follower receives a baseline of its source, then one frame per change', async () => {
  const rows = new TopicRows()
  rows.upsert(topic('a', 's1'))
  rows.upsert(topic('x', 's2'))
  const abort = new AbortController()
  const frames = rows.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  const [baseline] = await take(frames, 1)
  assert.deepEqual(baseline, { type: 'baseline', topics: [topic('a', 's1')], activeTopicId: 'a' })
  const next = take(frames, 3)
  rows.upsert(topic('b', 's1', { updatedAt: 2 }))
  rows.upsert(topic('y', 's2'))
  rows.remove('a')
  assert.deepEqual(await next, [
    { type: 'upsert', topic: topic('b', 's1', { updatedAt: 2 }) },
    { type: 'active', topicId: 'b' },
    { type: 'remove', topicId: 'a' },
  ])
  abort.abort()
  assert.equal((await frames.next()).done, true)
})

test('a follower without a source receives every source and no active frames', async () => {
  const rows = new TopicRows()
  rows.upsert(topic('a', 's1', { updatedAt: 1 }))
  rows.upsert(topic('x', 's2', { updatedAt: 3 }))
  rows.upsert(topic('old', 's2', { updatedAt: 2, archived: true }))
  const abort = new AbortController()
  const frames = rows.follow({ includeArchived: false }, abort.signal)
  const [baseline] = await take(frames, 1)
  assert.deepEqual(baseline, { type: 'baseline', topics: [topic('x', 's2', { updatedAt: 3 }), topic('a', 's1', { updatedAt: 1 })], activeTopicId: null })
  const next = take(frames, 3)
  rows.upsert(topic('b', 's3', { updatedAt: 4 }))
  rows.upsert(topic('x', 's2', { updatedAt: 3, archived: true }))
  rows.remove('a')
  assert.deepEqual(await next, [
    { type: 'upsert', topic: topic('b', 's3', { updatedAt: 4 }) },
    { type: 'remove', topicId: 'x' },
    { type: 'remove', topicId: 'a' },
  ])
  abort.abort()
  assert.equal((await frames.next()).done, true)
})

test('the active Topic is the most recently used unarchived one', () => {
  const rows = new TopicRows()
  rows.upsert(topic('old', 's1', { updatedAt: 5 }))
  rows.upsert(topic('new', 's1', { updatedAt: 9 }))
  assert.equal(rows.active('s1'), 'new')
  rows.upsert(topic('new', 's1', { updatedAt: 9, archived: true }))
  assert.equal(rows.active('s1'), 'old')
  rows.remove('old')
  assert.equal(rows.active('s1'), undefined)
  assert.deepEqual(rows.list('s1', true).map(row => row.topicId), ['new'])
})

test('archiving removes a Topic from a follower that hides archived Topics', async () => {
  const rows = new TopicRows()
  rows.upsert(topic('a', 's1'))
  const abort = new AbortController()
  const hidden = rows.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  const all = rows.follow({ sourceId: 's1', includeArchived: true }, abort.signal)
  await take(hidden, 1)
  await take(all, 1)
  const hiddenFrames = take(hidden, 4)
  const allFrames = take(all, 4)
  rows.upsert(topic('a', 's1', { archived: true }))
  rows.upsert(topic('a', 's1', { archived: false }))
  assert.deepEqual(await hiddenFrames, [
    { type: 'remove', topicId: 'a' }, { type: 'active', topicId: null },
    { type: 'upsert', topic: topic('a', 's1') }, { type: 'active', topicId: 'a' },
  ])
  assert.deepEqual(await allFrames, [
    { type: 'upsert', topic: topic('a', 's1', { archived: true }) }, { type: 'active', topicId: null },
    { type: 'upsert', topic: topic('a', 's1') }, { type: 'active', topicId: 'a' },
  ])
  abort.abort()
})

test('only invalidating the incumbent can require an active-row rescan', () => {
  const rows = new TopicRows()
  let reads = 0
  const old = topic('old', 'main')
  Object.defineProperty(old, 'usedAt', { get() { reads++; return 1 } })
  rows.upsert(old)
  for (let at = 2; at <= 100; at++) rows.upsert(topic(`row-${at}`, 'main', { usedAt: at }))
  assert.equal(reads, 1, 'building a catalog does not repeatedly revisit older rows')
  rows.upsert(topic('row-100', 'main', { usedAt: 2 }))
  assert.equal(rows.active('main'), 'row-99')
  rows.upsert(topic('row-99', 'main', { usedAt: 99, deletionPending: true }))
  assert.equal(rows.active('main'), 'row-98')
  rows.remove('row-98')
  assert.equal(rows.active('main'), 'row-97')
})

test('rows cannot move between sources', () => {
  const rows = new TopicRows()
  rows.upsert(topic('a', 's1'))
  assert.throws(() => { rows.upsert(topic('a', 's2')) }, /another source/u)
})

test('an aborted follower stops listening', async () => {
  const rows = new TopicRows()
  const abort = new AbortController()
  const frames = rows.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  await take(frames, 1)
  const ended = frames.next()
  abort.abort()
  assert.equal((await ended).done, true)
  rows.upsert(topic('a', 's1'))
})

test('the store writes records atomically and loads them back', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    await store.write(record('session-1'))
    await store.write(record('session-1', { title: { text: 'Renamed', source: 'user' } }))
    await store.write(record('session-2', { archivedAt: 20 }))
    const names = await readdir(join(root, 'catalog'))
    assert.deepEqual(names.sort(), ['session-1.json', 'session-2.json'])
    const loaded = await new TopicStore(root).load()
    assert.deepEqual(loaded.records.map(item => item.topicId).sort(), ['session-1', 'session-2'])
    assert.equal(loaded.records.find(item => item.topicId === 'session-1')?.title.text, 'Renamed')
    assert.deepEqual([loaded.deleting, loaded.quarantined, loaded.newer], [[], [], []])
    // Writes waiting behind a running one become one write of the newest record.
    const first = store.write(record('session-1', { title: { text: 'A', source: 'user' } }))
    const second = store.write(record('session-1', { title: { text: 'B', source: 'user' } }))
    const third = store.write(record('session-1', { title: { text: 'C', source: 'user' } }))
    assert.equal(first, second); assert.equal(second, third)
    await Promise.all([first, second, third])
    const later = store.write(record('session-1', { title: { text: 'D', source: 'user' } }))
    assert.notEqual(later, third); await later
    assert.equal((await new TopicStore(root).load()).records.find(item => item.topicId === 'session-1')?.title.text, 'D')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('old v1 records load unchanged and fill cold facts once from the first ordinary restore', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    const original = record('session-older')
    await store.write(original)
    const old = (await store.load()).records[0]!
    assert.deepEqual(old, original)
    const notice = evidenceNotice('u1', ['A quoted line'], [{ quote: 0, location: 'source', record: { kind: 'chat', seq: 0 } }])
    const events = [userEvent(0, 'No quote yet.'), userEvent(1, '> A quoted\n> line'), userEvent(2, '> Not the first'),
      { type: 'user/message', data: notice }, { type: 'turn/end' }, { type: 'turn/end' }, { type: 'turn/start' }] as SessionEvent[]
    const boundary = { lastTurn: 3, openTurnStartSeq: 6 }
    const next = restoreCatalogFacts(old, events, boundary)
    assert.deepEqual(next, { ...original, turns: 2, quote: { excerpt: 'A quoted line', seq: 0 } })
    const saved = { ...next, lecture: { scenes: 3, beats: 12 } }
    await store.write(saved)
    const restored = (await store.load()).records[0]!
    assert.deepEqual(restored, saved)
    assert.equal(restoreCatalogFacts(restored, [], boundary), restored, 'later restores do not re-fold the log')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('restore repairs stale counters from the committed Session projection, not by scanning a log', () => {
  const old = record('session-stale', { turns: 0 })
  const events = new Proxy<SessionEvent[]>([], { get() { throw new Error('unnecessary log scan') } })
  const repaired = restoreCatalogFacts(old, events, { lastTurn: 1, openTurnStartSeq: null })
  assert.equal(repaired.turns, 1)
  assert.equal(restoreCatalogFacts(repaired, events, { lastTurn: 2, openTurnStartSeq: 10 }), repaired)
})

test('manual New needs positive evidence of the same provider, model, effort and current permission', () => {
  const expected = { provider: 'first', model: 'one', reasoningEffort: 'high' }
  assert.equal(sameTopicDefaults(expected, 'read-only', expected, 'read-only'), true)
  assert.equal(sameTopicDefaults(expected, 'read-only', { ...expected, model: 'two' }, 'read-only'), false)
  assert.equal(sameTopicDefaults(expected, 'read-only', expected, 'workspace-write'), false)
  assert.equal(sameTopicDefaults({ ...expected, provider: 'second' }, 'read-only', expected, 'read-only'), false)
  assert.equal(sameTopicDefaults(expected, 'read-only', { ...expected, reasoningEffort: 'low' }, 'read-only'), false)
  assert.equal(sameTopicDefaults(expected, 'read-only', undefined, 'read-only'), false)
  assert.equal(sameTopicDefaults(expected, 'read-only', expected, undefined), false)
})

test('cold usage matches the Topic header after both completed and cancelled turns without double counting', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    let current = record('session-usage')
    for (const [reason, usage] of [
      ['completed', { uncachedInputTokens: 120, cacheReadTokens: 8, cacheWriteTokens: 2, outputTokens: 10 }],
      ['aborted', { uncachedInputTokens: 140, cacheReadTokens: 30, cacheWriteTokens: 2, outputTokens: 17 }],
    ] as const) {
      // DSH owns the cumulative fold over assistant/message, retry and assistant/attempt. Both sides read its wire value.
      current = withTokenUsage(current, { values: { tokenUsage: usage } })
      await store.write(current)
      const cold = (await store.load()).records[0]!
      assert.equal(cold.tokens, totalTokens(usage), reason)
      assert.equal(withTokenUsage(cold, { values: { tokenUsage: usage } }), cold)
    }
    assert.equal(current.tokens, 189)
    assert.equal(withTokenUsage(current, { values: {} }, true), current)
    assert.equal(withTokenUsage(current, { values: {} }).tokens, undefined)
    assert.equal(withTokenUsage(current, { values: {}, error: 'missing projection' }).tokens, undefined)
    const rows = [topic('old', 's'), topic('new', 's', { tokens: 189 }), topic('archived', 's', { tokens: 11, archived: true })]
    assert.deepEqual(catalogTokens(rows), { total: 200, partial: true })
    assert.equal(catalogTokens(rows.slice(0, 1)), undefined)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('a background answer can lead the list but cannot steal the next Ask from the last explicit open', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    await store.write(record('session-a', { updatedAt: 50 }))
    await store.write(record('session-b', { updatedAt: 20 }))
    const runtime = runtimeFor(root)
    const sourceId = 'session-source'
    const signal = new AbortController().signal
    await runtime.ready()
    assert.equal(runtime.rows.active(sourceId), 'session-a')
    const opened = { sourceId, target: { topicId: 'session-b' } }
    await runtime.prepare(opened, undefined, signal)
    const before = runtime.topic('session-b')!
    await runtime.prepare(opened, undefined, signal)
    assert.equal(runtime.topic('session-b'), before, 'an already active open writes nothing')
    const a = runtime.topic('session-a')!
    runtime.rows.upsert({ ...a, usedAt: a.updatedAt, updatedAt: before.usedAt! + 100, turns: 1 })
    assert.equal(runtime.rows.list(sourceId, false)[0]?.topicId, 'session-a')
    assert.equal((await runtime.prepare({ sourceId, target: 'active' }, undefined, signal)).topicId, 'session-b')
    const restart = runtimeFor(root)
    await restart.ready()
    assert.equal(restart.rows.active(sourceId), 'session-b')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('crash recovery removes pending answers before signing a receipt, even if a hook failed previously', async () => {
  const root = await tempRoot()
  try {
    const profiles = new ProfileStore(root)
    const store = new TopicStore(root)
    const doomed = record('session-doomed')
    await store.write(doomed)
    await profiles.record({ topicId: doomed.topicId, sceneId: 'scene', beatId: 'beat', question: 'Example', answer: 'Private answer' })
    await store.markDeleting(doomed)
    const warnings: string[] = []
    const runtime = runtimeFor(root, warnings)
    runtime.register(profileFeature(profiles, () => ''))
    runtime.register({ name: 'migration', deleting: () => { throw new Error('interrupt before receipt') } })
    await runtime.ready()
    assert.equal(warnings.length, 1)
    assert.equal(runtime.rows.get(doomed.topicId)?.deletionPending, true)
    assert.equal((await profiles.pending(doomed.topicId)).text, '')
    assert.equal(await store.receipt(doomed.topicId), undefined)
    assert.equal((await store.load()).deleting.length, 1)
    const retry = runtimeFor(root)
    retry.register(profileFeature(profiles, () => ''))
    await retry.ready()
    assert.ok(await store.receipt(doomed.topicId))
    assert.equal((await profiles.pending(doomed.topicId)).text, '')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('failure before a marker does not remove, alter or partially clean a Topic', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    const existing = record('session-intact')
    await store.write(existing)
    const runtime = runtimeFor(root)
    let hooks = 0
    runtime.register({ name: 'migration', deleting: () => { hooks++ } })
    await runtime.ready()
    const original = runtime.topic(existing.topicId)
    // The atomic marker rename cannot overwrite a directory.
    await mkdir(join(root, 'catalog', `${existing.topicId}.deleting.json`))
    await assert.rejects(runtime.delete({ topicId: existing.topicId, confirm: existing.topicId }),
      error => error instanceof TopicDeletionError && error.state === 'intact')
    assert.equal(runtime.topic(existing.topicId), original)
    assert.equal(runtime.rows.active(existing.sourceId), existing.topicId)
    assert.equal(hooks, 0)
    assert.equal(await store.receipt(existing.topicId), undefined)
    await runtime.rename({ topicId: existing.topicId, title: 'Still writable' })
    assert.equal(runtime.topic(existing.topicId)?.title, 'Still writable')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a document passage for an archived or deleted Topic is refused with its reason, before any draft', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    const archived = { ...record('session-archived'), archivedAt: 1 }
    await store.write(archived)
    const runtime = runtimeFor(root)
    await runtime.ready()
    const evidence = { kind: 'document' as const, selectionId: randomUUID(), intent: 'ask' as const, label: 'Book · page 3' }
    const refused = (reason: string) => (error: unknown) => {
      const remote = error as { code?: string; details?: { issues?: { reason?: string }[] } }
      return remote.code === 'gateway/bad-request' && remote.details?.issues?.[0]?.reason === reason
    }
    const signal = new AbortController().signal
    await assert.rejects(runtime.prepare({ sourceId: archived.sourceId, target: { topicId: archived.topicId }, evidence }, undefined, signal), refused('archived'))
    await assert.rejects(runtime.prepare({ sourceId: archived.sourceId, target: { topicId: 'session-deleted' }, evidence }, undefined, signal), refused('gone'))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a failed feature hook leaves a retryable deletion, never an editable Topic', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    const doomed = record('session-deleting')
    const { topicId, sourceId } = doomed
    await store.write(doomed)
    const runtime = runtimeFor(root)
    const release = runtime.register({ name: 'migration', deleting: () => { throw new Error('sharing violation') } })
    const request = { topicId, confirm: topicId }
    await assert.rejects(runtime.delete(request), error => error instanceof TopicDeletionError && error.state === 'pending')
    assert.equal(runtime.topic(topicId), undefined)
    assert.equal(runtime.rows.list(sourceId, false)[0]?.deletionPending, true)
    assert.equal(runtime.rows.active(sourceId), undefined)
    assert.equal((await store.load()).deleting.length, 1)
    await assert.rejects(runtime.rename({ topicId, title: 'New title' }), /does not exist/u)
    await assert.rejects(runtime.archive({ topicId, archived: true }), /does not exist/u)
    await assert.rejects(runtime.acquire(topicId, new AbortController().signal), /does not exist/u)
    await assert.rejects(runtime.deliver({ topicId, preset: 'explain' }, new AbortController().signal), /does not exist/u)
    await assert.rejects(runtime.prepare({ sourceId, target: { topicId } }, undefined, new AbortController().signal), /does not exist/u)
    await assert.rejects(runtime.importTopic(doomed), /already exists/u)
    assert.equal(await store.receipt(topicId), undefined)
    release()
    assert.deepEqual(await runtime.delete(request), { deleted: true })
    assert.ok(await store.receipt(topicId))
    assert.equal((await store.load()).deleting.length, 0)
    assert.equal(runtime.rows.list(sourceId, true).length, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('only the matching committed evidence notice locates a bounded excerpt', () => {
  const first = new FirstQuote()
  const quote = 'a'.repeat(199) + '🙂 and more'
  const notice = (id: string) => ({ type: 'user/message', data: evidenceNotice(id, [quote], [
    { quote: 0, location: 'source', record: { kind: 'chat', messageId: 'source-message', seq: 22 } },
  ]) }) as SessionEvent
  assert.equal(first.append(userEvent(0, '> not a user quote', 'notice', 'runtime-context')), undefined)
  assert.deepEqual(first.append(userEvent(1, `> ${quote}`)), { excerpt: 'a'.repeat(199) })
  assert.equal(first.append(notice('another')), undefined)
  assert.deepEqual(first.append(notice('u1')), { excerpt: 'a'.repeat(199), messageId: 'source-message', seq: 22 })
  assert.equal(first.append(userEvent(4, '> replacement')), undefined)
})

test('one unreadable record is quarantined and never blocks the others', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    await store.write(record('session-good'))
    await writeFile(join(root, 'catalog', 'session-bad.json'), '{ not json')
    await writeFile(join(root, 'catalog', 'session-wrong.json'), JSON.stringify(record('session-other')))
    await writeFile(join(root, 'catalog', 'session-future.json'), JSON.stringify({ version: 2, topicId: 'session-future' }))
    const loaded = await store.load()
    assert.deepEqual(loaded.records.map(item => item.topicId), ['session-good'])
    assert.equal(loaded.quarantined.length, 2)
    assert.equal(loaded.newer.length, 1)
    assert.deepEqual((await readdir(join(root, 'catalog', 'quarantine'))).length, 2)
    assert.ok((await readdir(join(root, 'catalog'))).includes('session-future.json'))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an unfinished deletion is reported on load, and a finished one leaves only its receipt', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root)
    const doomed = record('session-doomed')
    await store.write(doomed)
    await store.markDeleting(doomed)
    const loaded = await new TopicStore(root).load()
    assert.deepEqual(loaded.records, [])
    assert.deepEqual(loaded.deleting.map(item => item.topicId), ['session-doomed'])
    await store.finishDeleting(doomed, 99)
    assert.deepEqual(await readdir(join(root, 'catalog')), [])
    assert.deepEqual(await store.receipt('session-doomed'), { version: 1, topicId: 'session-doomed', sourceId: 'session-source', deletedAt: 99 })
    assert.equal(await store.receipt('session-unknown'), undefined)
    const receipt = JSON.parse(await readFile(join(root, 'receipts', 'deleted', 'session-doomed.json'), 'utf8')) as Record<string, unknown>
    assert.deepEqual(Object.keys(receipt).sort(), ['deletedAt', 'sourceId', 'topicId', 'version'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('file stems keep host ids and encode anything else', () => {
  assert.equal(fileStem('session-0b6f'), 'session-0b6f')
  assert.equal(fileStem('a:b'), '~a%3Ab')
  assert.equal(fileStem('.hidden'), '~.hidden')
})

test('a missing or invalid kind of a code lecture is quarantined without changing assets or overriding a typed catalog', async () => {
  const root = await tempRoot()
  try {
    const store = new TopicStore(root), warnings: string[] = []
    const runtime = runtimeFor(root, warnings)
    const code = { origin: { kind: 'turn' as const, turn: 1, seq: 2 }, requestId: randomUUID() }
    const paper = { kind: 'code' as const, requestId: randomUUID(), documentId: randomUUID(), revision: 'a'.repeat(64), pages: [1, 20] as [number, number] }
    const add = async (name: string, file: string, body: string, patch: Partial<TopicRecord> = {}) => {
      const item = record(`session-${name}`, patch), dir = runtime.assetsDir(item.topicId)
      await store.write(item)
      await mkdir(dir, { recursive: true })
      if (file === 'code') await mkdir(join(dir, file))
      else await writeFile(join(dir, file), body)
      return item.topicId
    }
    const rejected = [
      await add('broken', 'kind.json', '{'),
      await add('unknown', 'kind.json', JSON.stringify({ version: 2, code })),
      await add('mixed', 'kind.json', JSON.stringify({ version: 1, code, paper })),
      await add('extra', 'kind.json', JSON.stringify({ version: 1, code, other: true })),
      await add('empty', 'kind.json', JSON.stringify({ version: 1 })),
      await add('bad-range', 'kind.json', JSON.stringify({ version: 1, paper: { ...paper, pages: [20, 1] } })),
      await add('stripped-code', 'code', ''),
    ]
    // Without its kind file an old paper Topic is still a conversation; only its first run is unknown.
    const kept = [await add('stripped-paper', 'paper.json', '{}'), await add('stripped-picks', 'paper-context.json', '{}')]
    const mixed = JSON.stringify({ version: 1, paper })
    const authoritative = await add('typed', 'kind.json', mixed, { code })
    const corrupt = await add('typed-bad', 'kind.json', '{', { paper })
    const intact = await add('typed-legacy', 'paper.json', '{}', { paper })
    const regular = await add('notes-only', 'notes.json', '{}')
    const stale = await add('deleted', 'kind.json', JSON.stringify({ version: 1, code }))
    await store.finishDeleting(record(stale), 13)
    await store.write(record(stale)) // Even a copied-back old catalog row cannot defeat its deletion receipt.
    rejected.push(stale)
    await runtime.ready()
    const quarantined = await readdir(join(root, 'catalog', 'quarantine'))
    for (const id of rejected) {
      assert.equal(runtime.topic(id), undefined)
      assert.ok(quarantined.some(name => name.endsWith(`${id}.json`)))
      assert.equal((await readdir(runtime.assetsDir(id))).length, 1)
    }
    assert.equal(warnings.length, rejected.length + 2)
    assert.deepEqual(runtime.topic(authoritative)?.code, code.origin)
    assert.equal(await readFile(join(runtime.assetsDir(authoritative), 'kind.json'), 'utf8'), mixed)
    for (const id of [corrupt, intact]) assert.deepEqual(runtime.topicRuns(id).map(run => [run.id, run.documentId]), [[id, paper.documentId]])
    for (const id of kept) assert.ok(runtime.topic(id))
    assert.deepEqual(await readdir(runtime.assetsDir(intact)), ['paper.json'])
    assert.ok(runtime.topic(regular))
    await runtime.close()
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('an unreadable asset folder withholds a Topic for this start but never moves its row', async () => {
  const root = await tempRoot()
  try {
    const rows = Array.from({ length: 17 }, (_, i) => record(`session-${String(i).padStart(2, '0')}`))
    const [broken, vanishing] = [rows[0]!, rows[16]!]
    const folder = (row: TopicRecord) => join(root, 'assets', row.topicId)
    for (const row of rows) await mkdir(folder(row), { recursive: true })
    await writeFile(join(folder(broken), 'kind.json'), '{')
    // Rows are checked in batches of sixteen: the folder of the second batch disappears while the first one is handled.
    const store = new class extends TopicStore {
      override async quarantineKind(topicId: string): Promise<void> {
        await rm(folder(vanishing), { recursive: true })
        await super.quarantineKind(topicId)
      }
    }(root)
    for (const row of rows) await store.write(row)
    const events: string[] = []
    const kept = await recoverKinds(root, store, rows, (topicId, event) => events.push(`${topicId} ${event}`))
    assert.deepEqual(events, [`${broken.topicId} quarantined`, `${vanishing.topicId} unreadable`])
    assert.equal(kept.length, 15)
    assert.equal((await store.load()).records.length, 16, 'only the broken row was moved')
  } finally { await rm(root, { recursive: true, force: true }) }
})
