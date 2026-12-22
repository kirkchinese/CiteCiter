/** One bounded, disposable index thread. Only the isolated extraction child parses a PDF. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { buildFlow, decodeFlow, find, indexShard, LexiconSchema, MAX_FLOW_BYTES, MemoryIndex,
  PageShardSchema, textHash, type FlowBook, type IndexStore, type PageShard, type Unit } from '@citeciter/reader'
import { openPdf, type PdfExtractor } from '@citeciter/reader/node'
import { z } from 'zod'
import { absent, atomic, fileSize, readJson, windowBytes } from './files.ts'
import { infoSchema, type IndexBook, type IndexReply, type IndexRequest, type Request } from './index-contract.ts'

const port = parentPort!
const runtime = workerData as { worker: string; assets: string; electron: boolean }
const diskSchema = z.strictObject({ page: PageShardSchema, lex: LexiconSchema })
const maxShard = 8 * 1024 * 1024
let extractor: PdfExtractor | undefined
let activePath: string | undefined
let flow: FlowBook | undefined
let memory = new MemoryIndex()
let loaded = new Set<Unit>()
let session = new AbortController()

async function release() {
  session.abort()
  await extractor?.close()
  extractor = undefined; flow = undefined; activePath = undefined
  memory = new MemoryIndex(); loaded = new Set(); session = new AbortController()
}

async function select(path: string) {
  if (path !== activePath) { await release(); activePath = path }
}

async function pdf(path: string) {
  await select(path)
  return extractor ??= await openPdf(path, { isolation: 'process', execPath: process.execPath,
    env: runtime.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}, workerUrl: new URL(runtime.worker),
    assets: runtime.assets, signal: session.signal })
}

async function text(path: string, format: string) {
  await select(path)
  if (flow) return flow
  await fileSize(path, MAX_FLOW_BYTES)
  const source = decodeFlow(await readFile(path))
  if (!source.trim()) throw new Error('Empty text document')
  return flow = buildFlow(source, format === 'markdown' ? 'markdown' : 'text')
}

async function inspect({ path, format }: IndexRequest['inspect']) {
  if (format !== 'pdf') {
    const book = await text(path, format)
    return infoSchema.parse({ total: book.length, outline: book.outline.slice(0, 4096), labels: null })
  }
  const size = await fileSize(path, 128 * 1024 * 1024)
  const header = await windowBytes(path, 0, Math.min(1024, size), size, session.signal)
  if (!Buffer.from(header).includes('%PDF-')) throw new Error('Invalid PDF signature')
  const { pageCount, labels, outline } = (await pdf(path)).info
  return infoSchema.parse({ total: pageCount, labels, outline })
}

async function page(book: IndexBook, unit: Unit, cachedOnly = false) {
  await select(book.path)
  if (book.edition.layout === 'flow') {
    const source = await text(book.path, book.edition.format)
    const index = typeof unit === 'string' ? source.index(unit) : -1
    if (index < 0) throw new Error('Unknown flow block')
    return source.shard(index)
  }
  if (typeof unit !== 'number' || !Number.isInteger(unit) || unit < 1 || unit > book.total) throw new Error('Unknown PDF page')
  if (loaded.has(unit)) {
    const result = await memory.shard(unit)
    if ('page' in result && result.quality !== 'failed') return result
    loaded.delete(unit)
  }
  const path = join(book.derived, `${unit}.json`)
  try {
    const row = await readJson(path, diskSchema, maxShard)
    if (row.page.page !== unit || row.page.textHash !== textHash(row.page.text)) throw new Error('Invalid page index')
    if (cachedOnly) { memory.put(row.page, row.lex); loaded.add(unit) }
    return row.page
  } catch (error) {
    if (!absent(error) && cachedOnly) throw error
    if (cachedOnly) throw new Error('Missing page index')
  }
  const shard = await (await pdf(book.path)).page(unit)
  await atomic(path, { page: shard, lex: indexShard(shard) }, maxShard)
  return shard
}

async function search({ book, units, query, cursor, completed }: IndexRequest['find']) {
  await select(book.path)
  const source = book.edition.layout === 'flow' ? await text(book.path, book.edition.format) : undefined
  const scope = units ?? Array.from({ length: book.total }, (_, i) => source ? source.unit(i) : i + 1)
  for (const unit of scope) {
    if (loaded.has(unit)) continue
    if (typeof unit === 'number') {
      const quality = completed[unit - 1]
      if (quality === '0') continue
      if (quality === 'x') {
        const gap: PageShard = { page: unit, quality: 'failed', text: '', textHash: textHash(''), runs: [],
          view: [0, 0, 1, 1], rotate: 0, userUnit: 1 }
        memory.put(gap); loaded.add(unit); continue
      }
      await page(book, unit, true)
    } else { memory.put(await page(book, unit)); loaded.add(unit) }
  }
  // Warming a different scope must not invalidate this snapshot's continuation.
  const store: IndexStore = { snapshot: `${book.edition.revision}:${book.edition.projectionId}:${completed}`,
    postings: memory.postings.bind(memory), coverage: memory.coverage.bind(memory),
    literal: memory.literal.bind(memory), shard: memory.shard.bind(memory) }
  return find(store, { units: scope }, query, cursor)
}

async function execute(command: Request): Promise<IndexReply[keyof IndexReply]> {
  switch (command.op) {
    case 'inspect': try { return await inspect(command.input) } finally { await release() }
    case 'page': return page(command.input.book, command.input.unit)
    case 'find': return search(command.input)
    case 'pause': await extractor?.close(); extractor = undefined; return null
    case 'release': await release(); return null
  }
}

port.on('message', (command: Request | { op: 'abort' }) => {
  if (command.op === 'abort') { session.abort(); return }
  void execute(command).then(value => port.postMessage({ ok: true, value }), async (error: unknown) => {
    await release()
    port.postMessage({ ok: false, message: error instanceof Error ? error.message : 'Index failure' })
  })
})
