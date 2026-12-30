import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AnchorSchema, BoxSchema, ByteWindows, CHUNK, EditionSchema, FLOW_PROJECTION, Heights, LexiconSchema, MAX_BOXES, MAX_QUOTE, MemoryIndex,
  PDF_PROJECTION, anchor, buildFlow, citable, decodeFlow, find, flowCoordinates, flowPart, flowSelection, indexShard, litBoxes, normalize, pagePart, planCrop,
  quote, reanchor, resolvePage, rotateBox, textHash, validateAnchor, type Box, type Edition, type PageShard,
} from '../src/index.ts'

const edition: Edition = EditionSchema.parse({
  schema: 2, title: 'Reader', format: 'pdf', bytes: 512, importedAt: 0, layout: 'fixed', pageCount: 4,
  projectionId: PDF_PROJECTION, outlineState: 'embedded', documentId: '00000000-0000-4000-a000-000000000001',
  revision: 'a'.repeat(64), rendition: 'a'.repeat(64),
})

const box: Box = [0.1, 0.2, 0.3, 0.4]
function shard(page: number, text: string): PageShard {
  return { page, text, textHash: textHash(text), view: [0, 0, 600, 800], rotate: 0, userUnit: 1, quality: 'text',
    runs: [{ start: 0, end: text.length, item: 0, box, dir: 'ltr', eol: false }] }
}

test('original UTF-16 slices survive search folds, ligatures and soft wraps', () => {
  const raw = 'A ﬃco-\r\nordinate\n中文\n大 字 \t Σ ς ß ² 😀'
  const p = normalize(raw)
  assert.equal(p.text, 'a fficoordinate 中文大 字 σ σ ss ² 😀')
  for (const [needle, expected] of [['fi', 'ﬃ'], ['coor', 'co-\r\nor'], ['文大', '文\n大'], ['ss', 'ß'], ['😀', '😀']] as const) {
    const at = p.text.indexOf(needle)
    const span = p.raw(at, at + needle.length)
    assert.equal(raw.slice(span.start, span.end), expected)
  }
  assert.throws(() => p.raw(0, p.text.length - 1))
  assert.throws(() => quote(shard(1, '😀'), 0, 1))
  const long = shard(1, '😀' + 'x'.repeat(63) + '!' + 'y'.repeat(63) + '😀')
  const q = quote(long, 65, 66)
  assert.equal(q.prefix.length, 63)
  assert.equal(q.suffix.length, 63)
})

test('wire data rejects reversed UV, invalid offsets, wrong revisions, out-of-scope pages and forged hints', async () => {
  for (const invalid of [[0, 0, 2, 1], [0, 0, 0, 1], [0, NaN, 1, 1], [0, 1, 1, Infinity]]) assert(!BoxSchema.safeParse(invalid).success)
  const s = shard(1, 'Introduction')
  const part = pagePart(s, { start: 0, end: 5 })
  const valid = anchor(edition, [part])
  assert.deepEqual(await validateAnchor(valid, edition, () => s), valid)
  const spoof = anchor(edition, [{ ...part, label: 'Misleading' }])
  assert.deepEqual(await validateAnchor(spoof, edition, () => s), valid)
  await assert.rejects(validateAnchor(anchor(edition, [{ ...part, boxes: [[0, 0, 1, 1]] }]), edition, () => s, true))
  await assert.rejects(validateAnchor(anchor(edition, [{ ...part, boxes: [[0, 0, 0.5, 0.5]] }]), edition, () => s))
  const region = anchor(edition, [{ kind: 'page', page: 1, boxes: [[0, 0, 1, 0.98]] }])
  await assert.rejects(validateAnchor(region, edition, () => s))
  assert.deepEqual(await validateAnchor(region, edition, () => s, true), region)
  for (const value of [
    { ...valid, revision: '0'.repeat(64) }, { ...valid, projectionId: 'earlier' }, { ...valid, extra: true },
    ...[{ boxes: [[0.8, 0.8, 1, 1]] }, { items: [2] }, { page: 5 }, { quote: { ...part.quote, prefix: 'X' } },
      { quote: { ...part.quote, exact: 'intro' } }].map(p => ({ ...valid, parts: [{ ...part, ...p }] })),
  ]) await assert.rejects(validateAnchor(value, edition, () => s))
  await assert.rejects(validateAnchor(valid, edition, () => ({ ...s, text: s.text + 'X' })))
  const whole = anchor(edition, [{ kind: 'page', page: 1, boxes: [] }])
  await assert.rejects(validateAnchor(whole, edition, () => undefined))
  assert.deepEqual(await validateAnchor(whole, edition, () => undefined, true), whole)
  assert.equal(await reanchor(whole, edition, () => undefined), null)
  assert.deepEqual(await reanchor(whole, edition, () => undefined, true), whole)
  assert.equal(await reanchor(valid, edition, () => undefined), null)
  assert(!AnchorSchema.safeParse({ ...valid, parts: [part, { ...part, page: 3 }] }).success)
})

