import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { inkBounds } from '../src/engine/build-graphics.ts'
import { inspect } from '../src/engine/report.ts'
import { center, overlapRatio } from '../src/util/rect.ts'
import { boardLectureParameters } from '../src/protocol/tool-schemas.ts'
import { RenderHost } from '../src/worker/host.ts'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE } from '../src/engine/state.ts'
import type { FromHost } from '../src/worker/protocol.ts'
import { LECTURES, math, run, type BoardLectureArgs } from './helpers.ts'

for (const [kind, content, part] of [
  ['list', { list: ['long first row', '**target**'] }, '2'],
  ['code', { code: 'const x = 0;\r\n\ttarget' }, 'L2'],
  ['table', { table: [['long first row', 'a'], ['one', 'target']] }, 'r2c2'],
] as const) {
  for (const target of [{ el: 'a', text: 'target' }, 'a#target']) {
    test(`mark ${kind} text in a later row by ${JSON.stringify(target)}`, () => {
      const { state, outcomes } = run([{ beats: [{ do: [{ op: 'write', el: { id: 'a', ...content } }, { op: 'mark', target, as: 'box', id: 'mark' }] }] }])
      assert.equal(outcomes[0]!.rejection, undefined)
      const live = state.scenes[0]!.live
      const el = live.get('a')!
      const [x, y, w, h] = el.model.parts[part]!
      const [mx, my] = center(live.get('mark')!.box)
      assert.ok(mx >= x + el.box[0] && mx <= x + w + el.box[0] && my >= y + el.box[1] && my <= y + h + el.box[1])
    })
  }
}

const axes = { id: 'axes', axes: { x: { range: [0, 30], step: 5, label: 'x (m)' }, y: { range: [0, 10], label: 'y (m)' } }, pos: [100, 100], anchor: 'topLeft', w: 1000, h: 600 }
test('axis units clear final ticks and count towards smallest text', () => {
  const { state } = run([{ beats: [{ do: [{ op: 'draw', el: axes }] }] }])
  const scene = state.scenes[0]!
  const labels = new Map(scene.live.get('axes')!.model.inks.flatMap(i => i.t === 'glyphs' ? [[i.run.glyphs.map(g => g.ch).join(''), inkBounds([i])!] as const] : []))
  assert.equal(overlapRatio(labels.get('30')!, labels.get('x (m)')!), 0)
  assert.equal(inspect(timeScene(sceneModel(scene))).moments[0]!.smallestText, 24)
})

test('plot labels avoid the end tick and keep their side during a parameter tween', () => {
  const { state } = run([{ scene: { title: 'Plot', params: { k: 0 } }, beats: [{ do: [
    { op: 'draw', el: axes }, { op: 'draw', el: { id: 'curve', plot: 'k', frame: 'axes', label: 'curve', dir: 'sw' } },
  ] }, { do: [{ op: 'set', param: 'k', value: 1 }] }] }])
  const scene = state.scenes[0]!
  const axis = scene.live.get('axes')!
  const plot = scene.live.get('curve')!
  const label = plot.model.inks.find(i => i.t === 'glyphs')!
  const [x, y, w, h] = inkBounds([label])!
  for (const i of axis.model.inks) if (i.t === 'glyphs') {
    assert.equal(overlapRatio([x + plot.box[0] - axis.box[0], y + plot.box[1] - axis.box[1], w, h], inkBounds([i])!), 0)
  }
  const next = plot.model.rebuild!({ k: 0.1 })
  const [nx] = inkBounds([next.inks.find(i => i.t === 'glyphs')!])!
  assert.ok(Math.abs(x + plot.box[0] - nx - next.box[0]) < 1)
})

const moving: BoardLectureArgs = { scene: { title: 'Point', params: { k: 720 } }, beats: [
  { do: [
    { op: 'draw', el: { id: 'frame', axes: { hidden: true, x: { range: [100, 1100] }, y: { range: [0, 600] } }, pos: [100, 100], anchor: 'topLeft', w: 1000, h: 600 } },
    { op: 'draw', el: { id: 'movingPoint', geo: { point: ['k', 300] }, frame: 'frame' } },
  ] },
  { do: [{ op: 'set', param: 'k', value: 240 }] },
  { do: [{ op: 'write', el: { id: 'after', text: 'now clear', pos: [720, 400], anchor: 'center' } }] },
] }

