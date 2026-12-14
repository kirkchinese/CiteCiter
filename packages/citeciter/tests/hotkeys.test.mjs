import assert from 'node:assert/strict'
import test from 'node:test'

import { installDynamicAccelerator, parseAccelerator } from '../lib/types/client/hotkeys.js'
import { installWheelGesture } from '../lib/types/client/wheel-gesture.js'

test('accelerator parsing accepts modifier+key and rejects bare keys', () => {
  assert.deepEqual(parseAccelerator('Control+Shift+C'), {
    modifiers: new Set(['Control', 'Shift']),
    key: 'C',
  })
  assert.deepEqual(parseAccelerator('Meta+Enter'), { modifiers: new Set(['Meta']), key: 'Enter' })
  assert.equal(parseAccelerator('C'), null)
  assert.equal(parseAccelerator(''), null)
  assert.equal(parseAccelerator('Control+'), null)
  assert.equal(parseAccelerator('Foo+C'), null)
})

test('the dynamic accelerator reads settings fresh and skips editable and IME targets', () => {
  const listeners = new Map()
  const window = {
    addEventListener(name, listener) {
      listeners.set(name, listener)
    },
    removeEventListener(name) {
      listeners.delete(name)
    },
  }
  globalThis.window = window
  let accelerator = 'Control+Shift+C'
  let calls = 0
  const dispose = installDynamicAccelerator(() => accelerator, () => { calls += 1 })

  const keydown = listeners.get('keydown')
  for (const flags of [{ defaultPrevented: true }, { repeat: true }]) {
    keydown({ key: 'c', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, ...flags, preventDefault: assert.fail })
  }
  assert.equal(calls, 0, 'leave claimed and repeating shortcuts to the host')
  keydown({ key: 'c', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, isComposing: false, keyCode: 67, target: { closest: () => null }, preventDefault() {} })
  assert.equal(calls, 1)

  accelerator = ''
  keydown({ key: 'c', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, isComposing: false, keyCode: 67, target: { closest: () => null }, preventDefault() {} })
  assert.equal(calls, 1)

  accelerator = 'Control+Shift+C'
  keydown({ key: 'c', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, isComposing: true, keyCode: 229, target: { closest: () => null }, preventDefault() {} })
  keydown({ key: 'c', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, isComposing: false, keyCode: 67, target: { closest: () => ({}), }, preventDefault() {} })
  assert.equal(calls, 1)

  dispose()
  assert.equal(listeners.has('keydown'), false)
  delete globalThis.window
})

test('modifier wheel leaves claimed events and subsequent context menus alone', () => {
  const listeners = new Map()
  globalThis.Element = class { closest() { return null } }
  globalThis.window = globalThis.document = {
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: name => listeners.delete(name),
    elementFromPoint: () => new Element(),
  }
  let opens = 0
  const dispose = installWheelGesture({
    getSnapshot: () => ({ pending: null }),
    open: () => { opens++ }, release() {}, cancel() {},
  }, () => ({}), () => ({ wheelEnabled: true, wheelTrigger: 'Alt' }))
  try {
    listeners.get('keydown')({ key: 'Alt', defaultPrevented: true, preventDefault: assert.fail })
    listeners.get('keydown')({ key: 'Alt', preventDefault() {} })
    assert.equal(opens, 1)
    listeners.get('keyup')({ key: 'Alt' })
    listeners.get('contextmenu')({ preventDefault: assert.fail })
  } finally {
    dispose()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.Element
  }
})