test('projection drift requires a unique exact local match; changed revisions cannot inherit anchors', async () => {
  const s = shard(1, 'Phrase')
  const link = anchor(edition, [pagePart(s, { start: 0, end: 6 })])
  const next = { ...edition, projectionId: 'later' }
  assert.equal((await reanchor(link, next, () => shard(1, 'A Phrase')))?.parts[0]?.quote?.start, 2)
  assert.equal(await reanchor(link, next, () => shard(1, 'Phrase Phrase')), null)
  assert.equal(await reanchor(link, { ...next, revision: 'b'.repeat(64) }, () => s), null)
  const repeated = shard(1, 'Phrase Phrase')
  repeated.runs = [s.runs[0]!, { ...s.runs[0]!, start: 7, end: 13, item: 1, box: [0.5, 0.1, 0.8, 0.4] }]
  assert.equal((await reanchor(link, next, () => repeated))?.parts[0]?.quote?.start, 0)
})

test('search uses scoped postings, coverage, ranked terms, exact symbols and canonical offsets', async () => {
  const store = new MemoryIndex()
  const a = shard(1, 'An oﬃce. Rain. 学\n术研究. × ± π²')
  const b = shard(2, 'Rain rain rain. A long forecast for today.')
  const c = shard(3, 'rain falls elsewhere')
  const lex = LexiconSchema.parse(JSON.parse(JSON.stringify(indexShard(a))))
  store.put(a, lex); store.put(b); store.put(c)
  const scope = { units: [1, 2, 4], section: (id: string) => id === 'a' ? new Set([1, 3]) : undefined }
  const result = await find(store, scope, { query: 'office' })
  assert.deepEqual(result.coverage, { indexed: 2, noText: 0, failed: 0, pending: 1, total: 3 })
  assert.equal(result.partial, true)
  const { start, end } = result.items[0]!.match
  assert.equal(a.text.slice(start, end), 'oﬃce')
  assert.equal((await find(store, scope, { query: '学术', mode: 'terms' })).items[0]?.unit, 1)
  assert.equal((await find(store, scope, { query: '±', mode: 'terms' })).items[0]?.unit, 1)
  assert.deepEqual((await find(store, scope, { query: 'RAIN', mode: 'terms' })).items.map(h => h.unit), [2, 1])
  assert.deepEqual((await find(store, scope, { query: 'rain', within: { section: 'a' } })).items.map(h => h.unit), [1])
  assert.equal((await find(store, scope, { query: 'rain', within: { first: 3 } })).items.length, 0)
  const next = (await find(store, scope, { query: 'rain', limit: 1 })).next
  assert(next)
  assert.equal((await find(store, scope, { query: 'rain', limit: 1 }, next)).items[0]?.unit, 2)
  await assert.rejects(find(store, scope, { query: 'office' }, next), /Stale/u)
  await assert.rejects(find(store, { units: [1] }, { query: 'rain' }, next), /Stale/u)
  store.put(shard(2, 'Dry forecast.'))
  await assert.rejects(find(store, scope, { query: 'rain' }, next), /Stale/u)
  assert.deepEqual((await find(store, scope, { query: 'rain', mode: 'terms' })).items.map(h => h.unit), [1])
  await assert.rejects(find(store, scope, { query: 'x'.repeat(161) }))
  await assert.rejects(find(store, scope, { query: 'rain', limit: 11 }))
})

test('completed blanks are covered, failed and pending units are gaps', async () => {
  const store = new MemoryIndex()
  store.put({ ...shard(1, ''), runs: [], quality: 'no-text' })
  const result = await find(store, { units: [1] }, { query: 'scan' })
  assert.equal(result.partial, false)
  assert.deepEqual(result.coverage, { indexed: 1, noText: 1, failed: 0, pending: 0, total: 1 })
  store.put({ ...shard(2, ''), runs: [], quality: 'failed' })
  const partial = await find(store, { units: [1, 2, 3] }, { query: 'scan' })
  assert.equal(partial.partial, true)
  assert.deepEqual(partial.coverage, { indexed: 1, noText: 1, failed: 1, pending: 1, total: 3 })
})

