import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { installPersona, optionFeature } from '../src/host/composition.ts'
import { profileFeature } from '../src/host/profile/feature.ts'
import type { ProfileStore } from '../src/host/profile/store.ts'
import { Config } from '../src/host/settings.ts'

test('older settings keep defaults for all new controls including a partial entries object', () => {
  const config = (Config as unknown as (value: unknown) => Config)({ entries: { panel: false } })
  assert.equal(config.workspaceChanges.get(), 'files')
  assert.equal(config.followUps.get(), false)
  assert.equal(config.questions.get(), 'focus')
  assert.equal(config.lectureLength.get(), 'normal')
  assert.equal(config.profileUpdates.get(), true)
  assert.equal(config.profileMemory.get(), false)
  assert.equal(config.askTarget.get(), 'recent')
  assert.equal(config.boardPlacement.get(), 'auto')
  assert.equal(config.codeView.get(), 'board')
  assert.deepEqual(config.entries.get(), { selection: true, reply: true, header: true, panel: false, file: true, changes: true })
})

test('teaching changes and follow-ups share one notice; restore, compaction and reset respect the latest visible instruction', async () => {
  const settings = { questions: 'focus' as 'focus' | 'none', length: 'normal' as 'normal' | 'short', updates: true, follow: false }
  const feature = optionFeature({ questions: { get: () => settings.questions }, lectureLength: { get: () => settings.length },
    profileUpdates: { get: () => settings.updates }, followUps: { get: () => settings.follow } })
  const hooks = new Map<string, (...args: any[]) => any>()
  const ctx = { on: (key: string, fn: (...args: any[]) => any) => hooks.set(key, fn) } as unknown as Context
  const open = async (events: SessionEvent[]) => {
    feature.fold!.restored('topic', events)
    await feature.setup!(ctx, { topicId: 'topic' } as never)
  }
  const prompt = () => {
    let text = ''
    installPersona({ section: section => { text = String(section.text); return () => {} }, getSectionOrder: () => 1 }, [feature])
    return text
  }
  const submit = async (kind = 'user') => {
    const decision = await hooks.get('agent/pre-step')!({ signal: new AbortController().signal }, () => ({ kind: 'enter', messages: [{ source: { kind } }] }))
    return decision.messages.slice(1)
  }
  const start = prompt()
  await open([])
  assert.deepEqual(await submit(), [])
  settings.questions = 'none'; settings.length = 'short'; settings.updates = false
  assert.deepEqual(await submit('tool'), [])
  const [first] = await submit()
  assert.match(first.content[0].text, /Explicit user requests override.*No teaching questions.*Clarifying questions are allowed.*Keep lectures short.*read-only/u)
  assert.doesNotMatch(first.content[0].text, /citer-next/u)
  const recorded = { type: 'user/message', seq: 7, data: first } as SessionEvent
  feature.fold!.appended('topic', recorded)
  assert.deepEqual(await submit(), [])
  feature.fold!.released!('topic')
  await open([recorded])
  assert.deepEqual(await submit(), [])
  feature.fold!.appended('topic', { type: 'user/message', seq: 10, surfaceOp: { op: 'replace', startSeq: 5, endSeq: 8 }, data: { source: { kind: 'summary' } } } as never)
  settings.follow = true
  const both = await submit()
  assert.equal(both.length, 1)
  assert.match(both[0].content[0].text, /No teaching questions.*citer-next/u)
  feature.fold!.appended('topic', { ...recorded, seq: 13, data: both[0] } as SessionEvent)
  const follow = await submit()
  assert.match(follow[0].content[0].text, /citer-next/u)
  assert.equal(follow[0].source.teaching, undefined)
  settings.follow = false; settings.questions = 'focus'; settings.length = 'normal'; settings.updates = true
  const reset = await submit()
  assert.match(reset[0].content[0].text, /Use the teaching style.*normal lecture length/u)
  feature.fold!.appended('topic', { ...recorded, seq: 15, data: reset[0] } as SessionEvent)
  assert.deepEqual(await submit(), [])
  assert.equal(start, prompt())
})

test('turning off profile updates blocks note at execution but preserves reading and listing', async () => {
  let tool!: ToolDefinition
  const ctx = { on() {}, tools: { guard() {}, register(item: ToolDefinition) { tool = item } } } as unknown as Context
  const store = { dir: '', list: async () => [], subject: async () => ({ name: 'math', text: 'Known' }) } as unknown as ProfileStore
  await profileFeature(store, () => '', () => false).setup!(ctx, { topicId: 'topic' } as never)
  const exec = { agent: { session: { id: 'topic' } }, signal: new AbortController().signal, toolStep: {} } as ToolRunContext
  const call = async (action: string) => String(await tool.execute({ action, subject: 'math' }, exec))
  assert.match(await call('list'), /No subjects/u)
  assert.match(await call('read'), /Known/u)
  await assert.rejects(call('note'), /disabled profile updates/u)
})
