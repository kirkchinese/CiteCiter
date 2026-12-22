import assert from 'node:assert/strict'
import { test } from 'node:test'
import { acceptCall, EMPTY_LECTURE, textMathProvider } from '@citeciter/lecture-engine'
import type { LectureFrame } from '../src/shared/board.ts'
import { spoken, TopicLecture } from '../src/host/board/lecture.ts'

const LECTURE = {
  scene: { title: 'Right triangles', layout: 'full' },
  beats: [
    { id: 'b1', say: '先看这个直角三角形。', do: [{ op: 'write', el: { id: 'title', text: 'Pythagoras' } }] },
    { id: 'b2', say: '最长的边[[1]]叫斜边。', do: [{ op: 'write', el: { id: 'c', text: 'c', below: 'title' }, at: 1 }] },
  ],
}

function lecture(): { lecture: TopicLecture; counts: { scenes: number; beats: number }[] } {
  const counts: { scenes: number; beats: number }[] = []
  return { lecture: new TopicLecture({ math: async () => textMathProvider, counted: (c) => { counts.push(c) }, warn: () => undefined }), counts }
}

const call = (callId: string, name: string, args: unknown, turn = 1) =>
  ({ type: 'tool/call', data: { turn, step: 1, callId, name, arguments: JSON.stringify(args) } }) as never
const result = (callId: string, meta: unknown, isError = false) =>
  ({ type: 'tool/result', data: { turn: 1, step: 1, message: { role: 'tool', toolCallId: callId, ...(isError ? { isError: true } : {}), content: [] }, ...(meta === undefined ? {} : { meta }) } }) as never

async function first(lecture: TopicLecture, count = 1): Promise<{ frames: LectureFrame[]; stop: () => void }> {
  const controller = new AbortController()
  const frames: LectureFrame[] = []
  const iterator = lecture.follow(controller.signal)[Symbol.asyncIterator]()
  for (let i = 0; i < count; i += 1) {
    const next = await iterator.next()
    if (next.done === true) break
    frames.push(next.value)
  }
  return { frames, stop: () => { controller.abort(); void iterator.return?.(undefined) } }
}

test('folds committed calls from the log and publishes counts', async () => {
  const { lecture: board, counts } = lecture()
  const meta = acceptCall(EMPTY_LECTURE, LECTURE, { math: textMathProvider }).meta
  assert.equal(board.fold(call('c1', 'board_lecture', LECTURE)), false)
  assert.equal(board.fold(result('c1', meta)), true)
  board.committed()
  await board.ready()
  assert.deepEqual(board.counts(), { scenes: 1, beats: 2 })
  assert.deepEqual(counts.at(-1), { scenes: 1, beats: 2 })
  const { frames, stop } = await first(board)
  stop()
  const baseline = frames[0]
  assert.equal(baseline?.type, 'baseline')
  if (baseline?.type !== 'baseline') return
  assert.equal(baseline.calls.length, 1)
  assert.equal(baseline.calls[0]!.callId, 'c1')
  assert.equal(board.says('先看这个直角三角形。'), true)
  assert.equal(board.says('最长的边叫斜边。'), true)
  assert.equal(board.says('something else'), false)
})

test('error results, unknown results and other tools change nothing', async () => {
  const { lecture: board } = lecture()
  board.fold(call('c1', 'board_lecture', LECTURE))
  assert.equal(board.fold(result('c1', undefined, true)), false)
  assert.equal(board.fold(result('nope', {})), false)
  board.fold(call('r1', 'citer_read', {}))
  assert.equal(board.fold(result('r1', {})), false)
  await board.ready()
  assert.deepEqual(board.counts(), { scenes: 0, beats: 0 })
})

test('legacy blackboard_apply batches become the first, read-only scene', async () => {
  const { lecture: board } = lecture()
  board.fold(call('v1', 'blackboard_apply', { ops: [{ op: 'set', id: 't', kind: 'text', content: 'Old', x: 5, y: 5, w: 40, h: 8 }] }))
  assert.equal(board.fold(result('v1', undefined)), true)
  board.fold(call('v2', 'blackboard_view', {}))
  assert.equal(board.fold(result('v2', undefined)), false)
  board.committed()
  await board.ready()
  const state = await board.state()
  assert.equal(state.scenes[0]?.legacy, true)
  // A new lecture without a scene header starts a fresh scene after the earlier board.
  const outcome = await board.execute('c2', { beats: [{ say: '新的一课。', do: [{ op: 'write', el: { text: 'New' } }] }] })
  assert.equal(outcome.accepted, 1)
  assert.equal(outcome.state.scenes.length, 2)
  assert.equal(outcome.state.scenes[0]!.beats.length, 1)
})

