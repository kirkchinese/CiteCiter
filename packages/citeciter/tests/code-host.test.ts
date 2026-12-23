import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import type { WorkspaceChanges, WorkspaceFileDiff } from '@deepseek-ai/dsh-workspace-changes'
import { TOKEN_CLASSES } from '@citeciter/lecture-engine'
import { BoardHost } from '../src/host/board/feature.ts'
import { TopicStore } from '../src/host/catalog.ts'
import { protectCodeReads } from '../src/host/code/guard.ts'
import { createHighlight } from '../src/host/code/highlight.ts'
import { changesForPicker, freeze, generated, turnSet, type Row, type TextDiff } from '../src/host/code/material.ts'
import { codeNotice, conversation, installCodeNotice } from '../src/host/code/notice.ts'
import { FrozenCode, reasonSentence } from '../src/host/code/source.ts'
import { MaterialStore } from '../src/host/code/store.ts'
import { TOPIC_FEATURES, type TopicFeature } from '../src/host/feature.ts'
import { PaperRun } from '../src/host/paper/run.ts'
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
  assert.deepEqual(picker.files.map(file => file.omitted), [undefined, 'protected', 'binary', 'generated', 'protected', 'protected', undefined, undefined, undefined, 'generated', 'protected'])
  assert(!calls.includes(1) && !calls.includes(2) && !calls.includes(10))
  assert(generated('file.ts', 2001) && !generated('file.ts', 2000))
  const frozen = await freeze(set, undefined, signal)
  assert.deepEqual(frozen.material.files.filter(file => file.body !== 'none').map(file => [file.path, file.body]),
    [['queue.ts', 'full'], ['surround.ts', 'hunks'], ['stale.ts', 'hunks'], ['dead.ts', 'full']])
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

