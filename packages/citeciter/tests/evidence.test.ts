import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { evidenceNotice, evidenceRecordsOf, locate, project, quotesOf, resolveChatEvidence, spanHash } from '../src/host/evidence.ts'
import { excerptTitle } from '../src/host/topic-title.ts'
import { arrayLog, assistantEvent, userEvent } from './source-events.ts'

test('quotes are the blockquotes of a message, markers removed', () => {
  assert.deepEqual(quotesOf('> first line\n> second line\n\nWhy?\n\n   > another\n>\n\nnot > a quote'), ['first line\nsecond line', 'another'])
  assert.deepEqual(quotesOf('no quotes here'), [])
})

test('a quote copied from rendered Markdown is located in the raw text', () => {
  const raw = 'Intro.\n\n## Result\n\nA **hash map** stores `key` pairs, see [the docs](https://example.com/x "t").\n\n- item one\n- item two'
  const span = locate(raw, 'A hash map stores key pairs, see the docs.')
  assert.ok(span !== undefined)
  assert.equal(raw.slice(span.start, span.end), 'A **hash map** stores `key` pairs, see [the docs](https://example.com/x "t").')
  assert.deepEqual(locate(raw, 'item one item two') !== undefined, true)
  assert.equal(locate(raw, 'not in the text'), undefined)
  assert.equal(locate(raw, '   '), undefined)
  assert.equal(project('a\n\n  b').text, 'a b')
})

test('chat evidence is found newest first, preferring the named message', async () => {
  const events = [
    userEvent(0, 'What is a hash map?'),
    assistantEvent(1, 'A hash map trades memory for speed.'),
    userEvent(2, 'And a tree?'),
    assistantEvent(3, 'A tree keeps order. A hash map trades memory for speed.'),
  ]
  const signal = new AbortController().signal
  const newest = await resolveChatEvidence(arrayLog(events), 'a hash map trades memory for speed', undefined, signal)
  assert.equal(newest, undefined)
  const found = await resolveChatEvidence(arrayLog(events), 'A hash map trades memory for speed.', undefined, signal)
  assert.equal(found?.seq, 3)
  assert.equal(found?.messageId, 'a3')
  assert.equal(found?.role, 'assistant')
  const named = await resolveChatEvidence(arrayLog(events), 'A hash map trades memory for speed.', 'a1', signal)
  assert.equal(named?.seq, 1)
  assert.equal(named?.start, 0)
  assert.equal(named?.hash, spanHash('A hash map trades memory for speed.'))
})

test('the search reads bounded pages and stops at its event cap', async () => {
  const events = Array.from({ length: 1000 }, (_value, seq) => userEvent(seq, `message ${seq}`))
  const log = arrayLog(events)
  const found = await resolveChatEvidence(log, 'message 5', undefined, new AbortController().signal, { page: 100, maxEvents: 300 })
  assert.equal(found, undefined)
  assert.deepEqual(log.reads, [[900, 1000], [800, 900], [700, 800]])
  const near = await resolveChatEvidence(arrayLog(events), 'message 950', undefined, new AbortController().signal, { page: 100, maxEvents: 300 })
  assert.equal(near?.seq, 950)
})

test('only human and assistant messages are searched', async () => {
  const events = [userEvent(0, 'secret context', 'n0', 'runtime-context'), assistantEvent(1, '', [{ name: 'read', arguments: '{"path":"secret context"}' }])]
  assert.equal(await resolveChatEvidence(arrayLog(events), 'secret context', undefined, new AbortController().signal), undefined)
})

test('the evidence notice lists every quote and keeps the records in its source', () => {
  const notice = evidenceNotice('m1', ['one', 'two'], [{ quote: 1, record: { kind: 'chat', seq: 4 }, location: 'source conversation, seq 4' }])
  assert.equal(notice.role, 'user')
  assert.equal(notice.source.kind, 'citeciter-evidence')
  const text = (notice.content[0] as { text: string }).text
  assert.match(text, /Quote 1: not located/u)
  assert.match(text, /Quote 2: source conversation, seq 4/u)
  const event = { type: 'user/message', seq: 9, time: 9, data: notice } as unknown as SessionEvent
  assert.deepEqual(evidenceRecordsOf(event), [{ kind: 'chat', seq: 4, quote: 1 }])
  assert.equal(evidenceRecordsOf(userEvent(1, 'plain')), undefined)
})

test('excerpt titles keep the first line within 40 CJK or 80 Latin columns', () => {
  assert.equal(excerptTitle('\n\n  **Hash maps** trade memory\nsecond line'), 'Hash maps trade memory')
  const latin = excerptTitle('x'.repeat(100))
  assert.equal(latin, `${'x'.repeat(80)}…`)
  const cjk = excerptTitle('字'.repeat(50))
  assert.equal(cjk, `${'字'.repeat(40)}…`)
  assert.equal(excerptTitle(''), '')
})