test('inspection names the solved point and reports no collision at its former location', () => {
  const { state } = run([moving])
  const timed = timeScene(sceneModel(state.scenes[0]!))
  const report = inspect(timed)
  assert.match(report.text, /point \(240, 300\)/u)
  assert.equal(report.moments[0]!.overlaps, 0)
  const item = frameAt(timed, timed.duration).items.find(i => i.key === 'movingPoint:0')!
  assert.equal(center(item.box)[0], 240)
})

test('inspection lists every element and names the moments it did not inspect', () => {
  const writes = Array.from({ length: 50 }, (_, i) => ({ op: 'write', el: { id: `t${i}`, text: `第${i}条`, pos: [40 + (i % 10) * 150, 60 + Math.floor(i / 10) * 120], anchor: 'topLeft' } }))
  const beats = Array.from({ length: 5 }, (_, i) => ({ do: writes.slice(i * 10, i * 10 + 10) }))
  const { state, outcomes } = run([{ beats } as unknown as BoardLectureArgs])
  assert.equal(outcomes[0]!.rejection, undefined, JSON.stringify(outcomes[0]!.rejection))
  const report = inspect(timeScene(sceneModel(state.scenes[0]!)), ['end', 'b1', 'b1:start', 'b2:start', 'b2'])
  for (let i = 0; i < 50; i++) assert.match(report.text, new RegExp(`\\bt${i}\\s+text.*"第${i}条"`, 'u'))
  assert.doesNotMatch(report.text, /more$/mu)
  assert.match(report.text, /^Not inspected: b2\. Ask for them in another board_inspect call\.$/mu)
})

test('a long id is separated from its kind and cell', () => {
  const { state } = run([moving])
  assert.match(inspect(timeScene(sceneModel(state.scenes[0]!))).text, /movingPoint\s+geo\s+/u)
})

test('the renderer quotes the current point rather than its creation position', () => {
  let text = ''
  const host = new RenderHost({ math, post: m => { if (m.type === 'described') text = m.text }, requestFrame: () => 0, cancelFrame() {}, now: () => 0 })
  host.handle({ type: 'calls', calls: [{ callId: 'c', args: moving, meta: run([moving]).outcomes[0]!.meta }] })
  host.handle({ type: 'describe', t: host.timed()[0]!.duration, id: 1 })
  assert.match(text, /point \(240, 300\)/u)
  assert.doesNotMatch(text, /720/u)
})

test('dropping a live call does not discard another one in the renderer', () => {
  const host = new RenderHost({ math, post() {}, requestFrame: () => 0, cancelFrame() {}, now: () => 0 })
  const spec = { say: 'Ready.' }
  const resolved = run([{ beats: [spec] }]).outcomes[0]!.meta.beats[0]!
  host.handle({ type: 'live', beat: { callId: 'first', spec, resolved } })
  assert.equal(host.state.scenes[0]?.beats.length, 1)
  host.handle({ type: 'live', beat: { callId: 'second', scene: { title: 'Keep' }, spec, resolved } })
  host.handle({ type: 'abort', callId: 'first' })
  assert.equal(host.state.scenes.length, 1)
  assert.equal(host.state.scenes[0]!.spec.title, 'Keep')
})

test('the tool never advertises unresolved image references', () => {
  assert.doesNotMatch(JSON.stringify(boardLectureParameters()), /\bimage\b/u)
})

test('the label of a moving plot keeps the chosen west side', () => {
  const { state } = run([{ scene: { title: 'Plot', params: { k: 2 } }, beats: [{ do: [
    { op: 'draw', el: axes }, { op: 'draw', el: { id: 'curve', plot: 'k', frame: 'axes', label: 'curve', dir: 'w' } },
  ] }] }])
  const plot = state.scenes[0]!.live.get('curve')!
  const next = plot.model.rebuild!({ k: 3 })
  const x = (inks: typeof next.inks) => inkBounds([inks.find(i => i.t === 'glyphs')!])![0]
  assert.ok(Math.abs(x(plot.model.inks) + plot.box[0] - x(next.inks) - next.box[0]) < 1)
})

