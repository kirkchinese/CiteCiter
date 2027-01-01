import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { BeatStreamScanner } from '../src/stream/scanner.ts'
import { LiveCall, acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, type LectureState } from '../src/engine/state.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import { fromLectureDocument, toLectureDocument } from '../src/projection/document.ts'
import { LECTURES, beatFrames, options, rng, run } from './helpers.ts'

const here = dirname(fileURLToPath(import.meta.url))
const goldenFile = join(here, 'golden', 'frames.json')
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 24)

test('golden SVG frames at every beat boundary', () => {
  const actual: Record<string, string> = {}
  for (const [name, calls] of Object.entries(LECTURES)) {
    const { state, outcomes } = run(calls)
    for (const o of outcomes) assert.equal(o.rejection, undefined, `${name}: ${o.rejection?.message}`)
    for (const [key, svg] of beatFrames(state)) {
      actual[`${name}/${key}`] = sha(svg)
      if (process.env['DUMP_GOLDEN'] !== undefined) {
        mkdirSync(join(process.env['DUMP_GOLDEN'], name), { recursive: true })
        writeFileSync(join(process.env['DUMP_GOLDEN'], name, `${key.replace('/', '-')}.svg`), svg)
      }
    }
  }
  if (process.env['UPDATE_GOLDEN'] === '1' || !existsSync(goldenFile)) {
    mkdirSync(dirname(goldenFile), { recursive: true })
    writeFileSync(goldenFile, `${JSON.stringify(actual, null, 2)}\n`)
  }
  const expected = JSON.parse(readFileSync(goldenFile, 'utf8')) as Record<string, string>
  assert.deepEqual(actual, expected)
})

/** Stream one call's JSON through the scanner in random chunks and accept beats as they close. */
function streamCall(base: LectureState, args: unknown, seed: number) {
  const text = JSON.stringify(args)
  const scanner = new BeatStreamScanner()
  const call = new LiveCall(base, options)
  let scene: unknown
  let replaceFrom: unknown
  let begun = false
  const random = rng(seed)
  let i = 0
  while (i < text.length) {
    const n = 1 + Math.floor(random() * 25)
    for (const event of scanner.push(text.slice(i, i + n))) {
      if (event.type === 'scene') scene = event.value
      else if (event.type === 'replaceFrom') replaceFrom = event.value
      else if (event.type === 'beat') {
        if (!begun) { call.begin(scene, replaceFrom); begun = true }
        call.beat(event.value)
      }
    }
    i += n
  }
  return call.finish()
}

test('live streaming, execute and replay from the log produce identical frames', () => {
  for (const [name, calls] of Object.entries(LECTURES)) {
    let live = EMPTY_LECTURE
    let executed = EMPTY_LECTURE
    const projection = new LectureProjection(options)
    const unpinned = new LectureProjection(options)
    calls.forEach((args, k) => {
      const streamed = streamCall(live, args, 17 + k)
      const outcome = acceptCall(executed, args, options)
      assert.deepEqual(streamed.meta, outcome.meta, `${name}: live meta equals execute meta`)
      live = streamed.state
      executed = outcome.state
      const metaFromLog = JSON.parse(JSON.stringify(outcome.meta)) as unknown
      assert.equal(projection.apply({ callId: `c${k}`, args: JSON.parse(JSON.stringify(args)), meta: metaFromLog }).recomputed, false)
      assert.equal(unpinned.apply({ callId: `c${k}`, args, meta: { broken: true } }).recomputed, true)
    })
    const playedFrames = beatFrames(live)
    assert.deepEqual(beatFrames(projection.state), playedFrames, `${name}: replay equals live`)
    assert.deepEqual(beatFrames(unpinned.state), playedFrames, `${name}: recompute equals live (same engine)`)
    assert.equal(unpinned.state.scenes[0]?.recomputed, true)
    const doc = toLectureDocument(executed, name)
    assert.deepEqual(beatFrames(fromLectureDocument(JSON.parse(JSON.stringify(doc)), options)), playedFrames, `${name}: document round trip`)
  }
})

test('pinned layout survives engine changes: replay uses meta boxes, not recomputation', () => {
  const args = { scene: { title: 'Pin' }, beats: [{ do: [{ op: 'write', el: { id: 'a', text: 'Pinned' } }] }] }
  const outcome = acceptCall(EMPTY_LECTURE, args, options)
  const meta = JSON.parse(JSON.stringify(outcome.meta)) as { beats: { boxes: Record<string, number[]> }[] }
  meta.beats[0]!.boxes['a'] = [400, 500, 300, 60]
  const projection = new LectureProjection(options)
  projection.apply({ callId: 'c', args, meta })
  assert.deepEqual(projection.state.scenes[0]!.live.get('a')!.box, [400, 500, 300, 60])
})
