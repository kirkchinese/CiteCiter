import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OutlineNode } from '@citeciter/reader'
import { applyFrame, badgeSpots, byPage, columnEdge, defaultRange, displayBoxes, dotOffsets, lineSpan, markPort, newest, numbering, outlineDots, outlineRows,
  ownPaint, pageMarks, pairMarks, pairOrder, partTone, rowAt, sectionPages, stack, stepMark, subtractBox, toneOf, wire } from '../src/client/reader/paper/layout.ts'
import type { PaperNote, PaperPair, PaperSet } from '../src/shared/paper.ts'

const rev = { documentId: '6f1d3c1e-8a52-4c8e-9a43-1706037620a1', revision: 'a'.repeat(64), rendition: 'a'.repeat(64), projectionId: 'p' }
function note(id: string, page: number, top: number, kind: PaperNote['kind'] = 'method', next = false): PaperNote {
  const parts = [{ kind: 'page' as const, page, boxes: [[0.1, top, 0.9, top + 0.02] as [number, number, number, number]] }]
  if (next) parts.push({ kind: 'page', page: page + 1, boxes: [[0.1, 0.05, 0.5, 0.07]] })
  return { id, kind, title: id, text: '', weight: 2, place: { anchor: { ...rev, parts }, certainty: 'text' } }
}

test('marks are numbered through the set and a mark across pages keeps its card on the first', () => {
  const notes = [note('b', 4, 0.6), note('a', 4, 0.2), note('c', 3, 0.9, 'reason', true), note('d', 2, 0.5)]
  const pages = byPage(notes)
  assert.deepEqual(pages.get(4)!.map(n => n.id), ['c', 'a', 'b'])
  const marks = pageMarks(pages.get(4), 4, numbering(notes))
  assert.deepEqual(marks.map(m => [m.note.id, m.number, m.first]), [['c', 2, false], ['a', 3, true], ['b', 4, true]])
  assert.deepEqual(marks[0]!.boxes, [[0.1, 0.05, 0.5, 0.07]])
  assert.equal(toneOf('pitfall'), 'orange')
  assert.equal(toneOf('theorem'), 'magenta')
})

test('marks follow rotation and wires leave from the widest line', () => {
  assert.deepEqual(displayBoxes([[0.1, 0.2, 0.3, 0.25]], 0, 600, 800), [[60, 160, 180, 200]])
  const turned = displayBoxes([[0.1, 0.2, 0.3, 0.25]], 90, 800, 600)[0]!
  assert.ok(turned[0] > 400 && turned[1] < 100)
  assert.deepEqual(markPort([[10, 10, 90, 20], [10, 22, 50, 32]]), [50, 27])
  assert.deepEqual(dotOffsets([[50, 27], [90, 28], [40, 60]], 7, 4), [0, 7, 0])
  assert.equal(wire([0, 0], [100, 50]), 'M0 0C50 0 50 50 100 50')
  assert.equal(wire([10, 0], [100, 50], 60), 'M10 0H60C80 0 80 50 100 50')
  const columns: [number, number, number, number][] = [[50, 100, 280, 700], [310, 100, 540, 700], [50, 720, 540, 760]]
  assert.deepEqual(columnEdge([200, 300], columns, 548, 600), { edge: 280, wire: false, room: 30 })
  assert.deepEqual(columnEdge([400, 300], columns, 548, 600), { edge: 540, wire: true, room: 60 })
  assert.deepEqual(columnEdge([300, 740], columns, 548, 600), { edge: 540, wire: true, room: 60 })
  assert.deepEqual(columnEdge([200, 300], [], 548, 600), { edge: 548, wire: true, room: 52 })
})

test('cards keep their order, never overlap and hide the least important first', () => {
  const slots = [
    { id: 'a', want: 100, height: 40, rank: 1 }, { id: 'b', want: 110, height: 40, rank: 3 },
    { id: 'c', want: 115, height: 200, rank: -1 }, { id: 'd', want: 900, height: 40, rank: 2 },
  ]
  const open = stack(slots, 0, 1000, 8, 32)
  assert.deepEqual(open.hidden, [])
  assert.deepEqual(open.placed.map(p => [p.id, p.y]), [['a', 100], ['b', 148], ['c', 196], ['d', 900]])
  const tight = stack(slots, 0, 300, 8, 32)
  assert.deepEqual(tight.hidden, ['b', 'd'])
  const [a, c] = tight.placed
  assert.ok(a!.y + 40 + 8 <= c!.y && c!.y + 200 <= tight.counter)
  assert.deepEqual(stack(slots, 0, 300, 8, 32), tight)
  const end = stack([{ id: 'x', want: 980, height: 40, rank: 1 }], 0, 1000, 8, 32)
  assert.deepEqual(end.placed, [{ id: 'x', y: 960 }])
})

