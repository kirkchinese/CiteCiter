/** A below chain that reaches the bottom goes on where there is room, and every view shows it where the camera went. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BeatStreamScanner } from '../src/stream/scanner.ts'
import { LiveCall, acceptCall, renderCallResult } from '../src/engine/call.ts'
import { EMPTY_LECTURE, sceneModel, type LectureState } from '../src/engine/state.ts'
import { startScene } from '../src/engine/accept.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { fromLectureDocument, toLectureDocument } from '../src/projection/document.ts'
import { RenderHost } from '../src/worker/host.ts'
import type { FromHost } from '../src/worker/protocol.ts'
import { LecturePlayer } from '../src/player/index.ts'
import type { Rect } from '../src/protocol/types.ts'
import { beatFrames, options } from './helpers.ts'

/** One call streamed through the scanner seven characters at a time, as the live tap gets it. */
function streamed(base: LectureState, args: unknown) {
  const text = JSON.stringify(args)
  const scanner = new BeatStreamScanner()
  const call = new LiveCall(base, options)
  let scene: unknown
  let replaceFrom: unknown
  let begun = false
  for (let i = 0; i < text.length; i += 7) {
    for (const event of scanner.push(text.slice(i, i + 7))) {
      if (event.type === 'scene') scene = event.value
      else if (event.type === 'replaceFrom') replaceFrom = event.value
      else if (event.type === 'beat') {
        if (!begun) { call.begin(scene, replaceFrom); begun = true }
        call.beat(event.value)
      }
    }
  }
  return call.finish()
}

const endCamera = (state: LectureState) => { const t = timeScene(sceneModel(state.scenes.at(-1)!)); return frameAt(t, t.duration).camera }
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))

/**
 * The calls in order through every path a lecture takes: the live stream, execute, the replay with its pin, the
 * projection of the log, the document and the render worker's live beats. Each must show what execute shows.
 */
function everyView(calls: readonly object[]) {
  let executed = EMPTY_LECTURE
  let live = EMPTY_LECTURE
  let pinned = EMPTY_LECTURE
  const projection = new LectureProjection(options)
  const worker = new RenderHost({ ...options, now: () => 0, post: () => {}, requestFrame: () => 0, cancelFrame: () => {} })
  const outcomes = calls.map((args, k) => {
    const outcome = acceptCall(executed, args, options)
    const stream = streamed(live, args)
    assert.deepEqual(stream.meta, outcome.meta, 'the live stream decides as execute does')
    const meta = JSON.parse(JSON.stringify(outcome.meta)) as typeof outcome.meta
    const replay = acceptCall(pinned, args, options, meta)
    assert.equal(projection.apply({ callId: `c${k}`, args: JSON.parse(JSON.stringify(args)), meta }).recomputed, false, 'the pin replays as recorded')
    const scene = outcome.state.scenes.at(-1)!
    const fresh = scene.beats.slice(scene.beats.length - outcome.accepted)
    fresh.forEach((b, i) => worker.handle({ type: 'live', beat: { spec: b.spec, resolved: b.resolved, callId: `c${k}`, ...(i === 0 && 'scene' in args ? { scene: (args as { scene: unknown }).scene } : {}), ...(i === 0 && 'replaceFrom' in args ? { replaceFrom: (args as { replaceFrom: string }).replaceFrom } : {}) } } as never))
    executed = outcome.state
    live = stream.state
    pinned = replay.state
    return outcome
  })
  const frames = beatFrames(executed)
  const doc = fromLectureDocument(JSON.parse(JSON.stringify(toLectureDocument(executed, 'T'))), options)
  for (const [name, state] of [['live', live], ['pinned', pinned], ['projected', projection.state], ['document', doc], ['worker', worker.state]] as const) {
    assert.deepEqual(beatFrames(state), frames, `${name} shows what execute shows`)
    assert.deepEqual(endCamera(state), endCamera(executed), `${name} ends where execute's camera went`)
  }
  return { state: executed, outcomes }
}

test('a chain that crosses a panel pans the camera in every view, with speech and without', () => {
  for (const say of ['A whole sentence.', '']) {
    const { state, outcomes } = everyView([{ scene: { title: 'T', layout: 'full' }, beats: [
      { do: [{ op: 'write', id: 'a', text: 'A', pos: [1440, 800] }] },
      { say, do: [{ op: 'write', id: 'b', text: 'next', below: 'a' }] },
    ] }])
    const b = state.scenes[0]!.live.get('b')!
    assert.ok(b.box[0] >= 1600 && b.box[0] < 3200, `b on panel 2: ${b.box}`)
    assert.equal(endCamera(state)[0], 1600)
    // A plain note, not a warning: nothing for the model to repair.
    const text = renderCallResult(outcomes[0]!)
    assert.match(text, /Notes: b2 b is now on panel 2\./u)
    assert.doesNotMatch(text, /Warnings/u)
  }
})

