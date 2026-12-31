/** Documents and runs inside the conversation the user is in: citer_open, whole-document reading, runs of a turn. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, open, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { PDF_PROJECTION, anchor, pagePart, textHash, type Edition, type PageShard } from '@citeciter/reader'
import type { Context } from '@deepseek-ai/cordis'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { evidenceNotice, messageText, quotesOf } from '../src/host/evidence.ts'
import type { PaperRunRow, TopicAgentInfo, TopicHost } from '../src/host/feature.ts'
import { TopicStore, type TopicRecord } from '../src/host/catalog.ts'
import { withLastModel } from '../src/host/catalog-facts.ts'
import { recoverRuns } from '../src/host/topic-kind.ts'
import { ReaderEvidence } from '../src/host/reader/evidence.ts'
import { findDocuments, folderOf, sourceFacts, words, writtenPaths } from '../src/host/reader/find.ts'
import { readerFeature } from '../src/host/reader/tools.ts'
import { ReaderViews } from '../src/host/reader/views.ts'
import { PaperSets, type RunGrant } from '../src/host/paper/sets.ts'
import { TopicPapers, type ClickRecord } from '../src/host/paper/turn.ts'
import { paperSetSchema, type PaperFrame, type PaperRunEntry } from '../src/shared/paper.ts'
import { readerOpenMetaSchema } from '../src/shared/reader.ts'
import { until } from './until.ts'

const signal = new AbortController().signal
const sourceId = 'session-source', topicId = 'session-topic'
const event = (type: string, data: unknown) => ({ type, data }) as unknown as SessionEvent
const start = event('turn/start', { turn: 1 })
const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))

async function temporary(name: string, run: (root: string) => Promise<void>) {
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, `${name}-`))
  try { await run(root) } finally {
    assert.equal(dirname(resolve(root)), resolve(cache))
    await rm(root, { recursive: true, force: true })
  }
}

/** The host's workspace files on the real filesystem: reads follow read access, also outside the workspace. */
function workspace(root: string) {
  const full = (path: string) => isAbsolute(path) ? path : join(root, path)
  const info = async (path: string) => {
    const s = await stat(full(path))
    if (!s.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOENT' })
    return { absolutePath: resolve(full(path)), version: `${s.mtimeMs}:${s.size}`, bytes: s.size }
  }
  return {
    scopeOf: async (id: string) => ({ sessionId: id, workspaceRoot: root }),
    stat: async (_scope: unknown, path: string) => info(path),
    readBytes: async (_scope: unknown, path: string, options: { range: { offset: number; length: number } }) => {
      const handle = await open(full(path), 'r')
      try {
        const data = Buffer.alloc(options.range.length)
        const { bytesRead } = await handle.read(data, 0, data.length, options.range.offset)
        return { ...await info(path), offset: options.range.offset, data: data.subarray(0, bytesRead), eof: true }
      } finally { await handle.close() }
    },
  } as unknown as ReaderViews['workspace']
}

function log(events: SessionEvent[]) {
  const reads: [number, number][] = []
  return { reads, log: { length: events.length, read: async (from: number, to: number) => { reads.push([from, to]); return events.slice(from, to) } } }
}

test('words split titles', () => {
  assert.deepEqual(words('Fly2Twin 综述 survey'), ['fly2twin', '综述', 'survey'])
})

test('find: source paths first, then library, working folder and touched folders; equal bytes once, versions open the newest', async () => {
  await temporary('find', async root => {
    const work = join(root, 'A'), b = join(root, 'B'), repo = join(root, 'repo')
    await mkdir(join(b, 'survey'), { recursive: true }); await mkdir(work); await mkdir(join(repo, '.git'), { recursive: true }); await mkdir(join(repo, 'docs'))
    const v2 = join(b, 'survey', 'Fly2Twin_系统综述_v2.pdf'), same = join(b, 'survey', 'Fly2Twin_系统综述.pdf'), v1 = join(b, 'survey', 'Fly2Twin_系统综述_v1.pdf')
    await writeFile(v2, '%PDF-1.4 second version'); await writeFile(same, '%PDF-1.4 second version'); await writeFile(v1, '%PDF-1.4 first')
    await utimes(v1, new Date(2020, 1, 1), new Date(2020, 1, 1))
    await writeFile(join(repo, 'docs', 'review 综述.md'), '# Notes')
    await writeFile(join(repo, 'main.py'), 'print(1)')
    // The source conversation names a folder-B file once, edits files in the repository, and says nothing else.
    const events = [
      ...Array.from({ length: 4100 }, () => event('assistant/message', { message: { content: [{ type: 'text', text: 'old' }] } })),
      event('user/message', { content: [{ type: 'text', text: `see ${v1.replaceAll('\\', '/')}, please` }], source: { kind: 'user' } }),
      event('tool/call', { name: 'edit', callId: 'e', arguments: JSON.stringify({ file_path: join(repo, 'main.py') }) }),
    ]
    const source = log(events)
    const facts = await sourceFacts(source.log, signal)
    // Only the last 4,000 events are read, newest page first.
    assert.equal(source.reads[0]![1], events.length); assert(source.reads.every(([from]) => from >= events.length - 4000))
    assert.deepEqual(facts.documents, [resolve(v1)]); assert.deepEqual(facts.touched, [resolve(join(repo, 'main.py'))])
    // The named file's folder is not walked; the touched repository is.
    const one = await findDocuments({ query: 'review', library: [], workspace: work, source: facts }, signal)
    assert.equal(one.best?.title, 'review 综述.md'); assert.equal(one.best?.origin, 'project')
    const surveys = await findDocuments({ query: '综述', library: [], workspace: work, source: facts }, signal)
    assert(!surveys.best, 'a named old version and a repository note are two documents')
    assert.deepEqual(surveys.hits.map(h => h.origin), ['named', 'project'])
    // Listing folder B: equal bytes count once, and the versions of one name open the newest.
    const folder = await findDocuments({ query: '综述', folder: b, library: [] }, signal)
    assert.equal(folder.hits.length, 2)
    assert.equal(folder.best?.path, folder.hits[0]!.path); assert.notEqual(folder.best?.path, v1)
    assert.equal(folder.best?.same.length, 1)
    const none = await findDocuments({ query: 'nothing-like-this', library: [], workspace: work, source: facts }, signal)
    assert.equal(none.hits.length, 0); assert(none.looked.includes(work) && none.looked.includes('the library'))
  })
})

test('paths written in a message: the same ones the old patterns took, and linear time on a 1 MB line', () => {
  const docPath = /(?:[A-Za-z]:[\\/]|~[\\/]|\/)[^\s"'`<>|*?\r\n]*?\.(?:pdf|md|markdown|txt)(?=$|[\s"'`<>)\]},.;:，。；：）])/giu
  const quotedPath = /["'`“‘「]((?:[A-Za-z]:[\\/]|~[\\/]|\/)[^"'`”’」\r\n]{1,1000}?\.(?:pdf|md|markdown|txt))["'`”’」]/giu
  const old = (text: string) => [...[...text.matchAll(quotedPath)].map(m => m[1]!), ...[...text.matchAll(docPath)].map(m => m[0])]
  const samples = ['see /tmp/a.md and C:\\Docs\\B.PDF.', '"C:/My Docs/paper v2.pdf" or ‘~/notes/x.md’', '「/a/“b.md」 /a.mdx /b.md) ~/c.txt，',
    'x/y/z.markdown; D:/a.md/b.md', '"/.md" "/a.md" \'/a b.md\'', '"/x.md', 'a:/b.md:c /p/.md /q/r.md,s', '`/a.md` `/b.pdf\'', '/a/b/c']
  for (const sample of samples) assert.deepEqual(writtenPaths(sample), old(sample), sample)
  for (const line of ['/a'.repeat(500_000), '/'.repeat(1_000_000), '"/' + 'a'.repeat(1_000_000), '"/a'.repeat(333_333), '.md'.repeat(333_333),
    'C:/'.repeat(333_333), '/a.md.'.repeat(166_666)]) {
    const began = performance.now()
    writtenPaths(line)
    assert(performance.now() - began < 1000, `${line.slice(0, 6)}… took ${Math.round(performance.now() - began)} ms`)
  }
})

test('citer_open finds by words, opens outside the working folder and below DSH\'s home, keeps one alias per edition, reads without a budget', async () => {
  await temporary('open', async root => {
    const previousHome = process.env.DSH_HOME
    process.env.DSH_HOME = join(root, 'dsh-home')
    try {
      await mkdir(join(root, 'dsh-home'), { recursive: true }); await mkdir(join(root, 'A')); await mkdir(join(root, 'B'))
      await writeFile(join(root, 'dsh-home', 'secret.md'), '# Secret')
      const body = ['# Survey of twins', '', 'First finding.', '', '## Method', '', 'Twins were compared.', 'Second finding.'].join('\n')
      await writeFile(join(root, 'B', 'Twin survey.md'), body)
      const views = new ReaderViews(join(root, 'data'))
      views.workspace = workspace(join(root, 'A'))
      const documents: unknown[] = []
      const host = { assetsDir: (id: string) => join(root, 'assets', id), noteDocument: (_id: string, doc: unknown) => documents.push(doc),
        openSource: async () => ({ log: log([event('user/message', { content: [{ type: 'text', text: `the survey is in \`${join(root, 'B', 'Twin survey.md')}\`.` }],
          source: { kind: 'user' } })]).log, release() {} }) } as unknown as TopicHost
      const evidence = new ReaderEvidence(host, views)
      const tools = new Map<string, ToolDefinition>()
      const ctx = { on() {}, tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } }, get: () => undefined } as unknown as Context
      const agent = { session: { id: topicId } }
      await readerFeature(views, evidence, host).setup!(ctx, { topicId, sourceId, agent } as unknown as TopicAgentInfo)
      assert.deepEqual([...tools.keys()].sort(), ['citer_find', 'citer_image', 'citer_open', 'citer_outline', 'citer_read'])
      let call = 0
      const run = async (name: string, args: Record<string, unknown>, commit = true) => {
        const tool = tools.get(name)!, callId = `c${call++}`
        const value = await tool.execute(args, { agent, signal } as unknown as Parameters<typeof tool.execute>[1])
        assert(typeof value === 'string')
        const meta = tool.output.presentationMeta!(args, value)
        if (commit) {
          evidence.fold.appended(topicId, event('tool/call', { name, callId }))
          evidence.fold.appended(topicId, event('tool/result', { message: { toolCallId: callId }, meta }))
        }
        return { body: JSON.parse(messageText(tool.output.render(args, value))), meta }
      }
      evidence.fold.restored(topicId, [start])
      // One call finds it by words from a path the source conversation named, outside the working folder.
      const opened = await run('citer_open', { query: 'twin survey' })
      assert.match(opened.body.doc, /^D[0-9a-f]{8}$/u); assert.equal(opened.body.title, 'Twin survey.md')
      assert.match(opened.body.next, /citer_read/u)
      const meta = readerOpenMetaSchema.parse(opened.meta)
      assert.equal(meta.doc, opened.body.doc); assert(meta.link)
      assert.equal(documents.length, 1)
      // As with the document open in a reader. Without one the index worker ends after every call, and each start takes seconds here.
      const { documentId, revision } = documents[0] as { documentId: string; revision: string }
      const closeReader = (await views.library.open(documentId, revision)).acquire()
      // Reading the whole opened document; a citation in the answer resolves.
      const read = await run('citer_read', { doc: opened.body.doc })
      assert.equal(read.body.items[0].text.startsWith('# Survey'), true)
      const found = await run('citer_find', { doc: opened.body.doc, query: 'Second finding' })
      assert.equal(found.body.items.length, 1)
      // The label names the line the quote starts on, not the first line of its paragraph.
      assert.match(found.body.items[0].link, /\[(?:第 8 行|line 8)\]/u)
      // Opening the same file again keeps its alias; a path opens it directly.
      const again = await run('citer_open', { file: join(root, 'B', 'Twin survey.md') })
      assert.equal(again.body.doc, opened.body.doc)
      // Turning the open document grants nothing new and names the place for the reader.
      const cite = found.body.items[0].cite
      const turned = await run('citer_open', { cite })
      assert.equal(readerOpenMetaSchema.parse(turned.meta).link, undefined)
      assert.equal(readerOpenMetaSchema.parse(turned.meta).anchor?.parts[0]?.kind, 'flow')
      // A file below DSH's home opens like any file this conversation may read.
      const inside = await run('citer_open', { file: join(root, 'dsh-home', 'secret.md') }, false)
      assert.match(inside.body.doc, /^D[0-9a-f]{8}$/u); assert.equal(inside.body.title, 'secret.md')
      await mkdir(join(root, 'dsh-home', 'sub')); await writeFile(join(root, 'dsh-home', 'sub', 'inner.md'), '# Inner')
      assert.equal(await folderOf(join(root, 'dsh-home', 'sub')), join(root, 'dsh-home', 'sub'))
      assert.equal((await findDocuments({ folder: join(root, 'dsh-home', 'sub'), library: [] }, signal)).hits.length, 1)
      // A walk from above does not dig through DSH's home for title words.
      assert.equal((await findDocuments({ query: 'inner', folder: root, library: [] }, signal)).hits.length, 0)
      const missing = await run('citer_open', { query: 'quantum gravity' }, false)
      assert.equal(missing.body.error, 'NOT_FOUND'); assert.match(missing.body.message, /the library/u)
      const both = await run('citer_open', { query: 'x', doc: opened.body.doc }, false)
      assert.equal(both.body.error, 'INVALID_ARGUMENT')
      // No budget: more reads in one turn than the old limit of six all answer.
      for (let i = 0; i < 8; i++) assert.equal((await run('citer_read', { doc: opened.body.doc }, false)).body.error, undefined)
      closeReader()
      await views.close()
    } finally {
      if (previousHome === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = previousHome
    }
  })
})

const edition: Edition = { schema: 2, documentId: randomUUID(), title: 'Survey.pdf', revision: '2'.repeat(64), rendition: '2'.repeat(64),
  importedAt: 0, format: 'pdf', layout: 'fixed', projectionId: PDF_PROJECTION, bytes: 512, pageCount: 50, outlineState: 'none' }
function page(n: number, text = 'First value is −.25 and second value is 4.'): PageShard {
  return { page: n, view: [0, 0, 612, 792], userUnit: 1, rotate: 0, text, textHash: textHash(text), quality: 'text',
    runs: [{ item: 0, start: 0, end: text.length, box: [.1, .1, .9, .12], dir: 'ltr', eol: false,
      advances: Array.from({ length: text.length - 1 }, (_, i) => (i + 1) / text.length) }] }
}
const good = { lines: [1], quote: 'First value', kind: 'method', title: '先比较方向', text: '第一个数是 −.25。', weight: 1 }

/** One ordinary Topic with an index, residency and a fake PDF; enough for the run fold and tools. */
async function conversation(root: string) {
  const book = { edition, transient: false, stop: new AbortController(), info: { outline: [], total: 50 },
    async following(from: number, count: number) { return Array.from({ length: Math.max(0, Math.min(count, 51 - from)) }, (_, i) => from + i) },
    async read(n: number) { return page(n) }, async measure(n: number) { return page(n) }, row: () => ({ edition, progress: { total: 50, noText: 0, pending: 0, indexed: 50, failed: 0 } }) }
  const views = { library: { open: async () => book, documents: async () => [{ edition }] }, render: async () => null } as unknown as ReaderViews
  const runs: PaperRunEntry[] = [], cancels: string[] = [], dropped: string[] = [], noted: unknown[] = []
  const host = { ready: async () => {}, assetsDir: (id: string) => join(root, id),
    topicRuns: () => runs, addPaperRun: async (_id: string, entry: PaperRunEntry) => { if (!runs.some(r => r.id === entry.id)) runs.push(entry) },
    removePaperRun: async (_t: string, id: string) => { const i = runs.findIndex(r => r.id === id); if (i >= 0) runs.splice(i, 1); return i >= 0 },
    topic: () => ({ sourceId, title: 'Talk' }), noteDocument: (_id: string, doc: unknown) => noted.push(doc),
    resident: () => ({ cancel: (cause: { reason?: string; kind: string }, options?: { keepInbox?: boolean }) => {
      cancels.push(cause.reason ?? cause.kind)
      if (options?.keepInbox === false) dropped.push(cause.kind)
    } }),
    paperRuns: (): PaperRunRow[] => runs.map(run => ({ topicId, sourceId, run })) } as unknown as TopicHost
  const evidence = new ReaderEvidence(host, views)
  const sets = new PaperSets(host)
  const papers = new TopicPapers(host, views, evidence, sets, () => {})
  const tools = new Map<string, ToolDefinition>()
  let preStep: ((value: { signal: AbortSignal }, next: () => Promise<unknown>) => Promise<unknown>) | undefined
  const ctx = { tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } }, get: () => undefined,
    on: (name: string, fn: typeof preStep) => { if (name === 'agent/pre-step') preStep = fn } } as unknown as Context
  const agent = { session: { id: topicId, requestHeader: () => undefined }, options: {} }
  const info = { topicId, sourceId, sourceCwd: root, agent } as unknown as TopicAgentInfo
  const fold = (e: SessionEvent) => { evidence.fold.appended(topicId, e); papers.fold.appended(topicId, e) }
  let calls = 0
  const call = async (name: string, args: Record<string, unknown>) => {
    const tool = tools.get(name)!, callId = `p${calls++}`
    const value = await tool.execute(args, { agent, signal } as unknown as Parameters<typeof tool.execute>[1])
    assert(typeof value === 'string')
    const meta = tool.output.presentationMeta!(args, value)
    fold(event('tool/call', { name, callId, arguments: JSON.stringify(args) }))
    fold(event('tool/result', { message: { toolCallId: callId }, meta }))
    return { body: JSON.parse(messageText(tool.output.render(args, value))), meta: meta as Record<string, unknown> | null }
  }
  const frames: PaperFrame[] = []
  const stopFollow = new AbortController()
  const follow = sets.follow(edition, address => papers.live(address), stopFollow.signal)
  const pump = (async () => { for await (const frame of follow) frames.push(frame) })()
  return { stopFollow, book, views, runs, cancels, dropped, noted, host, evidence, sets, papers, tools, ctx, info, fold, call, frames, follow, pump,
    preStep: () => preStep!, setup: () => papers.install(ctx, info) }
}

