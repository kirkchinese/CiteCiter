import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall, acceptCodeCall, checkMeta, CodeCall, codeOutline, EMPTY_LECTURE, fromLectureDocument, LectureProjection, toLectureDocument, describeMoment, displayList, frameAt, inspect, renderCallResult, sceneModel, timeScene, type CodeSlice, type CodeSource } from '../src/index.ts'

const sheet: CodeSlice = { file: 'f1', hunk: 'h1', path: 'x.ts', lang: 'ts', rows: [
  { kind: 'remove', old: 32, text: 'const old = 1' }, { kind: 'add', new: 32, text: 'const next = 2' },
  { kind: 'context', old: 33, new: 33, text: 'return next' },
] }
const part = { kind: 'change', title: 'Replace' }
const source: CodeSource = { async prepare(header) { return { ...header.part && { part: header.part }, ...header.plan && { plan: header.plan } } }, need() {}, slice(ref) { return ref.hunk === 'h1' ? sheet : 'use h1' } }
const first = { code: 'h1', look: 'old32', state: 'old', note: 'before' }
const next = { look: 'L32 `next`', state: 'diff', note: 'after' }

test('only compiled pins admit source rows, editor shots and checked headers', async () => {
  const args = { part, beats: [first, next] }
  const outcome = await acceptCodeCall(EMPTY_LECTURE, args, {}, source)
  assert.equal(outcome.accepted, 2)
  const pin = checkMeta(JSON.parse(JSON.stringify(outcome.meta)))!
  assert.deepEqual(pin.compiled!.beats[1]!.code?.look?.cols, [6, 10])
  for (const value of [pin.compiled, { beats: [pin.compiled!.beats[1]] }, { beats: [{ do: [{ op: 'show', el: { sheet } }] }] }]) {
    assert.equal(acceptCall(EMPTY_LECTURE, value, {}).accepted, 0)
  }
  const projection = new LectureProjection({})
  assert.equal(projection.apply({ callId: 'code', args: {}, meta: pin }).recomputed, false)
  const doc = toLectureDocument(outcome.state, 'x')
  assert.deepEqual(toLectureDocument(projection.state, 'x'), doc)
  assert.deepEqual(toLectureDocument(fromLectureDocument(doc, {}), 'x'), doc)
  const fake = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [{ ...first, draw: [{ code: 'fake', pos: [0, 0] }] }] }, {}, source)
  assert.equal(fake.accepted, 0)
})

test('live compilation and execution keep the same prefix; continuation and replacements read the pinned sheet', async () => {
  const bad = { look: 'L32 `wrong`' }
  const live = new CodeCall(EMPTY_LECTURE, {}, source)
  assert.equal(await live.begin({ part }), null)
  assert.ok((await live.beat(first)).ok)
  assert.ok(!(await live.beat(bad)).ok)
  const result = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [first, bad, next] }, {}, source)
  assert.deepEqual(live.finish(3).meta, result.meta)
  assert.equal(result.rejection?.path, 'beats[1].look')
  assert.equal(result.accepted, 1)
  const continuation = await acceptCodeCall(result.state, { beats: [next] }, {}, source)
  const redo = await acceptCodeCall(continuation.state, { replaceFrom: 'b2', beats: [{ look: 'L32-L33' }] }, {}, source)
  assert.equal(redo.state.scenes[0]!.beats.length, 2)
  assert.equal(redo.meta.compiled?.replaceFrom, 'b2')
  assert.equal(redo.meta.compiled?.beats[0]?.code?.state, 'diff')
  const refused = await acceptCodeCall(redo.state, { replaceFrom: 'b2', beats: [bad] }, {}, source)
  assert.equal(refused.state, redo.state)
})

