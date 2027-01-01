import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTopicFeeds, type FeedItem, type FeedStream } from '../src/client/topic-feed.ts'
import type { TopicsFrame } from '../src/shared/protocol.ts'

/** A stream the test pushes frames into. */
class FakeStream implements FeedStream {
  readonly accepted: TopicsFrame[] = []
  disposed = false
  #queue: FeedItem[] = []
  #wake: (() => void) | undefined
  #failure: Error | undefined

  push(value: TopicsFrame): void {
    this.#queue.push({ value, accept: () => { this.accepted.push(value) } })
    this.#wake?.()
  }

  fail(error: Error): void {
    this.#failure = error
    this.#wake?.()
  }

  dispose(): Promise<void> {
    this.disposed = true
    this.#wake?.()
    return Promise.resolve()
  }

  async *[Symbol.asyncIterator](): AsyncIterator<FeedItem> {
    for (;;) {
      const item = this.#queue.shift()
      if (item !== undefined) {
        yield item
        continue
      }
      if (this.#failure !== undefined) throw this.#failure
      if (this.disposed) return
      await new Promise<void>((resolve) => { this.#wake = resolve })
    }
  }
}

const tick = (): Promise<void> => new Promise(resolve => setImmediate(resolve))

test('a feed opens its stream on the first subscriber and closes it after the last', async () => {
  const streams: FakeStream[] = []
  const feeds = createTopicFeeds(() => {
    const stream = new FakeStream()
    streams.push(stream)
    return stream
  })
  const feed = feeds.get('s1')
  assert.equal(feeds.get('s1'), feed)
  assert.equal(streams.length, 0)
  let notified = 0
  const first = feed.subscribe(() => { notified++ })
  const second = feed.subscribe(() => {})
  assert.equal(streams.length, 1)
  streams[0]?.push({ type: 'baseline', topics: [], activeTopicId: null })
  await tick()
  assert.equal(feed.getSnapshot().topics.loaded, true)
  assert.equal(notified, 1)
  assert.equal(streams[0]?.accepted.length, 1)
  first()
  assert.equal(streams[0]?.disposed, false)
  second()
  assert.equal(streams[0]?.disposed, true)
  assert.equal(feed.getSnapshot().topics.loaded, false)
  feed.subscribe(() => {})()
  assert.equal(streams.length, 2)
  await feeds.dispose()
})

test('only baselines are accepted and a terminal failure is published', async () => {
  const stream = new FakeStream()
  const feeds = createTopicFeeds(() => stream)
  const feed = feeds.get('s1')
  const unsubscribe = feed.subscribe(() => {})
  stream.push({ type: 'baseline', topics: [], activeTopicId: null })
  stream.push({ type: 'active', topicId: null })
  stream.fail(new Error('host gone'))
  await tick()
  assert.equal(stream.accepted.length, 1)
  assert.equal(feed.getSnapshot().failure, 'host gone')
  unsubscribe()
  await feeds.dispose()
})

test('dispose closes open streams and later subscribers open none', async () => {
  const streams: FakeStream[] = []
  const feeds = createTopicFeeds(() => {
    const stream = new FakeStream()
    streams.push(stream)
    return stream
  })
  feeds.get('s1').subscribe(() => {})
  await feeds.dispose()
  assert.equal(streams[0]?.disposed, true)
  feeds.get('s2').subscribe(() => {})
  assert.equal(streams.length, 1)
})

test('remove frames invalidate window-owned Topic state once the row is absent', async () => {
  const stream = new FakeStream()
  const removed: string[] = []
  const feeds = createTopicFeeds(() => stream, (source, id) => {
    assert.equal(feeds.get(source).getSnapshot().topics.topics.length, 0)
    removed.push(id)
  })
  const off = feeds.get('main').subscribe(() => {})
  stream.push({ type: 'baseline', topics: [{ topicId: 'old', sourceId: 'main', title: '', titleSource: 'excerpt',
    archived: false, running: false, attention: false, createdAt: 1, updatedAt: 2 }], activeTopicId: 'old' })
  stream.push({ type: 'remove', topicId: 'old' })
  await tick()
  assert.deepEqual(removed, ['old'])
  off()
  await feeds.dispose()
})
