import assert from 'node:assert/strict'
import test from 'node:test'
import type { CodeLine } from '@citeciter/lecture-engine'
import { diffRows, lineSpans, rangeOf, selectionOf, shotRows } from '../src/client/code/diff.ts'
import { mapBands, placeCard } from '../src/client/code/geometry.ts'
import { lineLabel } from '../src/client/code/location.ts'
import { dictionaries } from '../src/client/code/locale.ts'

const lines: CodeLine[] = [
  { kind: 'remove', old: 5, text: 'a' },
  { kind: 'remove', old: 6, text: 'b' },
  { kind: 'add', new: 5, text: 'c' },
  { kind: 'context', old: 7, new: 6, text: '\tcode' },
  { kind: 'add', new: 7, text: 'd' },
  { kind: 'remove', old: 35, text: 'e' },
  { kind: 'add', new: 35, text: 'f' },
]

test('side-by-side replacements are padded and never span gaps between hunks', () => {
  const diff = diffRows(lines, true)
  assert.deepEqual(diff.rows.map(row => [row.old?.text, row.new?.text]), [
    ['a', 'c'], ['b', undefined], ['\tcode', '\tcode'], [undefined, 'd'], [undefined, undefined], ['e', 'f'],
  ])
  assert.deepEqual(diff.changes, [0, 3, 5])
  assert.equal(diff.columns, 8)
  assert.deepEqual(rangeOf(diff, { side: 'old', from: 6, to: 7 }), { first: 1, last: 2 })
  assert.equal(rangeOf(diff, { side: 'new', from: 25, to: 26 }), undefined)
})

test('unified rows retain source order and both numberings on context', () => {
  const diff = diffRows(lines, false)
  assert.deepEqual(diff.rows.map(row => (row.new ?? row.old)?.text), ['a', 'b', 'c', '\tcode', 'd', undefined, 'e', 'f'])
  assert.equal(diff.index.old.get(7), diff.index.new.get(6))
  assert.deepEqual(shotRows(diff, { file: 'f1', side: 'new', from: 5, to: 7, state: 'diff', look: { side: 'old', from: 5, to: 6 } }),
    { lit: { first: 0, last: 4 }, look: { first: 0, last: 1 }, target: { first: 0, last: 1 }, side: 'old' })
  // Without a look the card points at the version on show, not at the side that numbers the range.
  assert.deepEqual((['old', 'diff', 'new'] as const).map(state => shotRows(diff, { file: 'f1', side: 'new', from: 5, to: 7, state }).side), ['old', 'new', 'new'])
  assert.equal(shotRows(diff, { file: 'f1', side: 'old', from: 5, to: 7, state: 'diff' }).side, 'old')
})

test('line labels localize the old side once and keep current and legacy single lines unambiguous', () => {
  for (const language of ['zh', 'en'] as const) {
    const suffix = language === 'zh' ? '（改前）' : ' (before)'
    const t: NonNullable<Parameters<typeof lineLabel>[0]> = (key, params) => {
      assert.equal(key, 'beforeLines')
      return dictionaries[language].beforeLines.replace('{lines}', String(params?.lines))
    }
    assert.equal(lineLabel(t, true, 8), `8${suffix}`)
    assert.equal(lineLabel(t, true, 36, 40), `36–40${suffix}`)
    assert.equal(lineLabel(t, false, 8, 8), '8')
    assert.equal(lineLabel(t, false, 36, 40), '36–40')
  }
})

test('old quotes keep the old path and numbers; opening uses only actual current lines, never a paired replacement', () => {
  const file = { path: 'new.ts', from: 'old.ts', status: 'renamed' } as const
  for (const split of [false, true]) {
    const diff = diffRows(lines, split)
    assert.deepEqual(selectionOf(diff, file, { side: 'old', from: 5, to: 6 }), {
      quote: { path: 'old.ts', line: 5, to: 6, side: 'old', code: 'a\nb' }, current: undefined,
    })
    assert.deepEqual(selectionOf(diff, file, { side: 'old', from: 7, to: 7 }), {
      quote: { path: 'old.ts', line: 7, side: 'old', code: '\tcode' }, current: { path: 'new.ts', line: 6 },
    })
    assert.deepEqual(selectionOf(diff, file, { side: 'new', from: 5, to: 6 }), {
      quote: { path: 'new.ts', line: 5, to: 6, side: 'new', code: 'c\n\tcode' }, current: { path: 'new.ts', line: 5 },
    })
    assert.equal(selectionOf(diff, { path: 'gone.ts', status: 'deleted' }, { side: 'old', from: 7, to: 7 })?.current, undefined)
  }
})

test('UTF-16 token, mark and underline boundaries split independently without losing text', () => {
  const spans = lineSpans({ kind: 'add', text: 'let 💡 = 1', tokens: [3, 1, 4, 0, 1, 11, 1, 0, 1, 4], marks: [[2, 7], [9, 10]] }, [4, 8])
  assert.deepEqual(spans.map(s => s.text), ['le', 't', ' ', '💡 ', '=', ' ', '1'])
  assert.deepEqual(spans.map(s => s.token), ['keyword', 'keyword', 'plain', 'plain', 'operator', 'plain', 'number'])
  assert.equal(spans.filter(s => s.changed).map(s => s.text).join(''), 't 💡 1')
  assert.equal(spans.filter(s => s.underlined).map(s => s.text).join(''), '💡 =')
  assert.equal(lineSpans({ kind: 'remove', text: '<script>', tokens: [0, 1, 3, 999] }).map(s => s.text).join(''), '<script>')
})

test('the explanation clears its lines, preferring below, then above, else an edge outside the viewport', () => {
  assert.equal(placeCard(600, 200, 200, 250, false).y, 278)
  assert.equal(placeCard(600, 200, 470, 490, false).y, 242)
  assert.ok(placeCard(400, 200, 190, 210, false).dock)
  assert.ok(placeCard(600, 200, 20, 40, true).dock)
  for (let top = 0; top < 600; top++) {
    const result = placeCard(600, 230, top, top + 40, false)
    assert.ok(result.dock || result.y >= top + 40 || result.y + 230 <= top)
  }
})

test('the minimap stays bounded and preserves a one-line change in a 5000-line file', () => {
  const rows = Array.from({ length: 5000 }, (_, i): CodeLine => ({ kind: i === 2500 ? 'add' : 'context', text: 'x', new: i + 1 }))
  const map = mapBands(diffRows(rows, false).rows, 400)
  assert.equal(map.bands.length, 400)
  assert.deepEqual(map.bands.filter(b => b.add).map(b => b.y), [200])
  assert.equal(mapBands([], 400).bands.length, 0)
})
