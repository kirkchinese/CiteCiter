import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import { PDF_PROJECTION, anchor, pagePart, pageLines, textHash, validateAnchor, type Edition, type PageShard } from '@citeciter/reader'
import { evidenceNotice, messageText } from '../src/host/evidence.ts'
import type { TopicAgentInfo, TopicHost } from '../src/host/feature.ts'
import { checkNotes, estimateTokens, pageBody, PAGE_BYTES, pageNumbers, usageLimit, within } from '../src/host/paper/notes.ts'
import { ReaderEvidence, TurnLedger } from '../src/host/reader/evidence.ts'
import { readerFeature } from '../src/host/reader/tools.ts'
import { PaperRun } from '../src/host/paper/run.ts'
import { PaperService } from '../src/host/paper/service.ts'
import { checkPairs, FileEvidence } from '../src/host/paper/code.ts'
import { PaperSets } from '../src/host/paper/sets.ts'
import { highlight } from '../src/host/code/highlight.ts'
import type { ReaderViews } from '../src/host/reader/views.ts'
import { paperRecordSchema, paperSetSchema, type PaperRecord, type PaperStart } from '../src/shared/paper.ts'

const signal = new AbortController().signal
const peer = { id: 'one', principal: { kind: 'owner' }, signal } as unknown as PeerScope
const edition: Edition = { schema: 2, documentId: randomUUID(), title: 'Book.pdf', revision: '1'.repeat(64), rendition: '1'.repeat(64),
  importedAt: 0, format: 'pdf', layout: 'fixed', projectionId: PDF_PROJECTION, bytes: 512, pageCount: 50, outlineState: 'none' }
const record: PaperRecord = { requestId: randomUUID(), documentId: edition.documentId, revision: edition.revision, pages: [3, 5], kind: 'notes' }
const topicId = 'session-paper', sourceId = 'session-source', handle = randomUUID()
const input: PaperStart = { handle, sourceId, kind: 'notes', requestId: record.requestId, pages: [3, 5], language: 'zh' }
function page(n: number, text = 'First value is −.25 and second value is 4.') : PageShard {
  return { page: n, view: [0, 0, 612, 792], userUnit: 1, rotate: 0, text, textHash: textHash(text), quality: 'text',
    runs: [{ item: 0, start: 0, end: text.length, box: [.1, .1, .9, .12], dir: 'ltr', eol: false,
      advances: Array.from({ length: text.length - 1 }, (_, i) => (i + 1) / text.length) }] }
}
function views() {
  const book = { edition, transient: false, stop: new AbortController(), async read(n: number) { return page(n) }, async measure(n: number) { return page(n) } }
  return { library: { async open(id: string, revision: string) { assert.equal(id, edition.documentId); assert.equal(revision, edition.revision); return book } },
    view: () => ({ book, sourceId, onClose: new AbortController() }) } as unknown as ReaderViews
}
const agent = { session: { id: topicId, requestHeader: () => undefined }, options: {} }
const topic = { topicId, sourceId, agent } as unknown as TopicAgentInfo
const event = (type: string, data: unknown) => ({ type, data }) as unknown as SessionEvent
const start = event('turn/start', { turn: 1 })
const notice = event('user/message', { source: { kind: 'citeciter-paper', requestId: record.requestId } })
const good = { lines: [1], quote: 'First value', kind: 'method', title: '先比较方向', text: '第一个数是 −.25。', weight: 1 }

