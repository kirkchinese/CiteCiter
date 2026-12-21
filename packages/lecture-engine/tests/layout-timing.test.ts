import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCells, cellRange } from '../src/layout/grid.ts'
import { narrationTiming, parseNarration } from '../src/timing/narration.ts'
import { scheduleBeat } from '../src/timing/schedule.ts'
import { retimeBeat, timeScene, resolveAddress } from '../src/engine/timeline.ts'
import { sceneModel } from '../src/engine/state.ts'
import { measure } from '../src/text/metrics.ts'
import { run } from './helpers.ts'

test('cells map to the 100-unit grid with an 8-unit inset', () => {
  assert.deepEqual(parseCells('B2:H4'), { rect: [108, 108, 684, 284], panel: 1 })
  assert.deepEqual(parseCells('A1@2')?.rect, [1608, 8, 84, 84])
  assert.equal(parseCells('Q1'), null)
  assert.equal(cellRange([108, 108, 684, 284]), 'B2-H4')
})

test('text metrics: CJK 1 em, Latin from the hand table, mono 0.6 em', () => {
  assert.equal(measure('勾股', 'hand'), 2)
  assert.ok(Math.abs(measure('abc', 'mono') - 1.8) < 1e-9)
  assert.ok(measure('Hello', 'hand') > 1.5 && measure('Hello', 'hand') < 3)
})

test('narration timing v1 and cue times', () => {
  const n = parseNarration('今天我们，[[1]]认识勾股定理。')
  assert.equal(n.text, '今天我们，认识勾股定理。')
  assert.deepEqual(n.cues, [{ name: '1', offset: 5 }])
  const t = narrationTiming(n)
  assert.equal(t.cues['1'], 4 * 250 + 220)
  assert.equal(t.sayMs, 10 * 250 + 220 + 420)
  assert.equal(narrationTiming(parseNarration('Binary search, 12 steps.')).sayMs, 380 + 380 + 220 + 2 * 180 + 380 + 420)
})

test('scheduling: cue, with, chain, explicit duration and speed', () => {
  const s = scheduleBeat([
    { natural: 1000 },
    { natural: 500, with: true },
    { natural: 400, at: 'x' },
    { natural: 300 },
    { natural: 800, speed: 'instant' },
    { natural: 800, dur: 250 },
  ], { x: 2000 }, 1500, undefined)
  assert.deepEqual(s.actions, [[0, 1000], [0, 500], [2000, 2400], [2400, 2700], [2700, 2700], [2700, 2950]])
  assert.equal(s.ms, 2950 + 400)
})

test('flow placement stacks in a region and overflows to the next panel with a camera pan', () => {
  const beats = Array.from({ length: 9 }, (_, i) => ({ do: [{ op: 'write', el: { id: `t${i}`, text: `第 ${i + 1} 行内容`, in: 'side', size: 'xl' } }] }))
  const { state, outcomes } = run([{ scene: { title: 'Flow', layout: 'title-main-side' }, beats }])
  assert.equal(outcomes[0]!.accepted, 9)
  const s = state.scenes[0]!
  const boxes = [...s.live.values()].map(e => e.box)
  for (let i = 1; i < boxes.length; i += 1) {
    if (boxes[i]![0] < 1600) assert.ok(boxes[i]![1] >= boxes[i - 1]![1] + boxes[i - 1]![3], 'stacked without overlap')
  }
  assert.ok(boxes.some(b => b[0] >= 1600), 'continued on panel 2')
  assert.ok(outcomes[0]!.warnings.some(w => /continues on panel 2/u.test(w)))
  assert.ok(s.tracks.some(t => t.kind === 'camera'))
})

test('relative placement pushes past collisions and near labels avoid content', () => {
  const { state, outcomes } = run([{ scene: { title: 'Rel', layout: 'full' }, beats: [{ do: [
    { op: 'write', el: { id: 'a', text: 'Alpha', pos: [200, 200] } },
    { op: 'write', el: { id: 'b', text: 'Beta', pos: [200, 260] } },
    { op: 'write', el: { id: 'c', text: 'Gamma', below: 'a' } },
    { op: 'write', el: { id: 'n', text: 'note', near: 'a' } },
  ] }] }])
  const s = state.scenes[0]!
  const b = s.live.get('b')!.box
  const c = s.live.get('c')!.box
  assert.ok(c[1] >= b[1] + b[3], 'c pushed below b')
  assert.ok(outcomes[0]!.warnings.some(w => /c moved to avoid b/u.test(w)))
})

test('addresses and retiming keep action durations', () => {
  const { state } = run([{ scene: { title: 'T' }, beats: [
    { say: '一二三[[1]]四五六。', do: [{ op: 'write', el: { text: 'A' } }, { op: 'write', el: { text: 'B' }, at: 1 }] },
    { say: '再来。', then: 'wait' },
  ] }])
  const model = sceneModel(state.scenes[0]!)
  const timed = timeScene(model)
  assert.equal(resolveAddress(timed, 'b1:start'), 0)
  assert.equal(resolveAddress(timed, 'b1:1'), 750)
  assert.equal(resolveAddress(timed, 'end'), timed.duration)
  assert.deepEqual(timed.stops.map(s => s.beat), [1])
  const beat = model.beats[0]!
  const slower = retimeBeat(beat, 3000, { 1: 1500 }, 'tts')
  assert.equal(slower.actions[1]![0], 1500)
  assert.equal(slower.actions[1]![1] - slower.actions[1]![0], beat.resolved.actions[1]![1] - beat.resolved.actions[1]![0])
  assert.equal(slower.ms, Math.max(3000, slower.actions[1]![1]) + 400)
})

test('reduced motion keeps beats advancing with short fades, cuts and no eraser', async () => {
  const { frameAt } = await import('../src/engine/frame.ts')
  const { LECTURES } = await import('./helpers.ts')
  const { state } = run(LECTURES['features']!)
  const timed = timeScene(sceneModel(state.scenes[0]!))
  const reveal = timed.tracks.find(tr => tr.kind === 'reveal' && tr.end - tr.start > 400)!
  const mid = (reveal.start + reveal.end) / 2
  const full = frameAt(timed, mid).items.find(i => i.key === (reveal as { key: string }).key)!
  const reduced = frameAt(timed, reveal.start + 200, { motion: 'reduced' }).items.find(i => i.key === (reveal as { key: string }).key)!
  assert.ok(full.reveal > 0 && full.reveal < 1)
  assert.equal(reduced.reveal, 1)
  assert.equal(reduced.opacity, 1)
  const camera = timed.tracks.find(tr => tr.kind === 'camera')!
  const during = frameAt(timed, (camera.start + camera.end) / 2, { motion: 'reduced' })
  assert.deepEqual(during.camera, (camera as { to: readonly number[] }).to)
  const erase = timed.tracks.find(tr => tr.kind === 'erase')!
  assert.equal(frameAt(timed, (erase.start + erase.end) / 2, { motion: 'reduced' }).eraser, null)
  assert.equal(frameAt(timed, timed.duration, { motion: 'reduced' }).beat, timed.model.beats.length - 1)
})
