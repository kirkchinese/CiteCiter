import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { WorkspaceChanges } from '@deepseek-ai/dsh-workspace-changes'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { optionFeature } from '../src/host/composition.ts'
import { attribute, compareSnapshots, render, verifyAttribution, type Report } from '../src/host/workspace/changes.ts'
import { sensitive } from '../src/host/profile/store.ts'
import type { TopicFeature } from '../src/host/feature.ts'
import { bounded, TopicEdits, workspaceFeature } from '../src/host/workspace/feature.ts'
import { Git, LostBaseline, privatePath } from '../src/host/workspace/git.ts'
import { identity, snapshot, WorkspaceStore, type Snapshot } from '../src/host/workspace/snapshot.ts'
import { git, gitRuntime } from './workspace-runtime.ts'

const signal = new AbortController().signal

test('Topic ownership survives disposal of the live DSH comparison, without tagging later edits', () => {
  const edits = new TopicEdits()
  const cwd = process.cwd()
  edits.append({ type: 'workspace-root/change', seq: 4, data: { cwd } } as never)
  edits.append({ type: 'tool/call', seq: 21, data: { name: 'edit', callId: 'x' } } as never)
  edits.append({ type: 'tool/result', seq: 22, data: { turn: 5, message: { toolCallId: 'x' }, meta: { diffs: [{ path: 'a.ts' }] } } } as never)
  const report = { changes: [{ path: 'a.ts', kind: 'modified', author: 'outside this conversation' }] }
  edits.attribute(report, cwd, cwd, 23)
  assert.equal(report.changes[0]!.author, 'outside this conversation')
  edits.attribute(report, cwd, cwd, 19)
  assert.equal(report.changes[0]!.author, 'this Topic, turn 5')
})

test('failed Topic edits never claim a subsequent outside change to the same path', () => {
  const edits = new TopicEdits()
  for (const [id, error] of [['a', { message: { toolCallId: 'a', isError: true } }],
    ['b', { message: { toolCallId: 'b' }, error: { name: 'Denied', code: 'denied' } }]] as const) {
    edits.append({ type: 'tool/call', seq: 30, data: { name: 'edit', callId: id } } as never)
    edits.append({ type: 'tool/result', seq: 31, data: { turn: 6, ...error, meta: { path: 'outside.ts' } } } as never)
  }
  const report = { changes: [{ path: 'outside.ts', kind: 'modified', author: 'outside this conversation' }] }
  edits.attribute(report, process.cwd(), process.cwd(), 29)
  assert.equal(report.changes[0]!.author, 'outside this conversation')
})
const runner = new Git(gitRuntime(spec => {
  assert.equal(spec.env?.GIT_OPTIONAL_LOCKS, '0')
  assert.equal(spec.env?.GIT_TERMINAL_PROMPT, '0')
  assert.ok(!spec.argv.includes('add'))
}))

async function fixture(t: TestContext) {
  const base = await mkdtemp(resolve('.workspace-test-'))
  t.after(async () => {
    assert.ok(base.startsWith(resolve('.workspace-test-')))
    await rm(base, { recursive: true, force: true, maxRetries: 3 })
  })
  const root = join(base, 'repo')
  const files = join(base, 'private')
  await mkdir(root)
  git(root, 'init', '-q')
  git(root, 'config', 'core.autocrlf', 'false')
  const put = (file: string, value: string) => writeFile(join(root, file), value)
  const commit = () => { git(root, 'add', '-A'); git(root, 'commit', '-qm', 'test') }
  const take = async (previous?: Snapshot) => snapshot(root, await runner.status(root, signal), previous, [], signal)
  const compare = async (prev: Snapshot, next: Snapshot) => compareSnapshots(runner, root, prev, next, [], signal)
  await put('alpha.txt', 'first\nsecond\n')
  await put('will delete.txt', 'bye\n')
  await put('old.txt', 'hello\n')
  commit()
  return { root, files, put, commit, take, compare }
}

