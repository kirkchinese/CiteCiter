import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseTopicAddress, topicAddress } from '../src/shared/addresses.ts'
import { PACKAGE, sessionIdSchema, topicsFrameSchema, type TopicSummary } from '../src/shared/protocol.ts'
import { applyTopicsFrame, EMPTY_TOPICS } from '../src/shared/topics-state.ts'
import { DESCRIPTORS, METHODS, RESERVED_METHOD_NAMES, SCHEMAS } from '../src/shared/typert.ts'

function topic(topicId: string, updatedAt: number): TopicSummary {
  return { topicId, sourceId: 's', title: topicId, titleSource: 'user', archived: false, createdAt: 0, updatedAt, running: false, attention: false }
}

test('Topic addresses round-trip and reject other addresses', () => {
  const id = 'session-2f6b:a.b'
  assert.equal(parseTopicAddress(topicAddress(id)), id)
  assert.equal(parseTopicAddress('dsh-resource://citeciter/topic/'), undefined)
  assert.equal(parseTopicAddress('dsh-resource://citeciter/topic/a/b'), undefined)
  assert.equal(parseTopicAddress('dsh-resource://citeciter/topic/%E0%A4%A'), undefined)
  assert.equal(parseTopicAddress(`dsh-resource://citeciter/topic/${encodeURIComponent('a/b')}`), undefined)
  assert.equal(parseTopicAddress('dsh-resource://file/topic/x'), undefined)
})

test('session ids refuse path separators and control characters', () => {
  assert.equal(sessionIdSchema.safeParse('session-1').success, true)
  for (const bad of ['', 'a/b', 'a\\b', 'a\nb', 'x'.repeat(201)]) assert.equal(sessionIdSchema.safeParse(bad).success, false, bad)
})

test('the Topic list folds frames in update order', () => {
  let state = applyTopicsFrame(EMPTY_TOPICS, { type: 'baseline', topics: [topic('a', 1), topic('b', 2)], activeTopicId: 'a' })
  assert.deepEqual(state.topics.map(row => row.topicId), ['b', 'a'])
  assert.equal(state.loaded, true)
  state = applyTopicsFrame(state, { type: 'upsert', topic: topic('a', 3) })
  assert.deepEqual(state.topics.map(row => row.topicId), ['a', 'b'])
  state = applyTopicsFrame(state, { type: 'remove', topicId: 'a' })
  assert.deepEqual(state.topics.map(row => row.topicId), ['b'])
  assert.equal(state.activeTopicId, null)
  assert.equal(applyTopicsFrame(state, { type: 'remove', topicId: 'missing' }), state)
  assert.equal(applyTopicsFrame(state, { type: 'active', topicId: null }), state)
})

test('every method has one strict descriptor whose schemas are registered', () => {
  assert.deepEqual(DESCRIPTORS.map(descriptor => descriptor.method), Object.keys(METHODS))
  for (const method of Object.keys(METHODS)) assert.ok(!RESERVED_METHOD_NAMES.includes(method), `${method} collides with the namespace service`)
  for (const descriptor of DESCRIPTORS) {
    const spec = METHODS[descriptor.method as keyof typeof METHODS]
    assert.equal(descriptor.id, `${PACKAGE}#citeciter/${descriptor.method}`)
    assert.equal(descriptor.mode, spec.mode === 'stream' ? 'stream' : undefined)
    assert.deepEqual(descriptor.parameters.map(parameter => parameter.name), ['input'])
    for (const codec of [descriptor.parameters[0]?.codec, descriptor.result]) {
      assert.ok(codec !== undefined && codec.mode === 'strict')
      const name = codec.typeSymbol.slice(`${PACKAGE}#`.length)
      assert.ok(Object.hasOwn(SCHEMAS, name), name)
    }
  }
})

test('wire schemas reject frames outside the contract', () => {
  assert.equal(topicsFrameSchema.safeParse({ type: 'baseline', topics: [], activeTopicId: null }).success, true)
  assert.equal(topicsFrameSchema.safeParse({ type: 'baseline', topics: [] }).success, false)
  assert.equal(topicsFrameSchema.safeParse({ type: 'changed' }).success, false)
})
