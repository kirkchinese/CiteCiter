/** Scenes from engine 0.8: what is placed in axes stays in them, and the axes say their numbers legibly. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { inkBounds, tickText } from '../src/engine/build-graphics.ts'
import { flatten, parsePath } from '../src/util/path.ts'
import type { Ink } from '../src/engine/model.ts'
import type { LectureCallMeta } from '../src/protocol/types.ts'
import { options } from './helpers.ts'

/** rv-engine's F: hidden axes 0..10 × 0..10 whose plotting area is x 100–700, y 100–500. */
const F = { op: 'draw', el: { id: 'f', axes: { hidden: true, x: { range: [0, 10] }, y: { range: [0, 10] } }, pos: [100, 100], w: 600, h: 400 } }
const scene = { title: 'T', layout: 'full' }
const run = (actions: object[], more: object[] = [], params?: Record<string, number>) => acceptCall(EMPTY_LECTURE, { scene: { ...scene, ...(params === undefined ? {} : { params }) }, beats: [{ do: [F, ...actions] }, ...more] }, options)
const el = (o: ReturnType<typeof run>, id: string) => o.state.scenes[0]!.live.get(id)!
const board = (o: ReturnType<typeof run>, id: string) => { const e = el(o, id); const b = inkBounds(e.model.inks)!; return [b[0] + e.box[0], b[1] + e.box[1], b[2], b[3]] as const }
const strokeLength = (inks: readonly Ink[]) => inks.reduce((s, i) => s + (i.t === 'stroke' ? flatten(parsePath(i.d)).length : 0), 0)
/** The x axis' tick labels, left to right: the bottom row of label runs, each with the raised exponent after it. */
const xLabels = (inks: readonly Ink[]) => {
  const runs = inks.flatMap(i => i.t === 'glyphs' ? [i.run] : [])
  const bottom = Math.max(...runs.filter(r => r.size === 24).map(r => r.y))
  const end = (r: (typeof runs)[number]) => r.x + r.glyphs.at(-1)!.x + r.glyphs.at(-1)!.w
  return runs.filter(r => r.size === 24 && Math.abs(r.y - bottom) < 0.5).sort((a, b) => a.x - b.x).map(r => {
    const exp = runs.find(e => e.size < 24 && Math.abs(e.x - end(r)) < 0.5)
    const text = r.glyphs.map(g => g.ch).join('') + (exp === undefined ? '' : `^${exp.glyphs.map(g => g.ch).join('')}`)
    return { text, x: r.x, end: exp === undefined ? end(r) : end(exp) }
  })
}

test('a filled shape whose outline lies beyond the axes shades all of them; an empty one is still refused', () => {
  for (const shape of [{ shape: 'rect', points: [[-1, -1], [11, 11]], fill: 'green' }, { shape: 'circle', points: [[5, 5]], r: 12, fill: 'blue' }]) {
    const o = run([{ op: 'draw', el: { id: 's', frame: 'f', ...shape } }])
    assert.equal(o.accepted, 1, o.rejection?.message)
    const inks = el(o, 's').model.inks
    assert.ok(inks.some(i => i.t === 'fill') && !inks.some(i => i.t === 'stroke'), JSON.stringify(inks.map(i => i.t)))
    const [x, y, w, h] = board(o, 's')
    assert.ok(x >= 96 && y >= 96 && x + w <= 704 && y + h <= 504, `${[x, y, w, h]}`)
  }
  const empty = run([{ op: 'draw', el: { id: 's', frame: 'f', shape: 'rect', points: [[-1, -1], [11, 11]] } }])
  assert.equal(empty.accepted, 0)
  assert.match(empty.rejection?.message ?? '', /lies outside axes "f"/u)
})

