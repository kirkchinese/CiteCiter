import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { parseTopicModel } from '../src/host/settings.ts'
import { locate } from '../src/host/evidence.ts'
import { readSource, WINDOW_CHARS } from '../src/host/source-reader.ts'
import { arrayLog, assistantEvent, userEvent } from './source-events.ts'

function toolResult(seq: number, text: string, isError = false): SessionEvent {
  return { type: 'tool/result', seq, time: seq, data: { turn: 1, step: 1, message: { id: `r${seq}`, role: 'tool', toolCallId: 'c', content: [{ type: 'text', text }], source: { kind: 'tool' }, ...isError ? { isError } : {} } } } as unknown as SessionEvent
}

function marker(seq: number): SessionEvent {
  return { type: 'turn/start', seq, time: seq, data: {} } as unknown as SessionEvent
}

function reasoning(seq: number, thought: string, text: string): SessionEvent {
  const event = assistantEvent(seq, text) as unknown as { data: { message: { content: object[] } } }
  event.data.message.content.unshift({ type: 'reasoning', text: thought })
  return event as unknown as SessionEvent
}

const signal = new AbortController().signal
const body = async (events: readonly SessionEvent[], detail: 'compact' | 'full') =>
  (await readSource(arrayLog(events), { detail }, signal)).split('\n\n').slice(1).join('\n\n')

test('compact has messages under seq headings and one line for the tool calls in between', async () => {
  const events = [userEvent(0, 'Hi'), assistantEvent(1, 'Reading.', [{ name: 'read', arguments: '{"path":"a.ts"}' }]), toolResult(2, 'file text'),
    assistantEvent(3, '', [{ name: 'read', arguments: '{}' }, { name: 'edit', arguments: '{}' }]), toolResult(4, 'boom', true), marker(5),
    assistantEvent(6, 'Done.'), userEvent(7, 'context', 'x', 'runtime-context')]
  assert.equal(await body(events, 'compact'), '### #0 user\nHi\n\n### #1 assistant\nReading.\n\n(Tools, #1-4: read ×2, edit, 1 failed)\n\n### #6 assistant\nDone.')
})

test('full adds arguments field by field, results and reasoning', async () => {
  const events = [reasoning(0, 'Think first.', 'I will edit.'), assistantEvent(1, '', [{ name: 'edit', arguments: JSON.stringify({ file_path: 'a.ts', new_string: 'one\ntwo', replace_all: true }) }]),
    toolResult(2, 'ok'), toolResult(3, 'boom', true)]
  assert.equal(await body(events, 'full'), ['### #0 assistant\nReasoning:\nThink first.\nI will edit.',
    '### #1 assistant\nTool call `edit`:\nfile_path: a.ts\nnew_string:\none\ntwo\nreplace_all: true', '### #2 tool result\nok', '### #3 tool error\nboom'].join('\n\n'))
})

test('a message of any length is whole in both details, also in Chinese, in lines that DSH\'s grep shows whole', async () => {
  // The owner's case: messages were cut at 2000 and 12 000 characters and the model had no way to the rest.
  const long = Array.from({ length: 3000 }, (_v, n) => `第${n}句，讲清楚为什么要这样改。`).join('')
  assert.ok(long.length > 40_000)
  for (const detail of ['compact', 'full'] as const) {
    const text = await readSource(arrayLog([userEvent(0, '你好'), assistantEvent(1, long), toolResult(2, long)]), { detail }, signal)
    const shown = /### #1 assistant\n([^]*?)(?:\n\n###|$)/u.exec(text)?.[1] ?? ''
    assert.equal(shown.replaceAll('\n', ''), long, detail)
    if (detail === 'full') assert.ok(text.replaceAll('\n', '').includes(`tool result${long}`))
    assert.ok(text.split('\n').every(line => Buffer.byteLength(line) <= 2000))
    assert.match(text, /^Source conversation, seq 0-2 of 0-2 \((?:compact|full); lines over 600 characters are wrapped\)\./u)
    // A quote the model copies across such a break is found in the message again.
    const lines = shown.split('\n')
    for (const break_ of [1, 2, 20]) assert.ok(locate(long, `${lines[break_ - 1]!.slice(-20)}\n${lines[break_]!.slice(0, 20)}`), `break ${break_}`)
  }
})

test('a long line breaks at a space or Chinese punctuation, never inside a word', async () => {
  const words = Array.from({ length: 400 }, (_v, n) => `packages/reader/src/part${n}.ts`).join(' ')
  const shown = (await readSource(arrayLog([assistantEvent(0, words)]), {}, signal)).split('\n').slice(3)
  assert.ok(shown.length > 10 && shown.every(line => /part\d+\.ts ?$/u.test(line)))
})

test('everyone who speaks in the conversation is shown, and added context only in full', async () => {
  const events = [userEvent(0, '每天八点看看有没有新论文', 'u0', 'schedule'), userEvent(1, 'Agent reader sent a message: 找到两篇', 'u1', 'agent-message'),
    userEvent(2, 'Time: 08:00', 'u2', 'latest-reminder')]
  assert.equal(await body(events, 'compact'), '### #0 scheduled message\n每天八点看看有没有新论文\n\n### #1 other agent\nAgent reader sent a message: 找到两篇')
  assert.match(await body(events, 'full'), /### #2 context \(latest-reminder\)\nTime: 08:00$/u)
  assert.match(await readSource(arrayLog(events), { around: { text: '找到两篇' } }, signal), /### #1 other agent/u)
})

test('a question card and the answer of the user are part of the conversation', async () => {
  const card = { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ id: 'when', question: '现在发布吗？' }] }) }
  const events = [assistantEvent(0, '', [card, { name: 'read', arguments: '{}' }]), toolResult(1, '{"answers":[{"id":"when","selected":["先不发"]}]}')]
  assert.equal(await body(events, 'compact'), ['### #0 assistant\nAsked the user:\nquestions: [{"id":"when","question":"现在发布吗？"}]', '(Tools, #0: read)',
    '### #1 user\nAnswered: {"answers":[{"id":"when","selected":["先不发"]}]}'].join('\n\n'))
  assert.match(await readSource(arrayLog(events), { around: { text: '先不发' } }, signal), /### #1 user/u)
})

