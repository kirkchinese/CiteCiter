/** Choices that letter themselves: the labels go when the call is accepted, so every reader sees one letter. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run } from './helpers.ts'
import { unlabelChoices } from '../src/protocol/schema.ts'

test('a complete series of own labels is dropped, whatever the separator', () => {
  assert.deepEqual(unlabelChoices(['A. 这是一', 'B. 这是二', 'C. 这是三']), ['这是一', '这是二', '这是三'])
  assert.deepEqual(unlabelChoices(['A、甲', 'B、乙']), ['甲', '乙'])
  assert.deepEqual(unlabelChoices(['A) one', 'B) two']), ['one', 'two'])
  assert.deepEqual(unlabelChoices(['A：对', 'B：错']), ['对', '错'])
  assert.deepEqual(unlabelChoices(['(A) 对', '(B) 错']), ['对', '错'])
  assert.deepEqual(unlabelChoices(['①会', '②不会']), ['会', '不会'])
  assert.deepEqual(unlabelChoices(['1. 会', '2. 不会']), ['会', '不会'])
  assert.deepEqual(unlabelChoices(['a. yes', 'b. no']), ['yes', 'no'])
})

test('choices that merely start with a letter or a number keep it', () => {
  for (const choices of [['A 股', 'B 股'], ['A 股', '港股'], ['A. 对', 'C. 错'], ['1.5', '2.5'], ['B. 先', 'A. 后'], ['A.', 'B.'], ['Apple', 'Banana']]) {
    assert.deepEqual(unlabelChoices(choices), choices)
  }
})

test('the accepted check, and so the card, the summary and the replay, carry the choices without labels', () => {
  const { state, outcomes } = run([{ scene: { title: 'Quiz', layout: 'full' }, beats: [{ say: '想一想。', do: [], then: { check: { ask: '哪个对？', choices: ['A. 这是对的', 'B. 这是错的'], answer: 0, explain: '因为。' } } }] }])
  const outcome = outcomes[0]!
  assert.equal(state.scenes[0]!.beats.length, 1)
  const then = state.scenes[0]!.beats[0]!.spec.then
  assert.ok(typeof then === 'object')
  assert.deepEqual(then.check.choices, ['这是对的', '这是错的'])
  assert.ok(!JSON.stringify(outcome).includes('A. 这是对的'), 'nothing downstream keeps the label')
})
