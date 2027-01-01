import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyFrame, numbering } from '../src/client/reader/paper/layout.ts'
import { ALL, asked, present, runState, visible, type Choice } from '../src/client/reader/paper/visible.ts'
import { KEPT_DOCUMENTS, readChoices, writeChoices } from '../src/client/reader/paper/choices.ts'
import type { PaperNote, PaperPair, PaperSet } from '../src/shared/paper.ts'

const rev = { documentId: '6f1d3c1e-8a52-4c8e-9a43-1706037620a1', revision: 'a'.repeat(64), rendition: 'a'.repeat(64), projectionId: 'p' }
function note(id: string, page: number, top = 0.2): PaperNote {
  return { id, kind: 'method', title: id, text: '', weight: 2,
    place: { anchor: { ...rev, parts: [{ kind: 'page', page, boxes: [[0.1, top, 0.9, top + 0.02]] }] }, certainty: 'text' } }
}
function run(id: string, createdAt: number, pages: [number, number], fields: Partial<PaperSet> = {}): PaperSet {
  const all = asked({ pages, selectedPages: fields.selectedPages })
  return { id, topicId: 't1', kind: 'notes', documentId: rev.documentId, revision: rev.revision, createdAt, pages, done: all, state: 'ready',
    notes: [], pairs: [], ...fields }
}
const owners = (sets: readonly PaperSet[], choice: Choice = ALL) =>
  Object.fromEntries([...visible(sets, 'notes', choice).owner].sort((a, b) => a[0] - b[0]).map(([page, set]) => [page, set.id]))

test('two runs over different pages stand side by side and numbers run through both in reading order', () => {
  const sets = [run('r1', 1, [1, 3], { notes: [note('a', 3), note('b', 1)] }), run('r2', 2, [4, 12], { notes: [note('c', 9), note('d', 4)] })]
  const view = visible(sets, 'notes', ALL)
  assert.deepEqual(view.notes.map(n => n.id).sort(), ['a', 'b', 'c', 'd'])
  assert.deepEqual([...numbering(view.notes)], [['b', 1], ['a', 2], ['d', 3], ['c', 4]])
  assert.equal(view.newest?.id, 'r2')
  assert.equal(runState(sets[0]!, ALL, view), 'shown')
})

test('where ranges overlap the newer run owns the shared pages and the older keeps the rest', () => {
  const sets = [run('r1', 1, [1, 5], { notes: [note('a', 2), note('b', 4)] }), run('r2', 2, [4, 8], { notes: [note('c', 5), note('d', 6)] })]
  assert.deepEqual(owners(sets), { 1: 'r1', 2: 'r1', 3: 'r1', 4: 'r2', 5: 'r2', 6: 'r2', 7: 'r2', 8: 'r2' })
  const view = visible(sets, 'notes', ALL)
  assert.deepEqual(view.notes.map(n => n.id), ['c', 'd', 'a'])
  assert.deepEqual(view.pages.get(4), undefined)
  // Hiding the newer run gives its pages back; showing it alone leaves only its own.
  assert.deepEqual(owners(sets, { ...ALL, hidden: new Set(['r2']) })[4], 'r1')
  assert.deepEqual(Object.keys(owners(sets, { ...ALL, solo: 'r1' })), ['1', '2', '3', '4', '5'])
  assert.equal(runState(sets[1]!, { ...ALL, solo: 'r1' }, visible(sets, 'notes', { ...ALL, solo: 'r1' })), 'hidden')
  assert.deepEqual(owners(sets, { ...ALL, off: true }), {})
  // A run every page of which a newer run took says so in the list.
  const covered = [run('r0', 0, [5, 6]), ...sets]
  assert.equal(runState(covered[0]!, ALL, visible(covered, 'notes', ALL)), 'covered')
})

test('a writing run takes all its pages at once and marks the unread ones as waiting', () => {
  const sets = [run('r1', 1, [1, 5], { notes: [note('a', 2), note('b', 4)] }), run('r2', 2, [2, 3], { state: 'writing', done: [] })]
  const view = visible(sets, 'notes', ALL)
  assert.deepEqual(view.notes.map(n => n.id), ['b'])
  assert.equal(view.pending.get(2), 'waiting')
  assert.equal(view.pending.get(4), undefined)
})

test('a stopped run owns only what it read or marked; its unread rest goes to an older run, else shows as not read', () => {
  const stopped = run('r2', 2, [1, 6], { state: 'stopped', done: [1, 2], notes: [note('x', 1), note('y', 3)] })
  const older = run('r1', 1, [1, 6], { notes: [note('a', 2), note('b', 4), note('c', 5)] })
  assert.deepEqual(owners([older, stopped]), { 1: 'r2', 2: 'r2', 3: 'r2', 4: 'r1', 5: 'r1', 6: 'r1' })
  assert.deepEqual(visible([older, stopped], 'notes', ALL).notes.map(n => n.id), ['x', 'y', 'b', 'c'])
  const alone = visible([stopped], 'notes', ALL)
  assert.deepEqual([...alone.owner.keys()].sort(), [1, 2, 3, 4, 5, 6])
  assert.equal(alone.pending.get(5), 'skipped')
  assert.equal(alone.pending.get(1), undefined)
})

