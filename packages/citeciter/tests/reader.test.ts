import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { anchor, flowPart, AnnotationSchema, EditionSchema, ReadingPlaceSchema } from '@citeciter/reader'
import { z } from 'zod'
import { snippetParts } from '../src/client/reader/presentation.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { evidenceNotice, messageText } from '../src/host/evidence.ts'
import type { TopicAgentInfo, TopicHost } from '../src/host/feature.ts'
import { ReaderEvidence, grantedUnits } from '../src/host/reader/evidence.ts'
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

test('only the correct Topic, complete submitted quote and committed notice activate an immutable grant', async () => {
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
    assert(quote.includes(`doc="${doc}"`))
    assert.equal(evidence.soleAlias(topicId), undefined)
    assert.equal(await evidence.grant(topicId, doc), undefined)
    const notice = evidenceNotice('m1', [quote], claims)
    assert(messageText(notice.content).includes(doc))
    const event = (type: string, data: unknown) => ({ type, data }) as unknown as SessionEvent
    const start = event('turn/start', { turn: 1 })
    const sent = event('user/message', msg), logged = event('user/message', notice)
    evidence.fold.restored(topicId, [start, logged])
    assert.equal(await evidence.grant(topicId, doc), undefined)
    evidence.fold.restored(topicId, [start, sent, logged])
    assert.equal(evidence.soleAlias(topicId), doc)
    assert.equal(evidence.soleAlias('other-topic'), undefined)
    assert.deepEqual(grantedUnits((await evidence.grant(topicId, doc))!), ['u0'])
    const budget = evidence.ledger(topicId)!
    assert(budget.bytes < 24 * 1024)
    const tools = new Map<string, ToolDefinition>()
    const ctx = { tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool) } } } as unknown as Context
    const agent = { session: { id: topicId } }
    await readerFeature(views, evidence).setup!(ctx, { topicId, sourceId, agent } as unknown as TopicAgentInfo)
    assert.equal(tools.size, 4)
    const call = async (name: string, args: Record<string, unknown>) => {
      const tool = tools.get(name)!
      const result = await tool.execute({ doc, ...args }, { agent, signal } as unknown as Parameters<typeof tool.execute>[1])
      assert(typeof result === 'string')
      const blocks = tool.output.render(args, result)
      return { body: JSON.parse(messageText(blocks)), meta: tool.output.presentationMeta!(args, result) }
    }
    assert.equal((await call('citer_read', { target: { unit: 'u13' } })).body.error, 'DENIED')
    assert.equal((await call('citer_find', { query: 'Other' })).body.items.length, 0)
    const read = await call('citer_read', { target: { unit: 'u0' } })
    assert.equal(read.body.items[0].text, 'Facts here.')
    assert.deepEqual(await evidence.links(topicId, [read.body.items[0].cite]), [])
    const result = event('tool/result', { message: { toolCallId: 'reader-call' }, meta: read.meta })
    evidence.fold.appended(topicId, result)
    assert.deepEqual(await evidence.links(topicId, [read.body.items[0].cite]), [])
    evidence.fold.appended(topicId, event('tool/call', { name: 'citer_read', callId: 'reader-call' }))
    evidence.fold.appended(topicId, result)
    assert.equal((await evidence.links(topicId, [read.body.items[0].cite]))[0]?.anchor.parts[0]?.quote?.exact, 'Facts here.')
    for (let i = 0; i < 3; i++) assert(budget.reserve())
    assert.equal(budget.reserve(), false)
    const cite = `[cite:${prepared.evidenceId}]`
    const answer = (id: string, text: string) => event('assistant/message', { message: { id, content: [{ type: 'text', text }] } })
    evidence.fold.appended(topicId, answer('a1', `\`${cite}\``))
    evidence.fold.appended(topicId, answer('a2', cite))
    assert.deepEqual(await evidence.answer(topicId, 'a1'), [])
    assert.equal((await evidence.answer(topicId, 'a2'))[0]?.anchor.documentId, documentId)
    await views.delete({ documentId, revision, confirm: documentId })
    assert.equal((await evidence.answer(topicId, 'a2'))[0]?.anchor.parts[0]?.quote?.exact, 'Facts')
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