test('a plan arrives with the overview before all the changes are written', async () => {
  const result = await acceptCodeCall(EMPTY_LECTURE, { part: { kind: 'overview', title: 'Demo', before: 'a', after: 'b' }, plan: ['A', 'B'], beats: [{ say: 'a' }] }, {}, source)
  const pending = codeOutline(result.state.scenes, true)
  assert.deepEqual(pending.overview, { before: 'a', after: 'b' })
  assert.deepEqual(pending.parts.map(p => p.state), ['writing', 'planned', 'planned'])
  const current = await acceptCodeCall(result.state, { part, beats: [first] }, {}, source)
  const outline = codeOutline(current.state.scenes, true)
  assert.deepEqual(outline.parts.map(p => p.state), ['ready', 'writing', 'planned'])
  assert.deepEqual(outline.parts[1]!.place, { file: 'f1', line: 32, side: 'old' })
  const range = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [{ ...first, look: 'old32-old33' }] }, {}, source)
  assert.deepEqual(codeOutline(range.state.scenes, false).parts[0]?.place, { file: 'f1', line: 32, to: 33, side: 'old' })
})

test('async resolution precedes compilation; very long deletions can start anywhere', async () => {
  const events: string[] = []
  const result = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [{ code: 'h1', look: 'old355' }, { look: 'old10' }] }, {}, {
    ...source,
    async need() { await Promise.resolve(); events.push('loaded') },
    slice() { events.push('sliced'); return { ...sheet, rows: Array.from({ length: 400 }, (_, i) => ({ kind: 'remove', old: i + 1, text: 'gone' })) } },
  })
  assert.equal(result.accepted, 2)
  assert.deepEqual(events, ['loaded', 'sliced', 'sliced'])
  const shots = result.meta.compiled!.beats.map(b => b.code!)
  assert.equal(shots[0]!.side, 'old')
  assert.ok(shots[0]!.from <= 355 && shots[0]!.to >= 355 && shots[0]!.to - shots[0]!.from === 119)
  assert.equal(shots[1]!.from, 1)
})

test('unique repairs preserve drawings and use the real rows; ambiguous names remain errors', async () => {
  const resolver: CodeSource = { ...source, match: path => path === 'x.ts' ? { hunk: 'h1' } : 'choose a/b.ts or c/b.ts' }
  const result = await acceptCodeCall(EMPTY_LECTURE, { part: { ...part, beats: [{ ...next, code: 'x.ts', state: 'old', draw: [{ text: 'before', pos: [12, 20] }] }] } }, {}, resolver)
  assert.equal(result.accepted, 1)
  assert.equal(result.meta.compiled!.beats[0]!.code?.sketch, true)
  assert.equal(result.meta.compiled!.beats[0]!.code?.state, 'diff')
  assert.deepEqual(checkMeta(result.meta)?.repairs, ['part.beats → beats', 'beats[0]: bare path → hunk', 'beats[0]: hidden line → diff'])
  const bad = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [{ code: 'b.ts' }] }, {}, resolver)
  assert.match(bad.rejection!.message, /choose a\/b.ts/u)
})

test('checked effects can supply their own narration and are never used as unchecked line data', async () => {
  const effect = { at: 'x.ts:33', verdict: 'check', text: 'Verify the caller' }
  const result = await acceptCodeCall(EMPTY_LECTURE, { part: { kind: 'effect', title: 'Effects', effects: [effect] } }, {}, {
    ...source, async prepare({ part }) { return { part: part!, effects: [{ file: 'f1', path: 'x.ts', line: 33, verdict: 'check', text: effect.text }] } },
    slice(ref) { assert.equal(ref.path, 'x.ts'); return ref.from ? { ...sheet, rows: sheet.rows.slice(-1) } : sheet },
  })
  assert.deepEqual(result.meta.repairs, ['part.effects → effects', 'effects → beats'])
  assert.equal(result.meta.compiled?.beats[0]?.say, effect.text)
  assert.equal(result.meta.compiled?.beats[0]?.code?.look?.from, 33)
})

