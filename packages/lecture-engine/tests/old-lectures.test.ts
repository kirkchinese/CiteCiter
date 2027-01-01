/**
 * Lectures made by engines before 0.4, which ignored `frame` for connector points, path data, a radius and a position:
 * each element is read the way its numbers make sense, no beat is lost, no time changes, and the engine that made a
 * call stays in its meta through every replay.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { startScene } from '../src/engine/accept.ts'
import { EMPTY_LECTURE, type LiveElement } from '../src/engine/state.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { frameScale, frameToBoard, inkBounds } from '../src/engine/build-graphics.ts'
import { fromLectureDocument, toLectureDocument } from '../src/projection/document.ts'
import type { LectureCallMeta, Rect, SceneSpec } from '../src/protocol/types.ts'
import { beatFrames, options } from './helpers.ts'

const OLD = 'lecture-engine@0.2.0'
const axes = { op: 'draw', id: 'f', axes: { x: { range: [0, 3] }, y: { range: [0, 6] } }, pos: [100, 100], w: 900, h: 700 }
const call = (el: object, more: object[] = []) => ({ scene: { title: 'Old', layout: 'full' }, beats: [{ do: [axes] }, { do: [el] }, ...more, { say: 'last' }] })
const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (k, v) => k === 'frame' ? undefined : v))

/**
 * Replay a call the way an old Topic opens: its meta is what alpha.5 pinned, here the boxes of the same call without
 * `frame`, which those engines ignored for these elements, laid out in a scene of that era (its margin and regions).
 */
function replayOld(args: { readonly scene: object; readonly beats: readonly object[] }) {
  const first = acceptCall(startScene(EMPTY_LECTURE, args.scene as SceneSpec, OLD), { beats: strip(args.beats) }, options)
  assert.equal(first.accepted, args.beats.length, `the old engine accepted it: ${first.rejection?.message}`)
  const meta: LectureCallMeta = JSON.parse(JSON.stringify({ ...first.meta, engine: OLD, newScene: true })) as LectureCallMeta
  const old = first.state.scenes[0]!.live.get('a')
  const folded = new LectureProjection(options).apply({ callId: 'c', args, meta })
  return { meta, old, folded, a: folded.outcome.state.scenes[0]!.live.get('a'), live: folded.outcome.state.scenes[0]!.live }
}

const inkBox = (el: LiveElement): Rect => { const b = inkBounds(el.model.inks)!; return [b[0] + el.box[0], b[1] + el.box[1], b[2], b[3]] }
const round = (r: Rect) => r.map(v => Math.round(v * 10) / 10)

test('board coordinates beside a frame keep the old place, size and radius, and every beat', () => {
  for (const el of [
    { op: 'write', id: 'a', text: 'note', frame: 'f', pos: [400, 300] },
    { op: 'draw', id: 'a', shape: 'circle', frame: 'f', pos: [400, 300], r: 20 },
    { op: 'draw', id: 'a', shape: 'circle', frame: 'wrong', pos: [1, 1], r: 6 },
    { op: 'draw', id: 'a', shape: 'line', frame: 'f', from: [2, 1], to: [500, 300] },
    { op: 'draw', id: 'a', shape: 'path', frame: 'f', d: 'M1 1 L400 300' },
    { op: 'write', id: 'a', text: 'note', frame: 'f', pos: [300, 1] },
  ]) {
    const { meta, old, folded, a } = replayOld(call(el))
    assert.equal(folded.recomputed, false, JSON.stringify(el))
    assert.equal(folded.outcome.accepted, 3, `${JSON.stringify(el)}: ${folded.outcome.rejection?.message}`)
    assert.deepEqual(folded.outcome.meta.beats.map(b => b.ms), meta.beats.map(b => b.ms))
    assert.deepEqual(a!.box, old!.box, JSON.stringify(el))
    assert.deepEqual(round(inkBox(a!)), round(inkBox(old!)), JSON.stringify(el))
  }
})

