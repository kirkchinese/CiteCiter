/** Product rules 7 to 9: what a new Topic takes over from a conversation, and a Topic that stands beside none. */
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { Config } from '../src/host/settings.ts'
import { TopicRuntime } from '../src/host/topics.ts'

const PRESETS: Record<string, { sandbox: string }> = {
  'read-only': { sandbox: 'read-only' }, 'workspace-write': { sandbox: 'workspace-write' }, full: { sandbox: 'danger-full-access' },
}

test('a new Topic takes the permission, the model and the effort of its conversation, also of a closed one', async () => {
  const root = await mkdtemp(join(tmpdir(), 'citer-permission-'))
  let setting = 'inherit', effort = 'inherit', open = true, preset = 'full', mounted = true
  const recorded: string[] = [], warnings: string[] = []
  const listeners = new Map<string, (...args: never[]) => unknown>(), headers = new Map<string, unknown>()
  const source = { header: { cwd: root }, seq: 0, readEvents: () => ({ events: [] }), requestHeader: () => undefined }
  const presets = {
    current: () => preset,
    resolve(name: string) { const spec = PRESETS[name]; if (!spec) throw new Error(`unknown preset ${name}`); return spec },
    set(_session: unknown, name: string) { recorded.push(`preset ${name}`) },
  }
  const services: Record<string, unknown> = { sandboxPolicy: { resolve: () => ({ mode: 'workspace-write' }) } }
  const get = (name: string) => name === 'permissionPresets' ? mounted ? presets : undefined : services[name]
  const models: unknown[] = [], tools: string[] = []
  const ctx = {
    on(name: string, listener: (...args: never[]) => unknown) { listeners.set(name, listener) }, get,
    logger: { info() {}, warn: (...args: unknown[]) => warnings.push(args.join(' ')) },
    sessions: { get: (id: string) => id === 'main' && open ? source : undefined }, llm: { isModelInCatalog: () => true,
      resolveModelInfo: async (provider: string) => provider === 'chosen' ? { reasoning: { efforts: [{ id: 'off' }, { id: 'low' }, { id: 'high' }] } } : {} },
    agentDefaultModel: { currentSelection: () => ({ provider: 'default', model: 'default' }) },
    sessionQuery: { observeSession: async () => ({ header: source.header, [Symbol.dispose]() {},
      projections: { values: { permissions: { currentValue: preset }, modelSelection: { lastUsed: null, next: { provider: 'chosen', model: 'there' } } } } }) },
    sessionData: {}, sessionProjections: { getProjections: () => ({ values: {} }) }, sessionTitle: { get() {}, rename() {} },
    sessionPersistence: {
      stat: (id: string) => headers.get(id), create(header: { id: string }) { headers.set(header.id, header); return { close() {} } },
      open: (id: string) => ({ header: headers.get(id), inheritedEventCount: 0, read: () => ({ events: [], eventState: 'snapshot' }), close() {} }),
    },
    agents: { get() {}, turnBoundaryOf: () => ({ lastTurn: 0, openTurnStartSeq: null }),
      async createFromData(data: { header: { id: string }; close(): Promise<void> }, options: { setup: (...args: unknown[]) => Promise<void> }) {
        const session = { id: data.header.id, header: data.header, append(type: string, value: { mode?: string }) { if (type === 'sandbox/mode') recorded.push(`sandbox ${value.mode}`) } }
        const agent = { session, status: 'idle', model: { current: () => undefined, select(model: unknown) { models.push(model) } } }
        await options.setup({ on() {}, get, plugin() {}, isolate: () => ({ plugin() {} }), logger: ctx.logger,
          tools: { setRoot() {}, register(tool: { name: string }) { tools.push(tool.name) }, get: () => ({}) }, systemPrompt: { section() {}, getSectionOrder: () => 0 } }, agent)
        return { agent, dispose: () => data.close() }
      } },
  }
  const config = { root, topicPermission: { get: () => setting }, topicEffort: { get: () => effort }, topicModel: { get: () => '' }, residencyGraceMs: { get: () => 0 } } as unknown as Config
  const runtime = new TopicRuntime(ctx as unknown as Context, config)
  const signal = AbortSignal.timeout(20_000)
  const run = async (topicId: string): Promise<string[]> => {
    recorded.length = 0; tools.length = 0
    await (listeners.get('schedule/resolve-agent') as (id: string, next: () => unknown) => Promise<unknown>)(topicId, () => assert.fail('a Topic is Citer’s'))
    return [...recorded]
  }
  const start = async (): Promise<string[]> => run(await runtime.createTopic('main', 'Topic', signal))
  try {
    assert.deepEqual(await start(), ['preset full'], 'the open conversation’s preset, which also says who approves')
    open = false
    assert.deepEqual(await start(), ['preset full'], 'a closed conversation is read for it')
    assert.deepEqual(models.at(-1), { provider: 'chosen', model: 'there' }, 'and for its model')
    preset = 'custom'
    assert.deepEqual(await start(), ['sandbox read-only'], 'a closed conversation without a named preset is not guessed')
    open = true
    assert.deepEqual(await start(), ['sandbox workspace-write'], 'an open one still has its sandbox')
    preset = 'full'; mounted = false
    assert.deepEqual(await start(), ['sandbox workspace-write'], 'a DSH without presets')
    mounted = true; setting = 'read-only'
    assert.deepEqual(await start(), ['sandbox read-only'])

    // DSH gives its unused session to the next conversation, whatever that is about; a Topic made on the page must not follow it there.
    const make = async (input: object) => (await runtime.prepare({ sourceId: 'main', target: 'new', ...input } as never, undefined, signal)).topicId
    const beside = await make({}), alone = await make({ standalone: true })
    assert.equal(runtime.rows.active('main'), beside, 'quotes of the conversation never go into it')
    assert.equal(await make({ target: 'active' }), beside)
    assert.equal(runtime.topic(alone)?.standalone, true)
    await run(beside); assert(tools.includes('read_source_session'))
    await run(alone); assert(!tools.includes('read_source_session'), 'it has no source conversation to read')
    const document = { documentId: '3f1c9a52-6f0e-4b59-9d3a-2f1f0c1d2e3f', revision: 'a'.repeat(64), title: 'Paper.pdf' }
    const reading = await make({ standalone: true, document })
    assert.equal(await make({ standalone: true, target: 'active', document }), reading)
    assert.notEqual(await make({ target: 'active', document }), reading, 'the conversation gets a Topic of its own for the document')

    setting = 'inherit'; open = false; effort = 'low'
    await start()
    assert.deepEqual(models.at(-1), { provider: 'chosen', model: 'there', reasoningEffort: 'low' }, 'the effort setting, where the model offers it')
    open = true
    await start()
    assert.deepEqual(models.at(-1), { provider: 'default', model: 'default' }, 'a model without that effort keeps its own')
    assert.deepEqual(warnings, [])
  } finally {
    await runtime.close()
    await rm(root, { recursive: true, force: true })
  }
})
