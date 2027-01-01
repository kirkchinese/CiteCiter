import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { anchor, flowPart, AnnotationSchema, EditionSchema, ReadingPlaceSchema, type Anchor } from '@citeciter/reader'
import { z } from 'zod'
import { snippetParts } from '../src/client/reader/presentation.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { evidenceNotice, messageText } from '../src/host/evidence.ts'
import type { TopicAgentInfo, TopicHost } from '../src/host/feature.ts'
import { ReaderEvidence } from '../src/host/reader/evidence.ts'
import { ReaderLibrary } from '../src/host/reader/library.ts'
import { readerFeature } from '../src/host/reader/tools.ts'
import { ReaderViews, owner, pngOf } from '../src/host/reader/views.ts'
import { READER_SCHEMAS, UPLOAD_CHUNK } from '../src/shared/reader.ts'

const peer = { id: 'owner', principal: { kind: 'owner' }, signal: new AbortController().signal } as unknown as PeerScope
const signal = peer.signal
const sourceId = 'session-source', topicId = 'session-topic'
async function fixture(run: (root: string, views: ReaderViews) => Promise<void>) {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'reader-test-'))
  const views = new ReaderViews(root)
  try { await run(root, views) } finally {
    await views.close()
    assert.equal(dirname(resolve(root)), resolve(cache))
    await rm(root, { force: true, recursive: true })
  }
}

async function importText(library: ReaderLibrary, text: string) {
  const bytes = Buffer.from(text)
  const request = { name: 'Read.md', format: 'markdown' as const, requestId: randomUUID(), size: bytes.length }
  const { uploadId } = await library.begin(peer.id, request)
  const first = bytes.subarray(0, 3)
  await library.put(peer.id, uploadId, 0, first, signal)
  assert.equal((await library.begin(peer.id, request)).nextByte, 3)
  assert.equal((await library.put(peer.id, uploadId, 0, first, signal)).nextByte, 3)
  await assert.rejects(library.put(peer.id, uploadId, 0, Buffer.from('bad'), signal), /conflict/u)
  await assert.rejects(library.put('other', uploadId, 3, bytes.subarray(3), signal), /unknown/iu)
  await assert.rejects(library.put(peer.id, uploadId, 5, bytes.subarray(3), signal), /window/u)
  await assert.rejects(library.finish(peer.id, uploadId, signal), /incomplete/iu)
  await library.put(peer.id, uploadId, 3, bytes.subarray(3), signal)
  const book = await library.finish(peer.id, uploadId, signal)
  assert.deepEqual((await library.finish(peer.id, uploadId, signal)).edition, book.edition)
  return book
}

