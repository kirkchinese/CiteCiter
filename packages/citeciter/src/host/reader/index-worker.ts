/** One bounded, disposable index thread. Only the isolated extraction child parses a PDF. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { buildFlow, decodeFlow, find, indexShard, LexiconSchema, MAX_FLOW_BYTES, MemoryIndex,
  PageShardSchema, textHash, type FlowBook, type IndexStore, type PageShard, type Unit } from '@citeciter/reader'
import { openPdf, PdfExtractError, type PdfExtractor } from '@citeciter/reader/node'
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
  if (!Buffer.from(header).includes('%PDF-')) throw new Error('PDF_DAMAGED')
  try {
    const { pageCount, labels, outline } = (await pdf(path)).info
    return infoSchema.parse({ total: pageCount, labels, outline })
  } catch (error) {
    if (error instanceof PdfExtractError) {
      if (error.code === 'PAGE_LIMIT') throw new Error('PDF_PAGE_LIMIT')
      if (error.code === 'PASSWORD_REQUIRED') throw new Error('PDF_ENCRYPTED')
      if (error.code === 'COPY_RESTRICTED') throw new Error('PDF_COPY_RESTRICTED')
      if (error.code === 'OPEN_FAILED') throw new Error('PDF_DAMAGED')
    }
    throw error
  }
}

async function cachedPage(book: IndexBook, unit: number) {
  const row = await readJson(join(book.derived, `${unit}.json`), diskSchema, maxShard)
  if (row.page.page !== unit || row.page.textHash !== textHash(row.page.text) || row.lex.unit !== unit ||
    row.lex.textHash !== row.page.textHash || row.lex.quality !== row.page.quality) throw new Error('Invalid page index')
  return row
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
    const row = await cachedPage(book, unit)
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
  // Storing every page and every posting of a textbook exceeds the worker heap. For large PDFs
  // retain only the postings requested; re-read original geometry for the handful of actual hits.
  const narrow = !source && book.total > 256 ? MemoryIndex.forQuery(query, unit => page(book, unit)) : undefined
  const selected = narrow?.index ?? memory
  for (const unit of scope) {
    if (!narrow && loaded.has(unit)) continue
    if (typeof unit === 'number') {
      const quality = completed[unit - 1]
      if (quality === '0') continue
      if (quality === 'x') {
        const gap: PageShard = { page: unit, quality: 'failed', text: '', textHash: textHash(''), runs: [],
          view: [0, 0, 1, 1], rotate: 0, userUnit: 1 }
        selected.put(gap); if (!narrow) loaded.add(unit)
        continue
      }
      if (narrow) narrow.add((await cachedPage(book, unit)).lex)
      else await page(book, unit, true)
    } else { memory.put(await page(book, unit)); loaded.add(unit) }
  }
  // Warming a different scope must not invalidate this snapshot's continuation.
  const store: IndexStore = { snapshot: `${book.edition.revision}:${book.edition.projectionId}:${completed}`,
    postings: selected.postings.bind(selected), coverage: selected.coverage.bind(selected),
    literal: selected.literal.bind(selected), shard: selected.shard.bind(selected) }
  return find(store, { units: scope }, query, cursor)
}

async function execute(command: Request): Promise<IndexReply[keyof IndexReply]> {
  switch (command.op) {
    case 'inspect': try { return await inspect(command.input) } finally { await release() }
    case 'page': return page(command.input.book, command.input.unit)
    case 'measure': return (await pdf(command.input.book.path)).page(command.input.page, true)
    case 'find': return search(command.input)
    case 'units': {
      const { book, from, count } = command.input
      await select(book.path)
      const source = await text(book.path, book.edition.format)
      const first = source.index(from)
      if (first < 0) throw new Error('Unknown flow block')
      return Array.from({ length: Math.max(0, Math.min(count, source.length - first)) }, (_, i) => source.unit(first + i))
    }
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
