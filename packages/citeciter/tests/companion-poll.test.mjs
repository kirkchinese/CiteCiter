import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'
import { createCompanionController, INITIAL_COMPANION_SNAPSHOT } from '../lib/types/client/companion-controller.js'

function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const topic = { sourceSessionId: 'source', sessionId: 'topic', citation: null, archived: false, running: true, updatedAt: 42 }
  const active = { topic, messages: [{ role: 'assistant', text: 'first', streaming: true }], error: null, pendingQuestion: null }
  let snapshot = {
    ...INITIAL_COMPANION_SNAPSHOT, sourceSessionId: 'source', active: structuredClone(active), topics: [structuredClone(topic)],
    topicsStatus: 'ready', phase: 'running', providers: [{}],
  }
  const store = {
    getSnapshot: () => snapshot,
    update(mutate) {
      const draft = { ...snapshot }
      mutate(draft)
      if (Object.keys(draft).some(key => draft[key] !== snapshot[key])) snapshot = draft
    },
  }
  const calls = []
  const remote = { active, calls, wait: null, listWait: null, error: null }
  const companion = createCompanionController(
    () => undefined, { getSnapshot: () => ({ status: 'ready' }), subscribe: () => () => {} },
    async ({ action }) => {
      calls.push(action)
      if (action === 'list') {
        await remote.listWait
        return { ok: true, value: { kind: 'topics', topics: [structuredClone(topic)] } }
      }
      assert.equal(action, 'get')
      await remote.wait
      if (remote.error !== null) throw remote.error
      return { ok: true, value: { kind: 'topic', topic: structuredClone(active) } }
    },
    store, { onRetired: () => () => {} },
  )
  const tick = async ms => { t.mock.timers.tick(ms); await setImmediate() }
  t.after(() => companion.dispose())
  return { companion, remote, tick }
}

test('loading a source after reload does not fetch a Topic until the panel or board is opened', async t => {
  const { companion, remote, tick } = fixture(t)
  companion.setSource(null)
  companion.setSource('source')
  await companion.settle()
  await tick(1000)
  assert.deepEqual(remote.calls, [])
  assert.equal(companion.getSnapshot().active, null)
  const hideBoard = companion.retainVisible()
  const hidePanel = companion.retainVisible()
  await companion.settle()
  assert.deepEqual(remote.calls, ['list', 'get'])
  assert.equal(companion.getSnapshot().active.topic.sessionId, 'topic')
  hidePanel()
  await tick(700)
  assert.equal(remote.calls.filter(action => action === 'get').length, 2)
  hideBoard()
  remote.calls.length = 0
  companion.setSource('next')
  await companion.settle()
  await tick(1000)
  assert.deepEqual(remote.calls, [])
})

for (const delayed of ['list', 'get']) {
  test(`closing during a slow restore (${delayed}) leaves no running Topic and allows a manual retry`, async t => {
    const { companion, remote, tick } = fixture(t)
    companion.setSource(null)
    companion.setSource('source')
    const slow = Promise.withResolvers()
    if (delayed === 'list') remote.listWait = slow.promise
    else remote.wait = slow.promise
    const close = companion.retainVisible()
    await tick(0)
    assert.equal(remote.calls.at(-1), delayed)
    close()
    slow.resolve()
    await companion.settle()
    assert.equal(companion.getSnapshot().active, null)
    assert.equal(companion.getSnapshot().phase, 'idle')
    if (delayed === 'list') assert.ok(!remote.calls.includes('get'))
    const release = companion.retainVisible()
    await companion.settle()
    assert.equal(companion.getSnapshot().active.topic.sessionId, 'topic')
    release()
  })
}

test('handing off a running Topic during a slow poll does not fork the refresh loop', async t => {
  const { companion, remote, tick } = fixture(t)
  const closePanel = companion.retainVisible()
  const slow = Promise.withResolvers()
  remote.wait = slow.promise
  await tick(250)
  assert.equal(remote.calls.at(-1), 'get')
  closePanel()
  const hideLauncher = companion.retainVisible()
  await tick(70)
  slow.resolve()
  await tick(0)
  remote.calls.length = 0
  for (let i = 0; i < 10; i++) await tick(50)
  assert.equal(remote.calls.filter(action => action === 'get').length, 2)
  hideLauncher()
  remote.calls.length = 0
  await tick(1000)
  assert.deepEqual(remote.calls, [])
})

test('a final release during a poll stops the follow-up list and the next tick', async t => {
  const { companion, remote, tick } = fixture(t)
  const release = companion.retainVisible()
  const slow = Promise.withResolvers()
  remote.wait = slow.promise
  await tick(250)
  release()
  remote.calls.length = 0
  slow.resolve()
  await tick(0)
  await tick(1000)
  assert.deepEqual(remote.calls, [])
})

test('unchanged replies keep the snapshot stable, including list refreshes, but live changes still publish', async t => {
  const { companion, remote, tick } = fixture(t)
  const release = companion.retainVisible()
  await companion.settle()
  const before = companion.getSnapshot()
  for (let i = 0; i < 8; i++) await tick(250)
  assert.equal(remote.calls.filter(action => action === 'get').length, 8)
  assert.ok(companion.getSnapshot() === before, 'unchanged polls must not invalidate the transcript')
  remote.active.messages[0].text = 'other'
  await tick(250)
  assert.equal(companion.getSnapshot().active.messages[0].text, 'other')
  remote.active.board = { revision: 2, elements: [] }
  await tick(250)
  assert.equal(companion.getSnapshot().active.board.revision, 2)
  const board = companion.getSnapshot().active.board
  remote.active.messages[0].text = 'stream update'
  await tick(250)
  assert.equal(companion.getSnapshot().active.board, board)
  remote.active.board.elements.push({ id: 'one', content: 'new' })
  await tick(250)
  assert.equal(companion.getSnapshot().active.board.elements[0].content, 'new')
  remote.error = new Error('offline')
  await tick(250)
  assert.equal(companion.getSnapshot().phase, 'error')
  remote.error = null
  await tick(250)
  assert.equal(companion.getSnapshot().phase, 'running')
  assert.equal(companion.getSnapshot().error, null)
  remote.active.topic.running = false
  await tick(250)
  assert.equal(companion.getSnapshot().phase, 'ready')
  remote.calls.length = 0
  await tick(699)
  assert.deepEqual(remote.calls, [])
  await tick(1)
  assert.equal(remote.calls.filter(action => action === 'get').length, 1)
  release()
})