test('chunk receipts, catalog deltas, peer handles, exact source ranges and state survive a cold reopen', async () => {
  await fixture(async (root, views) => {
    const stream = views.library.follow(signal)
    assert.deepEqual((await stream.next()).value, { type: 'baseline', documents: [] })
    const source = '# Title\r\n\r\nA **bold** claim.\r\n\r\n一二三'
    const first = await importText(views.library, source)
    const { documentId, revision } = first.edition
    assert.equal((await stream.next()).value?.type, 'upsert')
    const again = await importText(views.library, source)
    assert.equal(again.edition.documentId, documentId)
    const { handle } = await views.open(peer, { sourceId, documentId, revision }, signal)
    assert.throws(() => views.view({ ...peer, id: 'other' } as PeerScope, handle))
    const view = views.view(peer, handle)
    const bytes = await views.bytes(view, { handle, offset: 1, length: 11 }, signal)
    assert.deepEqual(Buffer.from(bytes), Buffer.from(source).subarray(1, 12))
    await assert.rejects(views.bytes(view, { handle, offset: 1, length: first.edition.bytes }, signal))
    const hit = (await first.find({ query: 'bold' }, undefined, signal)).items[0]!
    const shard = await first.read(hit.unit, signal)
    assert('unit' in shard)
    const selected = anchor(first.edition, [flowPart(shard, hit.match)])
    const id = randomUUID()
    const note = { id, kind: 'highlight' as const, anchor: selected, rev: 0, updatedAt: 0 }
    assert.equal((await first.note(id, note, 0))[0]?.rev, 1)
    await assert.rejects(first.note(id, note, 0), /changed/u)
    await first.place({ documentId, revision, rendition: revision, unit: hit.unit, zoom: 'fit', rotation: 0, yFraction: 0.3, updatedAt: 0 })
    const oldState = z.strictObject({ place: ReadingPlaceSchema.optional(), notes: z.array(AnnotationSchema).max(256) })
    const oldManifest = z.strictObject({ edition: EditionSchema, total: z.int().positive().max(250_000) })
    const persisted = oldState.parse(JSON.parse(await readFile(join(first.root, 'state.json'), 'utf8')))
    oldManifest.parse(JSON.parse(await readFile(join(first.root, 'manifest.json'), 'utf8')))
    assert.equal(first.row().readAt, persisted.place!.updatedAt)
    await writeFile(join(first.root, 'meta.json'), '{broken')
    await views.closeView(view)
    await stream.return(undefined)
    await views.close()
    const restored = new ReaderLibrary(root)
    try {
      const catalog = restored.follow(signal)
      const baseline = (await catalog.next()).value
      assert(baseline && baseline.type === 'baseline')
      assert.equal(baseline.documents[0]!.readAt, persisted.place!.updatedAt)
      assert.equal(baseline.documents[0]!.folder, undefined)
      await catalog.return(undefined)
      const state = await (await restored.open(documentId, revision)).state()
      assert.equal(state.notes[0]?.anchor.parts[0]?.quote?.exact, 'bold')
      assert.equal(state.place?.unit, hit.unit)
      await restored.delete(documentId, revision)
      await assert.rejects(restored.open(documentId, revision))
    } finally { await restored.close() }
  })
})