test('a private overlay observes committed, renamed, deleted and newly ignored paths, normalizes CRLF, and leaves Git unchanged', async t => {
  const { root, put, take, compare, commit } = await fixture(t)
  await put('work.txt', 'old\n')
  const prev = await take()
  await rename(join(root, 'old.txt'), join(root, 'renamed.txt'))
  await rm(join(root, 'will delete.txt'))
  await put('.gitignore', 'work.txt\n')
  commit()
  await put('alpha.txt', 'first\r\nsecond\r\n')
  const before = await readFile(join(root, '.git', 'index'))
  const objects = await readdir(join(root, '.git', 'objects'), { recursive: true })
  const next = await take(prev)
  const delta = await compare(prev, next)
  assert.equal(delta.find(c => c.path === 'work.txt')?.kind, 'now ignored')
  assert.equal(delta.find(c => c.path === 'old.txt')?.kind, 'deleted')
  assert.equal(delta.find(c => c.path === 'renamed.txt')?.kind, 'added')
  assert.equal(delta.find(c => c.path === 'will delete.txt')?.deleted, 1)
  assert.ok(!delta.find(c => c.path === 'alpha.txt'))
  assert.deepEqual(await readFile(join(root, '.git', 'index')), before)
  assert.deepEqual(await readdir(join(root, '.git', 'objects'), { recursive: true }), objects)
  await assert.rejects(compare({ ...prev, head: 'f'.repeat(40) }, next), LostBaseline)
})

test('working-tree diffs are exact, frozen for tool reads, and never copy protected or oversized files', async t => {
  const { root, files, put, take, compare } = await fixture(t)
  const prev = await take()
  await put('alpha.txt', 'first\nchanged\n')
  for (const name of ['.env', '.env.local', 'host.PEM', 'db.key', 'id_test', 'cert.pfx', '.npmrc']) {
    assert.equal(privatePath(name), true)
    await put(name, 'SYNTHETIC-CREDENTIAL')
  }
  await put('big', 'oversized-canary'.repeat(150000))
  const next = await take(prev)
  const changes = await compare(prev, next)
  const text = await render({ changes }, 'diffs')
  assert.match(text, /-second\n\+changed/u)
  assert.match(text, /alpha.txt \+1 -1/u)
  assert.match(text, /big/u)
  assert.doesNotMatch(text + JSON.stringify(next), /SYNTHETIC-CREDENTIAL|oversized-canary/u)
  await put('alpha.txt', 'later\n')
  assert.doesNotMatch(await render({ changes }, 'tool', ['alpha.txt']), /later/u)
  for (const path of ['../alpha.txt', ':!', '/abs', 'unlisted', 'C:\\other']) await assert.rejects(render({ changes }, 'tool', [path]))
  const store = new WorkspaceStore(files)
  const cursor = { repo: identity(root), message: '1', topicSeq: 5, sourceSeq: 2 }
  for (const id of ['a', 'b']) await store.save(id, cursor, next, undefined, signal)
  const restored = new WorkspaceStore(files)
  assert.deepEqual((await restored.previous('b')).data, next)
  await restored.remove('a')
  assert.deepEqual((await restored.previous('b')).data, next)
  await restored.remove('b')
  assert.deepEqual(await readdir(store.dir), ['topics'])
})

test('submodules do not expose nested file contents', async t => {
  const { root, put, take, compare, commit } = await fixture(t)
  const child = join(root, 'nested')
  await mkdir(child)
  git(child, 'init', '-q')
  await put('nested/code', 'before')
  git(child, 'add', 'code'); git(child, 'commit', '-qm', 'first')
  commit()
  const prev = await take()
  await put('nested/code', 'submodule-canary')
  git(child, 'commit', '-qam', 'second')
  const delta = await compare(prev, await take(prev))
  assert.equal(delta[0]?.kind, 'submodule')
  assert.doesNotMatch(JSON.stringify(delta), /submodule-canary/u)
})

test('snapshot pool evicts old trees, cleans up the last owner, and rejects redirected storage', async t => {
  const { root, files } = await fixture(t)
  const store = new WorkspaceStore(files)
  const repo = identity(root)
  for (let i = 0; i < 10; i++) {
    const cursor = { repo, message: `m${i}`, sourceSeq: 0, topicSeq: i }
    await store.save(`topic-${i}`, cursor, { files: [], head: String(i).repeat(40) }, undefined, signal)
  }
  assert.equal((await readdir(join(store.dir, repo))).filter(name => name !== 'owners').length, 8)
  assert.equal((await store.previous('topic-0')).data, undefined)
  for (let i = 0; i < 10; i++) await store.remove(`topic-${i}`)
  assert.deepEqual(await readdir(store.dir), ['topics'])
  const redirected = new WorkspaceStore(join(files, 'unsafe'))
  await mkdir(join(files, 'unsafe'))
  await symlink(root, redirected.dir, 'junction')
  await assert.rejects(redirected.save('id', { repo, message: 'msg', sourceSeq: 1, topicSeq: 1 }, { head: '', files: [] }, undefined, signal), /Unsafe workspace store/u)
  assert.ok(!(await readdir(root)).includes('topics'))
})

