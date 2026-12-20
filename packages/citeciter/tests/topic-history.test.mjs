import assert from 'node:assert/strict'
import test from 'node:test'
import { TopicHistory } from '../lib/types/topic-history.js'
import { citeCiterRequestSchema, citeCiterResponseSchema } from '../lib/types/topic.js'
import { applyTopicUpdate, shareHistory } from '../lib/types/client/response-guard.js'
import { readNativeState } from '../lib/types/native-session-read.js'
import { latestObservedSeq, projectTopicUsage } from '../lib/types/topic-log.js'

const topic = {
  topicId: 1, sessionId: 'session', sourceSessionId: 'source', citation: null, documentId: null,
  title: 'Topic', titlePending: false, archived: false, running: true, sourceAvailable: true,
  createdAt: 1, updatedAt: 2, observedThroughSeq: null, modelConfig: { provider: 'p', model: 'm' },
}
const state = { topic, pendingQuestion: null, pendingQuestions: [] }
const message = seq => ({ type: 'user/message', seq, time: seq, data: {
  id: `q${seq}`, source: { kind: 'user' }, content: [{ type: 'text', text: 'x'.repeat(1024) }],
} })
const liveMessage = { id: 'partial:a', role: 'assistant', seq: 1, streaming: true, text: 'Hello', reasoning: null }
const wire = response => citeCiterResponseSchema.parse(JSON.parse(JSON.stringify(response)))

const event = (type, data) => ({ type, data })
const start = turn => event('turn/start', { turn })
const end = (turn, reason = { kind: 'completed' }) => event('turn/end', { turn, reason })
const call = (callId, name) => event('tool/call', { callId, name, arguments: '{}' })
const result = (toolCallId, meta) => event('tool/result', { message: { toolCallId, content: [{ type: 'text', text: 'ok' }] }, meta })
const answer = (id, inputTokens) => event('assistant/message', {
  turn: 2, step: 1, message: { id, content: [{ type: 'text', text: 'done' }] }, stream: [], usage: { inputTokens, outputTokens: 4 },
})
const append = (log, ...events) => ({ ...log, events: [...log.events, ...events.map((row, i) => ({ ...row, seq: log.events.length + i, time: 2 }))] })
const session = () => ({ owner: {}, events: [], inheritedEventCount: 0, renderKeys: new Map() })

test('each append agrees with a cold replay, including tool correction, usage replacement and stream settlement', () => {
  const history = new TopicHistory()
  let log = append(session(), message(0), start(1), message(1), end(1))
  log.inheritedEventCount = 1
  let current = wire(history.response(log, state)).topic
  const first = current.messages[0]
  const check = (expected, ...events) => {
    if (events.length > 0) log = append(log, ...events)
    const response = wire(history.response(log, state, current.historyRevision))
    assert.equal(response.kind, expected)
    current = response.kind === 'topic' ? response.topic : applyTopicUpdate(current, response)
    const cold = wire(new TopicHistory().response(log, state)).topic
    assert.deepEqual(current, { ...cold, historyRevision: current.historyRevision })
    assert.deepEqual(current.usage, projectTopicUsage(log))
    assert.equal(history.read(log).observedThroughSeq, latestObservedSeq(log.events))
    return response
  }
  check('topic-update', start(2), message(3), event('step/start', { turn: 2 }), event('request/context', { contextWindow: 4096 }))
  check('topic-update', call('a', 'read_source_session'), call('b', 'other'))
  const fix = check('topic-update', result('a', { capturedThroughSeq: 42 }))
  assert.equal(fix.splice.keep, 2)
  check('topic-update', result('b'))
  log.liveMessage = { ...liveMessage, seq: log.events.length }
  check('topic-update')
  log.renderKeys.set(log.events.length, liveMessage.id)
  delete log.liveMessage
  check('topic-update', answer('answer', 32))
  check('topic-update', answer('replacement', 64))
  assert.equal(current.usage.inputTokens, 64)
  assert.equal(current.messages[0], first)
  check('topic-update', end(2, { kind: 'error', error: { message: 'offline' } }))
  check('topic-update', event('step/start', { turn: 3 }))
  check('topic-update', start(3))
  check('topic', result('a', { capturedThroughSeq: 3 }))
  check('topic', end(3))
  const beforeBoard = current.board
  check('topic-update', start(4), call('board', 'blackboard_apply'))
  assert.equal(current.board, beforeBoard)
  check('topic-update', result('board'))
  assert.equal(current.board.invalid, 1)
  const afterBoard = current.board
  check('topic-update', end(4))
  assert.equal(current.board, afterBoard)
  check('topic', start(5), event('llm/retry-started', { turn: 5, step: 1, retryId: 'r' }), end(5))
  check('topic', start(6), event('approval/asked', { id: 'approval' }), end(6))
})

