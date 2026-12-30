/// <reference types="node" />
/** DSH's reasoning translation inside a Topic: Citer's shadow of the bundle's entry and its component. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createContext, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Context } from '@deepseek-ai/cordis'
import { registerReasoning, topicBody, TRANSLATION_MODULE, type ReasoningRequest } from '../../src/client/topic/reasoning.ts'

const SLOT = 'conversation.chat.reasoning.body'

interface Entry { component: unknown; options: { priority?: number }; inject?: unknown; locale?: string; module?: string }

/** The ledger of one single slot as DSH's slot core keeps it: sorted by priority, one entry per priority, change listeners. */
function ledger() {
  let entries: Entry[] = []
  const listeners = new Set<() => void>()
  const notify = () => { for (const listener of [...listeners]) listener() }
  const add = (entry: Entry) => {
    if (entries.some(other => (other.options.priority ?? 0) === (entry.options.priority ?? 0))) throw new Error('occupied')
    entries = [...entries, entry].sort((a, b) => (a.options.priority ?? 0) - (b.options.priority ?? 0))
    notify()
    return () => { if (!entries.includes(entry)) return; entries = entries.filter(other => other !== entry); notify() }
  }
  let cleanup: (() => void) | undefined
  const slots = {
    entries: (key: string) => { assert.equal(key, SLOT); return entries },
    subscribe: (key: string, listener: () => void) => { assert.equal(key, SLOT); listeners.add(listener); return () => { listeners.delete(listener) } },
    register: (options: { name: string; priority?: number; inject?: unknown; locale?: string }, component: unknown) => {
      assert.equal(options.name, SLOT)
      return add({ component, options: options.priority === undefined ? {} : { priority: options.priority }, inject: options.inject,
        ...options.locale === undefined ? {} : { locale: options.locale }, module: '@kirkchinese/dsh-citeciter' })
    },
    inject: (key: string, callback: () => () => void) => { assert.equal(key, SLOT); cleanup = callback(); return () => { cleanup?.() } },
  }
  return { slots: slots as unknown as Context['slots'], add, get entries() { return entries }, unload: () => { cleanup?.() }, get listeners() { return listeners.size } }
}

const Body = () => null
const bundleEntry = (component: unknown = Body): Entry => ({ component, options: {}, inject: () => ({}), locale: 'cotTranslation', module: TRANSLATION_MODULE })
const noTranslate = async () => 'never'

test('the bundle\'s entry gets a shadow one priority lower with its inject and locale, also when it comes later, restarts or goes', () => {
  const l = ledger()
  const DefaultBody = () => null
  l.add({ component: DefaultBody, options: { priority: 100 }, module: '@deepseek-ai/dsh-client-ui-chat' })
  registerReasoning(l.slots, noTranslate, createContext<{ topicId: string } | null>(null))
  assert.equal(l.entries.length, 1, 'no bundle, no shadow')

  const first = bundleEntry()
  const dropFirst = l.add(first)
  assert.equal(l.entries.length, 3)
  const shadow = l.entries[0]!
  assert.equal(shadow.options.priority, -1, 'the shadow renders instead of the bundle\'s entry')
  assert.equal(shadow.inject, first.inject)
  assert.equal(shadow.locale, 'cotTranslation')
  assert.notEqual(shadow.component, Body)

  dropFirst()
  assert.deepEqual(l.entries.map(entry => entry.component), [DefaultBody], 'the shadow leaves with the bundle')

  const second = bundleEntry()
  l.add(second)
  assert.equal(l.entries.length, 3)
  assert.equal(l.entries[0]!.inject, second.inject, 'a restarted bundle is shadowed again')

  l.unload()
  assert.equal(l.entries.length, 2, 'unloading Citer leaves the bundle\'s entry alone')
  assert.equal(l.entries[0], second)
  assert.equal(l.listeners, 0)
})

test('an entry of another shape is left alone', () => {
  const l = ledger()
  registerReasoning(l.slots, noTranslate, createContext<{ topicId: string } | null>(null))
  l.add({ component: Body, options: {}, module: TRANSLATION_MODULE })
  assert.equal(l.entries.length, 1, 'no inject')
  const other = ledger()
  registerReasoning(other.slots, noTranslate, createContext<{ topicId: string } | null>(null))
  other.add({ component: Body, options: {}, inject: () => ({}), module: '@someone/else' })
  assert.equal(other.entries.length, 1, 'another package')
})

test('the shadow\'s component passes every prop unchanged outside a Topic and replaces only translate inside one', async () => {
  const seen: Record<string, unknown>[] = []
  const Original = (props: Record<string, unknown>) => { seen.push(props); return null }
  const asked: [string, ReasoningRequest][] = []
  const Topic = createContext<{ topicId: string } | null>(null)
  const Shadow = topicBody(Original, async (topicId, request) => { asked.push([topicId, request]); return 'translated' }, Topic)
  const translate = async () => 'bundle'
  const props = { sessionId: 'session-main', text: 'a', running: false, translate, t: () => '' }

  renderToStaticMarkup(createElement(Shadow, props))
  assert.equal(seen.length, 1, 'one render of the bundle\'s component per render')
  assert.deepEqual(Object.keys(seen[0]!), Object.keys(props))
  for (const key of Object.keys(props)) assert.equal(seen[0]![key], props[key as keyof typeof props], `${key} unchanged`)

  renderToStaticMarkup(createElement(Topic.Provider, { value: { topicId: 'session-other' } }, createElement(Shadow, props)))
  assert.equal(seen[1]!.translate, translate, 'a conversation inside the Topic tab that is not the Topic keeps the bundle\'s translate')

  renderToStaticMarkup(createElement(Topic.Provider, { value: { topicId: 'session-main' } }, createElement(Shadow, props)))
  assert.notEqual(seen[2]!.translate, translate)
  assert.equal(seen[2]!.text, 'a')
  assert.equal(await (seen[2]!.translate as (request: ReasoningRequest, signal: AbortSignal) => Promise<string>)({ text: 'x', provider: 'bing', targetLanguage: 'zh' }, new AbortController().signal), 'translated')
  assert.deepEqual(asked, [['session-main', { text: 'x', provider: 'bing', targetLanguage: 'zh' }]])

  const { translate: _none, ...bare } = props
  renderToStaticMarkup(createElement(Topic.Provider, { value: { topicId: 'session-main' } }, createElement(Shadow, bare)))
  assert.equal(seen[3]!.translate, undefined, 'a face without translate stays as it is')
})