test('an effect left out by the resolver is a warning; the part and the beats of the other effects stay', async () => {
  const effects = [{ at: 'x.ts:33', verdict: 'check', text: 'Verify the caller' }, { at: 'README.md:30', verdict: 'ok', text: 'Docs' }]
  const resolver: CodeSource = {
    ...source, async prepare({ part }) { return { part: part!, effects: [{ file: 'f1', path: 'x.ts', line: 33, verdict: 'check', text: effects[0]!.text }], left: [{ index: 1, reason: 'README.md:30 reads "x", without "load"' }] } },
    slice(ref) { assert.equal(ref.path, 'x.ts', 'no beat is made from the left-out effect'); return ref.from ? { ...sheet, rows: sheet.rows.slice(-1) } : sheet },
  }
  const result = await acceptCodeCall(EMPTY_LECTURE, { part: { kind: 'effect', title: 'Effects', effects } }, {}, resolver)
  assert.equal(result.accepted, 1)
  assert.equal(result.total, 1)
  assert.equal(result.rejection, undefined)
  assert.match(renderCallResult(result), /Warnings: Left out effects\[1\] README\.md:30: README\.md:30 reads "x", without "load"\./u)
  const written = await acceptCodeCall(EMPTY_LECTURE, { part: { kind: 'effect', title: 'Effects' }, effects, beats: [{ say: 'Only the caller matters.' }] }, {}, resolver)
  assert.equal(written.accepted, 1)
  assert.deepEqual(written.warnings, ['Left out effects[1] README.md:30: README.md:30 reads "x", without "load"'])
  // Beats made from effects show the verified file, not the path as written: `README.md` may stand for another folder's.
  const shown: (string | undefined)[] = []
  const moved = await acceptCodeCall(EMPTY_LECTURE, { part: { kind: 'effect', title: 'Effects', effects: [effects[1], { ...effects[0], at: 'x.ts:33' }] } }, {}, {
    ...source, async prepare({ part }) { return { part: part!, effects: [{ file: 'f1', path: 'E:/other/x.ts', line: 33, verdict: 'check', text: 'Verify the caller' }], left: [{ index: 0, reason: 'no' }] } },
    slice(ref) { shown.push(ref.path); return { ...sheet, path: 'E:/other/x.ts', rows: ref.from ? sheet.rows.slice(-1) : sheet.rows } },
  })
  assert.equal(moved.accepted, 1, renderCallResult(moved)); assert.deepEqual([...new Set(shown)], ['E:/other/x.ts'])
})

test('inspection, description and display use the current sheet even after seeking backward', async () => {
  const result = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [first, next] }, {}, source)
  const timed = timeScene(sceneModel(result.state.scenes[0]!))
  const end = displayList(timed, frameAt(timed, timed.duration))
  assert.ok(inspect(timed).moments[0]!.visible.includes('sheet'))
  assert.match(describeMoment(timed, timed.duration), /L32 · after/u)
  assert.match(describeMoment(timed, timed.beatStart[1]! - 1), /old32 · before/u)
  assert.deepEqual(displayList(timed, frameAt(timed, timed.duration)), end)
})

test('an overview ignores a stray code reference without asking the resolver to read it', async () => {
  const result = await acceptCodeCall(EMPTY_LECTURE, { part: { kind: 'overview', title: 'Demo', before: 'a', after: 'b' },
    plan: ['one', 'two'], beats: [{ show: 'plan', code: 'a.ts:1', state: 'new', look: 'L1', say: 'both' }] }, {},
  { ...source, need() { throw new Error('unexpected read') } })
  assert.equal(result.accepted, 1)
  assert.deepEqual(result.meta.repairs, ['beats[0]: ignored overview code'])
  const scene = result.state.scenes[0]!
  assert.equal(scene.live.get('before')?.model.minSize, 44)
  assert.equal(scene.live.get('after')?.model.minSize, 44)
  assert.ok(scene.live.get('plan')!.box[1] >= 470)
})

test('adjacent slices share a sheet, and a redundant note-only beat changes neither timing nor the live prefix length', async () => {
  const resolver: CodeSource = { ...source, slice(ref) { return ref.from ? { ...sheet, rows: sheet.rows.filter(row => row.new === ref.from) } : sheet } }
  const beats = [{ code: 'x.ts:32', look: 'L32', say: 'one' }, { code: 'x.ts:33', look: 'L33', say: 'two' }, { look: 'L33', note: 'takeaway' }]
  const result = await acceptCodeCall(EMPTY_LECTURE, { part, beats }, {}, resolver)
  assert.equal(result.accepted, 2)
  assert.equal(result.total, 2)
  assert.equal(result.meta.compiled?.beats[1]?.code?.note, 'takeaway')
  assert.equal(result.state.scenes[0]?.generations.get('sheet'), 0)
  const live = new CodeCall(EMPTY_LECTURE, {}, resolver)
  await live.begin({ part })
  for (const beat of beats) assert.ok((await live.beat(beat)).ok)
  assert.deepEqual(live.finish().meta, result.meta)
})

