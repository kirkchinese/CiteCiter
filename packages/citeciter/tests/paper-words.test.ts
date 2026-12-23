import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dictionaries, type ReaderT } from '../src/client/reader/locale.ts'
import { explain, pagesLabel, tokenCount, tokenLine } from '../src/client/reader/paper/words.ts'
import type { PaperSet } from '../src/shared/paper.ts'

const translate = (lang: 'zh' | 'en') => ((key: string, params?: Record<string, unknown>) =>
  (dictionaries[lang] as Record<string, string>)[key]!.replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name]))) as unknown as ReaderT
const zh = translate('zh'), en = translate('en')
const base: PaperSet = { topicId: 'topic', kind: 'notes', documentId: '00000000-0000-4000-a000-000000000001', revision: 'a'.repeat(64),
  createdAt: 0, pages: [12, 20], done: [], state: 'ready', notes: [], pairs: [] }

test('token counts read as people say them and the panel names where a run stops', () => {
  assert.equal(tokenCount(zh, 19_013), '1.9 万')
  assert.equal(tokenCount(zh, 60_000), '6 万')
  assert.equal(tokenCount(zh, 8_000), '8000')
  assert.equal(tokenCount(en, 19_013), '19,000')
  assert.equal(tokenLine(zh, { tokens: 19_000, limit: 60_000 }, 'notes'), '预计约 1.9 万 token。用到 6 万还没完成会自动停下，已标出的保留。')
  assert.equal(tokenLine(en, { tokens: 19_000, limit: 60_000 }, 'notes'), 'About 19,000 tokens expected. Stops by itself at 60,000 and keeps the marks so far.')
})

test('groups name their pages, and picked passages list only the pages picked', () => {
  assert.equal(pagesLabel(zh, base), '第 12–20 页')
  assert.equal(pagesLabel(zh, { pages: [2, 7], selectedPages: [7, 2, 5, 6] }), '第 2、5–7 页')
  assert.equal(pagesLabel(en, { pages: [2, 7], selectedPages: [2, 5, 6, 7] }), 'pages 2, 5–7')
})

test('a run that stopped or found nothing says why and offers one next step', () => {
  const budget = explain(zh, { ...base, state: 'stopped', reason: 'budget', limit: 60_000, notes: [{} as PaperSet['notes'][number]] })
  assert.deepEqual(budget, { next: 'outcome_smaller', text: ['用到 6 万 token 还没完成，先停下了。', '已标出的都保留。'] })
  const files = explain(zh, { ...base, kind: 'code', state: 'failed', reason: 'files', folder: 'packages/reader/src' })
  assert.equal(files?.next, 'outcome_otherFolder')
  assert.deepEqual(files?.text, ['模型要看的文件都读不到，所以没有对上。', '搜索的文件夹：packages/reader/src'])
  const none = explain(en, { ...base, kind: 'code', searched: ['a.ts', 'b.py'] })
  assert.deepEqual(none, { next: 'outcome_otherFolder', text: ['No implementation of these pages was found.'], searched: ['a.ts', 'b.py'] })
  assert.equal(explain(zh, base)?.next, 'outcome_otherRange')
  assert.equal(explain(zh, { ...base, notes: [{} as PaperSet['notes'][number]] }), undefined)
  assert.equal(explain(zh, { ...base, state: 'writing' }), undefined)
})
