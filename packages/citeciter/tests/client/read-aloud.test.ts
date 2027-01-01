/// <reference types="node" />
/** DSH's read-aloud inside a Topic: Citer's shadows of the bundle's entries, its reader, and the window's one voice. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createContext, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Context } from '@deepseek-ai/cordis'
import { READ_ALOUD_MODULE, registerReadAloud, topicShadow } from '../../src/client/topic/read-aloud.ts'
import { TopicReader, type PcmPlayer } from '../../src/client/topic/topic-reader.ts'
import { claimVoice, releaseVoice, setOutsideVoice } from '../../src/client/voice.ts'

interface Options { name?: string; priority?: number; id?: string; key?: string; order?: number }
interface Entry { component: unknown; options: Options; inject?: unknown; locale?: string; module?: string }

/** The ledgers of several list slots as DSH's slot core keeps them: sorted by priority, one entry per id and priority. */
function ledgers() {
  const slots = new Map<string, Entry[]>(), listeners = new Map<string, Set<() => void>>(), cleanups: (() => void)[] = []
  const of = (name: string) => slots.get(name) ?? []
  const notify = (name: string) => { for (const listener of [...listeners.get(name) ?? []]) listener() }
  const add = (name: string, entry: Entry) => {
    if (of(name).some(other => other.options.id === entry.options.id && other.options.key === entry.options.key && (other.options.priority ?? 0) === (entry.options.priority ?? 0))) throw new Error('occupied')
    slots.set(name, [...of(name), entry].sort((a, b) => (a.options.priority ?? 0) - (b.options.priority ?? 0)))
    notify(name)
    return () => { if (!of(name).includes(entry)) return; slots.set(name, of(name).filter(other => other !== entry)); notify(name) }
  }
  const service = {
    entries: (name: string) => of(name),
    subscribe: (name: string, listener: () => void) => { const set = listeners.get(name) ?? new Set(); set.add(listener); listeners.set(name, set); return () => { set.delete(listener) } },
    register: ({ name, inject, locale, ...options }: Options & { name: string; inject?: unknown; locale?: string }, component: unknown) =>
      add(name, { component, options, inject, ...locale === undefined ? {} : { locale }, module: '@kirkchinese/dsh-citeciter' }),
    inject: (_name: string, callback: () => () => void) => { cleanups.push(callback()); return () => {} },
  }
  return { slots: service as unknown as Context['slots'], add, of, unload: () => { for (const cleanup of cleanups.splice(0)) cleanup() } }
}

