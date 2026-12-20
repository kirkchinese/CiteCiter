import assert from 'node:assert/strict'
import test from 'node:test'
import { BoardCaptureBroker } from '../lib/types/board-capture.js'

test('board capture wakes all connected renderers, accepts one reply and releases waiters', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const broker = new BoardCaptureBroker()
  const signal = new AbortController().signal
  const waiting = [broker.waitForJobs(signal), broker.waitForJobs(signal)]
  const capture = broker.capture('session', { revision: 1 }, signal)
  const [job] = await broker.waitForJobs(signal)
  assert.deepEqual(await Promise.all(waiting), [[job], [job]])
  broker.reply('session', job.id, 'first')
  broker.reply('session', job.id, 'second')
  assert.equal(await capture, 'first')
  const timeout = broker.waitForJobs(signal)
  t.mock.timers.tick(15_000)
  assert.deepEqual(await timeout, [])
  const gone = new AbortController()
  const cancelled = broker.waitForJobs(gone.signal)
  gone.abort()
  await assert.rejects(cancelled, { name: 'AbortError' })
  const closing = broker.waitForJobs(signal)
  broker.dispose()
  assert.deepEqual(await closing, [])
})