test('axes coordinates an old engine drew as a speck in the corner are drawn in the axes', () => {
  for (const el of [
    { op: 'draw', id: 'a', shape: 'circle', frame: 'f', pos: [2, 4], r: 0.5 },
    { op: 'draw', id: 'a', shape: 'line', frame: 'f', from: [0, 4.5], to: [3, 4.5] },
    { op: 'draw', id: 'a', shape: 'line', frame: 'f', from: { rect: [-4, 0.5, 8, 8] }, to: { rect: [-1, 0.5, 8, 8] } },
    { op: 'write', id: 'a', text: 'n', frame: 'f', pos: [1, 5] },
  ]) {
    const { meta, folded, a, live } = replayOld(call(el))
    assert.equal(folded.recomputed, false, JSON.stringify(el))
    assert.equal(folded.outcome.accepted, 3)
    assert.deepEqual(folded.outcome.meta.beats.map(b => b.ms), meta.beats.map(b => b.ms))
    const map = live.get('f')!.model.frameMap!
    const ink = inkBox(a!)
    const at = 'pos' in el ? el.pos as [number, number] : 'rect' in (el.from as object) ? [0, 4.5] as [number, number] : el.from as [number, number]
    const p = frameToBoard(map, at)
    if ('r' in el) {
      // r in axes units: half a unit of x and of y, with the stroke around it.
      const [sx, sy] = frameScale(map)
      assert.ok(Math.abs(ink[0] + ink[2] / 2 - p[0]) < 3 && Math.abs(ink[1] + ink[3] / 2 - p[1]) < 3, `${ink} around ${p}`)
      assert.ok(Math.abs(ink[2] - sx - 5) < 3 && Math.abs(ink[3] - sy - 5) < 3, `${ink} for ${sx}, ${sy}`)
    } else if (el.op === 'draw') assert.ok(Math.abs(ink[0] - p[0]) < 4 && Math.abs(ink[1] + ink[3] / 2 - p[1]) < 4, `${ink} from ${p}`)
    else assert.ok(Math.abs(a!.box[0] - p[0]) < 1 && Math.abs(a!.box[1] - p[1]) < 1, `${a!.box} at ${p}`)
  }
})

test('a frame erased before an old element names it is ignored, as its engine did', () => {
  const el = { op: 'write', id: 'a', text: 'note', frame: 'f', pos: [1, 2] }
  const { folded, a, old } = replayOld({ scene: { title: 'Old', layout: 'full' }, beats: [{ do: [axes] }, { do: [{ op: 'erase', targets: ['f'] }] }, { do: [el] }, { say: 'last' }] })
  assert.equal(folded.recomputed, false)
  assert.equal(folded.outcome.accepted, 4, folded.outcome.rejection?.message)
  assert.deepEqual(a?.box, old?.box)
})