test('a committed quote makes its whole document readable in its Topic, by alias or title, and nowhere else', async () => {
  await fixture(async (root, views) => {
    const host = { assetsDir: (id: string) => join(root, 'assets', id) } as TopicHost
    const evidence = new ReaderEvidence(host, views)
    const book = await importText(views.library, 'Facts here.\n\nOther section.')
    const { documentId, revision } = book.edition
    const { handle } = await views.open(peer, { sourceId, documentId, revision }, signal)
    const shard = await book.read('u0', signal)
    assert('unit' in shard)
    const value = anchor(book.edition, [flowPart(shard, { start: 0, end: 5 })])
    const validated = await views.validate(views.view(peer, handle), { handle, anchor: value }, signal)
    const input = { kind: 'document', intent: 'ask', selectionId: validated.selectionId }
    const prepared = await evidence.provider.prepare({ topicId, sourceId, input, peer, signal })
    await assert.rejects(evidence.provider.prepare({ topicId, sourceId, input, peer, signal }))
    const quote = prepared.quote
    const msg = { role: 'user', id: 'm1', source: { kind: 'user' }, content: [{ type: 'text', text: `> ${quote.replaceAll('\n', '\n> ')}` }] } as unknown as UserMessage
    const request = { topicId, sourceId, message: msg, quotes: [quote], claimed: new Set<number>(), signal }
    assert.deepEqual(await evidence.provider.claim({ ...request, topicId: 'different' }), [])
    assert.deepEqual(await evidence.provider.claim({ ...request, quotes: [quote.slice(0, -1)] }), [])
    const claims = await evidence.provider.claim(request)
    assert.equal(claims.length, 1)
    const doc = String(claims[0]!.record.doc)
    // The user's own message reads like a quote: a place, then the passage; id and alias stay in the notice.
    assert.equal(quote, 'Read.md · L1\nFacts'); assert(!quote.includes(doc))
    assert.equal(await evidence.resolve(topicId, doc), undefined)
    assert.equal(await evidence.grant(topicId, doc), undefined)
    const notice = evidenceNotice('m1', [quote], claims)
    assert(messageText(notice.content).includes(doc))
    const event = (type: string, data: unknown) => ({ type, data }) as unknown as SessionEvent
    const start = event('turn/start', { turn: 1 })
    const sent = event('user/message', msg), logged = event('user/message', notice)
    evidence.fold.restored(topicId, [start, logged])
    assert.equal(await evidence.grant(topicId, doc), undefined)
    evidence.fold.restored(topicId, [start, sent, logged])
    assert.equal((await evidence.resolve(topicId, doc))?.doc, doc)
    assert.equal((await evidence.resolve(topicId, 'read.md'))?.doc, doc, 'the file name names the document')
    assert.equal(await evidence.resolve('other-topic', doc), undefined)
    // The evidence line names the document and the way to read all of it, nothing about permission.
    assert.match(claims[0]!.location, /citer_read\(\{"doc":"D[0-9a-f]{8}"\}\)/u); assert.doesNotMatch(claims[0]!.location, /allowed|only when/u)
    const tools = new Map<string, ToolDefinition>()
    const ctx = { on() {}, tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } } } as unknown as Context
    const agent = { session: { id: topicId } }
    await readerFeature(views, evidence).setup!(ctx, { topicId, sourceId, agent } as unknown as TopicAgentInfo)
    assert.equal(tools.size, 5)
    const call = async (name: string, args: Record<string, unknown>) => {
      const tool = tools.get(name)!
      const result = await tool.execute({ doc, ...args }, { agent, signal } as unknown as Parameters<typeof tool.execute>[1])
      assert(typeof result === 'string')
      const blocks = tool.output.render(args, result)
      return { body: JSON.parse(messageText(blocks)), meta: tool.output.presentationMeta!(args, result) }
    }
    // A quote of the first block opens the rest of the document: no scope, no budget.
    assert.equal((await call('citer_read', { target: { unit: 'u13' } })).body.items[0].text, 'Other section.')
    assert.equal((await call('citer_find', { query: 'Other' })).body.items.length, 1)
    assert.equal((await call('citer_read', { doc: 'Read.md' })).body.items.length, 2, 'the title works as doc')
  for (const size of [{ maxBytes: 49_152 }, { maxChars: 1 }]) assert.equal((await call('citer_read', { doc: 'Read.md', ...size })).body.items.length, 2, 'a size out of range is met as well as possible')
    const unknown = (await call('citer_read', { doc: 'Missing paper' })).body
    assert.equal(unknown.error, 'UNKNOWN_DOC'); assert(unknown.message.includes(doc), 'a wrong doc lists the documents of the Topic')
    const wrong = (await call('citer_read', { target: { unit: 'u99' } })).body
    assert.equal(wrong.error, 'NO_UNIT'); assert.match(wrong.message, /citer_outline/u)
    for (let i = 0; i < 30; i++) assert.equal((await call('citer_outline', {})).body.error, undefined, 'no count of calls per turn')
    const read = await call('citer_read', { target: { unit: 'u0' } })
    assert.equal(read.body.items[0].text, 'Facts here.')
    // The transcript row opens the document at the first cited spot; the model sees none of it.
    const place = (read.meta as { place: { title: string; anchor: Anchor } }).place
    assert.deepEqual([place.title, place.anchor.documentId, place.anchor.parts[0]?.quote?.exact], [book.edition.title, documentId, 'Facts here.'])
    assert(!JSON.stringify(read.body).includes('place'))
    assert.deepEqual(await evidence.links(topicId, [read.body.items[0].cite]), [])
    const result = event('tool/result', { message: { toolCallId: 'reader-call' }, meta: read.meta })
    evidence.fold.appended(topicId, result)
    assert.deepEqual(await evidence.links(topicId, [read.body.items[0].cite]), [])
    evidence.fold.appended(topicId, event('tool/call', { name: 'citer_read', callId: 'reader-call' }))
    evidence.fold.appended(topicId, result)
    assert.equal((await evidence.links(topicId, [read.body.items[0].cite]))[0]?.anchor.parts[0]?.quote?.exact, 'Facts here.')
    const cite = `[cite:${prepared.evidenceId}]`
    const answer = (id: string, text: string) => event('assistant/message', { message: { id, content: [{ type: 'text', text }] } })
    evidence.fold.appended(topicId, answer('a1', `\`${cite}\``))
    evidence.fold.appended(topicId, answer('a2', cite))
    assert.deepEqual(await evidence.answer(topicId, 'a1'), [])
    assert.equal((await evidence.answer(topicId, 'a2'))[0]?.anchor.documentId, documentId)
    // The link form the model now writes resolves the same way and is marked as linked in the text.
    evidence.fold.appended(topicId, answer('a3', `Facts [第 1 行](https://cite.invalid/${prepared.evidenceId}).`))
    assert.deepEqual((await evidence.answer(topicId, 'a3')).map(c => [c.citationId, c.linked]), [[prepared.evidenceId, true]])
    assert.equal((await evidence.answer(topicId, 'a2'))[0]?.linked, undefined)
    await views.delete({ documentId, revision, confirm: documentId })
    assert.equal((await evidence.answer(topicId, 'a2'))[0]?.anchor.parts[0]?.quote?.exact, 'Facts')
  })
})

