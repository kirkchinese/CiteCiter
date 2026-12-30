/// <reference types="node" />
/** The page's stage: chips above the composer, one place lit in answer and document, one name for a Topic without title. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Anchor } from '@citeciter/reader'
import { dictionaries as page } from '../../src/client/page/locale.ts'
import { dictionaries as home } from '../../src/client/page/home/locale.ts'
import { chipsOf, citationIdOf, linkRule, samePlace, unmarkedFrom } from '../../src/client/page/places.ts'
import { dictionaries as reader } from '../../src/client/reader/locale.ts'

const words = (key: string, values: Record<string, number>) => `${key} ${JSON.stringify(values)}`

test('chips name the page shown or the one after it, the next pages no run read, and the code', () => {
  assert.deepEqual(chipsOf({ page: 3, pageCount: 6, unmarked: [4, 6], code: true }, words, true).map(chip => chip.label), [
    'page.chip.next {"n":4}', 'page.chip.marks {"a":4,"b":6}', 'page.chip.code {}'])
  assert.deepEqual(chipsOf({ page: 3, pageCount: 6, unmarked: [4, 6], code: true }, words, true).map(chip => chip.prompt), [
    'page.chip.nextPrompt {"n":4}', 'page.chip.marksPrompt {"a":4,"b":6}', 'page.chip.codePrompt {"n":3}'])
  // The last page has no next one; one unread page says so; without code there is no comparison.
  assert.deepEqual(chipsOf({ page: 6, pageCount: 6, unmarked: [6, 6], code: false }, words, true).map(chip => chip.key), ['marks'])
  assert.equal(chipsOf({ page: 6, pageCount: 6, unmarked: [6, 6], code: false }, words, true)[0]!.label, 'page.chip.marksOne {"a":6,"b":6}')
  assert.equal(chipsOf({ page: 3, pageCount: 6, unmarked: [4, 6], code: true }, words, false)[0]!.label, 'page.chip.this {"n":3}', 'nothing said about this page yet')
  for (const dictionary of [page.en, page.zh]) assert.ok(dictionary['page.chip.marksOnePrompt'].includes('{a}'))
})

test('the next pages without marks are one range of at most four from the page shown', () => {
  assert.deepEqual(unmarkedFrom(1, 16, new Set([1, 2])), [3, 6])
  assert.deepEqual(unmarkedFrom(3, 16, new Set([1, 2, 5])), [3, 4])
  assert.deepEqual(unmarkedFrom(15, 16, new Set()), [15, 16])
  assert.equal(unmarkedFrom(5, 6, new Set([5, 6])), undefined)
})

const at = (page: number, boxes: [number, number, number, number][], quote?: [number, number]): Anchor => ({
  documentId: 'D1', revision: 'R1', projectionId: 'P1',
  parts: [{ kind: 'page', page, boxes, ...quote && { quote: { start: quote[0], end: quote[1], exact: 'x'.repeat(quote[1] - quote[0]), prefix: '', suffix: '', textHash: 'h' } } }],
}) as Anchor

test('a link and a mark are one place when boxes or quotes overlap on the same page of one edition', () => {
  assert.ok(samePlace(at(3, [[0.1, 0.1, 0.5, 0.2]]), at(3, [[0.4, 0.15, 0.9, 0.3]])))
  assert.ok(samePlace(at(3, [[0.1, 0.1, 0.2, 0.2]], [10, 40]), at(3, [[0.6, 0.6, 0.7, 0.7]], [30, 60])))
  assert.ok(!samePlace(at(3, [[0.1, 0.1, 0.5, 0.2]]), at(4, [[0.1, 0.1, 0.5, 0.2]])))
  assert.ok(!samePlace(at(3, [[0.1, 0.1, 0.5, 0.2]]), at(3, [[0.1, 0.3, 0.5, 0.4]])))
  assert.ok(!samePlace(at(3, [[0.1, 0.1, 0.5, 0.2]]), { ...at(3, [[0.1, 0.1, 0.5, 0.2]]), revision: 'R2' }))
})

test('only citation links light, by a rule on their exact id', () => {
  assert.equal(citationIdOf('https://cite.invalid/CVm4J0AY'), 'CVm4J0AY')
  assert.equal(citationIdOf('https://example.com/C1'), undefined)
  assert.equal(citationIdOf('https://cite.invalid/C1"] a'), undefined)
  assert.equal(citationIdOf(null), undefined)
  assert.equal(linkRule('[x]', [], 'color: red;'), '')
  assert.equal(linkRule('[x]', ['C1', 'C2'], 'color: red;'), '[x] a[href$="cite.invalid/C1" i], [x] a[href$="cite.invalid/C2" i] { color: red; }')
})

test('a Topic without a title is called 新 Topic / New Topic everywhere', () => {
  assert.equal(reader.zh.untitledTopic, '新 Topic')
  assert.equal(reader.en.untitledTopic, 'New Topic')
  assert.equal(home.zh['home.untitled'], '新 Topic')
  assert.equal(home.en['home.untitled'], 'New Topic')
})
