import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clampPlan } from '../../src/client/topic/answer-clamp.ts'

// Sources in order: 0 the user's message, 1 an answer, 2 the next user message, 3 the next answer.
const answers = [false, true, false, true]

test('an end in the gap around one answer moves to that answer, keeping the direction', () => {
  // From above the first line (gap 1, after the user's message) into the answer.
  assert.deepEqual(clampPlan({ gap: 1 }, { inside: 1 }, answers), { source: 1, anchor: 'start', focus: undefined })
  // From the answer down onto its action row or usage line (gap 2).
  assert.deepEqual(clampPlan({ inside: 3 }, { gap: 4 }, answers), { source: 3, anchor: undefined, focus: 'end' })
  // Backwards: started below the answer, released above it.
  assert.deepEqual(clampPlan({ gap: 2 }, { gap: 1 }, answers), { source: 1, anchor: 'end', focus: 'start' })
})

test('a selection inside an answer, over two sources, in the user message or in no source stays as DSH has it', () => {
  assert.equal(clampPlan({ inside: 1 }, { inside: 1 }, answers), undefined)
  assert.equal(clampPlan({ inside: 1 }, { gap: 3 }, answers), undefined, 'answer plus the next user message')
  assert.equal(clampPlan({ gap: 0 }, { inside: 0 }, answers), undefined, 'the user message is not an answer')
  assert.equal(clampPlan({ gap: 2 }, { gap: 2 }, answers), undefined, 'only the gap between two messages')
  assert.equal(clampPlan({ gap: 0 }, { gap: 4 }, answers), undefined)
})