test('check siblings independently; verify missing pictures, conflicting quantities and suspect glyphs', async () => {
  const p = page(3), rows = pageLines(p)
  const result = await checkNotes(edition, p, rows, true, [good, { ...good, kind: 'invented' }, { ...good, quote: 'not here' },
    { ...good, lines: [0, 10] }, { ...good, quote: 'value' }, { ...good, text: '25%' }])
  assert.equal(result.notes.length, 2); assert.deepEqual(result.refused.map(r => r.index), [1, 2, 3, 4])
  assert.equal(result.notes[0]?.verify, undefined); assert.equal(result.notes[1]?.verify, true)
  assert.equal((await checkNotes(edition, p, rows, false, [good])).notes[0]?.verify, true)
  p.runs[0]!.unreliable = true
  assert.equal((await checkNotes(edition, p, rows, true, [good])).notes[0]?.verify, true)
  const large = pageBody(page(3, '\\'.repeat(32_000)))
  assert.equal(large.visible.length, 0); assert(Buffer.byteLength(JSON.stringify(large.body)) < PAGE_BYTES)
  assert(estimateTokens(Array(15).fill('word'), true) > 15 * estimateTokens(['word'], true) / 2)
})

test('paper tools require the committed notice and their own agent, bound pages and one read; only a refusal allows a second read', async () => {
  const run = new PaperRun(record, views())
  const tools = new Map<string, ToolDefinition>()
  const ctx = { on() {}, get: () => undefined, tools: { register(t: ToolDefinition) { tools.set(t.name, t) } } } as unknown as Context
  run.install(ctx, topic)
  const call = async (name: string, args: Record<string, unknown>) => {
    const t = tools.get(name)!
    const value = await t.execute(args, { agent, signal } as unknown as Parameters<typeof t.execute>[1])
    assert(typeof value === 'string')
    return { body: JSON.parse(messageText(t.output.render(args, value))), meta: t.output.presentationMeta!(args, value) }
  }
  const read = (page: number) => call('paper_page', { page })
  run.fold(start)
  assert.equal((await read(3)).body.error, 'DENIED')
  run.fold(notice)
  assert.equal(JSON.parse(await run.execute(ctx, topic, 'read', { page: 3 }, 'other', signal)).body.error, 'DENIED')
  assert.equal((await read(2)).body.error, 'DENIED'); assert.equal((await read(6)).body.error, 'DENIED')
  assert.equal((await call('paper_note', { page: 3, none: true })).body.error, 'READ_PAGE_FIRST')
  const pages = await Promise.all([read(3), read(4), read(5), read(3)])
  assert(pages.slice(0, 3).every(r => r.body.lines[0].startsWith('1: ')))
  assert.equal(pages[3]!.body.error, 'PAGE_BUSY')
  assert.equal((await read(3)).body.error, 'PAGE_ALREADY_READ')
  const allBad = await call('paper_note', { page: 3, notes: [{ ...good, lines: [2] }] })
  assert.equal(allBad.body.retryRead, true); assert.equal(allBad.meta, null)
  assert((await read(3)).body.lines.length)
  const someBad = await call('paper_note', { page: 3, notes: [good, { ...good, lines: [2] }] })
  assert.equal(someBad.body.accepted, 1); assert.equal(someBad.body.refused.length, 1)
  const result = event('tool/result', { message: { toolCallId: 'id' }, meta: someBad.meta })
  assert.equal(run.fold(result), undefined)
  run.fold(event('tool/call', { name: 'paper_note', callId: 'id' }))
  assert.deepEqual(run.fold(result), someBad.meta); assert.equal(run.fold(result), undefined)
  assert.equal((await read(3)).body.error, 'DENIED')
  assert.equal((await call('paper_note', { page: 4, none: true })).body.accepted, 0)
  assert.equal(run.fold(event('turn/end', { reason: { kind: 'aborted' } })), 'stopped')
  assert.equal((await read(5)).body.error, 'DENIED')
})

