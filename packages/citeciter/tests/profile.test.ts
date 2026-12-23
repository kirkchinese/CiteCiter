import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join, parse, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { CITER_PERSONA, installPersona } from '../src/host/composition.ts'
import { answerNotice, profileFeature } from '../src/host/profile/feature.ts'
import { indexed, PointReads, ProfileStore } from '../src/host/profile/store.ts'
import { MainMemory, memoryFolder, parseMemory, projectSlug } from '../src/host/profile/memory.ts'
import { obsidianFile, protectFiles, validateVault, vaultChoices, vaultPrompt, writeDenial } from '../src/host/profile/vault.ts'
import { editPoint, markdown, pointsOf } from '../src/shared/profile-points.ts'
import { PROFILE_BYTES, readProfile, SUBJECT_BYTES } from '../src/shared/profile.ts'

async function fixture(t: TestContext) {
  const root = await mkdtemp(resolve('.profile-test-'))
  const stores: ProfileStore[] = []
  const open = () => { const store = new ProfileStore(root); stores.push(store); return store }
  t.after(async () => {
    await Promise.all(stores.map(store => store.settle()))
    assert.equal(root.startsWith(resolve('.profile-test-')), true)
    await rm(root, { recursive: true, force: true })
  })
  return { root, store: open(), open }
}

test('profile preserves user text, evicts old index links by UTF-8 bytes, and follows the focus', async t => {
  const { store } = await fixture(t)
  const text = markdown('profile', 'profile', '基础'.repeat(638), 'engineering')
  const body = indexed(text, Array.from({ length: 500 }, (_, i) => `算法${i}`))
  assert.ok(Buffer.byteLength(body) <= PROFILE_BYTES)
  assert.ok(body.startsWith(text))
  assert.match(body, /\[\[算法0\]\]/u)
  assert.doesNotMatch(body, /算法499/u)
  assert.throws(() => indexed('汉'.repeat(1500), []))
  const saved = await store.save({ name: 'profile', revision: '', text })
  assert.equal(readProfile(saved.text).focus, 'engineering')
  assert.match((await store.snapshot())!.text, /Focus: engineering/u)
  await store.save({ ...saved, text: markdown('profile', 'profile', 'A beginner', 'learning') })
  assert.match((await store.snapshot())!.text, /Focus: learning/u)
  await assert.rejects(store.save(saved), /changed/u)
})

test('cross-Topic fact revision replaces one id, shows old and new text, and permits user editing and deletion', async t => {
  const { store, open } = await fixture(t)
  await store.save({ name: 'profile', revision: '', text: markdown('profile', 'profile', 'Engineer', 'balanced') })
  const added = await store.note({ subject: 'JavaScript', state: 'unsure', text: 'Closures' })
  const id = /\[([a-f0-9]{8})\]/u.exec(added)?.[1]
  assert.ok(id)
  const version = /Version: (\w+)/u.exec(added)?.[1]
  const revised = await store.note({ subject: 'javascript', id, version, state: 'knows', basis: 'demonstrated', text: 'Closure captures' })
  assert.match(revised, /Before: .*unsure: Closures .*\nAfter: .*knows: Closure captures \(\d{4}-\d\d-\d\d, demonstrated; unsure \d{4}-\d\d-\d\d\)/u)
  const restored = open()
  const subject = await restored.read('JavaScript')
  assert.match(subject.text, /metadata:\n  type: subject/u)
  assert.doesNotMatch(subject.text, /unsure:/u)
  assert.match((await restored.read('index')).text, /- \[\[JavaScript\]\]/u)
  assert.doesNotMatch((await restored.read('profile')).text, /JavaScript/u)
  const edited = await restored.save({ ...subject, text: subject.text.replace('captures', 'semantics') })
  await restored.save({ ...edited, text: null })
  assert.equal((await restored.read('JavaScript')).text, '')
  assert.doesNotMatch((await restored.read('index')).text, /JavaScript/u)
  await restored.save({ ...await restored.read('profile'), text: null })
  assert.deepEqual(await restored.list(), [])
})