test('the projectile ends at the new landing point, not the original 20 m', () => {
  const { state } = run(LECTURES['projectile']!)
  const timed = timeScene(sceneModel(state.scenes[0]!))
  const map = state.scenes[0]!.live.get('ax')!.model.frameMap!
  const ball = frameAt(timed, timed.duration).items.find(i => i.key === 'ball:0')!
  const [bx, by] = center(ball.box)
  const x = (bx - map.area[0]) / map.area[2] * map.x1
  assert.ok(Math.abs(x - 15 * Math.sqrt(20 / 4.9)) < 0.01, String(x))
  assert.ok(Math.abs(by - map.area[1] - map.area[3]) < 0.01)
})

test('two equal-width table columns share the available width', () => {
  const { state } = run([{ beats: [{ do: [{ op: 'write', el: { id: 'table', table: [['a'.repeat(35), 'a'.repeat(35)]], w: 400 } }] }] }])
  assert.ok(state.scenes[0]!.live.get('table')!.box[2] <= 401)
})

test('style mistakes warn but missing positions, geometry and invalid answers are not guessed', () => {
  const attempt = (action: object) => run([{ beats: [{ do: [action] }] }]).outcomes[0]!
  const line = attempt({ op: 'draw', shape: 'line', from: [1, 2], to: [2, 2], stroke: 'dash' })
  assert.equal(line.accepted, 1)
  assert.ok(line.state.scenes[0]!.beats[0]!.spec.do?.[0]?.el?.dash)
  const typo = attempt({ op: 'write', text: 'word', cellor: 'yellow', size: 'huge', emphasis: true })
  assert.equal(typo.accepted, 1)
  assert.match(typo.warnings.join(' '), /cellor.*color/u)
  assert.match(typo.warnings.join(' '), /size/u)
  assert.equal(typo.state.scenes[0]!.beats[0]!.spec.do?.[0]?.el?.color, undefined)
  assert.match(attempt({ op: 'draw', shape: 'dot', poits: [[1, 2]] }).rejection!.message, /points/u)
  assert.equal(attempt({ op: 'write', text: 'word', cels: 'A2' }).accepted, 0)
  assert.equal(run([{ beats: [{ then: { check: { ask: '?', choices: ['a', 'b'], answer: 2 } } }] }]).outcomes[0]!.accepted, 0)
})

test('a key one level off or beside the narration costs nothing', () => {
  // Keys real models wrote one level off or beside the narration; each cost all later beats before.
  const beat = (value: object) => run([{ beats: [{ say: 'One [[1]]two.', ...value } as never, { say: 'Next.' }] }]).outcomes[0]!
  const cue = beat({ at: 1, do: [{ op: 'write', el: { id: 'a', text: 'a' } }, { op: 'write', el: { id: 'b', text: 'b' } }] })
  assert.equal(cue.accepted, 2)
  assert.deepEqual(cue.state.scenes[0]!.beats[0]!.spec.do?.map(action => action.at), [1, undefined])
  const then = beat({ do: [{ op: 'write', el: { text: 'a' } }, { op: 'write', el: { text: 'b' }, then: 'wait' }] })
  assert.equal(then.accepted, 2); assert.equal(then.state.scenes[0]!.beats[0]!.then, 'wait')
  const stray = beat({ why: 'because', name: 'x' })
  assert.equal(stray.accepted, 2); assert.match(stray.warnings.join(' '), /ignored beat key why, name/u)
  assert.equal(beat({ actions: [{ op: 'write', el: { text: 'a' } }] }).accepted, 0, 'a list may be the drawing itself')
  assert.equal(run([{ beats: [{ text: 'the narration under another name' } as never] }]).outcomes[0]!.accepted, 0)
  const loose = beat({ do: [{ op: 'write', el: { id: 'a', text: 'a', cells: 'B2' } }, { op: 'write', el: { id: 'b', text: 'b', near: 'a', dir: 'right' } }, { op: 'arrow', from: 'a', to: 'b', bend: -3 }] })
  assert.equal(loose.rejection, undefined)
  assert.equal(loose.state.scenes[0]!.beats[0]!.spec.do?.[2]?.bend, -1)
})

test('multiple points draw all dots; fixed arity shapes never silently drop extra points', () => {
  const points = [[280, 600], [530, 600], [780, 600], [1030, 600], [1280, 600]]
  const draw = (shape: string) => run([{ beats: [{ do: [{ op: 'draw', el: { id: 'samples', shape, points, r: 10 } }] }] }]).outcomes[0]!
  for (const shape of ['dot', 'line', 'arrow', 'doubleArrow', 'polygon', 'polyline']) {
    const el = draw(shape).state.scenes[0]!.live.get('samples')!
    assert.ok(el.box[2] >= 1000, shape)
    if (shape === 'dot') assert.equal(el.model.inks.flatMap(i => i.t === 'fill' ? i.d.match(/M/gu) ?? [] : []).length, 5)
  }
  for (const shape of ['brace', 'rect', 'circle', 'ellipse', 'path']) assert.match(draw(shape).rejection!.message, /points/u)
})

