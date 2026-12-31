/** Writing in a box is its label, connectors between close things keep their direction, braces and chains find room. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, type LiveElement } from '../src/engine/state.ts'
import { inkBounds } from '../src/engine/build-graphics.ts'
import { parsePath } from '../src/util/path.ts'
import { options } from './helpers.ts'

function made(beats: readonly object[], scene: object = { title: 'F', layout: 'full' }) {
  const outcome = acceptCall(EMPTY_LECTURE, { scene, beats }, options)
  assert.equal(outcome.accepted, beats.length, outcome.rejection?.message)
  const live = outcome.state.scenes[0]!.live
  return { outcome, el: (id: string) => live.get(id)! }
}
const ink = (el: LiveElement) => { const b = inkBounds(el.model.inks)!; return [b[0] + el.box[0], b[1] + el.box[1], b[2], b[3]] as const }
const centre = (r: readonly number[]) => [r[0]! + r[2]! / 2, r[1]! + r[3]! / 2] as const

test('text written into the cells of a box is centred inside it, also when the box comes after it', () => {
  const { el } = made([{ do: [
    { op: 'draw', el: { id: 'box', shape: 'rect', cells: 'I3:K4' } },
    { op: 'write', el: { id: 'label', text: '膨胀阀\n降压', cells: 'I3:K4' } },
    { op: 'write', el: { id: 'first', text: '蒸发器', cells: 'B6:D7' } },
    { op: 'draw', el: { id: 'later', shape: 'rect', cells: 'B6:D7' } },
    { op: 'write', el: { id: 'left', text: '左对齐', cells: 'F6:H7', align: 'start' } },
    { op: 'draw', el: { id: 'third', shape: 'ellipse', cells: 'F6:H7' } },
  ] }])
  for (const [text, box] of [['label', 'box'], ['first', 'later']] as const) {
    const [tx, ty] = centre(el(text).box)
    const [bx, by] = centre(el(box).box)
    assert.ok(Math.abs(tx - bx) < 2 && Math.abs(ty - by) < 2, `${text} ${el(text).box} centred in ${el(box).box}`)
  }
  const left = el('left').box
  const third = el('third').box
  assert.ok(left[0] >= third[0] + 12 && left[0] < third[0] + 30, `explicit align keeps its side, padded: ${left} in ${third}`)
  assert.ok(Math.abs(centre(left)[1] - centre(third)[1]) < 2, 'and stands in the middle of its height')
})

test('a connector between things that stand close keeps its direction', () => {
  for (const between of [4, 12, 30]) {
    const { el } = made([{ do: [
      { op: 'draw', el: { id: 'a', shape: 'rect', pos: [200, 300], w: 200, h: 120 } },
      { op: 'write', el: { id: 'b', text: 'Q外', pos: [400 + between, 340] } },
      { op: 'draw', el: { id: 'c', shape: 'arrow', from: 'a', to: 'b' } },
    ] }, { do: [{ op: 'arrow', id: 'd', from: 'a', to: 'b' }] }])
    for (const id of ['c', 'd']) {
      const stroke = el(id).model.inks[0]!
      assert.ok(stroke.t === 'stroke')
      const pts = parsePath(stroke.d).flatMap(s => s[0] === 'Z' ? [] : [[s[s.length - 2] as number, s[s.length - 1] as number]])
      const [first, last] = [pts[0]!, pts[pts.length - 1]!]
      assert.ok(last[0]! > first[0]! + 8, `${id} with ${between} between: runs from a to b (${first} → ${last})`)
    }
  }
})

test('a brace under a box keeps clear of what stands below it, and a chain that reaches the bottom goes on in a second column', () => {
  const { el } = made([{ do: [
    { op: 'draw', el: { id: 'door', shape: 'rect', cells: 'B3:C6' } },
    { op: 'write', el: { id: 'name', text: '2 号门', cells: 'B7:C7', align: 'center' } },
    { op: 'mark', id: 'br', target: 'door', as: 'brace' },
  ] }])
  assert.ok(ink(el('br'))[1] + ink(el('br'))[3] <= el('name').box[1] + 1, `${ink(el('br'))} above ${el('name').box}`)

  const lines = Array.from({ length: 12 }, (_, i) => ({ op: 'write', el: { id: `l${i}`, text: `第 ${i + 1} 行：一句不太长的话`, size: 'l', ...(i === 0 ? { in: 'main' } : { below: `l${i - 1}` }) } }))
  const chain = made([{ do: lines.slice(0, 6) }, { do: lines.slice(6) }], { title: 'Chain', layout: 'title-main' })
  const boxes = Array.from({ length: 12 }, (_, i) => chain.el(`l${i}`).box)
  for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
    const [a, b] = [boxes[i]!, boxes[j]!]
    const overlap = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))
    assert.equal(overlap, 0, `l${i} and l${j} do not overlap`)
  }
  assert.ok(boxes.some(b => b[0] >= 800 && b[0] < 1600), 'a second column in the right half')
  // Going on in a second column is what a teacher does: nothing for the model to hear.
  assert.ok(!chain.outcome.warnings.some(w => /column|panel/u.test(w)) && chain.outcome.notes === undefined, chain.outcome.warnings.join('; '))
})

test('a label that cannot fit its shape says so; a shape filling a small region of cells stays in it', () => {
  const { outcome } = made([{ do: [{ op: 'draw', el: { id: 'tiny', shape: 'rect', cells: 'A1', label: '问题条件很长很长很长' } }] }])
  assert.ok(outcome.warnings.some(w => /tiny: its label does not fit inside it/u.test(w)), outcome.warnings.join('; '))
  const region = made([{ do: [{ op: 'draw', el: { id: 'r', shape: 'rect', in: 'unit' } }] }], { title: 'R', layout: 'full', regions: [{ id: 'unit', cells: 'B2' }] })
  assert.ok(region.el('r').box[3] <= 84.5, `${region.el('r').box}`)
})