test('rejects unsafe names, secrets, oversized files, stale points and symlinks', async t => {
  const { store, root } = await fixture(t)
  for (const subject of ['profile', '../escape', 'answers-test', 'NUL', 'COM1.log']) {
    await assert.rejects(store.note({ subject, state: 'knows', text: 'test' }))
  }
  await assert.rejects(store.note({ subject: 'db', state: 'knows', text: 'API_KEY=123456789' }))
  assert.match(await store.note({ subject: 'db', state: 'knows', text: 'abc', id: '12345678' }), /deleted or is missing/u)
  await store.note({ subject: 'physics', state: 'unsure', text: 'test' })
  await assert.rejects(store.save({ ...await store.read('physics'), text: 'a'.repeat(SUBJECT_BYTES) }), /merge/u)
  await writeFile(join(root, 'outside.md'), 'safe')
  await mkdir(store.dir, { recursive: true })
  await symlink(root, join(store.dir, 'db.md'), 'junction')
  await assert.rejects(store.read('db'))
  await assert.rejects(store.note({ subject: 'db', state: 'knows', text: 'abc' }))
  assert.equal(await readFile(join(root, 'outside.md'), 'utf8'), 'safe')
})

test('vault selection only discloses validated folders, offers OS-specific locations, and cites Obsidian links', async t => {
  const { root } = await fixture(t)
  const file = join(root, 'obsidian.json')
  assert.deepEqual(await vaultChoices(file), [])
  await writeFile(file, JSON.stringify({ vaults: { a: { path: root }, b: { path: 'relative' }, c: { path: root }, d: null } }))
  assert.deepEqual(await vaultChoices(file), [root])
  assert.equal(obsidianFile('linux', root, {}), join(root, '.config', 'obsidian', 'obsidian.json'))
  assert.equal(obsidianFile('win32', root, { APPDATA: root }), file.replace('obsidian.json', join('obsidian', 'obsidian.json')))
  assert.match(obsidianFile('darwin', root, {}), /Application Support/u)
  assert.equal(vaultPrompt(''), '')
  assert.match(vaultPrompt(root), /obsidian:\/\/open\?path=/u)
})

test('only existing vaults outside the Host and Citer roots are valid, including through junctions', async t => {
  const { root } = await fixture(t)
  const home = join(root, 'dsh'), data = join(home, 'citeciter', 'v1'), profile = join(data, 'profile')
  await mkdir(join(data, 'topics'), { recursive: true })
  await mkdir(join(root, 'vault'))
  await symlink(home, join(root, 'link'), 'junction')
  await validateVault(join(root, 'vault'), profile, home)
  for (const folder of [root, parse(root).root, home, data, join(data, 'topics'), join(root, 'link'), join(root, 'missing')]) {
    await assert.rejects(validateVault(folder, profile, home))
  }
})

