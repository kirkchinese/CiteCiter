import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutSheet, sheetFrame, type SheetNote } from '../src/engine/sheet.ts'
import type { CodeSlice } from '../src/code/types.ts'
import { toSvg } from '../src/render-svg/index.ts'

const fixture: CodeSlice = { file: 'f1', path: 'src/a.ts', lang: 'ts', rows: [
  { kind: 'context', new: 20, old: 30, text: '    function a() {' },
  { kind: 'remove', old: 31, text: '      return false' },
  { kind: 'add', new: 21, text: '      return true' },
  { kind: 'context', new: 22, old: 32, text: '    }' },
] }
const layout = layoutSheet(fixture, [72, 150, 900, 668])

test('sheet layout preserves the source while dedenting the view', () => {
  assert.equal(layout.rows[0]!.runs[0]![0]!.ch, 'f', 'common indentation is removed in the view')
  assert.equal(fixture.rows[0]!.text, '    function a() {')
  assert.equal(layout.rows[0]!.runs[0]![0]!.color, 'pink')
})

test('sheet old/diff/new phases support random access, stable source numbers and reduced motion', () => {
  const before = sheetFrame(layout, { from: 'old' })
  const middle = sheetFrame(layout)
  const after = sheetFrame(layout, { from: 'new' })
  assert.ok(before.lines.has('old31') && !before.lines.has('L21'))
  assert.ok(middle.lines.has('old31') && middle.lines.has('L21'))
  assert.ok(!after.lines.has('old31') && after.lines.has('L21'))
  assert.deepEqual(before.lines.get('L20'), after.lines.get('L20'))
  assert.equal(before.lines.get('old31')![1], after.lines.get('L21')![1])
  const sample = () => sheetFrame(layout, { from: 'diff', to: 'new', progress: 0.3 })
  const first = sample()
  assert.ok(first.lines.get('L21')![1] < middle.lines.get('L21')![1])
  const cut = sheetFrame(layout, { from: 'diff', to: 'new', progress: 0.01, reduced: true })
  assert.deepEqual(cut.lines, after.lines)
  assert.deepEqual(cut.ink.ops, after.ink.ops)
  assert.deepEqual(first, sample())
  assert.deepEqual(sheetFrame(layoutSheet(JSON.parse(JSON.stringify(fixture)), layout.box)).ink, middle.ink)
})

test('notes bend outside the sheet and stack without overlaps; removed notes leave with their line', () => {
  const notes: SheetNote[] = [
    { line: 'old31', text: 'Old code' }, { line: 'L21', text: 'Two notes on one line' },
    { line: 'L21', text: '看看这里' }, { line: 'L22', text: 'Finish' },
  ]
  const frame = sheetFrame(layout, { notes })
  assert.equal(frame.notes.length, 4)
  for (const [i, note] of frame.notes.entries()) {
    const target = frame.lines.get(note.line)!
    assert.ok(note.start > target[0] + target[2] && note.box[0] > layout.box[0] + layout.box[2])
    if (i > 0) { const previous = frame.notes[i - 1]!.box; assert.ok(note.box[1] > previous[1] + previous[3]) }
  }
  assert.equal(sheetFrame(layout, { from: 'new', notes }).notes.length, 3)
  assert.throws(() => sheetFrame(layout, { notes: [{ line: 'L99', text: 'missing' }] }), /Unknown sheet line/u)
})

test('plain code wraps at the minimum size with continuation marks and safe SVG text', () => {
  const sheet: CodeSlice = { file: 'f1', path: 'src/code.ts', lang: 'ts', rows: [
    { kind: 'context', new: 99, text: `  <script>${'x'.repeat(60)}` },
  ] }
  const narrow = layoutSheet(sheet, [30, 30, 480, 400])
  assert.equal(narrow.size, 24)
  assert.equal(narrow.rows[0]!.runs[1]![0]!.ch, '↪')
  assert.doesNotMatch(toSvg({ camera: [0, 0, 1600, 900], elements: [sheetFrame(narrow).ink], pointer: null, eraser: null }), /<script>/u)
  assert.equal(layoutSheet(fixture, [20, 20, 500, 180]).size, 24)
})

test('an exact token stream wins; lexical fallback keeps block comments and templates opaque across rows', () => {
  const words = ['/** class Foo() {', ' * const foo = 42 */', 'const s = `function foo()', 'class Bar {`', '// return const', 'let']
  const rows = words.map((text, i) => ({ kind: 'context' as const, new: i + 1, text, ...(i === 5 ? { tokens: [3, 6] } : {}) }))
  const result = layoutSheet({ ...fixture, rows }, layout.box)
  const colors = (i: number) => result.rows[i]!.runs.flat().map(g => g.color)
  for (const i of [0, 1, 4]) assert.deepEqual([...new Set(colors(i))], ['dim'])
  assert.equal(colors(2)[0], 'pink')
  assert.deepEqual([...new Set(colors(3))], ['green'])
  assert.deepEqual([...new Set(colors(5))], ['blue'])
})

test('120 real rows scroll to the target, with the same end state after reduced motion or random access', () => {
  const rows = Array.from({ length: 120 }, (_, i) => ({ kind: 'add' as const, new: i + 1, text: `const n = ${i}` }))
  const long = layoutSheet({ ...fixture, rows }, layout.box)
  const look = { side: 'new' as const, from: 119, to: 119 }
  const atEnd = sheetFrame(long, { look })
  assert.ok(atEnd.lines.has('L119') && atEnd.lines.has('L120') && !atEnd.lines.has('L1'))
  assert.ok(atEnd.lines.size < 20)
  assert.deepEqual(sheetFrame(long, { look, reduced: true, progress: 0.2 }).ink.ops, atEnd.ink.ops)
  assert.ok(!sheetFrame(long).lines.has('L119'))
  assert.deepEqual(sheetFrame(long, { look }), atEnd)
  const exact = layoutSheet({ ...fixture, rows: rows.slice(0, 14) }, [72, 160, 928, 700])
  assert.equal(sheetFrame(exact, { look: { side: 'new', from: 8, to: 8 } }).lines.size, 14)
})

test('UTF-16 offsets account for tabs, surrogate pairs and wrapped rows in an underline', () => {
  const text = '\tconst 𠀀 = invoke(a, b, c, d, anotherFunction)'
  const wrap = layoutSheet({ ...fixture, rows: [{ kind: 'add', new: 9, text }] }, [72, 150, 470, 650])
  const start = text.indexOf('anotherFunction')
  const result = sheetFrame(wrap, { look: { side: 'new', from: 9, to: 9, cols: [start, start + 15] }, notes: [{ line: 'L9', text: 'here' }] })
  const row = wrap.rows[0]!.runs.findIndex(run => run.some(g => g.o === start))
  assert.ok(row > 0)
  assert.ok(result.notes[0]!.box[1] > result.lines.get('L9')![1] + wrap.pitch * (row - 1))
  assert.ok(result.ink.ops.some(op => op.op === 'stroke' && op.width === 4 && op.color === 'yellow'))
})