test('a run the model starts itself: opened document, the guide once, marks persist with their run, a restart leaves it stopped', async () => {
  await temporary('spoken', async root => {
    const c = await conversation(root)
    {
      c.evidence.fold.restored(topicId, []); c.papers.fold.restored(topicId, [])
      c.setup()
      c.fold(start)
      // Without an opened document the tools say what to do.
      assert.match((await c.call('paper_page', { page: 1 })).body.message, /citer_open/u)
      const { doc, link } = await c.evidence.open(topicId, sourceId, c.book as never, signal)
      c.fold(event('tool/call', { name: 'citer_open', callId: 'o1' }))
      c.fold(event('tool/result', { message: { toolCallId: 'o1' }, meta: { kind: 'reader-open', link, doc, documentId: edition.documentId,
        revision: edition.revision, title: edition.title, format: 'pdf' } }))
      const first = await c.call('paper_page', { page: 2 })
      assert.match(first.body.guide, /paper_note/u); assert.equal(first.meta?.kind, 'paper-read'); assert.equal(first.meta?.run, undefined)
      assert.equal(c.runs.length, 0)
      const second = await c.call('paper_page', { page: 3, doc })
      assert.equal(second.body.guide, undefined)
      const marked = await c.call('paper_note', { page: 2, notes: [good] })
      assert.equal(marked.body.accepted, 1)
      const run = marked.meta?.run as { id: string; kind: string }
      assert.equal(run.kind, 'notes'); assert.equal(c.runs[0]?.id, run.id)
      // A turn may also compare the same document: that is a second run, never a refusal.
      assert.equal((await c.call('paper_code', { page: 3, pairs: [] })).body.error, 'INVALID_ARGUMENT')
      assert.equal(c.runs.length, 1, 'an invalid call leaves no empty run behind')
      // Followers hear of the marks after the file has them.
      await until(() => c.frames.some(f => f.type === 'notes' && f.id === run.id)); await c.sets.settle()
      const file = join(root, topicId, 'paper', `${run.id}.json`)
      const saved = paperSetSchema.parse(JSON.parse(await readFile(file, 'utf8')))
      assert.equal(saved.state, 'writing'); assert.deepEqual(saved.done, [2]); assert.equal(saved.notes.length, 1)
      assert.deepEqual(saved.selectedPages, [2, 3])
      assert(c.frames.some(f => f.type === 'notes' && f.id === run.id))
      assert(c.papers.live({ topicId, id: run.id }))
      // The Host restarts in the middle of the turn: the log rebuilds the set, and the run is stopped; nothing is sent.
      const logged = [start, event('tool/call', { name: 'paper_note', callId: 'n' }),
        event('tool/result', { message: { toolCallId: 'n' }, meta: marked.meta })]
      c.papers.fold.released(topicId)
      await rm(file)
      c.runs.length = 0
      c.papers.fold.restored(topicId, logged)
      await until(async () => c.runs.length === 1 && JSON.parse(await readFile(file, 'utf8')).state === 'stopped')
      const restored = paperSetSchema.parse(JSON.parse(await readFile(file, 'utf8')))
      assert.equal(restored.state, 'stopped'); assert.deepEqual(restored.done, [2]); assert.equal(c.runs.length, 1)
      assert.equal(c.papers.live({ topicId, id: run.id }), false); assert.deepEqual(c.cancels, [])
      // The owner removes the run; restoring the Topic from the same log must not bring it back.
      await c.sets.removeRun({ topicId, id: run.id }); await c.host.removePaperRun(topicId, run.id)
      c.papers.fold.released(topicId)
      c.papers.fold.restored(topicId, logged)
      await new Promise(resolve => setTimeout(resolve, 30)); await c.sets.settle()
      assert.equal(c.runs.length, 0); await assert.rejects(stat(file))
      // A crash between the tombstone and the index left the entry behind: the restore drops it.
      c.runs.push({ id: run.id, kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [2, 2], createdAt: 0 })
      c.papers.fold.released(topicId)
      c.papers.fold.restored(topicId, logged)
      await until(() => c.runs.length === 0); await c.sets.settle()
      assert.equal(c.runs.length, 0); await assert.rejects(stat(file))
    }
    c.stopFollow.abort(); await c.pump
  })
})