test('Host turns attribute main and Topic edits without disclosing unrelated paths; failure notices are bounded', async () => {
  const service: WorkspaceChanges = {
    summary(id) { return { cwd: process.cwd(), turn: 12, total: 2, added: 1, deleted: 1, files: [
      { path: `${id}.ts`, display: '', added: 1, deleted: 1 }, { path: '../outside', display: '', added: 0, deleted: 0 },
    ] } },
    async diff() { return { kind: 'text', path: '', display: '', before: true, after: true, coarse: false,
      hunks: [{ oldStart: 1, newStart: 1, oldLines: 1, newLines: 1, lines: ['-before', '+after'] }] } },
  }
  const report: Report = { changes: [{ path: 'main.ts', kind: 'modified', author: 'outside this conversation' }] }
  attribute(report, process.cwd(), service, ['main', 'topic'].map(id => ({ id: id as SessionId, own: id === 'topic', seq: 20 })), [], signal)
  assert.equal(report.changes.length, 2)
  const list = await render(report, 'files')
  assert.match(list, /main conversation, turn 12/u)
  assert.match(list, /this Topic, turn 12/u)
  assert.match(await render(report, 'tool', ['topic.ts']), /-before\n\+after/u)
  const changes = Array.from({ length: 43 }, (_, i) => ({ path: `${i}.ts`, kind: 'modified', author: 'outside', patch: '长'.repeat(10_000) }))
  const text = await render({ changes }, 'diffs')
  assert.ok(text.length <= 12_000)
  assert.match(text, /3 more files: workspace_changes\(\{"from":40\}\) lists them/u)
  assert.match(text, /patches of 39 more files not shown: workspace_changes\(\{"paths":\["1\.ts",.*"12\.ts"\]\}\), then the next 12/u)
  await assert.rejects(bounded(signal, () => new Promise(() => {}), 5), /timed out/u)
})

test('every cut of workspace_changes names the call that brings the rest, counted in characters', async () => {
  // Chinese text: three bytes a character, so a byte budget would hold a third of what the model may read.
  const body = Array.from({ length: 3000 }, (_, i) => `+第${i}行：这是一行中文代码注释，用来测试截断。`)
  const changes = [{ path: 'src/中文.ts', kind: 'modified', author: 'outside', patch: ['--- a/src/中文.ts', '+++ b/src/中文.ts', ...body].join('\n') }]
  const seen: string[] = []
  let answer = await render({ changes }, 'tool', ['src/中文.ts'])
  for (let calls = 0; ; calls++) {
    assert.ok(answer.length <= 45_000 && calls < 10)
    const next = /the rest: workspace_changes\((\{.*\})\)\]$/u.exec(answer)
    seen.push(...answer.split('\n').filter(line => line.startsWith('+第')))
    if (!next) break
    const args = JSON.parse(next[1]!) as { paths: string[]; from: number }
    answer = await render({ changes }, 'tool', args.paths, signal, args.from)
  }
  assert.deepEqual(seen, body)
  // With DSH's spill store the answer is whole: DSH shows its beginning and end and names the file that holds it.
  const whole = await render({ changes }, 'tool', ['src/中文.ts'], signal, 0, true)
  assert.deepEqual(whole.split('\n').filter(line => line.startsWith('+第')), body); assert.doesNotMatch(whole, /the rest:/u)
  const many = Array.from({ length: 2000 }, (_, i) => ({ path: `目录/文件-${i}.ts`, kind: 'modified', author: 'outside this conversation', added: 1, deleted: 1 }))
  const listed: string[] = []
  for (let from = 0, calls = 0; ; calls++) {
    const list = await render({ changes: many }, 'tool', [], signal, from)
    assert.ok(list.length <= 45_000 && calls < 10)
    listed.push(...list.split('\n').filter(line => line.startsWith('- ')))
    const more = /more files: workspace_changes\(\{"from":(\d+)\}\)/u.exec(list)
    if (!more) break
    from = Number(more[1])
  }
  assert.equal(listed.length, 2000)
  const line = 'x'.repeat(60_000)
  const long = await render({ changes: [{ path: 'min.js', kind: 'modified', author: 'outside', patch: `--- a/min.js\n+++ b/min.js\n+${line}\n+end` }] }, 'tool', ['min.js'], signal, 2)
  assert.match(long, /\(line cut, \d+ characters not shown\)\n… \[cut after line 3 of 4; the rest: workspace_changes\(\{"paths":\["min.js"\],"from":3\}\)\]$/u)
})

