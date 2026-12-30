import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Context, Service } from '@deepseek-ai/cordis'
import { buildSessionHeader, SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import type { SessionDataService } from '@deepseek-ai/dsh-session-data'
import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'
import { Session } from '@deepseek-ai/dsh-session-store'
import { mountTopicPersistence } from '../src/host/persistence.ts'
import { openTopicData } from '../src/host/topic-session-data.ts'

/** The host `sessionData` service as far as Topic data uses it here: nothing is forked. */
class HostData extends Service {
  constructor(ctx: Context) { super(ctx, 'sessionData') }
}

const answered = [
  { type: 'turn/start', data: { turn: 1 } },
  { type: 'user/message', surfaceOp: 'append', data: { id: 'u1', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'why?' }] } },
  { type: 'step/start', data: { turn: 1, step: 1 } },
  { type: 'assistant/message', surfaceOp: 'append', data: { turn: 1, step: 1, stream: [], message: { id: 'a1', role: 'assistant',
    source: { kind: 'model', provider: 'test', model: 'example' }, content: [{ type: 'text', text: 'because' }] } } },
  { type: 'step/end', data: { turn: 1, step: 1 } },
  { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
].map((row, seq) => ({ ...row, seq, time: seq + 1 })) as unknown as SessionEvent[]

// A stored Topic starts its Agent with no `mode`: DSH 0.3's loop then constructs the Session with an undefined mode,
// DSH 0.4's with `create` (it rejects `restore`). Both must store the same log as the former `restore` did.
for (const mode of [undefined, 'create', 'restore'] as const) {
  test(`a stored Topic reopened twice keeps one end-seed marker (Session mode ${mode ?? 'none'})`, async t => {
    const home = await mkdtemp(join(tmpdir(), 'citer-reopen-test-'))
    const root = new Context()
    const data = root.plugin(HostData)
    await data.await()
    let scope: Context | undefined
    const citer = root.plugin({ name: 'citer-under-test', apply: (ctx: Context) => {
      mountTopicPersistence(ctx, join(home, 'topics'), (inner) => { scope = inner })
    } })
    await citer.await()
    for (let i = 0; i < 50 && scope === undefined; i++) await new Promise(resolve => setTimeout(resolve, 10))
    t.after(async () => { await citer.dispose(); await data.dispose(); await rm(home, { recursive: true, force: true }) })
    assert(scope)
    const persistence = scope.get('sessionPersistence') as SessionPersistence
    const service = scope.get('sessionData') as SessionDataService
    const id = SessionId(`session-${randomUUID()}`)
    const stored = await persistence.create(buildSessionHeader(id, { cwd: home, parentSession: SessionId(`session-${randomUUID()}`), origin: 'side' }))
    await stored.append(answered)
    await stored.close()
    const host = { sessionData: () => undefined, cwdOf: async () => undefined, warn: (message: string) => { assert.fail(message) } }

    for (let open = 0; open < 2; open++) {
      const { data: topic } = await openTopicData(persistence, service, id, host)
      Session.fromData(topic, { mode: mode as 'create' | 'restore' })
      await topic.flush()
      await topic.close()
    }
    const read = await persistence.open(id, 'read')
    try {
      const { events } = await read.read()
      assert.deepEqual(events.slice(0, answered.length).map(event => event.type), answered.map(event => event.type), 'the answered turn is unchanged')
      assert.deepEqual(events.slice(answered.length).map(event => event.type), ['session/end-seed'], 'one marker, not one per reopening')
      assert.equal(read.inheritedEventCount, 0)
    } finally { await read.close() }
  })
}