test('the document a Topic is about needs no opening first; a Topic of an older release learns it from its run when it opens', async () => {
  await temporary('own', async root => {
    const c = await conversation(root)
    const run = { id: topicId, kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [1, 1], createdAt: 0 } as PaperRunEntry
    let document: unknown
    Object.assign(c.host, { topic: () => ({ sourceId, title: 'Talk', ...(document ? { document } : {}) }), noteDocument: (_id: string, doc: unknown) => { document = doc } })
    c.runs.push(run)
    c.evidence.fold.restored(topicId, []); c.papers.fold.restored(topicId, [])
    await c.papers.feature().setup!(c.ctx, c.info)
    assert.deepEqual(document, { documentId: edition.documentId, revision: edition.revision, title: edition.title })
    c.fold(start)
    assert.equal((await c.call('paper_note', { page: 2, notes: [good] })).body.accepted, 1); assert.equal(c.runs.length, 2)
    c.stopFollow.abort(); await c.pump
  })
})

test('a click run: the notice follows its own message with the whole record, no token limit, other pages allowed, a stale click ends', async () => {
  await temporary('click', async root => {
    const c = await conversation(root)
    c.evidence.fold.restored(topicId, []); c.papers.fold.restored(topicId, [])
    c.setup()
    const id = randomUUID(), messageId = randomUUID()
    const click: ClickRecord = { id, requestId: randomUUID(), kind: 'notes', documentId: edition.documentId, revision: edition.revision,
      title: edition.title, pages: [3, 4], limit: 60_000, createdAt: 1 }
    await c.sets.initialize({ topicId, id }, click, 1)
    await c.host.addPaperRun(topicId, { id, kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [3, 4], createdAt: 1 })
    c.papers.expect(topicId, messageId, click)
    assert(c.papers.live({ topicId, id })); assert.deepEqual(c.papers.running('notes', edition.documentId, edition.revision), { topicId, id })
    const user = { id: messageId, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '请标出第 3–4 页的重点。' }] } as unknown as UserMessage
    const decision = await c.preStep()({ signal }, async () => ({ kind: 'continue', messages: [user] })) as { messages: UserMessage[] }
    const notice = decision.messages[1]!
    assert.equal(notice.source.kind, 'citeciter-paper')
    assert.deepEqual((notice.source as { run?: unknown }).run, click)
    assert.match(messageText(notice.content), /physical pages 3 through 4/u); assert.match(messageText(notice.content), /verbatim/u)
    c.fold(start); c.fold(event('user/message', user)); c.fold(event('user/message', notice))
    assert.doesNotMatch(messageText(notice.content), /Paper grant|each page once|at most three/u)
    // paper_page without doc works on the click's run; a page the click did not name is read too.
    assert.equal((await c.call('paper_page', { page: 5 })).body.error, undefined)
    const read = await c.call('paper_page', { page: 3 })
    assert.equal((read.meta?.run as { id: string }).id, id); assert.equal(read.body.guide, undefined)
    c.fold(event('assistant/message', { usage: { inputTokens: 700_000, outputTokens: 10 } }))
    assert.deepEqual(c.cancels, []); assert(c.papers.live({ topicId, id }), 'an old record\'s limit stops nothing')
    // A click whose message never started a turn with its notice ends when that turn ends.
    const other = randomUUID(), late = randomUUID()
    const second: ClickRecord = { ...click, id: other }
    await c.sets.initialize({ topicId, id: other }, second, 2)
    await c.host.addPaperRun(topicId, { id: other, kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [3, 4], createdAt: 2 })
    c.papers.expect(topicId, late, second)
    c.fold(event('turn/end', { reason: { kind: 'aborted' } }))
    assert.equal(c.papers.live({ topicId, id: other }), false)
    const saved = async (run: string) => paperSetSchema.parse(JSON.parse(await readFile(join(root, topicId, 'paper', `${run}.json`), 'utf8')))
    await until(async () => (await saved(other)).state === 'stopped' && (await saved(id)).state === 'stopped')
    const stale = await saved(other)
    assert.equal(stale.state, 'stopped')
    const limited = await saved(id)
    assert.equal(limited.state, 'stopped'); assert.equal(limited.reason, undefined); assert.equal(limited.tokens, 700_010)
    // 停止 before the notice is in drops the queued message too, so it never runs without its notice.
    const third = randomUUID()
    c.papers.expect(topicId, randomUUID(), { ...click, id: third })
    assert(c.papers.stop({ topicId, id: third }))
    assert.deepEqual(c.dropped, ['user']); assert.equal(c.papers.live({ topicId, id: third }), false)
    // Removing a run leaves the Topic and tells followers.
    await c.sets.removeRun({ topicId, id })
    await until(() => c.frames.some(f => f.type === 'remove' && f.id === id))
    assert(c.frames.some(f => f.type === 'remove' && f.id === id))
    c.stopFollow.abort(); await c.pump
  })
})

