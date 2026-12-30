import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { Config } from '../src/host/settings.ts'
import { TopicRuntime } from '../src/host/topics.ts'

const signal = new AbortController().signal
const settle = () => new Promise(resolve => setTimeout(resolve, 20))
const SOURCE = 'session-source'

/** A host with a subagent and a jobs service whose work the test sets by hand. */
async function host(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'citer-work-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const model = { provider: 'p', model: 'm' }
  const listeners = new Map<string, (...args: any[]) => any>()
  const work = { subagents: 0, jobs: [] as { owner?: string; status: string }[] }
  const drained: string[] = [], disposed: string[] = [], warnings: string[] = []
  const stored = new Set<string>()
  const sessions = new Map<string, unknown>([[SOURCE, { header: { cwd: root }, requestHeader: () => ({ config: model }) }]])
  const services: Record<string, unknown> = {
    subagents: { capacityOf: () => ({ running: work.subagents }), async drainDescendants(agents: { session: { id: string } }[]) { drained.push(...agents.map(agent => agent.session.id)) } },
    jobs: { list: () => work.jobs },
  }
  const ctx = {
    on(name: string, handler: (...args: any[]) => any) { listeners.set(name, handler) }, get: (name: string) => services[name],
    logger: { warn: (...args: unknown[]) => warnings.push(args.join(' ')), info() {} },
    sessions: { get: (id: string) => sessions.get(id) }, llm: { isModelInCatalog: () => true }, sessionData: {},
    sessionProjections: { getProjections: () => ({ values: {} }) }, sessionTitle: { get() {}, rename() {} },
    sessionPersistence: {
      stat: (id: string) => stored.has(id) ? { id } : undefined, create: (header: { id: string }) => { stored.add(header.id); return { close() {} } },
      open: (id: string) => ({ header: { id, cwd: root }, inheritedEventCount: 0, read: () => ({ events: [], eventState: 'snapshot' }), close() {} }),
    },
    agents: { get() {}, turnBoundaryOf: () => ({ lastTurn: 0, openTurnStartSeq: null }),
      async createFromData(data: { header: { id: string }; close(): Promise<void> }) {
        const agent = { session: { id: data.header.id }, status: 'idle', model: { current: () => model }, followup() {} }
        return { agent, async dispose() { disposed.push(agent.session.id); await data.close() } }
      } },
  } as unknown as Context
  const config = { root, topicPermission: { get: () => 'read-only' }, topicModel: { get: () => '' }, residencyGraceMs: { get: () => 0 } } as Config
  const runtime = new TopicRuntime(ctx, config)
  t.after(() => runtime.close())
  const { topicId } = await runtime.prepare({ sourceId: SOURCE, target: 'new' }, undefined, signal)
  const event = (type: string) => { listeners.get('session/event')!({ id: topicId }, { type, seq: 0, time: 0, data: {} } as unknown as SessionEvent) }
  const resolveAgent = (id: string) => listeners.get('schedule/resolve-agent')!(id, async () => 'the host') as Promise<unknown>
  return { runtime, topicId, work, sessions, drained, disposed, warnings, event, resolveAgent }
}

test('closing the tab of a Topic waits for its subagents and background jobs', async t => {
  const { runtime, topicId, work, disposed, drained, event } = await host(t)
  work.subagents = 1
  ;(await runtime.acquire(topicId, signal)).release()
  await settle()
  assert.deepEqual(disposed, [], 'a subagent is at work')
  work.subagents = 0
  work.jobs = [{ owner: topicId, status: 'running' }]
  event('job/settled')
  await settle()
  assert.deepEqual(disposed, [], 'another job is still running')
  work.jobs = [{ owner: topicId, status: 'completed' }, { owner: 'session-other', status: 'running' }, { status: 'running' }]
  event('job/settled')
  await settle()
  assert.deepEqual(disposed, [topicId], 'only its own running work holds a Topic')
  assert.deepEqual(drained, [topicId], 'leftover subagents stop with it')
})

test('a scheduled message finds a closed Topic; an archived one refuses it as DSH does; other Sessions and deleted Topics stay with the host', async t => {
  const { runtime, topicId, resolveAgent } = await host(t)
  assert.equal(await resolveAgent(SOURCE), 'the host')
  assert.equal(runtime.resident(topicId), undefined)
  const agent = await resolveAgent(topicId) as { session: { id: string } }
  assert.equal(agent.session.id, topicId)
  assert.equal(runtime.resident(topicId), agent, 'it stays until the message has opened its turn')
  await runtime.archive({ topicId, archived: true })
  await assert.rejects(resolveAgent(topicId), { code: 'schedule/target-archived' }, 'an archived Topic would spend tokens out of sight')
  await runtime.delete({ topicId, confirm: topicId })
  assert.equal(await resolveAgent(topicId), 'the host')
})

test('a subagent of a Topic counts as the Topic for uploads, a subagent of another conversation does not', async t => {
  const { runtime, topicId, sessions } = await host(t)
  sessions.set('child', { header: { origin: 'subagent', parentSession: topicId } })
  sessions.set('grandchild', { header: { origin: 'subagent', parentSession: 'child' } })
  sessions.set('foreign', { header: { origin: 'subagent', parentSession: SOURCE } })
  sessions.set('loop', { header: { origin: 'subagent', parentSession: 'loop' } })
  assert.deepEqual([topicId, 'child', 'grandchild', 'foreign', 'loop', SOURCE, 'unknown'].map(id => runtime.ofTopic(id)), [true, true, true, false, false, false, false])
})

test('a document opened without a question returns to its Topic; only the first time, or a new one asked for, makes a Topic named after it', async t => {
  const { runtime } = await host(t)
  const document = { documentId: randomUUID(), revision: 'a'.repeat(64), title: 'papers/plos-social.pdf' }
  const open = (target: 'active' | 'new', patch = {}) => runtime.prepare({ sourceId: SOURCE, target, document: { ...document, ...patch } }, undefined, signal)
  const first = await open('active')
  assert.equal(first.created, true)
  const row = runtime.topic(first.topicId)!
  assert.equal(row.title, 'plos-social')
  assert.deepEqual(row.document, document)
  assert.deepEqual(await open('active'), { topicId: first.topicId, created: false })
  assert.notEqual((await open('active', { documentId: randomUUID() })).topicId, first.topicId, 'another document has its own Topic')
  const wanted = await open('new')
  assert.notEqual(wanted.topicId, first.topicId)
  assert.equal((await open('active')).topicId, wanted.topicId, 'the Topic used last wins')
})