test('follow-ups and workspace checks occur on explicit admissions only; off is silent, first message is a baseline', async t => {
  const { root, files, put } = await fixture(t)
  const hooks = new Map<string, (...args: any[]) => any>()
  let spawned = 0, enabled = false
  let mode: 'off' | 'files' | 'diffs' = 'off'
  const runtime = gitRuntime(() => { spawned++ })
  const ctx = { tools: { register() {} }, effect() {}, sessions: { get: () => ({ seq: 12 }) },
    get: (name: string) => name === 'subprocess' ? runtime : undefined,
    on: (key: string, callback: (...args: any[]) => any) => hooks.set(key, callback) } as unknown as Context
  const info = { topicId: 'a', sourceId: 's', sourceCwd: root, agent: { session: { seq: 9 } } } as never
  let active: TopicFeature | undefined
  let activeId = 'a'
  const submit = async (id: string, kind = 'user') => {
    const items = (await hooks.get('agent/pre-step')!({ signal }, () => ({ kind: 'enter', messages: [{ id, source: { kind } }] }))).messages
    for (const data of items) active?.fold?.appended(activeId, { type: 'user/message', data } as never)
    return items
  }
  await optionFeature({ followUps: { get: () => enabled }, questions: { get: () => 'focus' }, lectureLength: { get: () => 'normal' }, profileUpdates: { get: () => true } }).setup!(ctx, info)
  assert.equal((await submit('1')).length, 1)
  enabled = true
  assert.match((await submit('2'))[1].content[0].text, /citer-next/u)
  assert.equal((await submit('3', 'tool')).length, 1)
  const feature = workspaceFeature(ctx, { root: files, workspaceChanges: { get: () => mode } })
  active = feature
  await feature.setup!(ctx, info)
  assert.equal((await submit('4')).length, 1)
  mode = 'files'
  assert.equal((await submit('5', 'tool')).length, 1)
  assert.equal(spawned, 0)
  assert.equal((await submit('6')).length, 1)
  const baseline = spawned
  assert.ok(baseline > 0)
  assert.equal((await submit('6')).length, 1)
  assert.equal(spawned, baseline)
  await put('alpha.txt', 'changed\n')
  const changed = (await submit('7'))[1]
  assert.equal(changed.source.kind, 'citeciter-workspace')
  assert.match(changed.content[0].text, /alpha.txt/u)
  assert.equal((await submit('8')).length, 1)
  const nested = join(files, 'plain')
  await new Promise<void>(resolve => { setImmediate(resolve) })
  await mkdir(nested)
  const isolated = gitRuntime(spec => { if (spec.env) spec.env.GIT_CEILING_DIRECTORIES = files })
  const plain = workspaceFeature({ ...ctx, get: (name: string) => name === 'subprocess' ? isolated : undefined } as unknown as Context,
    { root: files, workspaceChanges: { get: () => mode } })
  await plain.setup!(ctx, { ...info as object, topicId: 'b', sourceCwd: nested } as never)
  active = plain; activeId = 'b'
  assert.match((await submit('9'))[1].content[0].text, /not a Git repository/u)
  assert.equal((await submit('10')).length, 1)
  const missing = workspaceFeature({ ...ctx, get: () => undefined } as unknown as Context, { root: files, workspaceChanges: { get: () => mode } })
  await missing.setup!(ctx, info)
  active = missing; activeId = 'a'
  assert.match((await submit('11'))[1].content[0].text, /Git is unavailable/u)
  assert.equal((await submit('12')).length, 1)
})

test('literal credentials are name-only on disk and in both diff directions; type and variable names alone stay visible', async t => {
  const { root, files, put, take, compare, commit } = await fixture(t)
  const canary = 'TEST-ONLY-CANARY'
  const examples = ['"password": "…"', "'passwd': '…'", 'pwd = …', 'passphrase=…', 'PRIVATE_KEY = "…"',
    'client_secret: …', 'refresh-token: …', 'token = "…"', 'accessToken = "…"', 'api-key: …', 'apikey=…',
    'connectionString="…"', 'credentials: …', '<db password="…"/>', '<add key="secret" value="…" />',
    'const token: string = "…"', '密码：…', '密钥=…', '令牌: …']
  for (const sample of examples) assert.equal(sensitive(sample.replace('…', canary)), true, sample)
  for (const sample of ['type Token = { value: string }', 'interface Request { token: string }', 'const token = readToken()',
    'const token = session.token', 'let token: Token', 'function use(token: Token) { return token }']) {
    assert.equal(sensitive(sample, 'app.ts'), false, sample)
  }
  const filename = 'application.json'
  await put(filename, JSON.stringify({ password: canary }))
  const now = await take()
  const store = new WorkspaceStore(files)
  const repo = identity(root)
  await store.save('a', { repo, message: 'one', sourceSeq: 1, topicSeq: 2 }, now, undefined, signal)
  const { data, cursor } = await store.previous('a')
  assert.ok(data && cursor)
  assert.ok(!(await readFile(join(store.dir, repo, cursor.key), 'utf8')).includes(canary))
  const added = await compare({ head: now.head, files: [] }, now)
  commit()
  const committed = await take()
  await put(filename, '{"public":true}')
  const removed = await compare(committed, await take(committed))
  for (const changes of [added, removed]) {
    assert.match((await render({ changes }, 'diffs')), /application.json.*name only/u)
    assert.doesNotMatch(await render({ changes }, 'tool', [filename]), /CANARY|public/u)
  }
})