test('click limits, live stream, stopping and deletion preserve only committed marks; cold baseline never leases an agent', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-test-'))
  let created = false, cancelled = 0
  const host = { ready: async () => {}, assetsDir: () => root,
    paperTopics: (id: string) => created && id === sourceId ? [{ topicId, paper: record }] : [],
    paperTopic: () => created ? record : undefined,
    resident: () => created ? { cancel() { cancelled++ } } : undefined,
    topicModel: async () => undefined,
    createSpecial: async (arg: Parameters<TopicHost['createSpecial']>[0]) => {
      assert.equal(arg.message, '请标出第 3–5 页的重点。')
      await arg.initialize(topicId); created = true
      return { accepted: true, topicId }
    } } as unknown as TopicHost
  const service = new PaperService({} as Context, host, views()), stream = service.follow(peer, { handle, sourceId }, signal)
  try {
    assert.throws(() => service.follow(peer, { handle, sourceId: 'other' }, signal))
    assert.deepEqual((await stream.next()).value, { type: 'baseline', sets: [] })
    assert.deepEqual(await service.start(peer, { ...input, pages: [1, 41] }, signal), { accepted: false, reason: 'too-many' })
    assert.equal(created, false)
    const estimate = await service.estimate(peer, input, signal)
    assert.equal(estimate.pagesWithoutText, 0); assert.equal(created, false)
    assert.deepEqual(await service.start(peer, input, signal), { accepted: true, topicId })
    assert.equal((await stream.next()).value?.type, 'set')
    const fold = service.feature.fold!
    fold.restored(topicId, [start, notice])
    const p = page(3), { notes } = await checkNotes(edition, p, pageLines(p), true, [good])
    fold.appended(topicId, event('tool/call', { name: 'paper_note', callId: 'id' }))
    fold.appended(topicId, event('tool/result', { message: { toolCallId: 'id' }, meta: { kind: 'paper-update', page: 3, notes, pairs: [] } }))
    assert.equal((await stream.next()).value?.type, 'set')
    assert.deepEqual((await stream.next()).value, { type: 'notes', topicId, notes })
    assert.deepEqual(await service.stop(topicId), { stopped: true }); assert.equal(cancelled, 1)
    assert.deepEqual(await service.stop(topicId), { stopped: false })
    assert.equal((await stream.next()).value?.type, 'set')
    const disk = paperSetSchema.parse(JSON.parse(await readFile(join(root, 'paper.json'), 'utf8')))
    assert.equal(disk.state, 'stopped'); assert.deepEqual(disk.notes, notes); assert.deepEqual(disk.done, [3])
    fold.released!(topicId)
    // Two complete replays of an old log against its saved projection must not duplicate marks.
    const events = [start, notice, event('tool/call', { name: 'paper_note', callId: 'id' }),
      event('tool/result', { message: { toolCallId: 'id' }, meta: { kind: 'paper-update', page: 3, notes, pairs: [] } }),
      event('turn/end', { reason: { kind: 'aborted' } })]
    fold.restored(topicId, events); fold.released!(topicId); fold.restored(topicId, events); fold.released!(topicId)
    const cold = service.follow(peer, { handle, sourceId }, signal)
    assert.deepEqual((await cold.next()).value, { type: 'baseline', sets: [disk] }); await cold.return(undefined)
    created = false; await service.feature.deleting!(topicId)
    assert.deepEqual((await stream.next()).value, { type: 'remove', topicId })
  } finally {
    await stream.return(undefined); await service.close()
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})

