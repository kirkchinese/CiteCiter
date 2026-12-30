import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Context, Service } from '@deepseek-ai/cordis'
import { buildSessionHeader, SessionId, SessionSeq, type SessionEvent, type SessionHeader } from '@deepseek-ai/dsh-session'
import type { SessionDataCreateOptions, SessionDataService } from '@deepseek-ai/dsh-session-data'
import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'
import * as Backend from '@deepseek-ai/dsh-session-persistence-jsonl'
import { mountTopicPersistence, type HostSessionData } from '../src/host/persistence.ts'
import { openTopicData } from '../src/host/topic-session-data.ts'

/** One completed turn: the user asks, the model answers. */
function turn(number: number, text: string): Omit<SessionEvent, 'seq' | 'time'>[] {
  const step = { turn: number, step: 1 }
  return [
    { type: 'turn/start', data: { turn: number } },
    { type: 'user/message', surfaceOp: 'append', data: { id: `u${number}`, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] } },
    { type: 'step/start', data: step },
    { type: 'assistant/message', surfaceOp: 'append', data: { ...step, stream: [], message: { id: `a${number}`, role: 'assistant',
      source: { kind: 'model', provider: 'test', model: 'example' }, content: [{ type: 'text', text: `answer ${number}` }] } } },
    { type: 'step/end', data: step },
    { type: 'turn/end', data: { turn: number, reason: { kind: 'completed' } } },
  ] as unknown as Omit<SessionEvent, 'seq' | 'time'>[]
}

/**
 * Creates Session data the way DSH's persisted `sessionData` does: storage through `sessionPersistence` as its caller's
 * context resolves it; a fork source is stored at creation (0.3 `events`, 0.4 `continuation` after a read of the
 * parent), any other seed by the first `flush`, which `createFromData` runs before the Session enters the store.
 */
class HostData extends Service {
  constructor(ctx: Context) { super(ctx, 'sessionData') }
  async create(header: SessionHeader, options: SessionDataCreateOptions) {
    const persistence = this.ctx.get('sessionPersistence') as SessionPersistence
    const handle = await persistence.create(header, { inheritedEventCount: options.inheritedEventCount!,
      // DSH 0.3 stores `events` (the whole seed), 0.4 `continuation` (the events after `endSeq`).
      ...options.parentSource === undefined ? {} : { parentSource: { ...options.parentSource, events: options.seed!,
        continuation: options.seed!.slice(options.parentSource.endSeq) } as never } })
    const pending = options.parentSource === undefined ? options.seed ?? [] : []
    return { header, flush: async () => { if (pending.length > 0) await handle.append(pending) }, close: () => handle.close() }
  }
}

test('Branch into a new conversation under a Topic answer stores an ordinary conversation in the host root, not in Citer\'s', async t => {
  const home = await mkdtemp(join(tmpdir(), 'citer-fork-test-'))
  const root = new Context()
  const hostBackend = root.plugin(Backend, { root: join(home, 'sessions'), compression: 'none' })
  const data = root.plugin(HostData)
  await hostBackend.await(); await data.await()
  let scope!: Context, hostSessionData!: HostSessionData
  const citer = root.plugin({ name: 'citer-under-test', apply: (ctx: Context) => {
    mountTopicPersistence(ctx, join(home, 'citeciter', 'topics'), (inner, host) => { scope = inner; hostSessionData = host })
  } })
  await citer.await()
  for (let i = 0; i < 50 && scope === undefined; i++) await new Promise(resolve => setTimeout(resolve, 10))
  t.after(async () => { await citer.dispose(); await data.dispose(); await hostBackend.dispose(); await rm(home, { recursive: true, force: true }) })

  const citerPersistence = scope.get('sessionPersistence') as SessionPersistence
  const hostPersistence = root.get('sessionPersistence') as SessionPersistence
  const conversation = `session-${randomUUID()}`, topicId = SessionId(`session-${randomUUID()}`)
  const stored = await citerPersistence.create(buildSessionHeader(topicId, { cwd: join(home, 'older folder'), parentSession: SessionId(conversation), origin: 'side' }))
  const events = [...turn(1, 'first'), ...turn(2, 'second')].map((row, seq) => ({ ...row, seq, time: seq + 1 })) as SessionEvent[]
  await stored.append(events)
  await stored.close()

  const warnings: string[] = []
  // As in the Topic runtime: state reads through the service as the domain sees it, the fork through the host root's.
  const topic = await openTopicData(citerPersistence, scope.get('sessionData') as SessionDataService, topicId,
    { sessionData: hostSessionData, cwdOf: async id => id === conversation ? home : undefined, warn: message => { warnings.push(message) } })
  try {
    const childId = SessionId(`session-${randomUUID()}`)
    const child = await topic.data.fork(childId, { at: SessionSeq(5), meta: {} }) // turn/end of the first answer
    assert.equal(child.header.id, childId)
    assert.equal(child.header.cwd, home, 'the folder of the Topic\'s conversation, so DSH can put the branch into its Workspace')
    assert.equal(child.header.origin, undefined, 'the child is no side conversation')
    assert.equal(child.header.parentSession, undefined, 'the child is no Topic of the conversation')
    await child.flush(); await child.close()

    const opened = await hostPersistence.open(childId, 'read')
    try {
      const read = await opened.read()
      assert.deepEqual(read.events.slice(0, 6).map(event => event.type), events.slice(0, 6).map(event => event.type))
      assert.equal(read.events[6]?.type, 'session/end-seed', 'the host root holds the history up to that answer')
      assert.equal(read.events.filter(event => event.type === 'session/end-seed').length, 1, 'one inherited marker')
      assert.equal(read.events.length, 7)
    } finally { await opened.close() }
    assert.equal(await citerPersistence.stat(childId), undefined, 'nothing of the child in Citer\'s root')
    assert.equal((await readdir(join(home, 'citeciter', 'topics'), { recursive: true })).filter(name => String(name).includes(childId)).length, 0)
    assert.deepEqual(warnings, [])

    // DSH's fork subagent (dsh-subagent `childSessionMeta`): lineage and folder stay as DSH gave them.
    const helper = await topic.data.readonlyView().fork(SessionId(`session-${randomUUID()}`), { at: SessionSeq(11), meta: { cwd: join(home, 'older folder'), parentSession: topicId, origin: 'subagent' } })
    assert.deepEqual([helper.header.cwd, helper.header.parentSession, helper.header.origin], [join(home, 'older folder'), topicId, 'subagent'])
    await helper.close()

    await assert.rejects(topic.data.fork(SessionId(`session-${randomUUID()}`), { at: SessionSeq(99), meta: {} }))
    assert.match(warnings.join('\n'), /could not branch Topic .* at event 99/u, 'a failed branch leaves a line in the host log')
  } finally { await topic.data.close() }
})
