import assert from 'node:assert/strict'
import test from 'node:test'
import { searchTopics } from '../lib/types/client/topic-search.js'

const topics = [
  { title: 'React 入门', citation: null },
  { title: 'React 快照', citation: { displayText: '读取 State 的时机' } },
  { title: 'State', citation: { displayText: 'React 更新' } },
]

test('search combines title and quote terms without changing history order', () => {
  assert.deepEqual(searchTopics(topics, '  STATE   react '), topics.slice(1))
  assert.deepEqual(searchTopics(topics, '时机\n快照'), [topics[1]])
  assert.deepEqual(searchTopics(topics, '入门 快照'), [])
  assert.deepEqual(searchTopics(topics, '   '), topics)
})