const outline: OutlineNode[] = [
  { id: '1', title: '1 Introduction', first: 2, inferred: false },
  { id: '3', title: '3 Model', first: 2, inferred: false },
  { id: '3.1', parent: '3', title: '3.1 Stacks', first: 3, inferred: false },
  { id: '3.2', parent: '3', title: '3.2 Attention', first: 3, inferred: false },
  { id: '3.2.1', parent: '3.2', title: '3.2.1 Scaled', first: 4, inferred: false },
  { id: '3.3', parent: '3', title: '3.3 FFN', first: 5, inferred: false },
  { id: '4', title: '4 Why', first: 6, inferred: false },
]

test('outline dots go to the section that holds the mark and ranges follow sections', () => {
  const rows = outlineRows(outline)
  assert.deepEqual(rows.map(r => r.depth), [0, 0, 1, 1, 2, 1, 0])
  assert.equal(rows[rowAt(rows, 3)]!.id, '3')
  assert.equal(rows[rowAt(rows, 4)]!.id, '3.2')
  assert.equal(rows[rowAt(rows, 2)]!.id, '1')
  const dots = outlineDots(rows, [note('a', 4, 0.2), note('b', 4, 0.5, 'reason'), note('c', 3, 0.3, 'detail')])
  assert.deepEqual(dots.get('3.2'), ['blue', 'orange'])
  assert.deepEqual(dots.get('3'), ['green'])
  assert.deepEqual(sectionPages(rows, 3, 15), [3, 5])
  assert.deepEqual(sectionPages(rows, 6, 15), [6, 15])
  assert.deepEqual(defaultRange(rows, 4, 15).pages, [3, 5])
  assert.deepEqual(defaultRange([], 4, 15), { kind: 'page', pages: [4, 4] })
})

test('J and K walk marks in reading order from the page in view', () => {
  const notes = [note('b', 4, 0.6), note('a', 4, 0.2), note('c', 7, 0.1)]
  assert.equal(stepMark(notes, undefined, 5, 1)!.id, 'c')
  assert.equal(stepMark(notes, undefined, 5, -1)!.id, 'b')
  assert.equal(stepMark(notes, 'a', 1, 1)!.id, 'b')
  assert.equal(stepMark(notes, 'a', 1, -1), undefined)
})

test('frames fold into sets and the newest visible set shows', () => {
  const base: PaperSet = { topicId: 't1', kind: 'notes', documentId: rev.documentId, revision: rev.revision, createdAt: 1,
    pages: [1, 2], done: [], state: 'writing', notes: [], pairs: [] }
  let sets = applyFrame([], { type: 'baseline', sets: [base] })
  sets = applyFrame(sets, { type: 'notes', topicId: 't1', notes: [note('a', 1, 0.1)] })
  sets = applyFrame(sets, { type: 'notes', topicId: 't1', notes: [{ ...note('a', 1, 0.1), title: 'again' }, note('b', 2, 0.1)] })
  const { notes: _notes, pairs: _pairs, ...meta } = base
  sets = applyFrame(sets, { type: 'set', set: { ...meta, done: [1, 2], state: 'ready' } })
  assert.deepEqual(sets[0]!.notes.map(n => n.title), ['again', 'b'])
  assert.equal(sets[0]!.state, 'ready')
  sets = applyFrame(sets, { type: 'set', set: { ...meta, topicId: 't2', createdAt: 5 } })
  assert.equal(newest(sets, 'notes', new Set())!.topicId, 't2')
  assert.equal(newest(sets, 'notes', new Set(['t2']))!.topicId, 't1')
  assert.deepEqual(applyFrame(sets, { type: 'remove', topicId: 't2' }).map(s => s.topicId), ['t1'])
})

