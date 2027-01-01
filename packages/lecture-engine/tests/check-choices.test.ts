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
  for (const choices of [['A 股', 'B 股'], ['A 股', '港股'], ['A. 对', 'C. 错'], ['1.5', '2.5'], ['B. 先', 'A. 后'], ['A.', 'B.'], ['Apple', 'Banana'],
    ['1．5米', '2．5米'], ['1.５米', '2.５米'], ['１．５米', '２．５米'], ['A.foo', 'B.foo'], ['A. 1. 甲', 'B. 2. 乙'], ['A. 同', 'B. 同']]) {
    assert.deepEqual(unlabelChoices(choices), choices)
  }
})

test('removing labels twice changes nothing more than once, and never makes two choices alike', () => {
  for (const choices of [['A. 甲', 'B. 乙'], ['A. 1. 5 米', 'B. 2. 5 米'], ['1. 2 米', '2. 2 米'], ['①5米', '②6米'], ['A、1.5', 'B、2.5']]) {
    const once = unlabelChoices(choices)
    assert.deepEqual(unlabelChoices(once), once, choices.join(' | '))
    assert.equal(new Set(once).size, new Set(choices).size, choices.join(' | '))
  }
  assert.deepEqual(unlabelChoices(['A、1.5', 'B、2.5']), ['1.5', '2.5'])
  assert.deepEqual(unlabelChoices(['1. 2 米', '2. 2 米']), ['1. 2 米', '2. 2 米'])
  // The outer letters go; the numbers stay, since without them the choices would read alike.
  assert.deepEqual(unlabelChoices(['A. 1. 5 米', 'B. 2. 5 米']), ['1. 5 米', '2. 5 米'])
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
