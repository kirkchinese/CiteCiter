/// <reference types="node" />
/** Public action paths exercised against a recording sidebar, native input, and resource host. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { createController } from '../../src/client/controller.ts'
import type { TopicFeeds } from '../../src/client/topic-feed.ts'
import { Selection } from '../../src/client/workspace.ts'
import { createDraftIndex, draftMarker, reusableTopic } from '../../src/client/drafts.ts'
import type { PrepareInput, TopicSummary } from '../../src/shared/protocol.ts'

test('only explicitly observed, unnamed and unused empty Topics can replace New Topic', () => {
  const row: TopicSummary = { topicId: 'session-empty', sourceId: 'main', title: '', titleSource: 'excerpt',
    running: false, attention: false, archived: false, createdAt: 11, updatedAt: 11, turns: 0 }
  const index = createDraftIndex()
  const pick = (patch: Partial<TopicSummary> = {}) => reusableTopic([{ ...row, ...patch }], index.state.getSnapshot())
  assert.equal(pick(), undefined, 'unknown in this browser')
  index.note(row.topicId, '')
  assert.equal(pick(), undefined, 'attachment with no preview')
  index.note(row.topicId, 'draft')
  assert.equal(pick(), undefined)
  index.note(row.topicId, null)
  assert.equal(pick(), row.topicId)
  for (const patch of [{ title: 'Named' }, { archived: true }, { running: true }, { attention: true }, { turns: 1 }, { turns: undefined },
    { quote: { excerpt: 'quote' } }, { lecture: { beats: 1, scenes: 1 } }]) assert.equal(pick(patch), undefined)
  index.note('citeciter-old', null)
  assert.equal(pick({ topicId: 'citeciter-old' }), undefined)
  index.note(row.topicId, undefined)
  assert.equal(pick(), undefined, 'removed on send, archive or deletion')
})

function sharedStorage() {
  const storage = new Map<string, string>()
  const io = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => { storage.set(key, value) },
    removeItem: (key: string) => { storage.delete(key) } }
  return { storage, io }
}

test('draft previews are bounded, window-local, and never written to browser storage', () => {
  const native = { draft: '', attachmentIds: [], occurrences: [], phase: 'plain' as const }
  assert.equal(draftMarker(native), null)
  assert.equal(draftMarker({ ...native, phase: 'sending' }), '')
  const source = { ...native, draft: 'x'.repeat(80) + 'private suffix' }
  const { storage, io } = sharedStorage()
  const index = createDraftIndex(io)
  index.note('session-1', draftMarker(source))
  index.note('session-2', null)
  assert.deepEqual([...storage.values()], ['draft', 'empty'])
  assert.equal(index.state.getSnapshot().get('session-1'), 'x'.repeat(80))
  const saved = createDraftIndex(io).state.getSnapshot()
  assert.equal(saved.get('session-1'), '')
  assert.equal(saved.get('session-2'), null)
  storage.set('citeciter.draft.v1.session-2', 'bogus')
  assert.equal(saved.get('session-2'), undefined)
})

const emptyRow: TopicSummary = { topicId: 'session-empty', sourceId: 'main', title: '', titleSource: 'excerpt',
  running: false, attention: false, archived: false, createdAt: 11, updatedAt: 11, turns: 0 }

test('window B sees an edit in A and cannot revive a deleted marker while editing another Topic', () => {
  const { io, storage } = sharedStorage()
  const a = createDraftIndex(io)
  const b = createDraftIndex(io)
  const id = emptyRow.topicId
  a.note(id, null)
  assert.equal(reusableTopic([emptyRow], b.state.getSnapshot()), id)
  a.note(id, 'private draft')
  assert.equal(reusableTopic([emptyRow], b.state.getSnapshot()), undefined)
  a.note(id, undefined)
  b.note('another', 'separate draft')
  assert.equal(createDraftIndex(io).state.getSnapshot().get(id), undefined)
  assert.deepEqual([...storage.values()], ['draft'])
})

test('workspace pins only the current Topic, releases on Back and ignores a stale deletion', () => {
  const selection = new Selection()
  const held = new Map<string, AbortSignal>()
  const pin = (address: string, signal: AbortSignal): void => { held.set(address, signal) }
  const changes: (string | undefined)[] = []
  const off = selection.subscribe(() => { changes.push(selection.getSnapshot()) })
  selection.select('a', pin)
  const a = held.get('dsh-resource://citeciter/topic/a')!
  selection.select('a', pin)
  assert.equal(a.aborted, false)
  selection.select('b', pin)
  assert.equal(a.aborted, true)
  selection.clear('a')
  assert.equal(selection.getSnapshot(), 'b')
  selection.clear()
  assert.equal(held.get('dsh-resource://citeciter/topic/b')!.aborted, true)
  off()
  assert.deepEqual(changes, ['a', 'b', undefined])
})

function host(loading = false, rows: TopicSummary[] = [], drafts = createDraftIndex(), live = '',
  deletion: () => object = () => ({ deleted: true }), target: 'new' | 'recent' = 'recent') {
  let tabs: { sessionId: string; id: string; kind: string }[] = []
  let onTabs = (): void => {}
  let dispose = (): void => {}
  const pins: AbortSignal[] = []
  const prompts: string[] = []
  const quotes: string[] = []
  const attempts: PrepareInput[] = []
  const destinations: string[] = []
  let deliveries = 0
  let dedicated = 0
  let subscribers = 0
  let next = 0
  const ctx = {
    effect: (effect: () => () => void) => { dispose = effect() },
    sidebarRight: {
      openTabs: { getSnapshot: () => tabs, subscribe: (listener: () => void) => { onTabs = listener; return () => {} } },
      mounted: { getSnapshot: () => 'main' }, tabsIn: () => tabs, focus: () => {}, isExpanded: () => true,
      openTabIn(sessionId: string, kind: string) { tabs.push({ sessionId, id: 'tab', kind }); onTabs() },
      openResourceIn() { dedicated++ },
    },
    sessions: {
      binding: (id: string) => ({ ctx: { id } }),
      list: { getSnapshot: () => ({ byId: { 'topic-1': { title: 'session-86524729-b3af-469f-b800-b34668db', parentId: 'main' } } }) },
    },
    resources: {
      pin: (_address: string, signal: AbortSignal) => { pins.push(signal) },
      source: () => ({ getSnapshot: () => ({ status: loading ? 'loading' : 'live' }), subscribe: () => {
        subscribers++
        return () => { subscribers-- }
      } }),
    },
    contextMenus: { notify: () => {} },
    conversation: { input: {
      for: ({ id }: { id: string }) => ({ state: { getSnapshot: () => ({ draft: live, attachmentIds: [], occurrences: [], phase: 'plain' }) },
        focus: () => {}, insertQuote: (text: string) => { quotes.push(text); destinations.push(id); return true } }),
      requestDraftInitialization: (_session: unknown, input: { prompt: string; whenDraftExists: string }) => {
        assert.equal(input.whenDraftExists, 'append')
        prompts.push(input.prompt)
        return 'applied'
      },
    } },
    remote: { citeciter: {
      prepare: (input: PrepareInput) => {
        attempts.push(input)
        const topicId = typeof input.target === 'object' ? input.target.topicId : input.target === 'active' && next > 0
          ? `topic-${next}` : `topic-${++next}`
        return Promise.resolve({ ok: true, value: { topicId } })
      },
      delete: () => {
        assert.equal(pins.at(-1)?.aborted, true, 'the native provider must not outlive eviction')
        return Promise.resolve({ ok: true, value: deletion() })
      },
      deliver: ({ topicId }: { topicId: string }) => { deliveries++; destinations.push(topicId); return Promise.resolve({ ok: true, value: { accepted: true } }) },
    } },
  } as unknown as Context
  const catalog: TopicFeeds = {
    get: sourceId => ({
      getSnapshot: () => ({ failure: undefined, topics: { loaded: true, activeTopicId: null, topics: rows.filter(row => row.sourceId === sourceId) } }),
      subscribe: () => { throw new Error('actions cannot open a catalog stream') },
    }),
    dispose: () => Promise.resolve(),
  }
  const controller = createController(ctx, key => String(key), { askTarget: { get: () => target, getSnapshot: () => target, subscribe: () => () => {} } }, catalog, drafts)
  return {
    controller, pins, prompts, quotes, attempts, destinations,
    counts: () => ({ tabs: tabs.map(tab => tab.kind), dedicated, deliveries, subscribers }),
    close: () => { tabs = []; onTabs() }, dispose: () => { dispose() },
  }
}

test('a stale empty flag from another window cannot append to a live nonempty input or revive it after removal', async () => {
  const { io } = sharedStorage()
  const rows = [emptyRow]
  const a = createDraftIndex(io)
  const b = createDraftIndex(io)
  const { controller, attempts } = host(false, rows, b, 'keep my draft')
  a.note(emptyRow.topicId, null)
  await controller.openActive('main', true)
  assert.equal(attempts[0]?.target, 'new')
  assert.equal(controller.workspace.get('main').getSnapshot(), 'topic-1')
  assert.equal(b.state.getSnapshot().get(emptyRow.topicId), 'keep my draft')
  assert.equal(a.state.getSnapshot().get(emptyRow.topicId), '')
  rows.pop()
  a.note(emptyRow.topicId, undefined)
  controller.observeDraft('main', emptyRow.topicId, 'late editor flush')
  assert.equal(b.state.getSnapshot().get(emptyRow.topicId), undefined)
})

test('only manual New can nominate a confirmed empty row; Ask in new Topic always requests a fresh id', async () => {
  const row: TopicSummary = { topicId: 'session-blank', sourceId: 'main', title: '', titleSource: 'excerpt',
    running: false, attention: false, archived: false, createdAt: 11, updatedAt: 11, turns: 0 }
  const { controller, attempts } = host(false, [row])
  controller.drafts.note(row.topicId, null)
  await controller.openActive('other', true)
  await controller.openActive('main', true)
  const origin = { sessionId: 'main', topic: false, parentId: undefined }
  await controller.ask({ origin, text: 'proof', messageId: 'msg', fresh: true })
  controller.drafts.note(row.topicId, 'proof')
  await controller.openActive('main', true)
  assert.deepEqual(attempts.map(input => input.target), ['new', 'new', 'new', 'new'])
  assert.deepEqual(attempts.map(input => input.blankCandidate), [undefined, row.topicId, undefined, undefined])
  assert.deepEqual(attempts[2]?.evidence, { kind: 'chat', text: 'proof', messageId: 'msg' })
})

for (const target of ['new', 'recent'] as const) for (const blank of [true, false]) {
  test(`rapid ${target} Ask actions preserve both excerpts in order (existing blank: ${blank})`, async () => {
    const { controller, quotes, destinations, attempts } = host(false, blank ? [emptyRow] : [], undefined, '', undefined, target)
    if (blank) controller.drafts.note(emptyRow.topicId, null)
    const origin = { sessionId: 'main', topic: false, parentId: undefined }
    await Promise.all(['First', 'Second'].map(text => controller.ask({ origin, text })))
    assert.deepEqual(quotes, ['First', 'Second'])
    assert.deepEqual(destinations, ['topic-1', target === 'new' ? 'topic-2' : 'topic-1'])
    assert.ok(attempts.every(input => !input.blankCandidate))
    assert.equal(controller.workspace.get('main').getSnapshot(), destinations.at(-1))
  })
}

test('a direct-send preset never inherits a reused blank under the new-Topic policy', async () => {
  const { controller, destinations, attempts } = host(false, [emptyRow], undefined, '', undefined, 'new')
  controller.drafts.note(emptyRow.topicId, null)
  const origin = { sessionId: 'main', topic: false, parentId: undefined }
  const preset = { id: 'explain', label: 'Explain', prompt: 'Explain', delivery: 'send' as const }
  await Promise.all(['One', 'Two'].map(text => controller.ask({ origin, text, preset })))
  assert.ok(attempts.every(input => input.target === 'new' && !input.blankCandidate))
  assert.deepEqual(destinations, ['topic-1', 'topic-2'])
})

test('New Topic, starters, Explain, and Ask share one workspace without delivering any prompt', async () => {
  // The quote names the Topic by its catalog row, never by the host Session title (DSH's cut first prompt).
  const { controller, prompts, quotes, counts, close, pins } = host(false, [{ ...emptyRow, topicId: 'topic-1', title: 'Vectors', turns: 1 }])
  controller.openHome('main')
  await controller.openActive('main', true)
  controller.starter('topic-1', 'Quiz me.')
  await controller.sendBack('topic-1', 'Answer')
  const origin = { sessionId: 'main', topic: false, parentId: undefined }
  await controller.ask({ origin, text: 'Selected text' })
  await controller.ask({ origin, text: 'Reply', preset: controller.presets()[0] })
  assert.deepEqual(prompts, ['Quiz me.', 'preset.explainPrompt'])
  assert.match(quotes[0]!, /^Citer · Vectors · \d{4}-\d\d-\d\d \d\d:\d\d\nAnswer$/u)
  assert.deepEqual(quotes.slice(1), ['Selected text', 'Reply'])
  assert.deepEqual(counts(), { tabs: ['citeciter'], dedicated: 0, deliveries: 0, subscribers: 0 })
  assert.deepEqual(pins.map(pin => pin.aborted), [false])
  close()
  assert.ok(pins.every(pin => pin.aborted))
})

test('only generated suggestions are stripped; a reader receipt with a literal protocol example stays exact', async () => {
  const { controller, quotes, attempts } = host()
  const text = 'Opening.\n```citer-next\nWhat is a queue?\nHow do I drain it?\n```\nClosing.'
  const quote = `[cite:C0123456789abcdef] doc="D01234567" · L1 · protocol.md\n${text}`
  await controller.draft({ sourceId: 'main', topicId: 'topic-1', quote, summary: { title: 'protocol.md', body: quote, label: 'L1' } })
  await controller.ask({ origin: { sessionId: 'topic-1', parentId: 'main', topic: true }, text })
  await controller.sendBack('topic-1', text)
  assert.equal(quotes[0], quote)
  assert.equal(quotes[1], 'Opening.\nClosing.')
  assert.deepEqual(attempts[0]?.evidence, { kind: 'chat', text: quotes[1], own: true })
  assert.doesNotMatch(quotes[2]!, /queue|citer-next/u)
})

test('only an explicit send preset delivers; only the separate-tab action opens a resource tab', async () => {
  const { controller, counts, pins, dispose } = host()
  await controller.ask({ origin: { sessionId: 'main', topic: false, parentId: undefined }, text: 'quote',
    preset: { id: 'explain', label: 'Explain', prompt: 'Explain.', delivery: 'send' } })
  assert.equal(counts().deliveries, 1)
  controller.openSeparate('main', 'topic-1')
  assert.equal(counts().dedicated, 1)
  assert.equal(pins[0]?.aborted, true)
  controller.openTopic('main', 'topic-2')
  dispose()
  assert.ok(pins.every(pin => pin.aborted))
})

test('Back cancels a pending draft handoff and releases both the resource listener and pin', async () => {
  const { controller, counts, quotes, pins } = host(true)
  const waiting = controller.draft({ sourceId: 'main', topicId: 'topic-1', quote: 'Unsent' })
  assert.equal(counts().subscribers, 1)
  controller.openHome('main')
  assert.equal((await waiting).ok, false)
  assert.equal(counts().subscribers, 0)
  assert.equal(pins[0]?.aborted, true)
  assert.deepEqual(quotes, [])
})

test('deleting the displayed Topic drops its lease before the Host can release the session reference', async () => {
  const { controller } = host()
  controller.openTopic('main', 'topic-1')
  assert.equal(await controller.remove({ sourceId: 'main', topicId: 'topic-1' }), true)
  assert.equal(controller.workspace.get('main').getSnapshot(), undefined)
})

test('a reopened Citer tab still follows New Topic', async () => {
  const { controller, close, pins } = host()
  controller.openHome('main')
  // DSH injects this object into the tab once per session and never asks for it again.
  const injected = controller.workspace.get('main')
  const shown: (string | undefined)[] = []
  injected.subscribe(() => { shown.push(injected.getSnapshot()) })
  await controller.openActive('main', true)
  close()
  controller.openHome('main')
  await controller.openActive('main', true)
  assert.deepEqual(shown, ['topic-1', undefined, 'topic-2'])
  assert.deepEqual(pins.map(pin => pin.aborted), [true, false])
})

test('a refused deletion returns to its Topic only while the Citer tab is open', async () => {
  for (const closed of [false, true]) {
    const run: ReturnType<typeof host> = host(false, [], createDraftIndex(), '', () => {
      if (closed) run.close()
      return { deleted: false, state: 'intact' }
    })
    run.controller.openTopic('main', 'topic-1')
    assert.equal(await run.controller.remove({ sourceId: 'main', topicId: 'topic-1' }), false)
    assert.equal(run.controller.workspace.get('main').getSnapshot(), closed ? undefined : 'topic-1')
  }
})
