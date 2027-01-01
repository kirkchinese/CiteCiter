/**
 * The board's format as models write it: what they wrote in real lessons and the board refused although it meant one
 * thing only, taken as meant; and refusals that name what the object at fault takes.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall, renderCallResult } from '../src/engine/call.ts'
import { EMPTY_LECTURE } from '../src/engine/state.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { FORMAT_COMPLETE } from '../src/protocol/guidance.ts'
import type { Ink } from '../src/engine/model.ts'
import type { LectureCallMeta } from '../src/protocol/types.ts'
import { options } from './helpers.ts'

const scene = { title: 'T', layout: 'full' }
const run = (beats: object[]) => acceptCall(EMPTY_LECTURE, { scene, beats }, options)
const live = (o: ReturnType<typeof run>, id: string) => o.state.scenes[0]!.live.get(id)!
const glyphText = (inks: readonly Ink[]) => inks.flatMap(i => i.t === 'glyphs' ? [i.run.glyphs.map(g => g.ch).join('')] : [])

/** The number line of lesson e1-3: an x axis of grams, a y axis only to put two rows of dots at. */
const numberLine = { op: 'draw', id: 'ax', shape: 'axes', axes: { x: { range: [100, 200], step: 10, label: '每份克数' }, y: { range: [0, 2], step: 1, hidden: true } }, pos: [200, 280], w: 1300, h: 260 }

test('"shape": "axes" beside axes is the axes, and a hidden axis keeps its range but draws nothing', () => {
  const o = run([{ say: '横轴是每份的克数。', do: [numberLine, { op: 'draw', el: { id: 'd', shape: 'dot', points: [[150, 1.6]], frame: 'ax' } }] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  const ax = live(o, 'ax')
  assert.equal(ax.model.kind, 'axes')
  const labels = glyphText(ax.model.inks)
  // The x axis keeps its numbers and label; no number of the y axis is written.
  for (const n of ['100', '150', '200', '每份克数']) assert.ok(labels.includes(n), `${n} in ${labels.join(' ')}`)
  for (const n of ['1', '2']) assert.ok(!labels.includes(n), `y number ${n} drawn: ${labels.join(' ')}`)
  const [, ay, , ah] = ax.model.frameMap!.area
  // The hidden axis still places the dot: y 1.6 of 0..2 is 80 % up the plotting area.
  const dot = live(o, 'd').box
  const cy = dot[1] + dot[3] / 2
  assert.ok(Math.abs(cy - (ay + ah * 0.2)) < 3, `dot at ${cy}, expected ${ay + ah * 0.2}`)
  // The same axes with both axes shown map the same units to the same place, and draw the y axis' line and three ticks.
  const shown = run([{ do: [{ ...numberLine, axes: { ...numberLine.axes, y: { range: [0, 2], step: 1 } } }] }])
  assert.deepEqual(live(shown, 'ax').model.frameMap, ax.model.frameMap)
  const strokes = (inks: readonly Ink[]) => inks.filter(i => i.t === 'stroke').length
  assert.equal(strokes(live(shown, 'ax').model.inks) - strokes(ax.model.inks), 4)
})

test('with one axis hidden, zero is a number again and the grid keeps only the shown axis\' lines', () => {
  const axes = (y: object) => run([{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [-5, 5], step: 1 }, y, grid: true }, pos: [100, 100], w: 800, h: 500 } }] }])
  const both = live(axes({ range: [-2, 2], step: 1 }), 'g').model.inks
  const one = live(axes({ range: [-2, 2], step: 1, hidden: true }), 'g').model.inks
  assert.ok(glyphText(both).includes('O') && !glyphText(both).includes('0'))
  assert.ok(glyphText(one).includes('0') && !glyphText(one).includes('O'), glyphText(one).join(' '))
  // Both: 11 vertical and 5 horizontal grid lines; one hidden axis: only the 11 of the x ticks.
  const grid = (inks: readonly Ink[]) => inks.filter(i => i.t === 'stroke' && i.width === 1.5).length
  assert.equal(grid(both), 16)
  assert.equal(grid(one), 11)
  // Both axes hidden is hidden axes: nothing drawn, no time taken, the frame is the whole box.
  const none = run([{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 1], hidden: true }, y: { range: [0, 1], hidden: true } }, pos: [100, 100], w: 800, h: 500 } }] }])
  assert.equal(live(none, 'g').model.inks.length, 0)
  assert.deepEqual(live(none, 'g').model.frameMap!.area, [100, 100, 800, 500])
})

test('a flat number line does not count as axes too small to read', () => {
  const o = run([{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 10] }, y: { range: [0, 1], hidden: true } }, pos: [100, 300], w: 1200, h: 100 } }] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  assert.ok(o.warnings.every(w => !w.includes('too small')), o.warnings.join('; '))
})