test('chains in a side region, a right column and after replaceFrom cross panels the same way in every view', () => {
  const lines = (prefix: string, n: number, first: object) => Array.from({ length: n }, (_, i) => ({ op: 'write', el: { id: `${prefix}${i}`, text: `第 ${i + 1} 行：一句话`, size: 'l', ...(i === 0 ? first : { below: `${prefix}${i - 1}` }) } }))
  const crossed = (state: LectureState) => [...state.scenes.at(-1)!.live.values()].some(el => el.box[0] >= 1600) && endCamera(state)[0] === 1600
  assert.ok(crossed(everyView([{ scene: { title: '侧栏', layout: 'title-main-side' }, beats: [{ do: lines('s', 6, { in: 'side' }) }, { do: lines('s', 12, { in: 'side' }).slice(6) }] }]).state))
  assert.ok(crossed(everyView([{ scene: { title: '右栏', layout: 'title-2col' }, beats: [{ do: lines('r', 6, { in: 'right' }) }, { do: lines('r', 12, { in: 'right' }).slice(6) }] }]).state))
  const chain = lines('c', 12, { in: 'right' })
  assert.ok(crossed(everyView([
    { scene: { title: '重做', layout: 'title-2col' }, beats: [{ id: 'p', do: chain.slice(0, 6) }, { id: 'q', do: chain.slice(6, 9) }] },
    { replaceFrom: 'q', beats: [{ id: 'q', do: chain.slice(6) }] },
  ]).state))
})

test('a chain going on on the next panel stands below what is there already', () => {
  const { state } = everyView([{ scene: { title: 'T', layout: 'full' }, beats: [
    { do: [{ op: 'write', id: 'occupied', text: '已有的下一页内容', pos: [3040, 40] }, { op: 'write', id: 'a', text: 'A', pos: [1440, 800] }] },
    { say: 'Next.', do: [{ op: 'write', id: 'b', text: 'next', below: 'a' }] },
  ] }])
  const live = state.scenes[0]!.live
  const [b, occupied] = [live.get('b')!.box, live.get('occupied')!.box]
  assert.ok(b[0] >= 1600 && b[0] < 3200, `b on panel 2: ${b}`)
  assert.equal(overlap(b, occupied), 0, `${b} clear of ${occupied}`)
})

test('writing placed on another panel by its cells does not move the camera, there as in replays', () => {
  const { state } = everyView([{ scene: { title: 'T', layout: 'full' }, beats: [{ do: [{ op: 'write', id: 'far', text: '第二板', cells: 'B2@2' }] }] }])
  assert.ok(state.scenes[0]!.live.get('far')!.box[0] > 1600)
  assert.equal(endCamera(state)[0], 0)
  // Cells or a position decide before below does, in every view.
  for (const place of [{ cells: 'C3@2' }, { pos: [2000, 100] }]) {
    const both = everyView([{ scene: { title: 'T', layout: 'full' }, beats: [
      { do: [{ op: 'write', id: 'a', text: 'A', pos: [1440, 800] }] },
      { do: [{ op: 'write', id: 'b', text: 'B', below: 'a', ...place }] },
    ] }])
    assert.equal(endCamera(both.state)[0], 0, JSON.stringify(place))
  }
})

test('a chain going on on the next panel stays inside its margins', () => {
  for (const [first, align] of [[{ cells: 'P9' }, 'center'], [{ cells: 'P9' }, undefined], [{ pos: [1550, 800] }, undefined]] as const) {
    const { state, outcomes } = everyView([{ scene: { title: 'T', layout: 'full' }, beats: [
      { do: [{ op: 'write', id: 'a', text: 'A', ...first }] },
      { do: [{ op: 'write', id: 'b', text: '一二三四五六七八九十', below: 'a', ...(align === undefined ? {} : { align }) }] },
    ] }])
    const b = state.scenes[0]!.live.get('b')!.box
    assert.ok(b[0] >= 1640 - 0.5 && b[0] + b[2] <= 3160 + 0.5, `${JSON.stringify(first)} ${align}: ${b}`)
    assert.equal(endCamera(state)[0], 1600)
    assert.match(renderCallResult(outcomes[0]!), /b is now on panel 2/u)
  }
})

test('a new scene opens where the writing it keeps stands, unless some of it is on the first panel', () => {
  const first = { scene: { title: 'T', layout: 'full' }, beats: [{ do: [
    { op: 'write', id: 'one', text: '一', pos: [200, 200] },
    { op: 'write', id: 'two', text: '二', pos: [2000, 200] },
    { op: 'write', id: 'three', text: '三', pos: [2400, 400] },
  ] }] }
  const opens = (keep: string[]) => {
    const { state } = everyView([first, { scene: { title: 'U', layout: 'full', keep }, beats: [{ say: 'Go on.' }] }])
    const t = timeScene(sceneModel(state.scenes.at(-1)!))
    return frameAt(t, 0).camera[0]
  }
  assert.equal(opens(['two', 'three']), 1600)
  assert.equal(opens(['one', 'two']), 0)
  assert.equal(opens([]), 0)
  // Scenes made before engine 0.6 keep opening on the first panel.
  const made = acceptCall(EMPTY_LECTURE, first, options).state
  assert.deepEqual(startScene(made, { title: 'U', layout: 'full', keep: ['two'] }, 'lecture-engine@0.5.0').scenes.at(-1)!.camera, [0, 0, 1600, 900])
})

