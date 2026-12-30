import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import { PDF_PROJECTION, anchor, pagePart, pageLines, textHash, validateAnchor, type Edition, type PageShard } from '@citeciter/reader'
import type { TopicAgentInfo, TopicHost } from '../src/host/feature.ts'
import { checkNotes, pageBody, PAGE_CHARS, pageNumbers, within } from '../src/host/paper/notes.ts'
import { ReaderEvidence } from '../src/host/reader/evidence.ts'
import { PageWork, stepTokens } from '../src/host/paper/run.ts'
import { PaperService } from '../src/host/paper/service.ts'
import { checkPairs, FileEvidence } from '../src/host/paper/code.ts'
import { PaperSets, type Delta } from '../src/host/paper/sets.ts'
import { highlight } from '../src/host/code/highlight.ts'
import type { ReaderViews } from '../src/host/reader/views.ts'
import { paperRecordSchema, paperSetSchema, type PaperRecord, type PaperRunEntry, type PaperStart } from '../src/shared/paper.ts'

const signal = new AbortController().signal
const peer = { id: 'one', principal: { kind: 'owner' }, signal } as unknown as PeerScope
const edition: Edition = { schema: 2, documentId: randomUUID(), title: 'Book.pdf', revision: '1'.repeat(64), rendition: '1'.repeat(64),
  importedAt: 0, format: 'pdf', layout: 'fixed', projectionId: PDF_PROJECTION, bytes: 512, pageCount: 50, outlineState: 'none' }
const record: PaperRecord = { requestId: randomUUID(), documentId: edition.documentId, revision: edition.revision, pages: [3, 5], kind: 'notes' }
const topicId = 'session-paper', sourceId = 'session-source', handle = randomUUID()
const input: PaperStart = { handle, sourceId, target: 'new', kind: 'notes', requestId: record.requestId, pages: [3, 5], language: 'zh' }
function page(n: number, text = 'First value is −.25 and second value is 4.') : PageShard {
  return { page: n, view: [0, 0, 612, 792], userUnit: 1, rotate: 0, text, textHash: textHash(text), quality: 'text',
    runs: [{ item: 0, start: 0, end: text.length, box: [.1, .1, .9, .12], dir: 'ltr', eol: false,
      advances: Array.from({ length: text.length - 1 }, (_, i) => (i + 1) / text.length) }] }
}
function views(texts: Record<number, string> = {}) {
  const book = { edition, transient: false, stop: new AbortController(), async read(n: number) { return page(n, texts[n]) }, async measure(n: number) { return page(n, texts[n]) } }
  return { library: { async open(id: string, revision: string) { assert.equal(id, edition.documentId); assert.equal(revision, edition.revision); return book } },
    view: () => ({ book, sourceId, onClose: new AbortController() }) } as unknown as ReaderViews
}
const agent = { session: { id: topicId, requestHeader: () => undefined }, options: {} }
const topic = { topicId, sourceId, agent } as unknown as TopicAgentInfo
const event = (type: string, data: unknown) => ({ type, data }) as unknown as SessionEvent
const start = event('turn/start', { turn: 1 })
const notice = event('user/message', { source: { kind: 'citeciter-paper', requestId: record.requestId } })
const good = { lines: [1], quote: 'First value', kind: 'method', title: '先比较方向', text: '第一个数是 −.25。', weight: 1 }
/** A host with one Topic and its runs, as the index and follow see it. */
function hostOf(root: string, runs: () => readonly PaperRunEntry[], extra: Record<string, unknown> = {}) {
  return { ready: async () => {}, assetsDir: () => root, paperRuns: () => runs().map(run => ({ topicId, sourceId, run })), topicRuns: runs,
    topic: () => undefined, onTopicChange: () => () => {}, documentTopic: () => undefined, ...extra } as unknown as TopicHost
}
/** One run of `kind` in the Topic, with its address, grant and index entry. */
function oneRun(kind: 'notes' | 'code', pages: [number, number], more: Partial<PaperRunEntry & PaperRecord> = {}) {
  const id = randomUUID(), grant = { kind, documentId: edition.documentId, revision: edition.revision, pages, ...more }
  return { address: { topicId, id }, grant, entry: { id, ...grant, createdAt: 0 } as PaperRunEntry }
}

