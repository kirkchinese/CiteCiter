import assert from 'node:assert/strict'
import { test } from 'node:test'
import { topicLinks } from '../../src/client/reader/client.ts'
import { fresh, takeHint } from '../../src/client/reader/hint.ts'
import type { ReaderHint } from '../../src/client/reader/index.tsx'
import { linkedTopic, linksRun } from '../../src/client/reader/topic-choice.ts'
import { openable } from '../../src/client/session-open.ts'
import type { TopicSummary } from '../../src/shared/protocol.ts'

const row = (topicId: string, extra: Partial<TopicSummary> = {}): TopicSummary => ({ topicId, sourceId: 's', title: topicId,
  titleSource: 'user', archived: false, createdAt: 0, updatedAt: 1, running: false, attention: false, ...extra }) as TopicSummary

test('a deleted or archived Topic gives way to the Host\'s choice and says why; a restored one is used again', () => {
  const rows = [row('live'), row('shelved', { archived: true }), row('going', { deletionPending: true }), row('change', { code: {} as TopicSummary['code'] })]
  assert.deepEqual(linkedTopic(rows, true, 'live', false), { link: 'live' })
  assert.deepEqual(linkedTopic(rows, true, 'shelved', false), { link: undefined, loss: 'archived' })
  assert.deepEqual(linkedTopic(rows, true, 'going', false), { link: undefined, loss: 'deleted' })
  assert.deepEqual(linkedTopic(rows, true, undefined, true), { link: undefined, loss: 'deleted' })
  // A code Topic never took a run; it gives way without a notice.
  assert.deepEqual(linkedTopic(rows, true, 'change', false), { link: undefined })
  // Before the list's first frame nothing is known; a Topic a run just created waits quietly for its row.
  assert.deepEqual(linkedTopic([], false, 'fresh', false), { link: 'fresh' })
  assert.deepEqual(linkedTopic(rows, true, 'fresh', false), { link: undefined })
  assert.deepEqual(linkedTopic(rows, true, 'new', false), { link: 'new' })
  assert.deepEqual(linkedTopic([row('shelved')], true, 'shelved', false), { link: 'shelved' })
})

test('deleting a Topic drops every link to it once, and a new choice clears the notice', () => {
  const links = topicLinks()
  let calls = 0
  links.subscribe(() => { calls++ })
  links.set('s', 'doc', 'gone')
  links.set('s', 'other', 'gone')
  links.set('s', 'third', 'kept')
  links.forget('gone')
  assert.equal(links.get('s', 'doc'), undefined)
  assert.equal(links.lost('s', 'doc'), 'gone')
  assert.equal(links.lost('s', 'other'), 'gone')
  assert.equal(links.get('s', 'third'), 'kept')
  assert.equal(calls, 4)
  links.forget('unknown')
  assert.equal(calls, 4)
  links.set('s', 'doc', 'next')
  assert.equal(links.lost('s', 'doc'), undefined)
  assert.equal(links.get('s', 'doc'), 'next')
})

test('a run of another conversation shows but never links this reader', () => {
  assert.equal(linksRun({ topicId: 't' }, 's'), true)
  assert.equal(linksRun({ topicId: 't', set: { origin: { sourceId: 's' } } }, 's'), true)
  assert.equal(linksRun({ topicId: 't', elsewhere: true }, 's'), false)
  assert.equal(linksRun({ topicId: 't', set: { origin: { sourceId: 'other' } } }, 's'), false)
})

test('a hint applies once, so a reader shown again keeps its place and Topic', () => {
  const hint: ReaderHint = { page: 7, topicId: 't' }
  assert.equal(fresh(hint), hint)
  assert.equal(takeHint(hint), hint)
  assert.equal(takeHint(hint), undefined)
  assert.equal(fresh(hint), undefined)
  assert.equal(takeHint(undefined), undefined)
  // A new open brings a new hint, which applies.
  assert.deepEqual(takeHint({ page: 9 }), { page: 9, used: true })
})

test('Citer asks DSH to show a conversation only when DSH would show it', () => {
  const sessions = { ids: ['a', 'b'], phase: 'ready' }
  const workspaces = { state: 'ready', phase: 'ready', archivedSessionIds: ['b'] }
  assert.equal(openable('a', sessions, workspaces), 'ok')
  assert.equal(openable('b', sessions, workspaces), 'archived')
  assert.equal(openable('c', sessions, workspaces), 'no')
  assert.equal(openable('a', { ...sessions, phase: 'pending' }, workspaces), 'no')
  assert.equal(openable('a', sessions, { ...workspaces, state: 'error' }), 'no')
  assert.equal(openable('a', sessions, undefined), 'no')
})
