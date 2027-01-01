import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { dictionaries } from '../../src/client/tools/locale.ts'
import { pageList, rowModel, TOOL_ROWS, type CallFacts, type RowText } from '../../src/client/tools/model.ts'
import { paperUpdateSchema } from '../../src/shared/paper.ts'
import { readerCitationsMetaSchema, readerOpenMetaSchema } from '../../src/shared/reader.ts'

const revision = 'a'.repeat(64)
const documentId = '00000000-0000-4000-a000-000000000001'
const link = { citationId: 'C0123456789abcdef', hash: 'c'.repeat(64) }
const anchor = (page: number) => ({ documentId, revision, rendition: 'b'.repeat(64), projectionId: 'p1', parts: [{ kind: 'page', page, boxes: [] }] })

/** The sentence as the row shows it, in both languages. */
function say(text: RowText | undefined, lang: 'zh' | 'en' = 'zh'): string {
  if (!text) return ''
  const words = dictionaries[lang] as Record<string, string>
  const fill = (template: string, params: Record<string, unknown>) => template.replace(/\{(\w+)\}/gu, (_, name: string) => String(params[name]))
  const params: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(text.params ?? {})) {
    params[name] = typeof value === 'object' ? fill(words[value.pages.length > 1 ? 'pages' : 'page']!, { pages: pageList(value.pages, words.pageJoin!) }) : value
  }
  return fill(words[text.key]!, params)
}

const result = (name: string, args: unknown, body: unknown, meta?: unknown, extra: Partial<CallFacts> = {}): CallFacts =>
  ({ name, phase: 'result', argsRaw: JSON.stringify(args), text: typeof body === 'string' ? body : JSON.stringify(body), meta, ...extra })

test('every tool the registration claims has a row, and lectures keep their card', () => {
  const source = readFileSync(new URL('../../src/client/index.tsx', import.meta.url), 'utf8')
  const claimed: string[] = /'((?:[a-z_]+ )+[a-z_]+)'\.split/u.exec(source)?.[1]?.split(' ') ?? []
  assert(!claimed.includes('board_lecture') && !claimed.includes('code_lecture'))
  assert.deepEqual(claimed, [...TOOL_ROWS])
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort())
})

test('reading says which pages, from the result once it is there, and links to the first cited spot', () => {
  const running = rowModel({ name: 'citer_read', phase: 'start', argsRaw: '{"doc":"D1a2b3c4d","target":{"first":3,"last":5}}' })!
  assert.deepEqual([running.state, say(running.title), say(running.title, 'en')], ['running', '正在读第 3–5 页…', 'Reading pages 3–5…'])
  assert.equal(running.place, undefined)
  const done = rowModel(result('citer_read', { doc: 'D1a2b3c4d', target: { first: 3, last: 5 } },
    { items: [{ at: 3, cite: 'C1', text: 'x' }, { at: 4, cite: 'C2', text: 'y' }], next: 'u' },
    readerCitationsMetaSchema.parse({ kind: 'reader-citations', links: [link], place: { title: 'Survey.pdf', anchor: anchor(3) } })))!
  assert.deepEqual([done.state, say(done.title), done.action], ['ok', '读第 3–4 页', 'actionShow'])
  assert.deepEqual(done.place, { kind: 'document', documentId, revision, anchor: anchor(3), title: 'Survey.pdf' })
  // Rows of Topics written before the link existed show the sentence without one.
  assert.equal(rowModel(result('citer_read', { doc: 'D', target: { first: 1 } }, { items: [{ at: 1 }] }, { kind: 'reader-citations', links: [] }))!.place, undefined)
  assert.equal(say(rowModel(result('citer_read', { doc: 'D', target: { first: 2 } }, { items: [{ at: 2 }, { at: 7 }] }))!.title), '读第 2、7 页')
  assert.equal(say(rowModel(result('citer_read', { doc: 'D', cursor: 'c' }, { items: [{ at: 'u1' }] }))!.title), '接着往下读')
})

test('search, outline and pictures name what was looked for and what came back', () => {
  const found = rowModel(result('citer_find', { doc: 'D', query: 'KV 缓存' }, { items: [{}, {}, {}, {}] }))!
  assert.equal(say(found.title), '在文中找「KV 缓存」，4 处')
  assert.equal(say(found.title, 'en'), 'Searched the text for “KV 缓存”: 4 found')
  assert.equal(say(rowModel(result('citer_find', { doc: 'D', query: 'x' }, { items: [{}], next: 'n' }))!.title), '在文中找「x」，至少 1 处')
  assert.equal(say(rowModel(result('citer_find', { doc: 'D', query: 'x' }, { items: [] }))!.title), '在文中找「x」，没找到')
  assert.equal(say(rowModel(result('citer_outline', { doc: 'D' }, { title: 'T', units: [1], items: [{}, {}] }))!.title), '看了目录，2 条')
  assert.equal(say(rowModel(result('citer_image', { doc: 'D', page: 2 }, { page: 2, cite: 'C', box: [0, 0, 1, 1] }, undefined, { images: 1 }))!.title), '看第 2 页的图')
  assert.equal(say(rowModel(result('citer_image', { doc: 'D' }, { page: 2, cite: 'C', box: [0, 0, 1, 1] }))!.title), '看第 2 页的图')
  assert.equal(say(rowModel({ name: 'citer_find', phase: 'preparing' })!.title), '正在文中找…')
})

