/** Regression tests for defects found in the independent engine review. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { displayList } from '../src/engine/display.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { convertLegacyBoard } from '../src/legacy/v4.ts'
import { LecturePlayer } from '../src/player/index.ts'
import { math, options, run } from './helpers.ts'

const CODE = 'let lo = 0\nlet hi = n - 1\nwhile (lo <= hi) {}'

function codeLecture(target: string) {
  return { scene: { title: 'Code', layout: 'full' }, beats: [
    { do: [{ op: 'write', el: { id: 'c', code: CODE, lang: 'js' } }] },
    { do: [{ op: 'mark', target, as: 'box' }] },
  ] }
}

test('code line ranges are checked against the real line count before iterating', () => {
  const started = performance.now()
  const huge = acceptCall(EMPTY_LECTURE, codeLecture('c#L1-L9999'), options)
  assert.equal(huge.accepted, 1)
  assert.match(huge.rejection?.message ?? '', /has lines L1-L3; "L1-L9999" is outside them/u)
  const unparsable = acceptCall(EMPTY_LECTURE, codeLecture('c#L1-L99999999999999'), options)
  assert.equal(unparsable.accepted, 1)
  assert.match(unparsable.rejection?.message ?? '', /has no part/u)
  const reversed = acceptCall(EMPTY_LECTURE, codeLecture('c#L3-L2'), options)
  assert.equal(reversed.accepted, 1)
  const fine = acceptCall(EMPTY_LECTURE, codeLecture('c#L2-L3'), options)
  assert.equal(fine.accepted, 2)
  assert.ok(performance.now() - started < 5000)
})

const BASE = { scene: { title: 'Base', layout: 'full' }, beats: [
  { id: 'b1', say: '第一步。', do: [{ op: 'write', el: { id: 'a', text: 'A' } }] },
  { id: 'b2', say: '第二步。', do: [{ op: 'write', el: { id: 'b', text: 'B' } }] },
] }

test('a call that accepts no beat has no effect, whatever its meta claims', () => {
  const { state } = run([BASE])
  const rejected = acceptCall(state, { replaceFrom: 'b1', beats: [{ do: [{ op: 'write', el: { id: 'x', text: 'x', below: 'missing' } }] }] }, options)
  assert.equal(rejected.accepted, 0)
  assert.equal(rejected.state, state)
  assert.equal(rejected.meta.replaceFrom, undefined)
  const newScene = acceptCall(state, { scene: { title: 'Next' }, beats: [{ do: [{ op: 'erase', targets: ['missing'] }] }] }, options)
  assert.equal(newScene.accepted, 0)
  assert.equal(newScene.state.scenes.length, 1)
  assert.equal(newScene.meta.newScene, false)
  const notObject = acceptCall(state, 'beats', options)
  assert.equal(notObject.state, state)

  // A forged meta pinning zero beats must not truncate either.
  const valid = { replaceFrom: 'b2', beats: [{ id: 'b2', say: '换一种说法。', do: [{ op: 'write', el: { id: 'c', text: 'C' } }] }] }
  const forged = { ...acceptCall(state, valid, options).meta, accepted: 0, beats: [] }
  const projection = new LectureProjection(options)
  projection.apply({ callId: 'base', args: BASE, meta: run([BASE]).outcomes[0]!.meta })
  const before = projection.state
  projection.apply({ callId: 'forged', args: valid, meta: forged })
  assert.equal(projection.state.scenes[0]!.beats.length, before.scenes[0]!.beats.length)
  assert.deepEqual([...projection.state.scenes[0]!.live.keys()], [...before.scenes[0]!.live.keys()])
})

test('erasing and rewriting an id in one beat replays each write with its own box', () => {
  const args = { scene: { title: 'Rewrite', layout: 'full' }, beats: [{ do: [
    { op: 'write', el: { id: 'x', text: 'first', pos: [300, 300] } },
    { op: 'erase', targets: ['x'] },
    { op: 'write', el: { id: 'x', text: 'a much longer second text', pos: [900, 600] } },
  ] }] }
  const live = acceptCall(EMPTY_LECTURE, args, options)
  assert.equal(live.accepted, 1)
  const replay = acceptCall(EMPTY_LECTURE, args, options, live.meta)
  const boxes = (o: typeof live) => [...o.state.scenes[0]!.elements.values()].filter(e => e.id === 'x').map(e => [e.key, e.box])
  assert.equal(boxes(live).length, 2)
  assert.deepEqual(boxes(replay), boxes(live))
  assert.notDeepEqual(boxes(live)[0]![1], boxes(live)[1]![1])
})

test('legacy updates of long content keep their source and coordinates', () => {
  const long = 'x'.repeat(5000)
  const state = convertLegacyBoard([
    { callId: 'a', args: { ops: [{ op: 'set', id: 't', kind: 'text', content: `{${long}`, x: 10, y: 10, w: 50, h: 20 }] } },
    { callId: 'b', args: { ops: [{ op: 'update', id: 't', x: 20 }] } },
    { callId: 'c', args: { ops: [{ op: 'set', id: 'far', kind: 'text', content: 'far', x: 1e300, y: -1e300, w: 1e300, h: 5 }] } },
  ], options)
  const scene = state.scenes[0]!
  const t = scene.live.get('t')!
  assert.ok(t.box.every(Number.isFinite))
  assert.ok(t.box[0] > 138 + 10 * 10 * (900 / 680))
  const far = scene.live.get('far')!
  assert.ok(far.box.every(v => Number.isFinite(v) && Math.abs(v) < 5000))
})

test('TeX definitions are refused and formulas do not depend on earlier ones', () => {
  assert.throws(() => math.layout('\\newcommand{\\q}{1}\\q', true), /definitions are not supported/u)
  assert.throws(() => math.layout('\\definecolor{q}{RGB}{1,2,3}\\color{q}{x}', true), /definitions are not supported/u)
  assert.throws(() => math.layout('\\def\\q{1}\\q', true), /definitions are not supported/u)
  const before = math.layout('x^2+\\color{yellow}{y}', true)
  math.layout('a\\tag{7}\\label{e1}', true)
  const after = math.layout('x^2+\\color{yellow}{y}', true)
  assert.deepEqual(after, before)
})

test('display ops carry a content identity that changes when a key is reused', () => {
  const { state } = run([
    { scene: { title: 'One', layout: 'full' }, beats: [{ do: [{ op: 'write', el: { id: 'x', text: 'one', pos: [400, 300] } }] }] },
    { scene: { title: 'Two', layout: 'full' }, beats: [{ do: [{ op: 'write', el: { id: 'x', text: 'two', color: 'yellow', pos: [400, 300] } }] }] },
  ])
  const rev = (scene: number, t: number) => {
    const timed = timeScene(sceneModel(state.scenes[scene]!))
    return displayList(timed, frameAt(timed, Math.min(t, timed.duration))).elements.find(e => e.key === 'x:0')!.rev
  }
  assert.equal(rev(0, 1e9), rev(0, 1e9 - 1))
  assert.notEqual(rev(0, 1e9), rev(1, 1e9))
})

const SINGULAR = (to: number) => ({ scene: { title: 'Param', layout: 'full', params: { k: 1 } }, beats: [
  { do: [
    { op: 'draw', el: { id: 'g', axes: { x: { range: [-5, 5] }, y: { range: [-3, 3] }, hidden: true } } },
    { op: 'draw', el: { id: 'P', geo: { point: ['1/k', 0] }, frame: 'g', label: 'P' } },
  ] },
  { do: [{ op: 'set', param: 'k', value: to }] },
] })

test('a parameter tween through a singularity is refused; a valid one samples without throwing', () => {
  const singular = acceptCall(EMPTY_LECTURE, SINGULAR(-1), options)
  assert.equal(singular.accepted, 1)
  assert.match(singular.rejection?.message ?? '', /"P" does not exist at k = 0 on the way from 1 to -1/u)
  const valid = acceptCall(EMPTY_LECTURE, SINGULAR(2), options)
  assert.equal(valid.accepted, 2)
  const timed = timeScene(sceneModel(valid.state.scenes[0]!))
  for (let t = 0; t <= timed.duration; t += timed.duration / 40) assert.doesNotThrow(() => displayList(timed, frameAt(timed, t)))
})

test('cue, part and parameter names never read inherited members', () => {
  const beat = (say: string, at: string) => ({ scene: { title: 'Cues', layout: 'full', params: { k: 1 } }, beats: [{ say, do: [{ op: 'write', el: { id: 'a', text: 'A' }, at }] }] })
  for (const name of ['__proto__', 'constructor', 'toString']) {
    const outcome = acceptCall(EMPTY_LECTURE, beat(`看这里[[${name}]]。`, name), options)
    assert.equal(outcome.accepted, 0, name)
    assert.match(outcome.rejection?.message ?? '', /name cues with numbers/u)
  }
  const twice = acceptCall(EMPTY_LECTURE, beat('一[[1]]二[[1]]。', '1'), options)
  assert.match(twice.rejection?.message ?? '', /appears twice/u)
  const fine = acceptCall(EMPTY_LECTURE, beat('一[[1]]二。', '1'), options)
  assert.equal(fine.accepted, 1)
  assert.ok(fine.meta.beats[0]!.actions.flat().every(Number.isFinite))
  const set = acceptCall(fine.state, { beats: [{ do: [{ op: 'set', param: 'constructor', value: 2 }] }] }, options)
  assert.match(set.rejection?.message ?? '', /not declared/u)
  const part = acceptCall(fine.state, { beats: [{ do: [{ op: 'mark', target: 'a#constructor', as: 'box' }] }] }, options)
  assert.match(part.rejection?.message ?? '', /has no part "constructor"/u)
  const id = acceptCall(EMPTY_LECTURE, { scene: { title: 'Ids', layout: 'full' }, beats: [{ do: [{ op: 'write', el: { id: 'constructor', text: 'C' } }] }] }, options)
  assert.equal(id.accepted, 1)
  const replay = acceptCall(EMPTY_LECTURE, { scene: { title: 'Ids', layout: 'full' }, beats: [{ do: [{ op: 'write', el: { id: 'constructor', text: 'C' } }] }] }, options, JSON.parse(JSON.stringify(id.meta)))
  assert.deepEqual(replay.state.scenes[0]!.live.get('constructor')!.box, id.state.scenes[0]!.live.get('constructor')!.box)
})

function fakeClock() {
  let now = 0
  let id = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => now,
    setTimer: (fn: () => void, ms: number) => { id += 1; timers.set(id, { at: now + ms, fn }); return id },
    clearTimer: (h: unknown) => { timers.delete(h as number) },
    pending: () => timers.size,
    async advance(ms: number) {
      const end = now + ms
      for (;;) {
        let next: [number, { at: number; fn: () => void }] | null = null
        for (const entry of timers) if (entry[1].at <= end && (next === null || entry[1].at < next[1].at)) next = entry
        if (next === null) break
        timers.delete(next[0])
        now = next[1].at
        next[1].fn()
        for (let k = 0; k < 4; k += 1) await Promise.resolve()
      }
      now = end
      for (let k = 0; k < 4; k += 1) await Promise.resolve()
    },
  }
}

function feed(args: readonly unknown[]) {
  const { outcomes } = run(args)
  return args.map((a, i) => ({ callId: `c${i}`, args: a, meta: outcomes[i]!.meta })) as never
}

const TWO_CHECKS = { scene: { title: 'Quiz', layout: 'full' }, beats: [
  { id: 'q1', say: '第一题。', do: [{ op: 'write', el: { id: 't1', text: 'Q1' } }], then: { check: { ask: 'First?', choices: ['a', 'b'], answer: 0 } } },
  { id: 'q2', say: '第二题。', do: [{ op: 'write', el: { id: 't2', text: 'Q2' } }], then: { check: { ask: 'Second?', choices: ['a', 'b'], answer: 1 } } },
] }

test('player: consecutive checks hold on their own beat, question and caption', async () => {
  const clock = fakeClock()
  const player = new LecturePlayer({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  player.load(feed([TWO_CHECKS]))
  player.play()
  await clock.advance(player.timeline().beats[0]!.timing.ms + 50)
  const first = player.getSnapshot()
  assert.equal(first.state, 'waiting-student')
  assert.equal(first.check?.ask, 'First?')
  assert.equal(first.beat?.id, 'q1')
  assert.equal(first.caption?.text, '第一题。')
  assert.equal(player.moment()?.beat, 'q1')
  player.continue()
  await clock.advance(player.timeline().beats[1]!.timing.ms + 50)
  const second = player.getSnapshot()
  assert.equal(second.check?.ask, 'Second?')
  assert.equal(second.beat?.id, 'q2')
})

test('player: late narration buffers for at most bufferMs, and dispose stops everything', async () => {
  const clock = fakeClock()
  const started: string[] = []
  const never = () => new Promise<never>(() => undefined)
  const player = new LecturePlayer({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, bufferMs: 3000, narration: { prepare: never } })
  player.load(feed([BASE]))
  player.play()
  assert.equal(player.getSnapshot().state, 'buffering')
  assert.ok(clock.pending() >= 1, 'the late-narration wait keeps its timer')
  await clock.advance(3100)
  assert.equal(player.getSnapshot().state, 'playing')

  const second = new LecturePlayer({
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, bufferMs: 3000,
    narration: { prepare: async beat => { await new Promise(resolve => { setTimeout(resolve, 5) }); return { sayMs: 2000, start: () => { started.push(beat.beat) }, stop: () => undefined } } },
  })
  second.load(feed([BASE]))
  second.play()
  assert.equal(second.getSnapshot().state, 'buffering')
  second.dispose()
  await new Promise(resolve => { setTimeout(resolve, 20) })
  await clock.advance(5000)
  assert.deepEqual(started, [])
  assert.notEqual(second.getSnapshot().state, 'playing')
  player.dispose()
  assert.equal(clock.pending(), 0)
})