test('the render host says which scenes are drawn at their start, and the player keeps it in its timeline', () => {
  const posted: FromHost[] = []
  const host = new RenderHost({ ...options, now: () => 0, post: message => { posted.push(message) }, requestFrame: () => 0, cancelFrame: () => {} })
  const say = { say: '开始。' }
  const titled = { scene: { title: '有标题' }, beats: [say] }
  const full = { scene: { title: '没有标题', layout: 'full' }, beats: [say] }
  const calls = [titled, full].map((args, k) => ({ callId: `c${k}`, args, meta: JSON.parse(JSON.stringify(acceptCall(k === 0 ? EMPTY_LECTURE : acceptCall(EMPTY_LECTURE, titled, options).state, args, options).meta)) }))
  host.handle({ type: 'calls', calls } as never)
  assert.deepEqual(posted.filter(m => m.type === 'scenes'), [{ type: 'scenes', drawnAtStart: [true, false] }])
  // Nothing new to say, nothing sent; a lecture without such scenes, as every old one, sends nothing at all.
  host.handle({ type: 'calls', calls } as never)
  assert.equal(posted.filter(m => m.type === 'scenes').length, 1)
  const quiet: FromHost[] = []
  new RenderHost({ ...options, now: () => 0, post: message => { quiet.push(message) }, requestFrame: () => 0, cancelFrame: () => {} }).handle({ type: 'calls', calls: [calls[1]!] } as never)
  assert.deepEqual(quiet, [])

  let send: ((message: FromHost) => void) | undefined
  const player = new LecturePlayer({})
  player.attach({ mode: 'inline', ready: { mathMs: 0, fontMs: 0, cjkFont: 'test' }, send() {}, dispose() {}, listen(listener) { send = listener; return () => { send = undefined } } })
  player.load(calls as never)
  assert.equal(player.timeline().scenes[0]!.drawnAtStart, undefined)
  send!({ type: 'scenes', drawnAtStart: [true, false] })
  assert.equal(player.timeline().scenes[0]!.drawnAtStart, true)
  assert.equal(player.timeline().scenes[1]!.drawnAtStart, undefined)
  player.dispose()
})

test('a scene counts as drawn at its start by the ink there, not by what it keeps or lacks', () => {
  const report = (calls: readonly object[]) => {
    const posted: FromHost[] = []
    let state = EMPTY_LECTURE
    const records = calls.map((args, k) => { const o = acceptCall(state, args, options); state = o.state; return { callId: `c${k}`, args, meta: JSON.parse(JSON.stringify(o.meta)) } })
    new RenderHost({ ...options, now: () => 0, post: message => { posted.push(message) }, requestFrame: () => 0, cancelFrame: () => {} }).handle({ type: 'calls', calls: records } as never)
    return posted.filter(m => m.type === 'scenes').at(-1)?.drawnAtStart ?? []
  }
  // A first beat written at once shows at the first moment.
  assert.deepEqual(report([{ scene: { title: 'T', layout: 'full' }, beats: [{ do: [{ op: 'write', id: 'w', text: '马上', speed: 'instant' }] }] }]), [true])
  // A kept axes without lines shows nothing.
  const axes = { scene: { title: 'T', layout: 'full' }, beats: [{ do: [{ op: 'draw', el: { id: 'ax', axes: { x: { range: [0, 4] }, y: { range: [0, 4] }, hidden: true } } }] }] }
  assert.deepEqual(report([axes, { scene: { title: 'U', layout: 'full', keep: ['ax'] }, beats: [{ say: '继续。' }] }]), [])
})

test('the same warning about several elements is said once', () => {
  const outcome = acceptCall(EMPTY_LECTURE, { scene: { title: 'T', layout: 'full' }, beats: [{ do: [
    { op: 'draw', el: { id: 'segS', shape: 'line', points: [[100, 300], [400, 300]], cells: 'B3:D3' } },
    { op: 'draw', el: { id: 'segL', shape: 'line', points: [[100, 400], [600, 400]], cells: 'B3:D3' } },
  ] }] }, options)
  assert.equal(outcome.warnings.length, 2)
  const text = renderCallResult(outcome)
  assert.match(text, /Warnings: b1 segS, segL: cells does nothing for a line drawn from its points/u)
  assert.equal(text.match(/cells does nothing/gu)?.length, 1)
})
