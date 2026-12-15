import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { observeTabHeight } from '../lib/types/client/host-dock.js'

test('tab height is not queried during intermediate host grid layout', () => {
  // A browser can repeatedly invalidate list markers without any DOM mutations.
  // The observer test alone cannot detect a reintroduced CSS sizing dependency.
  const css = readFileSync(new URL('../src/client/components/CiteCiter.module.css', import.meta.url), 'utf8')
  assert.doesNotMatch(css, /@container\b[^{]*(?:height|block-size)\b/u)
})

test('only the mounted tab tracks the 440px content-box boundary', t => {
  const tab = { toggleAttribute: t.mock.fn() }
  const observe = t.mock.fn()
  const disconnect = t.mock.fn()
  let notify
  const previous = globalThis.ResizeObserver
  t.after(() => {
    if (previous === undefined) delete globalThis.ResizeObserver
    else globalThis.ResizeObserver = previous
  })
  globalThis.ResizeObserver = class {
    constructor(callback) { notify = callback }
    observe = observe
    disconnect = disconnect
  }

  const dispose = observeTabHeight(tab)
  assert.deepEqual(observe.mock.calls.map(call => call.arguments), [[tab]])
  assert.equal(tab.toggleAttribute.mock.callCount(), 0)
  for (const height of [800, 440, 440.5, 320, 800]) notify([{ contentRect: { height } }])
  assert.deepEqual(tab.toggleAttribute.mock.calls.map(call => call.arguments), [
    ['data-short', false], ['data-short', true], ['data-short', false], ['data-short', true], ['data-short', false],
  ])
  dispose()
  assert.equal(disconnect.mock.callCount(), 1)
})