test('a path\'s Z closes only its own subpath', () => {
  const both = run([{ op: 'draw', el: { id: 'p', frame: 'f', shape: 'path', d: 'M-1 2 L5 7 L11 3 M2 2 L3 3 L4 2 Z' } }])
  const open = run([{ op: 'draw', el: { id: 'p', frame: 'f', shape: 'path', d: 'M-1 2 L5 7 L11 3' } }])
  const ring = run([{ op: 'draw', el: { id: 'p', frame: 'f', shape: 'path', d: 'M2 2 L3 3 L4 2 Z' } }])
  assert.equal(both.accepted, 1, both.rejection?.message)
  const sum = strokeLength(el(open, 'p').model.inks) + strokeLength(el(ring, 'p').model.inks)
  assert.ok(Math.abs(strokeLength(el(both, 'p').model.inks) - sum) < 2, `${strokeLength(el(both, 'p').model.inks)} vs ${sum}`)
})

test('an arrowhead at the edge of the axes is cut there like its shaft', () => {
  const o = run([{ op: 'draw', el: { id: 'a', frame: 'f', shape: 'arrow', from: [0, 9.99], to: [12, 9.99] } }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  const [x, y, w] = board(o, 'a')
  // Within the clipping slack and half a stroke of the plotting area (y 100, x 700).
  assert.ok(y >= 100 - 5 && x + w <= 700 + 5, `${board(o, 'a')}`)
})

test('writing placed in axes units well beyond the axes is refused with their ranges; at the edge it moves inside', () => {
  for (const place of [{ pos: [30, 4] }, { pos: [13, 4] }, { near: [13, 4] }]) {
    const o = run([{ op: 'write', el: { id: 'a', frame: 'f', text: 'Label', ...place } }])
    assert.equal(o.accepted, 0, JSON.stringify(place))
    assert.match(o.rejection?.message ?? '', /lies outside axes "f" \(x 0\.\.10, y 0\.\.10\)/u)
  }
  // Just beside the end of the axes, as a label beside a curve's end, is fine.
  assert.equal(run([{ op: 'write', el: { id: 'a', frame: 'f', text: 'Label', pos: [10.5, 4] } }]).accepted, 1)
  const edge = run([{ op: 'write', el: { id: 'a', frame: 'f', text: 'Label', pos: [9.8, 4] } }])
  const box = el(edge, 'a').box
  assert.ok(box[0] + box[2] <= 700 + 0.5, `${box}`)
  // Cells decide before pos: the model hears that pos was not used.
  const both = run([{ op: 'write', el: { id: 'n', text: 'Note', cells: 'L3:N5', pos: [3, 3], frame: 'f' } }])
  assert.ok(both.warnings.some(w => /n: it stands at its cells/u.test(w)), both.warnings.join('; '))
})

test('a point moved beyond the axes goes out of sight like a curve', () => {
  const o = run([{ op: 'draw', el: { id: 'p', frame: 'f', geo: { point: ['k', 3] } } }], [{ do: [{ op: 'set', param: 'k', value: 12 }] }], { k: 5 })
  assert.equal(o.accepted, 2, o.rejection?.message)
  const t = timeScene(sceneModel(o.state.scenes[0]!))
  const item = (at: number) => frameAt(t, at).items.find(i => i.key.startsWith('p:'))
  assert.ok((item(t.beatStart[1]!)?.inks ?? el(o, 'p').model.inks).length > 0, 'visible while inside')
  assert.equal(item(t.duration)?.inks?.length ?? 0, 0)
})

test('axes refuse spans they cannot draw and label ticks with the precision of their step, never touching', () => {
  const wide = acceptCall(EMPTY_LECTURE, { scene, beats: [{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [-1e308, 1e308] }, y: { range: [0, 10] } } } }] }] }, options)
  assert.equal(wide.accepted, 0)
  assert.match(wide.rejection?.message ?? '', /axis x from -1e\+308 to 1e\+308 cannot be drawn/u)
  assert.deepEqual(tickText(0.00002, 0.00001, true), { text: '2×10', exp: '-5' })
  assert.deepEqual(tickText(2e19, 1e19, true), { text: '2×10', exp: '19' })
  assert.deepEqual(tickText(1.5e6, 5e5, true), { text: '1.5×10', exp: '6' })
  assert.deepEqual(tickText(0.75, 0.25, false), { text: '0.75' })
  assert.deepEqual(tickText(3, 1, false), { text: '3' })
  for (const range of [[0.00001, 0.0001], [0, 1e20], [0, 1000000]]) {
    const o = acceptCall(EMPTY_LECTURE, { scene, beats: [{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range }, y: { range: [0, 10] } }, pos: [100, 100], w: 800, h: 500 } }] }] }, options)
    assert.equal(o.accepted, 1, o.rejection?.message)
    const labels = xLabels(el(o, 'g').model.inks)
    const texts = labels.map(l => l.text)
    assert.ok(new Set(texts).size === texts.length && texts.length >= 2 && !texts.includes('0^') , `${range}: ${texts.join(' | ')}`)
    for (let i = 1; i < labels.length; i += 1) assert.ok(labels[i - 1]!.end + 6 <= labels[i]!.x, `${range}: ${texts[i - 1]} touches ${texts[i]}`)
  }
})

