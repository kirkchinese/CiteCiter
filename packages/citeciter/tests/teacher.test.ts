import assert from 'node:assert/strict'
import test from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import { TeacherDetector } from '../src/host/teacher/detector.ts'
import { TeacherFeed } from '../src/host/teacher/feed.ts'
import { MARKER_LIMIT, TEACHER_SCHEMAS } from '../src/shared/teacher.ts'
import { assistantEvent, userEvent } from './source-events.ts'

function call(seq: number, name: string, args: object): SessionEvent {
  return assistantEvent(seq, '', [{ name, arguments: JSON.stringify(args) }])
}

function result(seq: number, text: string, id = seq - 1, isError = false): SessionEvent {
  return { type: 'tool/result', seq, data: { message: { toolCallId: `c${id}-0`, isError, content: [{ type: 'text', text }] } } } as unknown as SessionEvent
}

const run = (seq: number, command = 'node --test x.test.js', workdir = '.') => call(seq, 'pwsh', { command, workdir })
const failed = 'expected 2, received 1\n[exit code: 1]'
const api = (seq: number) => call(seq, 'edit', { file_path: 'lib.ts', old_string: 'export const a = 1', new_string: 'export const a = 2' })

test('correlates the actual command and both results; unrelated, interrupted and repeated results are silent', () => {
  const detector = new TeacherDetector()
  for (const event of [run(1), run(2, 'node --test y.test.js'), result(3, failed, 1), result(4, 'ok', 2),
    run(5, undefined, 'other'), result(6, 'ok'), run(7), result(8, '[timed out after 10ms]'),
    run(9), result(10, 'spawn failed', 9, true), result(11, 'ok', 9), run(12)]) assert.equal(detector.append(event), false)
  assert.equal(detector.append(result(13, 'pass 1')), true)
  const marker = [...detector.markers.values()][0]!
  assert.equal(marker.reason, 'recovered')
  assert.deepEqual(marker.seqs, [1, 3, 12, 13])
  assert.match(marker.quote, /#3 exit 1: expected 2/)
  assert.match(marker.quote, /#13 exit 0: pass 1/)
  assert.equal(detector.append(result(13, 'pass 1')), false)
  detector.append(run(14))
  assert.equal(detector.append(result(15, 'ok')), false)
})

test('applied edits only; unchanged context does not count as an export change', () => {
  const detector = new TeacherDetector()
  detector.append(api(1))
  assert.equal(detector.append(result(2, 'refused', 1, true)), false)
  const patch = (seq: number) => call(seq, 'apply_patch', {
    input: `*** Begin Patch\n*** Update File: lib.ts\n@@\n export function add() {\n-  return ${seq}\n+  return 4\n*** End Patch`,
  })
  detector.append(patch(3))
  assert.equal(detector.append(result(4, 'ok')), false)
  detector.append(patch(5))
  assert.equal(detector.append(result(6, 'ok')), true)
  detector.append(api(7))
  detector.append(result(8, 'ok'))
  assert.deepEqual([...detector.markers.values()].map(m => [m.reason, m.subject, m.seqs]), [
    ['revised', 'lib.ts', [3, 4, 5, 6]], ['interface', 'lib.ts', [5, 6, 7, 8]],
  ])
})

test('only explicit assistant corrections count; no private reasoning, user notices or raw arguments', () => {
  const detector = new TeacherDetector()
  const statement = assistantEvent(1, 'Zero is valid.', [{ name: 'pwsh', arguments: '{bad' }])
  if (statement.type === 'assistant/message') {
    Object.assign(statement.data.message, { content: [...statement.data.message.content, { type: 'reasoning', text: 'private' }] })
  }
  detector.append(statement)
  assert.equal(detector.append(userEvent(2, 'I was wrong.')), false)
  assert.equal(detector.append(assistantEvent(3, '更正：零不是有效值。')), true)
  const marker = [...detector.markers.values()][0]!
  assert.deepEqual(marker.seqs, [1, 3])
  assert.doesNotMatch(marker.quote, /private|bad|wrong/u)
})

test('bounded indices drop old failures and cap every wire snapshot even after a burst', () => {
  const detector = new TeacherDetector()
  for (let i = 0; i < 40; i++) {
    detector.append(run(i * 2, `npm test ${i}`))
    detector.append(result(i * 2 + 1, failed))
  }
  detector.append(run(80, 'npm test 0'))
  assert.equal(detector.append(result(81, 'ok')), false)
  for (let i = 0; i < 20; i++) {
    detector.append(api(82 + i * 2))
    detector.append(result(83 + i * 2, 'applied'))
  }
  assert.equal(detector.markers.size, MARKER_LIMIT)
  TEACHER_SCHEMAS.TeacherFrame.parse({ type: 'baseline', markers: [...detector.markers.values()] })
})

test('long failure excerpts keep the diagnostic, not the stack; abandoned and background runs never count as passes', () => {
  const detector = new TeacherDetector()
  detector.append(run(10))
  detector.append(result(11, `AssertionError: expected size 4\n${'stack frame\n'.repeat(800)}[exit code: 1]`))
  detector.append(run(12))
  assert.equal(detector.append(result(13, '[still running after 1ms; moved to background job x]')), false)
  detector.append(run(14))
  assert.equal(detector.append(result(15, '[exit code: null]')), false)
  detector.append(run(16, 'node --test x.test.js --verbose'))
  assert.equal(detector.append(result(17, 'pass')), true)
  const marker = [...detector.markers.values()][0]!
  assert.match(marker.quote, /AssertionError: expected size 4/u)
  assert.deepEqual(marker.seqs, [10, 11, 16, 17])
})

test('a slow watch receives removals then only the bounded surviving changes, and disposal ends an idle read', async () => {
  const feed = new TeacherFeed(() => true)
  const stream = feed.follow('a', 'mine', new AbortController().signal)
  await stream.next()
  feed.append('a', api(0))
  feed.append('a', result(1, 'ok'))
  const initial = (await stream.next()).value
  assert.ok(initial?.type === 'upsert')
  for (let i = 1; i <= 40; i++) {
    feed.append('a', api(2 * i))
    feed.append('a', result(2 * i + 1, 'ok'))
  }
  assert.deepEqual((await stream.next()).value, { type: 'remove', id: initial.marker.id })
  for (let i = 0; i < MARKER_LIMIT; i++) {
    const frame = (await stream.next()).value
    assert.ok(frame?.type === 'upsert')
    assert.equal(frame.marker.seqs.at(-1), 81 - 2 * (MARKER_LIMIT - 1 - i))
  }
  const waiting = stream.next()
  feed.close()
  assert.equal((await waiting).done, true)
})

test('watch is live-only, scoped to its source and peer, and stops on abort; review is attested only as prepared', async () => {
  let enabled = false
  const feed = new TeacherFeed(() => enabled)
  const { signal } = new AbortController()
  const off = feed.follow('a', 'mine', signal)
  assert.deepEqual((await off.next()).value, { type: 'baseline', markers: [] })
  assert.equal((await off.next()).done, true)
  enabled = true
  const lifetime = new AbortController()
  const stream = feed.follow('a', 'mine', lifetime.signal)
  feed.append('a', api(1))
  assert.deepEqual((await stream.next()).value, { type: 'baseline', markers: [] })
  feed.append('a', result(2, 'ok'))
  feed.append('b', api(3))
  feed.append('b', result(4, 'ok'))
  feed.append('a', api(5))
  feed.append('a', result(6, 'ok'))
  const frame = (await stream.next()).value
  assert.ok(frame?.type === 'upsert')
  assert.deepEqual(frame.marker.seqs, [5, 6])
  const request = { topicId: 'topic', sourceId: 'a', signal, input: { kind: 'teacher' as const, markerId: frame.marker.id },
    peer: { principal: { kind: 'owner' }, id: 'mine', signal } as PeerScope }
  await assert.rejects(feed.prepare({ ...request, sourceId: 'b' }))
  await assert.rejects(feed.prepare({ ...request, peer: { ...request.peer, id: 'other' as PeerScope['id'] } }))
  const draft = await feed.prepare(request)
  assert.equal(draft.quote, frame.marker.quote)
  const waiting = stream.next()
  lifetime.abort()
  assert.equal((await waiting).done, true)
  await assert.rejects(feed.prepare(request))
  const claims = feed.claim({ ...request, quotes: [draft.quote, draft.quote + ' tampered'], claimed: new Set(), message: {} as never })
  assert.equal(claims.length, 1)
  assert.deepEqual(claims[0]?.record.seqs, [5, 6])
  // The quote holds short excerpts of the edits; the location names the call that reads them whole.
  assert.match(claims[0]!.location, /the whole events: read_source_session\(\{"fromSeq":5,"throughSeq":6,"detail":"full"\}\)$/u)
  feed.close()
})