test('paper code resolves real lines, rejects traversal, fabricated files and marks; missing requires successful logged file evidence', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-code-'))
  try {
    await writeFile(join(root, 'step.ts'), 'const x = 4\nexport const y = -x\n')
    await writeFile(join(root, '.env'), 'PRIVATE=1\n')
    const files = new FileEvidence(), p = page(3)
    const check = (raw: unknown[]) => checkPairs(root, { selections: [] }, files, edition, p, pageLines(p), raw, signal, highlight)
    const match = { title: '符号', text: '对照数值符号', verdict: 'same', lines: [1], quote: 'First value',
      parts: [{ label: '数值', lines: [1], quote: 'First value' }] }
    const code = { path: 'step.ts', from: 1, to: 2, marks: [{ line: 2, part: 0, label: '取负' }] }
    const invalid = [{ path: '.env' }, { path: '../step.ts' }, { path: 'missing.ts' }, { from: 0 }, { to: 3 }, { to: 121 },
      { marks: [{ line: 3, label: '越界' }] }, { rows: [{ text: 'fake' }] }]
    const checked = await check([{ ...match, code: [code] }, ...invalid.map(diff => ({ ...match, code: [{ ...code, ...diff }] }))])
    assert.equal(checked.pairs.length, 1); assert.equal(checked.refused.length, invalid.length)
    const invented = await check([{ ...match, code: [code], quote: 'Absent from the text' }])
    assert.equal(invented.pairs.length, 0); assert.match(invented.refused[0]!.reason, /Quote not found/u)
    const [block] = checked.pairs[0]!.code
    assert.equal(block!.rows[1]?.text, 'export const y = -x'); assert(block!.rows[1]?.tokens?.length)
    assert.equal(checked.pairs[0]!.parts[0]!.boxes.length, 1)
    const absent = { label: 'unverified', lines: [1], quote: 'not here' }
    const both = { ...code, marks: [{ line: 1, part: 0, label: 'x'.repeat(60) }, { line: 2, part: 1, label: 'take negative' }] }
    const repaired = await check([
      { ...match, parts: [], code: [code] }, { ...match, parts: [absent], code: [code] },
      { ...match, parts: [absent, match.parts[0]], code: [both] },
      { ...match, parts: [{ ...absent, quote: 'second value' }], code: [code] },
      { ...match, parts: [absent], quote: 'not here', code: [code] },
      { ...match, parts: [absent], code: [{ ...code, to: 12 }] },
    ])
    assert.equal(repaired.pairs.length, 4); assert.equal(repaired.refused.length, 2)
    for (const i of [0, 1, 3]) {
      const recovered = repaired.pairs[i]!, source = recovered.place!.anchor.parts[0]!
      assert(source.kind === 'page'); assert.equal(source.quote?.exact, p.text)
      assert.deepEqual(recovered.parts[0]?.boxes, pagePart(p, { start: 0, end: match.quote.length }).boxes)
      assert.equal(recovered.code[0]?.marks[0]?.part, 0)
    }
    assert.deepEqual(repaired.pairs[2]!.code[0]!.marks, [
      { line: 1, label: 'x'.repeat(39) + '…' }, { line: 2, part: 0, label: 'take negative' },
    ])
    const paper: PaperRecord = { ...record, kind: 'code', pages: [3, 3] }
    const host = { ready: async () => {}, assetsDir: () => root, paperTopic: () => paper, paperTopics: () => [{ topicId, paper }] } as unknown as TopicHost
    const sets = new PaperSets(host)
    await sets.initialize(topicId, paper)
    await sets.apply(topicId, [{ kind: 'paper-update', page: 3, notes: [], pairs: checked.pairs }], 'ready')
    await writeFile(join(root, 'step.ts'), 'changed since comparison\n')
    const cold = new PaperSets(host).follow(sourceId, edition, signal)
    const first = (await cold.next()).value
    assert(first?.type === 'baseline'); assert.equal(first.sets[0]?.state, 'ready')
    assert.deepEqual(first.sets[0]?.pairs, checked.pairs); await cold.return(undefined)
    const missing = { ...match, verdict: 'missing' }
    assert.equal((await check([missing])).pairs.length, 0)
    const read = event('tool/call', { name: 'read', callId: 'read1', arguments: JSON.stringify({ file_path: 'step.ts' }) })
    files.fold(read); files.fold(event('tool/result', { message: { toolCallId: 'read1', isError: true } }))
    assert.equal((await check([missing])).pairs.length, 0)
    files.fold(read); files.fold(event('tool/result', { message: { toolCallId: 'read1' } }))
    assert.deepEqual((await check([missing])).pairs[0]?.searched, ['step.ts'])
    assert.equal((await check([{ ...missing, searched: ['made-up.ts'] }])).pairs.length, 0)
    files.fold(start)
    files.fold(event('tool/call', { name: 'grep', callId: 'grep1', arguments: '{}' }))
    files.fold(event('tool/result', { message: { toolCallId: 'grep1' }, meta: { shape: 'matches', files: [{ path: '.env' }, { path: 'step.ts' }] } }))
    assert.deepEqual((await check([missing])).pairs[0]?.searched, ['step.ts'])
  } finally {
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})