test('a stale base, wrong range, different owner, late alias or replaced boundary cannot patch displayed history', () => {
  const history = new TopicHistory()
  const log = append(session(), start(1), message(1), end(1))
  const full = history.snapshot(log, state)
  const next = append(log, start(2), message(2))
  assert.equal(history.response({ ...next, owner: {}, events: next.events.slice() }, state, full.historyRevision).kind, 'topic')
  const patch = history.response(next, state, full.historyRevision)
  const current = applyTopicUpdate(full, patch)
  assert.throws(() => applyTopicUpdate(current, patch))
  for (const changes of [{ count: 0 }, { keep: 99 }, { messages: [liveMessage] }]) {
    assert.throws(() => applyTopicUpdate(full, { ...patch, splice: { ...patch.splice, ...changes } }))
  }
  assert.equal(history.response(next, state, full.historyRevision).kind, 'topic')
  next.renderKeys.set(1, 'late')
  const settled = append(next, end(2))
  const fresh = history.response(settled, state, current.historyRevision)
  assert.equal(fresh.kind, 'topic')
  const other = append(settled, start(3))
  other.events[settled.events.length - 1] = { ...settled.events.at(-1) }
  assert.equal(history.response(other, state, fresh.topic.historyRevision).kind, 'topic')
})

test('one new turn after 2,000 completed turns never traverses or sends the settled prefix', t => {
  const history = new TopicHistory()
  const log = append(session(), ...Array.from({ length: 2000 }, (_, i) => [start(i), message(i), end(i)]).flat())
  const full = history.snapshot(log, state)
  const next = append(log, start(2000), message(2000), end(2000))
  next.events = new Proxy(next.events, { get(target, key) {
    if (typeof key === 'string' && /^\d+$/.test(key)) assert.ok(Number(key) >= log.events.length - 1, `read prefix ${key}`)
    return Reflect.get(target, key)
  } })
  const response = wire(history.response(next, state, full.historyRevision))
  assert.equal(response.splice.keep, 2000)
  assert.equal(response.splice.messages.length, 1)
  assert.equal(applyTopicUpdate(full, response).messages.length, 2001)
  const bytes = Buffer.byteLength(JSON.stringify(response))
  t.diagnostic(`Append: ${bytes} bytes`)
  assert.ok(bytes < 2048)
})

test('an assistant append does not replay earlier events in the same long turn', () => {
  const history = new TopicHistory()
  const log = append(session(), start(2), ...Array.from({ length: 500 }, (_, i) => message(i)))
  const full = history.snapshot(log, state)
  const next = append(log, answer('settled', 42))
  next.events = new Proxy(next.events, { get(target, key) {
    if (key === '1') assert.fail('replayed earlier message')
    return Reflect.get(target, key)
  } })
  const response = wire(history.response(next, state, full.historyRevision))
  assert.equal(response.splice.keep, 500)
  assert.equal(response.splice.messages[0].id, 'settled')
})

test('queue refresh stops at the newest turn, while explicit receipt recovery still reads the old inbox', () => {
  const admission = message(1)
  admission.data.source.rpcId = 'request'
  const log = append(session(), start(1), admission, end(1), start(2), end(2, { kind: 'error', error: { message: 'offline' } }))
  let reads = 0
  const events = new Proxy(log.events, { get(target, key) { if (key === '1') reads++; return Reflect.get(target, key) } })
  const agent = { inbox: { nextTurn: [], nextStep: [] }, session: { snapshotEvents: () => events } }
  assert.equal(readNativeState(agent, []).error, 'offline')
  assert.equal(reads, 0)
  assert.equal(readNativeState(agent, ['request']).receipts[0].requestId, 'request')
  assert.equal(reads, 1)
})