test('all mutations including patch moves use the same Host-resolved path with an injected home and live cwd', async t => {
  const { root, store } = await fixture(t)
  const home = join(root, 'fake-home'), vault = join(home, 'Long vault name'), cwd = join(root, 'moved')
  await mkdir(join(vault, 'inside'), { recursive: true }); await mkdir(cwd)
  await symlink(join(vault, 'inside'), join(cwd, 'shortcut'), 'junction')
  const roots = [vault, store.dir]
  const targetOf = async (path: string) => {
    if (path === 'shortcut/../test.md') return join(vault, 'test.md')
    return resolve(cwd, path.replace(/^~[\\/]/u, `${home}/`))
  }
  const paths = ['~/Long vault name/note.md', '../fake-home/Long vault name/note.md', 'shortcut/sub/new.md',
    'shortcut/../test.md', '../profile/profile.md', ...(process.platform === 'win32' ? [
      '~\\LONG VAULT NAME\\note.md', '../PROFILE/SECRET.MD', '../fake-home/LONGVA~1/note.md',
      `\\\\?\\${vault}\\note.md`, '\\\\server\\share\\file.md', 'notes./x.md', 'dir /x.md', 'note.md:x',
    ] : [])]
  for (const path of paths) {
    for (const [tool, args] of [
      ['write', { file_path: path }], ['edit', { file_path: path }],
      ['apply_patch', { input: `*** Begin Patch\n*** Add File: ${path}\n+hello\n*** End Patch` }],
      ['apply_patch', { input: `*** Begin Patch\n*** Update File: safe.md\n*** Move to: ${path}\n@@\n-a\n+b\n*** End Patch` }],
      ['apply_patch', { input: `*** Begin Patch\n*** Update File: ${path}\n*** Move to: safe.md\n@@\n-a\n+b\n*** End Patch` }],
    ] as const) assert.match(await writeDenial(tool, args, roots, targetOf) ?? '', /read-only.*citer_profile/u, `${tool} ${path}`)
  }
  assert.equal(await writeDenial('read', { file_path: paths[0] }, roots, targetOf), undefined)
  assert.equal(await writeDenial('edit', { file_path: 'vault-old/notes.md' }, roots, targetOf), undefined)
  assert.match(await writeDenial('apply_patch', { input: 'bad' }, roots, targetOf) ?? '', /plain absolute path/u)
  const services: Record<string, unknown> = {
    workingDirectory: { ensure: async () => cwd, get: () => cwd, host: () => undefined },
    fs: { resolve: async (path: string, opts: { cwd: string }) => { assert.equal(opts.cwd, cwd); return targetOf(path) }, processPath: (target: string) => target },
  }
  let execute!: (exec: object, next: () => Promise<string>) => Promise<string>
  const ctx = { tools: { guard() {} }, get: (key: string) => services[key], on: (_name: string, fn: typeof execute) => { execute = fn } } as unknown as Context
  protectFiles(ctx, 'topic', () => roots)
  const write = (id: string, file_path: string) => execute({ agent: { session: { id } }, name: 'write', arguments: { file_path } }, async () => 'accepted')
  await assert.rejects(write('topic', 'shortcut/../test.md'), /read-only/u)
  assert.equal(await write('main', 'shortcut/../test.md'), 'accepted')
  assert.equal(await write('topic', 'safe.md'), 'accepted')
  delete services.workingDirectory
  await assert.rejects(write('topic', 'safe.md'), /plain absolute path/u)
})

test('answer notices join only the next user submission and only committed rows are acknowledged', async t => {
  const { root, store } = await fixture(t)
  const answer = { topicId: 'a', sceneId: 's', beatId: 'b', question: 'Two plus one?', answer: '3', correct: true }
  await store.record(answer)
  await store.record(answer)
  assert.equal((await store.pending('other')).text, '')
  const handlers = new Map<string, (...args: any[]) => any>()
  const ctx = { tools: { register() {}, guard() {} }, on: (event: string, fn: (...args: any[]) => any) => handlers.set(event, fn) } as unknown as Context
  const agent = { session: { id: 'a' } } as unknown as Agent
  await profileFeature(store, () => '').setup!(ctx, { agent, topicId: 'a', sourceId: 'source', sourceCwd: root, fresh: true })
  const submit = (kind: string) => handlers.get('agent/pre-step')!({ signal: new AbortController().signal }, () => ({ kind: 'accept', messages: [{ source: { kind } }] }))
  assert.equal((await submit('tool')).messages.length, 1)
  const notice = (await submit('user')).messages[1]
  assert.equal(notice.source.kind, 'citeciter-answers')
  assert.equal(notice.content[0].text.split('Two plus one').length, 2)
  await store.record({ ...answer, beatId: 'c', question: 'New question' })
  handlers.get('session/event')!(agent.session, { type: 'user/message', data: notice })
  const pending = (await store.pending('a')).text
  assert.match(pending, /New question/u)
  assert.doesNotMatch(pending, /Two plus one/u)
  await store.clearAnswers('a')
  assert.equal((await submit('user')).messages.length, 1)
})

