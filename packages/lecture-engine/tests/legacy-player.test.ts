import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertLegacyBoard } from '../src/legacy/v4.ts'
import { sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { displayList } from '../src/engine/display.ts'
import { toSvg } from '../src/render-svg/index.ts'
import { inspect } from '../src/engine/report.ts'
import { renderCallResult } from '../src/engine/call.ts'
import { LecturePlayer, type PreparedNarration } from '../src/player/index.ts'
import type { FromHost } from '../src/worker/protocol.ts'
import { LECTURES, options, run } from './helpers.ts'

test('v4 boards become a read-only legacy scene, one beat per batch', () => {
  const state = convertLegacyBoard([
    { callId: 'a', args: { ops: [
      { op: 'set', id: 't', kind: 'text', content: 'Old board', x: 5, y: 5, w: 40, h: 8, style: { color: '#ffcc00' } },
      { op: 'set', id: 'm', kind: 'math', content: 'E=mc^2', x: 5, y: 20, w: 30, h: 10 },
      { op: 'set', id: 's', kind: 'svg', content: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" stroke="red" fill="none"/></svg>', x: 50, y: 20, w: 20, h: 20 },
      { op: 'set', id: 'h', kind: 'html', content: '<b>x</b>', x: 5, y: 60, w: 20, h: 20 },
      { op: 'set', id: 'tb', kind: 'table', content: '| a | b |\n|---|---|\n| 1 | 2 |', x: 50, y: 60, w: 30, h: 20 },
    ] } },
    { callId: 'b', args: { ops: [{ op: 'update', id: 't', content: 'Updated' }, { op: 'remove', id: 'm' }] } },
  ], options)
  const scene = state.scenes[0]!
  assert.equal(scene.legacy, true)
  assert.equal(scene.beats.length, 2)
  assert.deepEqual([...scene.live.keys()].sort(), ['h', 's', 't', 'tb'])
  const timed = timeScene(sceneModel(scene))
  const svg = toSvg(displayList(timed, frameAt(timed, timed.duration)))
  assert.match(svg, /HTML preview/u)
  assert.match(svg, /#ffcc00/u)
  assert.match(svg, /stroke="#ff0000"/u)
  const first = toSvg(displayList(timed, frameAt(timed, 10)))
  assert.match(first, />Oldboard</u)
})

test('earlier boards stay readable on the dark board', () => {
  const old = (ops: object[]) => {
    const state = convertLegacyBoard([{ callId: 'a', args: { ops } }], options)
    const timed = timeScene(sceneModel(state.scenes[0]!)), list = displayList(timed, frameAt(timed, timed.duration))
    return { list, svg: toSvg(list), live: state.scenes[0]!.live }
  }
  const text = { op: 'set', id: 't', kind: 'text', content: 'Dark', x: 5, y: 5, w: 40, h: 8, style: { color: '#1f2a6b' } }
  const card = { op: 'set', id: 's', kind: 'svg', content: '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="white"/></svg>', x: 0, y: 0, w: 60, h: 60 }
  assert.equal(old([text]).list.plain, true, 'no chalk grain in filled panels')
  assert.doesNotMatch(old([text]).svg, /#1f2a6b/u, 'dark text would vanish on the dark board')
  assert.match(old([card, text]).svg, /#1f2a6b/u, 'on a light card it stays dark')
  assert.match(old([{ ...text, style: { color: '#ffcc00' } }]).svg, /#ffcc00/u)
  const table = old([{ op: 'set', id: 'm', kind: 'markdown', content: 'Before\n| a | b |\n|---|---|\n| 1 | 2 |', x: 5, y: 5, w: 60, h: 30 }])
  assert.equal(table.live.get('m')!.model.text, 'Before\na  ·  b\n1  ·  2')
  assert.doesNotMatch(old([{ op: 'set', id: 'f', kind: 'math', content: '$y=2x$', x: 5, y: 5, w: 40, h: 10 }]).live.get('f')!.model.text, /\$/u)
  const words = old([{ op: 'set', id: 'w', kind: 'markdown', content: '## A **title**\n**Result:** both ran\n$$y=2x$$', x: 5, y: 5, w: 60, h: 30 }])
  assert.equal(words.live.get('w')!.model.text, 'A title\nResult: both ran\ny=2x')
  const today = timeScene(sceneModel(run([{ scene: { title: 'New' }, beats: [{ say: 'Hi.' }] }]).state.scenes[0]!))
  assert.equal(displayList(today, frameAt(today, 0)).plain, undefined)
})

test('inspect reports visible elements, cells and issues', () => {
  const { state } = run([{ scene: { title: 'Check', layout: 'full' }, beats: [{ do: [
    { op: 'write', el: { id: 'a', text: 'Overlap A', pos: [300, 300], size: 'xl' } },
    { op: 'write', el: { id: 'b', text: 'Overlap B', pos: [320, 310], size: 'xl' } },
  ] }] }])
  const report = inspect(timeScene(sceneModel(state.scenes[0]!)), ['end', 'b1:start'])
  assert.match(report.text, /Scene s1 "Check" · 1 beats/u)
  assert.match(report.text, /overlaps b \d+%/u)
  assert.equal(report.moments[0]!.overlaps, 1)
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
        await Promise.resolve()
      }
      now = end
    },
  }
}

function feedCalls(name: string) {
  const { outcomes } = run(LECTURES[name]!)
  return LECTURES[name]!.map((args, i) => ({ callId: `c${i}`, args, meta: outcomes[i]!.meta }))
}

test('a spoken question followed by wait gets an open check, both live and on replay', async () => {
  const args = { scene: { title: 'Clock' }, beats: [
    { say: '算一算。每秒[[1]]一共问几次？想好了再继续。', then: 'wait' as const },
    { say: 'Look at the diagram.', then: 'wait' as const },
  ] }
  const { outcomes, state } = run([args])
  const check = { ask: '每秒一共问几次？' }
  assert.deepEqual(state.scenes[0]!.beats[0]!.then, { check })
  assert.equal(state.scenes[0]!.beats[1]!.then, 'wait')
  assert.match(renderCallResult(outcomes[0]!), /check with choices/u)
  for (const live of [true, false]) {
    const clock = fakeClock()
    const player = new LecturePlayer(clock)
    const meta = outcomes[0]!.meta
    if (live) meta.beats.forEach((resolved, i) => player.live({ callId: 'a', spec: args.beats[i]!, resolved }))
    else { player.load([{ callId: 'a', args, meta }]); player.play() }
    await clock.advance(meta.beats[0]!.ms)
    assert.deepEqual(player.getSnapshot().check, check)
    player.continue()
    await clock.advance(meta.beats[1]!.ms)
    assert.equal(player.getSnapshot().state, 'waiting-student')
    assert.equal(player.getSnapshot().check, null)
    player.dispose()
  }
})

test('player: holds at a check, continues, ends; no timers while paused', async () => {
  const clock = fakeClock()
  const player = new LecturePlayer({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  player.load(feedCalls('pythagoras'))
  const tl = player.timeline()
  assert.equal(player.getSnapshot().state, 'paused')
  player.play()
  await clock.advance(1000)
  assert.equal(player.getSnapshot().state, 'playing')
  player.pause()
  assert.equal(clock.pending(), 0, 'paused: no timers')
  player.play()
  const checkBeat = tl.beats.findIndex(b => typeof b.then === 'object')
  const holdAt = tl.beats[checkBeat]!.start + tl.beats[checkBeat]!.timing.ms
  await clock.advance(holdAt + 100)
  const held = player.getSnapshot()
  assert.equal(held.state, 'waiting-student')
  assert.equal(held.check?.choices?.[0], '10')
  assert.equal(clock.pending(), 0, 'holding: no timers')
  player.continue()
  await clock.advance(tl.duration)
  assert.equal(player.getSnapshot().state, 'ended')
  assert.equal(clock.pending(), 0, 'ended: no timers')
  player.seekBeat(2)
  assert.equal(player.getSnapshot().beat?.id, 'b3')
  assert.match(player.getSnapshot().caption?.text ?? '', /两条直角边/u)
})

test('player: narration audio retimes beats and starts at the beat', async () => {
  const clock = fakeClock()
  const started: string[] = []
  const player = new LecturePlayer({
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    narration: {
      prepare: async beat => ({ sayMs: 4000, start: (offset: number) => { started.push(`${beat.beat}@${Math.round(offset)}`) }, stop: () => undefined }) satisfies PreparedNarration,
    },
  })
  player.load(feedCalls('analects'))
  const canonical = player.timeline().beats[0]!.timing.ms
  player.play()
  await new Promise(resolve => setImmediate(resolve))
  await clock.advance(50)
  assert.equal(player.timeline().beats[0]!.timing.source, 'tts')
  assert.ok(player.timeline().beats[0]!.timing.ms > canonical)
  assert.deepEqual(started.slice(0, 1), ['b1@0'])
  for (let k = 0; k < 20; k += 1) { await clock.advance(500); await new Promise(resolve => setImmediate(resolve)) }
  assert.ok(started.includes('b2@0'), started.join(','))
})

test('enabling voice mid-lecture speaks from the current beat without dropping live beats', async () => {
  const clock = fakeClock()
  const heard: string[] = []
  const narration = { active: false, prepare: async ({ beat }: { beat: string }) => ({ sayMs: 4500, start: () => { heard.push(beat) }, stop() {} }) }
  const player = new LecturePlayer({ ...clock, narration })
  const [call] = feedCalls('analects')
  for (const [i, resolved] of call!.meta.beats.entries()) player.live({ callId: 'a', spec: call!.args.beats[i]!, resolved })
  player.seekBeat(1)
  await clock.advance(500)
  narration.active = true
  player.narrationChanged()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(heard, ['b2'])
  assert.equal(player.getSnapshot().state, 'playing')
  assert.equal(player.timeline().beats.length, call!.meta.accepted)
  narration.active = false
  player.narrationChanged()
  assert.equal(player.getSnapshot().beat?.id, 'b2')
  assert.equal(player.getSnapshot().state, 'playing')
  player.dispose()
})

test('silent hidden playback resumes automatically but a user pause always wins', async () => {
  const clock = fakeClock()
  const player = new LecturePlayer(clock)
  player.load(feedCalls('analects'))
  player.play()
  await clock.advance(500)
  player.setVisible(false)
  assert.equal(clock.pending(), 0)
  await clock.advance(5000)
  assert.equal(player.now(), 500)
  player.setVisible(true)
  await clock.advance(100)
  assert.equal(player.now(), 600)
  player.setVisible(false)
  player.pause()
  player.setVisible(true)
  assert.equal(clock.pending(), 0)
  assert.equal(player.getSnapshot().state, 'paused')
})

test('reopening a board restores the same step and progress paused, even after spoken timing', async () => {
  const clock = fakeClock()
  const player = new LecturePlayer({ ...clock, narration: { active: true, prepare: async () => ({ sayMs: 6500, start() {}, stop() {} }) } })
  const calls = feedCalls('analects')
  player.load(calls)
  player.play()
  await new Promise(resolve => setImmediate(resolve))
  await clock.advance(player.timeline().beats[1]!.start + 350)
  const position = player.position()!
  player.dispose()
  const reopened = new LecturePlayer(clock)
  reopened.load(calls)
  reopened.restore(position)
  assert.equal(reopened.getSnapshot().state, 'paused')
  assert.equal(reopened.getSnapshot().beat?.id, 'b2')
  assert.ok(Math.abs(reopened.position()!.fraction - position.fraction) < 0.00001)
  assert.equal(clock.pending(), 0)
})

test('hidden narration advances through beat boundaries without UI ticks', async () => {
  const clock = fakeClock()
  const heard: string[] = []
  const player = new LecturePlayer({ ...clock, narration: { active: true, prepare: async beat => ({ sayMs: 3000, start: () => { heard.push(beat.beat) }, stop() {} }) } })
  player.load(feedCalls('analects'))
  player.play()
  player.setVisible(false)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(clock.pending(), 1)
  await clock.advance(player.timeline().beats[1]!.start + 20)
  assert.deepEqual(heard, ['b1', 'b2'])
  player.pause()
  assert.equal(clock.pending(), 0)
  player.setVisible(true)
  assert.equal(player.getSnapshot().state, 'paused')
})

test('a rolled-back first live beat leaves no clock and a future live call can play', async () => {
  const clock = fakeClock()
  const player = new LecturePlayer(clock)
  const call = feedCalls('analects')[0]!
  const beat = { spec: call.args.beats[0]!, resolved: call.meta.beats[0]! }
  player.live({ ...beat, callId: 'bad' })
  await clock.advance(50)
  player.abort('bad')
  assert.equal(clock.pending(), 0)
  assert.equal(player.getSnapshot().state, 'idle')
  player.live({ ...beat, callId: 'good' })
  assert.equal(player.getSnapshot().state, 'playing')
  player.dispose()
})

test('a late live append resumes at the new beat only after a natural end', async () => {
  for (const mode of ['waiting', 'ended', 'paused', 'seek']) {
    const clock = fakeClock()
    const player = new LecturePlayer(clock)
    const calls = [{ beats: [{ say: 'Start reading.' }] }, { beats: [{ say: 'Next sentence.' }] }]
    const { outcomes } = run(calls)
    const add = (i: number): void => {
      const callId = String(i), args = calls[i]!, meta = outcomes[i]!.meta
      player.live({ callId, spec: args.beats[0]!, resolved: meta.beats[0]! })
      player.commit({ callId, args, meta })
    }
    add(0)
    if (mode !== 'waiting') player.streamEnded()
    await clock.advance(player.timeline().duration)
    assert.equal(player.getSnapshot().state, mode === 'waiting' ? 'waiting-teacher' : 'ended')
    if (mode === 'seek') player.seek(10)
    if (mode === 'paused') player.pause()
    add(1)
    player.streamEnded()
    if (mode === 'waiting' || mode === 'ended') {
      assert.equal(player.getSnapshot().state, 'playing')
      assert.equal(player.getSnapshot().beat?.id, 'b2')
    } else assert.equal(clock.pending(), 0)
    player.dispose()
  }
})

/** Two answers in one lecture: the calls of a later question carry a larger round. */
function twoRounds() {
  const calls = [
    { scene: { title: 'One' }, beats: [{ say: 'First answer.' }, { say: 'Is this clear?', then: 'wait' as const }] },
    { scene: { title: 'Two' }, beats: [{ say: 'Second answer.' }, { say: 'And its end.' }] },
  ]
  const { outcomes } = run(calls)
  return calls.map((args, i) => ({ callId: `r${i}`, args, meta: outcomes[i]!.meta, round: i + 1 }))
}
const liveBeats = (call: ReturnType<typeof twoRounds>[number]) =>
  call.args.beats.map((spec, i) => ({ callId: call.callId, round: call.round, ...(i ? {} : { scene: call.args.scene }), spec, resolved: call.meta.beats[i]! }))

test('the answer to a new question plays from its own first beat, wherever the earlier one was left', async () => {
  const [first, second] = twoRounds()
  for (const mode of ['ended', 'skipped', 'paused', 'question', 'fresh', 'hidden', 'whole call']) {
    const clock = fakeClock()
    const player = new LecturePlayer(clock)
    player.load([first!])
    const { duration } = player.timeline()
    if (mode !== 'fresh') player.play()
    if (mode === 'paused') { await clock.advance(300); player.pause() }
    else if (mode === 'skipped') player.seek(duration)
    else if (mode !== 'fresh') await clock.advance(duration)
    if (mode === 'ended') { player.continue(); assert.equal(player.getSnapshot().state, 'ended') }
    if (mode === 'question') assert.equal(player.getSnapshot().state, 'waiting-student')
    if (mode === 'hidden') player.setVisible(false)
    if (mode !== 'whole call') { player.streamStarted(); for (const beat of liveBeats(second!)) player.live(beat) }
    player.commit(second!)
    if (mode === 'hidden') { assert.equal(clock.pending(), 0); player.setVisible(true) }
    assert.equal(player.getSnapshot().state, 'playing', mode)
    assert.equal(player.now(), duration, mode)
    assert.equal(player.getSnapshot().scene?.title, 'Two', mode)
    player.streamEnded()
    await clock.advance(player.timeline().duration)
    assert.equal(player.getSnapshot().state, 'ended')
    // 重播 repeats what was asked last, not the whole board.
    player.play()
    assert.equal(player.now(), duration, mode)
    player.dispose()
  }
})

test('a new answer never cuts into one that is still playing', async () => {
  const [first, second] = twoRounds()
  const clock = fakeClock()
  const player = new LecturePlayer(clock)
  player.load([first!]); player.play()
  await clock.advance(200)
  player.streamStarted(); for (const beat of liveBeats(second!)) player.live(beat)
  assert.equal(player.now(), 200)
  assert.equal(player.getSnapshot().state, 'playing')
  player.dispose()
})

test('a rejected first call of a new answer waits for the corrected one and then plays it', async () => {
  const [first, second] = twoRounds()
  const clock = fakeClock()
  const player = new LecturePlayer(clock)
  player.load([first!])
  const { duration } = player.timeline()
  player.streamStarted()
  player.live({ ...liveBeats(second!)[0]!, callId: 'bad' })
  await clock.advance(50)
  player.abort('bad')
  assert.equal(player.getSnapshot().state, 'waiting-teacher')
  for (const beat of liveBeats(second!)) player.live(beat)
  assert.equal(player.getSnapshot().state, 'playing')
  assert.equal(player.now(), duration)
  player.dispose()
})

test('a board that opens starts at an answer it has not shown yet, and returns to the old place otherwise', () => {
  const [first, second] = twoRounds()
  const player = new LecturePlayer(fakeClock())
  player.load([first!])
  const { duration } = player.timeline()
  player.seek(100)
  const left = player.position()!
  for (const [calls, position, writing, at, state] of [
    [[first!], undefined, false, 0, 'paused'],
    [[first!], left, false, 100, 'paused'],
    [[first!, second!], left, false, duration, 'paused'],
    [[first!, second!], undefined, false, duration, 'paused'],
    [[first!, second!], { ...left, round: 2 }, false, 100, 'paused'],
    [[first!, second!], left, true, duration, 'playing'],
  ] as const) {
    const board = new LecturePlayer(fakeClock())
    board.load(calls)
    if (writing) board.streamStarted()
    board.open(position, writing)
    assert.equal(Math.round(board.now()), at)
    assert.equal(board.getSnapshot().state, state)
    board.dispose()
  }
})

test('a reconnect reuses completed audio only for the same beat and exact text', async () => {
  const clock = fakeClock()
  let billed = 0
  const player = new LecturePlayer({ ...clock, narration: { active: true, async prepare() {
    billed++
    return { sayMs: 2500, start() {}, stop() {} }
  } } })
  for (const say of ['first', 'first', 'changed']) {
    const args = { beats: [{ say }] }
    const meta = run([args]).outcomes[0]!.meta
    player.load([{ callId: 'c1', args, meta }], [], { reconnect: billed > 0 })
    player.play()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(billed, say === 'first' ? 1 : 2)
  }
  player.dispose()
})

test('a reconnect preserves automatic resume on show and waiting for the next call, not a manual pause', async () => {
  for (const mode of ['hidden', 'waiting', 'manual']) {
    const clock = fakeClock()
    const player = new LecturePlayer(clock)
    const args = { beats: [{ say: 'First.' }] }
    const call = { callId: 'first', args, meta: run([args]).outcomes[0]!.meta }
    player.load([call]); player.streamStarted(); player.play()
    if (mode === 'waiting') await clock.advance(player.timeline().duration)
    else { player.setVisible(false); if (mode === 'manual') player.pause() }
    const reconnect = player.position(true)!
    player.load([call], [], { reconnect: true }); player.streamStarted(); player.restore(reconnect)
    if (mode === 'waiting') assert.equal(player.getSnapshot().state, 'waiting-teacher')
    else {
      player.setVisible(true)
      assert.equal(player.getSnapshot().state, mode === 'manual' ? 'paused' : 'playing')
    }
    player.dispose()
  }
})

test('a render failure pauses narration and remains visible independently of the transport', async () => {
  const clock = fakeClock()
  let send: ((message: FromHost) => void) | undefined
  let stopped = false
  const player = new LecturePlayer({ ...clock, narration: { active: true, async prepare() {
    return { sayMs: 2500, start() {}, stop() { stopped = true } }
  } } })
  player.attach({ mode: 'inline', ready: { mathMs: 0, fontMs: 0, cjkFont: 'test' }, send() {}, dispose() {},
    listen(listener) { send = listener; return () => { send = undefined } } })
  player.load(feedCalls('analects'))
  player.play()
  await new Promise(resolve => setImmediate(resolve))
  send!({ type: 'error', message: 'frame failed: test' })
  assert.equal(player.getSnapshot().state, 'paused')
  assert.equal(stopped, true)
  assert.equal(clock.pending(), 0)
  assert.equal(player.getSnapshot().renderFailure, 'frame failed: test')
  player.dispose()
})
