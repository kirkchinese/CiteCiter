import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { test, type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { buildSessionHeader, SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import type { WorkspaceChanges, WorkspaceFileDiff } from '@deepseek-ai/dsh-workspace-changes'
import { TOKEN_CLASSES } from '@citeciter/lecture-engine'
import { BoardHost } from '../src/host/board/feature.ts'
import { TopicStore, type TopicRecord } from '../src/host/catalog.ts'
import { createHighlight } from '../src/host/code/highlight.ts'
import { changesForPicker, freeze, generated, turnSet, type Row, type TextDiff } from '../src/host/code/material.ts'
import { codeNotice, conversation, installCodeNotice } from '../src/host/code/notice.ts'
import { FrozenCode, reasonSentence } from '../src/host/code/source.ts'
import { MaterialStore } from '../src/host/code/store.ts'
import type { TopicFeature } from '../src/host/feature.ts'
import { PaperSets } from '../src/host/paper/sets.ts'
import type { Config } from '../src/host/settings.ts'
import { TopicRuntime } from '../src/host/topics.ts'

const signal = new AbortController().signal
const sourceId = SessionId(`session-${randomUUID()}`)
const origin = { kind: 'turn', seq: 3 } as const
const secret = '-----BEGIN PRIVATE KEY-----'
const events = [
  { type: 'turn/start', seq: 0, data: { turn: 1 } },
  { type: 'user/message', seq: 1, data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Serve **oldest** first.' }] } },
  { type: 'assistant/message', seq: 2, data: { turn: 1, message: { role: 'assistant', content: [{ type: 'text', text: 'Now FIFO.' }] } } },
  { type: 'workspace/changes', seq: 3, data: { turn: 1 } },
] as unknown as SessionEvent[]
const log = { length: events.length, async read(from: number, to: number) { return events.slice(from, to) } }

async function fixture(t: TestContext) {
  const root = await mkdtemp(resolve('.code-host-'))
  t.after(async () => {
    assert.ok(root.startsWith(resolve('.code-host-')))
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  return { root, put: (path: string, text: string) => writeFile(join(root, path), text) }
}

function binary(path: string): WorkspaceFileDiff { return { path, display: path, kind: 'binary' } }
function change(path: string, lines = ['-\treturn jobs.pop()', '+\treturn jobs.shift()'], after = true): TextDiff {
  return { kind: 'text', path, display: path, before: true, after, coarse: false, hunks: [{ oldStart: 1, newStart: 1,
    oldLines: lines.filter(s => s[0] !== '+').length, newLines: lines.filter(s => s[0] !== '-').length, lines }] }
}
function live(root: string, diffs: WorkspaceFileDiff[]) {
  const files = diffs.map(diff => {
    const lines = diff.kind === 'text' ? diff.hunks.flatMap(h => h.lines) : []
    return { path: diff.path, display: diff.display, added: lines.filter(s => s[0] === '+').length, deleted: lines.filter(s => s[0] === '-').length,
      ...(diff.kind === 'binary' ? { binary: true as const } : {}) }
  })
  const calls: number[] = []
  const service: WorkspaceChanges = {
    summary(id, seq) {
      if (seq !== origin.seq || id !== sourceId) return
      return { turn: 1, cwd: root, files, total: files.length, added: files.reduce((sum, f) => sum + f.added, 0), deleted: files.reduce((sum, f) => sum + f.deleted, 0) }
    },
    async diff(id, seq, index) { assert.equal(id, sourceId); assert.equal(seq, origin.seq); calls.push(index); return diffs[index] },
  }
  return { service, calls, set: turnSet(service, sourceId, origin.seq)! }
}

test('pin the requested comparison; filter both sides, preserve tabs, word marks, deletion and safe hunks only', async t => {
  const { root, put } = await fixture(t)
  await put('queue.ts', '\treturn jobs.shift()\r\n// later\r\n')
  await put('surround.ts', `\treturn jobs.shift()\n${secret}\n`)
  await put('stale.ts', 'a later edit\n')
  const { service, set, calls } = live(root, [change('queue.ts'), change('.env'), binary('blob'), change('min.min.js'),
    change('old.ts', [`-${secret}`, '+removed']), change('new.ts', ['-before', `+${secret}`]), change('surround.ts'),
    change('stale.ts'), change('dead.ts', ['-retired'], false), change('pnpm-lock.yaml'), change('../outside.ts')])
  assert.equal(turnSet(service, sourceId, 4), undefined)
  assert.deepEqual(await changesForPicker(undefined, signal), { state: 'gone' })
  const picker = await changesForPicker(set, signal)
  assert.equal(picker.state, 'ready')
  assert.deepEqual(picker.files.map(file => file.omitted), [undefined, 'private', 'binary', 'generated', 'secret', 'secret', undefined, undefined, undefined, 'generated', undefined])
  assert.deepEqual(picker.files.map(file => file.line), [undefined, undefined, undefined, undefined, 1, 1, undefined, undefined, undefined, undefined, undefined])
  assert.equal(picker.files[10]?.path, resolve(root, '../outside.ts').replaceAll('\\', '/'))
  assert(!calls.includes(1) && !calls.includes(2))
  assert(generated('file.ts', 2001) && !generated('file.ts', 2000))
  const frozen = await freeze(set, undefined, signal)
  assert.deepEqual(frozen.material.files.filter(file => file.body !== 'none').map(file => [file.path, file.body]),
    [['queue.ts', 'full'], ['surround.ts', 'hunks'], ['stale.ts', 'hunks'], ['dead.ts', 'full'], [picker.files[10]!.path, 'hunks']])
  assert.equal(frozen.material.files[8]?.status, 'deleted')
  const rows = frozen.bodies.get('f1')!.rows
  assert.deepEqual(rows.map(row => row.text), ['\treturn jobs.pop()', '\treturn jobs.shift()', '// later'])
  assert.deepEqual(rows[0]?.marks, [[13, 16]])
  assert.deepEqual(rows[1]?.marks, [[13, 18]])
  assert.equal(frozen.bodies.get('f9')?.rows[0]?.old, 1)
  assert(!JSON.stringify([...frozen.bodies]).includes(secret))
  assert.deepEqual([...(await freeze(set, [1, 3, 4], signal)).bodies.keys()], ['f4'])
  const notice = codeNotice(frozen, await conversation(log, set.origin, signal))
  assert.match(notice, /Request \(seq 1\): Serve \*\*oldest\*\* first\.\nAnswer \(seq 2\): Now FIFO\./u)
  assert.match(notice, /- 1  \treturn jobs.pop\(\)\n\+ 1  \treturn jobs.shift\(\)/u)
  assert(!notice.includes(secret) && !notice.includes('// later'))
})

test('a long request in the change-set note keeps 4000 Chinese characters and names the call for the whole message', async () => {
  const request = '请把队列改成先进先出，'.repeat(600)
  const long = events.map(event => event.type === 'user/message' ? { ...event, data: { ...event.data, content: [{ type: 'text', text: request }] } } : event) as SessionEvent[]
  const [line] = await conversation({ length: long.length, async read(from: number, to: number) { return long.slice(from, to) } }, { kind: 'turn', seq: 3, turn: 1 } as never, signal)
  assert.ok(line!.startsWith(`Request (seq 1): ${request.slice(0, 3000)}`))
  assert.ok(line!.length <= 4000 + 'Request (seq 1): '.length)
  assert.match(line!, / … \[cut; the whole message: read_source_session\(\{"fromSeq":1,"throughSeq":1\}\)\]$/u)
})

test('cap changed rows, whole files, code file count and notice bytes without cutting through a hunk', async t => {
  const { root, put } = await fixture(t)
  await put('many.ts', '\treturn jobs.shift()\n' + 'blank\n'.repeat(5000))
  const huge = change('huge.ts', Array.from({ length: 1501 }, () => '+line'))
  // Counted in characters: 40 lines of 3000 Chinese characters overflow the note, 40 of 1000 would fit now.
  const long = change('long.ts', Array.from({ length: 40 }, () => '+' + '中'.repeat(3000)))
  const set = live(root, [huge, long, change('many.ts'), ...Array.from({ length: 40 }, (_, i) => change(`${i}.ts`))]).set
  const frozen = await freeze(set, undefined, signal)
  assert.equal(frozen.bodies.size, 40)
  assert.equal(frozen.material.files[0]?.omitted, 'limit')
  assert.equal(frozen.material.files[2]?.body, 'hunks')
  assert.equal(frozen.material.files.at(-1)?.omitted, 'limit')
  const notice = codeNotice(frozen, [])
  assert(notice.length <= 96 * 1024)
  assert(!notice.includes('中'))
  assert.match(notice, /1 hunks do not fit into this note: long\.ts: h\d+ 1-40\. Read the lines you need with read .*never guess one\.$/u)
  await assert.rejects(freeze(set, undefined, AbortSignal.abort()), { name: 'AbortError' })
})

test('hunks that do not fit are named by file, removals as such, and a change of hundreds of files keeps its rules', () => {
  const file = (key: string, path: string, hunks: { id: string; old: [number, number]; new: [number, number] }[], omitted?: string) =>
    ({ key, path, status: 'modified', added: 1, deleted: 1, lang: 'typescript', body: 'hunks', hunks, ...omitted && { omitted } })
  const rows = Array.from({ length: 200 }, (_v, n) => [
    { kind: 'add', new: n * 20 + 1, text: '改'.repeat(900) }, { kind: 'remove', old: n * 20 + 11, text: '删'.repeat(900) }]).flat()
  const hunks = Array.from({ length: 200 }, (_v, n) => [
    { id: `h${n * 2 + 1}`, old: [n * 20 + 1, 0], new: [n * 20 + 1, 1] }, { id: `h${n * 2 + 2}`, old: [n * 20 + 11, 1], new: [n * 20 + 11, 0] }]).flat() as never
  const names = Array.from({ length: 700 }, (_v, n) => file(`x${n}`, `src/${'很深的目录/'.repeat(12)}文件${n}.ts`, [], 'unselected'))
  const material = { origin: { kind: 'uncommitted' }, total: 701, added: 1, deleted: 1, files: [file('f', 'src/大文件.ts', hunks), ...names] }
  const notice = codeNotice({ material, bodies: new Map([['f', { rows }]]) } as never, [])
  assert(notice.length <= 96 * 1024)
  assert.match(notice, /The user left the unselected files out: .*\nFiles: src\/大文件\.ts modified/u)
  assert.match(notice, / · and \d+ more, too many to name here\n/u)
  const [, count, list, more] = /(\d+) hunks do not fit into this note: src\/大文件\.ts: (.*); and (\d+) more\. Read/u.exec(notice)!
  assert.match(list!, /^h\d+ (?:\d+-\d+|\(deleted lines \d+-\d+\)), h\d+ /u)
  assert.equal(list!.split(', h').length + Number(more), Number(count))
  assert.match(list!, /\(deleted lines \d+-\d+\)/u)
})

test('the frozen resolver checks real reason quotes, caller names and safe paths; reads only published keys', async t => {
  const { root, put } = await fixture(t)
  await put('caller.ts', 'nextTicket(jobs)\n')
  await put('key.ts', secret)
  const frozen = await freeze(live(root, [change('queue.ts')]).set, undefined, signal)
  const store = new MaterialStore(join(root, 'topic'))
  await store.create(frozen, codeNotice(frozen, []), signal)
  const updates: number[] = []
  const release = store.subscribe(material => updates.push(material.files.length))
  let releases = 0
  const code = new FrozenCode(store, await store.load(), root, async () => ({ log, release: () => { releases++ } }))
  t.after(async () => { release(); await code.close() })
  assert.deepEqual(code.match('queue'), { hunk: 'h1' })
  await code.need({ hunk: 'h1' })
  const slice = code.slice({ hunk: 'h1' })
  assert(typeof slice !== 'string' && slice.rows[1]?.text === '\treturn jobs.shift()')
  const why = (quote: string) => ({ kind: 'change' as const, title: 'Order', why: { seq: 1, quote } })
  const effect = { at: 'caller.ts:1', name: 'nextTicket', text: 'caller', verdict: 'ok' as const }
  const result = await code.prepare({ part: why('Serve oldest first.'), effects: [effect] })
  assert(typeof result !== 'string')
  assert.deepEqual(result.reason, { text: 'Serve **oldest** first.', seq: 1, quoted: true })
  assert.equal(result.effects?.[0]?.file, 'f2')
  const invented = await code.prepare({ part: why('Made up') })
  assert(typeof invented !== 'string')
  assert.deepEqual(invented.reason, { text: 'Made up', quoted: false })
  assert.equal(releases, 2)
  assert.match(String(await code.prepare({ effects: [{ at: effect.at, text: effect.text, verdict: 'ok' }] })), /add name/u)
  for (const item of [{ name: 'wrong' }, { at: 'caller.ts:2' }, { at: '../bad:1' }, { at: '.env:1' }, { at: 'key.ts:1' }]) {
    assert.equal(typeof await code.prepare({ effects: [{ ...effect, ...item }] }), 'string')
  }
  assert.deepEqual(updates, [2])
  assert.equal((await store.load()).material.files.at(-1)?.status, 'unchanged')
  await assert.rejects(store.body(code.material, '../manifest'), /Unknown code file/u)
})

test('files the assistant changed in another folder are explained there: picker, material, notice, read guard and effects', async t => {
  // A conversation that works in one folder while the assistant edits a sibling project, as on his Ubuntu machine.
  const tmp = await mkdtemp(join(tmpdir(), 'citer-two-folders-'))
  t.after(() => rm(tmp, { recursive: true, force: true, maxRetries: 3 }))
  const cwd = join(tmp, 'Drone_3D-01'), other = join(tmp, 'Fly2Twin-VLN'), elsewhere = join(tmp, 'unrelated')
  for (const dir of [cwd, join(other, 'proposals'), join(other, 'survey', 'scripts'), elsewhere]) await mkdir(dir, { recursive: true })
  const slash = (path: string) => path.replaceAll('\\', '/')
  const files = {
    readme: [join(other, 'README.md'), '# Fly2Twin\n\nTokens: 视觉 token 数量控制在 256 以内\n'],
    proposal: [join(other, 'proposals', 'plan.md'), '## Plan\n\nFly low first.\n'],
    script: [join(other, 'survey', 'scripts', 'fetch.py'), 'def fetch(url):\n    return url\n'],
  } as const
  for (const [path, text] of Object.values(files)) await writeFile(path, text)
  await writeFile(join(other, 'survey', 'scripts', 'caller.py'), 'from fetch import fetch\nfetch("x")\n')
  await writeFile(join(elsewhere, 'secret.md'), 'not part of the lecture')
  const text = (path: string, lines: string[]): TextDiff => ({ ...change(path, lines), display: path })
  const diffs = [
    text(files.readme[0], ['-# Fly', '+# Fly2Twin', ' ', '+Tokens: 视觉 token 数量控制在 256 以内']),
    text(files.proposal[0], ['-## Draft', '+## Plan', ' ', '+Fly low first.']),
    text(files.script[0], ['-def fetch(u):', '+def fetch(url):', '-    return u', '+    return url']),
  ]
  const { set } = live(cwd, diffs)
  const picker = await changesForPicker(set, signal)
  assert(picker.state === 'ready')
  assert.deepEqual(picker.files.map(file => file.omitted), [undefined, undefined, undefined], 'nothing is "protected" for lying elsewhere')
  assert.deepEqual(picker.files.map(file => file.path), Object.values(files).map(([path]) => slash(path)))
  const frozen = await freeze(set, undefined, signal)
  assert.equal(frozen.bodies.size, 3)
  assert.deepEqual(frozen.material.folders, [cwd, other])
  const notice = codeNotice(frozen, [])
  assert.match(notice, /Paths outside the working folder .* are absolute/u)
  assert.match(notice, /Some files are documents/u)
  assert(notice.includes(`h3 ${slash(files.script[0])} python`))

  const store = new MaterialStore(join(tmp, 'topic'))
  await store.create(frozen, notice, signal)
  const code = new FrozenCode(store, await store.load(), cwd, async () => ({ log, release() {} }))
  t.after(() => code.close())
  assert.deepEqual(code.match('survey/scripts/fetch.py'), { hunk: 'h3' }, 'a path below the other folder names the changed file')
  const caller = `${slash(join(other, 'survey', 'scripts', 'caller.py'))}:2`
  const header = await code.prepare({ effects: [{ at: caller, name: 'fetch', text: 'calls it', verdict: 'ok' }] })
  assert(typeof header !== 'string', String(header))
  assert.equal(header.effects?.[0]?.path, slash(join(other, 'survey', 'scripts', 'caller.py')))
  const below = await code.prepare({ effects: [{ at: 'survey/scripts/caller.py:2', name: 'fetch', text: 'calls it', verdict: 'ok' }] })
  assert(typeof below !== 'string' && below.effects?.[0]?.path === header.effects?.[0]?.path, 'a path below the other folder, as Flash wrote it')
  const third = await code.prepare({ effects: [{ at: `${slash(join(elsewhere, 'secret.md'))}:1`, name: 'not', text: 'x', verdict: 'ok' }] })
  assert(typeof third !== 'string' && third.effects?.length === 1, 'a caller in a third folder can be shown as well')
})

test('both folders have a README: line and name pick the file, code asks, left-out files say why, a bad effect costs only itself', async t => {
  // The acceptance lecture burned 9 of 16 calls on these refusals (Drone_3D-01 working folder, changes in Fly2Twin-VLN).
  const tmp = await mkdtemp(join(tmpdir(), 'citer-same-readme-'))
  t.after(() => rm(tmp, { recursive: true, force: true, maxRetries: 3 }))
  const cwd = join(tmp, 'Drone_3D-01'), other = join(tmp, 'Fly2Twin-VLN')
  for (const dir of [cwd, join(other, 'proposals'), join(other, 'survey', 'scripts')]) await mkdir(dir, { recursive: true })
  const slash = (path: string) => path.replaceAll('\\', '/')
  const readme = join(other, 'README.md'), plan = join(other, 'proposals', 'plan.md'), script = join(other, 'survey', 'scripts', 'fetch.py')
  await writeFile(join(cwd, 'README.md'), '# Drone\n\nlocal note about the drone\n')
  await writeFile(readme, '# Fly2Twin\n\n- 更新：术语统一为 VLN\n')
  await writeFile(plan, '## Plan\n\nFly low first.\n')
  await writeFile(script, 'def fetch(url):\n    return url\n')
  const text = (path: string, lines: string[]): TextDiff => ({ ...change(path, lines), display: path })
  const set = live(cwd, [text(readme, ['-# Fly', '+# Fly2Twin', ' ', '+- 更新：术语统一为 VLN']), text(plan, ['-## Draft', '+## Plan', ' ', '+Fly low first.']),
    text(script, ['-def fetch(u):', '+def fetch(url):', '-    return u', '+    return url'])]).set
  const all = await freeze(set, undefined, signal)
  assert(!codeNotice(all, []).includes('left the unselected'), 'a full selection keeps the notice as it was')
  const frozen = await freeze(set, [0, 2], signal)
  const notice = codeNotice(frozen, [])
  assert.match(notice, /The user left the unselected files out: do not read, show or check them; at most name them\./u)
  const store = new MaterialStore(join(tmp, 'topic'))
  await store.create(frozen, notice, signal)
  const code = new FrozenCode(store, await store.load(), cwd, async () => ({ log, release() {} }))
  t.after(() => code.close())

  await code.need({ path: 'README.md', from: 1, to: 3 })
  const asked = code.slice({ path: 'README.md', from: 1, to: 3 })
  assert.equal(asked, `README.md is a file of the working folder and the changed ${slash(readme)} (h1). Give the hunk or the full path.`)
  await code.need({ path: slash(readme), from: 1, to: 3 })
  const full = code.slice({ path: slash(readme), from: 1, to: 3 })
  assert(typeof full !== 'string' && full.path === slash(readme), String(full))
  await code.need({ path: 'survey/scripts/fetch.py', from: 1, to: 2 })
  const tail = code.slice({ path: 'survey/scripts/fetch.py', from: 1, to: 2 })
  assert(typeof tail !== 'string' && tail.path === slash(script), 'the working folder has no such file: the one changed file it ends')

  const left = new RegExp(`^The user left ${slash(plan).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')} out of this lecture\\. Do not show or check it; at most name it in say\\.$`, 'u')
  assert.match(String(code.match('proposals/plan.md')), left)
  await code.need({ path: 'proposals/plan.md', from: 1, to: 2 })
  assert.match(String(code.slice({ path: 'proposals/plan.md', from: 1, to: 2 })), left)
  await code.need({ path: slash(plan), from: 1, to: 2 })
  assert.match(String(code.slice({ path: slash(plan), from: 1, to: 2 })), left)

  const effect = (at: string, name: string) => ({ at, name, text: 'x', verdict: 'ok' as const })
  const changed = await code.prepare({ effects: [effect('README.md:3', '更新'), effect('Fly2Twin-VLN/README.md:3', 'VLN')] })
  assert(typeof changed !== 'string', String(changed))
  assert.deepEqual(changed.effects?.map(item => item.path), [slash(readme), slash(readme)], 'the changed README, not the working folder one')
  const local = await code.prepare({ effects: [effect('README.md:3', 'drone')] })
  assert(typeof local !== 'string' && local.effects?.[0]?.path === 'README.md', 'a line that fits only the working folder file links there')
  // Line and name fit in both files: a link to either would look verified, so the model has to say which.
  await writeFile(join(cwd, 'survey.py'), 'import os\n\ndef main():\n'); await writeFile(join(other, 'survey.py'), 'import sys\n\ndef main():\n')
  const both = await code.prepare({ effects: [effect('survey.py:3', 'main'), effect('survey/scripts/fetch.py:1', 'fetch')] })
  assert(typeof both !== 'string' && both.effects?.length === 1, String(both))
  assert.equal(both.left?.[0]?.reason, `fits survey.py of the working folder and ${slash(join(other, 'survey.py'))}. Give the full path`)
  const mixed = await code.prepare({ effects: [effect('README.md:3', '更新'), effect('survey/scripts/fetch.py:1', 'fetch'), effect('proposals/plan.md:1', 'Plan')] })
  assert(typeof mixed !== 'string', String(mixed))
  assert.equal(mixed.effects?.length, 2)
  assert.deepEqual(mixed.left?.map(item => item.index), [2])
  assert.match(mixed.left![0]!.reason, /^The user left .*plan\.md out of this lecture/u)
  const none = await code.prepare({ effects: [effect('proposals/plan.md:1', 'Plan'), effect('README.md:3', 'load')] })
  assert.equal(typeof none, 'string')
  assert.match(String(none), /^No effect verified\. effects\[0\] proposals\/plan\.md:1: The user left .*; effects\[1\] README\.md:3: README\.md:3 reads "local note about the drone", .*\/Fly2Twin-VLN\/README\.md:3 reads "- 更新：术语统一为 VLN", without "load"\. Fix or omit these effects\.$/u)
})

test('the reason is the source sentence, not a fragment that can invert it', () => {
  assert.equal(reasonSentence('先确认。请不要加缓存，先保持简单。再试。', '加缓存'), '请不要加缓存，先保持简单。')
  assert.equal(reasonSentence('Fix it. Do not remove the **cache**. Check first.', 'remove the cache'), 'Do not remove the **cache**.')
  assert.equal(reasonSentence(`${'e'.repeat(255)}，请不要加缓存，${'z'.repeat(300)}。`, '加缓存'), '…请不要加缓存，…')
})

test('file aliases cannot turn an omitted changed file into an unrelated caller', { skip: !['win32', 'darwin'].includes(process.platform) }, async t => {
  const { root, put } = await fixture(t)
  await put('private.ts', 'not selected')
  const frozen = await freeze(live(root, [change('queue.ts'), change('private.ts')]).set, [0], signal)
  const store = new MaterialStore(join(root, 'topic'))
  await store.create(frozen, codeNotice(frozen, []), signal)
  const code = new FrozenCode(store, await store.load(), root, async () => ({ log, release() {} }))
  t.after(() => code.close())
  await code.need({ path: 'PRIVATE.ts' })
  assert.equal(typeof code.slice({ path: 'PRIVATE.ts' }), 'string')
  assert.equal(code.material.files.length, 2)
  await code.need({ path: 'QUEUE.ts' })
  const slice = code.slice({ path: 'QUEUE.ts' })
  assert(typeof slice !== 'string' && slice.path === 'queue.ts')
})

test('one logged notice survives restore and is reissued only if compaction removed it', async () => {
  const hooks = new Map<string, (...args: any[]) => any>()
  const ctx = { on: (name: string, fn: (...args: any[]) => any) => hooks.set(name, fn) } as unknown as Context
  const send = async (kind = 'user') => (await hooks.get('agent/pre-step')!({ signal }, () => ({ kind: 'enter', messages: [{ source: { kind } }] }))).messages
  installCodeNotice(ctx, [], 'm', 'notice', 'topic')
  assert.equal((await send('tool')).length, 1)
  const message = (await send())[1]
  assert.equal(message.source.kind, 'citeciter-code')
  const recorded = { seq: 9, type: 'user/message', data: message } as SessionEvent
  hooks.get('session/event')!({ id: 'topic' }, recorded)
  assert.equal((await send()).length, 1)
  installCodeNotice(ctx, [recorded], 'm', 'notice', 'topic')
  assert.equal((await send()).length, 1)
  hooks.get('session/event')!({ id: 'other' }, { surfaceOp: { startSeq: 2, endSeq: 11 } })
  assert.equal((await send()).length, 1)
  hooks.get('session/event')!({ id: 'topic' }, { surfaceOp: { startSeq: 2, endSeq: 11 } })
  assert.equal((await send())[1].content[0].text, 'notice')
})

test('Shiki keeps state over 200 lines but never carries a deleted comment into the new side', async t => {
  const warnings: string[] = []
  const highlight = createHighlight(message => warnings.push(message))
  t.after(highlight.close)
  const rows: Row[] = Array.from({ length: 201 }, (_, i) => ({ kind: 'context', old: i + 1, new: i + 1, text: i === 199 ? '/*' : i === 200 ? 'still a comment */' : '' }))
  rows.push({ kind: 'remove', old: 202, text: '/*' }, { kind: 'add', new: 202, text: 'const x = "😀"' }, { kind: 'add', new: 203, text: 'x'.repeat(2001) })
  await highlight('typescript', rows, signal)
  assert.deepEqual(rows[200]?.tokens, [18, TOKEN_CLASSES.indexOf('comment')])
  assert.equal(rows[202]?.tokens?.[1], TOKEN_CLASSES.indexOf('keyword'))
  assert.equal(rows[202]?.tokens?.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b), rows[202]?.text.length)
  assert.equal(rows[203]?.tokens, undefined)
  await highlight('unknown', [{ kind: 'add', text: 'abc', new: 1 }], signal)
  assert.equal(warnings.length, 1)
})

test('one click sends once across concurrency and restore, rejects stale picker indexes and isolates feature folds', async t => {
  const { root } = await fixture(t)
  const { service } = live(root, [change('file.ts')])
  const model = { provider: 'provider', model: 'model' }
  const messages: unknown[] = [], pinned: string[] = []
  const source = { header: { cwd: root }, seq: log.length, readEvents: log.read, requestHeader: () => ({ config: model }) }
  const ctx = {
    on() {}, get: (name: string) => name === 'workspaceChanges' ? service : undefined,
    sessions: { get: () => source }, llm: { isModelInCatalog: () => true }, logger: { warn: (...args: unknown[]) => assert.fail(args.join(' ')) },
    sessionPersistence: { stat: () => undefined, create: () => ({ close() {} }) }, sessionData: {},
    agents: { get() {}, turnBoundaryOf: () => ({ lastTurn: 0, openTurnStartSeq: null }), createFromData: () => ({ dispose() {}, agent: { model: { current: () => model }, status: 'idle', session: {}, followup: (m: unknown) => messages.push(m) } }) },
    sessionProjections: { getProjections: () => ({ values: {} }) },
    sessionTitle: { get() {}, rename: (_session: unknown, title: string) => { pinned.push(title) } },
  } as unknown as Context
  const config = { root, topicPermission: { get: () => 'read-only' }, topicEffort: { get: () => 'inherit' }, topicModel: { get: () => '' }, residencyGraceMs: { get: () => 1000 } } as Config
  const runtime = new TopicRuntime(ctx, config)
  t.after(() => runtime.close())
  const board = new BoardHost({ ctx, topicHost: runtime, voiceEnabled: () => false })
  const restored: string[] = []
  for (const feature of [board.feature(), board.codeFeature(), { name: 'every' }] as TopicFeature[]) {
    runtime.register({ ...feature, fold: { appended() {}, restored() { restored.push(feature.name) } } })
  }
  const request = { sourceId, origin, requestId: randomUUID(), files: [0] }
  assert.deepEqual(await runtime.explainChanges({ ...request, rebuilt: true }, signal), { accepted: false, reason: 'changed' })
  const start = runtime.explainChanges(request, signal)
  assert.equal(runtime.explainChanges(request, signal), start)
  const result = await start
  assert(result.accepted)
  assert.deepEqual(restored.splice(0), ['code-board', 'every'])
  assert.equal(pinned.length, 1, 'the preset title is pinned before the first message'); assert.match(pinned[0]!, /^讲讲第 \d+ 轮改动$/u)
  assert.equal(messages.length, 1)
  const other = new TopicRuntime(ctx, config)
  t.after(() => other.close())
  assert.deepEqual(await other.explainChanges(request, signal), result)
  assert.equal(messages.length, 1)
  const blank = await runtime.prepare({ sourceId, target: 'new' }, undefined, signal)
  const lease = await runtime.acquire(blank.topicId, signal)
  lease.release()
  assert.deepEqual(restored.splice(0), ['board', 'every'])
  // Two asks about one document in the same moment go to one Topic.
  const document = { documentId: randomUUID(), revision: 'a'.repeat(64), title: 'Book.pdf' }
  const [first, second] = await Promise.all([1, 2].map(() => runtime.prepare({ sourceId, target: 'active', document }, undefined, signal)))
  assert.deepEqual([first?.created, second?.created, second?.topicId], [true, false, first?.topicId])
  // A cancelled ask does not wait for the one before it, and the next one still does.
  const other2 = { ...document, documentId: randomUUID() }, stop = new AbortController()
  const running = runtime.prepare({ sourceId, target: 'active', document: other2 }, undefined, signal)
  const dropped = runtime.prepare({ sourceId, target: 'active', document: other2 }, undefined, stop.signal)
  const next = runtime.prepare({ sourceId, target: 'active', document: other2 }, undefined, signal)
  stop.abort()
  await assert.rejects(dropped)
  assert.equal((await next).topicId, (await running).topicId)
  // A lecture whose kind cannot be committed is neither published nor sent, and leaves nothing behind.
  let failed = ''
  const broken = new class extends TopicRuntime {
    override assetsDir(id: string) {
      const dir = super.assetsDir(id)
      if (!failed) mkdirSync(join(dir, 'kind.json'), { recursive: true })
      failed = id
      return dir
    }
  }({ ...ctx, logger: { warn() {} } } as unknown as Context, config)
  t.after(() => broken.close())
  assert.deepEqual(await broken.explainChanges({ ...request, requestId: randomUUID() }, signal), { accepted: false, reason: 'failed' })
  assert.ok(failed); assert.equal(broken.topic(failed), undefined); assert.equal(messages.length, 1)
  await assert.rejects(readdir(join(root, 'assets', failed)), { code: 'ENOENT' })
})

test('pin the local cwd or turn root at creation, not the next source checkout', async t => {
  const { root } = await fixture(t)
  const initial = join(root, 'Original Case'), moved = join(root, 'worktree'), later = join(root, 'later')
  const turnRoot = join(root, 'turn'), picker = join(root, 'paper')
  for (const dir of [initial, moved, later, turnRoot, picker]) {
    await mkdir(dir)
    await writeFile(join(dir, 'caller.ts'), 'caller()')
  }
  // DSH's home is not teaching material. Use one inside this test's temporary tree.
  const prior = process.env.DSH_HOME
  process.env.DSH_HOME = join(root, 'isolated')
  t.after(() => { if (prior === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prior })
  const config = { root: join(root, 'isolated', 'citer'), topicPermission: { get: () => 'read-only' },
    topicEffort: { get: () => 'inherit' }, topicModel: { get: () => 'provider/model' }, residencyGraceMs: { get: () => 1000 } } as Config
  const model = { provider: 'provider', model: 'model' }
  const source = { header: { cwd: initial }, seq: log.length, readEvents: log.read, requestHeader: () => ({ config: model }) }
  let current = initial, mode = 'local'
  const working = {
    host: () => mode === 'remote' ? { id: 'remote', cwd: '/foreign' } : undefined,
    get(session: typeof source) { if (session !== source) return session.header.cwd; assert.equal(mode, 'local'); return current },
  }
  const { service } = live(turnRoot, [change('file.ts')])
  const headers = new Map<string, { id: string; cwd: string }>()
  /** Per Topic: the preset its agent runs, the host tools it goes without, and whether anything wraps its tool calls. */
  const composed = new Map<string, { preset?: string | undefined; denied?: readonly string[]; fenced?: true }>()
  const recovered: string[] = []
  let downgraded = false
  const ctx = {
    on() {}, logger: { info: (_message: string, id: string) => recovered.push(id), warn: (...args: unknown[]) => assert.fail(args.join(' ')) },
    get(name: string) {
      if (name === 'workingDirectory' && mode !== 'missing') return working
      if (name === 'workspaceChanges') return service
      if (name === 'workspaceFiles') throw new Error('A Topic must not follow the source when it reopens')
      if (name === 'sandboxPolicy') return { resolve: () => ({ mode: 'read-only' }) }
      if (name === 'agentPresets') return { presetForSession: (session: unknown) => session === source ? 'mine' : null,
        async mount(scope: { id: string }, preset?: string) { composed.set(scope.id, { ...composed.get(scope.id), preset }) } }
      return undefined
    },
    sessions: { get: () => mode === 'offline' ? undefined : source }, llm: { isModelInCatalog: () => true },
    sessionQuery: { observeSession: async () => ({ header: source.header, [Symbol.dispose]() {} }) },
    sessionData: {}, sessionProjections: { getProjections: () => ({ values: downgraded ? {
      tokenUsage: { uncachedInputTokens: 50, cacheReadTokens: 10, cacheWriteTokens: 2, outputTokens: 8 },
    } : {} }) },
    sessionTitle: { get() {}, rename() {} },
    sessionPersistence: {
      stat: (id: string) => headers.get(id),
      create(header: { id: string; cwd: string }) { headers.set(header.id, header); return { close() {} } },
      open: (id: string) => ({ header: headers.get(id), inheritedEventCount: 0, read: () => ({ events: [], eventState: 'snapshot' }), close() {} }),
    },
    agents: { get() {}, turnBoundaryOf: () => ({ lastTurn: downgraded ? 3 : 0, openTurnStartSeq: null }),
      async createFromData(data: { header: { id: string; cwd: string }; close(): Promise<void> }, options: { setup: (...args: any[]) => Promise<void> }) {
        const { id } = data.header
        const agent = { session: { id, header: data.header, append() {} }, status: 'idle', followup() {}, model: { current: () => model, select() {} } }
        await options.setup({
          id, on(name: string) { if (name === 'tools/execute') composed.set(id, { ...composed.get(id), fenced: true }) },
          get: ctx.get, plugin() {}, isolate() { assert.fail('the preset brings its own compaction') },
          tools: { setRoot() {}, register() {}, get: () => ({}), restrict() { assert.fail('a Topic denies no tool of the host') } },
          systemPrompt: { section() {}, getSectionOrder: () => 0 },
        }, agent)
        return { agent, dispose: () => data.close() }
      },
    },
  } as unknown as Context
  const runtime = new TopicRuntime(ctx, config)
  const blank = async (blankCandidate?: string) => (await runtime.prepare({ sourceId, target: 'new', ...(blankCandidate ? { blankCandidate } : {}) }, undefined, signal)).topicId
  const open = async (runtime: TopicRuntime, id: string) => (await runtime.acquire(id, signal)).release()
  const old = await blank()
  await open(runtime, old)
  assert.equal(headers.get(old)?.cwd, initial)
  assert.equal(await blank(old), old)
  current = moved
  const fresh = await blank(old)
  assert.notEqual(fresh, old)
  await open(runtime, fresh)
  assert.equal(headers.get(fresh)?.cwd, moved)
  for (mode of ['remote', 'offline', 'missing']) {
    const fallback = await blank()
    await open(runtime, fallback)
    assert.equal(headers.get(fallback)?.cwd, initial, mode)
  }
  mode = 'local'
  const request = { sourceId, origin, requestId: randomUUID() }
  const code = await runtime.explainChanges(request, signal)
  assert(code.accepted)
  await runtime.close()
  const doc = { documentId: randomUUID(), revision: 'a'.repeat(64) }
  /** A Topic of one paper run, as alpha.3 left it on disk. */
  const oldPaper = async (kind: 'notes' | 'code', usedAt: number) => {
    const topicId = `session-${randomUUID()}`, dir = runtime.assetsDir(topicId)
    const run = { ...doc, kind, pages: [2, kind === 'notes' ? 4 : 28] as [number, number], ...(kind === 'code' && { selectedPages: [2, 28], folder: 'src' }) }
    const paper = { ...run, requestId: randomUUID(), estimatedTokens: 42000, limit: 126000 }
    const record: TopicRecord = { version: 1, topicId, sourceId, sourceCwd: picker, createdAt: 1, updatedAt: usedAt, usedAt, archivedAt: null, paper,
      title: { text: 'Book.pdf · 第 2–4 页', source: 'excerpt' }, turns: 1 }
    await new TopicStore(config.root).write(record)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'kind.json'), JSON.stringify({ version: 1, paper }))
    await writeFile(join(dir, 'paper.json'), JSON.stringify({ topicId, ...run, limit: 126000, createdAt: 1, done: [], state: 'ready', notes: [], pairs: [] }))
    headers.set(topicId, buildSessionHeader(SessionId(topicId), { cwd: picker, parentSession: sourceId, origin: 'side' }) as { id: string; cwd: string })
    return { topicId }
  }
  const paper = await oldPaper('code', 2), notes = await oldPaper('notes', 3)
  current = later
  composed.clear()
  const reopened = new TopicRuntime(ctx, config)
  t.after(() => reopened.close())
  const { records } = await new TopicStore(config.root).load()
  for (const [id, dir] of [[fresh, moved], [code.topicId, turnRoot], [paper.topicId, picker]] as const) {
    assert.equal(records.find(record => record.topicId === id)?.sourceCwd, dir)
    assert.equal(headers.get(id)?.cwd, dir)
    await open(reopened, id)
    // Every kind of Topic is an ordinary conversation: the preset of its source, no fence around the host's tools.
    assert.deepEqual(composed.get(id), { preset: 'mine' })
  }
  // An old paper Topic is where its document belongs, and takes further runs.
  assert.equal(reopened.documentTopic(sourceId, doc.documentId, doc.revision)?.topicId, notes.topicId)
  const added = { id: randomUUID(), kind: 'notes' as const, ...doc, pages: [7, 7] as [number, number], createdAt: 9 }
  await reopened.addPaperRun(notes.topicId, added)
  assert.deepEqual(reopened.topicRuns(notes.topicId).map(run => run.id), [notes.topicId, added.id])
  assert.deepEqual(reopened.paperRuns(doc.documentId, doc.revision).map(row => row.run.id).sort(), [paper.topicId, notes.topicId, added.id].sort())
  assert.equal(await reopened.removePaperRun(notes.topicId, added.id), true)
  await reopened.close()
  await t.test('restore a code lecture and the runs of old paper Topics after an older release rewrites the catalog and adds turns', async () => {
    const ids = [code.topicId, paper.topicId, notes.topicId]
    const store = new TopicStore(config.root)
    assert.deepEqual(recovered, [])
    for (const id of ids) {
      const record = records.find(item => item.topicId === id)!
      const { code, paper, tokens: _tokens, ...old } = record
      assert.deepEqual(JSON.parse(await readFile(join(runtime.assetsDir(id), 'kind.json'), 'utf8')), { version: 1, ...(code ? { code } : { paper }) })
      await store.write({ ...old, title: { text: 'Changed in the older release', source: 'excerpt' }, turns: 3 })
    }
    downgraded = true
    const updated = new TopicRuntime(ctx, config)
    const activated = new Map<string, string[]>()
    for (const code of [true, false]) updated.register({ name: code ? 'code' : 'ordinary', applies: record => !!record.code === code,
      fold: { appended() {}, restored(id) { activated.set(id, [...activated.get(id) ?? [], code ? 'code' : 'ordinary']) } } })
    await updated.ready()
    assert.deepEqual(recovered.sort(), ids.slice().sort())
    assert.deepEqual(updated.topic(code.topicId)?.code, { ...origin, turn: 1 })
    assert.deepEqual(await updated.explainChanges(request, signal), code)
    for (const { topicId } of [paper, notes]) assert.deepEqual(updated.topicRuns(topicId).map(run => run.id), [topicId])
    const stream = new PaperSets(updated).follow(doc as never, () => false, signal)
    const baseline = (await stream.next()).value
    assert(baseline && baseline.type === 'baseline' && baseline.sets.length === 2)
    await stream.return(undefined)
    const restored = (await store.load()).records
    for (const id of ids) {
      const original = records.find(item => item.topicId === id)!, item = restored.find(item => item.topicId === id)!
      assert.deepEqual(item.code, original.code)
      assert.deepEqual(item.paper, original.paper)
      assert.equal(item.turns, 3)
      assert.equal(item.title.text, 'Changed in the older release')
      assert.equal(updated.topic(id)?.tokens, undefined)
      await open(updated, id)
      assert.deepEqual(activated.get(id), [id === code.topicId ? 'code' : 'ordinary'])
      await updated.archive({ topicId: id, archived: true })
      assert.equal(updated.topic(id)?.tokens, 70)
    }
    // A first run the user removes stays away, although the kind file could have brought it back; the Topic stays.
    const sets = new PaperSets(updated)
    await sets.removeRun({ topicId: notes.topicId, id: notes.topicId })
    assert.equal(await updated.removePaperRun(notes.topicId, notes.topicId), true)
    await updated.close()
    const again = new TopicRuntime(ctx, config)
    await again.ready()
    assert.equal(recovered.length, 3, 'the repaired catalog requires no repeat restoration')
    assert.deepEqual(again.topicRuns(notes.topicId), []); assert.ok(again.topic(notes.topicId))
    await again.delete({ topicId: code.topicId, confirm: code.topicId })
    assert.ok(await store.receipt(code.topicId))
    await assert.rejects(readdir(again.assetsDir(code.topicId)), { code: 'ENOENT' })
    await again.close()
    const afterDelete = new TopicRuntime(ctx, config)
    assert.deepEqual(await afterDelete.explainChanges(request, signal), { accepted: false, reason: 'gone' })
    assert.equal(afterDelete.topic(code.topicId), undefined)
    await afterDelete.close()
  })
})