test('a resident Topic keeps its captured system prefix after a profile write', async t => {
  const { store } = await fixture(t)
  const feature = profileFeature(store, () => '')
  let text: string | (() => string) = ''
  const mount = () => installPersona({
    getSectionOrder: () => 0,
    section: section => { text = section.text as typeof text; return () => {} },
  }, [feature])
  const request = () => typeof text === 'string' ? text : text()
  await mount()
  const prefix = request()
  assert.ok(prefix.startsWith(CITER_PERSONA))
  await store.note({ subject: 'astronomy', state: 'knows', text: 'Parallax' })
  assert.equal(request(), prefix)
  await mount()
  assert.equal(request(), prefix)
  assert.doesNotMatch(request(), /astronomy/u)
  const base = Buffer.byteLength(CITER_PERSONA)
  t.diagnostic(`Added profile prompt bytes: ${Buffer.byteLength(prefix) - base} empty, ${Buffer.byteLength(request()) - base} with one indexed subject`)
})

test('restoring a committed answer receipt drops the delivered prefix but keeps subsequent and repeated answers', async t => {
  const { store, root, open } = await fixture(t)
  const answer = { topicId: 'a', sceneId: 's', beatId: 'b', question: 'Old question', answer: '3' }
  await store.record(answer)
  const batch = await store.pending('a')
  const notice = answerNotice(batch.text, batch.revision)
  await store.record({ ...answer, question: 'New question' })
  const restore = async () => {
    const feature = profileFeature(open(), () => '')
    feature.fold!.restored('a', [{ type: 'user/message', seq: 1, data: notice } as never])
    const ctx = { tools: { register() {}, guard() {} }, on() {} } as unknown as Context
    await feature.setup!(ctx, { topicId: 'a', sourceId: 'main', sourceCwd: root, agent: {} as Agent, fresh: false })
  }
  await restore()
  const pending = await store.pending('a')
  assert.match(pending.text, /New question/u)
  assert.doesNotMatch(pending.text, /Old question/u)
  await store.clearAnswers('a')
  await store.record(answer)
  await restore()
  assert.match((await store.pending('a')).text, /Old question/u)
})

test('deleting before initial submission never sends an old background; compaction re-admits a dropped notice only', async t => {
  const { store, root } = await fixture(t)
  const saved = await store.save({ name: 'profile', revision: '', text: markdown('profile', 'profile', 'UNSENT-CANARY', 'learning') })
  const feature = profileFeature(store, () => '')
  let prefix = ''
  installPersona({ getSectionOrder: () => 0, section: s => { prefix = String(s.text); return () => {} } }, [feature])
  const handlers = new Map<string, (...args: any[]) => any>()
  const ctx = { tools: { register() {}, guard() {} }, on: (event: string, fn: (...args: any[]) => any) => handlers.set(event, fn) } as unknown as Context
  const agent = { session: { id: 'a' } } as unknown as Agent
  const setup = () => feature.setup!(ctx, { agent, topicId: 'a', sourceId: 'source', sourceCwd: root, fresh: false })
  await setup()
  await store.save({ ...saved, text: null })
  const submit = async () => (await handlers.get('agent/pre-step')!({ signal: new AbortController().signal }, () => ({ kind: 'accept', messages: [{ source: { kind: 'user' } }] }))).messages
  const first = await submit()
  assert.equal(first.length, 1)
  assert.doesNotMatch(prefix + JSON.stringify(first), /UNSENT-CANARY/u)
  await store.save({ name: 'profile', revision: '', text: markdown('profile', 'profile', 'Updated', 'learning') })
  const notice = (await submit())[1]
  assert.equal(notice.source.kind, 'citeciter-profile')
  assert.match(notice.content[0].text, /Updated/u)
  const recorded = { type: 'user/message', seq: 8, data: notice }
  handlers.get('session/event')!(agent.session, recorded)
  await store.note({ subject: 'Biology', text: 'Cell structure', state: 'unsure' })
  assert.equal((await submit()).length, 1)
  feature.fold!.restored('a', [recorded as never])
  await setup()
  assert.equal((await submit()).length, 1)
  handlers.get('session/event')!(agent.session, { type: 'user/message', seq: 42, data: { source: { kind: 'summary' } }, surfaceOp: { op: 'replace', startSeq: 2, endSeq: 12 } })
  assert.match((await submit())[1].content[0].text, /\[\[Biology\]\]/u)
})

