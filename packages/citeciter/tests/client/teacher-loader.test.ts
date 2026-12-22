import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onTeacherEnabled } from '../../src/client/teacher-loader.ts'

function gate(initial: boolean | undefined, fallback = false) {
  let setting = initial
  const listeners = new Set<() => void>()
  const seen: string[] = []
  const stop = onTeacherEnabled({
    getSnapshot: () => ({ status: setting === undefined ? 'loading' : 'ready', value: { teacherMarkers: setting } }),
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }, () => fallback, async () => { seen.push('load'); return 'teacher' }, module => { seen.push(module) }, error => { assert.fail(String(error)) })
  return { seen, stop, set(on: boolean) { setting = on; for (const listener of listeners) listener() }, listeners }
}

test('off by default: no teacher chunk before opt-in; later toggles do not register twice', async () => {
  const state = gate(undefined)
  state.set(false)
  assert.deepEqual(state.seen, [])
  state.set(true)
  state.set(true)
  await Promise.resolve()
  state.set(false)
  state.set(true)
  assert.deepEqual(state.seen, ['load', 'teacher'])
  assert.equal(state.listeners.size, 0)
  state.stop()
})

test('enabled on startup: load once, using synced fields only until the form is ready', async () => {
  const on = gate(true)
  const loading = gate(undefined, true)
  const off = gate(false, true)
  await Promise.resolve()
  assert.deepEqual(on.seen, ['load', 'teacher'])
  assert.deepEqual(loading.seen, on.seen)
  assert.deepEqual(off.seen, [])
  off.stop()
})

test('disable or unload during the fetch cannot install a stale teacher dock', async () => {
  const state = gate(true)
  state.set(false)
  await Promise.resolve()
  assert.deepEqual(state.seen, ['load'])
  state.set(true)
  state.stop()
  await Promise.resolve()
  assert.deepEqual(state.seen, ['load', 'load'])
  assert.equal(state.listeners.size, 0)
})
