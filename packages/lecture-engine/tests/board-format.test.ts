/**
 * The board's format as models write it: what they wrote in real lessons and the board refused although it meant one
 * thing only, taken as meant; and refusals that name what the object at fault takes.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall, renderCallResult } from '../src/engine/call.ts'
import { EMPTY_LECTURE, sceneModel } from '../src/engine/state.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { FORMAT_COMPLETE } from '../src/protocol/guidance.ts'
import { boardLectureParameters } from '../src/protocol/tool-schemas.ts'
import { LIMITS } from '../src/protocol/limits.ts'
import { FONT_SIZES } from '../src/engine/style.ts'
import { retimeBeat } from '../src/engine/timeline.ts'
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
  const point = run([{ do: [{ op: 'draw', el: { shape: 'polygon', points: [[100, 100], 3, [200, 200]] } }] }])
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

test('a cue that say lacks starts the action after the previous one, and cue 0 is the start of the beat', () => {
  // Lesson e1-6: at 4 where say has [[1]] and [[3]]; e3-8: at 0 where say has [[1]].
  const o = run([{ say: '真手抖靠神经回路：[[1]]刺激进来，[[3]]固定回路接手。', do: [
    { op: 'write', el: { id: 'L1', text: '刺激' }, at: 1 },
    { op: 'write', el: { id: 'L2', text: '回路', below: 'L1' }, at: 3 },
    { op: 'arrow', from: 'L1', to: 'L2', at: 4 },
    { op: 'write', el: { id: 'L0', text: '开头', rightOf: 'L1' }, at: 0 },
  ] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  const [first, second, arrow, start] = o.meta.beats[0]!.actions
  assert.equal(arrow![0], second![1], 'the missing cue starts after the previous action')
  assert.equal(start![0], 0, 'cue 0 is the start of the beat')
  assert.ok(first![0] > 0)
  assert.match(o.warnings.join('; '), /b1 do\[2\]: cue \[\[4\]\] is not in say \(cues: \[\[1\]\] \[\[3\]\]\), so it starts after the previous action/u)
  assert.ok(!o.warnings.some(w => w.includes('[[0]]')), o.warnings.join('; '))
  // The same when the narration has no cue at all (lesson e1-4).
  const none = run([{ say: '对象换了，手不换。', do: [{ op: 'write', el: { id: 'k', text: '对象换了，手不换' }, at: 1 }] }])
  assert.equal(none.accepted, 1, none.rejection?.message)
  assert.match(none.warnings.join('; '), /cue \[\[1\]\] is not in say, so it starts after the previous action/u)
})

test('what an element has no use for costs nothing: w of a path, an empty label, a lone point', () => {
  const o = run([{ do: [
    // Lesson e2-5: "w": 6 on a dashed path, meaning a thin stroke.
    { op: 'draw', el: { id: 'hLocks', shape: 'path', d: 'M180 360 L180 450 M300 360 L300 450', dash: true, color: 'pink', w: 6 } },
    // Lesson e3-3: an arrow with an empty label.
    { op: 'arrow', id: 'aDry', from: [350, 365], to: [470, 365], label: '' },
    { op: 'draw', el: { id: 'box', shape: 'rect', points: [[600, 300], [800, 400]], label: ' ' } },
    // An older lesson: the centre of a circle as a flat pair.
    { op: 'draw', el: { id: 'dotA', shape: 'circle', points: [1000, 600], r: 30 } },
  ] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  assert.deepEqual(o.warnings, [])
  const circle = live(o, 'dotA').box
  assert.ok(Math.abs(circle[0] + circle[2] / 2 - 1000) < 2 && Math.abs(circle[1] + circle[3] / 2 - 600) < 2, `${circle}`)
  // A w the element uses is still held to its bounds, and cells off the grid stay wrong.
  assert.equal(run([{ do: [{ op: 'write', el: { text: 'x', w: 6 } }] }]).accepted, 0)
  assert.match(run([{ do: [{ op: 'write', el: { text: 'x', cells: 'A10:H11' } }] }]).rejection!.message, /cells look like/u)
})

test('axes and their plot in one element are the axes, then the plot in their frame', () => {
  // Lesson e1-6 of the first run, then its point at a value of the graph.
  const chart = { id: 'chart', cells: 'A2:J8', plot: '2*x', domain: [0, 25], axes: { x: { range: [0, 25], step: 5, label: '抖回比例 x（%）' }, y: { range: [0, 50], step: 10, label: '少掉的肉（g）' } }, color: 'yellow' }
  const o = run([
    { say: '每抖回 1%，少 2g。', do: [{ op: 'write', el: chart }] },
    { say: '抖回一成，少 20g。', do: [{ op: 'point', target: { el: 'chart', xy: [10, 20] }, label: '10% → 20g', color: 'yellow' }] },
  ])
  assert.equal(o.accepted, 2, o.rejection?.message)
  const scene = o.state.scenes[0]!
  assert.equal(scene.live.get('chart')!.model.kind, 'axes')
  const plot = [...scene.live.values()].find(e => e.model.kind === 'plot')!
  assert.equal(plot.model.frame, 'chart')
  assert.equal(plot.model.color, 'yellow')
  // Without an id the plot has no frame to name: the refusal says how it is written.
  const bare = run([{ do: [{ op: 'draw', el: { plot: '2*x', axes: { x: { range: [0, 1] }, y: { range: [0, 1] } } } }] }])
  assert.match(bare.rejection!.message, /axes and their plot are two elements: give the axes an id, then draw the plot with "frame": that id/u)
})

test('a split graph names its curve, counts its duration once, keeps its fill, and messages keep the written numbers', () => {
  const graph = { op: 'draw', dur: 3000, el: { id: 'g', axes: { x: { range: [0, 10] }, y: { range: [0, 10] } }, plot: 'x', fill: 'yellow' } }
  const o = run([{ say: '看曲线[[1]]。', do: [graph, { op: 'write', el: { id: 't', text: '说明' }, at: 9 }] }, { do: [{ op: 'point', target: { el: 'g-plot', x: 5 } }, { op: 'trace', target: 'g-plot', along: 'g-plot' }] }])
  assert.ok(o.accepted >= 1, o.rejection?.message)
  const all = o.warnings.join('; ')
  assert.match(all, /g: axes and their plot are two elements; the curve is "g-plot", drawn in the frame of "g"/u)
  assert.match(all, /g-plot: a plot is not filled/u)
  // The second written action is do[1], though the graph became two.
  assert.match(all, /b1 do\[1\]: cue \[\[9\]\] is not in say/u)
  const [axes, curve] = o.meta.beats[0]!.actions
  assert.equal(axes![1] - axes![0], 3000)
  assert.notEqual(curve![1] - curve![0], 3000, 'the curve draws at its own speed')
  assert.equal(o.state.scenes[0]!.live.get('g-plot')!.model.kind, 'plot')
  // A refusal after the graph names the action as written.
  const bad = run([{ do: [graph, { op: 'mark', target: 'nothing', as: 'box' }] }])
  assert.match(bad.rejection!.path, /do\[1\]/u)
  // A long id keeps the curve's id within 32 characters.
  const long = run([{ do: [{ op: 'draw', el: { id: 'a'.repeat(32), axes: { x: { range: [0, 1] }, y: { range: [0, 1] } }, plot: 'x' } }] }])
  assert.equal(long.accepted, 1, long.rejection?.message)
  assert.ok(long.state.scenes[0]!.live.has(`${'a'.repeat(27)}-plot`))
})

test('anchor words that say where the element goes put it there; a square is a square or refused', () => {
  const box = (anchor: string) => {
    const o = run([{ do: [{ op: 'write', el: { id: 'l', text: '标签', pos: [600, 400], anchor } }] }])
    return o.accepted === 1 ? live(o, 'l').box : o.rejection!.message
  }
  const above = box('above') as readonly number[]
  assert.ok(above[1]! + above[3]! <= 401, `above: ${above}`)
  assert.deepEqual(box('above'), box('bottom'))
  assert.deepEqual(box('below'), box('top'))
  assert.deepEqual(box('up'), box('bottom'))
  assert.deepEqual(box('upper left'), box('topLeft'))
  assert.match(String(box('above-left')), /"above-left" is not one of center, top/u)
  const square = (el: object) => run([{ do: [{ op: 'draw', el: { id: 's', shape: 'square', ...el } }] }])
  for (const [el, side] of [[{ pos: [300, 300], w: 200 }, 200], [{ pos: [300, 300], w: 300, h: 180 }, 180]] as const) {
    const o = square(el)
    assert.equal(o.accepted, 1, o.rejection?.message)
    const w = live(o, 's').box[2]!, h = live(o, 's').box[3]!
    assert.ok(Math.abs(w - side) <= 1 && Math.abs(h - side) <= 1, `${w}×${h}`)
  }
  assert.match(square({ cells: 'B2:H4' }).rejection!.message, /"square" is not one of line, .*; a square is a rect with w or h/u)
})

test('size out of range names its bounds, and the schema states the board\'s sizes and limits', () => {
  const o = run([{ do: [{ op: 'write', el: { text: 'x', size: 20 } }] }])
  assert.match(o.warnings.join('; '), /ignored style size; use size: "xs" \| "s" \| "m" \| "l" \| "xl" or a number from 24 to 120/u)
  const schema = JSON.stringify(boardLectureParameters())
  const sizes = Object.entries(FONT_SIZES).map(([k, v]) => `${k} ${v}`).join(', ')
  assert.ok(schema.includes(`${sizes} or ${LIMITS.minFontSize}-${LIMITS.maxFontSize}`), sizes)
  assert.ok(schema.includes(`1-${LIMITS.beatsPerCall} beats of at most ${LIMITS.beatMs / 1000} s`))
})

test('refusals of a number, a missing op and a point of the wrong length say the form; a cue as written in say is that cue', () => {
  assert.match(run([{ say: '一[[1]]。', do: [{ op: 'write', el: { text: 'x' }, at: 1.5 }] }]).rejection!.message, /expected a whole number from 0 to 99 or text, not 1\.5/u)
  const noOp = run([{ do: [{ el: { text: 'x' } }] }]).rejection!
  assert.match(noOp.path, /do\[0\]\.op$/u)
  assert.match(noOp.message, /^missing; give one of write, draw/u)
  assert.match(run([{ do: [{ op: 'draw', el: { shape: 'polygon', points: [[1, 2, 3], [4, 5], [6, 7]] } }] }]).rejection!.message, /expected \[x, y\], not \[1,2,3\]/u)
  for (const at of ['[[1]]', ' 1', '[[ 1 ]]']) {
    const o = run([{ say: '先说[[1]]再写。', do: [{ op: 'write', el: { text: 'x' } }, { op: 'write', el: { text: 'y' }, at }] }])
    assert.equal(o.accepted, 1, o.rejection?.message)
    assert.deepEqual(o.warnings, [], `${at}: ${o.warnings.join('; ')}`)
  }
})

test('a missing cue keeps its place when measured speech retimes the beat', () => {
  const o = run([{ say: '一[[1]]二。', do: [{ op: 'write', el: { text: 'a' }, at: 1 }, { op: 'write', el: { text: 'b' }, at: 7 }, { op: 'write', el: { text: 'c' }, at: 0 }] }])
  assert.equal(o.accepted, 1, o.rejection?.message)
  const beat = sceneModel(o.state.scenes[0]!).beats[0]!
  const timing = retimeBeat(beat, 4000, { 1: 2500 }, 'tts')
  const [a, b, c] = timing.actions
  assert.equal(a![0], 2500)
  assert.equal(b![0], a![1], 'after the previous action')
  assert.equal(c![0], 0, 'cue 0 is the start')
})

test('a flat number line lower than its numbers says so; a dot\'s size and a path\'s w still say what they do not do', () => {
  const low = run([{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 10] }, y: { range: [0, 1], hidden: true } }, pos: [100, 300], w: 1200, h: 50 } }] }])
  assert.match(low.warnings.join('; '), /g: its plotting area is only \d+×\d+, too small to read/u)
  // One row of cells holds a number line: its numbers end inside the box.
  const row = run([{ do: [{ op: 'draw', el: { id: 'g', axes: { x: { range: [0, 10] }, y: { range: [0, 1], hidden: true } }, cells: 'B3:O3' } }] }])
  assert.equal(row.accepted, 1, row.rejection?.message)
  assert.ok(row.warnings.every(w => !w.includes('too small')), row.warnings.join('; '))
  const dot = run([{ do: [{ op: 'draw', el: { id: 'd', shape: 'dot', points: [[300, 300]], size: 'l' } }] }])
  assert.match(dot.warnings.join('; '), /d: size sets only the size of a label; give r for a bigger dot/u)
  const path = run([{ do: [{ op: 'draw', el: { id: 'p', shape: 'path', d: 'M0 0 L100 100', w: 600, h: 400 } }] }])
  assert.match(path.warnings.join('; '), /p: w, h do nothing for a path drawn from its points/u)
})
