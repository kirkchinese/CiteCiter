/// <reference types="node" />
/** When and how an Ask lands in a Topic's composer: at once when bound, in click order, never taking a new selection. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { createController } from '../../src/client/controller.ts'
import { lessonOver, lessons } from '../../src/client/lessons.ts'
import type { TopicFeeds } from '../../src/client/topic-feed.ts'
import type { PlaceDocument } from '../../src/client/user-place.ts'
import type { DeliverInput, PrepareInput } from '../../src/shared/protocol.ts'

type FakeRange = { startContainer: object; startOffset: number; endContainer: object; endOffset: number; cloneRange(): FakeRange }
const range = (node: object, from: number, to: number): FakeRange => ({ startContainer: node, startOffset: from, endContainer: node, endOffset: to, cloneRange() { return range(node, from, to) } })

/** A page whose composer, like DSH's, takes focus and moves the selection into itself on every insert. */
function page() {
  const body = { tagName: 'BODY' }
  const composer = { tagName: 'DIV', isContentEditable: true, focus() { state.active = composer; state.range = undefined }, blur() { state.active = body } }
  const state: { active: object; range: FakeRange | undefined } = { active: body, range: undefined }
  const doc = {
    body,
    get activeElement() { return state.active },
    getSelection: () => ({
      get rangeCount() { return state.range ? 1 : 0 },
      get isCollapsed() { return !state.range },
      getRangeAt: () => state.range!,
      removeAllRanges() { state.range = undefined },
      addRange(r: FakeRange) { state.range = r },
    }),
  } as unknown as PlaceDocument
  return { doc, state, composer, body }
}

/** What the Host answers a send with. */
type Delivery = { ok: true; value: { accepted: boolean; reason?: string } } | { ok: false; error: Error }

function harness(options: { bound: boolean; questions?: string }) {
  const view = page()
  const quotes: string[] = []
  const notices: string[] = []
  const prepared: PrepareInput[] = []
  const prompts: string[] = []
  const sent: DeliverInput[] = []
  let delivery: Delivery = { ok: true, value: { accepted: true } }
  const pending: Array<() => void> = []
  let bound = options.bound
  let fail = 0
  let failure = ''
  const tabs: { sessionId: string; id: string; kind: string }[] = []
  const ctx = {
    effect: () => {},
    sidebarRight: {
      openTabs: { getSnapshot: () => tabs, subscribe: () => () => {} },
      mounted: { getSnapshot: () => 'main' }, tabsIn: () => tabs, focus: () => {}, isExpanded: () => true,
      openTabIn(sessionId: string, kind: string) { tabs.push({ sessionId, id: 'tab', kind }) },
    },
    sessions: { binding: (id: string) => bound ? { ctx: { id } } : undefined },
    resources: { pin: () => {}, source: () => ({ getSnapshot: () => ({ status: 'live' }), subscribe: () => () => {} }) },
    contextMenus: { notify: (text: string) => { notices.push(text) } },
    conversation: { input: {
      for: () => ({ focus: view.composer.focus, insertQuote: (text: string) => { quotes.push(text); view.composer.focus(); return true } }),
      requestDraftInitialization: (_binding: unknown, input: { prompt: string }) => { prompts.push(input.prompt); return 'applied' },
    } },
    locale: { register: () => () => {}, bind: () => (key: string) => key },
    remote: { citeciter: {
      deliver: (input: DeliverInput) => { sent.push(input); return Promise.resolve(delivery) },
      // Each prepare waits until the test lets it answer, as on a slow link.
      prepare: (input: PrepareInput) => new Promise((resolve) => {
        prepared.push(input)
        pending.push(() => {
          bound = true
          if (fail-- > 0) resolve({ ok: false, error: new Error(failure) })
          else resolve({ ok: true, value: { topicId: typeof input.target === 'object' ? input.target.topicId : 'topic-1', created: false } })
        })
      }),
    } },
  } as unknown as Context
  const catalog: TopicFeeds = {
    get: () => ({ getSnapshot: () => ({ failure: undefined, topics: { loaded: true, activeTopicId: 'topic-1', topics: [] } }), subscribe: () => () => {} }),
    dispose: () => Promise.resolve(),
  }
  const controller = createController(ctx, (key, values) => [key, ...Object.values(values ?? {})].join(' '),
    { questions: { get: () => options.questions, getSnapshot: () => options.questions, subscribe: () => () => {} } }, catalog, undefined, view.doc)
  const answer = async () => { await new Promise(resolve => { setImmediate(resolve) }); pending.shift()?.() ; await new Promise(resolve => { setImmediate(resolve) }) }
  return { controller, view, quotes, notices, prepared, prompts, sent, answer, deliver: (next: Delivery) => { delivery = next }, failNext: (n: number, message = 'host busy') => { fail = n; failure = message } }
}

const own = { sessionId: 'topic-1', topic: true, parentId: 'main' }
const main = { sessionId: 'main', topic: false, parentId: undefined }

test('a quote of a bound Topic lands before the Host answers, marked as its own', async () => {
  const h = harness({ bound: true })
  const asked = h.controller.ask({ origin: own, text: 'own words', messageId: 'm1' })
  await new Promise(resolve => { setImmediate(resolve) })
  assert.deepEqual(h.quotes, ['own words'])
  assert.equal(h.view.state.active, h.view.composer, 'the user just clicked ask, so the composer takes focus')
  assert.deepEqual(h.prepared[0]?.evidence, { kind: 'chat', text: 'own words', messageId: 'm1', own: true })
  await h.answer()
  await asked
  assert.deepEqual(h.notices, [])
})

