import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileStem, TopicRows, TopicStore, type TopicRecord } from '../src/host/catalog.ts'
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
  } finally {
    await rm(root, { recursive: true, force: true })
  }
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