test('marks and comparisons count what was accepted and go to the page of the marks', () => {
  const note = { id: 'n', kind: 'method', title: 't', text: 'x', weight: 1, place: { anchor: anchor(2), certainty: 'text' } }
  const run = { id: '00000000-0000-4000-a000-0000000000aa', kind: 'notes', documentId, revision }
  const marked = rowModel(result('paper_note', { page: 2, notes: [] }, { page: 2, accepted: 4, refused: [], retry: false },
    paperUpdateSchema.parse({ kind: 'paper-update', page: 2, notes: [note, note, note, note], pairs: [], run })))!
  assert.deepEqual([say(marked.title), say(marked.title, 'en'), marked.action], ['第 2 页标了 4 处重点', 'Marked 4 key points on page 2', 'actionMarks'])
  assert.deepEqual(marked.place?.kind === 'document' && marked.place.anchor?.parts[0], anchor(2).parts[0])
  assert.equal(say(rowModel(result('paper_note', { page: 6, none: true }, { page: 6, accepted: 0, refused: [] }, { kind: 'paper-update', page: 6, notes: [], pairs: [] }))!.title), '第 6 页没有要标的')
  const { kind: _kind, weight: _weight, ...base } = note
  const pair = (path: string) => ({ ...base, verdict: 'same', page: 1, parts: [], code: [{ path, lang: 'py', rows: [{ kind: 'context', text: 'x' }], marks: [] }] })
  const paired = rowModel(result('paper_code', { page: 1 }, { page: 1, accepted: 3 },
    paperUpdateSchema.parse({ kind: 'paper-update', page: 1, notes: [], pairs: [pair('a.py'), pair('b.py'), pair('a.py')] })))!
  assert.deepEqual([say(paired.title), paired.action, paired.place?.kind === 'document' && paired.place.code], ['第 1 页对出 3 处，涉及 2 个文件', 'actionPairs', true])
  assert.equal(say(rowModel(result('paper_code', { page: 30 }, { page: 30, accepted: 0, refused: [{ index: 0, reason: 'r' }] }, null))!.title), '第 30 页的对照没通过核对')
  assert.equal(say(rowModel(result('paper_page', { page: 3 }, { page: 3, lines: [] }, null, { images: 1 }))!.title), '读第 3 页')
  const ordinary = rowModel(result('paper_page', { page: 3, doc: 'D1a2b3c4d' }, { page: 3, lines: [] }, { kind: 'paper-read', page: 3, documentId, revision, run }))!
  assert.deepEqual([say(ordinary.title), ordinary.place], ['读第 3 页', { kind: 'document', documentId, revision, page: 3 }])
  assert.equal(say(rowModel({ name: 'paper_page', phase: 'start', argsRaw: '{"page":3}' })!.title), '正在读第 3 页…')
})

test('a failed call says what happened in words, never the code, and a stopped one says it stopped', () => {
  const spent = rowModel(result('citer_read', { doc: 'D', target: { first: 9 } }, { error: 'BUDGET_EXHAUSTED' }))!
  assert.deepEqual([spent.state, say(spent.title), say(spent.failure), spent.place], ['error', '读第 9 页', '这一轮能读的已用完', undefined])
  assert.equal(say(rowModel(result('citer_read', { doc: 'x.pdf' }, { error: 'DENIED', hint: 'Use doc="D1"' }))!.failure), '这部分不在能读的范围内')
  assert.equal(say(rowModel(result('citer_read', { doc: 'D', target: { first: 10 } }, { error: 'BUDGET_EXHAUSTED', read: '1–6, 9', hint: 'h' }))!.failure), '这一轮能读的已用完，读到了第 1–6、9 页')
  assert.equal(say(rowModel(result('paper_page', { page: 99 }, { error: 'DENIED: only pages 1, 2 are authorized.' }))!.failure), '这部分不在能读的范围内')
  assert.equal(say(rowModel(result('paper_page', { page: 4 }, { error: 'NO_PAGE' }))!.failure), '没找到这一页')
  assert.equal(say(rowModel(result('citer_read', { doc: 'D' }, 'Unavailable while marking or comparing a paper.'))!.failure), '标重点时不能用')
  const off = rowModel(result('citer_profile', { action: 'note', subject: 'me', text: 't', state: 'knows' }, 'Error: The user disabled profile updates. Reading is allowed.', undefined, { isError: true }))!
  assert.deepEqual([say(off.title), say(off.failure)], ['记一条到我的档案', '档案更新已关闭'])
  const other = rowModel(result('board_inspect', { at: ['end'] }, 'Error: the board is not available right now', undefined, { isError: true, errorCode: 'TOOL_ERROR' }))!
  assert.deepEqual([other.state, say(other.title), say(other.failure)], ['error', '检查黑板', '没有成功'])
  const stopped = rowModel(result('paper_page', { page: 3 }, 'Error: tool call aborted', undefined, { isError: true, errorCode: 'interrupted' }))!
  assert.deepEqual([stopped.state, say(stopped.title), stopped.failure], ['stopped', '读第 3 页', undefined])
  for (const text of Object.values(dictionaries.zh).concat(Object.values(dictionaries.en))) assert.doesNotMatch(text, /[A-Z]{3,}_[A-Z]/u)
})