test('a comparison as Flash writes it is accepted; refusals name the field, any number of corrections, the end names the reason', async () => {
  await temporary('compare', async root => {
    const c = await conversation(root)
    c.evidence.fold.restored(topicId, []); c.papers.fold.restored(topicId, [])
    c.setup()
    await mkdir(join(root, 'sim'))
    await writeFile(join(root, 'sim', 'run.py'), 'from sim.world import World\n\n\ndef main():\n    World().step()\n')
    const begin = async () => {
      const id = randomUUID()
      const click: ClickRecord = { id, requestId: randomUUID(), kind: 'code', documentId: edition.documentId, revision: edition.revision,
        title: edition.title, pages: [1, 1], limit: 200_000, createdAt: 1 }
      await c.sets.initialize({ topicId, id }, click, 1)
      await c.host.addPaperRun(topicId, { id, kind: 'code', documentId: edition.documentId, revision: edition.revision, pages: [1, 1], createdAt: 1 })
      c.fold(start)
      c.fold(event('user/message', { id: randomUUID(), role: 'user', content: [], source: { kind: 'citeciter-paper', requestId: click.requestId, run: click, form: 'notice' } }))
      return async () => {
        const saved = async () => paperSetSchema.parse(JSON.parse(await readFile(join(root, topicId, 'paper', `${id}.json`), 'utf8')))
        await until(async () => (await saved()).state !== 'writing')
        return saved()
      }
    }
    const end = () => c.fold(event('turn/end', { reason: { kind: 'completed' } }))
    const where = { lines: [1], quote: 'First value', text: '说明' }
    const same = { ...where, title: '入口一致', verdict: 'same',
      code: [{ path: 'sim/run.py', from: 1, to: 5, marks: [{ line: 5, part: 'World().step()', label: '唯一一次调用' }] }] }
    const missing = { ...where, title: '增益在代码里找不到', verdict: 'missing', code: [] }
    const shapeless = { ...same, code: [{ from: 4, line: 4, label: 'main', part: 'def main():' }] }

    // It searches before it opens the page, writes the line's words as `part`, and adds a summary beside the pairs.
    const accepted = await begin()
    c.fold(event('tool/call', { name: 'read', callId: 'r1', arguments: JSON.stringify({ file_path: join('sim', 'run.py') }) }))
    c.fold(event('tool/result', { message: { toolCallId: 'r1' } }))
    await c.call('paper_page', { page: 1 })
    const all = await c.call('paper_code', { page: 1, pairs: [same, missing], text: '本页已对照完成。' })
    assert.deepEqual(all.body, { page: 1, accepted: 2, refused: [] })
    assert.equal((await c.call('paper_code', { page: 1, none: true })).body.error, undefined, 'a page may be sent again')
    end()
    const set = await accepted()
    assert.equal(set.state, 'ready'); assert.equal(set.reason, undefined)
    assert.equal(set.pairs[0]!.code[0]!.marks[0]!.part, 0, 'without parts the line belongs to the whole passage')
    assert.deepEqual(set.pairs[1]!.searched, ['sim/run.py'])

    // Refusals say which field; "not in the code" needs no read; corrections go on as long as the model likes, nothing cancels.
    const looping = await begin()
    const step = (name: string, args: Record<string, unknown>) => { c.fold(event('assistant/message', { usage: { inputTokens: 1, outputTokens: 1 } })); return c.call(name, args) }
    const first = await step('paper_code', { page: 1, pairs: [shapeless, missing] })
    assert.match(first.body.refused[0].reason, /code\.0\.path: expected string/u)
    assert.equal(first.body.accepted, 1, '"missing" is accepted before any read')
    assert.match((await step('paper_code', { page: 1, pairs: [{ ...same, parts: [{ label: '增益', lines: [1], quote: 'First value' }] }] })).body.refused[0].reason, /part: give the index/u)
    for (let i = 0; i < 8; i++) assert.equal((await step('paper_code', { page: 1, pairs: [shapeless] })).body.error, undefined)
    assert.deepEqual(c.cancels, [])
    end()
    const kept = await looping()
    assert.equal(kept.state, 'ready'); assert.equal(kept.pairs.length, 1)

    // The model gives up by itself: the set says that nothing passed, or that no file could be read, not "nothing found".
    for (const [pair, reason] of [[shapeless, 'refused'], [{ ...same, code: [{ path: 'gone.py', from: 1, to: 1 }] }, 'files']] as const) {
      const ended = await begin()
      await c.call('paper_page', { page: 1 })
      assert.equal((await c.call('paper_code', { page: 1, pairs: [pair] })).body.accepted, 0)
      end()
      const result = await ended()
      assert.equal(result.state, 'failed'); assert.equal(result.reason, reason)
    }

    // A page refused once and then found empty is an answer: nothing on it is implemented.
    const corrected = await begin()
    await c.call('paper_page', { page: 1 }); await c.call('paper_code', { page: 1, pairs: [shapeless] })
    assert.equal((await c.call('paper_code', { page: 1, none: true })).body.accepted, 0)
    end()
    const none = await corrected()
    assert.equal(none.state, 'ready'); assert.equal(none.reason, undefined)
    c.stopFollow.abort(); await c.pump
  })
})

