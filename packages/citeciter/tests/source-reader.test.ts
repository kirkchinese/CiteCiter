import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { parseTopicModel } from '../src/host/settings.ts'
import { formatEvent, readSource, SOURCE_READ_LIMIT } from '../src/host/source-reader.ts'
import { arrayLog, assistantEvent, userEvent } from './source-events.ts'

function toolResult(seq: number, text: string, isError = false): SessionEvent {
  return { type: 'tool/result', seq, time: seq, data: { turn: 1, step: 1, message: { id: `r${seq}`, role: 'tool', toolCallId: 'c', content: [{ type: 'text', text }], source: { kind: 'tool' }, ...isError ? { isError } : {} } } } as unknown as SessionEvent
}

function marker(seq: number): SessionEvent {
  return { type: 'turn/start', seq, time: seq, data: {} } as unknown as SessionEvent
}

const signal = new AbortController().signal

test('events format as seq headings; compact hides tool payloads', () => {
  assert.equal(formatEvent(userEvent(3, 'Hi'), 'compact'), '### #3 user\nHi')
  assert.equal(formatEvent(assistantEvent(4, 'Reading.', [{ name: 'read', arguments: '{"path":"a.ts"}' }]), 'compact'), '### #4 assistant\nReading.\nTool call `read`')
  assert.equal(formatEvent(assistantEvent(4, '', [{ name: 'read', arguments: '{"path":"a.ts"}' }]), 'full'), '### #4 assistant\nTool call `read`: {"path":"a.ts"}')
  assert.equal(formatEvent(toolResult(5, 'file text'), 'compact'), '### #5 tool result\n(9 characters)')
  assert.equal(formatEvent(toolResult(5, 'boom', true), 'full'), '### #5 tool error\nboom')
  assert.equal(formatEvent(marker(6), 'full'), undefined)
  assert.equal(formatEvent(userEvent(7, 'context', 'x', 'runtime-context'), 'full'), undefined)
})

test('without a range the newest events that fit are shown, with a cursor backwards', async () => {
  const events = Array.from({ length: 200 }, (_value, seq) => userEvent(seq, `message ${seq} ${'x'.repeat(400)}`))
  const text = await readSource(arrayLog(events), {}, signal)
  assert.ok(Buffer.byteLength(text) <= SOURCE_READ_LIMIT)
  assert.match(text, /### #199 user/u)
  assert.doesNotMatch(text, /### #0 user/u)
  const lowest = Number(/seq (\d+)-199 of 0-199/u.exec(text)?.[1])
  assert.ok(lowest > 100)
  assert.match(text, new RegExp(`Earlier events exist: read with throughSeq: ${lowest - 1}\\.`, 'u'))
})

test('a range reads forward and names where to continue', async () => {
  const events = Array.from({ length: 50 }, (_value, seq) => userEvent(seq, `message ${seq}`))
  const text = await readSource(arrayLog(events), { fromSeq: 10, throughSeq: 12 }, signal)
  assert.match(text, /^Source conversation, seq 10-12 of 0-49 \(compact\)\./u)
  assert.match(text, /### #10 user\nmessage 10\n\n### #11 user\nmessage 11\n\n### #12 user\nmessage 12/u)
  assert.match(text, /Earlier events exist: read with throughSeq: 9\./u)
  assert.match(text, /Later events exist: read with fromSeq: 13\./u)
})

test('a window centers on a seq or on the newest message containing a text', async () => {
  const events = [userEvent(0, 'alpha'), assistantEvent(1, 'beta **gamma**'), marker(2), userEvent(3, 'delta'), assistantEvent(4, 'beta gamma again')]
  const around = await readSource(arrayLog(events), { around: { seq: 1 } }, signal)
  assert.match(around, /seq 0-4 of 0-4/u)
  const byText = await readSource(arrayLog(events), { around: { text: 'beta gamma' }, fromSeq: 0, throughSeq: 3 }, signal)
  assert.match(byText, /Seq 4 is outside the requested range 0-3\./u)
  const found = await readSource(arrayLog(events), { around: { text: 'delta' } }, signal)
  assert.match(found, /### #3 user\ndelta/u)
  assert.match(await readSource(arrayLog(events), { around: { text: 'omega' } }, signal), /^No message of the recent source conversation contains that text/u)
  assert.match(await readSource(arrayLog(events), { around: { seq: 9 } }, signal), /outside the source conversation/u)
  assert.equal(await readSource(arrayLog([]), {}, signal), 'The source conversation is empty.')
})

test('a range never reads beyond one page past what it shows', async () => {
  const events = Array.from({ length: 1000 }, (_value, seq) => userEvent(seq, `message ${seq}`))
  const log = arrayLog(events)
  await readSource(log, { fromSeq: 500, throughSeq: 510 }, signal)
  assert.deepEqual(log.reads, [[500, 511]])
})

test('topicModel parses provider/model and rejects malformed values', () => {
  assert.deepEqual(parseTopicModel('deepseek-official/deepseek-flash'), { provider: 'deepseek-official', model: 'deepseek-flash' })
  assert.deepEqual(parseTopicModel('openrouter/meta/llama'), { provider: 'openrouter', model: 'meta/llama' })
  assert.equal(parseTopicModel(''), undefined)
  assert.equal(parseTopicModel('/model'), undefined)
  assert.equal(parseTopicModel('provider/'), undefined)
})