test('profile text is never parsed as index syntax and lost or stale indexes rebuild from subjects', async t => {
  const { store, open } = await fixture(t)
  const raw = 'I work in Markdown.\n<!-- Citer subjects -->\nSecond half.'
  const saved = await store.save({ name: 'profile', revision: '', text: markdown('profile', 'profile', raw, 'learning') })
  assert.equal(readProfile(saved.text).background, raw)
  const index = join(store.dir, 'index.md')
  await mkdir(index)
  await store.note({ subject: 'Topology', text: 'Open sets', state: 'unsure' })
  assert.match((await store.snapshot())!.text, /\[\[Topology\]\]/u)
  await rm(index, { recursive: true })
  const restored = open()
  assert.equal((await restored.list())[0]?.name, 'Topology')
  assert.match(await readFile(index, 'utf8'), /\[\[Topology\]\]/u)
  await writeFile(index, '- [[Removed]]\n')
  assert.equal((await restored.read('index')).text, '- [[Topology]]\n')
  assert.equal((await restored.read('profile')).text, saved.text)
})

test('clearing an already sent profile supersedes its notice once; a fresh Topic sees no notice', async t => {
  const { store } = await fixture(t)
  const saved = await store.save({ name: 'profile', revision: '', text: markdown('profile', 'profile', 'Example', 'learning') })
  const previous = await store.snapshot()
  await store.save({ ...saved, text: null })
  const cleared = await store.snapshot(previous!.version)
  assert.match(cleared!.text, /Profile cleared/u)
  assert.doesNotMatch(cleared!.text, /Example|learning/u)
  assert.equal(await store.snapshot(cleared!.version), undefined)
  assert.equal(await store.snapshot(), undefined)
})

test('only user-started model steps can change a point, with a visible before/after diff and preference update notice', async t => {
  const { store, root } = await fixture(t)
  const handlers = new Map<string, (...args: any[]) => any>()
  let tool: ToolDefinition | undefined
  const ctx = { tools: { register(item: ToolDefinition) { tool = item }, guard() {} },
    on: (event: string, fn: (...args: any[]) => any) => handlers.set(event, fn) } as unknown as Context
  const agent = { session: { id: 'a' } } as unknown as Agent
  await profileFeature(store, () => '').setup!(ctx, { agent, topicId: 'a', sourceId: 'source', sourceCwd: root, fresh: true })
  const step = { agent, signal: new AbortController().signal, toolStep: {} } as ToolRunContext
  const args = { action: 'note', subject: 'algebra', text: 'Linear equations', state: 'unsure' }
  const note = async (params: object, execution = step) => String(await tool!.execute(params, execution))
  await assert.rejects(note(args), /user-started/u)
  const event = handlers.get('session/event')!
  event(agent.session, { type: 'user/message', data: { source: { kind: 'user' } } })
  await assert.rejects(note(args, { agent, signal: step.signal } as ToolRunContext), /user-started/u)
  const added = await note(args)
  const id = /\[([0-9a-f]{8})\]/u.exec(added)?.[1]
  assert.ok(id)
  const rule = /learner explicitly said or demonstrated it, never because you explained it or found it in a vault/u
  assert.match(tool!.description, /knows needs a basis: the learner said it or showed it, never that you explained it/u)
  const read = await note({ action: 'read', subject: 'algebra' })
  assert.match(read, rule)
  await assert.rejects(note({ ...args, state: 'knows', id }), rule)
  const edit = { ...args, state: 'knows', id, basis: 'stated', version: /version: (\w+)/u.exec(read)?.[1] }
  await note({ ...args, text: 'Independent addition' })
  const revised = await note(edit)
  const view = tool!.presentResult!(edit, { isError: false, content: [{ type: 'text', text: revised }] })
  assert.ok(view?.card === 'diff')
  assert.match(view.diffs[0]!.oldText ?? '', /unsure/u)
  assert.match(view.diffs[0]!.newText ?? '', /knows/u)
  const manual = await store.read('algebra')
  await store.save({ ...manual, text: manual.text.replace('Linear equations', 'User correction') })
  await note({ ...args, text: 'Another point' })
  assert.match(await note({ ...edit, version: /Version: (\w+)/u.exec(revised)?.[1] }), /No change: .*\nCurrent: .*User correction/u)
  const refreshed = await note({ action: 'read', subject: 'algebra' })
  assert.match(refreshed, /User correction/u)
  assert.match(await note({ ...edit, version: /version: (\w+)/u.exec(refreshed)?.[1] }), /Before: .*User correction/u)
  const latest = await store.read('algebra')
  await store.save({ ...latest, text: editPoint(latest.text, pointsOf(latest.text)[0]!, null) })
  assert.match(await note(edit), /deleted or is missing/u)
  assert.ok(!(await store.read('algebra')).text.includes(id))
  event(agent.session, { type: 'turn/end' })
  await assert.rejects(note(args), /user-started/u)
  const submit = () => handlers.get('agent/pre-step')!(step, () => ({ kind: 'accept', messages: [{ source: { kind: 'user' } }] }))
  assert.equal((await submit()).messages.length, 1)
  await store.save({ ...await store.read('profile'), text: markdown('profile', 'profile', 'Beginner', 'learning') })
  const notice = (await submit()).messages[1]
  assert.match(notice.content[0].text, /Focus: learning/u)
  event(agent.session, { type: 'user/message', data: notice })
  assert.equal((await submit()).messages.length, 1)
})

