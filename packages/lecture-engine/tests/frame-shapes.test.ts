/** Shapes in axes: every [x, y], r and d of an element with "frame" is in the axes' units, cut at the axes like plots. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE } from '../src/engine/state.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import type { LiveElement } from '../src/engine/state.ts'
import type { FrameMap } from '../src/engine/model.ts'
import type { LectureCallMeta, Rect, Vec2 } from '../src/protocol/types.ts'
import { frameScale, frameToBoard, inkBounds } from '../src/engine/build-graphics.ts'
import { parsePath } from '../src/util/path.ts'
import { options, run } from './helpers.ts'

const axes = { op: 'draw', id: 'f', axes: { x: { range: [0, 3] }, y: { range: [0, 6] } }, pos: [100, 100], w: 900, h: 700 }
const lecture = (actions: readonly object[]) => ({ scene: { title: 'Frames', layout: 'full' }, beats: [{ do: [axes, ...actions] }] })

function made(actions: readonly object[]) {
  const { state, outcomes } = run([lecture(actions)])
  const outcome = outcomes[0]!
  assert.equal(outcome.accepted, 1, outcome.rejection?.message)
  const live = state.scenes[0]!.live
  return { live, outcome, map: live.get('f')!.model.frameMap!, el: (id: string) => live.get(id)! }
}

/** Board bounds of an element's ink. */
function bounds(el: LiveElement, which: 'stroke' | 'fill' | 'glyphs' | 'all' = 'all'): Rect {
  const b = inkBounds(el.model.inks.filter(i => which === 'all' || i.t === which))!
  return [b[0] + el.box[0], b[1] + el.box[1], b[2], b[3]]
}

/** Board end points of the segments of an element's first stroke. */
function strokePoints(el: LiveElement): Vec2[] {
  const ink = el.model.inks.find(i => i.t === 'stroke')
  assert.ok(ink?.t === 'stroke')
  return parsePath(ink.d).flatMap(s => s[0] === 'Z' ? [] : [[s[s.length - 2] as number + el.box[0], s[s.length - 1] as number + el.box[1]] as Vec2])
}

const near = (a: Vec2 | undefined, b: Vec2, what: string, tolerance = 0.6) => {
  assert.ok(a !== undefined && Math.abs(a[0] - b[0]) < tolerance && Math.abs(a[1] - b[1]) < tolerance, `${what}: ${a} ≠ ${b}`)
}
const centre = (r: Rect): Vec2 => [r[0] + r[2] / 2, r[1] + r[3] / 2]

test('a line from and to [x, y] with a frame runs exactly between those points of the axes', () => {
  // The epsilon lesson: an error band and dashed guides, which were drawn as a speck in the top left corner.
  const { map, el } = made([
    { op: 'draw', id: 'band', shape: 'line', from: [0, 4.5], to: [3, 4.5], frame: 'f', color: 'pink' },
    { op: 'draw', id: 'guide', shape: 'line', from: { el: 'f', xy: [2, 0] }, to: [2, 4], frame: 'f', dash: true },
    { op: 'draw', id: 'tip', shape: 'arrow', from: [1, 1], to: [2, 2], frame: 'f' },
  ])
  const band = strokePoints(el('band'))
  near(band[0], frameToBoard(map, [0, 4.5]), 'band start')
  near(band.at(-1), frameToBoard(map, [3, 4.5]), 'band end')
  const guide = strokePoints(el('guide'))
  near(guide[0], frameToBoard(map, [2, 0]), 'guide start')
  near(guide.at(-1), frameToBoard(map, [2, 4]), 'guide end')
  near(strokePoints(el('tip')).at(-1), frameToBoard(map, [2, 2]), 'arrow tip')
  assert.equal(el('band').model.frame, 'f')
  assert.ok(Math.abs(el('band').box[2] - map.area[2]) < 12, 'the box follows the band')
})