test('execute accepts a prefix and builds on calls not yet logged', async () => {
  const { lecture: board } = lecture()
  const firstCall = await board.execute('c1', LECTURE)
  assert.equal(firstCall.accepted, 2)
  const next = await board.execute('c2', { beats: [{ id: 'b3', say: '再看。', do: [{ op: 'mark', target: 'c', as: 'circle' }] }, { id: 'b4', do: [{ op: 'mark', target: 'missing', as: 'box' }] }] })
  assert.equal(next.accepted, 1)
  assert.match(next.rejection?.message ?? '', /"missing" is not on the board/u)
  const none = await board.execute('c3', { beats: [{ do: [{ op: 'erase', targets: ['missing'] }] }] })
  assert.equal(none.accepted, 0)
})

const frame = (attemptId: string, body: Record<string, unknown>) => ({ attemptId, revision: 1, ...body }) as never
const delta = (attemptId: string, text: string, name?: string) =>
  frame(attemptId, { type: 'chunk', index: 0, time: 0, chunk: { type: 'tool-call-delta', index: 0, id: 'live1', ...(name === undefined ? {} : { name }), argumentsDelta: text } })

test('the live tap streams beats as they close, then the result commits them', async () => {
  const { lecture: board } = lecture()
  await board.ready()
  const controller = new AbortController()
  const iterator = board.follow(controller.signal)[Symbol.asyncIterator]()
  assert.equal((await iterator.next()).value?.type, 'baseline')
  const text = JSON.stringify(LECTURE)
  board.stream(frame('a1', { type: 'start', turn: 1, step: 1 }))
  board.stream(delta('a1', text.slice(0, 40), 'board_lecture'))
  for (let i = 40; i < text.length; i += 17) board.stream(delta('a1', text.slice(i, i + 17)))
  const seen: LectureFrame[] = []
  for (let i = 0; i < 3; i += 1) seen.push((await iterator.next()).value!)
  assert.deepEqual(seen.map(f => f.type), ['writing', 'live', 'live'])
  const live = seen[1]
  assert.equal(live?.type === 'live' && live.beat.scene?.['title'], 'Right triangles')
  board.stream(frame('a1', { type: 'end', index: 1, outcome: { kind: 'committed', eventType: 'assistant/message', seq: 3 } }))
  const outcome = await board.execute('live1', LECTURE)
  board.fold(call('live1', 'board_lecture', LECTURE))
  board.fold(result('live1', outcome.meta))
  board.committed()
  const commit = (await iterator.next()).value
  assert.equal(commit?.type, 'commit')
  controller.abort()
  await iterator.return?.(undefined)
})

test('an abandoned attempt aborts its live beats; a late header holds the call', async () => {
  const { lecture: board } = lecture()
  await board.ready()
  const controller = new AbortController()
  const iterator = board.follow(controller.signal)[Symbol.asyncIterator]()
  await iterator.next()
  board.stream(frame('a2', { type: 'start', turn: 1, step: 1 }))
  board.stream(delta('a2', JSON.stringify({ scene: { title: 'S' }, beats: [{ say: '一。', do: [] }] }).slice(0, -2), 'board_lecture'))
  const kinds: string[] = []
  for (let i = 0; i < 2; i += 1) kinds.push((await iterator.next()).value!.type)
  board.stream(frame('a2', { type: 'end', index: 1, outcome: { kind: 'abandoned' } }))
  for (let i = 0; i < 2; i += 1) kinds.push((await iterator.next()).value!.type)
  assert.deepEqual(kinds, ['writing', 'live', 'abort', 'writing'])

  board.stream(frame('a3', { type: 'start', turn: 2, step: 1 }))
  board.stream(delta('a3', '{"beats":[{"say":"一。","do":[]}],"scene":{"title":"Late"}}', 'board_lecture'))
  const late: string[] = []
  for (let i = 0; i < 3; i += 1) late.push((await iterator.next()).value!.type)
  assert.deepEqual(late, ['writing', 'live', 'held'])
  controller.abort()
  await iterator.return?.(undefined)
})

test('spoken narration drops cue marks and collapses spaces', () => {
  assert.equal(spoken('最长的边[[1]]叫  斜边。 [[ 2 ]]'), '最长的边叫 斜边。')
})