test('several pages refused at once: the run goes on and every page may still be corrected', async () => {
  await temporary('batch', async root => {
    const c = await conversation(root)
    c.evidence.fold.restored(topicId, []); c.papers.fold.restored(topicId, [])
    c.setup()
    const id = randomUUID()
    const click: ClickRecord = { id, requestId: randomUUID(), kind: 'notes', documentId: edition.documentId, revision: edition.revision,
      title: edition.title, pages: [1, 8], limit: 200_000, createdAt: 1 }
    await c.sets.initialize({ topicId, id }, click, 1)
    await c.host.addPaperRun(topicId, { id, kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [1, 8], createdAt: 1 })
    c.fold(start)
    c.fold(event('user/message', { id: randomUUID(), role: 'user', content: [], source: { kind: 'citeciter-paper', requestId: click.requestId, run: click, form: 'notice' } }))
    const pages = Array.from({ length: 8 }, (_, i) => i + 1)
    const step = async (name: string, args: (page: number) => Record<string, unknown>) => {
      c.fold(event('assistant/message', { usage: { inputTokens: 1, outputTokens: 1 } }))
      const results = []
      for (const page of pages) results.push(await c.call(name, args(page)))
      return results
    }
    await step('paper_page', page => ({ page }))
    const refused = await step('paper_note', page => ({ page, notes: [{ ...good, kind: 'invented' }] }))
    assert(refused.every(item => /send them again/u.test(item.body.next))); assert.match(refused[0]!.body.refused[0].reason, /^Invalid note fields: kind: /u)
    assert.deepEqual(c.cancels, []); assert(c.papers.live({ topicId, id }))
    const marked = await step('paper_note', page => ({ page, notes: [good] }))
    assert(marked.every(item => item.body.accepted === 1))
    await c.sets.settle()
    c.stopFollow.abort(); await c.pump
  })
})