test('subject titles become readable filenames, collisions get suffixes, and editing a point preserves metadata', async t => {
  const { store, open } = await fixture(t)
  await store.note({ subject: '概率论：条件概率', state: 'unsure', text: 'Bayes rule' })
  await store.note({ subject: '统计 / 抽样', state: 'prefers', text: 'Figures' })
  await store.note({ subject: '统计 : 抽样', state: 'knows', text: 'Random samples' })
  const [last, first, chinese] = await store.list()
  assert.equal(chinese?.name, '概率论：条件概率')
  assert.equal(first?.name, '统计 抽样')
  assert.equal(last?.name, '统计 抽样 (2)')
  assert.equal(last?.title, '统计 : 抽样')
  assert.equal(last?.count, 1)
  assert.ok(last.updatedAt > 0)
  const restored = open()
  const file = await restored.subject(last.id)
  assert.equal(file.name, last.name)
  assert.ok(file.text.includes(`  id: ${last.id}`))
  const [point] = pointsOf(file.text)
  const revised = editPoint(file.text, point!, { state: 'unsure', text: 'Sampling' })
  assert.equal(pointsOf(revised)[0]?.id, point!.id)
  assert.equal(pointsOf(revised)[0]?.state, 'unsure')
  const deleted = editPoint(revised, point!, null)
  assert.ok(deleted.includes(last.id))
  assert.equal(pointsOf(deleted).length, 0)
})

test('old and hand-written lines survive profile reads, additions and state transitions', async t => {
  const { store } = await fixture(t)
  await mkdir(store.dir)
  const raw = 'My own text  \r\n- [aaaabbbb] unsure: React (JS)\r\n\r\nOther prose  \r\n'
  await writeFile(join(store.dir, 'profile.md'), raw)
  const before = await store.subject('me')
  assert.equal(before.text, raw)
  assert.match((await store.snapshot())!.text, /My own text/u)
  assert.equal(await readFile(join(store.dir, 'profile.md'), 'utf8'), raw)
  await store.note({ subject: 'me', text: 'Ten years in embedded C', state: 'knows', basis: 'stated' })
  const main = await store.subject('me')
  assert.ok(main.text.startsWith(raw))
  assert.equal((await store.list()).length, 0)
  const [old, added] = pointsOf(main.text)
  assert.equal(old!.text, 'React (JS)')
  assert.equal(old!.date, undefined)
  assert.equal(added!.basis, 'stated')
  const changed = editPoint(main.text, old!, { state: 'knows', text: 'React' })
  assert.match(changed, /, stated; unsure\)\r\n\r\nOther prose  \r\n/u)
  const corrected = editPoint(changed, pointsOf(changed)[0]!, { state: 'knows', text: 'Hooks' })
  assert.equal(corrected, changed.replace('React', 'Hooks'))
  const almost = await store.save({ ...main, text: main.text + 'x'.repeat(PROFILE_BYTES - Buffer.byteLength(main.text) - 2) })
  await assert.rejects(store.note({ subject: 'me', text: 'Another fact', state: 'knows' }), /merge.*embedded C/u)
  assert.equal((await store.subject('me')).text, almost.text)
})

