import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  askRoute, isTopicSession, readPreset, readPresets, replyText,
  attributedQuote, messageAt, topicStatus,
} from '../src/client/model.ts'
import { DEFAULT_SETTINGS, effortChoices, nextPresetId, readSettings } from '../src/client/settings/values.ts'
import { elapsedTime, matchingTopics, relativeAge, totalTokens } from '../src/client/topic/presentation.ts'
import type { TopicSummary } from '../src/shared/protocol.ts'

test('readSettings takes each valid field and defaults the rest', () => {
  assert.deepEqual(readSettings(undefined), DEFAULT_SETTINGS)
  assert.deepEqual(readSettings([]), DEFAULT_SETTINGS)
  const settings = readSettings({
    topicModel: ' deepseek/flash ', topicPermission: 'inherit', boardSpeed: 9, boardMotion: 'reduced',
    boardVoice: 'yes', teacherMarkers: true, residencyGraceMs: 1500.4,
  })
  assert.equal(settings.topicModel, 'deepseek/flash')
  assert.equal(settings.topicPermission, 'inherit')
  assert.equal(settings.boardSpeed, DEFAULT_SETTINGS.boardSpeed, 'out-of-range speed falls back')
  assert.equal(settings.boardMotion, 'reduced')
  assert.equal(settings.boardVoice, false, 'a non-boolean keeps the default')
  assert.equal(settings.teacherMarkers, true)
  assert.equal(settings.residencyGraceMs, 1500)
  assert.equal(settings.presets, undefined)
  assert.equal(settings.topicEffort, 'inherit')
  assert.equal(readSettings({ topicEffort: 'low' }).topicEffort, 'low')
  assert.equal(readSettings({ topicEffort: 'off' }).topicEffort, 'inherit', 'off is not a choice')
})

test('the effort setting offers the levels new Topics can have', () => {
  const catalog = {
    default: { provider: 'deepseek', model: 'plain' },
    groups: [
      { id: 'deepseek', models: [{ id: 'flash', reasoning: { efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] } }, { id: 'plain' }] },
      { id: 'other', models: [{ id: 'a/b', reasoning: { efforts: [{ id: 'minimal' }, { id: 'high' }] } }] },
    ],
  }
  assert.deepEqual(effortChoices(catalog, ''), [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], 'any model’s while new Topics follow a conversation, whatever DSH’s default model offers')
  assert.deepEqual(effortChoices(catalog, 'deepseek/plain'), [], 'a model without effort levels')
  assert.deepEqual(effortChoices(catalog, 'other/a/b'), [{ id: 'high', name: 'high' }], 'another provider’s ids, matched exactly; a level without a name shows its id')
  assert.deepEqual(effortChoices(catalog, 'gone/model'), [])
  assert.deepEqual(effortChoices(null, ''), [])
})

test('readPresets drops invalid rows and repeated ids', () => {
  assert.equal(readPresets('x'), undefined)
  assert.equal(readPresets([]), undefined, 'an empty list leaves the defaults in force')
  assert.equal(readPresets([{ id: 'Bad Id', label: 'x' }]), undefined)
  assert.equal(readPreset({ id: 'Bad Id', label: 'x' }), undefined)
  assert.equal(readPreset({ id: 'ok', label: '  ' }), undefined)
  const presets = readPresets([
    { id: 'explain', label: ' Explain ', prompt: 'Why?', delivery: 'send' },
    { id: 'explain', label: 'Again' },
    { id: 'plain', label: 'Plain', delivery: 'other' },
    null,
  ])
  assert.deepEqual(presets, [
    { id: 'explain', label: 'Explain', prompt: 'Why?', delivery: 'send' },
    { id: 'plain', label: 'Plain', prompt: '', delivery: 'draft' },
  ])
  assert.equal(readPresets(Array.from({ length: 20 }, (_, index) => ({ id: `p${String(index)}`, label: 'x' })))?.length, 12)
})

test('nextPresetId skips used ids', () => {
  assert.equal(nextPresetId([]), 'action-1')
  assert.equal(nextPresetId([
    { id: 'action-2', label: 'a', prompt: '', delivery: 'draft' },
    { id: 'x', label: 'b', prompt: '', delivery: 'draft' },
  ]), 'action-3')
})

test('replyText finds a reply by its durable message id', () => {
  const nodes = [
    { kind: 'user', data: { text: 'q' } },
    { kind: 'assistant-step', data: { finalNode: { messageId: 'm1', blocks: [{ kind: 'reasoning', text: 'hmm' }, { kind: 'text', text: 'One ' }, { kind: 'text', text: 'two' }] } } },
    { kind: 'turn-tail', data: { closing: { finalNode: { messageId: 'm2' }, blocks: [{ kind: 'tool-call' }, { kind: 'text', text: 'Final' }] } } },
    { kind: 'turn-tail', data: { closing: null } },
  ]
  assert.equal(replyText(nodes, 'm1'), 'One two')
  assert.equal(replyText(nodes, 'm2'), 'Final')
  assert.equal(replyText(nodes, 'missing'), undefined)
  assert.equal(replyText([{ data: { finalNode: { messageId: 'm3', blocks: [{ kind: 'text', text: '  ' }] } } }], 'm3'), undefined)
})

