import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compactNumber, documentOrder, listedTopics, moment, readerOf, topicParts } from '../../src/client/page/home/rows.ts'
import { cardsOf, counts, narrowed, withPoint } from '../../src/client/page/profile/points.ts'
import { pointsOf } from '../../src/shared/profile-points.ts'
import type { ProfileBody, ProfileEntry } from '../../src/shared/profile.ts'
import type { TopicSummary } from '../../src/shared/protocol.ts'
import type { ReaderRow } from '../../src/shared/reader.ts'

function topic(topicId: string, patch: Partial<TopicSummary> = {}): TopicSummary {
  return { topicId, sourceId: 's1', title: topicId, titleSource: 'excerpt', archived: false, createdAt: 1, updatedAt: 1, running: false, attention: false, ...patch }
}

function doc(documentId: string, importedAt: number, readAt?: number): ReaderRow {
  return {
    edition: { documentId, revision: 'a'.repeat(64), rendition: 'b'.repeat(64), schema: 2, title: documentId, format: 'pdf', bytes: 1, importedAt,
      layout: 'fixed', pageCount: 3, projectionId: 'p', outlineState: 'none' },
    progress: { indexed: 3, noText: 0, failed: 0, pending: 0, total: 3 },
    ...(readAt === undefined ? {} : { readAt }),
  }
}

test('a Topic row names its stage and its board', () => {
  assert.deepEqual(topicParts(topic('a')), [])
  assert.deepEqual(topicParts(topic('a', { document: { documentId: 'd', title: 'Paper' }, lecture: { scenes: 1, beats: 3 } })), ['document', 'board'])
  assert.deepEqual(topicParts(topic('a', { code: { kind: 'turn', seq: 3 } as unknown as TopicSummary['code'], lecture: { scenes: 0, beats: 0 } })), ['changes'])
})

test('the home lists unarchived or archived Topics that are not being deleted, searched by title', () => {
  const rows = [topic('Gaussian splatting'), topic('old', { archived: true }), topic('gone', { deletionPending: true }), topic('Diffusion')]
  assert.deepEqual(listedTopics(rows, '').map(row => row.topicId), ['Gaussian splatting', 'Diffusion'])
  assert.deepEqual(listedTopics(rows, '  gaussian ').map(row => row.topicId), ['Gaussian splatting'])
  assert.deepEqual(listedTopics(rows, '', true).map(row => row.topicId), ['old'])
  assert.deepEqual(listedTopics([topic('gone', { archived: true, deletionPending: true })], '', true), [])
})

test('moments are just now, a clock time today, yesterday, then dates', () => {
  const now = new Date(2026, 11, 26, 12, 0).getTime()
  assert.deepEqual(moment(now, now - 30_000, 'en'), { kind: 'now' })
  assert.equal(moment(now, new Date(2026, 11, 26, 8, 5).getTime(), 'en').kind, 'time')
  assert.deepEqual(moment(now, new Date(2026, 11, 25, 23, 59).getTime(), 'en'), { kind: 'yesterday' })
  const date = moment(now, new Date(2026, 11, 23).getTime(), 'zh-CN')
  assert.equal(date.kind, 'date')
  assert.match(date.kind === 'date' ? date.text : '', /12月23日/u)
  const older = moment(now, new Date(2025, 0, 2).getTime(), 'en')
  assert.match(older.kind === 'date' ? older.text : '', /2025/u)
})

test('token counts are compact in both languages', () => {
  assert.equal(compactNumber(690_000, 'zh-CN'), '69万')
  assert.equal(compactNumber(690_000, 'en'), '690K')
  assert.equal(compactNumber(830, 'en'), '830')
})

