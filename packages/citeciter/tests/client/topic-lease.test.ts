import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { topicRoute } from '../../src/client/topic-lease.ts'

type Snapshot = { openState: 'open' | 'error' | 'loading'; openError: { code: string } | null }

/** A Topic Session, its lease stream and DSH's sessions service, as far as the route uses them. */
function harness() {
  let snapshot: Snapshot = { openState: 'open', openError: null }
  const listeners = new Set<() => void>()
  const session = {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
  const set = (next: Snapshot): void => { snapshot = next; for (const listener of [...listeners]) listener() }
  const queue: Array<{ value: { type: 'ready'; topicId: string; restored: boolean }; accept: () => void }> = []
  let wake: (() => void) | undefined
  let ended = false
  const reopened: string[] = []
  let retained = 0
  let released = 0
  // DSH's `retain` calls `Session.open()`, which reopens a failed follow; the test decides whether it succeeds.
  let reopenWorks = false
  const ctx = {
    remote: {
      citeciter: { attach: () => { throw new Error('the fake stream never opens') } },
      $stream: () => ({
        [Symbol.asyncIterator]: () => ({
          next: async () => {
            while (queue.length === 0 && !ended) await new Promise<void>((resolve) => { wake = resolve })
            if (queue.length === 0) return { done: true, value: undefined }
            return { done: false, value: queue.shift() }
          },
        }),
        dispose: async () => { ended = true; wake?.() },
      }),
    },
    sessions: {
      list: { getSnapshot: () => ({ byId: { 'session-t': {} } }), subscribe: () => () => {} },
      retain: (sessionId: string) => {
        retained++
        return { sessionId, binding: { session }, ready: Promise.resolve(), release: () => { released++ } }
      },
      using: async (sessionId: string) => {
        reopened.push(sessionId)
        set(reopenWorks ? { openState: 'open', openError: null } : { openState: 'error', openError: { code: 'session/not-found' } })
      },
    },
  } as unknown as Context
  const lease = (restored: boolean): void => {
    queue.push({ value: { type: 'ready', topicId: 'session-t', restored }, accept: () => {} })
    wake?.()
  }
  return { ctx, set, lease, reopened, counts: () => ({ retained, released }), works: () => { reopenWorks = true } }
}

const settle = () => new Promise<void>((resolve) => { setImmediate(resolve) })

test('a follow DSH gave up while the Topic was cold opens again with the next lease generation', async () => {
  const h = harness()
  const controller = new AbortController()
  const frames = topicRoute(h.ctx)('dsh-resource://citeciter/topic/session-t', { signal: controller.signal })[Symbol.asyncIterator]()
  h.lease(false)
  const first = await frames.next()
  assert.equal(first.value?.ok, true)
  const rest = frames.next()

  // Carrier loss: the follow reconnects before the restore and fails; one immediate try fails the same way.
  h.set({ openState: 'error', openError: { code: 'session/not-found' } })
  await settle()
  assert.deepEqual(h.reopened, ['session-t'])
  // The repeated failure does not loop; it waits for the lease.
  await settle()
  assert.equal(h.reopened.length, 1)

  // The lease is back, so the agent is resident: this try opens the follow, and an open follow is left alone.
  h.works()
  h.lease(true)
  await settle()
  assert.deepEqual(h.reopened, ['session-t', 'session-t'])
  h.lease(false)
  await settle()
  assert.equal(h.reopened.length, 2)

  controller.abort()
  await rest
  assert.deepEqual(h.counts(), { retained: 1, released: 1 })
})

test('other follow failures are left to DSH', async () => {
  const h = harness()
  const controller = new AbortController()
  const frames = topicRoute(h.ctx)('dsh-resource://citeciter/topic/session-t', { signal: controller.signal })[Symbol.asyncIterator]()
  h.lease(false)
  await frames.next()
  const rest = frames.next()
  h.set({ openState: 'error', openError: { code: 'gateway/internal' } })
  h.lease(true)
  await settle()
  assert.deepEqual(h.reopened, [])
  controller.abort()
  await rest
})

test('a follow that fails after the new lease generation reopens at once; a closed tab stops watching', async () => {
  const h = harness()
  const controller = new AbortController()
  const frames = topicRoute(h.ctx)('dsh-resource://citeciter/topic/session-t', { signal: controller.signal })[Symbol.asyncIterator]()
  h.lease(false)
  await frames.next()
  const rest = frames.next()
  // The lease came back first; the follow's failure arrives afterwards, while the agent is already resident.
  h.lease(true)
  await settle()
  assert.deepEqual(h.reopened, [])
  h.works()
  h.set({ openState: 'error', openError: { code: 'session/not-found' } })
  await settle()
  assert.deepEqual(h.reopened, ['session-t'])

  controller.abort()
  await rest
  h.set({ openState: 'error', openError: { code: 'session/not-found' } })
  h.lease(true)
  await settle()
  assert.equal(h.reopened.length, 1)
})