test('the engine that made a call stays in its meta through any number of replays and exports', () => {
  const args = { scene: { title: 'T', layout: 'full', regions: [{ id: 'ttl', cells: 'A1:H1' }] }, beats: [
    { do: [{ op: 'write', id: 'tbl', table: [['**12345**', '**67890**']], header: true, cells: 'A4:D8', size: 'l' }] },
    { do: [{ op: 'write', id: 'x', text: '旧的 **2310.1** 元', in: 'ttl' }] },
    { do: [{ op: 'draw', id: 'b', shape: 'circle', frame: 'f', pos: [400, 300], r: 20 }, axes] },
  ] }
  const made = acceptCall(EMPTY_LECTURE, strip(args), options, { ...acceptCall(EMPTY_LECTURE, strip(args), options).meta, engine: OLD })
  let meta = JSON.parse(JSON.stringify({ ...made.meta, engine: OLD })) as LectureCallMeta
  const passes: { frames: Map<string, string>; ms: number[] }[] = []
  for (let pass = 0; pass < 3; pass += 1) {
    const folded = new LectureProjection(options).apply({ callId: 'c', args, meta })
    assert.equal(folded.recomputed, false, `pass ${pass}`)
    assert.equal(folded.outcome.meta.engine, OLD, `pass ${pass}`)
    passes.push({ frames: beatFrames(folded.outcome.state), ms: folded.outcome.meta.beats.map(b => b.ms) })
    meta = JSON.parse(JSON.stringify(folded.outcome.meta)) as LectureCallMeta
    const doc = JSON.parse(JSON.stringify(toLectureDocument(folded.outcome.state, 'T'))) as ReturnType<typeof toLectureDocument>
    assert.equal(doc.scenes[0]!.engine, OLD)
    assert.deepEqual(beatFrames(fromLectureDocument(doc, options)), passes[pass]!.frames, `document after pass ${pass}`)
  }
  for (const later of passes.slice(1)) {
    assert.deepEqual(later.ms, passes[0]!.ms)
    assert.deepEqual(later.frames, passes[0]!.frames)
  }
  // The old scene keeps its geometry: the region has no margin, as its engine laid it out.
  assert.deepEqual(made.state.scenes[0]!.regions.get('ttl')!.rect, [8, 8, 784, 84])
})

test('an old element read anew keeps its old life: the erase of its axes or of a region takes what it took then', () => {
  const own = { op: 'draw', id: 'f', axes: { x: { range: [0, 3] }, y: { range: [0, 6] } }, pos: [300, 300], w: 700, h: 400 }
  for (const args of [
    { scene: { title: 'Old', layout: 'full' }, beats: [{ do: [axes, { op: 'write', id: 't', text: 'v', frame: 'f', pos: [1, 1] }, { op: 'erase', targets: ['f'] }, { op: 'mark', target: 't', as: 'box' }] }, { say: 'last' }] },
    { scene: { title: 'Old', layout: 'full', regions: [{ id: 'left', cells: 'A1:B2' }] }, beats: [{ do: [own, { op: 'write', id: 'a', text: 'A', frame: 'f', pos: [1, 1] }, { op: 'erase', targets: 'region:left' }, { op: 'write', id: 'a', text: 'B' }] }] },
  ]) {
    const { meta, folded } = replayOld(args)
    assert.equal(folded.recomputed, false, JSON.stringify(args.beats[0]))
    assert.equal(folded.outcome.accepted, meta.accepted, folded.outcome.rejection?.message)
    assert.deepEqual(folded.outcome.meta.beats.map(b => b.ms), meta.beats.map(b => b.ms))
  }
})

test('an old scene keeps its maker when a later call replaces its first beat, also through an export', () => {
  const first = { scene: { title: 'Old', layout: 'full' }, beats: [{ do: [{ op: 'write', id: 'w', text: 'old' }] }] }
  const made = acceptCall(EMPTY_LECTURE, first, options)
  const oldMeta = JSON.parse(JSON.stringify({ ...made.meta, engine: OLD })) as LectureCallMeta
  const host = new LectureProjection(options)
  host.apply({ callId: 'a', args: first, meta: oldMeta })
  const second = { replaceFrom: 'b1', beats: [{ do: [axes, { op: 'write', id: 'tbl', table: [['12345']], header: true, cells: 'K4:P8', size: 'l' }, { op: 'write', id: 'n', text: 'note', frame: 'f', pos: [400, 300] }] }] }
  const live = acceptCall(host.state, second, options)
  assert.equal(live.accepted, 1, live.rejection?.message)
  host.apply({ callId: 'b', args: second, meta: JSON.parse(JSON.stringify(live.meta)) })
  const doc = JSON.parse(JSON.stringify(toLectureDocument(host.state, 'T'))) as ReturnType<typeof toLectureDocument>
  assert.equal(doc.scenes[0]!.engine, OLD)
  const restored = fromLectureDocument(doc, options)
  assert.equal(restored.scenes.length, 1)
  assert.deepEqual(beatFrames(restored), beatFrames(host.state))
})