test('paper marks finish sentences but not abbreviations, statistics, hyphens or neighboring paragraphs', async () => {
  const build = (lines: string[], indent = 0): PageShard => {
    const text = lines.join('\n'), p = page(3, text)
    let pos = 0
    p.runs = lines.map((line, item) => {
      const start = pos, end = start + line.length, left = item ? .08 + indent : .08
      pos = end + 1
      return { start, end, item, dir: 'ltr', eol: item + 1 < lines.length, box: [left, .2 + item * .015, left + .38, .212 + item * .015],
        advances: Array.from({ length: line.length - 1 }, (_, i) => (i + 1) / line.length) }
    })
    return p
  }
  const mark = async (p: PageShard, quote: string, number = 1, count = Infinity) => {
    const result = await checkNotes(edition, p, pageLines(p).slice(0, count), true, [{ ...good, lines: [number], quote, text: '0.25' }])
    assert.equal(result.refused.length, 0)
    const n = result.notes[0]!
    await validateAnchor(n.place.anchor, edition, () => p)
    return { text: n.place.anchor.parts[0]!.quote!.exact, verify: n.verify }
  }
  const stats = 'A. Smith et al. compare Fig. 1 vs. Fig. 2, i.e. the statistic in Eq. (3), e.g. p = .02.'
  assert.equal((await mark(build([`Prior. ${stats} Next.`]), 'the statistic')).text, stats)
  assert.equal((await mark(build([`Prior. ${stats} Next.`]), 'A. Smith et al.')).text, stats)
  const text = ['In this condition the esti-', 'mate was 0.25. A new paragraph follows.']
  assert.deepEqual(await mark(build(text), 'this condition'), { text: 'In this condition the esti-\nmate was 0.25.', verify: undefined })
  assert.equal((await mark(build(text), text[0]!, 1, 1)).text, text[0])
  for (const gap of [.02, .45]) assert.equal((await mark(build(text, gap), text[0]!)).text, text[0])
  for (const separator of ['Results', 'Table 1. Summary', 'Figure 1. Chart', '0.1 0.2 0.3'])
    assert.equal((await mark(build([text[0]!, separator, text[1]!]), text[0]!)).text, text[0])
  const bridge = ['social interaction for Facebook use. In contrast to Facebook use,', 'direct contact did not predict a decrease.']
  assert.equal((await mark(build(bridge), bridge[0]!)).text, 'In contrast to Facebook use,\ndirect contact did not predict a decrease.')
  const whole = 'The comparison is complete.'
  assert.equal((await mark(build([`Note. ${whole} Another point.`]), whole)).text, whole)
  const number = ['The content evolved. At over', '3,000 pages, the book outgrew one volume.']
  assert.equal((await mark(build(number), number[1]!, 2)).text, `At over\n${number[1]}`)
  assert.equal((await mark(build(['It took weeks. 168 minutes were enough.']), '168 minutes were enough.')).text, '168 minutes were enough.')
  assert.equal((await mark(build(['首先求和；再除以样本数。最后比较！']), '除以')).text, '再除以样本数。')
  assert.equal((await mark(build(['原文' + '长'.repeat(170) + '结束。']), '原文')).text, '原文')
  assert.equal((await mark(build(['Model ' + 'long '.repeat(100) + 'ends.']), 'Model')).text, 'Model')
})

