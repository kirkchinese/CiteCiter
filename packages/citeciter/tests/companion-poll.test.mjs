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
  const remote = { active, calls, wait: null, listWait: null, error: null, invalidations: [] }
  const page = Object.assign(new EventTarget(), { hidden: false })
  const companion = createCompanionController(
    () => undefined, { getSnapshot: () => ({ status: 'ready' }), subscribe: () => () => {} },
    async ({ action, historyRevision }) => {
      calls.push(action)
      if (action === 'list') {
        await remote.listWait
        return { ok: true, value: { kind: 'topics', topics: [structuredClone(topic)] } }
      }
      if (action === 'archive') {
        const archived = structuredClone(active)
        archived.topic.archived = true
        await remote.archiveWait
        return { ok: true, value: { kind: 'topic', topic: archived } }
      }
      assert.equal(action, 'get')
      remote.revision = historyRevision
      await remote.wait
      if (remote.error !== null) throw remote.error
      if (remote.update) return { ok: true, value: remote.update }
      return { ok: true, value: { kind: 'topic', topic: structuredClone(active) } }
    },
    store, { onRetired: () => () => {}, invalidateQueue: id => remote.invalidations.push(id),
      send: async () => { calls.push('send') } }, page,
  )
  const tick = async ms => { t.mock.timers.tick(ms); await setImmediate() }
  t.after(() => companion.dispose())
  return { companion, remote, tick, page }
}

test('post-admission reads reuse the displayed revision and never turn a read failure into another send', async t => {
  const { companion, remote } = fixture(t)
  const base = crypto.randomUUID()
  remote.active.historyRevision = base
  await companion.openTopic('topic')
  const historyRevision = crypto.randomUUID()
  const message = { role: 'user', id: 'accepted', text: 'hi' }
  remote.update = { kind: 'topic-update', historyRevision, state: { topic: remote.active.topic, pendingQuestion: null },
    splice: { base, count: 0, keep: 0, messages: [message], error: null } }
  assert.equal(await companion.ask('hi'), true)
  assert.equal(remote.revision, base)
  assert.deepEqual(companion.getSnapshot().active.messages, [message])
  remote.error = new Error('offline')
  assert.equal(await companion.ask('another'), true)
  assert.equal(remote.revision, historyRevision)
  assert.deepEqual(remote.calls, ['get', 'send', 'get', 'send', 'get'])
  assert.equal(companion.getSnapshot().error, 'offline')
})

test('a late archive cannot clear or lock a newer Topic', async t => {
  const { companion, remote, tick } = fixture(t)
  const slow = Promise.withResolvers()
  remote.archiveWait = slow.promise
  const archive = companion.archive(true)
  await tick(0)
  assert.equal(companion.getSnapshot().archiving, true)
  remote.active.topic.sessionId = 'new'
  await companion.openTopic('new')
  slow.resolve()
  assert.equal(await archive, false)
  assert.equal(companion.getSnapshot().active.topic.sessionId, 'new')
  assert.equal(companion.getSnapshot().archiving, false)
  assert.equal(await companion.resolveDraftTopic('source'), 'new')
})

test('a hidden page suspends reads and resumes a single chain with a fresh list', async t => {
  const { companion, remote, page, tick } = fixture(t)
  const release = companion.retainVisible()
  await companion.settle()
  remote.calls.length = 0
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  await tick(60_000)
  assert.deepEqual(remote.calls, [])
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  await tick(0)
  assert.deepEqual(remote.calls, ['get', 'list'])
  await tick(250)
  assert.deepEqual(remote.calls, ['get', 'list', 'get'])
  release()
  await companion.dispose()
  page.dispatchEvent(new Event('visibilitychange'))
  await tick(1000)
  assert.equal(remote.calls.length, 3)
})

test('a live frame does not refresh the inbox; a new durable revision does', async t => {
  const { companion, remote, tick } = fixture(t)
  const release = companion.retainVisible()
  await companion.settle()
  const historyRevision = crypto.randomUUID()
  remote.active.historyRevision = historyRevision
  await tick(250)
  assert.deepEqual(remote.invalidations, ['topic'])
  remote.update = { kind: 'topic-update', historyRevision, state: { topic: remote.active.topic, pendingQuestion: null },
    liveMessage: { role: 'assistant', text: 'live', streaming: true } }
  await tick(250)
  assert.equal(remote.revision, historyRevision)
  assert.equal(companion.getSnapshot().active.messages.at(-1).text, 'live')
  const stable = companion.getSnapshot()
  await tick(250)
  assert.equal(companion.getSnapshot(), stable)
  assert.deepEqual(remote.invalidations, ['topic'])
  remote.update = null
  remote.active.historyRevision = crypto.randomUUID()
  await tick(250)
  assert.deepEqual(remote.invalidations, ['topic', 'topic'])
  release()
})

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

test('a handoff joins a pending list and repeated releases do not stop the new owner', async t => {
  const { companion, remote, tick } = fixture(t)
  const slow = Promise.withResolvers()
  remote.listWait = slow.promise
  const close = companion.retainVisible()
  close()
  const release = companion.retainVisible()
  close()
  slow.resolve()
  await companion.settle()
  await tick(250)
  assert.deepEqual(remote.calls, ['list', 'get'])
  release()
})

for (const navigate of [false, true]) {
  test(`resuming during a get shares the read and ${navigate ? 'drops a stale list after navigation' : 'refreshes the list once'}`, async t => {
    const { companion, remote, page, tick } = fixture(t)
    const release = companion.retainVisible()
    await companion.settle()
    remote.calls.length = 0
    const slow = Promise.withResolvers()
    remote.wait = slow.promise
    await tick(250)
    for (const hidden of [true, false, true, false]) {
      page.hidden = hidden
      page.dispatchEvent(new Event('visibilitychange'))
    }
    if (navigate) {
      remote.wait = null
      remote.active.topic.sessionId = 'new'
      await companion.openTopic('new')
    }
    slow.resolve()
    await tick(0)
    assert.deepEqual(remote.calls, navigate ? ['get', 'get'] : ['get', 'list'])
    release()
  })
}
