import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { Context } from '@deepseek-ai/cordis'
import { SESSION_FORMAT_VERSION, SessionId, SessionLogOffset } from '@deepseek-ai/dsh-session'
import SessionStore, { Session } from '@deepseek-ai/dsh-session-store'
import { createCiterSessionData } from '../lib/types/citer-session-store.js'
import { loadHostAgentModules } from '../lib/types/host-agent-modules.js'
import { topicMessages } from '../lib/types/topic-log.js'

const userEvent = (seq, text) => ({
  type: 'user/message', seq, time: seq, surfaceOp: 'append',
  data: { id: `message-${seq}`, role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } },
})

test('a Topic restored with an inherited prefix shows only its own messages', async t => {
  const ctx = new Context()
  const { SessionData } = await loadHostAgentModules()
  const provider = await ctx.plugin(SessionData)
  t.after(() => provider.dispose())
  const events = [
    userEvent(0, 'Parent question'),
    { type: 'session/end-seed', seq: 1, time: 1, data: { inherited: true } },
    userEvent(2, 'Topic question'),
  ]
  const data = await ctx.sessionData.create({
    version: SESSION_FORMAT_VERSION, id: SessionId('boundary-topic'), createdAt: 1,
    isSeeded: true, parentSession: SessionId('parent'),
  }, { seed: events, inheritedEventCount: SessionLogOffset(1) })
  t.after(() => data.close())
  const session = Session.fromData(data, { mode: 'restore' })
  assert.equal(session.firstLiveSeq, 3)
  const log = {
    header: session.header, events: session.snapshotEvents(),
    inheritedEventCount: session.inheritedEventCount,
  }
  assert.deepEqual(topicMessages(log).messages.map(message => message.text), ['Topic question'])
})

test('Topic data replays host plugin states without opening or storing a root conversation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'citeciter-isolated-data-'))
  const host = new Context()
  const { SessionData, SessionPersistence } = await loadHostAgentModules()
  const topic = host.isolate('sessions').isolate('sessionPersistence').isolate('sessionData')
  const providers = []
  try {
    for (const ctx of [host, topic]) {
      providers.push(await ctx.plugin(SessionStore))
      providers.push(await ctx.plugin(SessionPersistence, { root: join(root, ctx === host ? 'host' : 'topics'), compression: 'none' }))
      providers.push(await ctx.plugin(ctx === host ? SessionData : createCiterSessionData(SessionData, host.sessionData)))
    }
    const id = SessionId('isolated-topic')
    const data = await topic.sessionData.create(id)
    try {
      data.append([userEvent(0, 'Topic question')])
      await host.sessionData.register({
        key: 'communityExample', init: () => [],
        apply: (state, event) => event.type === 'user/message' ? [...state, event.data.content[0].text] : state,
      })
      assert.deepEqual(data.getState('communityExample').value, ['Topic question'])
      await data.flush()
    } finally { await data.close() }
    const restored = await topic.sessionData.open(id, { mode: 'read' })
    assert.deepEqual(restored.getStates(['communityExample']).states.communityExample, ['Topic question'])
    assert.equal(host.sessions.get(id), undefined)
    await assert.rejects(host.sessionData.open(id, { mode: 'read' }), { name: 'SessionPersistenceNotFoundError' })
  } finally {
    for (const provider of providers.reverse()) await provider.dispose()
    await rm(root, { recursive: true, force: true })
  }
})

test('reading a version-0 Topic log for migration restores its prefix without writing a generation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'citeciter-legacy-jsonl-'))
  const ctx = new Context()
  const sessions = await ctx.plugin(SessionStore)
  const { SessionPersistence } = await loadHostAgentModules()
  const persistence = await ctx.plugin(SessionPersistence, { root, compression: 'none' })
  try {
    const meta = {
      version: 0, id: SessionId('old-exact-topic'), createdAt: 1,
      isSeeded: true, parentSession: SessionId('parent'),
    }
    const artifact = { path: join(root, '_no-cwd', meta.id, 'session.jsonl') }
    const { isSeeded: _isSeeded, ...physical } = meta
    const rows = [
      { type: 'session', ...physical, seedLength: 3, delegationDepth: 0 },
      { type: 'turn/start', seq: 0, time: 0, data: { turn: 1 } },
      { type: 'step/start', seq: 1, time: 1, data: { turn: 1, step: 1 } },
      userEvent(2, 'Inherited source'), userEvent(3, 'Old Topic question'),
    ]
    const bytes = rows.map(row => JSON.stringify(row)).join('\n') + '\n'
    await mkdir(dirname(artifact.path), { recursive: true })
    await writeFile(artifact.path, bytes)
    const reader = await ctx.sessionPersistence.open(meta.id, 'read')
    try {
      const { events } = await reader.read()
      assert.equal(reader.header.version, SESSION_FORMAT_VERSION)
      assert.equal(reader.header.isSeeded, true)
      assert.equal(reader.inheritedEventCount, 4)
      assert.ok(events.slice(0, reader.inheritedEventCount).some(event => event.type === 'user/message' && event.data.content[0]?.text === 'Inherited source'))
      assert.deepEqual(topicMessages({
        header: reader.header, events, inheritedEventCount: reader.inheritedEventCount,
      }).messages.map(message => message.text), ['Old Topic question'])
    } finally {
      await reader.close()
    }
    assert.equal(await readFile(artifact.path, 'utf8'), bytes)
    assert.deepEqual(await readdir(dirname(artifact.path)), ['session.jsonl'])
  } finally {
    await persistence.dispose()
    await sessions.dispose()
    await rm(root, { recursive: true, force: true })
  }
})