test('a Topic record keeps the model of its last step beside the one it was created with', () => {
  const record: TopicRecord = { version: 1, topicId, sourceId, sourceCwd: 'x', createdAt: 1, updatedAt: 1, archivedAt: null, title: { text: 'Talk', source: 'user' } }
  const chosen = withLastModel({ ...record, model: { provider: 'a', model: 'old' } }, { provider: 'b', model: 'new' })
  assert.deepEqual([chosen.model?.model, chosen.lastModel?.model], ['old', 'new'])
  assert.equal(withLastModel(chosen, { provider: 'b', model: 'new' }), chosen); assert.equal(withLastModel(chosen, { provider: 'b' }), chosen)
})

test('an old release drops TopicRecord.papers; loading rebuilds the index from the Topic\'s own sets', async () => {
  await temporary('recover', async root => {
    const store = new TopicStore(root)
    const record: TopicRecord = { version: 1, topicId, sourceId, sourceCwd: root, createdAt: 1, updatedAt: 1, archivedAt: null,
      title: { text: 'Talk', source: 'user' } }
    await store.write(record)
    const id = randomUUID()
    const host = { assetsDir: (t: string) => join(root, 'assets', t), topicRuns: () => [{ id, kind: 'notes', documentId: edition.documentId,
      revision: edition.revision, pages: [2, 2], createdAt: 5 }] } as unknown as TopicHost
    await new PaperSets(host).initialize({ topicId, id }, { kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [2, 2] }, 5)
    await writeFile(join(root, 'assets', topicId, 'paper', 'not-a-run.json'), '{}')
    const reported: number[] = []
    const [recovered] = await recoverRuns(root, store, [record], (_t, n) => reported.push(n))
    assert.deepEqual(recovered?.papers?.map(run => run.id), [id]); assert.deepEqual(reported, [1])
    const { records } = await store.load()
    assert.equal(records[0]?.papers?.[0]?.createdAt, 5)
    // A record that already has its index is left as it is; an old paper Topic keeps its first run beside the rebuilt ones.
    assert.equal((await recoverRuns(root, store, records, () => assert.fail()))[0], records[0])
    const paper = { requestId: randomUUID(), kind: 'notes' as const, documentId: edition.documentId, revision: edition.revision, pages: [1, 3] as [number, number] }
    const [both] = await recoverRuns(root, store, [{ ...record, paper }], () => {})
    assert.deepEqual([both?.paper, both?.papers?.map(run => run.id)], [paper, [id]])
  })
})