test('picked pages are a sparse grant, not the supplied range; no gap read, estimate, search, citation or forged cross-page selection', async () => {
  const paper: PaperRecord = { ...record, kind: 'code', pages: [2, 30], selectedPages: [2, 30] }
  assert.equal(within(paper, 15), false); assert.deepEqual(pageNumbers(paper), [2, 30])
  assert.deepEqual(pageNumbers(record), [3, 4, 5]); assert.equal(within(record, 4), true)
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-picks-'))
  try {
    const calls: number[] = [], book = { edition, transient: false, stop: new AbortController(),
      async read(n: number) { calls.push(n); return page(n, n === 15 ? 'Secret middle page' : undefined) },
      validate: async (value: ReturnType<typeof anchor>) => validateAnchor(value, edition, n => page(Number(n))) }
    const ids: string[] = [randomUUID(), randomUUID(), randomUUID()]
    const selection = (n: number) => anchor(edition, [pagePart(page(n), { start: 0, end: 5 })])
    const peek = (_peer: unknown, _source: string, id: string) => ({ anchor: selection([30, 2, 30][ids.indexOf(id)] ?? 15) })
    let currentRoot: string | undefined
    const reader = { view: () => ({ book, sourceId, onClose: new AbortController() }), peek, take: peek,
      workspace: { scopeOf: async () => currentRoot ? { workspaceRoot: currentRoot } : undefined },
      library: { open: async () => book } } as unknown as ReaderViews
    let stored: PaperRecord | undefined
    const host = { ready: async () => {}, assetsDir: () => root, paperTopics: () => [], paperTopic: () => stored, topicModel: async () => undefined,
      createSpecial: async (arg: Parameters<TopicHost['createSpecial']>[0]) => {
        assert.equal(arg.message, '请把第 2、30 页的内容与代码实现对照起来。')
        assert.equal(arg.cwd, root)
        stored = arg.paper; await arg.initialize(topicId); return { accepted: true, topicId }
      } } as unknown as TopicHost
    const service = new PaperService({ sessions: { get: () => ({ header: { cwd: cache } }) }, get: () => undefined } as unknown as Context, host, reader)
    const request: PaperStart = { ...input, kind: 'code', pages: [1, 50], selections: ids }
    const estimate = await service.estimate(peer, request, signal); assert.deepEqual(calls, [2, 30])
    assert.deepEqual(await service.start(peer, request, signal), { accepted: false, reason: 'workspace-unavailable' })
    assert.equal(stored, undefined)
    currentRoot = root
    assert.equal((await service.folders(sourceId, signal)).root, root.slice(cache.length).replace(/^[\\/]/u, ''))
    assert.deepEqual(await service.start(peer, request, signal), { accepted: true, topicId })
    assert.deepEqual(stored, { ...paper, estimatedTokens: estimate.tokens, limit: estimate.limit })
    const run = new PaperRun(paper, reader)
    run.fold(start); run.fold(notice)
    const ctx = { get: () => undefined } as unknown as Context
    assert.match(await run.execute(ctx, topic, 'read', { page: 15 }, topicId, signal), /only pages 2, 30/u)
    assert(!calls.includes(15))
    const evidence = new ReaderEvidence(host, reader)
    await assert.rejects(evidence.provider.prepare({ topicId, sourceId, input: { kind: 'document', intent: 'ask', selectionId: randomUUID() }, peer, signal }), /outside paper grant/u)
    const prepared = await evidence.provider.prepare({ topicId, sourceId, input: { kind: 'document', intent: 'ask', selectionId: ids[1] }, peer, signal })
    const message = { id: 'm1', source: { kind: 'user' }, content: [{ type: 'text', text: `> ${prepared.quote.replaceAll('\n', '\n> ')}` }] } as unknown as UserMessage
    const claims = await evidence.provider.claim({ topicId, sourceId, signal, message, claimed: new Set(), quotes: [prepared.quote] })
    assert.equal(claims.length, 1)
    evidence.fold.restored(topicId, [start, event('user/message', message), event('user/message', evidenceNotice('m1', [prepared.quote], claims))])
    const tools = new Map<string, ToolDefinition>()
    const registry = { tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } } } as unknown as Context
    await readerFeature(reader, evidence).setup!(registry, topic)
    const find = tools.get('citer_find')!
    const search = await find.execute({ doc: claims[0]!.record.doc, query: 'Secret', within: { first: 15 } },
      { agent, signal } as unknown as Parameters<typeof find.execute>[1])
    assert(typeof search === 'string'); assert.match(search, /DENIED/u); assert(!search.includes('Secret')); assert(!calls.includes(15))
    const sets = new PaperSets(host)
    await sets.apply(topicId, [2, 15, 30].map(n => ({ kind: 'paper-update', page: n, notes: [], pairs: [] })), 'ready')
    const set = paperSetSchema.parse(JSON.parse(await readFile(join(root, 'paper.json'), 'utf8')))
    assert.equal(set.state, 'ready'); assert.deepEqual(set.done, [2, 30])
    const adjacent = anchor(edition, [selection(2).parts[0]!, selection(3).parts[0]!])
    assert.throws(() => anchor(edition, [selection(2).parts[0]!, selection(30).parts[0]!]))
    await writeFile(join(root, 'a.ts'), 'const n = 4\n')
    const check = (grant: PaperRecord) => checkPairs(root, { selections: [adjacent] }, new FileEvidence(), edition, page(2), pageLines(page(2)),
      [{ selection: 1, title: 'First', text: 'Compare', verdict: 'same', code: [{ path: 'a.ts', from: 1, to: 1 }] }], signal, highlight,
      n => typeof n === 'number' && within(grant, n) ? page(n) : undefined)
    assert.equal((await check(paper)).pairs.length, 0)
    assert.equal((await check({ ...paper, pages: [2, 3], selectedPages: [2, 3] })).pairs[0]?.place?.anchor.parts.length, 2)
    await service.close()
  } finally {
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})

