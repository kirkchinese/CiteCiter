import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { buildSessionHeader, SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import { TopicStore, type TopicRecord } from '../src/host/catalog.ts'
import { excerptTitle, messageTitle, poorTitle } from '../src/host/topic-title.ts'
import { rowTitle, TopicRuntime } from '../src/host/topics.ts'
import type { Config } from '../src/host/settings.ts'
import { topicTitle } from '../src/client/topic/title.ts'
import { userEvent } from './source-events.ts'
import { until } from './until.ts'

const signal = new AbortController().signal

test('local titles skip ids, paths, URLs, commands and code, and cut at a sentence', () => {
  assert.equal(messageTitle('session-86524729-b3af-469f-b800-b34668db2a11 这个会话里你改了哪些文件？帮我看看'), '这个会话里你改了哪些文件？')
  assert.equal(messageTitle('/home/misaka/Fly2Twin-VLN/README.md 这份说明写得对吗'), '这份说明写得对吗')
  assert.equal(messageTitle('git status\n为什么这里有未提交的改动'), '为什么这里有未提交的改动')
  assert.equal(messageTitle('```\nconst x = 1\n```\nWhy does this fail? It used to work.'), 'Why does this fail?')
  assert.equal(messageTitle('make sure the build passes'), 'make sure the build passes')
  assert.equal(messageTitle('> **Hash maps** trade memory\n\n讲讲这段'), 'Hash maps trade memory')
  assert.equal(messageTitle('我有点懒得看了，可以请你帮我总结一下这篇论文的主要贡献和局限吗'), '我有点懒得看了，可以请你帮我总结一下这篇论文的…')
  assert.equal(messageTitle('please explain, in detail, how the residency of agents works when nobody holds a lease'),
    'please explain, in detail, how the residency…')
  // Only a name: its short form, never a bare Session id.
  assert.equal(messageTitle('/home/misaka/Fly2Twin-VLN/README.md'), 'README.md')
  assert.equal(messageTitle('session-86524729-b3af-469f-b800-b34668db'), 'session-86524729…')
  assert.equal(messageTitle('https://github.com/deepseek-ai/deepseek-harness/issues/12'), 'github.com')
  // A reader quote: the quoted words, not the citation header; a collapsed stored excerpt keeps its document title.
  const cite = '[cite:CUJFuT6FYU7GWtczs] doc="D07e5b9c2" · PDF 1 · study.pdf'
  assert.equal(messageTitle(`> ${cite}\n> We measure the period of a simple oscillator.\n\n解释一下`), 'We measure the period of a simple oscillator')
  assert.equal(excerptTitle(`${cite} We measure the period`), 'study.pdf We measure the period')
  assert.equal(excerptTitle(cite), 'study.pdf')
  assert.equal(excerptTitle('字'.repeat(50)), `${'字'.repeat(23)}…`)
  assert.equal(excerptTitle(''), '')
  assert.deepEqual(['', ' ', 'session-86524729-b3af-469f-b800-b34668db', '/tmp/a/b'].map(poorTitle), [true, true, true, true])
  assert.deepEqual(['Hash maps', '2024', '讲讲第 3 轮改动'].map(poorTitle), [false, false, false])
})

test('a local title drops Markdown markup and keeps every sign of a formula or of code', () => {
  for (const [quote, title] of [
    ['对任意 ε>0，总存在 δ>0，只要 0<|x−a|<δ，就有 |f(x)−L|<ε。', '对任意 ε>0，总存在 δ>0，只要 0<|x−a|<δ，就有…'],
    ['|f(x)−L|<ε 对所有这样的 x 成立', '|f(x)−L|<ε 对所有这样的 x 成立'],
    ['>0 的 δ 总是存在', '>0 的 δ 总是存在'],
    ['n! grows faster than 2**n', 'n! grows faster than 2**n'],
    ['x_1 != x_2 and a * b * c < 1', 'x_1 != x_2 and a * b * c < 1'],
    ['a[0] is a List<String>', 'a[0] is a List<String>'],
    ['`__init__` and `a < b` run first', '__init__ and a < b run first'],
    ['## **Hash** maps, _also_ *called* ~~old~~ <b>tables</b><br>', 'Hash maps, also called old tables'],
    ['这是**重点**，也是*关键*', '这是重点，也是关键'],
    ['memory** trade for [`speed`](https://a.b/c "t")', 'memory trade for speed'],
    ['| ε > 0 | **given** |', 'ε > 0 given'],
    ['![figure](a.png) of a wave', 'figure of a wave'],
    ['It works! Now the rest', 'It works!'],
  ] as const) assert.equal(excerptTitle(quote), title)
  assert.equal(messageTitle('> 对任意 ε>0 成立\n\n为什么'), '对任意 ε>0 成立')
})

test('a row mends an empty or poor local title of an older record from its stored quote, without a log', () => {
  const base: TopicRecord = { version: 1, topicId: 'session-a', sourceId: 'session-s', sourceCwd: 'C:\\w', createdAt: 1, updatedAt: 1, archivedAt: null,
    title: { text: '', source: 'excerpt' } }
  assert.equal(rowTitle(base), '')
  assert.equal(rowTitle({ ...base, quote: { excerpt: 'Hash maps trade memory' } }), 'Hash maps trade memory')
  assert.equal(rowTitle({ ...base, title: { text: 'session-86524729-b3af-469f-b800-b34668db', source: 'excerpt' }, quote: { excerpt: 'Queues serve oldest first' } }),
    'Queues serve oldest first')
  assert.equal(rowTitle({ ...base, title: { text: 'Kept', source: 'excerpt' }, quote: { excerpt: 'Other' } }), 'Kept')
  assert.equal(rowTitle({ ...base, title: { text: '', source: 'user' }, quote: { excerpt: 'Other' } }), '')
  assert.equal(topicTitle({ title: '  ' }, '新 Topic'), '新 Topic')
  assert.equal(topicTitle(undefined, 'New Topic'), 'New Topic')
  assert.equal(topicTitle({ title: 'Hash maps' }, 'New Topic'), 'Hash maps')
})

interface Fake {
  runtime: TopicRuntime
  root: string
  emit(topicId: string, event: SessionEvent): void
  hostTitles: Map<string, { title: string; source: { kind: string } }>
  renamed: [string, string][]
  logs: Map<string, SessionEvent[]>
  warnings: string[]
}

async function fake(t: TestContext, root?: string, shared?: Pick<Fake, 'hostTitles' | 'renamed' | 'logs'>): Promise<Fake> {
  root ??= await mkdtemp(join(tmpdir(), 'citer-title-'))
  const dir = root
  t.after(() => rm(dir, { recursive: true, force: true }))
  const sourceId = 'session-source'
  const model = { provider: 'p', model: 'm' }
  const hostTitles = shared?.hostTitles ?? new Map<string, { title: string; source: { kind: string } }>()
  const renamed = shared?.renamed ?? []
  const logs = shared?.logs ?? new Map<string, SessionEvent[]>()
  const warnings: string[] = []
  const sessions = new Map<string, { id: string }>()
  let listener: (session: { id: string }, event: SessionEvent) => void = () => undefined
  const source = { header: { cwd: dir }, requestHeader: () => ({ config: model }) }
  const ctx = {
    on(name: string, handler: typeof listener) { if (name === 'session/event') listener = handler },
    get: () => undefined,
    logger: { warn: (...args: unknown[]) => warnings.push(args.join(' ')), info() {} },
    sessions: { get: (id: string) => id === sourceId ? source : undefined },
    llm: { isModelInCatalog: () => true },
    sessionData: {},
    sessionProjections: { getProjections: () => ({ values: {} }) },
    sessionTitle: {
      get: (session: { id: string }) => hostTitles.get(session.id),
      rename(session: { id: string }, title: string) { renamed.push([session.id, title]); hostTitles.set(session.id, { title, source: { kind: 'user' } }) },
    },
    sessionPersistence: {
      stat: (id: string) => logs.has(id) ? { id } : undefined,
      create: () => ({ close() {} }),
      open: (id: string) => ({
        header: buildSessionHeader(SessionId(id), { cwd: dir, parentSession: SessionId(sourceId), origin: 'side' }), inheritedEventCount: 0,
        read: () => ({ events: logs.get(id) ?? [], eventState: 'snapshot' }), append() {}, close() {},
      }),
    },
    agents: {
      get() {},
      turnBoundaryOf: (session: { id: string }) => ({ lastTurn: (logs.get(session.id) ?? []).filter(event => event.type === 'turn/end').length, openTurnStartSeq: null }),
      async createFromData(data: { header: { id: string }; close(): Promise<void> }) {
        const session = { id: data.header.id }
        sessions.set(session.id, session)
        return { agent: { session, status: 'idle', model: { current: () => model }, followup() {} }, dispose: () => data.close() }
      },
    },
  } as unknown as Context
  const config = { root: dir, topicPermission: { get: () => 'read-only' }, topicEffort: { get: () => 'inherit' }, topicModel: { get: () => '' }, residencyGraceMs: { get: () => 0 } } as Config
  const runtime = new TopicRuntime(ctx, config)
  t.after(() => runtime.close())
  const emit = (topicId: string, event: SessionEvent) => { listener(sessions.get(topicId) ?? { id: topicId }, event) }
  return { runtime, root: dir, emit, hostTitles, renamed, logs, warnings }
}

function titleEvent(seq: number, title: string, kind: 'fallback' | 'provider' | 'user'): SessionEvent {
  return { type: 'session/title', seq, time: seq, data: { title, messageSeqs: [], source: kind === 'provider' ? { kind, provider: 'llm' } : { kind } } } as unknown as SessionEvent
}

test('one title per Topic: the first message names it at once, the host fallback never wins, a written title and a rename do', async t => {
  const { runtime, emit, renamed } = await fake(t)
  const { topicId } = await runtime.prepare({ sourceId: 'session-source', target: 'new' }, undefined, signal)
  const lease = await runtime.acquire(topicId, signal)
  t.after(lease.release)
  assert.equal(runtime.topic(topicId)?.title, '')
  emit(topicId, userEvent(1, 'session-86524729-b3af-469f-b800-b34668db2a11 帮我看看这个会话为什么失败'))
  await until(() => runtime.topic(topicId)?.title)
  assert.equal(runtime.topic(topicId)?.title, '帮我看看这个会话为什么失败')
  // A message marks the Topic as used. Once that shows, a title taken from an event before it would show too.
  const used = async (seq: number, text: string) => {
    const before = runtime.topic(topicId)!.updatedAt
    emit(topicId, userEvent(seq, text))
    await until(() => runtime.topic(topicId)!.updatedAt > before)
    assert(runtime.topic(topicId)!.updatedAt > before)
  }
  emit(topicId, titleEvent(2, 'session-86524729-b3af-469f-b800-b34668db', 'fallback'))
  await used(3, 'second message changes nothing')
  assert.equal(runtime.topic(topicId)?.title, '帮我看看这个会话为什么失败')
  emit(topicId, titleEvent(4, '会话失败排查', 'provider'))
  await until(() => runtime.topic(topicId)?.titleSource === 'provider')
  assert.deepEqual([runtime.topic(topicId)?.title, runtime.topic(topicId)?.titleSource], ['会话失败排查', 'provider'])
  await runtime.rename({ topicId, title: 'My name' })
  assert.deepEqual(renamed.at(-1), [topicId, 'My name'])
  emit(topicId, titleEvent(5, 'A later written title', 'provider'))
  await used(6, 'third message changes nothing')
  assert.deepEqual([runtime.topic(topicId)?.title, runtime.topic(topicId)?.titleSource], ['My name', 'user'])
  const stored = (await new TopicStore(runtime.root).load()).records.find(record => record.topicId === topicId)
  assert.deepEqual(stored?.title, { text: 'My name', source: 'user' })
})

test('a quoted excerpt outranks the first message', async t => {
  const { runtime, emit } = await fake(t)
  const { topicId } = await runtime.prepare({ sourceId: 'session-source', target: 'new' }, undefined, signal)
  const lease = await runtime.acquire(topicId, signal)
  t.after(lease.release)
  emit(topicId, userEvent(1, '> Queues serve the oldest job first\n\n为什么'))
  await until(() => runtime.topic(topicId)?.title)
  assert.equal(runtime.topic(topicId)?.title, 'Queues serve the oldest job first')
})

test('opening an older Topic mends an empty title from its first message or adopts a written title the fold missed', async t => {
  const root = await mkdtemp(join(tmpdir(), 'citer-title-'))
  const store = new TopicStore(root)
  const old = (topicId: string, patch: Partial<TopicRecord> = {}): TopicRecord => ({ version: 1, topicId, sourceId: 'session-source', sourceCwd: root,
    createdAt: 1, updatedAt: 1, archivedAt: null, title: { text: '', source: 'excerpt' }, turns: 1, ...patch })
  const blank = `session-${randomUUID()}`, written = `session-${randomUUID()}`, idTitle = `session-${randomUUID()}`
  await store.write(old(blank))
  await store.write(old(written))
  await store.write(old(idTitle, { title: { text: 'session-86524729-b3af-469f-b800-b34668db', source: 'excerpt' } }))
  const turn = (seq: number) => [{ type: 'turn/start', seq, time: seq, data: { turn: 1 } }, { type: 'turn/end', seq: seq + 2, time: seq + 2, data: { turn: 1, reason: { kind: 'completed' } } }]
  const log = (text: string) => { const [start, end] = turn(0); return [start, userEvent(1, text), end] as unknown as SessionEvent[] }
  const logs = new Map<string, SessionEvent[]>([[blank, log('我有点懒得看了，可以请你帮我总结一下吗')], [written, log('anything')], [idTitle, log('/srv/app/main.py 为什么启动很慢')]])
  const hostTitles = new Map([[written, { title: '论文总结', source: { kind: 'provider' } }]])
  const { runtime } = await fake(t, root, { hostTitles, renamed: [], logs })
  await runtime.ready()
  assert.deepEqual([blank, written, idTitle].map(id => runtime.topic(id)?.title), ['', '', 'session-86524729-b3af-469f-b800-b34668db'])
  for (const id of [blank, written, idTitle]) (await runtime.acquire(id, signal)).release()
  // A row may show the title before its file has it; closing waits for the writes.
  await runtime.close()
  assert.deepEqual([blank, written, idTitle].map(id => runtime.topic(id)?.title), ['我有点懒得看了，可以请你帮我总结一下吗', '论文总结', '为什么启动很慢'])
  const stored = new Map((await store.load()).records.map(record => [record.topicId, record.title]))
  assert.deepEqual(stored.get(written), { text: '论文总结', source: 'provider' })
  assert.deepEqual(stored.get(blank), { text: '我有点懒得看了，可以请你帮我总结一下吗', source: 'excerpt' })
})