test('check siblings independently; a quote outside its lines is placed where it stands once; verify pictures, quantities and glyphs', async () => {
  const p = page(3), rows = pageLines(p)
  const result = await checkNotes(edition, p, rows, true, [good, { ...good, kind: 'invented' }, { ...good, quote: 'not here' },
    { ...good, lines: [7] }, { ...good, quote: 'value' }, { ...good, text: '25%' }])
  assert.equal(result.notes.length, 3); assert.deepEqual(result.refused.map(r => r.index), [1, 2, 4])
  // A wrong quote gets the reason and the real text of the named lines, so one correction is enough.
  assert.match(result.refused[1]!.reason, /^Quote not found[^]*Those lines read:\n1: First value/u)
  assert.match(result.refused[2]!.reason, /^Ambiguous quote/u)
  assert.equal(result.notes[0]?.verify, undefined); assert.equal(result.notes[1]?.verify, undefined); assert.equal(result.notes[2]?.verify, true)
  assert.equal((await checkNotes(edition, p, rows, false, [good])).notes[0]?.verify, true)
  p.runs[0]!.unreliable = true
  assert.equal((await checkNotes(edition, p, rows, true, [good])).notes[0]?.verify, true)
  const large = pageBody(page(3, '\\'.repeat(32_000)))
  assert.equal(large.visible.length, 0); assert(JSON.stringify(large.body).length < PAGE_CHARS)
  assert.match(large.body.notShown ?? '', /^Lines 1–\d+ hold more text than one result and cannot be shown or marked; mark from the lines above and the picture/u)
  // Counted in characters: 20 000 Chinese characters are 60 000 bytes, and the page is still whole.
  const chinese = pageBody(page(3, '中'.repeat(20_000)))
  assert.equal(chinese.body.notShown, undefined); assert(chinese.body.lines.some(line => line.includes('中'.repeat(20_000))))
})

test('pages are marked in any order and as often as needed: no read first, no closing, a later note on one passage replaces it', async () => {
  const work = new PageWork()
  const ctx = { get: () => undefined } as unknown as Context
  const texts = { 4: 'Only page four is here.', 5: 'The neighbour holds the claim.' }
  const grant = { kind: 'notes' as const, documentId: edition.documentId, revision: edition.revision }
  const run = async (action: 'read' | 'note' | 'code', args: Record<string, unknown>) =>
    JSON.parse(await work.execute(ctx, topic, views(texts), grant, action, args, signal, signal))
  const first = await run('note', { page: 3, notes: [good] })
  assert.equal(first.body.accepted, 1, 'a page is marked without reading it first')
  const wrong = await run('note', { page: 3, notes: [{ ...good, quote: 'Not on this page' }] })
  assert.equal(wrong.body.accepted, 0); assert.match(wrong.body.refused[0].reason, /Those lines read:\n1: First value/u); assert.match(wrong.body.next, /send them again/u)
  for (let i = 0; i < 5; i++) assert.equal((await run('note', { page: 3, notes: [good] })).body.accepted, 1, 'no limit of submissions')
  const again = await run('note', { page: 3, notes: [{ ...good, title: '改过的标题' }] })
  assert.equal(again.update.notes[0].id, first.update.notes[0].id, 'a later note on the same passage keeps its id and replaces it')
  const moved = await run('note', { page: 4, notes: [{ ...good, quote: 'holds the claim' }] })
  assert.equal(moved.body.accepted, 1); assert.equal(moved.update.notes[0].place.anchor.parts[0].page, 5, 'a quote of the next page is placed there')
  assert.match((await run('read', { page: 3 })).body.lines[0], /^1: First value/u, 'reading after marking is fine')
  const both = await Promise.all([run('read', { page: 6 }), run('note', { page: 6, notes: [good] })])
  assert.deepEqual(both.map(r => r.body.error), [undefined, undefined], 'calls on one page wait for each other instead of being sent again')
  const past = await run('read', { page: 51 })
  assert.equal(past.body.error, 'NO_PAGE'); assert.match(past.body.message, /50 pages/u)
  assert.equal((await run('code', { page: 3, none: true })).body.error, 'WRONG_TOOL')
})

