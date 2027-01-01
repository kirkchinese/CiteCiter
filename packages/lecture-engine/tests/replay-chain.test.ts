/** Host projection → wire → worker projection, with authentic alpha.5 pins and no external logs. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LectureProjection, sceneModel, timeScene, displayList, frameAt } from '../src/index.ts'
import type { LectureCallMeta, LectureCallRecord, ResolvedBeat } from '../src/protocol/types.ts'
import { RenderHost } from '../src/worker/host.ts'
import { toSvg } from '../src/render-svg/index.ts'
import { mathJaxProvider } from '../src/math/mathjax.ts'

const math = mathJaxProvider()
const meta = (beats: ResolvedBeat[], newScene = true): LectureCallMeta => ({
  v: 1, engine: 'lecture-engine@0.2.0', timing: 1, scene: 's1', newScene, accepted: beats.length, beats,
})

function replay(calls: LectureCallRecord[]) {
  const host = new LectureProjection({ math })
  const worker = new RenderHost({ math, now: () => 0, requestFrame: () => 0, cancelFrame: () => {}, post: message => assert.fail(JSON.stringify(message)) })
  for (const call of calls) {
    const { outcome, recomputed } = host.apply(call)
    assert.equal(recomputed, false)
    // CiteCiter forwards outcome.meta, not the log's original pin, to each client.
    const wire = JSON.parse(JSON.stringify({ ...call, meta: outcome.meta })) as LectureCallRecord
    worker.handle({ type: 'commit', call: wire })
    const a = timeScene(sceneModel(host.state.scenes.at(-1)!))
    const b = worker.timed().at(-1)!
    assert.deepEqual(b.timings, a.timings)
    for (const [index, start] of a.beatStart.entries()) {
      for (const fraction of [0.5, 1]) {
        const t = start + a.timings[index]!.ms * fraction
        assert.equal(toSvg(displayList(b, frameAt(b, t))), toSvg(displayList(a, frameAt(a, t))))
      }
    }
  }
  return worker.state.scenes.at(-1)!
}

test('an old header does not gain a row between the host and worker', () => {
  const scene = replay([{
    callId: 'table',
    args: { scene: { title: 'T', layout: 'full' }, beats: [{ do: [{ op: 'write', id: 'tbl', table: [['12345']], header: true, cells: 'A4:H8', size: 'l' }] }] },
    meta: meta([{ id: 'b1', ms: 700, sayMs: 0, cues: {}, actions: [[0, 300]], boxes: { tbl: [16, 308, 153, 89] } }]),
  }])
  const table = scene.live.get('tbl')!
  assert.deepEqual(table.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run.y] : []), [60])
  assert.equal(scene.endMs, 700)
})

test('the region in an old scene erases its old pins before another call reuses the id', () => {
  const write = (text: string) => ({ op: 'write', id: 'x', text, size: 24, in: 'ttl' })
  const scene = replay([{
    callId: 'first',
    args: { scene: { title: 'T', layout: 'full', regions: [{ id: 'ttl', cells: 'A1:H1' }] }, beats: [{ do: [write('A')] }, { do: [{ op: 'erase', targets: 'region:ttl' }] }] },
    meta: meta([
      { id: 'b1', ms: 700, sayMs: 0, cues: {}, actions: [[0, 300]], boxes: { x: [8, 8, 13, 33] } },
      { id: 'b2', ms: 920, sayMs: 0, cues: {}, actions: [[0, 520]], boxes: {} },
    ]),
  }, {
    callId: 'second', args: { beats: [{ do: [write('B')] }] },
    meta: meta([{ id: 'b3', ms: 700, sayMs: 0, cues: {}, actions: [[0, 300]], boxes: { x: [8, 8, 14, 33] } }], false),
  }])
  assert.equal(scene.live.get('x')?.model.text, 'B')
  assert.equal(scene.endMs, 2320)
})