test('typeset inline TeX in axes, shape, mark, and moving plot labels', () => {
  const { state, outcomes } = run([{ scene: { title: 'Math', params: { k: 2 } }, beats: [{ do: [
    { op: 'draw', el: { ...axes, axes: { ...axes.axes, x: { range: [0, 30], label: '$T_s$' } } } },
    { op: 'draw', el: { id: 'segment', shape: 'line', points: [[20, 300], [220, 300]], label: 'a $T_s$' } },
    { op: 'mark', id: 'm', target: 'segment', label: '$f_s$' },
    { op: 'draw', el: { id: 'curve', frame: 'axes', plot: 'k', label: '$f_s$' } },
    { op: 'set', param: 'k', value: 3 },
  ] }] }])
  assert.equal(outcomes[0]!.accepted, 1)
  for (const { model } of state.scenes[0]!.live.values()) {
    assert.ok(model.inks.some(i => i.t === 'glyphs' && i.run.font === 'math' && i.run.glyphs.some(g => g.d)), model.id)
    assert.ok(!model.inks.some(i => i.t === 'glyphs' && i.run.glyphs.some(g => g.ch === '$')))
  }
})

test('the worker returns glyph geometry for inline cards and falls back on malformed TeX', () => {
  const messages: FromHost[] = []
  const host = new RenderHost({ math, post: message => { messages.push(message) }, requestFrame: () => 0, cancelFrame() {}, now: () => 0 })
  host.handle({ type: 'formula', tex: 'f_s=1/T_s', id: 1 })
  host.handle({ type: 'formula', tex: '\\frac{1}{', id: 2 })
  const first = messages[0]
  assert.ok(first?.type === 'formula' && first.layout?.glyphs.some(g => g.d))
  assert.deepEqual(messages[1], { type: 'formula', id: 2, layout: null })
})

test('a move after a tween overrides the solved location, not the solved ink', () => {
  const { state } = run([{ ...moving, beats: [...moving.beats.slice(0, 2), { do: [{ op: 'move', target: 'movingPoint', place: { pos: [850, 500], anchor: 'center' } }] }] }])
  const timed = timeScene(sceneModel(state.scenes[0]!))
  const point = frameAt(timed, timed.duration).items.find(item => item.key === 'movingPoint:0')!
  assert.deepEqual(center(point.box), [850, 500])
  assert.ok(point.inks?.length)
})

test('an automatic angle value tracks the solved angle', () => {
  const point = (id: string, x: number | string, y: number) => ({ op: 'draw', el: { id, frame: 'frame', geo: { point: [x, y] } } })
  const { state } = run([{ ...moving, beats: [{ do: [moving.beats[0]!.do![0], point('A', 900, 300), point('B', 720, 300), point('C', 'k', 500),
    { op: 'draw', el: { id: 'angle', frame: 'frame', geo: { angle: ['A', 'B', 'C'], value: true } } }] }, moving.beats[1]] }])
  const timed = timeScene(sceneModel(state.scenes[0]!))
  const angle = frameAt(timed, timed.duration).items.find(item => item.key === 'angle:0')!
  assert.equal(angle.inks!.flatMap(i => i.t === 'glyphs' ? i.run.glyphs.map(g => g.ch) : []).join(''), '157°')
})

test('an invalid old answer loses grading, not the question or subsequent beats', () => {
  const check = { ask: 'Question?', choices: ['A', 'B'], answer: 1 }
  const args = { beats: [{ say: 'First' }, { say: 'Question?', then: { check } }, { say: 'Last' }] }
  const meta = run([args]).outcomes[0]!.meta
  check.answer = 2
  const replay = acceptCall(EMPTY_LECTURE, args, { math }, { ...meta, engine: 'lecture-engine@0.1.0' })
  assert.equal(replay.accepted, 3)
  assert.deepEqual(replay.state.scenes[0]!.beats[1]!.then, { check: { ask: 'Question?', choices: ['A', 'B'] } })
  assert.equal(run([args]).outcomes[0]!.accepted, 1)
})