test('cap changed rows, whole files, code file count and notice bytes without cutting through a hunk', async t => {
  const { root, put } = await fixture(t)
  await put('many.ts', '\treturn jobs.shift()\n' + 'blank\n'.repeat(5000))
  const huge = change('huge.ts', Array.from({ length: 1501 }, () => '+line'))
  const long = change('long.ts', Array.from({ length: 40 }, () => '+' + '中'.repeat(1000)))
  const set = live(root, [huge, long, change('many.ts'), ...Array.from({ length: 40 }, (_, i) => change(`${i}.ts`))]).set
  const frozen = await freeze(set, undefined, signal)
  assert.equal(frozen.bodies.size, 40)
  assert.equal(frozen.material.files[0]?.omitted, 'limit')
  assert.equal(frozen.material.files[2]?.body, 'hunks')
  assert.equal(frozen.material.files.at(-1)?.omitted, 'limit')
  const notice = codeNotice(frozen, [])
  assert(Buffer.byteLength(notice) <= 96 * 1024)
  assert(!notice.includes('中'))
  assert.match(notice, /1 hunks omitted/u)
  await assert.rejects(freeze(set, undefined, AbortSignal.abort()), { name: 'AbortError' })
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

test('code-only read guards deny protected names, redact canonical lines and catch partial key reads', async t => {
  const { root } = await fixture(t)
  const frozen = await freeze(live(root, [change('restricted.ts', [`-${secret}`, '+ok'])]).set, undefined, signal)
  let execute!: (...args: any[]) => Promise<any>
  const ctx = { on: (name: string, fn: typeof execute) => { assert.equal(name, 'tools/execute'); execute = fn },
    get: (name: string) => name === 'fs' ? { resolve: async (path: string) => path, streamText: async () => ['-----BE', 'GIN PRIVATE KEY-----\n'] } : undefined } as unknown as Context
  protectCodeReads(ctx, 'lecture', root, frozen.material)
  const run = (name: string, path: string, value: object, id = 'lecture') => execute({ name, arguments: { file_path: path },
    agent: { session: { id } }, signal }, async () => ({ isError: false, value }))
  const file = join(root, 'normal.ts')
  const value = { path: file, offset: 1, totalLines: 2, lines: [{ number: 1, text: 'const x = 4' }, { number: 2, text: 'password = "not-a-real-passphrase"' }] }
  assert.equal((await run('read', file, value, 'other')).value, value)
  for (const path of ['.env', 'credentials.json', 'restricted.ts', 'folder/.ssh/data']) {
    for (const tool of ['read', 'read_image']) await assert.rejects(run(tool, path, value), /protected/u)
  }
  if (process.platform === 'win32') for (const alias of ['credentials::$DATA', 'CREDEN~1.JSO', 'private.ts.', 'private.ts ']) {
    for (const tool of ['read', 'read_image', 'grep']) await assert.rejects(run(tool, alias, value), /protected/u)
  }
  const read = await run('read', file, value)
  assert.deepEqual(read.value.lines.map((l: { text: string }) => l.text), ['const x = 4', '[protected line]'])
  await assert.rejects(run('read', file, { ...value, offset: 2 }), /protected/u)
  await assert.rejects(run('read', file, { ...value, lines: [{ text: secret }] }), /protected/u)
  const matches = [{ path: 'normal.ts', line: value.lines[1]!.text }, { path: 'restricted.ts', line: 'literal' }, { path: 'normal.ts', line: 'ok' }]
  const grep = await run('grep', '.', { matches })
  assert.deepEqual(grep.value.matches.map((m: { line: string }) => m.line), ['[protected line]', 'ok'])
})

test('paper and lecture tools respect the workspace, exact changed files and private real paths', async t => {
  const { root } = await fixture(t)
  const workspace = join(root, 'project'), cwd = join(workspace, 'nested'), sibling = join(root, 'project-other')
  const home = join(root, 'host-home'), data = join(root, 'topic-data')
  for (const dir of [cwd, sibling, home, data]) {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'file.ts'), 'sample')
  }
  for (const [link, dir] of [['library', data], ['profile', home], ['dependencies', sibling]] as const) {
    await symlink(dir, join(cwd, link), process.platform === 'win32' ? 'junction' : 'dir')
  }
  const frozen = await freeze(live(cwd, [change('file.ts')]).set, undefined, signal)
  const external = join(sibling, 'file.ts')
  frozen.material.files[0]!.path = external
  let execute!: (...args: any[]) => Promise<any>
  const ctx = { on: (_name: string, fn: typeof execute) => { execute = fn }, get: () => ({ get: () => cwd }) } as unknown as Context
  let reached = 0
  const run = (name: string, path: string, value: object = {}, pattern = '**/*.ts', id = 'lecture') => execute({ name, signal,
    arguments: name.startsWith('read') ? { file_path: path } : { path, pattern }, agent: { session: { id } } },
  async () => { reached++; return { isError: false, value: name.startsWith('read') ? { path, offset: 1, totalLines: 0, lines: [], ...value } : value } })
  protectCodeReads(ctx, 'lecture', workspace, undefined, [home, data])
  for (const name of ['read', 'read_image', 'grep', 'glob']) {
    await assert.rejects(run(name, external), /Only files inside this workspace/u)
    await assert.rejects(run(name, join(data, 'library', 'page.json')), /protected/u)
    for (const alias of ['library/file.ts', 'profile/file.ts']) await assert.rejects(run(name, alias), /protected/u)
  }
  for (const pattern of ['../*.ts', 'src/../*.ts', '..\\*.ts', '/private/*', 'C:\\private\\*']) {
    await assert.rejects(run('glob', '.', {}, pattern), /Only files inside this workspace/u)
  }
  assert.equal(reached, 0, 'a denied path never invokes the Host tool')
  await run('read', 'dependencies/file.ts', { path: external })
  await run('read', '../inside.ts')
  if (process.platform === 'win32') await run('read', workspace[0]!.toLowerCase() + workspace.slice(1) + '\\file.ts')
  const paths = ['file.ts', '../inside.ts', 'library/file.ts', 'profile/file.ts', '.env', external]
  assert.deepEqual((await run('glob', '.', { root: '.', paths })).value.paths, paths.slice(0, 2))
  const matches = paths.map(path => ({ path, line: 'sample', lineNumber: 1 }))
  assert.deepEqual((await run('grep', '.', { matches })).value.matches, matches.slice(0, 2))
  assert.equal((await run('read', external, {}, '', 'ordinary')).value.path, external)
  protectCodeReads(ctx, 'lecture', workspace, frozen.material, [home, data])
  await run('read', external)
  await assert.rejects(run('read', join(sibling, 'other.ts')), /Only files inside this workspace/u)
  const moved = join(root, 'moved-home')
  await symlink(home, moved, process.platform === 'win32' ? 'junction' : 'dir')
  protectCodeReads(ctx, 'lecture', workspace, undefined, [moved, data])
  await assert.rejects(run('read', 'profile/file.ts'), /protected/u, 'a Host home behind a link is protected at its real place')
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
  const messages: unknown[] = []
  const source = { header: { cwd: root }, seq: log.length, readEvents: log.read, requestHeader: () => ({ config: model }) }
  const ctx = {
    on() {}, get: (name: string) => name === 'workspaceChanges' ? service : undefined,
    sessions: { get: () => source }, llm: { isModelInCatalog: () => true }, logger: { warn: (...args: unknown[]) => assert.fail(args.join(' ')) },
    sessionPersistence: { stat: () => undefined, create: () => ({ close() {} }) }, sessionData: {},
    agents: { get() {}, turnBoundaryOf: () => ({ lastTurn: 0, openTurnStartSeq: null }), createFromData: () => ({ dispose() {}, agent: { model: { current: () => model }, status: 'idle', session: {}, followup: (m: unknown) => messages.push(m) } }) },
    sessionProjections: { getProjections: () => ({ values: {} }) },
  } as unknown as Context
  const config = { root, topicPermission: { get: () => 'read-only' }, topicModel: { get: () => '' }, residencyGraceMs: { get: () => 1000 } } as Config
  const runtime = new TopicRuntime(ctx, config)
  t.after(() => runtime.close())
  const board = new BoardHost({ ctx, topicHost: runtime, voiceEnabled: () => false })
  const tools: string[] = [], restored: string[] = []
  const features: TopicFeature[] = [board.feature(), board.codeFeature(), { name: 'paper', tools: ['paper_page'], applies: record => !!record.paper }]
  for (const name of Object.keys(TOPIC_FEATURES) as TopicFeature['name'][]) {
    const feature = features.find(feature => feature.name === name) ?? { name }
    runtime.register({ ...feature, fold: { appended() {}, restored() { restored.push(name); tools.push(...feature.tools ?? []) } } })
  }
  const request = { sourceId, origin, requestId: randomUUID(), files: [0] }
  assert.deepEqual(await runtime.explainChanges({ ...request, rebuilt: true }, signal), { accepted: false, reason: 'changed' })
  const start = runtime.explainChanges(request, signal)
  assert.equal(runtime.explainChanges(request, signal), start)
  const result = await start
  assert(result.accepted)
  assert.deepEqual(tools, ['code_lecture', 'board_inspect'])
  assert.deepEqual(restored.splice(0), ['options', 'code', 'code-board', 'profile', 'notes'])
  assert.equal(messages.length, 1)
  const other = new TopicRuntime(ctx, config)
  t.after(() => other.close())
  assert.deepEqual(await other.explainChanges(request, signal), result)
  assert.equal(messages.length, 1)
  tools.length = 0
  const blank = await runtime.prepare({ sourceId, target: 'new' }, undefined, signal)
  const lease = await runtime.acquire(blank.topicId, signal)
  lease.release()
  assert.deepEqual(tools, ['board_lecture', 'board_inspect'])
  assert.deepEqual(restored.splice(0), ['options', 'workspace', 'board', 'teacher', 'profile', 'reader', 'migration', 'notes'])
  tools.length = 0
  await runtime.createSpecial({ sourceId, cwd: '', title: 'Paper', message: 'Notes', initialize: async () => {},
    paper: { requestId: randomUUID(), kind: 'notes', documentId: randomUUID(), revision: 'a'.repeat(64), pages: [1, 1] } }, signal)
  assert.deepEqual(tools, ['paper_page'])
  assert.deepEqual(restored.splice(0), ['profile', 'reader', 'paper', 'notes'])
})

