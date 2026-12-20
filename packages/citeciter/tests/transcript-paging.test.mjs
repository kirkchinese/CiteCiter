import assert from 'node:assert/strict'
import test from 'node:test'
import { transcriptRows } from '../lib/types/client/components/transcript-rows.js'

const history = count => Array.from({ length: count }, (_, id) => ({ role: 'assistant', id: String(id), text: 'answer' }))

test('only the latest visible page creates elements; reveal and stream never evict existing rows', () => {
  let renders = 0
  const project = transcriptRows(message => ({ message, revision: ++renders }))
  const messages = history(10_000)
  const initial = project.page(messages, false)
  assert.equal(renders, 60)
  assert.equal(initial.hidden, 9940)
  const more = project.page(messages, false, initial.earlier)
  assert.equal(renders, 120)
  assert.equal(more.rows[60], initial.rows[0])
  const live = { role: 'assistant', id: 'live', text: 'draft' }
  const next = project.page([{ ...live, id: 'older' }, ...messages, live], false, more.first)
  assert.equal(next.rows.length, 121)
  assert.equal(next.rows[0], more.rows[0])
  assert.equal(renders, 121)
  const reopened = transcriptRows(message => message).page(messages, false, next.first)
  assert.equal(reopened.rows[0], more.rows[0].message)
  assert.equal(project.page(messages, false, null).rows.length, 10_000)
  assert.equal(project.page(messages.slice(0, 26), false).rows.length, 26)
})

test('pages count grouped visible rows and keep children across the boundary', () => {
  const project = transcriptRows((message, children) => ({ message, children }))
  const parent = { role: 'tool', id: 'parent' }
  const child = { role: 'tool', id: 'child', parentCallId: parent.id }
  const messages = [child, { role: 'user', id: 'early' }, parent, ...history(59),
    { role: 'context', id: 'context' }, { role: 'assistant', id: 'empty', text: ' ' }]
  const initial = project.page(messages, false)
  assert.equal(initial.hidden, 1)
  assert.equal(initial.earlier, null)
  assert.deepEqual(initial.rows[0], { message: parent, children: [child] })
  const expanded = project.page(messages, true, initial.first)
  assert.equal(expanded.rows.length, 61)
  assert.equal(expanded.rows[0], initial.rows[0])
  assert.equal(project.page(messages, false, initial.earlier).rows[1], initial.rows[0])
})
