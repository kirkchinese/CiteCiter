import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_LECTURE } from '../src/engine/state.ts'
import { acceptCall, renderCallResult } from '../src/engine/call.ts'
import { options, run } from './helpers.ts'

const scene = { title: 'T', layout: 'title-main-side' }

test('accepts a prefix and names the first rejected beat with its path', () => {
  const outcome = acceptCall(EMPTY_LECTURE, {
    scene,
    beats: [
      { say: 'one', do: [{ op: 'write', el: { id: 'a', text: 'A' } }] },
      { say: 'two', do: [{ op: 'mark', target: 'nope', as: 'circle' }] },
      { say: 'three' },
    ],
  }, options)
  assert.equal(outcome.accepted, 1)
  assert.equal(outcome.rejection?.beat, 1)
  assert.equal(outcome.rejection?.path, 'beats[1].do[0].target')
  // Citer wrote the scene's title, which the model can point at like its own writing.
  assert.match(outcome.rejection?.message ?? '', /"nope" is not on the board \(visible: title, a\)/u)
  const text = renderCallResult(outcome)
  assert.match(text, /accepted b1 of 3/u)
  assert.match(text, /b2 rejected: do\[0\]\.target/u)
  assert.match(text, /Not applied: beats 3-3/u)
  // Accepted beats stay, so the rest goes on in the same scene: a resent scene would start a second board.
  assert.match(text, /again in a new call, corrected and without scene/u)
  assert.equal(outcome.meta.accepted, 1)
})

test('a call that kept nothing is sent again whole, its scene included', () => {
  const outcome = acceptCall(EMPTY_LECTURE, { scene, beats: [{ say: 'one', do: [{ op: 'mark', target: 'nope', as: 'circle' }] }] }, options)
  assert.equal(outcome.accepted, 0)
  assert.equal(outcome.newScene, false)
  assert.match(renderCallResult(outcome), /Nothing of this call was applied: send the whole call again, corrected, with its scene if it had one\./u)
  assert.match(renderCallResult(outcome, 'part'), /with its part if it had one/u)
})

test('the result names every visible element and every warning, and a refusal lists every id on the board', () => {
  const beats = Array.from({ length: 5 }, (_, b) => ({ say: `第${b}步`, do: Array.from({ length: 10 }, (_, i) =>
    ({ op: 'write', el: { id: `z${b * 10 + i}`, text: `第${b * 10 + i}条` } })) }))
  const outcome = acceptCall(EMPTY_LECTURE, { scene, beats: [...beats, { say: '指', do: [{ op: 'mark', target: '没有', as: 'circle' }] }] }, options)
  const text = renderCallResult(outcome)
  // The title Citer writes does not take one of the model's 50 places.
  assert.match(text, /Visible at end: title, z0, z1, .*, z49 \(51\)/u)
  assert.doesNotMatch(text, /more/u)
  assert.match(outcome.rejection?.message ?? '', /visible: title, z0, .*z49\)/u)
})