test('continuations survive folded collisions, byte limits and tied BM25 scores', async () => {
  const store = new MemoryIndex()
  store.put(shard(1, 'ßßßs'))
  store.put(shard(2, 'ß'))
  let cursor: string | undefined
  const positions: string[] = []
  do {
    const result = await find(store, { units: [1, 2] }, { query: 's', limit: 1 }, cursor)
    assert.equal(result.items.length, 1)
    const hit = result.items[0]!
    positions.push(`${hit.unit}:${hit.match.start}`)
    cursor = result.next
    assert(positions.length <= 5)
  } while (cursor)
  assert.deepEqual(positions, ['1:0', '1:1', '1:2', '1:3', '2:0'])
  const units = Array.from({ length: 18 }, (_, i) => 18 - i)
  for (const i of units) store.put(shard(i, '常'.repeat(100) + ' unique ' + '字'.repeat(100)))
  const found: number[] = []
  do {
    const result = await find(store, { units }, { query: 'unique', mode: 'terms', limit: 10 }, cursor)
    assert(Buffer.byteLength(JSON.stringify(result)) <= 4096)
    assert(result.items.length < 10 && result.items.length > 0)
    found.push(...result.items.map(h => Number(h.unit)))
    cursor = result.next
    assert(found.length <= units.length)
  } while (cursor)
  assert.deepEqual(found, units)
  store.put(shard(1, 'unique needle'))
  const rare = (await find(store, { units }, { query: 'unique needle', mode: 'terms' })).items[0]!
  assert.equal(rare.unit, 1)
  assert.equal(rare.match.start, 7)
})

test('flow preserves CRLF, astral boundaries, GFM, math nodes, and exact source lines', async () => {
  const raw = '# Heading\r\n\r\n**word** $x$\r\n\r\n|A|B|\r\n|-|-|\r\n|1|2|'
  const doc = buildFlow(decodeFlow(new TextEncoder().encode('\uFEFF' + raw)), 'markdown')
  assert.equal(doc.outline[0]!.first, 'u0')
  assert.equal(doc.block(2).node?.type, 'table')
  const block = doc.block(1), span = flowPart(block, { start: 9, end: 12 })
  assert.equal(span.line, 3)
  assert.equal(span.quote.exact, '$x$')
  assert.equal(raw.slice(span.source!.absoluteStart, span.source!.absoluteEnd), span.quote.exact)
  assert.equal(doc.index(block.unit), 1)
  const flow = { ...edition, pageCount: undefined, layout: 'flow', format: 'markdown', projectionId: FLOW_PROJECTION } as const
  await validateAnchor(anchor(flow, [span]), flow, () => block)
  assert.deepEqual(await validateAnchor(anchor(flow, [{ ...span, cfi: 'spoof' }]), flow, () => block), anchor(flow, [span]))
  await assert.rejects(validateAnchor(anchor(flow, [{ ...span, line: 1 }]), flow, () => block))
  const long = buildFlow('x'.repeat(16383) + '😀\r\nnext', 'markdown')
  assert(long.fallback)
  assert.equal(long.block(1).text, '😀\r\n')
  assert.equal(long.block(2).line, 2)
  assert.throws(() => decodeFlow(new Uint8Array([0xff])))
  assert.throws(() => decodeFlow(new Uint8Array([0])))
  const coords = flowCoordinates(new TextEncoder().encode('\uFEFF' + 'a'.repeat(1023) + '😀\r\n字'))
  assert.deepEqual(coords.locate('byte', 1032), { offset: 1027, byte: 1032, line: 2 })
  assert.deepEqual(coords.locate('offset', 1028), { offset: 1028, byte: 1035, line: 2 })
  assert.throws(() => coords.locate('byte', 1027))
  assert.throws(() => coords.locate('offset', 1024))
})

test('one raw span per block across Markdown delimiters, not one per leaf', () => {
  const source = 'Head **one**\n===\n\n### First\n\n### Second\n\nBefore ' + '**bold** [link](url) `code` '.repeat(20) + 'after.\n\n|A|B|\n|-|-|\n|one|two|'
  const book = buildFlow(source, 'markdown')
  assert.deepEqual(book.outline.map(h => [h.title, h.parent]), [['Head one', undefined], ['First', 'u0'], ['Second', 'u0']])
  const block = book.block(3)
  const spans = [...block.text.matchAll(/bold|link|code/gu)].map(m => ({ start: m.index, end: m.index + m[0].length }))
  const part = flowSelection(block, [{ start: 6, end: 7 }, ...spans])!
  assert.equal(part.quote.exact, block.text.slice(7, spans.at(-1)!.end))
  const table = book.block(4)
  const one = table.text.indexOf('one'), two = table.text.indexOf('two')
  assert.equal(flowSelection(table, [{ start: one, end: one + 3 }, { start: two, end: two + 3 }])!.quote.exact, 'one|two')
  assert.equal(book.index('u000'), -1)
})