test('logged recalls include quoted text, authorize a revision after restore, and return after compaction', async t => {
  const { store, root } = await fixture(t)
  await store.note({ subject: 'Astronomy', text: 'Lunar parallax', state: 'unsure' })
  const handlers = new Map<string, (...args: any[]) => any>()
  let tool!: ToolDefinition
  const ctx = { tools: { guard() {}, register(item: ToolDefinition) { tool = item } },
    on: (event: string, fn: (...args: any[]) => any) => handlers.set(event, fn) } as unknown as Context
  const agent = { session: { id: 'one' } } as unknown as Agent
  const feature = profileFeature(store, () => '')
  const setup = () => feature.setup!(ctx, { topicId: 'one', sourceId: 'source', sourceCwd: root, fresh: false, agent })
  const exec = { agent, toolStep: {}, signal: new AbortController().signal } as ToolRunContext
  const event = (data: object) => handlers.get('session/event')!(agent.session, data)
  const submit = async (text = '> Lunar parallax\n\nWhat is this?') => {
    const user = { source: { kind: 'user' }, content: [{ type: 'text', text }] }
    const snapshot = { source: { kind: 'runtime-context', form: 'snapshot' } }
    return (await handlers.get('agent/pre-step')!(exec, () => ({ kind: 'enter', messages: [user, snapshot] }))).messages
  }
  await setup()
  assert.equal((await submit('Make soup')).length, 2)
  const [user, notice, snapshot] = await submit()
  assert.equal(notice.source.kind, 'citeciter-recall')
  assert.equal(snapshot.source.form, 'snapshot')
  assert.match(notice.content[0].text, /Astronomy.*Lunar parallax.*version/u)
  const logged = { type: 'user/message', seq: 8, data: notice }
  event(logged)
  assert.equal((await submit()).length, 2)
  feature.fold!.restored('one', [logged as never]); await setup()
  assert.equal((await submit()).length, 2)
  event({ type: 'user/message', seq: 20, data: { source: { kind: 'summary' } }, surfaceOp: { op: 'replace', startSeq: 7, endSeq: 9 } })
  assert.equal((await submit())[1].source.kind, 'citeciter-recall')
  event({ ...logged, seq: 21 }); event({ type: 'user/message', seq: 22, data: user })
  const { id, version } = notice.source.points[0]
  const edit = { action: 'note', subject: 'Astronomy', id, version, text: 'Can measure lunar parallax', state: 'knows', basis: 'demonstrated' }
  const revised = String(await tool.execute(edit, exec))
  assert.match(revised, /Before: .*Lunar parallax/u)
  const next = (await submit())[1]
  assert.match(next.content[0].text, /demonstrated; unsure/u)
  event({ ...logged, seq: 23, data: next })
  const remove = { action: 'remove', subject: 'Astronomy', id, version }
  assert.match(String(await tool.execute(remove, exec)), /No change/u)
  const result = String(await tool.execute({ ...remove, version: next.source.points[0].version }, exec))
  const card = tool.presentResult!(remove, { content: [{ type: 'text', text: result }], isError: false })
  assert.ok(card?.card === 'diff' && card.diffs[0]?.newText === '' && card.diffs[0].oldText?.includes('lunar parallax'))
  assert.equal(pointsOf((await store.read('Astronomy')).text).length, 0)
})

test('subject reads stay bounded and a filtered read authorizes an omitted row', () => {
  const reads = new PointReads()
  const rows = Array.from({ length: 120 }, (_, i) => `- [${i.toString(16).padStart(8, '0')}] knows: Concept ${i} (2025-12-12, stated)`)
  rows.push('- [facebead] unsure: Older struggle (2024-11-12, missed)')
  const raw = rows.join('\n')
  const result = reads.read('test', raw)
  assert.ok(Buffer.byteLength(result) <= 6000 && result.startsWith(rows.at(-1)!))
  assert.match(result, /more points not shown/u)
  assert.ok(!reads.matches('test', '00000000', rows[0]!))
  assert.ok(reads.read('test', raw, 'Concept 0').includes(rows[0]!))
  assert.ok(reads.matches('test', '00000000', rows[0]!))
})