test('anchor words models write are the board\'s anchors', () => {
  const box = (anchor: string) => {
    const o = run([{ do: [{ op: 'write', id: 'lab', text: '生坯 · 叠在一起', pos: [340, 215], anchor, size: 'l', color: 'yellow' }] }])
    assert.equal(o.accepted, 1, `${anchor}: ${o.rejection?.message}`)
    return live(o, 'lab').box
  }
  for (const [word, anchor] of [['middle', 'center'], ['centre', 'center'], ['end', 'right'], ['start', 'left'], ['top-left', 'topLeft'], ['upper right', 'topRight'], ['bottom_center', 'bottom'], ['middle-left', 'left'], ['SE', 'bottomRight']] as const) {
    assert.deepEqual(box(word), box(anchor), `${word} is ${anchor}`)
  }
  // A word that names two opposite sides means nothing certain: refused with the anchors there are.
  const o = run([{ do: [{ op: 'write', el: { text: 'x', pos: [300, 300], anchor: 'top-bottom' } }] }])
  assert.equal(o.accepted, 0)
  assert.match(o.rejection!.message, /"top-bottom" is not one of center, top, bottom, left, right, topLeft, topRight, bottomLeft, bottomRight/u)
})

test('direction and alignment words keep their old meaning and understand a few more', () => {
  const near = (dir: string) => {
    const o = run([{ do: [{ op: 'write', el: { id: 'a', text: 'A', pos: [700, 400] } }, { op: 'write', el: { id: 'b', text: 'B', near: 'a', dir } }] }])
    assert.equal(o.accepted, 1, `${dir}: ${o.rejection?.message}`)
    return live(o, 'b').box
  }
  for (const [word, dir] of [['above', 'n'], ['bottom-left', 'sw'], ['upper-right', 'ne'], ['east', 'e'], ['left', 'w']] as const) assert.deepEqual(near(word), near(dir), `${word} is ${dir}`)
  const aligned = (align: string) => live(run([{ do: [{ op: 'write', el: { id: 't', text: '短', cells: 'B2:H2', align } }] }]), 't').box
  assert.deepEqual(aligned('centre'), aligned('center'))
  assert.deepEqual(aligned('left'), aligned('start'))
})

test('a cue written inside the element starts the action, as beside it', () => {
  const beat = (action: object) => run([{ say: '水不是把键剪断。[[1]]真正把网顶开的，是纤维自己吸水膨胀。', do: [action] }])
  const inside = beat({ op: 'write', el: { id: 'call', text: '**把网顶开的是：纤维吸水膨胀。**', pos: [60, 690], w: 700, size: 28, color: 'yellow', at: 1 } })
  const beside = beat({ op: 'write', at: 1, el: { id: 'call', text: '**把网顶开的是：纤维吸水膨胀。**', pos: [60, 690], w: 700, size: 28, color: 'yellow' } })
  assert.equal(inside.accepted, 1, inside.rejection?.message)
  assert.deepEqual(inside.meta.beats[0]!.actions, beside.meta.beats[0]!.actions)
  assert.ok(inside.meta.beats[0]!.actions[0]![0] > 0, 'starts at the cue, not with the beat')
  // Given in both places it stays an error, since the two may differ.
  const both = beat({ op: 'write', at: 1, el: { text: 'x', at: 1 } })
  assert.equal(both.accepted, 0)
  assert.match(both.rejection!.message, /Unrecognized key: "at"/u)
})