test('long reads, outlines and searches end with the exact call for the rest, counted in Chinese characters', async () => {
  await fixture(async (root, views) => {
    const evidence = new ReaderEvidence({ assetsDir: (id: string) => join(root, 'assets', id) } as TopicHost, views)
    const sections = 150
    const body = (i: number) => `第${i}段：这是一段中文正文，用来检验读取按字符计算，而不是按字节计算。`.repeat(12)
    const book = await importText(views.library, Array.from({ length: sections }, (_, i) => `## 第${i}节\n\n${body(i)}`).join('\n\n'))
    const { handle } = await views.open(peer, { sourceId, documentId: book.edition.documentId, revision: book.edition.revision }, signal)
    const shard = await book.read('u0', signal)
    assert('unit' in shard)
    const validated = await views.validate(views.view(peer, handle), { handle, anchor: anchor(book.edition, [flowPart(shard, { start: 3, end: 6 })]) }, signal)
    const prepared = await evidence.provider.prepare({ topicId, sourceId, input: { kind: 'document', intent: 'ask', selectionId: validated.selectionId }, peer, signal })
    const msg = { role: 'user', id: 'm1', source: { kind: 'user' }, content: [{ type: 'text', text: `> ${prepared.quote.replaceAll('\n', '\n> ')}` }] } as unknown as UserMessage
    const claims = await evidence.provider.claim({ topicId, sourceId, message: msg, quotes: [prepared.quote], claimed: new Set<number>(), signal })
    const event = (type: string, data: unknown) => ({ type, data }) as unknown as SessionEvent
    evidence.fold.restored(topicId, [event('turn/start', { turn: 1 }), event('user/message', msg), event('user/message', evidenceNotice('m1', [prepared.quote], claims))])
    const tools = new Map<string, ToolDefinition>()
    const ctx = { on() {}, tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } } } as unknown as Context
    const agent = { session: { id: topicId } }
    await readerFeature(views, evidence).setup!(ctx, { topicId, sourceId, agent } as unknown as TopicAgentInfo)
    const call = async (name: string, args: Record<string, unknown>) => {
      const tool = tools.get(name)!
      const text = messageText(tool.output.render(args, await tool.execute(args, { agent, signal } as unknown as Parameters<typeof tool.execute>[1]) as string))
      assert.ok(text.length <= 45_000, `${name} stays below the size DSH keeps inline: ${text.length} ${text.slice(-400)}`)
      return { text, body: JSON.parse(text) }
    }
    /** The call a `more` sentence names, exactly as the model would copy it. */
    const follow = (more: string) => {
      const [, name, args] = /(citer_\w+)\((\{.*\})\)\.$/u.exec(more)!
      return call(name!, JSON.parse(args!))
    }
    const doc = String(claims[0]!.record.doc)
    assert.equal((await evidence.resolve(topicId, doc))?.doc, doc, JSON.stringify([prepared.quote, claims.length]))
    let read = await call('citer_read', { doc })
    const seen = new Set<string>(), sizes: number[] = []
    for (let calls = 0; ; calls++) {
      assert.ok(calls < 20 && read.body.items, read.text.slice(0, 300))
      for (const item of read.body.items) for (const [, n] of item.text.matchAll(/第(\d+)节/gu)) seen.add(n)
      if (!read.body.more) break
      sizes.push(read.text.length)
      read = await follow(read.body.more)
    }
    assert.equal(seen.size, sections, 'the cursor chain reaches every section')
    // A byte budget of the same number would hold a third of these Chinese characters.
    assert.ok(sizes.length >= 2 && sizes.every(size => size > 30_000), String(sizes))
    let outline = await call('citer_outline', { doc, limit: 50 })
    const headings: string[] = []
    for (;;) {
      headings.push(...outline.body.items.map((item: { title: string }) => item.title))
      if (!outline.body.more) break
      outline = await follow(outline.body.more)
    }
    assert.deepEqual(headings, Array.from({ length: sections }, (_, i) => `第${i}节`))
    const find = await call('citer_find', { doc, query: '中文正文', mode: 'literal' })
    assert.ok(find.body.items.length > 0 && find.body.more, find.text.slice(-300))
    const later = await follow(find.body.more)
    const cites = new Set([...find.body.items, ...later.body.items].map((item: { cite: string }) => item.cite))
    assert.ok(later.body.items.length > 0 && cites.size === find.body.items.length + later.body.items.length, 'the next page brings other hits')
    assert.match(find.body.around, /citer_read\(\{"doc":"D[0-9a-f]{8}","around":"<cite>"\}\)/u)
    // A selection is counted in characters: 9000 Chinese characters are 27 000 bytes and still one quote.
    const wide = await importText(views.library, '长'.repeat(9000))
    const opened = await views.open(peer, { sourceId, documentId: wide.edition.documentId, revision: wide.edition.revision }, signal)
    const block = await wide.read('u0', signal)
    assert('unit' in block)
    const picked = await views.validate(views.view(peer, opened.handle), { handle: opened.handle, anchor: anchor(wide.edition, [flowPart(block, { start: 0, end: 9000 })]) }, signal)
    assert.equal(picked.excerpt.length, 9000)
  })
})