/** The bundle's reader store and verbs, as its entries inject them. */
function bundle() {
  let state: { reading: unknown; sample: unknown } = { reading: null, sample: null }
  const listeners = new Set<() => void>()
  const calls: string[] = []
  const store = { getSnapshot: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
  const set = (next: typeof state) => { state = next; for (const listener of [...listeners]) listener() }
  const Action = () => null, Notice = () => null, Settings = () => null
  const entries = {
    action: { component: Action, options: { id: 'read-aloud', order: 20 }, locale: 'readAloud', module: READ_ALOUD_MODULE,
      inject: (sessionId: string) => ({ hooks: { reader: store, readAloudStatus: store }, toggle: () => { calls.push(`toggle ${sessionId}`) } }) },
    notice: { component: Notice, options: { id: 'read-aloud-notice', order: 3 }, locale: 'readAloud', module: READ_ALOUD_MODULE,
      inject: (sessionId: string) => ({ hooks: { reader: store }, leave: () => { calls.push(`leave ${sessionId}`); set({ ...state, reading: null }) }, dismissNotice: () => {} }) },
    settings: { component: Settings, options: { key: '@deepseek-ai/dsh-read-aloud-bundle' }, module: READ_ALOUD_MODULE,
      inject: () => ({ stopSample: () => { calls.push('stopSample'); set({ ...state, sample: null }) } }) },
  }
  return { entries, calls, set, get listeners() { return listeners.size } }
}

const noPorts = { plan: async () => { throw new Error('unused') }, synthesize: async function* () { /* unused */ } }

test('both entries get a shadow in their own cell, one priority lower, with the bundle\'s inject, locale and order; it leaves with them', () => {
  const l = ledgers(), b = bundle()
  registerReadAloud(l.slots, noPorts, createContext<{ topicId: string } | null>(null))
  const dropAction = l.add('conversation.chat.assistant-actions', b.entries.action)
  l.add('conversation.chat.assistant-actions', { component: () => null, options: { id: 'copy', order: 10 }, inject: () => ({}), module: '@deepseek-ai/dsh-client-ui-chat' })
  l.add('conversation.input.overlay', b.entries.notice)
  const [shadow] = l.of('conversation.chat.assistant-actions')
  assert.deepEqual(shadow!.options, { priority: -1, id: 'read-aloud', order: 20 })
  assert.equal(shadow!.inject, b.entries.action.inject)
  assert.equal(shadow!.locale, 'readAloud')
  assert.equal(l.of('conversation.chat.assistant-actions').length, 3, 'another action is left alone')
  assert.deepEqual(l.of('conversation.input.overlay')[0]!.options, { priority: -1, id: 'read-aloud-notice', order: 3 })
  dropAction()
  assert.equal(l.of('conversation.chat.assistant-actions').length, 1, 'the shadow leaves with the bundle')
  l.unload()
  assert.deepEqual(l.of('conversation.input.overlay'), [b.entries.notice], 'unloading Citer leaves the bundle\'s entries alone')
})

test('outside a Topic the bundle\'s component gets exactly its own props; in a Topic only the reader and verbs change; another face shows nothing there', () => {
  const seen: Record<string, unknown>[] = []
  const Original = (props: Record<string, unknown>) => { seen.push(props); return null }
  const Topic = createContext<{ topicId: string } | null>(null)
  const own = { useReader: () => 'citer', toggle: () => {}, leave: () => {} }
  const Shadow = topicShadow(Original, Topic, ['useReader', 'useReadAloudStatus', 'toggle'], () => own)
  const props = { sessionId: 'session-main', messageId: 'm1', useReader: () => 'dsh', useReadAloudStatus: () => true, toggle: () => {}, useAccess: () => true, t: () => '' }

  renderToStaticMarkup(createElement(Shadow, props))
  renderToStaticMarkup(createElement(Topic.Provider, { value: { topicId: 'session-other' } }, createElement(Shadow, props)))
  for (const shown of seen) {
    assert.deepEqual(Object.keys(shown), Object.keys(props))
    for (const key of Object.keys(props)) assert.equal(shown[key], props[key as keyof typeof props], `${key} is the bundle's`)
  }

  renderToStaticMarkup(createElement(Topic.Provider, { value: { topicId: 'session-main' } }, createElement(Shadow, props)))
  assert.equal(seen[2]!.useReader, own.useReader)
  assert.equal(seen[2]!.toggle, own.toggle)
  assert.equal(seen[2]!.useReadAloudStatus, props.useReadAloudStatus, 'availability stays the bundle\'s')
  assert.equal(seen[2]!.leave, undefined, 'nothing beyond the replaced face is added')

  const { toggle: _none, ...other } = props
  assert.equal(renderToStaticMarkup(createElement(Topic.Provider, { value: { topicId: 'session-main' } }, createElement(Shadow, other))), '')
  assert.equal(seen.length, 3, 'a face of another shape shows no control in a Topic')
})

/** A player whose queue never drains unless told, so the pacing loop waits where the test wants. */
function player(log: string[]): PcmPlayer {
  return { enqueue: (pcm) => { log.push(`play ${pcm.length}`) }, bufferedSeconds: () => 0, close: () => { log.push('close') } }
}

test('the reader plans once, asks segment after segment, keeps an interrupted reading and shows the bundle\'s notice kinds', async () => {
  const log: string[] = [], spoken: boolean[] = []
  let fail = true
  const reader = new TopicReader({
    plan: async (target) => { log.push(`plan ${target.messageId}`); return { seq: 4, segments: [{ start: 0, end: 2 }, { start: 2, end: 4 }], dispatchBelowMs: 0, sampleRate: 24_000, voice: 'v' } },
    async *synthesize(request) {
      log.push(`segment ${request.start}`)
      if (request.start === 2 && fail) { fail = false; throw Object.assign(new Error('x'), { isDSHRemoteError: true, code: 'readAloud/synthesis-failed', details: { reason: 'x', code: 'timeout' } }) }
      yield { pcm: 'AAAA' }
    },
    createPlayer: () => player(log),
    speaking: (on) => { spoken.push(on) },
  })
  const target = { sessionId: 'topic-1', messageId: 'm1' }
  const ended = () => new Promise<void>((resolve) => { const stop = reader.state.subscribe(() => { if (reader.state.getSnapshot().reading === null) { stop(); resolve() } }) })

  let done = ended()
  reader.toggle(target)
  assert.equal(reader.state.getSnapshot().reading?.phase, 'loading')
  await done
  assert.deepEqual(log, ['plan m1', 'segment 0', 'play 3', 'segment 2', 'close'])
  assert.equal(reader.state.getSnapshot().notice?.kind, 'timeout')

  log.length = 0
  done = ended()
  reader.toggle(target)
  await done
  assert.deepEqual(log, ['segment 2', 'play 3', 'close'], 'a passing failure continues at the failed segment without a new plan')
  assert.equal(reader.state.getSnapshot().notice, null)
  assert.deepEqual(spoken, [true, false, true, false])
})

test('one voice in the window: the one started last wins, and DSH\'s reader is followed only while one of Citer\'s speaks', () => {
  const b = bundle(), l = ledgers()
  let readerStops = 0, boardStops = 0
  const board = {}, reading = {}
  registerReadAloud(l.slots, noPorts, createContext<{ topicId: string } | null>(null))
  l.add('conversation.chat.assistant-actions', b.entries.action)
  l.add('conversation.input.overlay', b.entries.notice)
  l.add('plugins.bundle.config', b.entries.settings)
  assert.equal(b.listeners, 0, 'nothing follows DSH\'s reader while Citer is silent')

  b.set({ reading: { sessionId: 'session-main', messageId: 'm' }, sample: null })
  claimVoice(board, () => { boardStops++ })
  assert.deepEqual(b.calls, ['leave session-main'], 'the board silences DSH\'s reading')
  assert.equal(b.listeners, 1)

  claimVoice(reading, () => { readerStops++ })
  assert.equal(boardStops, 1, 'a reading pauses the board')
  assert.equal(b.listeners, 1)
  claimVoice(reading, () => { readerStops++ })
  assert.equal(readerStops, 0, 'a claim by the speaker changes nothing')

  b.set({ reading: null, sample: { voice: 'v', phase: 'loading' } })
  assert.equal(readerStops, 1, 'an audition in DSH\'s settings stops Citer\'s reading')
  assert.equal(b.listeners, 0)

  claimVoice(reading, () => { readerStops++ })
  assert.deepEqual(b.calls.slice(1), ['stopSample'], 'and a new reading stops the audition')
  releaseVoice(reading)
  assert.equal(b.listeners, 0, 'a reading that ended by itself follows nothing')
  l.unload()
  const calls = b.calls.length
  b.set({ reading: { sessionId: 'session-main', messageId: 'm' }, sample: null })
  claimVoice(reading, () => {})
  releaseVoice(reading)
  assert.equal(b.calls.length, calls, 'without Citer\'s entries DSH\'s reading is left alone')
})

test('a registration that leaves after a newer one came keeps the newer port to DSH\'s reading', () => {
  const calls: string[] = []
  const port = (name: string) => ({ silence: () => { calls.push(name) }, follow: () => () => {} })
  const speak = (): void => { const key = {}; claimVoice(key, () => {}); releaseVoice(key) }
  const older = setOutsideVoice(port('older')), newer = setOutsideVoice(port('newer'))
  older()
  speak()
  assert.deepEqual(calls, ['newer'])
  newer()
  speak()
  assert.deepEqual(calls, ['newer'])
})