test('a single logical mass replacement keeps the old and new lines together in a 120-row window', async () => {
  const rows: CodeSlice['rows'] = [
    ...Array.from({ length: 420 }, (_, i) => ({ kind: 'remove' as const, old: i + 1, text: 'old' })),
    ...Array.from({ length: 420 }, (_, i) => ({ kind: 'add' as const, new: i + 1, text: 'new' })),
  ]
  const result = await acceptCodeCall(EMPTY_LECTURE, { part, beats: [{ code: 'h1:1-3', look: 'old1' }, { code: 'h1:1-3', look: 'L1' }] }, {}, { ...source, slice() { return { ...sheet, rows } } })
  assert.equal(result.accepted, 2)
  assert.equal(result.state.scenes[0]!.generations.get('sheet'), 0)
  assert.deepEqual(result.meta.compiled?.beats.map(b => b.code?.look?.side), ['old', 'new'])
})

const effectsHeader = { kind: 'effect' as const, title: 'Affected code' }
const checked: CodeSource = {
  ...source,
  async prepare() {
    return { part: effectsHeader, effects: [
      { file: 'f1', path: 'x.ts', line: 33, name: 'next', text: 'Rename this call', verdict: 'check' },
      { file: 'f2', path: 'y.ts', line: 2, name: 'before', text: 'No work', verdict: 'ok' },
      { file: 'f3', path: 'z.ts', line: 5, name: 'after', text: 'Existing assertion', verdict: 'ok' },
    ] }
  },
}

test('an effect beat with an explicit place shows the checked line and its real neighbours', async () => {
  const result = await acceptCodeCall(EMPTY_LECTURE, { part: effectsHeader, beats: [{ code: 'h1:33', look: 'L33', say: 'Review' }] }, {}, checked)
  const scene = result.state.scenes[0]!
  assert.equal(scene.beats[0]!.spec.code?.look?.from, 33)
  assert.equal(scene.beats[0]!.spec.code?.note, '要确认 · Rename this call')
  assert.ok(scene.live.has('sheet'))
  assert.ok(!scene.live.has('effect0'))
})

test('effect beats without code show the entire list once, never an inferred caller beside the spoken doubt', async () => {
  const args = { part: effectsHeader, beats: [{ say: 'Three places' }, { say: 'Is the new name public?' }] }
  const result = await acceptCodeCall(EMPTY_LECTURE, args, {}, { ...checked, need() { throw new Error('do not guess a location') } })
  const scene = result.state.scenes[0]!
  assert.equal(scene.beats.length, 2)
  assert.ok(scene.beats.every(b => !b.spec.code))
  assert.equal(scene.live.get('effect2')?.model.text, 'z.ts:5 after')
  assert.equal(scene.generations.get('effect0'), 0)
  assert.equal(scene.live.get('effect0Tag')?.model.color, 'orange')
  assert.equal(scene.live.get('effect1Tag')?.model.color, 'dim')
  assert.equal(scene.live.get('conclusion')?.model.text, 'Is the new name public?')
  assert.ok([...scene.live.values()].some(el => el.model.kind === 'mark' && el.model.target === 'conclusion'))
})

test('without other callers the final page recaps the changes once and adds no redundant conclusion', async () => {
  const state = (await acceptCodeCall(EMPTY_LECTURE, { part, beats: [first] }, {}, source)).state
  const args = { part: effectsHeader, beats: [{ say: 'Only this file changed.' }, { say: 'No other callers.' }] }
  const result = await acceptCodeCall(state, args, {}, source)
  const scene = result.state.scenes.at(-1)!
  assert.equal(scene.live.get('recap0')?.model.text, 'Replace')
  assert.equal(scene.live.get('recap0Tick')?.model.color, 'green')
  assert.equal(scene.live.get('impact')?.model.text, 'Only this file changed.')
  assert.ok(!scene.live.has('conclusion'))
})