test('ticks end with the axis however small its numbers, and labels write the step exactly', () => {
  const axes = (x: object, extra: object = {}) => {
    const o = acceptCall(EMPTY_LECTURE, { scene, beats: [{ do: [{ op: 'draw', el: { id: 'g', axes: { x, y: { range: [0, 10] }, ...extra }, pos: [100, 100], w: 600, h: 400 } }] }] }, options)
    assert.equal(o.accepted, 1, o.rejection?.message)
    return el(o, 'g')
  }
  for (const range of [[0, 1e-9], [0, 1e-10]]) {
    const g = axes({ range }, { grid: true })
    const b = inkBounds(g.model.inks)!
    assert.ok(b[0] + b[2] <= g.box[2] + 1, `${range}: ink ends at ${b[0] + b[2]} of ${g.box[2]}`)
    assert.ok(xLabels(g.model.inks).length >= 2, `${range}: ${xLabels(g.model.inks).map(l => l.text).join(' ')}`)
  }
  assert.deepEqual(xLabels(axes({ range: [0, 1], step: 0.125 }).model.inks).map(l => l.text).slice(0, 3), ['0.125', '0.25', '0.375'])
  assert.deepEqual(xLabels(axes({ range: [0, 5], step: 1.25 }).model.inks).map(l => l.text), ['1.25', '2.5', '3.75', '5'])
  const offset = xLabels(axes({ range: [1e8, 1e8 + 8] }).model.inks).map(l => l.text)
  assert.ok(new Set(offset).size === offset.length && offset.includes('100000002'), offset.join(' '))
})

test('a point that goes out of sight takes its label along', () => {
  const o = run([{ op: 'draw', el: { id: 'p', frame: 'f', geo: { point: ['k', 3] }, label: 'P' } }], [{ do: [{ op: 'set', param: 'k', value: 12 }] }, { do: [{ op: 'set', param: 'k', value: 6 }] }], { k: 5 })
  assert.equal(o.accepted, 3, o.rejection?.message)
  const t = timeScene(sceneModel(o.state.scenes[0]!))
  const inks = (at: number) => frameAt(t, at).items.find(i => i.key.startsWith('p:'))?.inks
  assert.equal(inks(t.beatStart[2]! - 1)?.length ?? 0, 0, 'out of sight, label too')
  assert.ok((inks(t.duration)?.length ?? 0) >= 2, 'back inside with its label')
})

test('scenes of earlier engines keep their axes, clipping and placements', () => {
  const args = { scene, beats: [{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [0.00001, 0.0001] }, y: { range: [0, 10] } }, pos: [100, 100], w: 800, h: 500 } }] }] }
  const fresh = acceptCall(EMPTY_LECTURE, args, options)
  const meta = JSON.parse(JSON.stringify({ ...fresh.meta, engine: 'lecture-engine@0.7.0' })) as LectureCallMeta
  const folded = new LectureProjection(options).apply({ callId: 'c', args, meta })
  assert.equal(folded.recomputed, false)
  const labels = xLabels(folded.outcome.state.scenes[0]!.live.get('g')!.model.inks).map(l => l.text)
  assert.ok(labels.length > 0 && labels.every(l => l === '0'), labels.join(' '))
})