test('a message without a quote names the document on screen and its page, once, and again after a page turn or a compaction', async () => {
  await fixture(async root => {
    const documentId = randomUUID(), revision = 'b'.repeat(64)
    const edition = EditionSchema.parse({ schema: 2, documentId, revision, rendition: revision, bytes: 9, format: 'pdf', importedAt: 1, title: 'plos-social.pdf',
      layout: 'fixed', projectionId: 'test', pageCount: 6, outlineState: 'none' })
    let page = 3, open = true
    const views = { showing: (source: string, id: string, rev: string) => open && source === sourceId && id === documentId && rev === revision
      ? { edition, row: () => ({ page }) } : undefined } as unknown as ReaderViews
    const host = { assetsDir: (id: string) => join(root, 'assets', id), topic: () => ({ document: { documentId, revision, title: edition.title } }) } as unknown as TopicHost
    const evidence = new ReaderEvidence(host, views)
    let step: ((exec: object, next: () => object) => Promise<{ messages: UserMessage[] }>) | undefined
    const ctx = { tools: { register() {} }, logger: { warn: (...args: unknown[]) => assert.fail(args.join(' ')) },
      on(name: string, listener: typeof step) { if (name === 'agent/pre-step') step = listener } } as unknown as Context
    await readerFeature(views, evidence).setup!(ctx, { topicId, sourceId, agent: { session: { id: topicId } } } as unknown as TopicAgentInfo)
    const send = async (text: string) => (await step!({ signal }, () => ({ kind: 'enter', messages: [{ id: 'm', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] }] }))).messages.slice(1)
    let seq = 0
    const log = (event: object) => { evidence.fold.appended(topicId, { seq: ++seq, ...event } as unknown as SessionEvent) }
    const [first] = await send('讲讲这一页')
    const said = messageText(first!.content), doc = /doc="(D[0-9a-f]{8})"/u.exec(said)![1]!
    assert.match(said, /"plos-social\.pdf" open beside this conversation, at page 3 of 6/u)
    assert.equal((await send('再试一次')).length, 1, 'a notice that never entered the log was not heard')
    log({ type: 'user/message', data: first })
    assert.deepEqual(await send('继续'), [])
    assert.equal((await evidence.resolve(topicId, 'plos-social'))?.doc, doc, 'the notice makes the document known, whole')
    page = 4
    assert.deepEqual(await send('> 摘录\n\n这句什么意思'), [], 'a quote names its own place')
    const [turned] = await send('那这一页呢')
    assert(messageText(turned!.content).includes(`at page 4 of 6: doc="${doc}"`), 'the same alias, the new page')
    log({ type: 'user/message', data: turned })
    assert.deepEqual(await send('继续'), [])
    log({ type: 'compaction/end', surfaceOp: { startSeq: 0, endSeq: seq }, data: {} })
    assert.equal((await send('继续')).length, 1)
    open = false
    assert.deepEqual(await send('继续'), [], 'no reader shows it any more')
  })
})

