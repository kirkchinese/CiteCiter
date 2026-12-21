import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TopicCatalog } from '../src/host/topic-catalog.ts'
import type { TopicsFrame, TopicSummary } from '../src/shared/protocol.ts'

function topic(topicId: string, sourceId: string, patch: Partial<TopicSummary> = {}): TopicSummary {
  return { topicId, sourceId, title: topicId, titleSource: 'excerpt', archived: false, createdAt: 1, updatedAt: 1, running: false, attention: false, ...patch }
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

test('a follower receives a baseline of its source, then one frame per change', async () => {
  const catalog = new TopicCatalog()
  catalog.upsert(topic('a', 's1'))
  catalog.upsert(topic('x', 's2'))
  const abort = new AbortController()
  const frames = catalog.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  const [baseline] = await take(frames, 1)
  assert.deepEqual(baseline, { type: 'baseline', topics: [topic('a', 's1')], activeTopicId: null })
  const next = take(frames, 3)
  catalog.upsert(topic('b', 's1'))
  catalog.upsert(topic('y', 's2'))
  catalog.setActive('s1', 'b')
  catalog.remove('a')
  assert.deepEqual(await next, [
    { type: 'upsert', topic: topic('b', 's1') },
    { type: 'active', topicId: 'b' },
    { type: 'remove', topicId: 'a' },
  ])
  abort.abort()
  assert.equal((await frames.next()).done, true)
})

test('archiving removes a Topic from a follower that hides archived Topics', async () => {
  const catalog = new TopicCatalog()
  catalog.upsert(topic('a', 's1'))
  const abort = new AbortController()
  const hidden = catalog.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  const all = catalog.follow({ sourceId: 's1', includeArchived: true }, abort.signal)
  await take(hidden, 1)
  await take(all, 1)
  const hiddenFrames = take(hidden, 2)
  const allFrames = take(all, 2)
  catalog.upsert(topic('a', 's1', { archived: true }))
  catalog.upsert(topic('a', 's1', { archived: false }))
  assert.deepEqual(await hiddenFrames, [{ type: 'remove', topicId: 'a' }, { type: 'upsert', topic: topic('a', 's1') }])
  assert.deepEqual(await allFrames, [{ type: 'upsert', topic: topic('a', 's1', { archived: true }) }, { type: 'upsert', topic: topic('a', 's1') }])
  abort.abort()
})

test('removing the active Topic clears the active id', async () => {
  const catalog = new TopicCatalog()
  catalog.upsert(topic('a', 's1'))
  catalog.setActive('s1', 'a')
  const abort = new AbortController()
  const frames = catalog.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  assert.deepEqual(await take(frames, 1), [{ type: 'baseline', topics: [topic('a', 's1')], activeTopicId: 'a' }])
  const next = take(frames, 2)
  catalog.remove('a')
  assert.deepEqual(await next, [{ type: 'active', topicId: null }, { type: 'remove', topicId: 'a' }])
  abort.abort()
})

test('rows cannot move between sources and active Topics must belong to their source', () => {
  const catalog = new TopicCatalog()
  catalog.upsert(topic('a', 's1'))
  assert.throws(() => { catalog.upsert(topic('a', 's2')) }, /another source/u)
  assert.throws(() => { catalog.setActive('s2', 'a') }, /does not belong/u)
})

test('an aborted follower stops listening', async () => {
  const catalog = new TopicCatalog()
  const abort = new AbortController()
  const frames = catalog.follow({ sourceId: 's1', includeArchived: false }, abort.signal)
  await take(frames, 1)
  const ended = frames.next()
  abort.abort()
  assert.equal((await ended).done, true)
  catalog.upsert(topic('a', 's1'))
})
