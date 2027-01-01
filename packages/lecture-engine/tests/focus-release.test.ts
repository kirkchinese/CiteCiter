/** A focus ends where the board must show all of itself: at a question, a wait and the end of the scene. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import type { LectureCallMeta } from '../src/protocol/types.ts'
import { options } from './helpers.ts'

const write = { say: '两行。', do: [{ op: 'write', id: 'a', text: '第一行' }, { op: 'write', id: 'b', text: '第二行', below: 'a' }] }
const focus = { say: '看第一行。', do: [{ op: 'focus', targets: ['a'] }] }
const check = { check: { ask: '对吗？', choices: ['对', '不对'], answer: 0 } }
const timed = (beats: object[]) => {
  const outcome = acceptCall(EMPTY_LECTURE, { scene: { title: 'T', layout: 'full' }, beats }, options)
  assert.equal(outcome.accepted, beats.length, outcome.rejection?.message)
  return { t: timeScene(sceneModel(outcome.state.scenes[0]!)), outcome }
}
const dimmed = (t: ReturnType<typeof timed>['t'], at: number, motion: 'full' | 'reduced' = 'full') => frameAt(t, at, { motion }).items.some(i => i.key.startsWith('b:') && i.opacity < 0.999) || frameAt(t, at, { motion }).focus !== null

test('a focus that the scene leaves standing fades out in its last 300 ms, without changing its timing', () => {
  const { t } = timed([write, focus])
  const end = t.duration
  assert.equal(dimmed(t, end - 400), true)
  assert.equal(frameAt(t, end - 150).focus !== null, true)
  for (const motion of ['full', 'reduced'] as const) {
    assert.equal(dimmed(t, end - 400, motion), true, motion)
    // The player holds 1 ms before the end.
    assert.equal(dimmed(t, end - 1, motion), false, motion)
    assert.equal(dimmed(t, end, motion), false, motion)
  }
})

test('a focus ends with the beat that asks a question or waits, and a later focus works again', () => {
  for (const then of [check, 'wait']) {
    const { t } = timed([write, { ...focus, then }, { say: '再看第一行。', do: [{ op: 'focus', targets: ['a'] }] }, { say: '结束了，这一句要说得长一点。' }])
    const askEnd = t.beatStart[1]! + t.timings[1]!.ms
    assert.equal(dimmed(t, askEnd - 400), true)
    for (const motion of ['full', 'reduced'] as const) assert.equal(dimmed(t, askEnd - 1, motion), false, `${JSON.stringify(then)} ${motion}: the question shows the whole board`)
    // The third beat focuses again; the scene's end releases it.
    assert.equal(dimmed(t, t.beatStart[2]! + t.timings[2]!.ms - 1), true)
    assert.equal(dimmed(t, t.duration), false)
  }
})

test('scenes of earlier engines keep their focus to the end', () => {
  const { outcome } = timed([write, focus])
  const meta = JSON.parse(JSON.stringify({ ...outcome.meta, engine: 'lecture-engine@0.7.0' })) as LectureCallMeta
  const folded = new LectureProjection(options).apply({ callId: 'c', args: { scene: { title: 'T', layout: 'full' }, beats: [write, focus] }, meta })
  assert.equal(folded.recomputed, false)
  const t = timeScene(sceneModel(folded.outcome.state.scenes[0]!))
  assert.equal(dimmed(t, t.duration), true)
})