test('only the initial turn spends its immutable paper limit; old records and follow-ups have no brake', async () => {
  const usage = (totalTokens: number) => event('assistant/message', { usage: { totalTokens } })
  const old = paperRecordSchema.parse(record)
  assert.equal(old.limit, undefined)
  for (const kind of ['notes', 'code'] as const) {
    const prior = new PaperRun({ ...old, kind }, views())
    prior.fold(start); prior.fold(notice); assert.equal(prior.fold(usage(900_000)), undefined)
    const limit = usageLimit(24_000); assert.equal(limit, 72_000); assert.equal(usageLimit(19_200), 60_000)
    const current = new PaperRun({ ...record, kind, estimatedTokens: 24_000, limit }, views())
    current.fold(start); current.fold(notice); current.fold(usage(40_000))
    assert.equal(current.fold(usage(32_000)), undefined); assert(current.active)
    assert.equal(current.fold(usage(1)), 'stopped'); assert.equal(current.reason, 'budget'); assert(!current.active)
    assert.equal(current.fold(event('turn/end', { reason: { kind: 'aborted' } })), undefined)
    const done = new PaperRun({ ...record, kind, limit }, views())
    done.fold(start); done.fold(notice); done.fold(usage(10_000)); done.fold(event('turn/end', { reason: { kind: 'completed' } }))
    done.fold(start); assert.equal(done.fold(usage(100_000)), undefined); assert.equal(done.reason, undefined)
  }
})

test('only the marking turn blocks ordinary reader tools, before a grant lookup or an image request', async () => {
  for (const kind of ['notes', 'code'] as const) {
    const ledger = new TurnLedger(), run = new PaperRun({ ...record, kind }, views())
    let lookups = 0
    const evidence = { ledger: () => ledger, grant: async () => { lookups++; return undefined }, soleAlias: () => undefined } as unknown as ReaderEvidence
    const tools = new Map<string, ToolDefinition>()
    const registry = { tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } } } as unknown as Context
    await readerFeature(views(), evidence, () => run).setup!(registry, topic)
    run.fold(start); run.fold(notice)
    const call = async (name: string) => {
      const tool = tools.get(name)!
      const value = await tool.execute({ doc: 'D3', ...(name === 'citer_find' && { query: 'mood' }) },
        { agent, signal } as unknown as Parameters<typeof tool.execute>[1])
      assert(typeof value === 'string'); return messageText(tool.output.render({}, value))
    }
    for (const name of ['citer_outline', 'citer_read', 'citer_find', 'citer_image']) assert.match(await call(name), /paper_page/u)
    assert.equal(lookups, 0); assert.equal(ledger.calls, 6)
    run.fold(event('turn/end', { reason: { kind: 'completed' } }))
    assert.match(await call('citer_image'), /DENIED/u)
    assert.equal(lookups, 1); assert.equal(ledger.calls, 5)
  }
})