test('checks cues, content keys, duplicate ids, TeX and geometry', () => {
  const cases: [unknown, RegExp][] = [
    [{ say: 'no cue here', do: [{ op: 'write', el: { text: 'x' }, at: 1 }] }, /cue \[\[1\]\] is not in say/u],
    [{ do: [{ op: 'write', el: { text: 'x', math: 'y' } }] }, /use exactly one content key/u],
    [{ do: [{ op: 'write', el: { id: 'a', text: 'x' } }, { op: 'write', el: { id: 'a', text: 'y' } }] }, /"a" is already on the board/u],
    [{ do: [{ op: 'write', el: { math: '\\frac{1}{' } }] }, /^TeX:/u],
    [{ do: [{ op: 'write', el: { text: 'x' }, positon: [0, 0] }] }, /Unrecognized key/u],
    [{ do: [
      { op: 'draw', el: { id: 'g', axes: { x: { range: [0, 4] }, y: { range: [0, 4] }, hidden: true } } },
      { op: 'draw', el: { id: 'A', geo: { point: [0, 0] }, frame: 'g' } },
      { op: 'draw', el: { id: 'B', geo: { point: [1, 0] }, frame: 'g' } },
      { op: 'draw', el: { id: 'C', geo: { point: [0, 1] }, frame: 'g' } },
      { op: 'draw', el: { id: 'D', geo: { point: [1, 1] }, frame: 'g' } },
      { op: 'draw', el: { id: 'l1', geo: { line: ['A', 'B'] }, frame: 'g' } },
      { op: 'draw', el: { id: 'l2', geo: { line: ['C', 'D'] }, frame: 'g' } },
      { op: 'draw', el: { id: 'X', geo: { intersect: ['l1', 'l2'] }, frame: 'g' } },
    ] }, /parallel and do not intersect/u],
    [{ do: [{ op: 'draw', el: { plot: 'x^2' } }] }, /plot needs "frame"/u],
    [{ do: [{ op: 'set', param: 'k', value: 2 }] }, /not declared in scene\.params/u],
  ]
  for (const [beat, pattern] of cases) {
    const outcome = acceptCall(EMPTY_LECTURE, { scene, beats: [beat] }, options)
    assert.equal(outcome.accepted, 0, JSON.stringify(beat))
    assert.match(outcome.rejection?.message ?? '', pattern, JSON.stringify(beat))
  }
})

test('replaceFrom drops a beat and its effects, then appends', () => {
  const first = { scene, beats: [{ say: 'a', do: [{ op: 'write', el: { id: 'a', text: 'A' } }] }, { say: 'b', do: [{ op: 'write', el: { id: 'b', text: 'B' } }] }] }
  const { state } = run([first, { replaceFrom: 'b2', beats: [{ say: 'c', do: [{ op: 'write', el: { id: 'b', text: 'B2' } }] }] }])
  const s = state.scenes[0]!
  assert.deepEqual(s.beats.map(b => b.id), ['b1', 'b2'])
  assert.equal(s.live.get('b')?.model.text, 'B2')
  assert.equal(s.live.get('b')?.key, 'b:0')
  // A replaceFrom that names no beat of the scene (a resent rejected beat) replaces nothing and appends, with a warning.
  const resend = acceptCall(state, { replaceFrom: 'b9', beats: [{ say: 'x' }] }, options)
  assert.equal(resend.accepted, 1)
  assert.deepEqual(resend.state.scenes[0]!.beats.map(b => b.id), ['b1', 'b2', 'b3'])
  assert.equal(resend.meta.replaceFrom, undefined)
  assert.ok(resend.warnings.some(w => /replaceFrom "b9" is not in the current scene \(beats: b1, b2\); nothing was replaced/u.test(w)))
})

test('erase frees ids for a new generation and resets an emptied region', () => {
  const { state } = run([{ scene, beats: [
    { do: [{ op: 'write', el: { id: 'a', text: 'A', in: 'side' } }] },
    { do: [{ op: 'erase', targets: ['a'] }, { op: 'write', el: { id: 'a', text: 'A again', in: 'side' } }] },
  ] }])
  const s = state.scenes[0]!
  assert.equal(s.live.get('a')?.key, 'a:1')
  assert.deepEqual(s.live.get('a')?.box.slice(0, 2), s.elements.get('a:0')?.box.slice(0, 2))
})

test('budgets: beats per call and argument size', () => {
  const many = acceptCall(EMPTY_LECTURE, { scene, beats: Array.from({ length: 25 }, () => ({ say: 'x' })) }, options)
  assert.match(many.rejection?.message ?? '', /at most 24 beats/u)
  const big = acceptCall(EMPTY_LECTURE, { scene, beats: [{ say: 'x'.repeat(60_000) }] }, options)
  assert.match(big.rejection?.message ?? '', /exceed 48 KB/u)
})
