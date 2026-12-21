import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertLegacyBoard } from '../src/legacy/v4.ts'
import { sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { displayList } from '../src/engine/display.ts'
import { toSvg } from '../src/render-svg/index.ts'
import { inspect } from '../src/engine/report.ts'
import { LecturePlayer, type PreparedNarration } from '../src/player/index.ts'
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
