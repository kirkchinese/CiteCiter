import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCiteciterResources, resourceKindOf, topicBoardAddress } from '../src/client/resources.ts'

declare module '../src/client/resources.ts' {
  interface CiteciterResourceMap {
    doc: { address: string }
  }
}

async function collect<T>(stream: AsyncIterable<T>, limit: number): Promise<T[]> {
  const frames: T[] = []
  for await (const frame of stream) {
    frames.push(frame)
    if (frames.length === limit) break
  }
  return frames
}

test('resourceKindOf reads only known kinds', () => {
  assert.equal(resourceKindOf('dsh-resource://citeciter/topic/session-1'), 'topic')
  assert.equal(resourceKindOf('dsh-resource://citeciter/doc/a/1'), 'doc')
  assert.equal(resourceKindOf(topicBoardAddress('session-1')), 'board')
  assert.equal(resourceKindOf('dsh-resource://citeciter/other/x'), undefined)
  assert.equal(resourceKindOf('dsh-resource://file/x'), undefined)
})

test('the provider fails unknown addresses at once', async () => {
  const { provider } = createCiteciterResources()
  const [frame] = await collect(provider.open('dsh-resource://citeciter/nope/x', { signal: new AbortController().signal }), 1)
  assert.equal(frame?.ok, false)
})

test('an address waits for its route, then carries the kind', async () => {
  const resources = createCiteciterResources()
  const frames = collect(resources.provider.open('dsh-resource://citeciter/doc/a/1', { signal: new AbortController().signal }), 1)
  const dispose = resources.route('doc', async function* (address) { yield { ok: true, value: { address } } })
  assert.deepEqual(await frames, [{ ok: true, value: { kind: 'doc', value: { address: 'dsh-resource://citeciter/doc/a/1' } } }])
  assert.throws(() => resources.route('doc', async function* () {}), /already has a route/u)
  dispose()
  resources.route('doc', async function* () {})
})

test('aborting while waiting for a route ends the stream', async () => {
  const resources = createCiteciterResources()
  const controller = new AbortController()
  const frames = collect(resources.provider.open('dsh-resource://citeciter/board/x', { signal: controller.signal }), 1)
  controller.abort()
  assert.deepEqual(await frames, [])
})