test('pin the local cwd, turn root or paper picker root at creation, not the next source checkout', async t => {
  const { root } = await fixture(t)
  const initial = join(root, 'Original Case'), moved = join(root, 'worktree'), later = join(root, 'later')
  const turnRoot = join(root, 'turn'), picker = join(root, 'paper')
  for (const dir of [initial, moved, later, turnRoot, picker]) {
    await mkdir(dir)
    await writeFile(join(dir, 'caller.ts'), 'caller()')
  }
  // The installed guards canonicalize private paths. Use a private home inside this test's temporary tree.
  const prior = process.env.DSH_HOME
  process.env.DSH_HOME = join(root, 'isolated')
  t.after(() => { if (prior === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prior })
  const config = { root: join(root, 'isolated', 'citer'), topicPermission: { get: () => 'read-only' },
    topicModel: { get: () => 'provider/model' }, residencyGraceMs: { get: () => 1000 } } as Config
  const model = { provider: 'provider', model: 'model' }
  const source = { header: { cwd: initial }, seq: log.length, readEvents: log.read, requestHeader: () => ({ config: model }) }
  let current = initial, mode = 'local'
  const working = {
    host: () => mode === 'remote' ? { id: 'remote', cwd: '/foreign' } : undefined,
    get(session: typeof source) { if (session !== source) return session.header.cwd; assert.equal(mode, 'local'); return current },
  }
  const { service } = live(turnRoot, [change('file.ts')])
  const headers = new Map<string, { id: string; cwd: string }>()
  const reads = new Map<string, (file: string) => Promise<unknown>>()
  const recovered: string[] = []
  let downgraded = false
  const ctx = {
    on() {}, logger: { info: (_message: string, id: string) => recovered.push(id), warn: (...args: unknown[]) => assert.fail(args.join(' ')) },
    get(name: string) {
      if (name === 'workingDirectory' && mode !== 'missing') return working
      if (name === 'workspaceChanges') return service
      if (name === 'workspaceFiles') throw new Error('A Topic must not follow the source when it reopens')
      if (name === 'sandboxPolicy') return { resolve: () => ({ mode: 'read-only' }) }
      return undefined
    },
    sessions: { get: () => mode === 'offline' ? undefined : source }, llm: { isModelInCatalog: () => true },
    sessionQuery: { observeSession: () => ({ header: source.header, [Symbol.dispose]() {} }) },
    sessionData: {}, sessionProjections: { getProjections: () => ({ values: downgraded ? {
      tokenUsage: { uncachedInputTokens: 50, cacheReadTokens: 10, cacheWriteTokens: 2, outputTokens: 8 },
    } : {} }) },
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
          on(name: string, handler: (...args: any[]) => Promise<unknown>) {
            if (name === 'tools/execute') reads.set(id, file => handler({ agent, name: 'read', arguments: { file_path: file }, signal },
              async () => ({ isError: false, value: { path: file, offset: 1, totalLines: 0, lines: [] } })))
          },
          get: ctx.get, plugin() {}, isolate() { return this }, tools: { setRoot() {}, register() {} },
          systemPrompt: { section() {}, getSectionOrder: () => 0, suppressRuntimeContext() {} },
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
  const sets = new PaperSets(runtime)
  const doc = { documentId: randomUUID(), revision: 'a'.repeat(64) }
  const startPaper = (kind: 'notes' | 'code') => {
    const paper = { ...doc, requestId: randomUUID(), kind, estimatedTokens: 42000, limit: 126000,
      pages: [2, kind === 'notes' ? 4 : 28] as [number, number], ...(kind === 'code' && { selectedPages: [2, 28], folder: 'src' }) }
    return runtime.createSpecial({ sourceId, cwd: picker, title: 'Paper', message: 'Read', paper, initialize: id => sets.initialize(id, paper) }, signal)
  }
  const paper = await startPaper('code'), notes = await startPaper('notes')
  assert(code.accepted && paper.accepted && notes.accepted)
  await runtime.close()
  current = later
  reads.clear()
  const reopened = new TopicRuntime(ctx, config)
  t.after(() => reopened.close())
  const { records } = await new TopicStore(config.root).load()
  for (const [id, dir] of [[fresh, moved], [code.topicId, turnRoot], [paper.topicId, picker]] as const) {
    assert.equal(records.find(record => record.topicId === id)?.sourceCwd, dir)
    assert.equal(headers.get(id)?.cwd, dir)
    await open(reopened, id)
    if (id === fresh) { assert(!reads.has(id)); continue }
    await reads.get(id)!(join(dir, 'caller.ts'))
    await assert.rejects(reads.get(id)!(join(later, 'caller.ts')), /Only files inside this workspace/u)
  }
  await reopened.close()
  await t.test('restore all three scopes after an older release rewrites the catalog and adds turns', async () => {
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
    reads.clear()
    const updated = new TopicRuntime(ctx, config)
    const activated = new Map<string, string[]>()
    for (const name of Object.keys(TOPIC_FEATURES) as TopicFeature['name'][]) {
      updated.register({ name, fold: { appended() {}, restored(id) { activated.set(id, [...activated.get(id) ?? [], name]) } } })
    }
    await updated.ready()
    assert.deepEqual(recovered.sort(), ids.slice().sort())
    assert.deepEqual(updated.topic(code.topicId)?.code, { ...origin, turn: 1 })
    assert.deepEqual(await updated.explainChanges(request, signal), code)
    assert.deepEqual(updated.paperTopics(sourceId).map(item => item.topicId).sort(), [paper.topicId, notes.topicId].sort())
    const stream = new PaperSets(updated).follow(sourceId, doc as never, signal)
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
      assert(activated.get(id)?.includes(id === code.topicId ? 'code-board' : 'paper'))
      assert(!activated.get(id)?.includes('board'))
      if (id !== notes.topicId) await assert.rejects(reads.get(id)!(join(later, 'caller.ts')), /Only files inside this workspace/u)
      else assert(!reads.has(id))
      if (item.paper) {
        const run = new PaperRun(item.paper, {} as never)
        run.fold({ type: 'turn/start', data: { turn: 1 } } as never)
        run.fold({ type: 'user/message', data: { source: { kind: 'citeciter-paper', requestId: item.paper.requestId } } } as never)
        const answer = await run.execute(ctx, { topicId: id } as never, 'read', { page: 15 }, id, signal)
        assert.match(JSON.parse(answer).body.error, /^DENIED/u)
      }
      await updated.archive({ topicId: id, archived: true })
      assert.equal(updated.topic(id)?.tokens, 70)
    }
    await updated.close()
    const again = new TopicRuntime(ctx, config)
    await again.ready()
    assert.equal(recovered.length, 3, 'the repaired catalog requires no repeat restoration')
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
