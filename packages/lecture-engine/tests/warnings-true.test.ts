/** Scenes from engine 0.8: warnings say what is ignored and what to do, refusals give the bound, nothing fine is flagged. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE } from '../src/engine/state.ts'
import { options } from './helpers.ts'

const scene = { title: 'T', layout: 'full' }
const run = (actions: object[], beat: object = {}) => acceptCall(EMPTY_LECTURE, { scene, beats: [{ do: actions, ...beat }] }, options)
const warned = (actions: object[], pattern: RegExp) => {
  const o = run(actions)
  assert.equal(o.accepted, 1, o.rejection?.message)
  assert.ok(o.warnings.some(w => pattern.test(w)), `${pattern}: ${o.warnings.join('; ')}`)
}

test('fields whose loss the model would not see are named; sizes an element has no use for pass silently', () => {
  warned([{ op: 'draw', el: { id: 'd', shape: 'dot', cells: 'C3', label: 'A' } }], /d: a dot placed by cells or pos draws no label/u)
  warned([{ op: 'draw', el: { id: 'l', shape: 'line', points: [[100, 100], [300, 100]], from: [100, 200], to: [300, 200] } }], /l: points are not used when from and to are given/u)
  for (const el of [
    { id: 'g', axes: { x: { range: [0, 4] }, y: { range: [0, 4] } }, size: 'xl' },
    { id: 'c', shape: 'circle', points: [[400, 400]], r: 50, w: 300 },
    { id: 'e', shape: 'ellipse', points: [[100, 100], [300, 200]], h: 300 },
    { id: 'p', shape: 'polygon', points: [[100, 500], [300, 500], [200, 650]], r: 20, size: 'l', w: 50 },
  ]) {
    const o = run([{ op: 'draw', el }])
    assert.equal(o.accepted, 1, o.rejection?.message)
    assert.deepEqual(o.warnings, [], `${el.id}: ${o.warnings.join('; ')}`)
  }
})

test('a check with too many choices names the bound', () => {
  const o = run([], { then: { check: { ask: '哪个？', choices: ['1', '2', '3', '4', '5', '6'], answer: 0 } } })
  assert.equal(o.accepted, 0)
  assert.match(o.rejection?.message ?? '', /a check takes 2–5 choices, not 6/u)
})

test('two boxes of one shape on the same cells, and axes too small to read, are said; different shapes are not', () => {
  warned([{ op: 'draw', el: { id: 'a', shape: 'rect', cells: 'B2:D3', label: '一' } }, { op: 'draw', el: { id: 'b', shape: 'rect', cells: 'B2:D3', label: '二' } }], /b: stands on the same cells as a/u)
  const layered = run([{ op: 'draw', el: { id: 'a', shape: 'rect', cells: 'B2:D3' } }, { op: 'draw', el: { id: 'b', shape: 'ellipse', cells: 'B2:D3' } }])
  assert.ok(!layered.warnings.some(w => /same cells/u.test(w)), layered.warnings.join('; '))
  warned([{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 10] }, y: { range: [0, 10] } }, cells: 'A1' } }], /g: its plotting area is only \d+×\d+, too small to read/u)
  const hidden = run([{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 10] }, y: { range: [0, 10] }, hidden: true }, cells: 'A1' } }])
  assert.ok(!hidden.warnings.some(w => /too small/u.test(w)), hidden.warnings.join('; '))
})

test('a formula wider than the board is refused with what to do; a colorbox writes its text', () => {
  const long = run([{ op: 'write', el: { id: 'm', math: `\\text{${'学'.repeat(100)}}`, size: 'l', pos: [40, 40] } }])
  assert.equal(long.accepted, 0)
  assert.match(long.rejection?.message ?? '', /more than the board holds even written smaller; write long words as text/u)
  const box = run([{ op: 'write', el: { id: 'm', math: '\\colorbox{yellow}{\\text{重点}}' } }])
  assert.equal(box.accepted, 1, box.rejection?.message)
  const chars = box.state.scenes[0]!.live.get('m')!.model.inks.flatMap(i => i.t === 'glyphs' ? i.run.glyphs.map(g => g.ch) : []).join('')
  assert.ok(chars.includes('重') && !chars.includes('\\') && !chars.includes('t'), chars)
})

test('refusals in axes give the numbers as written', () => {
  const o = run([{ op: 'draw', el: { id: 'f', axes: { x: { range: [0, 0.0005] }, y: { range: [0, 10] } }, pos: [100, 100], w: 600, h: 400 } }, { op: 'write', el: { text: 'x', frame: 'f', pos: [0.00056, 4] } }])
  assert.equal(o.accepted, 0)
  assert.match(o.rejection?.message ?? '', /\[0\.00056, 4\] lies outside axes "f" \(x 0\.\.0\.0005, y 0\.\.10\)/u)
})

test('the origin\'s O takes the place of a tick label it would touch', () => {
  const o = run([{ op: 'draw', el: { id: 'g', axes: { x: { range: [-8, 8], step: 1 }, y: { range: [-5, 5], step: 1 } }, pos: [100, 100], w: 370, h: 350 } }])
  const g = o.state.scenes[0]!.live.get('g')!
  const runs = g.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run] : [])
  const origin = runs.find(r => r.glyphs.length === 1 && r.glyphs[0]!.ch === 'O')!
  const box = (r: (typeof runs)[number]) => [r.x, r.y - 0.9 * r.size, r.x + r.glyphs.at(-1)!.x + r.glyphs.at(-1)!.w, r.y + 0.2 * r.size] as const
  const [ox0, oy0, ox1, oy1] = box(origin)
  for (const r of runs) {
    if (r === origin) continue
    const [x0, y0, x1, y1] = box(r)
    assert.ok(x1 <= ox0 || x0 >= ox1 || y1 <= oy0 || y0 >= oy1, `${r.glyphs.map(g => g.ch).join('')} touches O`)
  }
})