test('looking back at the main conversation links to the nearest message it read', () => {
  const text = 'Source conversation, seq 100-140 of 0-300 (compact).\n\n### #104 user\nq\n\n### #118 assistant\na\n\n### #131 user\nb'
  const around = rowModel(result('read_source_session', { aroundSeq: 120 }, text))!
  assert.deepEqual([say(around.title), around.place, around.action], ['回看主对话第 120 条附近', { kind: 'source', seq: 118 }, 'actionSource'])
  assert.deepEqual(rowModel(result('read_source_session', {}, text))!.place, { kind: 'source', seq: 131 })
  assert.equal(say(rowModel(result('read_source_session', { fromSeq: 280, throughSeq: 300 }, 'nothing'))!.title), '回看主对话第 280–300 条')
  assert.equal(rowModel(result('read_source_session', { fromSeq: 280, throughSeq: 300 }, 'nothing'))!.place, undefined)
})

test('profile, board and workspace rows say what was done', () => {
  assert.equal(say(rowModel(result('citer_profile', { action: 'note', subject: 'me', text: 't', state: 'knows' }, 'profile.md\nAfter: - x'))!.title), '记了一条到我的档案')
  assert.equal(say(rowModel(result('citer_profile', { action: 'note', subject: '条件概率', text: 't', state: 'unsure' }, '条件概率.md'))!.title), '在档案「条件概率」下记了一条')
  assert.equal(say(rowModel(result('board_inspect', { at: ['end'], images: true }, 'Scene', undefined, { images: 2 }))!.title), '检查了黑板，截了 2 张图')
  assert.equal(say(rowModel(result('workspace_changes', { paths: ['a', 'b'] }, 'diff'))!.title), '看了 2 个文件的改动')
})

test('citer_open follows its result contract: title, pages and a link that opens the document', () => {
  const meta = readerOpenMetaSchema.parse({ kind: 'reader-open', link, doc: 'D1a2b3c4d', documentId, revision, title: '系统综述', format: 'pdf' })
  const opened = rowModel(result('citer_open', { file: 'survey.pdf' }, { doc: 'D1a2b3c4d', title: '系统综述', pages: 16, outline: [], next: 'n' }, meta))!
  assert.deepEqual([say(opened.title), say(opened.title, 'en'), opened.action], ['打开《系统综述》，16 页', 'Opened “系统综述”, 16 pages', 'actionOpen'])
  assert.deepEqual(opened.place, { kind: 'open', meta })
  const turn = readerOpenMetaSchema.parse({ kind: 'reader-open', documentId, revision, title: '系统综述', format: 'pdf', page: 7, anchor: anchor(7) })
  const turned = rowModel(result('citer_open', { doc: 'D1a2b3c4d', page: 7 }, { doc: 'D1a2b3c4d', title: '系统综述', pages: 16 }, turn))!
  assert.deepEqual([say(turned.title), turned.place], ['翻到第 7 页', { kind: 'open', meta: turn }])
  assert.equal(say(rowModel(result('citer_open', { query: '综述' }, { matches: [{ title: 'a' }, { title: 'b' }], next: 'n' }, { kind: 'reader-found', count: 2 }))!.title), '找到 2 份文档，还没打开')
  assert.equal(say(rowModel(result('citer_open', { query: 'x' }, { error: 'NOT_FOUND', message: 'No file or title matches.' }))!.failure), '没找到这个文件')
})

test('unexpected data never throws: the row falls back to the generic one', () => {
  assert.equal(rowModel({ name: 'citer_read', phase: 'result', argsRaw: '{"doc":', text: '{}' }), undefined)
  assert.equal(rowModel({ name: 'some_tool', phase: 'result', argsRaw: '{}', text: '' }), undefined)
  assert.equal(rowModel(result('paper_note', { page: 'two' }, 'x', 7)), undefined)
  assert.equal(rowModel(result('citer_find', { query: 3 }, { items: 'many' })), undefined)
  const garbage = rowModel(result('citer_read', { doc: 'D', target: { first: 1 } }, { items: [null, 5, { at: -1 }] }, { place: { anchor: { documentId: 1 } } }))!
  assert.deepEqual([say(garbage.title), garbage.place], ['读第 1 页', undefined])
  assert.equal(rowModel(result('citer_open', {}, {}, { kind: 'reader-open', documentId: 5 })), undefined)
  assert.equal(pageList([1, 2, 3, 5, 8, 9], '、'), '1–3、5、8–9')
})
