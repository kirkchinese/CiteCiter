import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { briefing } from '../src/host/workspace/briefing.ts'
import { readSource } from '../src/host/source-reader.ts'

const signal = new AbortController().signal

test('a Topic is told which repository its source changed last, by full path, and which files only share the name', async t => {
  // The owner worked in Drone_3D-01 while the agent changed Fly2Twin-VLN; both have a README.md.
  const root = await realpath(await mkdtemp(join(tmpdir(), 'citer-briefing-')))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }))
  const cwd = join(root, 'Drone_3D-01'), other = join(root, 'Fly2Twin-VLN')
  for (const [dir, head] of [[cwd, 'ref: refs/heads/main'], [other, 'ref: refs/heads/dev']] as const) {
    await mkdir(join(dir, '.git'), { recursive: true })
    await mkdir(join(dir, 'survey'), { recursive: true })
    await writeFile(join(dir, '.git', 'HEAD'), `${head}\n`)
    await writeFile(join(dir, 'README.md'), 'x')
  }
  let seq = 0
  const event = (type: string, data: object) => ({ seq: seq++, type, data }) as unknown as SessionEvent
  const call = (turn: number, callId: string, name: string, args: object) => event('tool/call', { turn, step: 1, callId, name, arguments: JSON.stringify(args) })
  const result = (toolCallId: string, isError = false) => event('tool/result', { message: { toolCallId, isError, content: [] } })
  const events = [
    event('turn/start', { turn: 1 }), call(1, 'a', 'write', { file_path: 'src/old.py' }), result('a'),
    event('turn/start', { turn: 2 }), call(2, 'b', 'edit', { file_path: join(other, 'README.md') }), result('b'),
    call(2, 'c', 'apply_patch', { input: `*** Begin Patch\n*** Update File: ${join(other, 'survey', 'fetch.py')}\n@@\n-a\n+b\n*** End Patch` }), result('c'),
    call(2, 'd', 'write', { file_path: 'denied.txt' }), result('d', true),
    event('turn/start', { turn: 3 }), call(3, 'e', 'read', { file_path: join(cwd, 'README.md') }), result('e'),
  ]
  const log = { length: events.length, read: async (from: number, to: number) => events.slice(from, to) }
  const text = await briefing({ log, title: ' 整理综述 ', cwd }, signal)
  assert.match(text, /^Source conversation "整理综述": 3 turns, seq 0–\d+\. It works in .*Drone_3D-01 \(git, branch main\)\./u)
  assert.match(text, /It also worked in: .*Fly2Twin-VLN \(git, branch dev\)\./u)
  assert(text.includes(`Files it changed last, in turn 2: ${join(other, 'README.md')}, ${join(other, 'survey', 'fetch.py')}.`) || text.includes(`Files it changed last, in turn 2: ${join(other, 'survey', 'fetch.py')}, ${join(other, 'README.md')}.`), text)
  assert(!text.includes('denied.txt') && !text.includes('old.py'))
  assert(text.includes(`Files of the same name lie elsewhere and are not meant: ${join(cwd, 'README.md')}. Use full paths.`), text)
  const plain = await briefing({ log: { length: 0, read: async () => [] }, title: undefined, cwd: root }, signal)
  assert.equal(plain, `Source conversation: 0 turns, seq 0–0. It works in ${root}.`)
})

test('a briefing names twenty changed files and the call that lists the others', async () => {
  let seq = 0
  const event = (type: string, data: object) => ({ seq: seq++, type, data }) as unknown as SessionEvent
  const events = [event('turn/start', { turn: 1 }), ...Array.from({ length: 25 }, (_, i) =>
    event('tool/call', { turn: 1, step: 1, callId: `w${i}`, name: 'write', arguments: JSON.stringify({ file_path: `笔记/第${i}章.md` }) }))]
  const text = await briefing({ log: { length: events.length, read: async (from: number, to: number) => events.slice(from, to) }, title: '写书', cwd: tmpdir() }, signal)
  assert.match(text, /第24章\.md.*第5章\.md and 5 more, named in its edit calls: read_source_session\(\{"fromSeq":1,"throughSeq":25,"detail":"full"\}\)\. Changes made/u)
})

test('the call for the other changed files begins at the message that made the edits, so a full read names them', async () => {
  // DSH logs a call after the assistant message that carries it, and a read shows the arguments with that message.
  const files = Array.from({ length: 25 }, (_, i) => `笔记/第${i}章.md`)
  const calls = files.map((path, i) => ({ name: 'write', arguments: JSON.stringify({ file_path: path }), id: `w${i}` }))
  const raw = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'assistant/message', data: { turn: 1, step: 1, message: { id: 'a', role: 'assistant', content: calls.map(call => ({ type: 'tool-call', ...call })) } } },
    ...calls.map(({ id, ...call }) => ({ type: 'tool/call', data: { turn: 1, step: 1, callId: id, ...call } })),
  ]
  const events = raw.map((event, seq) => ({ seq, ...event })) as unknown as SessionEvent[]
  const log = { length: events.length, read: async (from: number, to: number) => events.slice(from, to) }
  const text = await briefing({ log, title: '写书', cwd: tmpdir() }, signal)
  const [, fromSeq, throughSeq] = /"fromSeq":(\d+),"throughSeq":(\d+)/u.exec(text)!.map(Number)
  assert.deepEqual([fromSeq, throughSeq], [1, 26])
  const read = await readSource(log, { fromSeq, throughSeq, detail: 'full' }, signal)
  assert(files.every(path => read.includes(path)))
})