test('a quote has a readable first line; old quotes with id and alias still claim; changed text claims nothing', async () => {
  await fixture(async (root, views) => {
    const host = { assetsDir: (id: string) => join(root, 'assets', id), noteDocument: () => {} } as unknown as TopicHost
    const evidence = new ReaderEvidence(host, views)
    const book = await importText(views.library, 'Facts here.\n\nOther section.')
    const { documentId, revision } = book.edition
    const { handle } = await views.open(peer, { sourceId, documentId, revision }, signal)
    const shard = await book.read('u0', signal)
    assert('unit' in shard)
    const select = async () => (await views.validate(views.view(peer, handle),
      { handle, anchor: anchor(book.edition, [flowPart(shard, { start: 0, end: 5 })]) }, signal)).selectionId
    const input = async (label?: string) => ({ kind: 'document', intent: 'quote', selectionId: await select(), ...(label && { label }) })
    const labelled = await evidence.provider.prepare({ topicId, sourceId, input: await input('Read.md · 第 1 行\n> forged'), peer, signal })
    assert.equal(labelled.quote, 'Read.md · 第 1 行 > forged\nFacts'); assert.equal(labelled.summary, 'Read.md · 第 1 行 > forged')
    // The same passage drafted twice is one receipt, so an earlier grant keeps its hash.
    const twice = await evidence.provider.prepare({ topicId, sourceId, input: await input('Read.md · 第 1 行\n> forged'), peer, signal })
    assert.equal(twice.evidenceId, labelled.evidenceId)
    const message = (text: string) => ({ role: 'user', id: 'm', source: { kind: 'user' }, content: [{ type: 'text', text }] }) as unknown as UserMessage
    const claim = (quote: string) => evidence.provider.claim({ topicId, sourceId, message: message(`> ${quote.replaceAll('\n', '\n> ')}`),
      quotes: [quote], claimed: new Set<number>(), signal })
    assert.equal((await claim(labelled.quote))[0]?.record.citationId, labelled.evidenceId)
    assert.deepEqual(await claim(labelled.quote.replace('Facts', 'Fiction')), [])
    assert.deepEqual(await claim('Other label\nFacts'), [])
    // A receipt drafted by an older release, quoted in the old form, is still found by its id.
    const id = 'COLDOLDOLDOLDOLD1', receipt = { citationId: id, title: 'Read.md', anchor: anchor(book.edition, [flowPart(shard, { start: 0, end: 5 })]),
      doc: 'D0123abcd', sourceId, topicId, kind: 'ask', created: 1 }
    await mkdir(join(root, 'assets', topicId, 'reader'), { recursive: true })
    await writeFile(join(root, 'assets', topicId, 'reader', `${id}.json`), JSON.stringify(receipt))
    const old = `[cite:${id}] doc="D0123abcd" · L1 · Read.md\nFacts`
    const [found] = await claim(old)
    assert.equal(found?.record.doc, 'D0123abcd'); assert.match(found!.location, /citer_read/u)
  })
})

