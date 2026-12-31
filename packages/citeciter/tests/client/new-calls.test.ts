import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newCallWatch, TopicCalls, type EventWindow, type NewCall, type WindowEntry } from '../../src/client/new-calls.ts'
import { lessonAsked, lessonLost, lessons } from '../../src/client/lessons.ts'
import { autoOpenBoard, autoOpenDecision, AUTO_OPEN_QUIET_MS } from '../../src/client/board/auto-open.ts'
import { alreadyPlaying } from '../../src/client/board/playing.ts'

const TOOLS = new Set(['board_lecture', 'citer_open'])
const event = (seq: number, type: string, data: unknown): WindowEntry => ({ type: 'event', event: { type, seq, data } })
const call = (seq: number, callId: string, name = 'board_lecture') => event(seq, 'tool/call', { turn: 1, step: 1, callId, name, arguments: '{}' })
const result = (seq: number, callId: string, meta?: unknown) =>
  event(seq, 'tool/result', { turn: 1, step: 1, message: { role: 'tool', toolCallId: callId, content: [] }, ...(meta === undefined ? {} : { meta }) })
const replace = (entries: WindowEntry[]): EventWindow => ({ entries, change: { kind: 'replace', entries } })
const append = (before: WindowEntry[], added: WindowEntry[]): EventWindow => ({ entries: [...before, ...added], change: { kind: 'append', entries: added } })
const ids = (calls: NewCall[]) => calls.map(found => `${found.stage} ${found.callId}`)

test('the window a page opened a Topic with is history; later calls are new however late they arrive', () => {
  const calls = new TopicCalls(TOOLS)
  const history = [event(1, 'user/message', {}), call(2, 'old'), result(3, 'old')]
  assert.deepEqual(calls.update(replace(history)), [], 'nothing is new before the window was taken as history')
  calls.start(replace(history))
  // A call written in one go: its call and result arrive in one append, after the turn already ended.
  const added = [event(4, 'turn/start', { turn: 2 }), call(5, 'new'), result(6, 'new', { kind: 'x' }), event(7, 'turn/end', { turn: 2 })]
  assert.deepEqual(ids(calls.update(append(history, added))), ['call new', 'result new'])
  assert.deepEqual(calls.update(append(history, added)), [], 'the same events are never new twice')
})

test('other tools, older pages and an emptied window bring nothing', () => {
  const calls = new TopicCalls(TOOLS)
  calls.start(replace([call(1, 'a')]))
  assert.deepEqual(calls.update(append([], [call(2, 'b', 'citer_read')])), [])
  assert.deepEqual(calls.update({ entries: [call(0, 'older')], change: { kind: 'prepend', entries: [call(0, 'older')] } }), [])
  assert.deepEqual(calls.update(replace([])), [], 'a disconnect empties the window')
})

test('a reconnect makes only the calls committed while the connection was down new, once', () => {
  const calls = new TopicCalls(TOOLS)
  const history = [call(1, 'old'), result(2, 'old')]
  calls.start(replace(history))
  assert.deepEqual(calls.update(replace([])), [])
  const restored = [...history, call(3, 'down'), result(4, 'down')]
  assert.deepEqual(ids(calls.update(replace(restored))), ['call down', 'result down'])
  assert.deepEqual(calls.update(replace(restored)), [], 'a second replace of the same window brings nothing')
  // A window cut to its newest page (DSH buffers older history) holds nothing above what was seen.
  assert.deepEqual(calls.update(replace(restored.slice(2))), [])
})

test('a call running when the page opened the Topic is new when its result arrives', () => {
  const calls = new TopicCalls(TOOLS)
  calls.start(replace([call(1, 'running')]))
  const found = calls.update(append([call(1, 'running')], [result(2, 'running', { kind: 'reader-open' })]))
  assert.deepEqual(found, [{ stage: 'result', callId: 'running', name: 'board_lecture', isError: false, meta: { kind: 'reader-open' } }])
})

/** A Topic Session binding as far as the watcher reads it. */
function binding(openState: string) {
  let state = { openState }
  let window: EventWindow = replace([])
  const sessionListeners = new Set<() => void>(), eventListeners = new Set<() => void>()
  return {
    binding: {
      session: { getSnapshot: () => state, subscribe: (listener: () => void) => { sessionListeners.add(listener); return () => { sessionListeners.delete(listener) } } },
      eventSource: { getSnapshot: () => window, subscribe: (listener: () => void) => { eventListeners.add(listener); return () => { eventListeners.delete(listener) } } },
    },
    open() { state = { openState: 'open' }; for (const listener of [...sessionListeners]) listener() },
    publish(next: EventWindow) { window = next; for (const listener of [...eventListeners]) listener() },
    listeners: () => sessionListeners.size + eventListeners.size,
  }
}

test('the watcher takes the history page published before the Session is open as history', () => {
  const found: string[] = []
  const watch = newCallWatch(['board_lecture'], (topicId, item) => found.push(`${topicId} ${item.stage} ${item.callId}`))
  const fake = binding('loading')
  const release = watch.watch('t', fake.binding)
  const history = [call(1, 'old'), result(2, 'old')]
  fake.publish(replace(history))
  fake.open()
  fake.publish(append(history, [call(3, 'new')]))
  assert.deepEqual(found, ['t call new'])
  release()
  assert.equal(fake.listeners(), 0)
})