test('pairs color each part the same on the page and in the code', () => {
  const pair = (id: string, page: number, top: number, parts: PaperPair['parts']): PaperPair => ({ id, title: id, text: '', verdict: 'same', page, parts,
    code: [], place: { anchor: { ...rev, parts: [{ kind: 'page', page, boxes: [[0.1, top, 0.9, top + 0.02]] }] }, certainty: 'text' } })
  const a = pair('a', 4, 0.5, [{ label: 'QK', boxes: [[0.1, 0.5, 0.2, 0.52]] }, { label: 'none', boxes: [] }, { label: 'V', boxes: [[0.3, 0.5, 0.4, 0.52]] }])
  assert.deepEqual(pairMarks(a).map(mark => mark.tone), ['blue', 'green'])
  assert.deepEqual(pairMarks(pair('b', 4, 0.2, [])).map(mark => mark.tone), ['grey'])
  assert.deepEqual(pairOrder([a, pair('b', 4, 0.2, []), pair('c', 2, 0.9, [])]).map(p => p.id), ['c', 'b', 'a'])
  assert.equal(partTone(undefined), 'grey')
  assert.equal(partTone(5), 'orange')
  assert.equal(lineSpan([{ new: 5 }, { old: 3 }, { new: 16 }]), '3-16')
  assert.equal(lineSpan([{ new: 7 }]), '7')
})

test('overlapping marks paint each place once: the open one, else the smaller passage', () => {
  assert.deepEqual(subtractBox([0, 0, 100, 10], [40, 0, 60, 10]), [[0, 0, 40, 10], [60, 0, 100, 10]])
  assert.deepEqual(subtractBox([0, 0, 100, 10], [0, 9.5, 100, 20]), [[0, 0, 100, 9.5]])
  assert.deepEqual(subtractBox([0, 0, 100, 10], [200, 0, 300, 10]), [[0, 0, 100, 10]])
  const outer = { id: 'outer', marks: [{ boxes: [[0, 0, 100, 10], [0, 12, 100, 22]] as [number, number, number, number][] }] }
  const inner = { id: 'inner', marks: [{ boxes: [[50, 0, 100, 10], [0, 12, 100, 22]] as [number, number, number, number][] }] }
  const idle = ownPaint([outer, inner], [])
  assert.deepEqual(idle.get('inner'), [[[50, 0, 100, 10], [0, 12, 100, 22]]])
  assert.deepEqual(idle.get('outer'), [[[0, 0, 50, 10]]])
  const open = ownPaint([outer, inner], ['outer', undefined])
  assert.deepEqual(open.get('outer'), [[[0, 0, 100, 10], [0, 12, 100, 22]]])
  assert.deepEqual(open.get('inner'), [[]])
})

test('numbers of marks ending on one line never cover each other', () => {
  const at = (wants: Parameters<typeof badgeSpots>[0]) => badgeSpots(wants, 600).map(({ x, y }) => [x, y])
  // Room for both right of the column: side by side on the line.
  assert.deepEqual(at([{ edge: 300, room: 100, y: 50 }, { edge: 300, room: 100, y: 50 }]), [[306, 41], [326, 41]])
  // A narrow gap between columns: one column centred on the line.
  assert.deepEqual(at([{ edge: 300, room: 24, y: 50 }, { edge: 300, room: 24, y: 50 }]), [[304, 31], [304, 51]])
  // Neighbouring lines move apart just enough.
  assert.deepEqual(at([{ edge: 300, room: 24, y: 50 }, { edge: 300, room: 24, y: 62 }]), [[304, 41], [304, 61]])
  // One number keeps its old place.
  assert.deepEqual(at([{ edge: 300, room: 100, y: 50 }]), [[306, 41]])
})

test('a number between two columns stays off the print of both, ring included', () => {
  for (let room = 13; room <= 60; room += 0.5) {
    for (const count of [1, 2, 3]) {
      const spots = badgeSpots(Array.from({ length: count }, (_, i) => ({ edge: 300, room, y: 50 + i * 7 })), 600)
      for (const { x, size, tight } of spots) {
        const ring = tight ? 0 : 2
        assert.ok(x - ring >= 300 && x + size + ring <= 300 + room, `${room}: ${x} ${size}`)
        assert.ok(size >= 12)
      }
      const sorted = spots.toSorted((a, b) => a.y - b.y || a.x - b.x)
      sorted.slice(1).forEach((spot, i) => { assert.ok(spot.y >= sorted[i]!.y + sorted[i]!.size || spot.x >= sorted[i]!.x + sorted[i]!.size) })
    }
  }
})
