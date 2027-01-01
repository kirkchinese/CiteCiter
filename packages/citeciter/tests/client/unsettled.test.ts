import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasUnsettledInput } from '../../src/client/topic/unsettled.ts'

const empty = { queue: [], admitting: [], steering: [], latestLocalChat: null, steeringId: null }

test('up to DSH 0.4.0 a local echo in pendingSubmissions is unsettled input', () => {
  assert.equal(hasUnsettledInput({ running: false, pendingSubmissions: [{ requestId: 'r1', text: 'why?' }] }), true)
  assert.equal(hasUnsettledInput({ running: false, pendingSubmissions: [] }), false)
})

test('from DSH 0.4.1 the inbox display says whether input is unsettled', () => {
  assert.equal(hasUnsettledInput({ running: false, inbox: { ...empty, admitting: [{ requestId: 'r1' }], hasUnsettled: true } }), true)
  assert.equal(hasUnsettledInput({ running: false, inbox: { ...empty, hasUnsettled: false } }), false)
})

test('a snapshot with neither field has no unsettled input instead of throwing', () => {
  assert.equal(hasUnsettledInput({ running: false }), false)
})
