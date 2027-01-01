import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ResidencyClosedError, TopicEvictedError, TopicResidency, type ResidencyDriver } from '../src/host/residency.ts'

interface FakeHandle {
  readonly topicId: string
  running: boolean
}

/** Driver with manual timers and controllable starts. */
function harness(options: { graceMs?: number; startFails?: (topicId: string) => Error | undefined } = {}) {
  const started: string[] = []
  const stopped: string[] = []
  const timers: { callback: () => void; delayMs: number; cancelled: boolean }[] = []
  let holdStart: Promise<void> | undefined
  const driver: ResidencyDriver<FakeHandle> = {
    async start(topicId, signal) {
      started.push(topicId)
      if (holdStart !== undefined) await holdStart
      signal.throwIfAborted()
      const failure = options.startFails?.(topicId)
      if (failure !== undefined) throw failure
      return { topicId, running: false }
    },
    stop(topicId) {
      stopped.push(topicId)
      return Promise.resolve()
    },
    running: handle => handle.running,
    schedule(callback, delayMs) {
      const timer = { callback, delayMs, cancelled: false }
      timers.push(timer)
      return () => { timer.cancelled = true }
    },
    stopFailed() {},
  }
  const residency = new TopicResidency(driver, () => options.graceMs ?? 1000)
  const fire = async (): Promise<void> => {
    for (const timer of timers.splice(0)) if (!timer.cancelled) timer.callback()
    await new Promise(resolve => setImmediate(resolve))
  }
  const pending = () => timers.filter(timer => !timer.cancelled).length
  const hold = (): (() => void) => {
    let release!: () => void
    holdStart = new Promise((resolve) => { release = resolve })
    return () => { holdStart = undefined; release() }
  }
  return { residency, started, stopped, fire, pending, hold }
}

test('the first lease restores a cold Topic and later leases share it', async () => {
  const { residency, started } = harness()
  const first = await residency.acquire('t1', new AbortController().signal)
  const second = await residency.acquire('t1', new AbortController().signal)
  assert.equal(first.restored, true)
  assert.equal(second.restored, false)
  assert.equal(first.handle, second.handle)
  assert.deepEqual(started, ['t1'])
})

test('concurrent leases during a restore start the agent once', async () => {
  const { residency, started, hold } = harness()
  const release = hold()
  const leases = Promise.all([residency.acquire('t1', new AbortController().signal), residency.acquire('t1', new AbortController().signal)])
  release()
  const [first, second] = await leases
  assert.deepEqual(started, ['t1'])
  assert.deepEqual([first.restored, second.restored], [true, false])
})

test('the last release arms one grace timer, and its expiry disposes the agent', async () => {
  const { residency, stopped, fire, pending } = harness()
  const lease = await residency.acquire('t1', new AbortController().signal)
  assert.equal(pending(), 0)
  lease.release()
  lease.release()
  assert.equal(pending(), 1)
  await fire()
  assert.deepEqual(stopped, ['t1'])
  assert.equal(residency.get('t1'), undefined)
  assert.equal(residency.size, 0)
})

test('a lease during the grace period keeps the agent', async () => {
  const { residency, stopped, fire, started } = harness()
  ;(await residency.acquire('t1', new AbortController().signal)).release()
  const again = await residency.acquire('t1', new AbortController().signal)
  await fire()
  assert.equal(again.restored, false)
  assert.deepEqual(stopped, [])
  assert.deepEqual(started, ['t1'])
})

test('a running turn holds the agent until its status settles', async () => {
  const { residency, stopped, fire, pending } = harness()
  const lease = await residency.acquire('t1', new AbortController().signal)
  lease.handle.running = true
  lease.release()
  assert.equal(pending(), 0)
  lease.handle.running = false
  residency.statusChanged('t1')
  assert.equal(pending(), 1)
  await fire()
  assert.deepEqual(stopped, ['t1'])
})

test('a zero grace period disposes at once', async () => {
  const { residency, stopped, pending } = harness({ graceMs: 0 })
  ;(await residency.acquire('t1', new AbortController().signal)).release()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(pending(), 0)
  assert.deepEqual(stopped, ['t1'])
})

test('a lease after disposal restores the Topic again', async () => {
  const { residency, started, fire } = harness()
  ;(await residency.acquire('t1', new AbortController().signal)).release()
  await fire()
  const lease = await residency.acquire('t1', new AbortController().signal)
  assert.equal(lease.restored, true)
  assert.deepEqual(started, ['t1', 't1'])
})

test('a failed restore rejects the lease and holds nothing', async () => {
  let fail = true
  const { residency, pending } = harness({ startFails: () => (fail ? new Error('corrupt log') : undefined) })
  await assert.rejects(residency.acquire('t1', new AbortController().signal), /corrupt log/u)
  assert.equal(residency.size, 0)
  assert.equal(pending(), 0)
  fail = false
  assert.equal((await residency.acquire('t1', new AbortController().signal)).restored, true)
})

test('an aborted starter does not fail another waiting lease', async () => {
  const { residency, started, hold } = harness()
  const release = hold()
  const starter = new AbortController()
  const first = residency.acquire('t1', starter.signal)
  const second = residency.acquire('t1', new AbortController().signal)
  starter.abort()
  release()
  await assert.rejects(first, { name: 'AbortError' })
  const lease = await second
  assert.equal(lease.restored, true)
  assert.deepEqual(started, ['t1', 't1'])
})

test('close disposes every agent and refuses new leases', async () => {
  const { residency, stopped } = harness()
  await residency.acquire('t1', new AbortController().signal)
  await residency.acquire('t2', new AbortController().signal)
  await residency.close()
  assert.deepEqual(stopped.sort(), ['t1', 't2'])
  await assert.rejects(residency.acquire('t3', new AbortController().signal), ResidencyClosedError)
})

test('evicting a Topic disposes its agent at once and revokes the held leases', async () => {
  const { residency, stopped, pending } = harness()
  const lease = await residency.acquire('t1', new AbortController().signal)
  await residency.evict('t1')
  assert.deepEqual(stopped, ['t1'])
  assert.equal(lease.revoked.aborted, true)
  assert.ok(lease.revoked.reason instanceof TopicEvictedError)
  lease.release()
  assert.equal(pending(), 0)
  assert.equal(residency.size, 0)
})

test('the grace period is read when the last lease goes', async () => {
  let graceMs = 0
  const stopped: string[] = []
  const timers: (() => void)[] = []
  const residency = new TopicResidency<{ running: boolean }>({
    start: () => Promise.resolve({ running: false }),
    stop: (topicId) => { stopped.push(topicId); return Promise.resolve() },
    running: handle => handle.running,
    schedule: (callback) => { timers.push(callback); return () => undefined },
    stopFailed: () => undefined,
  }, () => graceMs)
  ;(await residency.acquire('t1', new AbortController().signal)).release()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(stopped, ['t1'])
  graceMs = 5000
  ;(await residency.acquire('t2', new AbortController().signal)).release()
  assert.deepEqual(stopped, ['t1'])
  assert.equal(timers.length, 1)
})