test('one watcher per Topic however many leases hold it; it stops with the last', () => {
  const found: string[] = []
  const watch = newCallWatch(['board_lecture'], (_topicId, item) => found.push(item.callId))
  const fake = binding('open')
  const first = watch.watch('t', fake.binding)
  const second = watch.watch('t', fake.binding)
  fake.publish(append([], [call(1, 'a')]))
  assert.deepEqual(found, ['a'], 'two leases, one call found once')
  first()
  first()
  fake.publish(append([call(1, 'a')], [call(2, 'b')]))
  assert.deepEqual(found, ['a', 'b'], 'one lease still holds the Topic')
  second()
  assert.equal(fake.listeners(), 0)
  assert.doesNotThrow(() => { watch.watch('u', { session: fake.binding.session })() }, 'a DSH without an event window watches nothing')
})

test('a new lecture opens the board only on screen, never over another board that plays, and once per Topic in ten minutes', () => {
  const base = { enabled: true, shown: true, topicId: 't', boards: [] as { topicId: string; playing: boolean; visible: boolean }[], last: undefined, now: 1_000_000 }
  assert.equal(autoOpenDecision(base), 'open')
  assert.equal(autoOpenDecision({ ...base, enabled: false }), 'skip')
  assert.equal(autoOpenDecision({ ...base, shown: false }), 'skip', 'the student left the Topic')
  assert.equal(autoOpenDecision({ ...base, boards: [{ topicId: 'u', playing: true, visible: false }] }), 'skip')
  assert.equal(autoOpenDecision({ ...base, boards: [{ topicId: 'u', playing: false, visible: true }] }), 'open')
  assert.equal(autoOpenDecision({ ...base, boards: [{ topicId: 't', playing: false, visible: true }] }), 'play', 'a board on screen plays it')
  assert.equal(autoOpenDecision({ ...base, boards: [{ topicId: 't', playing: true, visible: false }], last: base.now - 1000 }), 'open', 'a board in a tab behind the Topic comes to the front')
  assert.equal(autoOpenDecision({ ...base, boards: [{ topicId: 't', playing: false, visible: true }, { topicId: 't', playing: false, visible: false }] }), 'play')
  assert.equal(autoOpenDecision({ ...base, last: base.now - 1000 }), 'skip', 'a board closed a moment ago stays closed')
  assert.equal(autoOpenDecision({ ...base, last: base.now - AUTO_OPEN_QUIET_MS }), 'open')
})

test('a new lecture starts the board unless it already plays; a click always starts the call', () => {
  assert.equal(alreadyPlaying({ fresh: true }, 'paused'), false, 'a board that opened after the commit plays it')
  assert.equal(alreadyPlaying({ fresh: true }, 'idle'), false)
  assert.equal(alreadyPlaying({ fresh: true }, 'playing'), true, 'a board playing the live round goes on')
  assert.equal(alreadyPlaying({ fresh: true }, 'waiting-teacher'), true)
  assert.equal(alreadyPlaying({}, 'playing'), false)
})

test('the row and the watcher ask for one call: it opens and plays once; a board on screen only plays', () => {
  const done: string[] = []
  const boards: { topicId: string; playing: boolean; visible: boolean }[] = []
  const seat = { claimed: new Set<string>(), opened: new Map<string, number>(), settings: { getSnapshot: () => ({ boardAutoOpen: true }) }, client: { boards },
    topics: { shown: () => true }, request: (topicId: string, callId: string, fresh: boolean) => done.push(`play ${topicId} ${callId} ${fresh}`),
    place: (sourceId: string, topicId: string) => done.push(`open ${sourceId} ${topicId}`) }
  autoOpenBoard(seat, 's', 't', 'c1', { left: 0, width: 400 })
  autoOpenBoard(seat, 's', 't', 'c1')
  assert.deepEqual(done, ['play t c1 true', 'open s t'])
  boards.push({ topicId: 't', playing: false, visible: true })
  autoOpenBoard(seat, 's', 't', 'c2')
  assert.deepEqual(done.slice(2), ['play t c2 true'], 'the open board plays the next lecture without moving')
  autoOpenBoard(seat, 's', 't', 'c3', { left: 0, width: 0 })
  assert.equal(done.length, 3, 'a row without a box on screen opens nothing')
  boards[0]!.visible = false
  autoOpenBoard(seat, 's', 't', 'c4')
  assert.deepEqual(done.slice(3), ['play t c4 true', 'open s t'], 'a board behind another tab is brought to the front')
})

test('a lesson asked for with 上黑板讲 opens a board closed a moment ago, once, and is over when it begins', () => {
  const placed: string[] = []
  const seat = { claimed: new Set<string>(), opened: new Map([['t', Date.now()]]), settings: { getSnapshot: () => ({ boardAutoOpen: true }) },
    client: { boards: [] }, topics: { shown: () => true }, request() {}, place(_source: string, topic: string) { placed.push(topic) } }
  autoOpenBoard(seat, 's', 't', 'c1')
  assert.deepEqual(placed, [], 'an ordinary lecture leaves a closed board closed')
  lessonAsked('t', true)
  autoOpenBoard(seat, 's', 't', 'c2')
  assert.deepEqual(placed, ['t'])
  assert.equal(lessons.getSnapshot().has('t'), false)
  autoOpenBoard(seat, 's', 't', 'c3')
  assert.deepEqual(placed, ['t'])
})

test('a lesson whose run ended is forgotten; one whose run has not shown yet is not', () => {
  const lesson = { at: 1000, opens: true }
  assert.equal(lessonLost(lesson, false, 1500), false)
  assert.equal(lessonLost(lesson, true, 1500), true)
  assert.equal(lessonLost(lesson, false, 60_000), true)
})