test('prefix heights, label ambiguity and crop inverses', () => {
  const h = new Heights(1000, 100)
  assert.equal(h.at(99600), 996)
  h.set(10, 150); h.set(990, 75)
  assert.equal(h.top(996), 99625)
  assert.equal(h.at(99624.9), 995)
  assert.equal(h.at(h.top(1000)), 999)
  assert.equal(resolvePage('ii', 3, ['i', 'ii', 'ii']), undefined)
  assert.equal(resolvePage('1', 3, ['i', 'ii', '1'], true), 3)
  for (const degrees of [0, 90, 180, 270]) {
    const rotated = rotateBox(box, degrees)
    const restored = rotateBox(rotated, -degrees)
    assert(restored.every((value, i) => Math.abs(value - box[i]!) < 1e-10))
    const { width, height, toPage: [a, b, c, d, e, f] } = planCrop(box, 600, 800, degrees)
    assert(width <= 1600 && height <= 1600 && width * height <= 2_000_000)
    assert(Math.abs((a + c) / 2 + e - 0.2) < 1e-10)
    assert(Math.abs((b + d) / 2 + f - 0.3) < 1e-10)
  }
})

test('window reads are coalesced, split, concurrency limited and abortable', async () => {
  const lengths: number[] = []
  let busy = 0, peak = 0
  const source = { length: CHUNK * 20, rendition: edition.rendition, async read(offset: number, length: number) {
    lengths.push(length); peak = Math.max(++busy, peak)
    await Promise.resolve()
    busy--
    return new Uint8Array(length).fill(offset / CHUNK)
  } }
  const windows = new ByteWindows(source)
  const [a, b, c] = await Promise.all([windows.read(0, CHUNK), windows.read(CHUNK, CHUNK * 2), windows.read(CHUNK * 3, CHUNK * 15)])
  assert.equal(peak, 2)
  assert.deepEqual(lengths, [2, 4, 4, 4].map(n => n * CHUNK))
  assert.equal(a[0], b[0]); assert.equal(c.at(-1), 11)
  windows.close()
  await assert.rejects(windows.read(0, 4), /abort/iu)
  await assert.rejects(new ByteWindows({ ...source, read: async () => new Uint8Array(1) }).read(0, 3), /reply/u)
})
test('a dense two-column page has more lines than one anchor holds: the citation keeps what fits and stays valid', async () => {
  // Two columns of 75 lines, as in a printed paper; reading such a page whole once failed on its citation.
  const lines = Array.from({ length: 150 }, (_, i) => `line ${i} of a dense page\n`)
  let at = 0
  const runs = lines.map((line, i) => {
    const start = at, top = 0.05 + (i % 75) * 0.012, left = i < 75 ? 0.08 : 0.55
    at += line.length
    return { start, end: at, item: i, box: [left, top, left + 0.37, top + 0.01] as Box, dir: 'ltr' as const, eol: true }
  })
  const dense: PageShard = { ...shard(2, lines.join('')), runs }, whole = { start: 0, end: dense.text.length }
  assert.throws(() => anchor(edition, [pagePart(dense, whole)]), /128/u)
  const cited = citable(dense, whole), part = pagePart(dense, cited)
  assert.equal(cited.start, 0); assert.equal(part.boxes.length, MAX_BOXES); assert.equal(cited.end, runs[MAX_BOXES - 1]!.end)
  const valid = anchor(edition, [part])
  assert.deepEqual(await validateAnchor(valid, edition, () => dense), valid)
  assert.deepEqual(citable(dense, { start: 10, end: 400 }), { start: 10, end: 400 })
  // A place that is most of its page is shown by the jump alone; a passage in it is painted once the page's text is known.
  const { length } = dense.text, passage = pagePart(dense, { start: runs[20]!.start, end: runs[39]!.end }), line = pagePart(dense, { start: 0, end: runs[0]!.end })
  assert.deepEqual(litBoxes(part, length), [])
  assert.equal(litBoxes(passage, length).length, 20)
  assert.deepEqual([litBoxes(part, undefined), litBoxes(passage, undefined)], [[], []])
  assert.equal(litBoxes(line, undefined).length, 1)
  assert.deepEqual(litBoxes({ kind: 'page', page: 2, boxes: [[0, 0, 1, 1]] }, length), [])
  assert.deepEqual(litBoxes({ kind: 'page', page: 2, boxes: [box] }, undefined), [box])
  const long = 'x'.repeat(MAX_QUOTE + 500)
  assert.equal(citable({ unit: 'u0', line: 1, absoluteStart: 0, text: long, textHash: textHash(long) } as Parameters<typeof citable>[0], { start: 0, end: long.length }).end, MAX_QUOTE)
})
