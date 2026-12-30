import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import { NoteLog } from '../src/host/notes/log.ts'
import { conversationText, fileTitle, markdown, type Note } from '../src/host/notes/markdown.ts'
import { noteOwner, NoteSaves } from '../src/host/notes/saves.ts'
import { destination, refusal, validPicture, writeNote } from '../src/host/notes/write.ts'
import { NOTE_BYTES, PICTURE_BYTES, validNotesFolder } from '../src/shared/notes.ts'

export function example(language: 'en' | 'zh'): Note {
  const zh = language === 'zh'
  const ask = zh ? '为什么不直接取消旧请求？' : 'Why not just cancel the old request?'
  return {
    language, date: '2026-12-24', topicId: 'session-drafts', truncated: false,
    title: zh ? '自动保存：别让旧响应盖掉新草稿' : 'Autosave: keep the newest draft',
    source: zh ? '排查草稿回退' : 'Debugging a draft that reverted',
    scenes: [{ id: 's1', endMs: 252000, spec: { title: zh ? '给每次保存编号' : 'Number every save' }, beats: [
      { id: 'b1', spec: { say: zh ? '每次请求先领一个号。[[id]]' : 'Give each request a number.[[id]]' } },
      { id: 'b2', spec: { say: zh ? '响应回来时，只接受编号等于 $n_{latest}$ 的结果。这样，即使旧请求最后才完成，也不会把新草稿改回去。' : 'When a response arrives, accept it only if its number matches $n_{latest}$. A slow response can no longer roll back a newer draft.',
        code: { file: 'f1', side: 'new', state: 'new', from: 37, to: 48, look: { side: 'new', from: 42, to: 42 }, note: zh ? '号码过期就丢掉' : 'Ignore stale responses' },
        then: { check: { ask, explain: zh ? '取消能省流量，但不能替代收到响应时的检查。' : 'Cancellation saves bandwidth. You still need the check when a response arrives.' } } } },
    ] }],
    paths: new Map([['f1', 'src/editor/autosave.ts']]),
    answers: new Map([['s1/b2', { answer: zh ? '可能来不及取消。' : 'It may be too late to cancel.', correct: true }]]),
    messages: [
      { role: 'user', text: zh ? '那重试的时候呢？' : 'What about retries?' },
      { role: 'assistant', text: [zh ? '重试也领新号。先检查草稿有没有变，再发请求。' : 'A retry gets a new number too. First check that the draft hasn’t changed.', '',
        '```ts', 'if (draft === currentDraft) save(draft, ++latestId)', '```', '', '```citer-next', 'What else?', '```'].join('\n') },
    ],
  }
}