test('without arguments the whole conversation comes back, however long', async () => {
  const events = Array.from({ length: 1200 }, (_value, seq) => userEvent(seq, `第 ${seq} 条 ${'字'.repeat(400)}`))
  const text = await readSource(arrayLog(events), {}, signal)
  assert.match(text, /^Source conversation, seq 0-1199 of 0-1199 \(compact\)\./u)
  assert.equal(text.match(/^### #\d+ user$/gmu)?.length, 1200)
  assert.doesNotMatch(text, /events exist/u)
})

test('where DSH keeps no long results a read ends early, newest first, and names where to go on', async () => {
  const events = Array.from({ length: 200 }, (_value, seq) => userEvent(seq, `message ${seq} ${'x'.repeat(400)}`))
  const text = await readSource(arrayLog(events), {}, signal, { range: 20_000 })
  assert.ok(text.length <= 20_400)
  assert.match(text, /### #199 user/u)
  const lowest = Number(/seq (\d+)-199 of 0-199/u.exec(text)?.[1])
  assert.ok(lowest > 100)
  assert.match(text, new RegExp(`Earlier events exist: read with throughSeq: ${lowest - 1}\\.`, 'u'))
  assert.match(await readSource(arrayLog(events), { fromSeq: 0 }, signal, { range: 20_000 }), /Later events exist: read with fromSeq: \d+\./u)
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
  assert.match(await readSource(arrayLog(events), { around: { text: 'omega' } }, signal), /^No message in seq 0-4 contains that text\. Tool calls and results are not searched/u)
  assert.match(await readSource(arrayLog(events), { around: { seq: 9 } }, signal), /outside the source conversation/u)
  assert.equal(await readSource(arrayLog([]), {}, signal), 'The source conversation is empty.')
})

test('a window keeps the place asked for in sight: it stays below the size DSH shortens, unless that one message is longer', async () => {
  const events = Array.from({ length: 400 }, (_value, seq) => userEvent(seq, `${seq} ${'字'.repeat(500)}`))
  const text = await readSource(arrayLog(events), { around: { seq: 200 } }, signal)
  assert.ok(text.length <= WINDOW_CHARS + 400 && text.length > WINDOW_CHARS / 2)
  assert.match(text, /### #200 user/u)
  const huge = [...events.slice(0, 200), assistantEvent(200, '长'.repeat(80_000)), ...events.slice(201)]
  assert.ok((await readSource(arrayLog(huge), { around: { seq: 200 } }, signal)).replaceAll('\n', '').includes('长'.repeat(80_000)))
  // The conversation of a working agent: hundreds of short messages, each with a call.
  const working = Array.from({ length: 4000 }, (_value, seq) => seq % 2 ? toolResult(seq, 'ok') : assistantEvent(seq, `第 ${seq} 步`, [{ name: 'pwsh', arguments: '{}' }]))
  const window = await readSource(arrayLog(working), { around: { seq: 2000 } }, signal)
  assert.ok(window.length <= WINDOW_CHARS + 400 && window.length > WINDOW_CHARS / 2, String(window.length))
})

test('a text at the beginning of a long conversation is found', async () => {
  const events = [userEvent(0, '最早的那句话'), ...Array.from({ length: 12_000 }, (_value, index) => marker(index + 1))]
  assert.match(await readSource(arrayLog(events), { around: { text: '最早的那句' } }, signal), /### #0 user\n最早的那句话/u)
})

test('pictures and files are named with the copy DSH keeps, so the model can open them itself', async () => {
  const event = userEvent(0, '看这张图') as unknown as { data: { content: object[] } }
  event.data.content.push({ type: 'image', attachment: { attachmentId: 'sha256:1', name: '封面.png' } }, { type: 'image', attachment: { attachmentId: 'sha256:2' } },
    { type: 'file', attachment: { attachmentId: 'sha256:3', name: 'README.md' } })
  const events = [event as unknown as SessionEvent, assistantEvent(1, '看到了。', [{ name: 'read_image', arguments: '{}' }])]
  const shown = toolResult(2, 'image') as unknown as { data: { message: { content: object[] } } }
  shown.data.message.content.push({ type: 'image', attachment: { attachmentId: 'sha256:4', name: '截图.png' } })
  const log = arrayLog([...events, shown as unknown as SessionEvent])
  const pathOf = ({ attachment }: { attachment: { attachmentId: string } }) => attachment.attachmentId === 'sha256:2' ? undefined : `C:\\store\\${attachment.attachmentId.slice(7)}`
  const compact = await readSource(log, {}, signal, { pathOf })
  assert.ok(compact.includes('### #0 user\n看这张图\n[picture "封面.png": C:\\store\\1]\n[picture: its saved copy cannot be read here]\n[file "README.md": C:\\store\\3]'), compact)
  assert.match(compact, /\n\nSee a picture with read_image and a file with read, by the path beside it\.$/u)
  assert.doesNotMatch(compact, /store\\4/u)
  assert.ok((await readSource(log, { detail: 'full' }, signal, { pathOf })).includes('### #2 tool result\nimage\n[picture "截图.png": C:\\store\\4]'))
  assert.doesNotMatch(await readSource(arrayLog([userEvent(0, '没有图')]), {}, signal, { pathOf }), /read_image/u)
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
