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
import { CONSUMER_PACKAGE, mountReasoningTranslation, ReasoningTranslationError, TRANSLATOR_PACKAGE, type ReasoningTranslation } from '../src/host/reasoning/mirror.ts'

/**
 * Stands in for the bundle's translator: like the real one it finds the conversation through `sessionPersistence` as its
 * own context resolves it, and refuses a conversation that store does not have.
 */
class StandInTranslator extends Service {
  readonly config: { prefix: string }
  constructor(ctx: Context, config: { prefix: string }) { super(ctx, 'translator'); this.config = config }
  resolve(request: { text: string; provider: string; targetLanguage: string; sessionId: SessionId }) { return request }
  async translate(spec: { text: string; targetLanguage: string; sessionId: SessionId }, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted()
    const persistence = this.ctx.get('sessionPersistence') as SessionPersistence
    if (await persistence.stat(spec.sessionId) === undefined) throw new Error('TRANSLATION_SESSION_REQUIRED')
    return `${this.config.prefix}${spec.targetLanguage}:${spec.text}`
  }
}

/** The loader's view of the two rows of the bundle, as `loader.entries()` lists them. */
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

test('a Topic\'s reasoning is translated by Citer\'s instance of the host\'s translator, which follows the host\'s row', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'citer-reasoning-test-'))
  const root = new Context()
  const hostBackend = root.plugin(Backend, { root: join(home, 'sessions'), compression: 'none' })
  const loader = root.plugin(StandInLoader)
  await hostBackend.await(); await loader.await()
  const rows = (root.get('loader') as unknown as StandInLoader).rows

  const choices = { provider: 'bing', targetLanguage: 'auto' }
  const consumer = root.plugin({ name: 'stand-in-consumer', apply: () => {} })
  await consumer.await()
  Object.defineProperty(consumer, 'effectiveConfig', { value: {
    provider: { get: () => choices.provider }, targetLanguage: { get: () => choices.targetLanguage } } })
  rows.push({ options: { id: 'cot-translation', name: CONSUMER_PACKAGE }, fiber: consumer })

  const hostTranslator = root.plugin(StandInTranslator, { prefix: 'A:' })
  const row = { options: { id: 'translator', name: TRANSLATOR_PACKAGE }, fiber: hostTranslator, moduleNamespace: { default: StandInTranslator } }
  // The loader marks the fiber that state changes report with its entry.
  ;(hostTranslator as unknown as { ctx: { fiber: { entry: unknown } } }).ctx.fiber.entry = row
  await hostTranslator.await()
  rows.push(row)

  let scope!: Context, translation!: ReasoningTranslation
  const citer = root.plugin({ name: 'citer-under-test', apply: (ctx: Context) => {
    mountTopicPersistence(ctx, join(home, 'citeciter', 'topics'), (inner) => { scope = inner; translation = mountReasoningTranslation(inner) })
  } })
  await citer.await()
  t.after(async () => { await citer.dispose(); await hostTranslator.dispose(); await consumer.dispose(); await loader.dispose(); await hostBackend.dispose(); await rm(home, { recursive: true, force: true }) })
  await settle(() => translation?.running === true)

  const topicId = SessionId(`session-${randomUUID()}`)
  const stored = await (scope.get('sessionPersistence') as SessionPersistence).create(buildSessionHeader(topicId, { cwd: home, origin: 'side' }))
  await stored.append([{ seq: 0, time: 1, type: 'turn/start', data: { turn: 1 } }] as unknown as SessionEvent[])
  await stored.close()
  const signal = new AbortController().signal
  const ask = (input: { provider?: string; targetLanguage?: string } = {}) => translation.translate({ topicId, text: 'thinking', targetLanguage: 'zh', ...input }, signal)

  assert.equal(await ask(), 'A:zh:thinking', 'Citer\'s instance finds the Topic in Citer\'s root')
  assert.equal((root.get('translator') as StandInTranslator).config.prefix, 'A:', 'the host keeps its own translator')
  await assert.rejects((root.get('translator') as StandInTranslator).translate({ text: 'x', targetLanguage: 'zh', sessionId: topicId }, signal),
    /TRANSLATION_SESSION_REQUIRED/u, 'the host\'s instance cannot see a Topic, which is the fault this mirrors around')

  await assert.rejects(ask({ provider: 'google' }), (error: unknown) => error instanceof ReasoningTranslationError && error.reason === 'preferences')
  choices.targetLanguage = 'ja'
  await assert.rejects(ask(), (error: unknown) => error instanceof ReasoningTranslationError && error.reason === 'preferences')
  assert.equal(await ask({ targetLanguage: 'ja' }), 'A:ja:thinking', 'the bundle\'s language setting applies')
  choices.targetLanguage = 'auto'

  await hostTranslator.update({ prefix: 'B:' })
  assert.equal(await ask(), 'B:zh:thinking', 'a changed row restarts Citer\'s instance with its configuration')

  await hostTranslator.dispose()
  await settle(() => !translation.running)
  await assert.rejects(ask(), (error: unknown) => error instanceof ReasoningTranslationError && error.reason === 'unavailable')
})

test('without the bundle nothing is mounted and a Topic\'s request is refused', async (t) => {
  const root = new Context()
  const home = await mkdtemp(join(tmpdir(), 'citer-reasoning-test-'))
  let translation!: ReasoningTranslation, scope!: Context
  const citer = root.plugin({ name: 'citer-under-test', apply: (ctx: Context) => {
    mountTopicPersistence(ctx, join(home, 'topics'), (inner) => { scope = inner; translation = mountReasoningTranslation(inner) })
  } })
  await citer.await()
  t.after(async () => { await citer.dispose(); await rm(home, { recursive: true, force: true }) })
  await settle(() => translation !== undefined)
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(translation.running, false)
  assert.equal(scope.get('translator'), undefined)
  await assert.rejects(translation.translate({ topicId: `session-${randomUUID()}`, text: 'x', targetLanguage: 'zh' }, new AbortController().signal),
    (error: unknown) => error instanceof ReasoningTranslationError && error.reason === 'unavailable')
})