test('lesson, question callout, actual code place and Q&A in both languages', () => {
  for (const language of ['zh', 'en'] as const) {
    const result = markdown(example(language), new Map([['s1', 'attachments/end.png']]))
    assert.equal(result.omitted, false)
    assert.match(result.text, /^## 1\. /mu)
    assert.match(result.text, /\]\(attachments\/end.png\)/u)
    assert.match(result.text, /\$n_\{latest\}\$/u)
    assert.match(result.text, /- `src\/editor\/autosave.ts:42`/u)
    assert.match(result.text, /> \[!question\]/u)
    assert.ok(result.text.includes(language === 'zh' ? '你的回答：可能来不及取消。  \n> **✓ 对**' : 'Your answer: It may be too late to cancel.  \n> **✓ Correct**'))
    assert.ok(result.text.includes(language === 'zh' ? '## 问答' : '## Q&A'))
    assert.doesNotMatch(result.text, /citer-next|What else|\[\[id\]\]/u)
    assert.ok(result.text.endsWith('```\n'))
  }
  const note = example('en'), scene = note.scenes[0]!
  const code = markdown({ ...note, scenes: [
    { ...scene, id: 'intro', spec: { title: 'Overview', code: { kind: 'overview' } } },
    { ...scene, spec: { title: 'Autosave', code: { kind: 'change', n: 1 } } },
    { ...scene, id: 'effects', spec: { title: 'Effects', code: { kind: 'effect' } } },
  ] }, new Map())
  assert.deepEqual(code.text.match(/^## .+$/gmu), ['## Overview', '## 1. Autosave', '## Effects', '## Q&A'])
})

test('export distinguishes before and after at the same line, and uses the focused side for ranges', () => {
  const shot = { file: 'f1', side: 'new', from: 8, to: 8, state: 'diff' } as const
  for (const language of ['zh', 'en'] as const) {
    const note = example(language)
    const { text } = markdown({ ...note, scenes: [{ ...note.scenes[0]!, beats: [
      { id: 'a', spec: { code: { ...shot, side: 'old' } } },
      { id: 'b', spec: { code: shot } },
      { id: 'c', spec: { code: { ...shot, look: { side: 'old', from: 36, to: 40 } } } },
    ] }] }, new Map())
    const suffix = language === 'zh' ? '（改前）' : ' (before)'
    assert.deepEqual(text.match(/^- `src\/editor\/autosave.ts:.*`$/gmu),
      [`- \`src/editor/autosave.ts:8${suffix}\``, '- `src/editor/autosave.ts:8`', `- \`src/editor/autosave.ts:36–40${suffix}\``])
  }
})

test('conversation without a lecture quotes metadata and contains Markdown headings, interrupted fences and HTML', () => {
  const { text } = markdown({ ...example('en'), topicId: 'abc"\n---', scenes: [], messages: [
    { role: 'user', text: 'What happened?' },
    { role: 'assistant', text: '# Answer\n## Example\nA\n===\n<script>alert(1)</script>\n[see here](dsh-resource://citeciter/file)\n~~~~ts\n# code\n~~~' },
    { role: 'user', text: 'Next?' },
    { role: 'assistant', text: 'Text\n```citer-next\ninterrupted' },
  ] }, new Map())
  assert.match(text, /topic: "abc\\"\\n---"/u)
  assert.match(text, /#### Answer\n##### Example/u)
  assert.match(text, /~~~~ts\n# code\n~~~\n~~~~\n\n### Me: Next\?/u)
  assert.doesNotMatch(text, /dsh-resource|<script|===|interrupted|attachments/iu)
  assert.ok(text.includes('see here'))
})

test('citations stay readable and examples inside larger fences are not stripped', () => {
  const text = conversationText({ role: 'assistant', text: 'Proof [cite:Cabcdefghijklmnop]\n````md\n```citer-next\n```\n````',
    citations: new Map([['Cabcdefghijklmnop', 'Graph theory · p. 18']]) })
  assert.equal(text, 'Proof Graph theory · p. 18\n````md\n```citer-next\n```\n````')
  const exported = markdown({ ...example('en'), scenes: [], messages: [
    { role: 'user', text: '> [cite:Cabcdefghijklmnop] doc="D12345678" · PDF 3 · A textbook\n> A short passage.\n\nIs that right?' },
    { role: 'assistant', text: 'Yes.' },
  ] }, new Map())
  assert.ok(exported.text.includes('> **A textbook · PDF 3**  \n> A short passage.\n\nIs that right?\n\n#### Answer\n\nYes.'))
})

test('limits keep whole Markdown blocks and say what was left out', () => {
  const result = markdown({ ...example('zh'), messages: [{ role: 'assistant', text: '```ts\n' + '字'.repeat(NOTE_BYTES / 2) }] }, new Map())
  assert.equal(result.omitted, true)
  assert.ok(Buffer.byteLength(result.text) <= NOTE_BYTES)
  assert.match(result.text, /1 张板书未能导出/u)
  assert.match(result.text, /笔记超过 2 MB，后面的部分没有收录；完整内容在 Citer 的 Topic「.+」里。/u)
  assert.doesNotMatch(result.text, /```/u)
})

test('file names are portable and notes folders cannot target hidden data, devices or traversal', () => {
  assert.equal(fileTitle('NUL.txt'), '_NUL.txt')
  assert.equal(fileTitle('  a/?:"#^[]|<>*\\\n b...'), 'a b')
  assert.equal(fileTitle('..'), 'Citer')
  assert.equal(fileTitle('x'.repeat(101)).length, 80)
  assert.ok(Buffer.byteLength(fileTitle('📚'.repeat(1000))) <= 224)
  for (const path of ['', '..', '.', '.obsidian', 'foo/', 'a//b', 'foo/../bar', '/abs', 'a\\..', 'D:\\test', 'aux', 'CON.txt', 'COM¹.md', 'Lpt4', 'a.', 'a ', 'a:foo', 'PROGRA~1', 'a\0b']) {
    assert.equal(validNotesFolder(path), false, path)
  }
  assert.equal(validNotesFolder('阅读/Citer notes'), true)
})

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64')
const onePicture = new Map([['s1', pixel]])

async function fixture(t: TestContext) {
  const base = fileURLToPath(new URL('../../../.work/notes/vault', import.meta.url))
  await mkdir(base, { recursive: true })
  const testRoot = await mkdtemp(join(base, 'test-'))
  t.after(async () => {
    assert.equal(dirname(testRoot), base)
    await rm(testRoot, { recursive: true, force: true })
  })
  const vault = join(testRoot, 'vault'), home = join(testRoot, 'home'), outside = join(testRoot, 'outside')
  await Promise.all([vault, home, outside].map(dir => mkdir(dir)))
  const target = { vault, home, profileDir: join(home, 'citer', 'profile'), folder: '学习/Citer' }
  const root = await destination(target)
  assert.equal(typeof root, 'string')
  const ctrl = new AbortController()
  const save = (note = example('zh'), pictures = onePicture) => writeNote(target, root as string, note, '0231', pictures, ctrl.signal)
  return { target, outside, ctrl, save, dir: join(vault, target.folder) }
}

test('simultaneous saves exclusively create unique notes and pictures and never edit existing data', async t => {
  const { save, dir } = await fixture(t)
  const results = await Promise.all([save(), save()])
  const paths = results.map(value => { assert.ok('path' in value); return value.path }).sort()
  assert.equal(paths[0], join(dir, `2026-12-24 ${example('zh').title} 2.md`))
  assert.equal(paths[1], join(dir, `2026-12-24 ${example('zh').title}.md`))
  const notes = await Promise.all(paths.map(path => readFile(path, 'utf8')))
  assert.ok(notes.some(text => text.includes('attachments/20261224-0231-1.png')))
  assert.ok(notes.some(text => text.includes('attachments/20261224-0231-1%202.png')))
  assert.deepEqual(await readFile(join(dir, 'attachments', '20261224-0231-1.png')), pixel)
})

test('abort between picture and note rolls back only this save', async t => {
  const { save, ctrl, dir } = await fixture(t)
  const attachments = join(dir, 'attachments')
  await mkdir(attachments, { recursive: true })
  const first = join(attachments, '20261224-0231-1.png')
  await writeFile(first, 'other note')
  const check = ctrl.signal.throwIfAborted.bind(ctrl.signal)
  ctrl.signal.throwIfAborted = () => {
    if (existsSync(join(attachments, '20261224-0231-1 2.png'))) ctrl.abort()
    check()
  }
  assert.deepEqual(await save(), { refused: 'expired' })
  assert.deepEqual(await readdir(dir), ['attachments'])
  assert.deepEqual(await readdir(attachments), ['20261224-0231-1.png'])
  assert.equal(await readFile(first, 'utf8'), 'other note')
})

test('a junction in a vault component or attachments cannot redirect writes', async t => {
  const { target, outside, save } = await fixture(t)
  await symlink(outside, join(target.vault, '学习'), 'junction')
  assert.deepEqual(await save(), { refused: 'folder' })
  target.folder = 'safe'
  await mkdir(join(target.vault, target.folder))
  await symlink(outside, join(target.vault, target.folder, 'attachments'), 'junction')
  assert.deepEqual(await save(), { refused: 'folder' })
  assert.deepEqual(await readdir(outside), [])
  assert.deepEqual(await destination({ ...target, vault: target.home }), { refused: 'vault' })
  assert.deepEqual(await destination({ ...target, vault: join(target.vault, 'missing') }), { refused: 'vault' })
  assert.deepEqual(refusal({ code: 'ENOSPC' }), { refused: 'full' })
})

test('oversized, malformed and excess images are omitted safely', async t => {
  const { save, dir } = await fixture(t)
  assert.equal(validPicture(Buffer.from('not an image')), false)
  assert.equal(validPicture(Buffer.concat([pixel, Buffer.alloc(PICTURE_BYTES)])), false)
  for (const [offset, dimension] of [[16, 1921], [20, 1081], [16, 0]] as const) {
    const large = Buffer.from(pixel)
    large.writeUInt32BE(dimension, offset)
    assert.equal(validPicture(large), false)
  }
  const note = example('en')
  const scenes = Array.from({ length: 42 }, (_, index) => ({ ...note.scenes[0]!, id: String(index) }))
  const result = await save({ ...note, scenes }, new Map(scenes.map(({ id }) => [id, pixel])))
  assert.ok('path' in result && result.omitted)
  assert.match(await readFile(result.path, 'utf8'), /Board images not exported: 2/u)
  assert.equal((await readdir(join(dir, 'attachments'))).length, 40)
})

test('only human messages and final answers survive the log fold; the latest pending board answer wins', async () => {
  const log = new NoteLog(), note = example('en')
  const user = (kind: string, text: string) => ({ type: 'user/message', data: { source: { kind }, content: [{ type: 'text', text }] } }) as unknown as SessionEvent
  const assistant = (call: boolean) => ({ type: 'assistant/message', data: { message: { id: 'reply', content: [
    { type: 'reasoning', text: 'private' }, { type: 'text', text: call ? 'plan' : 'final' }, ...(call ? [{ type: 'tool-call' }] : []),
  ] } } }) as unknown as SessionEvent
  const answer = '- [0123456789abcdef] Why not just cancel the old request? → '
  log.restored(note.topicId, [user('user', 'Question?'), user('citeciter-evidence', 'secret'), assistant(true),
    user('citeciter-answers', answer + 'first (correct)')])
  log.appended(note.topicId, assistant(false))
  const fields = await log.read(note.topicId, note.scenes, answer + 'second (incorrect)', 'en', async () => [], new AbortController().signal)
  assert.deepEqual(fields.messages.map(entry => entry.text), ['Question?', 'final'])
  assert.deepEqual(fields.answers.get('s1/b2'), { answer: 'second', correct: false })
  assert.match(markdown({ ...note, ...fields }, new Map()).text, /Your answer: second  \n> \*\*✗ Incorrect\*\*/u)
  log.released(note.topicId)
  await assert.rejects(log.read(note.topicId, note.scenes, '', 'en', async () => [], new AbortController().signal))
})

test('an unexpected snapshot failure logs its cause without exposing note text', async t => {
  const { target, ctrl } = await fixture(t)
  const warnings: string[] = []
  let message = 'Topic is no longer resident'
  const service = new NoteSaves({ target: () => target, snapshot: async () => { throw new Error(message) },
    assets: () => target.home, exists: () => true, warn: value => warnings.push(value) })
  const peer = { id: 'owner', signal: ctrl.signal } as PeerScope
  for (const error of ['Topic is no longer resident', 'SECRET note content']) {
    message = error
    assert.deepEqual(await service.begin(peer, { topicId: 'session-1', language: 'en', offset: 0 }, ctrl.signal), { refused: 'failed' })
  }
  assert.equal(warnings.length, 2)
  assert.match(warnings[0]!, /session-1: Topic is no longer resident/u)
  assert.doesNotMatch(warnings[1]!, /SECRET/u)
  await service.close()
})

test('owner and connection scoping, disabled setting, local dates, previous receipt, disconnect and replay', async t => {
  const { target, ctrl, dir } = await fixture(t)
  const signal = ctrl.signal
  const peer = { principal: { kind: 'owner' }, id: 'window', signal } as PeerScope
  const other = { ...peer, id: 'other' as PeerScope['id'] }
  assert.throws(() => noteOwner(undefined, signal))
  assert.throws(() => noteOwner({ ...peer, principal: { kind: 'guest' } } as unknown as PeerScope, signal))
  assert.equal(noteOwner(peer, signal), peer)
  const note = example('en'), input = { topicId: note.topicId, language: note.language, offset: -720 }
  let enabled = false, empty = false, starts = 0
  const service = new NoteSaves({ target: () => enabled ? { ...target } : undefined,
    snapshot: async (_input, date) => { starts++; return empty ? { ...note, date, scenes: [], messages: [] } : { ...note, date } },
    assets: () => join(target.home, 'assets'), exists: () => true, warn: assert.fail,
  })
  assert.deepEqual(await service.begin(peer, input, signal), { refused: 'disabled' })
  assert.equal(starts, 0)
  enabled = true
  empty = true
  assert.deepEqual(await service.begin(peer, input, signal), { refused: 'empty' })
  empty = false
  const begin = async () => {
    const started = await service.begin(peer, input, signal)
    assert.ok('saveId' in started)
    return started
  }
  const { saveId } = await begin()
  const picture = { saveId, scene: 's1', png: pixel.toString('base64') }
  assert.deepEqual(service.picture(other, picture), { refused: 'expired' })
  assert.deepEqual(await service.finish(other, { saveId }, signal), { refused: 'expired' })
  assert.deepEqual(service.picture(peer, picture), {})
  assert.equal(existsSync(dir), false)
  const saved = await service.finish(peer, { saveId }, signal)
  assert.ok('path' in saved && !saved.omitted)
  assert.deepEqual(await service.finish(peer, { saveId }, signal), { refused: 'expired' })
  const again = await begin()
  assert.equal(again.earlier, new Date(Date.now() + 720 * 60000).toISOString().slice(0, 10))
  enabled = false
  assert.deepEqual(await service.finish(peer, again, signal), { refused: 'disabled' })
  enabled = true
  const final = await begin()
  ctrl.abort()
  assert.deepEqual(await service.finish(peer, final, signal), { refused: 'expired' })
  assert.equal((await readdir(dir)).filter(name => name.endsWith('.md')).length, 1)
  await service.close()
})
