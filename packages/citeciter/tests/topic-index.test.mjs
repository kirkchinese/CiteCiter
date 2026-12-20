import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { TopicIndex } from '../lib/types/topic-index.js'

function topic(sourceSessionId, topicId) {
  return {
    schemaVersion: 2, hosted: true, storage: 'source', topicId,
    sessionId: `citeciter-${sourceSessionId}-${topicId}`, sourceSessionId, sourceCwd: '', mode: 'observer',
    scenario: 'qa', documentId: null, citation: null, modelConfig: { provider: 'p', model: 'm' },
    forkThroughSeq: null, temporaryTitle: 'Topic', cachedTitle: 'Title', cachedTitleSource: 'provider',
    cachedTitleEventSeq: 4, createdAt: 10, updatedAt: 20, archivedAt: null, sourceAvailable: true,
  }
}

async function fixture(t, sources = 1, count = 1) {
  const root = await mkdtemp(join(process.cwd(), '.topic-index-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const index = new TopicIndex()
  for (let i = 0; i < sources; i++) {
    const source = `source${i}`
    const directory = join(root, source)
    await mkdir(directory)
    index.bindSource(source, directory)
    for (let id = 1; id <= count; id++) await index.save(topic(source, id))
  }
  return index
}

test('list and warmed lookups do not read unrelated records, but still validate their own files', async t => {
  const index = await fixture(t, 2, 2)
  const restarted = new TopicIndex()
  for (const source of ['source0', 'source1']) restarted.bindSource(source, join(index.ownedDirectory(source, 1), '..'))
  await restarted.all()
  await writeFile(join(index.ownedDirectory('source1', 1), 'topic.json'), '{')
  assert.deepEqual(await restarted.list('unbound'), [])
  assert.deepEqual((await restarted.list('source0')).map(row => row.topicId), [1, 2])
  await writeFile(join(index.ownedDirectory('source0', 2), 'topic.json'), '{')
  const row = topic('source0', 1)
  await index.save({ ...row, cachedTitle: 'Changed' })
  assert.equal((await restarted.loadBySessionId(row.sessionId)).cachedTitle, 'Changed')
  await assert.rejects(restarted.findBySessionId('citeciter-source0-2'), SyntaxError)
  await assert.rejects(restarted.all(), SyntaxError)
})

test('another writer’s deletion marker hides a warmed record before cleanup', async t => {
  const index = await fixture(t)
  const row = topic('source0', 1)
  const writer = new TopicIndex()
  writer.bindSource('source0', join(index.ownedDirectory('source0', 1), '..'))
  const marker = await writer.markDeleting(row, { version: 1, id: row.sessionId, createdAt: 10, isSeeded: false })
  assert.equal(await index.findBySessionId(row.sessionId), undefined)
  assert.deepEqual(await index.list('source0'), [])
  await writer.finishDeleting(marker)
  assert.equal((await index.findDeleted(row.sessionId)).cleanup, 'complete')
})

test('locations do not follow directory links or confuse a reused number with the old Session', async t => {
  const index = await fixture(t)
  const row = topic('source0', 1)
  const directory = index.ownedDirectory('source0', 1)
  await rename(directory, `${directory}-old`)
  await symlink(`${directory}-old`, directory, 'junction')
  assert.equal(await index.findBySessionId(row.sessionId), undefined)
  await rm(directory)
  await index.save(row)
  await index.save({ ...row, sessionId: 'replacement' })
  assert.equal(await index.findBySessionId(row.sessionId), undefined)
  assert.equal((await index.loadBySessionId('replacement')).topicId, 1)
})

// Run with CITER_INDEX_BENCH=1 after compiling the Host. Timings are diagnostic only.
test('warm poll and queued list rereads', { skip: !process.env.CITER_INDEX_BENCH }, async t => {
  const index = await fixture(t, 4, 20)
  await index.all()
  const poll = () => index.loadBySessionId('citeciter-source0-1')
  const list = async () => Promise.all((await index.list('source0')).map(row => index.loadBySessionId(row.sessionId)))
  for (const read of [poll, list]) {
    await read()
    const times = []
    for (let i = 0; i < 9; i++) {
      const start = performance.now()
      const result = await read()
      times.push(performance.now() - start)
      assert.equal(read === list ? result.length : result.topicId, read === list ? 20 : 1)
    }
    t.diagnostic(`${read.name} median: ${times.sort((a, b) => a - b)[4].toFixed(3)} ms`)
  }
})