test('crossing the threshold cancels one live turn, preserves earlier evidence and never cancels while restoring the log', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-brake-'))
  const current = { ...record, estimatedTokens: 18000, limit: usageLimit(18000) }
  const cancels: string[] = []
  const host = { ready: async () => {}, paperTopic: () => current, paperTopics: () => [{ topicId, paper: current }],
    resident: () => ({ cancel: (cause: { reason: string }) => cancels.push(cause.reason) }), assetsDir: () => root } as unknown as TopicHost
  const service = new PaperService({} as Context, host, views())
  try {
    await new PaperSets(host).initialize(topicId, current)
    const p = page(3), { notes } = await checkNotes(edition, p, pageLines(p), true, [good])
    const fold = service.feature.fold!
    const events = [start, notice, event('tool/call', { name: 'paper_note', callId: 'n1' }),
      event('tool/result', { message: { toolCallId: 'n1' }, meta: { kind: 'paper-update', page: 3, notes, pairs: [] } }),
      event('assistant/message', { usage: { totalTokens: 60_001 } }), event('turn/end', { reason: { kind: 'aborted' } })]
    fold.restored(topicId, [])
    for (const e of events) fold.appended(topicId, e)
    assert.deepEqual(cancels, ['budget'])
    fold.released!(topicId); fold.restored(topicId, events)
    const stream = service.follow(peer, { handle, sourceId }, signal), data = (await stream.next()).value
    assert(data?.type === 'baseline'); const set = data.sets[0]!
    assert.equal(set.state, 'stopped'); assert.equal(set.reason, 'budget'); assert.equal(set.limit, 60_000)
    assert.deepEqual(set.notes, notes); assert.deepEqual(cancels, ['budget'])
    await stream.return(undefined)
  } finally {
    await service.close(); assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})

test('two unavailable-path submissions stop comparison; a completed empty search is not a failed comparison', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-stop-'))
  const paper: PaperRecord = { ...record, kind: 'code', limit: 60_000, folder: 'impl' }
  const run = new PaperRun(paper, views())
  const ctx = { get: () => undefined, on() {}, tools: { register() {} } } as unknown as Context
  const info = { ...topic, sourceCwd: root }
  try {
    run.install(ctx, info, { selections: [] }); run.fold(start); run.fold(notice)
    const missing = { title: 'example', text: 'description', verdict: 'extra', code: [{ path: 'unavailable.ts', from: 1, to: 1 }] }
    for (const callId of ['first', 'second']) {
      await run.execute(ctx, info, 'read', { page: 3 }, topicId, signal)
      const result = JSON.parse(await run.execute(ctx, info, 'code', { page: 3, pairs: [missing] }, topicId, signal))
      assert.equal(result.update.kind, 'paper-files')
      run.fold(event('tool/call', { callId, name: 'paper_code' }))
      const outcome = run.fold(event('tool/result', { message: { toolCallId: callId }, meta: result.update }))
      assert.equal(outcome, callId === 'first' ? undefined : 'failed')
    }
    assert.equal(run.reason, 'files'); assert.equal(run.active, false)
    const host = { assetsDir: () => root, paperTopic: () => paper } as unknown as TopicHost
    const sets = new PaperSets(host)
    await sets.initialize(topicId, paper); await sets.apply(topicId, [], 'failed', run.reason)
    const saved = async () => paperSetSchema.parse(JSON.parse(await readFile(join(root, 'paper.json'), 'utf8')))
    assert.equal((await saved()).reason, 'files'); assert.equal((await saved()).folder, 'impl')
    await sets.initialize(topicId, paper); await sets.apply(topicId, [], 'ready', undefined, async () => ['examined.ts'])
    const empty = await saved(); assert.deepEqual(empty.searched, ['examined.ts']); assert.equal(empty.state, 'ready')
    assert.equal(empty.limit, 60_000)
  } finally {
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})
