import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dictionaries, type ReaderT } from '../src/client/reader/locale.ts'
import { deleteWords, explain, pagesLabel, planLine, tokenCount } from '../src/client/reader/paper/words.ts'
import type { PaperSet } from '../src/shared/paper.ts'

const translate = (lang: 'zh' | 'en') => ((key: string, params?: Record<string, unknown>) =>
  (dictionaries[lang] as Record<string, string>)[key]!.replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name]))) as unknown as ReaderT
const zh = translate('zh'), en = translate('en')
const base: PaperSet = { id: 'topic', topicId: 'topic', kind: 'notes', documentId: '00000000-0000-4000-a000-000000000001', revision: 'a'.repeat(64),
  createdAt: 0, pages: [12, 20], done: [], state: 'ready', notes: [], pairs: [] }

test('token counts read as people say them; the start card says in one sentence which model reads which pages, no estimate', () => {
  assert.equal(tokenCount(zh, 19_013), '1.9 万')
  assert.equal(tokenCount(zh, 60_000), '6 万')
  assert.equal(tokenCount(zh, 8_000), '8000')
  assert.equal(tokenCount(en, 19_013), '19,000')
  assert.equal(planLine(zh, 'DeepSeek Flash', '第 3–5 页'), '会用 DeepSeek Flash 读第 3–5 页。')
  assert.equal(planLine(zh, 'DeepSeek Flash', '第 3 页', 'src'), '会用 DeepSeek Flash 读第 3 页，对照「src」里的代码。')
  assert.equal(planLine(en, 'DeepSeek Flash', 'pages 3–5'), 'Uses DeepSeek Flash to read pages 3–5.')
  for (const lang of ['zh', 'en'] as const) for (const key of ['tokensNew', 'tokensRepeats', 'limitNotes', 'limitCode', 'runLimit'])
    assert.equal(key in dictionaries[lang], false, key)
})

test('removing a run keeps its conversation, also the first run of an old paper Topic', () => {
  assert.equal(zh(deleteWords(base), { n: 0, pages: '第 1 页' }), '删除第 1 页的这次标记？对话会留下，原文档不变。')
  const run = { ...base, notes: [{} as PaperSet['notes'][number]] }
  assert.equal(zh(deleteWords(run), { n: 1, pages: '第 1 页' }), '删除第 1 页的 1 条标记？对话会留下，原文档不变。')
  assert.equal(deleteWords({ ...run, kind: 'code' }), 'groupDeleteCodeEmpty')
})

test('groups name their pages, and picked passages list only the pages picked', () => {
  assert.equal(pagesLabel(zh, base), '第 12–20 页')
  assert.equal(pagesLabel(zh, { pages: [2, 7], selectedPages: [7, 2, 5, 6] }), '第 2、5–7 页')
  assert.equal(pagesLabel(en, { pages: [2, 7], selectedPages: [2, 5, 6, 7] }), 'pages 2, 5–7')
  assert.equal(pagesLabel(en, { pages: [4, 4], selectedPages: [4] }), 'page 4')
})

test('a run that stopped or found nothing says why and offers one next step', () => {
  const budget = explain(zh, { ...base, state: 'stopped', reason: 'budget', limit: 60_000, notes: [{} as PaperSet['notes'][number]] })
  assert.deepEqual(budget, { next: 'outcome_smaller', text: ['用到 6 万 token（不含缓存重读）还没完成，先停下了。', '已标出的都保留。'] })
  const files = explain(zh, { ...base, kind: 'code', state: 'failed', reason: 'files', folder: 'packages/reader/src' })
  assert.equal(files?.next, 'outcome_otherFolder')
  assert.deepEqual(files?.text, ['模型要看的文件都读不到，所以没有对上。', '搜索的文件夹：packages/reader/src'])
  const none = explain(en, { ...base, kind: 'code', searched: ['a.ts', 'b.py'] })
  assert.deepEqual(none, { next: 'outcome_otherFolder', text: ['No implementation of these pages was found.'], searched: ['a.ts', 'b.py'] })
  // The model found code and the check refused what it sent: never "no implementation", never "another folder".
  const refused = explain(zh, { ...base, kind: 'code', state: 'failed', reason: 'refused' })
  assert.equal(refused?.next, 'outcome_again'); assert.match(refused!.text[0]!, /没通过核对/u)
  assert.equal(explain(zh, base)?.next, 'outcome_otherRange')
  assert.equal(explain(zh, { ...base, notes: [{} as PaperSet['notes'][number]] }), undefined)
  assert.equal(explain(zh, { ...base, state: 'writing' }), undefined)
  // Most passages had no counterpart: the model's own sentence on the folder shows, with another folder as the next step.
  const remark = explain(zh, { ...base, kind: 'code', remark: '这个文件夹像是前端代码，不像论文的实现。', pairs: [{} as PaperSet['pairs'][number]] })
  assert.deepEqual(remark?.text, ['模型对这个文件夹的看法：这个文件夹像是前端代码，不像论文的实现。']); assert.equal(remark?.next, 'outcome_otherFolder')
})
