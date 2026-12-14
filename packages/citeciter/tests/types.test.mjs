import assert from 'node:assert/strict'
import test from 'node:test'
import { CiteBus, panelTabMode } from '../lib/types/client/types.js'

test('saved sidebar records cannot activate the panel or hand off to the standalone dock', () => {
  for (const standalone of [true, false]) {
    assert.equal(panelTabMode(0, true, standalone), 'close')
    assert.equal(panelTabMode(0, false, standalone), 'close')
    assert.equal(panelTabMode(1, false, standalone), 'hidden')
  }
  assert.equal(panelTabMode(1, true, false), 'tab')
  assert.equal(panelTabMode(2, true, true), 'overlay')
})

test('a failed CiteBus subscriber does not starve later subscribers', () => {
  const errors = []
  const calls = []
  const bus = new CiteBus((error) => errors.push(error))
  bus.subscribe(() => { throw new Error('listener failed') })
  bus.subscribe(() => calls.push('later listener'))

  bus.setPresentation('floating')

  assert.deepEqual(calls, ['later listener'])
  assert.equal(errors.length, 1)
  assert.match(errors[0].message, /listener failed/)
})