test('a removed run gives its pages back to the next newest run that covers them', () => {
  let sets = [run('r1', 1, [1, 3], { notes: [note('a', 2)] }), run('r2', 2, [2, 4], { notes: [note('b', 2)] })]
  assert.deepEqual(visible(sets, 'notes', ALL).notes.map(n => n.id), ['b'])
  sets = applyFrame(sets, { type: 'remove', id: 'r2' })
  assert.deepEqual(visible(sets, 'notes', ALL).notes.map(n => n.id), ['a'])
  assert.deepEqual(owners(sets), { 1: 'r1', 2: 'r1', 3: 'r1' })
})

test('the run of an old paper Topic (its id is the Topic\'s, picked pages) takes part like any run', () => {
  const old = run('11111111-2222-4333-8444-555555555555', 1, [1, 10], { topicId: '11111111-2222-4333-8444-555555555555', done: [2, 7],
    selectedPages: [2, 7], notes: [note('a', 2), note('b', 7)] })
  const recent = run('r2', 2, [6, 8], { notes: [note('c', 6)] })
  assert.deepEqual(owners([old, recent]), { 2: old.id, 6: 'r2', 7: 'r2', 8: 'r2' })
  const view = visible([old, recent], 'notes', ALL)
  assert.deepEqual(view.notes.map(n => n.id), ['c', 'a'])
  assert.equal(view.pending.get(2), undefined)
  // Without its stamp of finished pages it would say they were not read, as before.
  assert.equal(visible([{ ...old, done: [] }], 'notes', ALL).pending.get(2), 'skipped')
})

test('comparisons choose per page the same way', () => {
  const pair = (id: string, page: number): PaperPair => ({ id, title: id, text: '', verdict: 'same', page, parts: [], code: [] })
  const sets = [run('c1', 1, [1, 4], { kind: 'code', pairs: [pair('p', 1), pair('q', 3)] }), run('c2', 2, [3, 5], { kind: 'code', pairs: [pair('r', 4)] })]
  const view = visible(sets, 'code', ALL)
  assert.deepEqual(view.pairs.map(p => p.id), ['r', 'p'])
  assert.deepEqual(visible(sets, 'notes', ALL).sets, [])
})

test('an empty comparison that read only some pages keeps older pairs on the pages it never read', () => {
  const pair = (id: string, page: number): PaperPair => ({ id, title: id, text: '', verdict: 'same', page, parts: [], code: [] })
  const old = run('c1', 1, [1, 3], { kind: 'code', pairs: [pair('p', 2), pair('q', 3)] })
  // The Host keeps an empty comparison `ready` whatever it read: "nothing found" is an answer for page 1 only.
  const empty = run('c2', 2, [1, 3], { kind: 'code', done: [1] })
  const view = visible([old, empty], 'code', ALL)
  assert.deepEqual(view.pairs.map(p => p.page), [2, 3])
  assert.equal(view.owner.get(1)?.id, 'c2')
  assert.equal(visible([empty], 'code', ALL).pending.get(3), 'skipped')
})
test('put-away runs stay away after a reload, per document; a run shown alone and then deleted shows the others again', () => {
  const data = new Map<string, string>()
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
  writeChoices('doc', { notes: { hidden: new Set(['a']), off: true }, code: { hidden: new Set(), solo: 'c', off: false } }, store)
  writeChoices('other', { notes: ALL, code: ALL }, store)
  assert.deepEqual(readChoices('doc', store), { notes: { hidden: new Set(['a']), solo: undefined, off: false }, code: { hidden: new Set(), solo: 'c', off: false } })
  assert.deepEqual(readChoices('other', store), { notes: ALL, code: ALL }); assert.equal(JSON.parse(data.get('citeciter.reader.runs')!).length, 1)
  for (let i = 0; i < KEPT_DOCUMENTS; i++) writeChoices(`d${i}`, { notes: { hidden: new Set(['x']), off: false }, code: ALL }, store)
  assert.deepEqual(readChoices('doc', store).notes, ALL)
  data.set('citeciter.reader.runs', '[["doc",{"notes":{"hidden":[1,"b"],"solo":7}}],3]')
  assert.deepEqual(readChoices('doc', store).notes, { hidden: new Set(['b']), solo: undefined, off: false })
  data.set('citeciter.reader.runs', '{broken'); assert.deepEqual(readChoices('doc', store).notes, ALL)
  assert.doesNotThrow(() => writeChoices('doc', { notes: ALL, code: ALL }, undefined))
  const sets = [run('a', 1, [1, 2]), run('b', 2, [3, 4])]
  assert.deepEqual(owners(sets, present({ hidden: new Set(), solo: 'gone', off: false }, sets)), { 1: 'a', 2: 'a', 3: 'b', 4: 'b' })
  assert.deepEqual(owners(sets, present({ hidden: new Set(), solo: 'a', off: false }, sets)), { 1: 'a', 2: 'a' })
})