test('only the matching immutable log can omit history; a restart, append or settlement invalidates it', () => {
  const history = new TopicHistory()
  const log = { events: [message(0)], inheritedEventCount: 0, renderKeys: new Map() }
  const full = wire(history.response(log, state))
  const { historyRevision } = full.topic
  assert.equal(full.kind, 'topic')
  assert.ok(citeCiterRequestSchema.safeParse({ action: 'get', topicSessionId: 'session', historyRevision }).success)
  assert.equal(history.response(log, state, historyRevision).kind, 'topic-update')
  assert.equal(new TopicHistory().response(log, state, historyRevision).kind, 'topic')
  const appended = history.response({ ...log, events: [...log.events, message(1)] }, state, historyRevision)
  assert.equal(appended.topic.messages.length, 2)
  assert.notEqual(appended.topic.historyRevision, historyRevision)
  log.renderKeys.set(0, 'partial:a')
  assert.equal(history.response(log, state, historyRevision).kind, 'topic')
})

test('streaming changes only the tail; clearing the stream, capture and document does not resurrect them', () => {
  const history = new TopicHistory()
  const log = { events: [message(0)], inheritedEventCount: 0 }
  const full = wire(history.response(log, { ...state, captureId: 'capture', documentTitle: 'Doc' })).topic
  const update = wire(history.response({ ...log, liveMessage }, state, full.historyRevision))
  const next = applyTopicUpdate(full, update)
  assert.equal(next.messages[0], full.messages[0])
  assert.equal(next.board, full.board)
  assert.deepEqual(next.messages[1], liveMessage)
  assert.equal(next.captureId, undefined)
  assert.equal(next.documentTitle, undefined)
  assert.equal(applyTopicUpdate(next, wire(update)).messages, next.messages)
  const changed = applyTopicUpdate(next, { ...update, liveMessage: { ...liveMessage, text: 'Hello!' } })
  assert.equal(changed.messages.length, 2)
  assert.equal(changed.messages[1].text, 'Hello!')
  const ended = wire(history.response(log, { ...state, topic: { ...topic, running: false } }, full.historyRevision))
  assert.deepEqual(applyTopicUpdate(changed, ended).messages, full.messages)
  assert.throws(() => applyTopicUpdate(full, { ...update, historyRevision: 'wrong' }))
  assert.throws(() => applyTopicUpdate(full, { ...update, state: { ...state, topic: { ...topic, sessionId: 'other' } } }))
  assert.throws(() => applyTopicUpdate(full, { ...update, liveMessage: full.messages[0] }))
})

test('full reads share only unchanged rows and preserve corrections before the tail', () => {
  const original = { topic, messages: [{ role: 'tool', running: true }, liveMessage] }
  const next = structuredClone(original)
  assert.equal(shareHistory(original, next).messages, original.messages)
  next.messages[0].running = false
  const result = shareHistory(original, next)
  assert.notEqual(result.messages[0], original.messages[0])
  assert.equal(result.messages[1], original.messages[1])
  next.topic.sessionId = 'other'
  assert.equal(shareHistory(original, next), next)
})

test('unchanged 2,000-row transcript needs no event traversal or history payload', t => {
  const history = new TopicHistory()
  let reads = 0
  const events = new Proxy(Array.from({ length: 2000 }, (_, i) => message(i)), {
    get(target, prop) { reads++; return Reflect.get(target, prop) },
  })
  const log = { events, inheritedEventCount: 0 }
  const full = wire(history.response(log, state))
  reads = 0
  const delta = wire(history.response(log, state, full.topic.historyRevision))
  assert.equal(reads, 0)
  const bytes = value => Buffer.byteLength(JSON.stringify(value))
  t.diagnostic(`Full: ${bytes(full)} bytes; unchanged: ${bytes(delta)} bytes`)
  assert.ok(bytes(delta) < 1024)
  assert.equal(applyTopicUpdate(full.topic, delta).messages, full.topic.messages)
})