test('the run of an old paper Topic: shown from its file, stopped when a restart cut it, never written again, removed like any other', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-test-'))
  const { kind, documentId, revision, pages } = record, address = { topicId, id: topicId }
  let runs: PaperRunEntry[] = [{ id: topicId, kind, documentId, revision, pages, createdAt: 7 }]
  const host = hostOf(root, () => runs, { topicModel: async () => undefined,
    removePaperRun: async (_topic: string, id: string) => { runs = runs.filter(run => run.id !== id); return true } })
  const p = page(3), { notes } = await checkNotes(edition, p, pageLines(p), true, [good])
  const disk = { topicId, kind, documentId, revision, createdAt: 7, pages, limit: 60_000, done: [3], state: 'writing', notes, pairs: [] }
  await writeFile(join(root, 'paper.json'), JSON.stringify(disk)); await writeFile(join(root, 'paper-context.json'), '{}')
  const service = new PaperService({} as Context, host, views()), stream = service.follow(peer, { handle, sourceId }, signal)
  try {
    assert.throws(() => service.follow(peer, { handle, sourceId: 'other' }, signal))
    assert.deepEqual((await stream.next()).value, { type: 'baseline', sets: [{ ...disk, id: topicId, state: 'stopped' }] })
    assert.deepEqual((await stream.next()).value, { type: 'topic', topic: null })
    const plan = await service.plan(peer, input, signal)
    assert.equal(plan.pagesWithoutText, 0); assert.equal(plan.topic, undefined)
    // Its log names no run, so opening the Topic changes nothing, and alpha.3 could still read the file.
    service.feature.fold!.restored(topicId, [start, notice, event('tool/call', { name: 'paper_note', callId: 'id' }),
      event('tool/result', { message: { toolCallId: 'id' }, meta: { kind: 'paper-update', page: 4, notes, pairs: [] } })])
    assert.deepEqual(await service.stop(address), { stopped: false })
    await service.close()
    assert.deepEqual(JSON.parse(await readFile(join(root, 'paper.json'), 'utf8')), disk)
    assert.deepEqual(await service.remove(address), { removed: true })
    assert.deepEqual((await stream.next()).value, { type: 'remove', id: topicId })
    assert.deepEqual(await readdir(root), [], 'no tombstone is left for a run no log names')
    assert.deepEqual(await service.remove(address), { removed: false })
  } finally {
    await stream.return(undefined); await service.close()
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})