test('documents read last come first, and a card continues in the Topic that read it last', () => {
  assert.deepEqual(documentOrder([doc('a', 5), doc('b', 1, 9), doc('c', 7)]).map(row => row.edition.documentId), ['b', 'c', 'a'])
  const r1 = 'a'.repeat(64), r2 = 'c'.repeat(64)
  const read = (revision?: string) => ({ document: { documentId: 'd', title: 'P', ...revision === undefined ? {} : { revision } } })
  const topics = [
    topic('archived', { ...read(r1), archived: true, updatedAt: 9 }),
    topic('code', { ...read(r1), code: { kind: 'turn', seq: 3 } as unknown as TopicSummary['code'], updatedAt: 8 }),
    topic('other-edition', { ...read(r2), updatedAt: 7 }),
    topic('busy-later', { ...read(r1), updatedAt: 6, usedAt: 2 }),
    topic('used-last', { ...read(r1), sourceId: 's2', updatedAt: 3, usedAt: 5 }),
    topic('migrated', { ...read(), updatedAt: 10 }),
    topic('none'),
  ]
  assert.equal(readerOf(topics, 'd', r1)?.topicId, 'used-last', 'same edition, no code, not archived, any conversation, newest by use')
  assert.equal(readerOf(topics, 'd', r2)?.topicId, 'other-edition')
  assert.equal(readerOf(topics, 'x', r1), undefined, 'none: the Host chooses')
})

const main: ProfileBody = {
  name: 'profile', revision: 'r0',
  text: '---\nname: "profile"\nmetadata:\n  focus: engineering\n---\n\nI write Python.\n- [aaaaaaaa] prefers: Pictures before formulas (2026-12-12, stated)\n',
}

function subject(name: string, kind: ProfileEntry['kind'], text: string, updatedAt = 1): { entry: ProfileEntry; file: ProfileBody } {
  return { entry: { name, title: name, id: name, kind, count: pointsOf(text).length, updatedAt }, file: { name, text, revision: `r-${name}` } }
}

const gs = subject('3DGS', 'subject', [
  '- [11111111] knows: SH degree controls view dependence (2026-12-18, demonstrated)',
  '- [22222222] unsure: Why opacity regularisation blurs detail (2026-12-22, stated)',
  '- [33333333] unsure: Reference and render need the same pose (2026-12-25, missed)',
].join('\n'), 5)
const torch = subject('PyTorch', 'subject', '- [44444444] knows: no_grad versus detach (2026-12-12, stated)', 9)
const answers = subject('answers-abc', 'answers', '- [5555555555555555] What is a Gaussian?')

test('cards put subjects with the most unclear points first, unclear points first inside, general and answers last', () => {
  const cards = cardsOf(main, [torch, answers, gs])
  assert.deepEqual(cards.map(card => [card.kind, card.name]), [['subject', '3DGS'], ['subject', 'PyTorch'], ['general', 'profile'], ['answers', 'answers-abc']])
  assert.deepEqual(cards[0]!.points.map(point => point.id), ['33333333', '22222222', '11111111'])
  assert.equal(cards[0]!.unsure, 2)
  assert.deepEqual(counts(cards), { all: 5, unsure: 2, knows: 2, prefers: 1 })
})

test('the filter and the search narrow points and drop empty cards', () => {
  const cards = cardsOf(main, [torch, answers, gs])
  assert.deepEqual(narrowed(cards, 'unsure', '').map(card => card.name), ['3DGS'])
  assert.deepEqual(narrowed(cards, 'all', 'pose').flatMap(card => card.points.map(point => point.id)), ['33333333'])
  assert.deepEqual(narrowed(cards, 'all', 'pytorch').flatMap(card => card.points.map(point => point.id)), ['44444444'])
  assert.deepEqual(narrowed(cards, 'knows', 'nothing'), [])
  assert.equal(narrowed(cards, 'unsure', '')[0]!.unsure, 2, 'the card keeps its own count')
})

test('a point added by hand is a typed line the profile reads back', () => {
  const text = withPoint(gs.file, 'unsure', 'Densification\nthresholds', '66666666')
  const added = pointsOf(text).find(point => point.id === '66666666')
  assert.equal(added?.state, 'unsure')
  assert.equal(added?.text, 'Densification thresholds')
  assert.equal(added?.basis, 'stated')
  const fresh = withPoint({ name: 'profile', text: '', revision: '' }, 'prefers', 'Short answers', '77777777')
  assert.match(fresh, /^---\nname: "profile"/u)
  assert.equal(pointsOf(fresh)[0]?.state, 'prefers')
})