test('cancelled workspace admission retains the committed baseline, including across a Host restart', async t => {
  const { root, files, put } = await fixture(t)
  const hooks = new Map<string, (...args: any[]) => any>()
  const runtime = gitRuntime()
  const ctx = { tools: { register() {} }, effect() {}, sessions: { get: () => ({ seq: 20 }) },
    get: (name: string) => name === 'subprocess' ? runtime : undefined,
    on: (name: string, handler: (...args: any[]) => any) => hooks.set(name, handler) } as unknown as Context
  const config = { root: files, workspaceChanges: { get: () => 'files' as const } }
  const info = { topicId: 'a', sourceId: 's', sourceCwd: root, agent: { session: { seq: 15 } } } as never
  const submit = async (id: string, signal = new AbortController().signal) => (await hooks.get('agent/pre-step')!({ signal },
    () => ({ kind: 'enter', messages: [{ id, source: { kind: 'user' } }] }))).messages
  const first = workspaceFeature(ctx, config)
  await first.setup!(ctx, info)
  const [baseline] = await submit('baseline')
  first.fold!.appended('a', { type: 'user/message', data: baseline } as never)
  await put('new-file.txt', 'appeared')
  const abort = new AbortController()
  const candidate = await submit('cancel', abort.signal)
  assert.match(candidate[1].content[0].text, /new-file.txt/u)
  abort.abort()
  const [user, notice] = await submit('failed')
  assert.match(notice.content[0].text, /new-file.txt/u)
  first.fold!.appended('a', { type: 'user/message', data: user } as never)
  first.fold!.released!('a')
  const restored = workspaceFeature(ctx, config)
  await restored.setup!(ctx, info)
  const sent = await submit('sent')
  assert.match(sent[1].content[0].text, /new-file.txt/u)
  for (const data of sent) restored.fold!.appended('a', { type: 'user/message', data } as never)
  assert.equal((await submit('after')).length, 1)
})

test('a later editor replacing a main or Topic change is never attributed solely to the earlier author', async () => {
  const service = {
    summary: () => ({ cwd: process.cwd(), turn: 8, files: [{ path: 'design.txt', added: 1, deleted: 1 }] }),
    diff: async () => ({ kind: 'text', hunks: [{ lines: ['-old', '+intermediate'] }] }),
  } as unknown as WorkspaceChanges
  for (const own of [false, true]) {
    const report: Report = { changes: [{ path: 'design.txt', kind: 'modified', author: 'outside this conversation', patch: '-old\n+manual', added: 1, deleted: 1 }] }
    attribute(report, process.cwd(), service, [{ id: 's' as SessionId, seq: 11, own }], [], signal)
    await verifyAttribution(report, signal)
    assert.equal(report.changes[0]!.author, `${own ? 'this Topic' : 'main conversation'}, turn 8, and later changes outside`)
  }
  const edits = new TopicEdits()
  edits.append({ type: 'tool/call', seq: 4, data: { name: 'edit', callId: 'a' } } as never)
  edits.append({ type: 'tool/result', seq: 5, data: { turn: 7, message: { toolCallId: 'a' }, meta: { diffs: [{ path: 'design.txt', newText: 'intermediate' }] } } } as never)
  const report: Report = { changes: [{ path: 'design.txt', kind: 'modified', author: 'outside this conversation', patch: '-old\n+manual', whole: true, post: identity('manual') }] }
  edits.attribute(report, process.cwd(), process.cwd(), 2)
  assert.match(report.changes[0]!.author, /this Topic, turn 7, and later changes outside/u)
})
