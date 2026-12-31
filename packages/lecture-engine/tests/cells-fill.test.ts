/** Shapes, pictures and axes placed only by cells fill them; sizes the model gives still win; old scenes keep theirs. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { startScene } from '../src/engine/accept.ts'
import { EMPTY_LECTURE, type LiveElement } from '../src/engine/state.ts'
import { parseCells } from '../src/layout/grid.ts'
import type { Rect, SceneSpec } from '../src/protocol/types.ts'
import { math } from './helpers.ts'

const options = { math, images: () => ({ key: 'pic', width: 100, height: 50 }) }
const scene: SceneSpec = { title: 'Cells', layout: 'full', regions: [{ id: 'box', cells: 'J6:P9' }] }

function made(actions: readonly object[], engine?: string) {
  const base = engine === undefined ? EMPTY_LECTURE : startScene(EMPTY_LECTURE, scene, engine)
  const outcome = acceptCall(base, engine === undefined ? { scene, beats: [{ do: actions }] } : { beats: [{ do: actions }] }, options)
  assert.equal(outcome.accepted, 1, outcome.rejection?.message)
  const live = outcome.state.scenes[0]!.live
  return { outcome, el: (id: string) => live.get(id)! }
}

const cells = (value: string): Rect => parseCells(value)!.rect
const near = (a: readonly number[], b: readonly number[], what: string, tolerance = 1) => assert.ok(a.every((v, i) => Math.abs(v - b[i]!) <= tolerance), `${what}: ${a} vs ${b}`)
const glyphRows = (el: LiveElement) => new Set(el.model.inks.flatMap(i => i.t === 'glyphs' ? [Math.round(i.run.y)] : [])).size

test('a box, an ellipse and a line placed by cells fill them, a circle is the largest one in them, a dot stays a dot', () => {
  const { el } = made([
    { op: 'draw', el: { id: 'door', shape: 'rect', cells: 'B3:D6' } },
    { op: 'write', el: { id: 'third', math: '\\frac{1}{3}', cells: 'B4:D5', align: 'center' } },
    { op: 'draw', el: { id: 'oval', shape: 'ellipse', cells: 'F2:H3' } },
    { op: 'draw', el: { id: 'ring', shape: 'circle', cells: 'J2:N4' } },
    { op: 'draw', el: { id: 'line', shape: 'arrow', cells: 'F7:H7' } },
    { op: 'draw', el: { id: 'pt', shape: 'dot', cells: 'F8' } },
  ])
  near(el('door').box, cells('B3:D6'), 'door')
  // What the model puts into the door's middle cells lies inside it.
  const [x, y, w, h] = el('third').box
  const door = el('door').box
  assert.ok(x > door[0] && y > door[1] && x + w < door[0] + door[2] && y + h < door[1] + door[3], `${el('third').box} in ${door}`)
  near(el('oval').box, cells('F2:H3'), 'ellipse')
  const ring = el('ring').box
  const c = cells('J2:N4')
  near([ring[2], ring[3]], [c[3], c[3]], 'circle diameter')
  near([ring[0] + ring[2] / 2, ring[1] + ring[3] / 2], [c[0] + c[2] / 2, c[1] + c[3] / 2], 'circle centre')
  near([el('line').box[2]], [cells('F7:H7')[2]], 'line across')
  assert.ok(el('pt').box[2] <= 16, `dot ${el('pt').box}`)
})

test('w, h and r win; only w or only h takes the other from the cells; a label fits inside', () => {
  const { el } = made([
    { op: 'draw', el: { id: 'given', shape: 'rect', cells: 'B2:E5', w: 120, h: 80 } },
    { op: 'draw', el: { id: 'wide', shape: 'rect', cells: 'G2:J5', w: 120 } },
    { op: 'draw', el: { id: 'round', shape: 'circle', cells: 'L2:O5', r: 30 } },
    { op: 'draw', el: { id: 'named', shape: 'rect', cells: 'B7:C8', label: '另外 99 扇门都是羊，主持人知道' } },
  ])
  near(el('given').box, [cells('B2:E5')[0], cells('B2:E5')[1], 120, 80], 'w and h as given')
  const wide = el('wide').box
  near([wide[2], wide[3]], [120, cells('G2:J5')[3]], 'w given, h from the cells')
  near([el('round').box[2]], [60], 'r given')
  const named = el('named')
  const label = named.model.inks.filter(i => i.t === 'glyphs')
  assert.ok(label.length > 0)
  assert.ok(glyphRows(named) >= 2, 'the long label wraps')
  for (const ink of label) {
    if (ink.t !== 'glyphs') continue
    const end = ink.run.x + Math.max(...ink.run.glyphs.map(g => g.x + g.w))
    assert.ok(ink.run.x >= 0 && end <= named.box[2] + 0.5, `label line within the box: ${ink.run.x}..${end} of ${named.box[2]}`)
  }
})

test('a region the scene made of cells is filled too, a template region keeps a natural size', () => {
  const { el } = made([
    { op: 'draw', el: { id: 'inbox', shape: 'rect', in: 'box' } },
    { op: 'draw', el: { id: 'inmain', shape: 'rect', in: 'main' } },
  ])
  near(el('inbox').box, cells('J6:P9').map((v, i) => i === 2 ? Math.min(v, 1560 - cells('J6:P9')[0]) : i === 3 ? Math.min(v, 860 - cells('J6:P9')[1]) : v), 'own region')
  near([el('inmain').box[2], el('inmain').box[3]], [240, 150], 'template region')
})

test('pictures and axes placed by cells fill them keeping their ratio, centred', () => {
  const { el } = made([
    { op: 'show', el: { id: 'pic', image: { asset: 'a' }, cells: 'B2:H8' } },
    { op: 'draw', el: { id: 'ax', axes: { x: { range: [0, 1] }, y: { range: [0, 1] } }, cells: 'J1:P9' } },
  ])
  const c = cells('B2:H8')
  const pic = el('pic').box
  near([pic[2], pic[3]], [c[2], c[2] / 2], 'picture as wide as its cells, ratio kept')
  near([pic[1] + pic[3] / 2], [c[1] + c[3] / 2], 'picture centred')
  const ax = el('ax').box
  assert.ok(ax[3] >= 800, `axes fill the height of J1:P9: ${ax}`)
})

test('a scene made before 0.6 keeps the old sizes, also for later calls in it', () => {
  const { el } = made([
    { op: 'draw', el: { id: 'door', shape: 'rect', cells: 'B3:D6' } },
    { op: 'show', el: { id: 'pic', image: { asset: 'a' }, cells: 'B7:H9' } },
  ], 'lecture-engine@0.5.0')
  near([el('door').box[2], el('door').box[3]], [240, 150], 'old door')
  assert.ok(el('pic').box[2] <= 150.5, `old picture cap: ${el('pic').box}`)
})
