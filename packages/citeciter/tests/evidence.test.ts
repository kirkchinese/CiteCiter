import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { chatLocation, evidenceNotice, evidenceRecordsOf, locate, project, quotesOf, resolveChatEvidence, resolveTopicEvidence, spanHash } from '../src/host/evidence.ts'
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

test('a space or line break beside a Chinese character does not hide a quote, one between Latin words counts', () => {
  const raw = '先读 **manifest**，再读正文。迟到的响应被丢掉，因为版本不相等。\n第二段讲 DSH 的规则。'
  for (const quote of ['再读正文。\n迟到的响应', '先读manifest，再读正文', '版本不相等。 第二段讲DSH的规则', '第二段讲 DSH 的\n规则']) assert.ok(locate(raw, quote), quote)
  const span = locate(raw, '正文。\n迟到的 响应')
  assert.equal(raw.slice(span!.start, span!.end), '正文。迟到的响应')
  assert.equal(locate('a hash map', 'a hashmap'), undefined)
  assert.equal(locate(raw, '先读正文'), undefined)
  assert.equal(locate('나는 학교에 간다', '나는학교에간다'), undefined)
  // The model copies a wrapped address or JSON line with the break inside a word.
  assert.ok(locate('see https://example.com/packages/reader/src/anchor.ts for it', 'https://example.com/pack\nages/reader'))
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

test('a quote of the Topic itself names the answer, not the excerpt the user sent before', async () => {
  const signal = new AbortController().signal
  const log = arrayLog([
    userEvent(0, '> From the main conversation.\n\nWhat does my colleague mean?'),
    assistantEvent(1, 'It means that **both** sides must be integrable.'),
  ])
  const answer = await resolveTopicEvidence(log, 'both sides must be integrable.', signal)
  assert.deepEqual(answer, { kind: 'topic', role: 'assistant', seq: 1, messageId: 'a1' })
  assert.equal(chatLocation(answer!), 'your own earlier answer in this Topic')
  assert.equal((await resolveTopicEvidence(log, 'What does my colleague mean?', signal))?.role, 'user')
  assert.equal(await resolveTopicEvidence(log, 'From the main conversation.', signal), undefined)
  const text = (evidenceNotice('m1', ['one'], [{ quote: 0, record: answer!, location: chatLocation(answer!) }]).content[0] as { text: string }).text
  assert.match(text, /Quote 1: your own earlier answer in this Topic/u)
  assert.doesNotMatch(text, /read_source_session|unverified/u)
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

test('a framed region goes to the model as a picture behind the text of the notice', () => {
  const claim = (quote: number) => ({ quote, record: { kind: 'document' }, location: `page ${quote}.` })
  const notice = evidenceNotice('m1', ['图一', '一句话', '图二'], [claim(0), claim(1), claim(2)], new Map([[2, { attachmentId: 'b' }], [0, { attachmentId: 'a' }]]) as never)
  assert.match((notice.content[0] as { text: string }).text, /Quote 1: page 0\. Picture 1 below is this region\.\n- Quote 2: page 1\.\n- Quote 3: page 2\. Picture 2 below is this region\./u)
  assert.deepEqual(notice.content.slice(1), [{ type: 'image', attachment: { attachmentId: 'a' } }, { type: 'image', attachment: { attachmentId: 'b' } }])
})

test('excerpt titles keep the first line within 24 CJK or 48 Latin columns', () => {
  assert.equal(excerptTitle('\n\n  **Hash maps** trade memory\nsecond line'), 'Hash maps trade memory')
  const latin = excerptTitle('x'.repeat(100))
  assert.equal(latin, `${'x'.repeat(47)}…`)
  const cjk = excerptTitle('字'.repeat(50))
  assert.equal(cjk, `${'字'.repeat(23)}…`)
  assert.equal(excerptTitle(''), '')
})