test('relativeAge buckets without ticking', () => {
  const now = 10 * 24 * 3_600_000
  assert.deepEqual(relativeAge(now, now - 30_000), { key: 'time.now', count: 0 })
  assert.deepEqual(relativeAge(now, now - 5 * 60_000), { key: 'time.minutes', count: 5 })
  assert.deepEqual(relativeAge(now, now - 3 * 3_600_000), { key: 'time.hours', count: 3 })
  assert.deepEqual(relativeAge(now, now - 50 * 3_600_000), { key: 'time.days', count: 2 })
  assert.deepEqual(relativeAge(now, now + 60_000), { key: 'time.now', count: 0 })
  assert.equal(elapsedTime(1_000, 64_900), '1:03')
  assert.equal(elapsedTime(0, 3_601_000), '1:00:01')
  assert.equal(elapsedTime(100, 30), '0:00')
})

test('topicStatus prefers attention over running', () => {
  assert.equal(topicStatus({ running: true, attention: true }), 'attention')
  assert.equal(topicStatus({ running: true, attention: false }), 'running')
  assert.equal(topicStatus({ running: false, attention: false }), 'done')
})

test('list and switcher search titles and committed quotes, keeping order and archive boundaries', () => {
  const base: TopicSummary = { sourceId: 's', topicId: 'a', title: 'Hash table', titleSource: 'user', createdAt: 1,
    updatedAt: 1, archived: false, running: false, attention: false }
  const rows = [base, { ...base, topicId: 'b', title: 'Average cost', quote: { excerpt: 'Hash  TABLE 查找' } },
    { ...base, topicId: 'c', archived: true }]
  assert.deepEqual(matchingTopics(rows, false, ' ＨＡＳＨ table ').map(row => row.topicId), ['a', 'b'])
  assert.deepEqual(matchingTopics(rows, false, '查找').map(row => row.topicId), ['b'])
  assert.deepEqual(matchingTopics(rows, true, '').map(row => row.topicId), ['c'])
})

test('send-back origin is a single line in the quote itself; selected text is left intact', () => {
  assert.equal(attributedQuote('My\nTopic', 'a\nb', new Date(2026, 0, 2, 3, 4)), 'Citer · My Topic · 2026-01-02 03:04\na\nb')
})

test('old evidence with only a seq points to the correct source action', () => {
  const nodes = [{ anchorSeq: 4, data: { messageId: 'question' } }, { data: { closing: { finalNode: { seq: 8, messageId: 'reply' } } } }]
  assert.equal(messageAt(nodes, 4), 'question')
  assert.equal(messageAt(nodes, 8), 'reply')
  assert.equal(messageAt(nodes, 5), undefined)
})

test('usage adds the four disjoint buckets, never reasoning twice, and hides incomplete projections', () => {
  assert.equal(totalTokens({ uncachedInputTokens: 12, cacheReadTokens: 8, cacheWriteTokens: 2, outputTokens: 9, reasoningTokens: 4 }), 31)
  assert.equal(totalTokens({ outputTokens: 2 }), 0)
  assert.equal(totalTokens(undefined), 0)
  assert.equal(readSettings({ boardCheckTimeout: 0 }).boardCheckTimeout, 0)
  assert.equal(readSettings({ boardCheckTimeout: 'off' }).boardCheckTimeout, 30)
})

test('a Session retained by a Citer tab is a Topic', () => {
  assert.equal(isTopicSession(undefined), false)
  assert.equal(isTopicSession({ retainedBy: { mainView: 1 } }), false)
  assert.equal(isTopicSession({ retainedBy: { citeciter: 1 } }), true)
})

test('askRoute keeps Topic selections in their Topic and sends main ones to the source', () => {
  assert.deepEqual(askRoute({ sessionId: 's', topic: false, parentId: undefined }, false), { sourceId: 's', target: 'active' })
  assert.deepEqual(askRoute({ sessionId: 's', topic: false, parentId: undefined }, true), { sourceId: 's', target: 'new' })
  assert.deepEqual(askRoute({ sessionId: 't', topic: true, parentId: 's' }, false), { sourceId: 's', target: { topicId: 't' } })
  assert.deepEqual(askRoute({ sessionId: 't', topic: true, parentId: 's' }, true), { sourceId: 's', target: 'new' })
  assert.equal(askRoute({ sessionId: 't', topic: true, parentId: undefined }, false), undefined)
})