test('a late quote leaves a selection made meanwhile and the focus where the user put them', async () => {
  const h = harness({ bound: false })
  const asked = h.controller.ask({ origin: main, text: 'first' })
  // He selects the next passage while the first quote is still on its way.
  const next = range({}, 2, 9)
  h.view.state.range = next
  await h.answer()
  await asked
  assert.deepEqual(h.quotes, ['first'])
  assert.equal(h.view.state.active, h.view.body)
  assert.equal(h.view.state.range?.startOffset, 2)
  assert.equal(h.view.state.range?.endOffset, 9)
})

test('a quote right after opening another Topic goes there, although the Host still names the earlier one active', async () => {
  const h = harness({ bound: true })
  h.controller.openTopic('main', 'topic-2')
  const asked = h.controller.ask({ origin: main, text: 'for the new one' })
  await h.answer()
  await h.answer()
  await asked
  assert.equal(h.controller.workspace.get('main').getSnapshot(), 'topic-2')
  assert.deepEqual(h.prepared.map(input => input.target), [{ topicId: 'topic-2' }, { topicId: 'topic-2' }])
})

test('a late quote takes the focus when the user did nothing meanwhile', async () => {
  const h = harness({ bound: false })
  const asked = h.controller.ask({ origin: main, text: 'first' })
  await h.answer()
  await asked
  assert.equal(h.view.state.active, h.view.composer)
})

test('quotes waiting for one Topic land in click order, and a failed one drops none of the others', async () => {
  const h = harness({ bound: false })
  h.failNext(1)
  const asks = ['one', 'two', 'three'].map(text => h.controller.ask({ origin: main, text }))
  // The Topic is bound by the time the second click comes, but the first is still on its way: no overtaking.
  for (let i = 0; i < 3; i++) await h.answer()
  await Promise.all(asks)
  assert.deepEqual(h.quotes, ['two', 'three'])
  assert.deepEqual(h.notices, ['notice.prepareFailed host busy'], 'the failed one says why')
})

test('a lost connection is told in words when he asked for something, and not when he only opened a Topic', async () => {
  // The text DSH's gateway client gives a call that never reached the Host.
  const lost = 'client api: citeciter/prepare failed: Failed to fetch'
  const h = harness({ bound: false })
  h.failNext(2, lost)
  h.controller.openTopic('main', 'topic-2')
  await h.answer()
  assert.equal(h.prepared.length, 1)
  assert.deepEqual(h.notices, [])
  const asked = h.controller.ask({ origin: main, text: 'first' })
  await h.answer()
  await asked
  assert.deepEqual(h.notices, ['notice.prepareFailed notice.unreachable'])
})

test('上黑板讲 sends the quote with its request once, into the Topic 问 Citer would use, and leaves the composer alone', async () => {
  const h = harness({ bound: true })
  const taught = h.controller.ask({ origin: main, text: 'hard words', messageId: 'm1', teach: true })
  await h.answer()
  await taught
  assert.deepEqual(h.prepared.map(input => input.target), ['active'])
  assert.deepEqual(h.prepared[0]?.evidence, { kind: 'chat', text: 'hard words', messageId: 'm1' })
  assert.deepEqual(h.sent, [{ topicId: 'topic-1', prompt: 'teach.prompt', text: 'hard words' }])
  assert.deepEqual([h.quotes, h.prompts, h.notices], [[], [], []])
  assert.equal(h.controller.workspace.get('main').getSnapshot(), 'topic-1')
  assert.equal(lessons.getSnapshot().get('topic-1')?.opens, true, 'the Topic says that a lesson is on its way')
  assert.equal(lessonOver('topic-1'), true)
  // Who asked for no questions gets the lecture without one.
  const quiet = harness({ bound: true, questions: 'none' })
  const own1 = quiet.controller.ask({ origin: own, text: 'hard words', teach: true })
  await quiet.answer()
  await own1
  assert.deepEqual(quiet.prepared[0]?.target, { topicId: 'topic-1' })
  assert.equal(quiet.sent[0]?.prompt, 'teach.promptNoQuiz')
  lessonOver('topic-1')
})

test('a refused 上黑板讲 waits in the composer with its reason; an unconfirmed one is only told; a lost connection sends nothing', async () => {
  for (const reason of ['running', 'unavailable']) {
    const h = harness({ bound: true })
    h.deliver({ ok: true, value: { accepted: false, reason } })
    const taught = h.controller.ask({ origin: main, text: 'hard words', teach: true })
    await h.answer()
    await taught
    assert.equal(h.sent.length, 1, 'never sent twice')
    assert.deepEqual([h.quotes, h.prompts, h.notices], [['hard words'], ['teach.prompt'], [`teach.${reason}`]])
  }
  const lost = 'client api: citeciter/deliver failed: Failed to fetch'
  const h = harness({ bound: true })
  h.deliver({ ok: false, error: new Error(lost) })
  assert.equal(await h.controller.teach({ sourceId: 'main', topicId: 'topic-1', quote: 'hard words' }), false)
  assert.deepEqual([h.sent.length, h.quotes, h.notices], [1, [], ['teach.unsure']])
  const down = harness({ bound: false })
  down.failNext(1, lost)
  const taught = down.controller.ask({ origin: main, text: 'hard words', teach: true })
  await down.answer()
  await taught
  assert.deepEqual([down.sent, down.notices], [[], ['notice.prepareFailed notice.unreachable']])
  assert.equal(lessons.getSnapshot().size, 0, 'no lesson is on its way')
})