test('a content key written as the op is a write or a draw', () => {
  const o = run([{ do: [{ op: 'list', id: 'threeq', ordered: true, list: ['抖：真的看见了吗？', '少：真的称过吗？'], size: 'm' }, { op: 'axes', el: { id: 'g', axes: { x: { range: [0, 1] }, y: { range: [0, 1] } } } }] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  assert.equal(live(o, 'threeq').model.kind, 'list')
  assert.equal(live(o, 'g').model.kind, 'axes')
  // Without that content the op stays unknown.
  assert.equal(run([{ do: [{ op: 'list', el: { text: 'x' } }] }]).accepted, 0)
})

test('a key written beside the element and in it with the same value is said once; an id where a list goes is the list', () => {
  // Lesson e3-5 of the second run: region, cells, color and size both beside el and in it.
  const o = run([{ say: '先记住。', do: [{ op: 'write', in: 'main', cells: 'A2:H3', color: 'yellow', size: 50, el: { id: 'L1', text: '① 上釉：刷一层原料粉浆', size: 50, color: 'yellow', in: 'main', cells: 'A2:H3' } }] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  assert.ok(o.warnings.every(w => !w.includes('ignored style')), o.warnings.join('; '))
  // Two different values stay an error: the model has to say which it means.
  assert.equal(run([{ do: [{ op: 'write', cells: 'A2:H3', el: { text: 'x', cells: 'A5:H5' } }] }]).accepted, 0)
  // Lesson e2-4 of the first run: focus on one element given by its id.
  const focus = run([{ do: [{ op: 'write', el: { id: 'recap', text: '回顾' } }] }, { do: [{ op: 'focus', targets: 'recap' }, { op: 'erase', targets: 'recap' }] }])
  assert.equal(focus.accepted, 2, focus.rejection?.message)
  assert.equal(focus.state.scenes[0]!.live.has('recap'), false)
  // "all", "off" and regions keep their meaning.
  assert.equal(run([{ do: [{ op: 'write', el: { text: 'x' } }, { op: 'focus', targets: 'off' }, { op: 'erase', targets: 'all' }] }]).accepted, 1)
})

test('shape names of another spelling are the board\'s shapes, where nothing else is the content', () => {
  const o = run([{ do: [
    { op: 'draw', el: { id: 'r', shape: 'rectangle', points: [[100, 100], [300, 200]] } },
    { op: 'draw', el: { id: 'a', shape: 'double-arrow', from: [400, 150], to: [700, 150] } },
    { op: 'draw', el: { id: 't', shape: 'triangle', points: [[800, 300], [900, 100], [1000, 300]] } },
  ] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  assert.deepEqual(['r', 'a', 't'].map(id => live(o, id).model.shape), ['rect', 'doubleArrow', 'polygon'])
  // A shape name beside other content is still two contents.
  const two = run([{ do: [{ op: 'draw', el: { shape: 'rectangle', text: 'A' } }] }])
  assert.equal(two.accepted, 0)
  assert.match(two.rejection!.message, /is not one of line, arrow/u)
})

test('a beat takes 48 actions, as the schema always did; its time limit does the rest', () => {
  // Lesson e3-11 drew twenty grains of clay in one beat.
  const grains = Array.from({ length: 20 }, (_, i) => ({ op: 'draw', el: { id: `g${i}`, shape: 'circle', points: [[200 + (i % 10) * 60, 300 + Math.floor(i / 10) * 60]], r: 24 } }))
  const o = run([{ say: '温度再高到一千度上下，颗粒接触的地方开始烧结。', do: grains }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  const many = run([{ do: Array.from({ length: 49 }, (_, i) => ({ op: 'write', el: { text: String(i) } })) }])
  assert.equal(many.accepted, 0)
  assert.match(many.rejection!.message, /at most 48 actions and marks per beat; split it into two beats/u)
})

test('a beat refused by the old limit stays refused when its lecture replays', () => {
  const beats = [{ id: 'b1', say: '一。', do: [{ op: 'write', el: { id: 'a', text: 'A' } }] }, { id: 'b2', say: '二。', do: Array.from({ length: 14 }, (_, i) => ({ op: 'write', el: { text: String(i) } })) }]
  const now = acceptCall(EMPTY_LECTURE, { scene, beats }, options)
  assert.equal(now.accepted, 2)
  // The pin of 1.0.0 kept b1 only: the replay keeps b1 only, with or without that engine's version in the pin.
  const first = acceptCall(EMPTY_LECTURE, { scene, beats: beats.slice(0, 1) }, options)
  const meta = JSON.parse(JSON.stringify({ ...first.meta, engine: 'lecture-engine@0.8.0' })) as LectureCallMeta
  const folded = new LectureProjection(options).apply({ callId: 'c', args: { scene, beats }, meta })
  assert.equal(folded.outcome.accepted, 1)
  assert.equal(folded.outcome.state.scenes[0]!.beats.length, 1)
})

test('a refusal names what the object at fault takes and that nothing else describes the format', () => {
  const unknown = run([{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 1], ticks: 5 }, y: { range: [0, 1] } } } }] }])
  assert.match(unknown.rejection!.message, /Unrecognized key: "ticks"; this object takes range, step, label, hidden/u)
  const element = run([{ do: [{ op: 'write', el: { text: 'a', wrap: true, pos: [1, 1] } }] }])
  assert.match(element.rejection!.message, /this object takes id, text, math, list, .*, fill$/u)
  assert.doesNotMatch(element.rejection!.message, /\bimage\b|\bfit\b/u)
  const shape = run([{ do: [{ op: 'draw', el: { shape: 'axes', points: [[1, 1]] } }] }])
  assert.match(shape.rejection!.message, /"axes" is not one of line, arrow, doubleArrow, rect, circle, ellipse, polygon, polyline, path, brace, dot; axes, plot/u)
  const point = run([{ do: [{ op: 'draw', el: { shape: 'circle', points: [3, 6], r: 1 } }] }])
  assert.match(point.rejection!.message, /expected \[x, y\], not 3/u)
  const then = run([{ say: '问。', then: { ask: '?' } }])
  assert.equal(then.rejection!.path, 'beats[0].then')
  assert.match(then.rejection!.message, /Unrecognized key: "ask"; this object takes check$/u)
  const check = run([{ say: '问。', then: { check: { question: '?', choices: ['a', 'b'] } } }])
  assert.match(check.rejection!.message, /Unrecognized key: "question"; this object takes ask, choices, answer, explain, hint$/u)
  for (const outcome of [unknown, shape, then]) {
    const text = renderCallResult(outcome)
    const line = text.split('\n').find(l => l.includes(' rejected: '))!
    assert.ok(line.endsWith(FORMAT_COMPLETE), line)
    assert.doesNotMatch(line, /\.\. |\?\. /u)
  }
})