test('points, pos, r, d and near are in axes units for every shape and for text', () => {
  const { map, el } = made([
    { op: 'draw', id: 'poly', shape: 'polyline', points: [[0.5, 1], [1, 2], [1.5, 1]], frame: 'f' },
    { op: 'draw', id: 'tri', shape: 'polygon', points: [[0.5, 3], [1, 4], [1.5, 3]], frame: 'f', fill: 'blue' },
    { op: 'draw', id: 'box', shape: 'rect', points: [[2, 1], [2.5, 2]], frame: 'f' },
    { op: 'draw', id: 'ring', shape: 'circle', points: [[2, 4]], r: 0.5, frame: 'f' },
    { op: 'draw', id: 'disc', shape: 'circle', pos: [1, 5], r: 0.25, frame: 'f' },
    { op: 'draw', id: 'oval', shape: 'ellipse', points: [[2, 5], [3, 5.5]], frame: 'f' },
    { op: 'draw', id: 'spot', shape: 'dot', pos: [0.5, 0.5], frame: 'f' },
    { op: 'draw', id: 'curve', shape: 'path', d: 'M0 0 Q1.5 6 3 0', frame: 'f' },
    { op: 'draw', id: 'span', shape: 'brace', points: [[1, 0.5], [2, 0.5]], frame: 'f' },
    { op: 'write', id: 'note', text: 'ε 带', pos: [2.5, 4.5], frame: 'f' },
    { op: 'write', id: 'tag', text: 'L', near: [1, 2], frame: 'f' },
  ])
  const [sx, sy] = frameScale(map)
  near(strokePoints(el('poly'))[1], frameToBoard(map, [1, 2]), 'polyline vertex')
  near(strokePoints(el('tri'))[1], frameToBoard(map, [1, 4]), 'polygon vertex')
  const box = bounds(el('box'))
  near([box[0], box[1]], frameToBoard(map, [2, 2]), 'rect corner', 5)
  // r is in axes units: on these unequal axes the circle is the ellipse the axes make of it, as a geo circle is.
  const [cx, cy] = frameToBoard(map, [2, 4])
  for (const [x, y] of strokePoints(el('ring'))) {
    const k = ((x - cx) / (0.5 * sx)) ** 2 + ((y - cy) / (0.5 * sy)) ** 2
    assert.ok(Math.abs(k - 1) < 0.01, `(${x}, ${y}) is on the circle of radius 0.5 around (2, 4): ${k}`)
  }
  assert.ok(sx / sy > 2, 'the axes have unequal scales')
  near(centre(bounds(el('disc'))), frameToBoard(map, [1, 5]), 'circle at pos')
  near(centre(bounds(el('oval'))), frameToBoard(map, [2.5, 5.25]), 'ellipse between corners', 1)
  near(centre(bounds(el('spot'))), frameToBoard(map, [0.5, 0.5]), 'dot at pos')
  const curve = strokePoints(el('curve'))
  near(curve[0], frameToBoard(map, [0, 0]), 'path start')
  near(curve.at(-1), frameToBoard(map, [3, 0]), 'path end')
  near(strokePoints(el('span'))[0], frameToBoard(map, [1, 0.5]), 'brace end', 1)
  near([el('note').box[0], el('note').box[1]], frameToBoard(map, [2.5, 4.5]), 'text at pos')
  assert.equal(el('note').model.frame, 'f', 'text placed in the axes goes with them')
  const tag = el('tag').box
  const [px, py] = frameToBoard(map, [1, 2])
  assert.ok(Math.abs(tag[0] - px) < 80 && Math.abs(tag[1] - py) < 80, `label beside the point: ${tag}`)
})

test('what reaches beyond the axes is cut off at them, as a plot is', () => {
  const { map, el } = made([
    { op: 'draw', id: 'long', shape: 'line', from: [-1, 3], to: [4, 3], frame: 'f' },
    { op: 'draw', id: 'big', shape: 'polygon', points: [[2, 5], [4, 5], [4, 7], [2, 7]], frame: 'f', fill: 'yellow' },
  ])
  const long = strokePoints(el('long'))
  near(long[0], frameToBoard(map, [0, 3]), 'cut at x = 0', 1)
  near(long.at(-1), frameToBoard(map, [3, 3]), 'cut at x = 3', 1)
  const [ax, ay, aw, ah] = map.area
  for (const which of ['stroke', 'fill'] as const) {
    const b = bounds(el('big'), which)
    assert.ok(b[0] >= ax - 4 && b[1] >= ay - 4 && b[0] + b[2] <= ax + aw + 4 && b[1] + b[3] <= ay + ah + 4, `${which} inside the axes: ${b}`)
  }
})