test('workspace previews stay unpublished, reject drift, and close without leaving a saved document', async () => {
  await fixture(async (root, views) => {
    const bytes = new TextEncoder().encode('A sample workspace file')
    let version = 'v1'
    const stat = () => ({ version, bytes: bytes.length, absolutePath: 'D:\\private\\Lectures\\demo.txt' })
    views.workspace = { scopeOf: async () => ({}), stat: async () => stat(),
      readBytes: async () => ({ ...stat(), data: bytes, offset: 0, eof: true }) } as unknown as NonNullable<ReaderViews['workspace']>
    const preview = await views.open(peer, { sourceId, path: 'demo.txt' }, signal)
    assert(preview.transient)
    assert.deepEqual(await readdir(join(root, 'library', 'books')), [])
    const view = views.view(peer, preview.handle)
    version = 'v2'
    await assert.rejects(views.save(view, signal), /changed/u)
    await views.closeView(view)
    assert.deepEqual(await readdir(join(root, 'library', 'staging')), [])
    const second = await views.open(peer, { sourceId, path: 'demo.txt' }, signal)
    const saved = await views.save(views.view(peer, second.handle), signal)
    assert.equal(saved.transient, false)
    assert.equal(saved.folder, 'Lectures')
    assert.equal(saved.edition.title, 'demo.txt')
    const dir = join(root, 'library', 'books', saved.edition.documentId)
    assert.deepEqual(JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8')), { folder: 'Lectures' })
    z.strictObject({ edition: EditionSchema, total: z.int().positive().max(250_000) }).parse(JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')))
    assert.equal((await readdir(join(root, 'library', 'books'))).length, 1)
    // A preview of bytes already in the library is that document, so runs and marks started from it stay in view.
    const again = await views.open(peer, { sourceId, path: 'demo.txt' }, signal)
    assert.equal(again.transient, false); assert.equal(again.edition.documentId, saved.edition.documentId)
    assert.deepEqual(await readdir(join(root, 'library', 'staging')), [])
  })
})

test('snippets drop partial boundary words and keep the canonical match intact', () => {
  const text = 'ing. 2 Derivation\nWe measure the period of a simple oscillator.\nAssume a small displacement from equilibrium. More.'
  const start = text.indexOf('oscillator')
  const parts = snippetParts({ text, snippet: { start: 5, end: text.length + 5 }, match: { start: start + 5, end: start + 15 } })
  assert.equal(parts.match, 'oscillator')
  assert(!parts.before.startsWith('ing.'))
  assert(parts.before.endsWith('simple '))
  assert(parts.after.startsWith('. Assume'))
})

test('wire limits and owner gate reject untrusted ids, oversized windows and malformed images', () => {
  assert.throws(() => owner(undefined))
  assert.throws(() => owner({ ...peer, principal: { kind: 'visitor' } } as unknown as PeerScope))
  assert.throws(() => pngOf('SGVsbG8='))
  assert(!READER_SCHEMAS.ReaderPut.safeParse({ uploadId: randomUUID(), offset: 0, base64: 'A'.repeat(UPLOAD_CHUNK * 2) }).success)
  assert(!READER_SCHEMAS.ReaderAsset.safeParse({ kind: 'cmaps', filename: '../a.bcmap' }).success)
  assert(!READER_SCHEMAS.ReaderOpen.safeParse({ documentId: '..', revision: 'a'.repeat(64), sourceId }).success)
})

test('read-only distribution assets remain readable from a package manager store', async () => {
  await fixture(async (_root, views) => {
    const worker = await views.asset({ kind: 'worker', filename: 'pdf.worker.min.mjs' }, signal)
    assert(worker instanceof Uint8Array && worker.byteLength > 1_000_000)
    const cmap = await views.asset({ kind: 'cmaps', filename: 'UniGB-UCS2-H.bcmap' }, signal)
    assert(cmap.byteLength > 0)
    await assert.rejects(views.asset({ kind: 'cmaps', filename: '../a.bcmap' }, signal))
  })
})
