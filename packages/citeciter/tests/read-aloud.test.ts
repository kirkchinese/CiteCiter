import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Context, Service } from '@deepseek-ai/cordis'
import { buildSessionHeader, SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'
import * as Backend from '@deepseek-ai/dsh-session-persistence-jsonl'
import { mountTopicPersistence } from '../src/host/persistence.ts'
import { mountReadAloud, READ_ALOUD_PACKAGE, type TopicReadAloud } from '../src/host/read-aloud/speech.ts'

interface Target { sessionId: string; messageId: string }

/** The host's live conversations, as `sessions` gives them; `flush` is where a live Session's newest events reach its store. */
class StandInSessions extends Service {
  readonly live = new Map<string, { seq: number }>()
  readonly flushed: string[] = []
  constructor(ctx: Context) { super(ctx, 'sessions') }
  get(id: string) { return this.live.get(id) }
  async flush(session: { seq: number }) { for (const [id, value] of this.live) if (value === session) this.flushed.push(id) }
}

/**
 * Stands in for the bundle's controller (`dsh-read-aloud/src/index.ts`, `reply()`): a live Session is flushed and a
 * stored one looked up, and either is then opened through `sessionPersistence` as its own context resolves it.
 */
class StandInReadAloud extends Service {
  readonly config: { segmentSeconds: number; dispatchBelowSeconds: number }
  constructor(ctx: Context, config: { segmentSeconds: number; dispatchBelowSeconds: number }) { super(ctx, 'readAloud'); this.config = config }
  async plan(target: Target, signal: AbortSignal) {
    signal.throwIfAborted()
    const sessions = this.ctx.get('sessions') as unknown as StandInSessions, persistence = this.ctx.get('sessionPersistence') as SessionPersistence
    const live = sessions.get(target.sessionId)
    if (live === undefined && await persistence.stat(SessionId(target.sessionId)) === undefined) {
      throw Object.assign(new Error('The Session holds no such assistant message'), { isDSHRemoteError: true, code: 'readAloud/message-not-found', details: { reason: 'message-not-found' } })
    }
    if (live !== undefined) await sessions.flush(live)
    const handle = await persistence.open(SessionId(target.sessionId), 'read')
    await handle.close()
    return { seq: 3, segments: [{ start: 0, end: 5 }], dispatchBelowMs: this.config.dispatchBelowSeconds * 1000, sampleRate: 24_000, voice: 'v1' }
  }
  async *synthesize(request: Target & { start: number }) { yield { pcm: `${request.messageId}:${request.start}` } }
}

class StandInLoader extends Service {
  readonly rows: { options: { id: string; name: string }; fiber?: unknown; moduleNamespace?: unknown }[] = []
  constructor(ctx: Context) { super(ctx, 'loader') }
  entries() { return this.rows }
  unwrapExports(exports: { default?: unknown }) { return exports.default }
}

const settle = async (check: () => boolean): Promise<void> => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise(resolve => setTimeout(resolve, 10))
  assert.ok(check())
}
const notFound = (error: unknown) => (error as { code?: unknown }).code === 'readAloud/message-not-found'

test('a Topic\'s answer is read by Citer\'s instance of the host\'s controller, live or stored, with the host row\'s pacing', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'citer-read-aloud-test-'))
  const root = new Context()
  const hostBackend = root.plugin(Backend, { root: join(home, 'sessions'), compression: 'none' })
  const loader = root.plugin(StandInLoader), sessionsFiber = root.plugin(StandInSessions)
  await hostBackend.await(); await loader.await(); await sessionsFiber.await()
  const rows = (root.get('loader') as unknown as StandInLoader).rows, sessions = root.get('sessions') as unknown as StandInSessions

  const host = root.plugin(StandInReadAloud, { segmentSeconds: 30, dispatchBelowSeconds: 15 })
  const row = { options: { id: 'read-aloud', name: READ_ALOUD_PACKAGE }, fiber: host, moduleNamespace: { default: StandInReadAloud } }
  ;(host as unknown as { ctx: { fiber: { entry: unknown } } }).ctx.fiber.entry = row
  await host.await()
  rows.push(row)

  let scope!: Context, reading!: TopicReadAloud
  const citer = root.plugin({ name: 'citer-under-test', apply: (ctx: Context) => {
    mountTopicPersistence(ctx, join(home, 'citeciter', 'topics'), (inner) => { scope = inner; reading = mountReadAloud(inner) })
  } })
  await citer.await()
  t.after(async () => { await citer.dispose(); await host.dispose(); await sessionsFiber.dispose(); await loader.dispose(); await hostBackend.dispose(); await rm(home, { recursive: true, force: true }) })
  await settle(() => reading?.running === true)

  const topicId = SessionId(`session-${randomUUID()}`)
  const stored = await (scope.get('sessionPersistence') as SessionPersistence).create(buildSessionHeader(topicId, { cwd: home, origin: 'side' }))
  await stored.append([{ seq: 0, time: 1, type: 'turn/start', data: { turn: 1 } }] as unknown as SessionEvent[])
  await stored.close()
  const signal = new AbortController().signal
  const target = { sessionId: topicId, messageId: 'm1' }

  await assert.rejects((root.get('readAloud') as StandInReadAloud).plan(target, signal), notFound, 'the host\'s instance cannot see a Topic, which is the fault')
  assert.equal((await reading.plan(target, signal)).dispatchBelowMs, 15_000, 'an unloaded Topic is found in Citer\'s root, paced by the host row')
  sessions.live.set(topicId, { seq: 1 })
  await reading.plan(target, signal)
  assert.deepEqual(sessions.flushed, [topicId], 'a live Topic is flushed before it is read')
  const frames = []
  for await (const frame of reading.synthesize({ ...target, seq: 3, voice: 'v1', start: 0, end: 5 }, signal)) frames.push(frame)
  assert.deepEqual(frames, [{ pcm: 'm1:0' }])
  await assert.rejects(reading.plan({ sessionId: 'session-missing', messageId: 'm1' }, signal), notFound, 'the controller\'s own failures keep their codes')

  await host.update({ segmentSeconds: 30, dispatchBelowSeconds: 5 })
  assert.equal((await reading.plan(target, signal)).dispatchBelowMs, 5000, 'a changed row restarts Citer\'s instance with its configuration')

  await host.dispose()
  await settle(() => !reading.running)
  await assert.rejects(reading.plan(target, signal), /not available/u)
})

test('without the bundle nothing is mounted and a Topic\'s reading is refused', async (t) => {
  const root = new Context()
  const home = await mkdtemp(join(tmpdir(), 'citer-read-aloud-test-'))
  let reading!: TopicReadAloud, scope!: Context
  const citer = root.plugin({ name: 'citer-under-test', apply: (ctx: Context) => {
    mountTopicPersistence(ctx, join(home, 'topics'), (inner) => { scope = inner; reading = mountReadAloud(inner) })
  } })
  await citer.await()
  t.after(async () => { await citer.dispose(); await rm(home, { recursive: true, force: true }) })
  await settle(() => reading !== undefined)
  assert.equal(reading.running, false)
  assert.equal(scope.get('readAloud'), undefined)
  await assert.rejects(reading.plan({ sessionId: 'session-x', messageId: 'm' }, new AbortController().signal), /not available/u)
})