test('main memory is limited to this Git project, user and feedback notes, excluding secrets, links and indexes', async t => {
  const { root } = await fixture(t)
  const repo = join(root, 'project'), nested = join(repo, 'subfolder'), home = join(root, 'fake-home')
  await mkdir(nested, { recursive: true })
  for (const dir of ['objects', 'refs']) await mkdir(join(repo, '.git', dir), { recursive: true })
  await writeFile(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  assert.equal(await memoryFolder(home, nested), undefined)
  const folder = join(home, 'memory', 'projects', projectSlug(repo))
  await mkdir(folder, { recursive: true })
  assert.equal(await memoryFolder(home, nested), folder)
  const raw = (type: string, body: string) => `---\nname: physics\nmetadata:\n  type: ${type}\n---\n${body}`
  assert.ok(parseMemory(raw('feedback', 'Requests examples')))
  for (const bad of ['project', 'reference', 'anything', 'user\n  type: reference']) assert.equal(parseMemory(raw(bad, 'no')), undefined)
  const outside = join(root, 'outside')
  await mkdir(outside)
  await writeFile(join(outside, 'note.md'), raw('user', 'outside'))
  await symlink(outside, join(folder, 'link'), 'junction')
  for (const [file, type, body] of [
    ['user', 'user', 'Engineering background'], ['feedback', 'feedback', 'Prefers examples'], ['x', 'project', 'private'],
    ['y', 'reference', 'private'], ['MEMORY', 'user', 'index'], ['bad', 'user', 'password: secret123'],
  ] as const) await writeFile(join(folder, `${file}.md`), raw(type, body))
  const memory = new MainMemory(home)
  try {
    const recalled = await memory.recall(folder, 'Physics', new Map(), 2048)
    assert.ok(recalled && Buffer.byteLength(recalled.text) <= 1024)
    assert.match(recalled.text, /Main agent notes/u)
    assert.match(recalled.text, /Engineering background/u)
    assert.match(recalled.text, /Prefers examples/u)
    assert.doesNotMatch(recalled.text, /private|secret|outside|index/u)
    assert.equal(await memory.recall(folder, 'Physics', new Map(recalled.versions.map(v => [v, 1])), 2048), undefined)
    assert.equal(await memory.recall(folder, 'Physics', new Map(), 12), undefined)
    await writeFile(join(folder, 'feedback.md'), raw('reference', 'Prefers examples'))
    assert.doesNotMatch((await memory.recall(folder, 'Physics', new Map(), 2048))?.text ?? '', /Prefers examples/u)
  } finally { await memory.close() }
})

test('manual edits never leak a stale indexed point and profile saves update the index', async t => {
  const { store } = await fixture(t)
  const reads = new PointReads()
  await store.note({ subject: 'Geography', state: 'unsure', text: 'Tundra' })
  assert.match((await store.recall('Tundra', reads))!.text, /Tundra/u)
  const file = await store.read('Geography')
  const updated = await store.save({ ...file, text: file.text.replace('Tundra', 'Prairie') })
  assert.equal(await store.recall('Tundra', reads), undefined)
  assert.match((await store.recall('Prairie', reads))!.text, /Prairie/u)
  await writeFile(join(store.dir, 'Geography.md'), updated.text.replace('Prairie', 'Savanna'))
  assert.equal(await store.recall('Prairie', reads), undefined)
  assert.match((await store.recall('Savanna', reads))!.text, /Savanna/u)
})

test('a new subject overlapping a bilingual title gets one suggestion, not an automatic merge', async t => {
  const { store } = await fixture(t)
  const reads = new PointReads()
  await store.note({ subject: '梯度下降 (Gradient descent)', state: 'unsure', text: '学习率' }, reads)
  const proposed = { subject: 'Gradient descent', state: 'knows', text: 'Step size' } as const
  assert.match(await store.note(proposed, reads), /No change: .*梯度下降/u)
  assert.equal((await store.list()).length, 1)
  assert.match(await store.note(proposed, reads), /After: .*Step size/u)
})