test('a shape wholly outside its axes is refused with what to write; a stored lecture keeps it', () => {
  const outside = lecture([{ op: 'draw', id: 'band', shape: 'line', from: [400, 300], to: [700, 300], frame: 'f' }])
  const refused = acceptCall(EMPTY_LECTURE, outside, options)
  assert.equal(refused.accepted, 0)
  assert.match(refused.rejection?.message ?? '', /band lies outside axes "f" \(x 0\.\.3, y 0\.\.6\); with "frame" its points are in the axes' units/u)
  // Pinned by an engine that read these as board units: the replay is not lost.
  const board = acceptCall(EMPTY_LECTURE, lecture([{ op: 'draw', id: 'band', shape: 'line', from: [400, 300], to: [700, 300] }]), options)
  const replay = acceptCall(EMPTY_LECTURE, outside, options, board.meta as LectureCallMeta)
  assert.equal(replay.accepted, 1, replay.rejection?.message)
  assert.ok(replay.warnings.some(w => w.includes('band lies outside axes "f"')), replay.warnings.join('; '))
})

test('a stored lecture whose engine ignored the frame shows the shape at its place in the axes', () => {
  const args = lecture([{ op: 'draw', id: 'band', shape: 'line', from: [0, 4.5], to: [3, 4.5], frame: 'f' }, { op: 'mark', target: 'band', as: 'box' }])
  const fresh = acceptCall(EMPTY_LECTURE, args, options)
  assert.equal(fresh.accepted, 1, fresh.rejection?.message)
  const meta = fresh.meta as LectureCallMeta
  // What lecture-engine 0.3 pinned: the line as a speck in the top left corner.
  const old: LectureCallMeta = { ...meta, engine: 'lecture-engine@0.3.0', beats: meta.beats.map(b => ({ ...b, boxes: { ...b.boxes, band: [-5.5, -1, 14, 11] } })) }
  // Opened as the host opens a Topic: the pin is still honored, so nothing else in the call is laid out or timed anew.
  const folded = new LectureProjection(options).apply({ callId: 'c1', args, meta: old })
  assert.equal(folded.recomputed, false)
  assert.equal(folded.outcome.accepted, 1, folded.outcome.rejection?.message)
  const live = folded.outcome.state.scenes[0]!.live
  const band = live.get('band')!
  assert.deepEqual(band.box, meta.beats[0]!.boxes['band'])
  near(strokePoints(band)[0], frameToBoard(live.get('f')!.model.frameMap as FrameMap, [0, 4.5]), 'drawn in the axes')
  const mark = [...live.values()].find(e => e.model.kind === 'mark')!
  assert.ok(Math.abs(mark.box[1] - band.box[1]) < 20, `the box mark is drawn around the band: ${mark.box}`)
})

test('keys that do nothing say what to write instead', () => {
  const { outcome } = made([
    { op: 'write', id: 'cap', text: 'ε band', cells: 'L1:P1', frame: 'f' },
    { op: 'draw', id: 'win', shape: 'line', from: [1.8, 0.1], to: [2.2, 0.1], frame: 'f', size: 'l' },
    { op: 'write', id: 'named', text: 'x', label: 'y', cells: 'L2:P2' },
    { op: 'draw', id: 'c', plot: 'x^2', frame: 'f', fill: 'yellow' },
  ])
  const all = outcome.warnings.join('\n')
  assert.match(all, /cap: "frame" places only pos and \[x, y\] points; give "pos": \[x, y\] in the units of axes "f", or drop frame/u)
  // A size the line has no use for passes silently: nothing the model asked for is missing.
  assert.doesNotMatch(all, /win:/u)
  assert.match(all, /named: label is drawn by shapes, plots and geo only/u)
  assert.match(all, /c: a plot is not filled/u)
  const wrong = acceptCall(EMPTY_LECTURE, lecture([{ op: 'write', id: 'cap', text: 'ε', pos: [1, 1], frame: 'nope' }]), options)
  assert.match(wrong.rejection?.message ?? '', /"nope" is not on the board/u)
})

test('a line or arrow given only a place runs across it, and a polygon needs points', () => {
  const { el } = made([{ op: 'draw', id: 'rule', shape: 'arrow', cells: 'L8:P8' }])
  const strokes = el('rule').model.inks.filter(i => i.t === 'stroke')
  assert.equal(strokes.length, 2, 'shaft and head')
  assert.ok(bounds(el('rule'), 'stroke')[2] > 200)
  const polygon = acceptCall(EMPTY_LECTURE, lecture([{ op: 'draw', id: 'p', shape: 'polygon', cells: 'L8:P8' }]), options)
  assert.match(polygon.rejection?.message ?? '', /shape "polygon" needs points/u)
})

test('a highlight on a formula covers its fractions', () => {
  const { el, live } = made([{ op: 'write', id: 'q', math: 'P=\\frac{N-1}{N}', cells: 'L3:P4' }, { op: 'mark', id: 'hl', target: 'q', as: 'highlight' }])
  const formula = el('q').box
  const band = bounds(live.get('hl')!, 'fill')
  assert.ok(band[1] < formula[1] && band[1] + band[3] > formula[1] + formula[3], `${band} covers ${formula}`)
})
