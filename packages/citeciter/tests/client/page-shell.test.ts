/// <reference types="node" />
/** The page "Citer": its remembered place, its rules for conversations and stages, and the controller's way onto it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { createController } from '../../src/client/controller.ts'
import { conversationsOf, documentOf, stageOf, stagesOf } from '../../src/client/page/places.ts'
import { createPageStore, readView, wantedView } from '../../src/client/page/store.ts'
import type { TopicFeeds } from '../../src/client/topic-feed.ts'
import type { TopicSummary } from '../../src/shared/protocol.ts'

function memory() {
  const items = new Map<string, string>()
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value) } }
}

test('the page remembers its view by ids only and reads it back field by field', () => {
  const storage = memory()
  const store = createPageStore(storage)
  assert.deepEqual(store.getSnapshot().view, { kind: 'home' })
  let changes = 0
  store.subscribe(() => { changes++ })
  store.go({ kind: 'topic', sourceId: 's1', topicId: 't1', stage: 'board', document: { documentId: 'd1', revision: 'r1' } })
  assert.equal(changes, 1)
  assert.deepEqual(createPageStore(storage).getSnapshot().view,
    { kind: 'topic', sourceId: 's1', topicId: 't1', stage: 'board', document: { documentId: 'd1', revision: 'r1' } })
  assert.doesNotMatch([...storage.items.values()].join(), /title|quote|text/u)
  for (const raw of ['{', 'null', '[]', '{"kind":"topic","sourceId":1}', '{"kind":"other"}'] as const) assert.deepEqual(readView(raw), { kind: 'home' })
  assert.deepEqual(readView('{"kind":"topic","sourceId":"s","topicId":"t","stage":"x","document":{"documentId":"d"}}'),
    { kind: 'topic', sourceId: 's', topicId: 't', stage: undefined, document: undefined })
  assert.deepEqual(readView('{"kind":"profile","extra":1}'), { kind: 'profile' })
})

test('every stage jump gets a new number, and a refusing storage still shows the view', () => {
  const store = createPageStore(memory())
  store.ask({ sourceId: 'main', topicId: 't1', stage: 'document', document: { documentId: 'd', revision: 'r' }, hint: { page: 3 } })
  store.ask({ sourceId: 'main', stage: 'board' })
  assert.equal(store.getSnapshot().request?.seq, 2)
  assert.equal(store.getSnapshot().request?.stage, 'board')
  const refusing = createPageStore({ getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('full') } })
  refusing.go({ kind: 'profile' })
  assert.deepEqual(refusing.getSnapshot().view, { kind: 'profile' })
})

test('a want from outside the page keeps what is already shown and never loses the open document', () => {
  const shown = { kind: 'topic', sourceId: 's', topicId: 't', stage: 'board', document: { documentId: 'd', revision: 'r' } } as const
  assert.equal(wantedView(shown, { sourceId: 's', topicId: 't' }), undefined, 'the same Topic keeps its stage')
  assert.deepEqual(wantedView(shown, { sourceId: 's', topicId: 'u' }), { kind: 'topic', sourceId: 's', topicId: 'u' })
  assert.deepEqual(wantedView(shown, { sourceId: 's' }), { kind: 'home' })
  assert.deepEqual(wantedView(shown, { sourceId: 's', stage: 'document' }), { ...shown, stage: 'document' }, 'a document of this Topic')
  assert.deepEqual(wantedView(shown, { sourceId: 's', stage: 'document', document: { documentId: 'e', revision: 'q' } }),
    { ...shown, stage: 'document', document: { documentId: 'e', revision: 'q' } })
  assert.deepEqual(wantedView(shown, { sourceId: 's', topicId: 'u', stage: 'board' }), { kind: 'topic', sourceId: 's', topicId: 'u', stage: 'board', document: undefined })
  assert.equal(wantedView({ kind: 'home' }, { sourceId: 's', stage: 'document' }), undefined, 'no Topic yet: the shell prepares one')
})

test('only real conversations can own a Topic, newest first; an unused one only seats a Topic that stands alone', () => {
  const row = (title: string, updatedAt: number, patch: object = {}) => ({ displayTitle: title, blank: false, updatedAt, retainedBy: {}, ...patch })
  const list = {
    ids: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    byId: {
      a: row('Old', 1), b: row('New', 9), c: row('Blank', 5, { blank: true }), d: row('Side', 5, { origin: 'side' }),
      e: row('Topic', 5, { retainedBy: { citeciter: 1 } }), f: row('Archived', 5),
    },
  }
  assert.deepEqual(conversationsOf(list, ['f']).used.map(entry => entry.title), ['New', 'Old'])
  // An unused session is no conversation to belong to; it only seats a Topic that stands alone.
  const two = { ids: ['c', 'h'], byId: { c: list.byId.c, h: row('', 7, { blank: true }) } }
  assert.deepEqual(conversationsOf(two, []), { used: [], unused: 'h' }, 'the newest')
  assert.equal(conversationsOf(two, [], 'c').unused, 'c', 'the one he came from')
})

const topic = (patch: Partial<TopicSummary> = {}): TopicSummary => ({
  topicId: 't', sourceId: 's', title: '', titleSource: 'excerpt', archived: false, createdAt: 1, updatedAt: 1, running: false, attention: false, ...patch,
})

test('the stage switch offers only what the Topic has', () => {
  const document = { documentId: 'd', title: 'paper.pdf', revision: 'r' }
  assert.deepEqual(stagesOf(topic(), undefined), [])
  assert.deepEqual(stagesOf(topic({ document }), undefined), ['document'])
  assert.deepEqual(stagesOf(topic({ document: { documentId: 'd', title: 'x' } }), undefined), [], 'no revision, nothing to reopen')
  assert.deepEqual(stagesOf(topic({ lecture: { beats: 3, scenes: 1 } }), { documentId: 'p', revision: 'q' }), ['document', 'board'])
  assert.deepEqual(stagesOf(topic({ lecture: { beats: 2, scenes: 1 }, code: { seq: 4 } as TopicSummary['code'] }), undefined), ['code'])
  assert.deepEqual(documentOf(topic({ document }), { documentId: 'p', revision: 'q' }), { documentId: 'p', revision: 'q' }, 'the page choice wins')
  assert.equal(stageOf(['document', 'board'], 'board'), 'board')
  assert.equal(stageOf(['document'], 'board'), 'document')
  assert.equal(stageOf([], 'board'), undefined)
})

/** A controller over a sidebar that must stay untouched while the page claims every Topic. */
function pageHost() {
  const touched: string[] = []
  const pins: AbortSignal[] = []
  const quotes: string[] = []
  const sidebar = new Proxy({}, { get: (_target, key) => { touched.push(String(key)); return () => [] } })
  const ctx = {
    effect: () => {},
    sidebarRight: Object.assign(sidebar, { openTabs: { getSnapshot: () => [], subscribe: () => () => {} } }),
    sessions: { binding: (id: string) => ({ ctx: { id } }), list: { getSnapshot: () => ({ byId: {} }) } },
    resources: {
      pin: (_address: string, signal: AbortSignal) => { pins.push(signal) },
      source: () => ({ getSnapshot: () => ({ status: 'live' }), subscribe: () => () => {} }),
    },
    contextMenus: { notify: () => {} },
    conversation: { input: {
      for: () => ({ state: { getSnapshot: () => ({ draft: '', attachmentIds: [], occurrences: [], phase: 'plain' }) }, focus: () => {},
        insertQuote: (text: string) => { quotes.push(text); return true } }),
      requestDraftInitialization: () => 'applied',
    } },
    remote: { citeciter: { prepare: () => Promise.resolve({ ok: true, value: { topicId: 'topic-1' } }) } },
  } as unknown as Context
  const catalog: TopicFeeds = {
    get: () => ({ getSnapshot: () => ({ failure: undefined, topics: { loaded: true, activeTopicId: null, topics: [] } }), subscribe: () => () => {} }),
    dispose: () => Promise.resolve(),
  }
  const controller = createController(ctx, key => String(key), {}, catalog)
  const shown: (string | undefined)[] = [], talks: (string | undefined)[] = []
  controller.workspace.claims = (_sourceId, topicId, talk) => { shown.push(topicId); if (talk) talks.push(topicId); return true }
  touched.length = 0
  return { controller, touched, pins, quotes, shown, talks }
}

test('while the page is on screen a Topic, a draft and a separate open go to the page, never to the absent sidebar', async () => {
  const { controller, touched, pins, quotes, shown, talks } = pageHost()
  controller.openTopic('main', 'topic-1')
  assert.equal((await controller.draft({ sourceId: 'main', topicId: 'topic-1', quote: 'Passage' })).ok, true)
  controller.openSeparate('main', 'topic-1')
  controller.openHome('main')
  assert.deepEqual(touched, [])
  assert.deepEqual(quotes, ['Passage'])
  assert.deepEqual(shown, ['topic-1', 'topic-1', 'topic-1', undefined])
  assert.deepEqual(talks, ['topic-1'], 'only the draft brings the conversation on screen')
  assert.deepEqual(pins.map(pin => pin.aborted), [false], 'the page shows the same pinned Topic the draft waited for')
})