test('a removed run stays removed when an old release dropped the index and a crash left its set behind', async () => {
  await temporary('recover-removed', async root => {
    const store = new TopicStore(root)
    const record: TopicRecord = { version: 1, topicId, sourceId, sourceCwd: root, createdAt: 1, updatedAt: 1, archivedAt: null,
      title: { text: 'Talk', source: 'user' } }
    await store.write(record)
    const kept = randomUUID(), gone = randomUUID()
    const host = { assetsDir: (t: string) => join(root, 'assets', t), topicRuns: () => [] } as unknown as TopicHost
    const sets = new PaperSets(host)
    const grant: RunGrant = { kind: 'notes', documentId: edition.documentId, revision: edition.revision, pages: [2, 2] }
    await sets.initialize({ topicId, id: kept }, grant, 5)
    await sets.initialize({ topicId, id: gone }, grant, 6)
    // The tombstone is written before the set file goes; the crash comes in between.
    const folder = join(root, 'assets', topicId, 'paper')
    await writeFile(join(folder, 'removed.json'), JSON.stringify({ ids: [gone] }))
    const [recovered] = await recoverRuns(root, store, [record], () => {})
    assert.deepEqual(recovered?.papers?.map(run => run.id), [kept])
    // Without a readable tombstone list nothing is rebuilt, because any set might be a removed run.
    await writeFile(join(folder, 'removed.json'), '{')
    assert.equal((await recoverRuns(root, store, [record], () => assert.fail()))[0], record)
  })
})
test('a quoted passage opens its whole document: by its alias, by opening the file, in any message', async () => {
  await temporary('quoted', async root => {
    const c = await conversation(root)
    c.evidence.fold.restored(topicId, []); c.papers.fold.restored(topicId, [])
    let selection = 0
    Object.assign(c.book, { validate: async (value: unknown) => value })
    // Each selection ends with the space after its last word, as a drag often does; quoting drops that space.
    Object.assign(c.views, { importFile: async () => ({ book: c.book }), take: () => ({ anchor: anchor(edition, [pagePart(page(3), { start: selection++, end: 12 })]) }) })
    await readerFeature(c.views, c.evidence, c.host).setup!(c.ctx, c.info)
    const peer = { id: 'one', principal: { kind: 'owner' }, signal } as never
    let alias = ''
    const ask = async (own: string) => {
      const { quote } = await c.evidence.provider.prepare({ topicId, sourceId, peer, signal,
        input: { kind: 'document', intent: 'ask', selectionId: randomUUID(), label: 'Survey.pdf · 第 3 页' } })
      const message = { id: randomUUID(), role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: `> ${quote.replaceAll('\n', '\n> ')}\n\n${own}` }] } as unknown as UserMessage
      const quotes = quotesOf(messageText(message.content))
      assert.equal(quotes.length, 1); assert(!/\s$/u.test(quotes[0]!))
      const claims = await c.evidence.provider.claim({ topicId, sourceId, signal, message, claimed: new Set(), quotes })
      assert.equal(claims.length, 1); alias = (claims[0]!.record as unknown as { doc: string }).doc
      c.fold(start); c.fold(event('user/message', message)); c.fold(event('user/message', evidenceNotice(message.id, quotes, claims)))
    }
    await ask('这句话是什么意思？后面几页哪里给出了证据？')
    // The quote's alias reads every page, without the user asking in special words.
    assert.equal((await c.call('citer_read', { doc: alias, target: { first: 4, last: 6 } })).body.items.length, 3)
    assert.equal((await c.call('citer_read', { doc: 'Survey.pdf', target: { first: 7, last: 7 } })).body.items[0].at, 7, 'the title names the document')
    const whole = (await c.call('citer_open', { doc: alias, page: 4 })).body
    assert.match(whole.doc, /^D[0-9a-f]{8}$/u); assert.equal(c.evidence.opened(topicId).length, 1)
    assert.equal((await c.call('citer_open', { file: 'Survey.pdf' })).body.doc, whole.doc, 'opening the file again keeps its alias')
    // The page the user asked about also counts when the document is opened by file or by words.
    const at = await c.call('citer_open', { file: 'Survey.pdf', page: 5 })
    assert.equal(at.body.page, 5); assert.match(at.body.next, /"first":5/u)
    const beyond = await c.call('citer_open', { file: 'Survey.pdf', page: 900 })
    assert.equal(beyond.body.page, undefined); assert.match(beyond.body.note, /no page 900/u)
    // A dense page has more lines than one citation holds; the model still gets all of it, and a wrong argument is named.
    const text = Array.from({ length: 150 }, (_, i) => `line ${i} of a dense page\n`).join('')
    Object.assign(c.book, { read: async (n: number) => n !== 5 ? page(n) : { ...page(5, text), runs: Array.from({ length: 150 }, (_, i) => {
      const start = text.indexOf(`line ${i} `), top = 0.05 + (i % 75) * 0.012, left = i < 75 ? 0.08 : 0.55
      return { item: i, start, end: text.indexOf('\n', start) + 1, box: [left, top, left + 0.37, top + 0.01], dir: 'ltr', eol: true }
    }) } })
    const { doc } = c.evidence.opened(topicId)[0]!
    const read = await c.call('citer_read', { doc, target: { first: 5 } })
    assert.equal(read.body.items?.[0]?.text, text, JSON.stringify(read.body)); assert.match(read.body.items[0].link, /第 5 页/u)
    assert.match((await c.call('citer_read', { doc, target: { first: 1, last: 0 } })).body.message, /target/u)
    await ask('这句呢？'); assert.equal(c.evidence.opened(topicId).length, 1, 'a document the user had opened stays open')
    c.stopFollow.abort(); await c.pump
  })
})