test('paper code resolves real lines anywhere readable, refuses fabricated files and marks with a reason; missing needs no read first', async () => {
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
    const reasons = checked.refused.map(r => r.reason)
    assert.match(reasons[0]!, /cannot be shown/u); assert.match(reasons[2]!, /^File not found: missing\.ts\./u)
    assert.match(reasons[4]!, /has 2 lines/u); assert.match(reasons[5]!, /at most 120 lines/u)
    // A file outside the chosen folder is shown by its absolute path; a wrong name gets the paths that end the same way.
    const other = await mkdtemp(join(cache, 'paper-other-'))
    try {
      await writeFile(join(other, 'far.ts'), 'export const far = 1\n'); await mkdir(join(root, 'src')); await writeFile(join(root, 'src', 'step2.ts'), 'x\n')
      const far = await check([{ ...match, parts: [], code: [{ path: join(other, 'far.ts'), from: 1, to: 1 }] }])
      assert.equal(far.refused.length, 0); assert.equal(far.pairs[0]!.code[0]!.path, join(other, 'far.ts').replaceAll('\\', '/'))
      const near = await check([{ ...match, parts: [], code: [{ path: 'lib/step2.ts', from: 1, to: 1 }] }])
      assert.match(near.refused[0]!.reason, /Files with that name: src\/step2\.ts/u)
    } finally { await rm(other, { recursive: true, force: true }) }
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
    const { address, grant, entry } = oneRun('code', [3, 3])
    const host = hostOf(root, () => [entry])
    const sets = new PaperSets(host)
    await sets.initialize(address, grant)
    await sets.apply(address, [{ kind: 'paper-update', page: 3, notes: [], pairs: checked.pairs }], 'ready')
    await writeFile(join(root, 'step.ts'), 'changed since comparison\n')
    const cold = new PaperSets(host).follow(edition, () => false, signal)
    const first = (await cold.next()).value
    assert(first?.type === 'baseline'); assert.equal(first.sets[0]?.state, 'ready')
    assert.deepEqual(first.sets[0]?.pairs, checked.pairs); await cold.return(undefined)
    const missing = { ...match, verdict: 'missing' }
    const unread = (await check([missing])).pairs
    assert.equal(unread.length, 1, '"not in the code" is an ordinary result, also before any read'); assert.equal(unread[0]!.searched, undefined)
    const read = event('tool/call', { name: 'read', callId: 'read1', arguments: JSON.stringify({ file_path: 'step.ts' }) })
    files.fold(read); files.fold(event('tool/result', { message: { toolCallId: 'read1', isError: true } }))
    assert.equal((await check([missing])).pairs[0]!.searched, undefined, 'a failed read is not a file looked at')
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

test('picked pages are what the user asked, not the supplied range; no gap read in the plan, no forged cross-page selection', async () => {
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
    const runs: PaperRunEntry[] = [] as PaperRunEntry[], sent: string[] = []
    const firstRun = () => runs[0] as PaperRunEntry | undefined
    const host = hostOf(root, () => runs, { topicModel: async () => undefined, resident: () => undefined,
      createTopic: async () => topicId, addPaperRun: async (_id: string, entry: PaperRunEntry) => { runs.push(entry) },
      removePaperRun: async () => true, noteDocument: () => {},
      sendMessage: async (_id: string, message: { text: string }) => { sent.push(message.text); return { accepted: true, requestId: randomUUID() } } })
    const service = new PaperService({ sessions: { get: () => ({ header: { cwd: cache } }) }, get: () => undefined,
      llm: { resolveModelInfo: async () => ({ inputModalities: ['text'] }) } } as unknown as Context, host, reader)
    const request: PaperStart = { ...input, kind: 'code', pages: [1, 50], selections: ids }
    await service.plan(peer, request, signal); assert.deepEqual(calls, [2, 30])
    // A run in an existing Topic names that Topic's model, not a new Topic's.
    const existing = 'session-existing'
    Object.assign(host, { topic: (id: string) => id === existing ? { topicId: existing, sourceId, title: 'Talk' } : undefined,
      currentModel: async (id: string) => id === existing ? { provider: 'p', model: 'topic-model' } : undefined })
    const inTopic = await service.plan(peer, { ...request, topicId: existing }, signal)
    assert.equal(inTopic.model?.model, 'topic-model'); assert.equal(inTopic.topic?.topicId, existing)
    // An archived or deleted Topic takes no run: the plan fails as the click is refused, with no fallback.
    Object.assign(host, { topic: (id: string) => id === existing ? { topicId: existing, sourceId, title: 'Talk', archived: true } : undefined })
    await assert.rejects(service.plan(peer, { ...request, topicId: existing }, signal), /Topic archived/u)
    assert.deepEqual(await service.start(peer, { ...request, target: { topicId: existing } }, signal), { accepted: false, topicId: existing, reason: 'archived' })
    await assert.rejects(service.plan(peer, { ...request, topicId: 'session-gone' }, signal), /Topic gone/u)
    assert.deepEqual(await service.start(peer, { ...request, target: { topicId: 'session-gone' } }, signal), { accepted: false, topicId: 'session-gone', reason: 'gone' })
    Object.assign(host, { topic: () => undefined })
    assert.deepEqual(await service.start(peer, request, signal), { accepted: false, reason: 'workspace-unavailable' })
    assert.equal(runs.length, 0)
    currentRoot = root
    assert.equal((await service.folders(sourceId, signal)).root, root.slice(cache.length).replace(/^[\\/]/u, ''))
    const started = await service.start(peer, request, signal)
    assert(started.accepted); assert.equal(started.topicId, topicId); assert.equal(started.id, firstRun()?.id)
    assert.deepEqual(sent, ['请把《Book》第 2、30 页的内容与代码实现对照起来。'])
    assert.deepEqual(firstRun()?.pages, [2, 30]); assert.deepEqual(firstRun()?.selectedPages, [2, 30]); assert.equal(firstRun()?.kind, 'code')
    // A question about a page the run did not name is drafted like anywhere else.
    const evidence = new ReaderEvidence(host, reader)
    const elsewhere = await evidence.provider.prepare({ topicId, sourceId, input: { kind: 'document', intent: 'ask', selectionId: randomUUID() }, peer, signal })
    assert.match(elsewhere.quote, /Secret|First/u)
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

test('old records with a token limit stay readable; tokens count as DSH counts them', () => {
  assert.equal(paperRecordSchema.safeParse({ ...record, estimatedTokens: 24_000, limit: 72_000 }).success, true)
  // A provider that never sends totalTokens, as his ChatGPT-subscription provider does.
  assert.equal(stepTokens({ inputTokens: 20_000, outputTokens: 1_000, cacheWriteTokens: 4_000 }), 25_000)
  assert.equal(stepTokens({ inputTokens: 100, outputTokens: 500, cacheReadTokens: 100_000 }), 100_600)
  assert.equal(stepTokens({ inputTokens: 1, outputTokens: 1, totalTokens: 1_000 }), 1_000, 'totalTokens is the number when a provider sends it')
})

test('a set takes a page again: marks replace by id, replay is idempotent, a run may add pages and a neighbour place', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-merge-'))
  try {
    const { address, grant, entry } = oneRun('notes', [3, 4]), { id } = address
    const host = hostOf(root, () => [entry])
    const sets = new PaperSets(host)
    await sets.initialize(address, grant)
    const p3 = page(3), p5 = page(5, 'Claim on five.')
    const [a] = (await checkNotes(edition, p3, pageLines(p3), true, [good])).notes
    const [b] = (await checkNotes(edition, p5, pageLines(p5), true, [{ ...good, quote: 'Claim on five' }])).notes
    const update = (page: number, notes: NonNullable<typeof a>[]): Delta => ({ kind: 'paper-update', page, notes, pairs: [] })
    await sets.apply(address, [update(3, [a!]), update(3, [a!]), update(3, [{ ...a!, title: '改过' }]), update(4, [b!]), update(9, [])], 'ready', undefined, grant)
    const set = paperSetSchema.parse(JSON.parse(await readFile(join(root, 'paper', `${id}.json`), 'utf8')))
    assert.deepEqual(set.notes.map(n => n.title), ['改过', b!.title])
    assert.deepEqual(set.done, [3, 4, 9]); assert.deepEqual(set.selectedPages, [3, 4, 9]); assert.equal(set.state, 'ready')
  } finally {
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})

test('a comparison that could read no file says so; a completed empty search is not a failed comparison', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'paper-stop-'))
  try {
    const { address, grant, entry } = oneRun('code', [3, 5], { folder: 'impl' })
    const sets = new PaperSets(hostOf(root, () => [entry])), file = join(root, 'paper', `${address.id}.json`)
    const saved = async () => paperSetSchema.parse(JSON.parse(await readFile(file, 'utf8')))
    await sets.initialize(address, grant)
    await sets.apply(address, [], 'failed', { reason: 'files', searched: async () => [], reading: [], tokens: 0 })
    assert.equal((await saved()).reason, 'files'); assert.equal((await saved()).folder, 'impl')
    await rm(file)
    await sets.initialize(address, grant)
    await sets.apply(address, [], 'ready', { reason: undefined, searched: async () => ['examined.ts'], reading: [], tokens: 0 })
    const empty = await saved(); assert.deepEqual(empty.searched, ['examined.ts']); assert.equal(empty.state, 'ready')
  } finally {
    assert.equal(dirname(resolve(root)), resolve(cache)); await rm(root, { recursive: true, force: true })
  }
})
