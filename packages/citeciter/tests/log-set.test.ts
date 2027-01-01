import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { logSet, recoverMoves } from '../src/host/code/log-set.ts'
import { codeNotice } from '../src/host/code/notice.ts'
import { changesForPicker, freeze, reconstruct, type ChangeSet } from '../src/host/code/material.ts'
import type { SourceLog } from '../src/host/evidence.ts'

const signal = new AbortController().signal

async function fixture(t: TestContext) {
  const root = await mkdtemp(resolve('.log-set-'))
  t.after(async () => {
    assert.ok(root.startsWith(resolve('.log-set-')))
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  const events: SessionEvent[] = []
  let turn = 1
  const push = (type: string, data: object = {}) => {
    const seq = events.length
    events.push({ type, seq, data: { turn, ...data } } as SessionEvent)
    return seq
  }
  const tool = (name: string, args: object, meta: object, failed = false) => {
    const callId = `call-${events.length}`
    push('tool/call', { name, arguments: JSON.stringify(args), callId })
    push('tool/result', { meta, message: { toolCallId: callId, isError: failed } })
  }
  const edit = (path: string, oldText: string, newText: string) => tool('edit', {}, { diffs: [{ path: join(root, path), oldText, newText }] })
  const end = () => {
    push('turn/end')
    const seq = push('workspace/changes')
    turn++
    push('turn/start')
    return seq
  }
  const reads: [number, number][] = []
  const log: SourceLog = { get length() { return events.length }, async read(from, to) {
    reads.push([from, to]); assert.ok(to - from <= 64)
    return events.slice(from, to)
  } }
  push('turn/start')
  return { root, push, end, tool, edit, reads, log, put: (path: string, text: string) => writeFile(join(root, path), text),
    get: (seq: number) => logSet(log, { seq }, root, signal) }
}

async function text(set: ChangeSet | undefined, path = 'a.ts') {
  assert.ok(set)
  const file = set.files.find(file => file.path === path)
  assert.ok(file)
  const diff = await set.diff(file.index, signal)
  assert.ok(diff?.kind === 'text', `${path}: ${file.omitted}`)
  return diff
}

test('a turn is reversed as one change after undoing later edits and shifted lines, with CRLF on disk', async t => {
  const f = await fixture(t)
  f.edit('a.ts', 'return 0', 'return 1')
  f.edit('a.ts', 'return 1', 'return 2')
  const seq = f.end()
  f.edit('b.ts', 'elsewhere', 'not part of this turn')
  f.end()
  f.edit('a.ts', 'return 2', 'return 3')
  f.edit('a.ts', 'head', 'inserted\nhead')
  await f.put('a.ts', 'inserted\r\nhead\r\nreturn 3\r\nend\r\n')
  const set = await f.get(seq)
  assert.deepEqual(set?.origin, { kind: 'turn', turn: 1, seq, rebuilt: true })
  assert.deepEqual([set?.total, set?.added, set?.deleted], [1, 1, 1])
  const diff = await text(set)
  assert.deepEqual(diff.hunks[0]?.lines, [' head', '-return 0', '+return 2', ' end'])
  const frozen = await freeze(set!, undefined, signal)
  assert.equal(frozen.material.files[0]?.body, 'hunks')
  assert.deepEqual(frozen.bodies.get('f1')?.rows.map(row => row.text), ['head', 'return 0', 'return 2', 'end'])
})

test('fallback uses unique current context without guessing positions or deleted files', async t => {
  const f = await fixture(t)
  for (const path of ['a.ts', 'twice.ts', 'missing.ts', 'partial.ts']) f.edit(path, 'old', 'new')
  const seq = f.end()
  f.edit('a.ts', 'new', 'later')
  await f.put('a.ts', 'extra\nnew\n')
  await f.put('twice.ts', 'new\nnew\n')
  await f.put('partial.ts', 'newer\n')
  const set = await f.get(seq)
  assert.deepEqual((await text(set)).hunks[0]?.lines, [' extra', '-old', '+new'])
  assert.deepEqual(set?.files.slice(1).map(file => file.omitted), ['unavailable', 'missing', 'unavailable'])
})

test('write create, overwrite, patch addition and a recorded deletion retain existence and line counts', async t => {
  const f = await fixture(t)
  f.tool('write', { file_path: 'a.ts', content: 'hello\r\n' }, { operation: 'create', diffs: [], path: join(f.root, 'a.ts') })
  f.tool('write', { file_path: 'b.ts', content: 'not trusted' }, { operation: 'update', diffs: [{ path: 'b.ts', oldText: 'old', newText: 'new' }] })
  f.tool('apply_patch', { input: '*** Begin Patch\n*** Add File: c.ts\n+added\n*** Delete File: d.ts\n*** End Patch' },
    { stopped: false, diffs: [{ path: join(f.root, 'd.ts'), oldText: 'removed\n', newText: '' }] })
  const seq = f.end()
  await f.put('a.ts', 'hello\n'); await f.put('b.ts', 'new'); await f.put('c.ts', 'added\n')
  const set = await f.get(seq)
  assert.equal((await text(set)).before, false)
  assert.deepEqual((await text(set, 'b.ts')).hunks[0]?.lines, ['-old', '+new'])
  assert.equal((await text(set, 'c.ts')).before, false)
  const removed = await text(set, 'd.ts')
  assert.equal(removed.after, false)
  assert.equal(reconstruct(removed).rows[0]?.text, 'removed')
  assert.deepEqual([set?.total, set?.added, set?.deleted], [4, 3, 2])
})

test('a later tool deletion recovers the missing file, but a stale creation cannot claim an unrelated file', async t => {
  const f = await fixture(t)
  f.edit('a.ts', 'before', 'after')
  f.tool('write', { content: 'seed' }, { path: 'b.ts', operation: 'create' })
  const seq = f.end()
  f.tool('apply_patch', { input: '*** Begin Patch\n*** Delete File: a.ts\n*** End Patch' },
    { stopped: false, diffs: [{ path: 'a.ts', oldText: 'after\n', newText: '' }] })
  await f.put('b.ts', 'seed plus an unrecorded change')
  const set = await f.get(seq)
  assert.deepEqual((await text(set)).hunks[0]?.lines, ['-before', '+after'])
  assert.equal(set?.files[1]?.omitted, 'unavailable')
})

test('a successful exact patch move supplies a missing old path without changing live indexes or guessing', async t => {
  const f = await fixture(t)
  f.tool('apply_patch', { input: '*** Begin Patch\n*** Update File: old.ts\n*** Move to: new.ts\n@@\n export const value = 1\n*** End Patch' },
    { stopped: false, diffs: [{ path: 'old.ts', oldText: 'export const value = 1\n', newText: '' }] })
  await f.put('new.ts', 'export const value = 1\n')
  const rebuilt = await f.get(f.end())
  assert.ok(rebuilt)
  assert.equal(rebuilt.files.length, 1)
  assert.equal(rebuilt.files[0]?.from, 'old.ts')
  const live: ChangeSet = { ...rebuilt, origin: { kind: 'turn', turn: 1, seq: 4 }, files: [
    { index: 0, path: 'new.ts', added: 0, deleted: 0 }, { index: 1, path: 'unknown.ts', added: 0, deleted: 0 },
  ], async diff() { throw new Error('Missing old path') } }
  const frozen = await freeze(recoverMoves(live, rebuilt), undefined, signal)
  assert.equal(frozen.material.files[0]?.status, 'renamed')
  assert.equal(frozen.material.files[1]?.omitted, 'unavailable')
  assert.equal(frozen.bodies.get('f1')?.rows[0]?.kind, 'context')
  assert.match(codeNotice(frozen, []), /old\.ts → new\.ts renamed/u)
  assert.match(codeNotice(await freeze(rebuilt, undefined, signal), []), /changes made by commands are missing/u)
})

test('protection applies on both sides with its own reason; skipped calls and commands never become code', async t => {
  const f = await fixture(t)
  f.edit('credentials.json', 'before', 'after')
  f.edit('a.ts', '-----BEGIN PRIVATE KEY-----', 'after')
  f.edit('../outside.ts', 'outside', 'after')
  f.tool('write', { content: 'secret' }, { operation: 'create', path: 'failed.ts' }, true)
  f.tool('apply_patch', { input: '*** Begin Patch\n*** Add File: skipped.ts\n+added\n*** End Patch' }, { stopped: true, diffs: [] })
  f.tool('pwsh', {}, { diffs: [{ path: 'pretend.ts', oldText: 'bad', newText: 'bad' }] })
  await f.put('a.ts', 'after\n')
  const set = await f.get(f.end())
  assert.equal(set?.total, 3)
  const picker = await changesForPicker(set, signal)
  assert.ok(picker.state === 'ready')
  assert.deepEqual(picker.files.map(file => [file.path.split('/').at(-1), file.omitted, file.line]),
    [['credentials.json', 'private', undefined], ['a.ts', 'secret', 1], ['outside.ts', 'missing', undefined]])
  assert.equal((await freeze(set!, [0, 1, 2], signal)).bodies.size, 0)
})

test('after a restart, edits in a folder beside the working folder are rebuilt under their absolute paths', async t => {
  const f = await fixture(t)
  await mkdir(join(f.root, 'cwd'))
  await mkdir(join(f.root, 'other', 'docs'), { recursive: true })
  const doc = join(f.root, 'other', 'docs', 'plan.md')
  f.tool('edit', {}, { diffs: [{ path: doc, oldText: 'Fly high.', newText: 'Fly low first.' }] })
  const seq = f.end()
  await writeFile(doc, '# Plan\nFly low first.\n')
  const set = await logSet(f.log, { seq }, join(f.root, 'cwd'), signal)
  assert.deepEqual(set?.files.map(file => [file.path, file.omitted]), [[doc.replaceAll('\\', '/'), undefined]])
  assert.deepEqual((await text(set, doc.replaceAll('\\', '/'))).hunks[0]?.lines, [' # Plan', '-Fly high.', '+Fly low first.'])
})

test('a bounded scan pins the event, stops before unrelated history and honors cancellation', async t => {
  const f = await fixture(t)
  for (let i = 0; i < 1200; i++) f.push('step/start')
  f.end()
  f.edit('a.ts', 'first', 'last')
  await f.put('a.ts', 'last')
  const seq = f.end()
  for (let i = 0; i < 135; i++) f.push('step/start')
  assert.ok(await f.get(seq))
  assert.ok(Math.min(...f.reads.map(([from]) => from)) > 1100)
  assert.equal(await f.get(seq - 1), undefined)
  await assert.rejects(logSet(f.log, { seq }, f.root, AbortSignal.abort()), { name: 'AbortError' })
  const tooOld = { length: seq + 20_001, read() { throw new Error('Out-of-budget read') } }
  assert.equal(await logSet(tooOld, { seq }, f.root, signal), undefined)
})
