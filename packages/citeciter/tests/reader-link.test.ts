import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AUTO_OPEN_QUIET_MS, autoOpen, readerFloatRect, READABLE_READER_WIDTH, shouldFloat } from '../src/client/reader/placement.ts'
import { topicChoices } from '../src/client/reader/topic-choice.ts'
import { KEPT_WORKSPACES, rememberWorkspace, restoreWorkspace } from '../src/client/reader/workspaces.ts'
import { KEPT_NAMES, storedNames, storeName } from '../src/client/reader/names.ts'
import { createFloats } from '../src/client/floats.ts'
import { belowTitles, FLOAT_HEADER } from '../src/client/float-place.ts'
import type { TopicSummary } from '../src/shared/protocol.ts'

test('a floating reader is upright, left of the Topic and never over it', () => {
  // Window 1,440 with the Topic column at 420 and at 647 px; window 1,920 with a 420 px column.
  for (const [width, column] of [[1440, 420], [1440, 647], [1920, 420], [1920, 647]] as const) {
    const left = width - column
    const rect = readerFloatRect({ width, height: 900 }, left)
    assert.ok(rect.x + rect.width <= left - 16, `beside ${JSON.stringify({ width, column, rect })}`)
    assert.ok(rect.width >= 720 && rect.width <= 860, `upright width ${rect.width}`)
    assert.ok(rect.height >= 900 - 56 - 16, 'nearly the full height')
  }
  // Too little room for 720: narrower rather than covering the Topic, down to a floor.
  const tight = readerFloatRect({ width: 1100, height: 800 }, 600)
  assert.ok(tight.x + tight.width <= 600 - 16 && tight.width === 568)
  assert.equal(readerFloatRect({ width: 700, height: 600 }, 200).width, 420)
})

test('a reader docked too narrow floats; a wide, floating or maximized one stays', () => {
  assert.equal(shouldFloat(323, false, false), true)
  assert.equal(shouldFloat(READABLE_READER_WIDTH, false, false), false)
  assert.equal(shouldFloat(323, true, false), false)
  assert.equal(shouldFloat(323, false, true), false)
  assert.equal(shouldFloat(0, false, false), false)
})

test('the model opens a document by itself only when allowed, on screen and not too often', () => {
  const now = 1_000_000_000
  assert.equal(autoOpen({ enabled: false, visible: true, open: false, last: undefined, now }), 'skip')
  assert.equal(autoOpen({ enabled: true, visible: false, open: false, last: undefined, now }), 'skip')
  assert.equal(autoOpen({ enabled: true, visible: true, open: false, last: undefined, now }), 'open')
  // Closed by the user within ten minutes: it stays closed; an open reader still turns to the page.
  assert.equal(autoOpen({ enabled: true, visible: true, open: false, last: now - AUTO_OPEN_QUIET_MS + 1, now }), 'skip')
  assert.equal(autoOpen({ enabled: true, visible: true, open: true, last: now - 1, now }), 'turn')
  assert.equal(autoOpen({ enabled: true, visible: true, open: false, last: now - AUTO_OPEN_QUIET_MS, now }), 'open')
})

test('the Topic menu lists live Topics but no code lecture, by use, and always the current one', () => {
  const row = (topicId: string, usedAt: number, extra: Partial<TopicSummary> = {}): TopicSummary => ({ topicId, sourceId: 's', title: topicId,
    titleSource: 'user', archived: false, createdAt: 0, updatedAt: usedAt, running: false, attention: false, usedAt, ...extra }) as TopicSummary
  const rows = [row('old', 1), ...Array.from({ length: 9 }, (_, i) => row(`t${i}`, 10 + i)), row('gone', 99, { archived: true }),
    row('change', 98, { code: {} as TopicSummary['code'] }), row('', 50)]
  const shown = topicChoices(rows, 'old', 'Untitled')
  assert.equal(shown.length, 8)
  assert.equal(shown[0]!.title, 'Untitled')
  assert.equal(shown.at(-1)!.topicId, 'old')
  assert.ok(!shown.some(item => item.topicId === 'gone' || item.topicId === 'change'))
})

test('a second Citer float leaves the first one\'s title bar reachable; docked or closed tabs leave the list', () => {
  const floats = createFloats()
  const reader = { x: 16, y: 56, width: 760, height: 828 }
  floats.report('s', 'reader', () => reader)
  floats.report('t', 'board', () => ({ x: 0, y: 0, width: 10, height: 10 }))
  assert.deepEqual(floats.taken('s'), [reader])
  const board = belowTitles({ x: 100, y: 56, width: 864, height: 622 }, floats.taken('s'), 900)
  assert.ok(board.y >= reader.y + FLOAT_HEADER)
  assert.ok(board.y + board.height <= 900)
  // A panel elsewhere on screen is not in the way.
  assert.deepEqual(belowTitles({ x: 800, y: 56, width: 400, height: 600 }, [reader], 900), { x: 800, y: 56, width: 400, height: 600 })
  floats.report('s', 'reader', undefined)
  assert.deepEqual(floats.taken('s'), [])
})

test('a workspace preview reopens after a reload, within its source and a bounded store', () => {
  const data = new Map<string, string>()
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
  rememberWorkspace(store, 'a', { sourceId: 's', path: '/x/survey.pdf' })
  assert.deepEqual(restoreWorkspace(store, 'a', 's'), { sourceId: 's', path: '/x/survey.pdf' })
  assert.equal(restoreWorkspace(store, 'a', 'other'), undefined)
  for (let i = 0; i < KEPT_WORKSPACES; i++) rememberWorkspace(store, `n${i}`, { sourceId: 's', path: `/p${i}` })
  assert.equal(restoreWorkspace(store, 'a', 's'), undefined)
  assert.ok(restoreWorkspace(store, `n${KEPT_WORKSPACES - 1}`, 's'))
  data.set('citeciter.reader.workspaces', '{broken')
  assert.equal(restoreWorkspace(store, 'n1', 's'), undefined)
  assert.equal(restoreWorkspace(undefined, 'n1', 's'), undefined)
})

test('a restored tab knows its document\'s name before it is shown: two windows, a bounded list, damaged or blocked storage', () => {
  const data = new Map<string, string>()
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
  storeName(store, 'a', 'survey.pdf')
  const window2 = storedNames(store)
  storeName(store, 'b', 'notes.md')
  storeName(store, 'a')
  assert.deepEqual([...window2], [['a', 'survey.pdf']])
  assert.deepEqual([...storedNames(store)], [['b', 'notes.md']])
  for (let i = 0; i < KEPT_NAMES; i++) storeName(store, `n${i}`, `${i}.pdf`)
  assert.equal(storedNames(store).size, KEPT_NAMES)
  assert.equal(storedNames(store).has('b'), false)
  data.set('citeciter.reader.names', '[["x","x.pdf"],["y",3],7,null]')
  assert.deepEqual([...storedNames(store)], [['x', 'x.pdf']])
  data.set('citeciter.reader.names', '{broken')
  assert.equal(storedNames(store).size, 0)
  assert.doesNotThrow(() => storeName(undefined, 'a', 'survey.pdf'))
})
