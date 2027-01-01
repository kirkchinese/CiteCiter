import { fork, type ForkOptions, type SpawnOptions } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import { extractLimits, OpenRequestSchema, ReplySchema, type ExtractCode, type OpenRequest, type Reply } from './extract-ipc.ts'
import { MAX_PDF_BYTES, PDF_PROJECTION, type PageShard, type PdfInfo } from './model.ts'

export type { ExtractCode } from './extract-ipc.ts'

/** Stable error codes for UI translation. File paths and parser stacks are not returned over IPC. */
export class PdfExtractError extends Error {
  readonly code: ExtractCode
  readonly page: number | undefined
  constructor(code: ExtractCode, message: string, page?: number) {
    super(message)
    this.name = 'PdfExtractError'
    this.code = code
    this.page = page
  }
}

export interface ExtractOptions {
  signal?: AbortSignal
  /** Deadlines cover opening and each individual page, not idle time between calls. */
  timeoutMs?: number
  /** Prefer process isolation for imported PDFs; thread mode is the lighter default for trusted input. */
  isolation?: 'thread' | 'process'
  /** Node executable and explicit child environment. Electron hosts can pass ELECTRON_RUN_AS_NODE=1. */
  execPath?: string
  env?: NodeJS.ProcessEnv
  /** Process-wide sampled RSS ceiling while parsing, in MiB. Not an OS hard memory limit. */
  rssLimitMb?: number
  /** Separate ESM entry and local offline asset root. Required in packaged builds. */
  workerUrl?: URL
  assets?: string
  /** Explicit file URLs override assets/legacy/build/pdf{,.worker}.min.mjs. */
  pdfUrl?: URL
  pdfWorkerUrl?: URL
}
export interface PdfExtractor {
  info: PdfInfo
  projectionId: string
  /** One request at a time. A timeout terminates this extractor; reopen to retry or skip. */
  page(number: number, measure?: boolean): Promise<PageShard>
  close(): Promise<void>
}

async function configuration(source: string | Uint8Array, options: ExtractOptions): Promise<{ workerUrl: URL; request: OpenRequest }> {
  const size = typeof source === 'string' ? await stat(source).then(file => file.isFile() ? file.size : 0, (_unreadable: unknown) => 0) : source.length
  if (!size || size > MAX_PDF_BYTES) throw new PdfExtractError('INVALID_INPUT', 'Invalid PDF size or path')
  const development = import.meta.url.endsWith('/node.ts') && !import.meta.url.includes('/node_modules/')
  if (!development && (!options.workerUrl || !options.assets))
    throw new PdfExtractError('INCOMPATIBLE_RUNTIME', 'Packaged PDF extraction requires workerUrl and assets')
  const workerUrl = options.workerUrl ?? new URL('./worker.ts', import.meta.url)
  const assets = options.assets ? resolve(options.assets) : dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')))
  const pdfUrl = options.pdfUrl ?? pathToFileURL(join(assets, 'legacy/build/pdf.min.mjs'))
  const pdfWorkerUrl = options.pdfWorkerUrl ?? pathToFileURL(join(assets, 'legacy/build/pdf.worker.min.mjs'))
  if ([workerUrl, pdfUrl, pdfWorkerUrl].some(url => url.protocol !== 'file:'))
    throw new PdfExtractError('INVALID_INPUT', 'PDF extraction requires local runtime files')
  const data = OpenRequestSchema.safeParse({
    // Do not serialize the unbounded backing storage of a small Buffer.subarray.
    source: typeof source === 'string' ? resolve(source) : new Uint8Array(source), assets,
    pdfUrl: pdfUrl.href, pdfWorkerUrl: pdfWorkerUrl.href, rssLimitMb: options.rssLimitMb ?? 320,
  })
  if (!data.success) throw new PdfExtractError('INVALID_INPUT', 'Invalid PDF extractor configuration')
  return { workerUrl, request: data.data }
}

function forwardErrors(stream: NodeJS.ReadableStream) {
  // PDF.js probes optional drawing APIs even when rendering is disabled.
  let missingCanvas = false
  createInterface({ input: stream }).on('line', line => {
    if (missingCanvas && (line === 'Require stack:' || line.startsWith('- '))) return
    missingCanvas = line.startsWith('Warning: Cannot load "@napi-rs/canvas"')
    if (!missingCanvas && !/^Warning: Cannot polyfill `(DOMMatrix|Path2D)`/u.test(line)) process.stderr.write(`${line}\n`)
  })
}

function start(workerUrl: URL, options: ExtractOptions, request: OpenRequest,
  receive: (reply: unknown) => void, fail: (reason: PdfExtractError) => void) {
  const exited = () => fail(new PdfExtractError('WORKER_EXIT', 'PDF extractor exited'))
  if (options.isolation === 'process') {
    // Node forwards fork options to spawn. ForkOptions omits windowsHide even on Windows.
    const childOptions: ForkOptions & Pick<SpawnOptions, 'windowsHide'> = {
      windowsHide: true,
      execPath: options.execPath ?? process.execPath, env: options.env ?? {}, serialization: 'advanced',
      execArgv: ['--no-addons', '--max-old-space-size=128', '--max-semi-space-size=8'],
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    }
    const child = fork(workerUrl, [], childOptions)
    const closed = new Promise<void>(resolve => child.once('close', () => resolve()))
    forwardErrors(child.stderr!)
    child.on('message', receive).on('error', exited).on('exit', exited)
    let initial: OpenRequest | undefined = request
    return {
      send(page?: number, measure?: boolean) {
        child.send(page === undefined ? initial! : { page, ...(measure && { measure }) }, error => { if (error) exited() })
        initial = undefined
      },
      async terminate() { if (child.pid && child.exitCode === null && !child.signalCode) child.kill('SIGKILL'); await closed },
    }
  }
  const worker = new Worker(workerUrl, {
    workerData: request, resourceLimits: extractLimits, execArgv: ['--no-addons'], stderr: true,
  })
  forwardErrors(worker.stderr)
  worker.on('message', receive).on('exit', exited).on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') fail(new PdfExtractError('MEMORY_LIMIT', 'PDF extractor heap limit exceeded'))
    else exited()
  })
  return {
    send(page?: number, measure?: boolean) { if (page !== undefined) worker.postMessage({ page, ...(measure && { measure }) }) },
    async terminate() { await worker.terminate() },
  }
}

/** Pull-based extraction. Pass a trusted immutable path to avoid unnecessary byte copies; always await close(). */
export async function openPdf(source: string | Uint8Array, options: ExtractOptions = {}): Promise<PdfExtractor> {
  const { signal, timeoutMs = 15_000 } = options
  const aborted = () => new PdfExtractError('ABORTED', 'PDF extraction aborted')
  if (signal?.aborted) throw aborted()
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120_000)
    throw new PdfExtractError('INVALID_INPUT', 'Invalid deadline')
  const { workerUrl, request: config } = await configuration(source, options)
  if (signal?.aborted) throw aborted()
  let pending: PromiseWithResolvers<Reply> | undefined, stopping: Promise<void> | undefined
  let transport: ReturnType<typeof start>
  const abort = () => { void close(aborted()) }
  function close(reason = new PdfExtractError('CLOSED', 'PDF extractor closed')): Promise<void> {
    signal?.removeEventListener('abort', abort)
    stopping ??= transport.terminate()
    pending?.reject(reason)
    return stopping
  }
  function receive(reply: unknown) {
    const parsed = ReplySchema.safeParse(reply)
    if (!parsed.success) { void close(new PdfExtractError('BAD_REPLY', 'Invalid PDF extractor reply')); return }
    pending?.resolve(parsed.data)
  }
  try { transport = start(workerUrl, options, config, receive, error => { void close(error) }) }
  catch (startupError) { throw new PdfExtractError('WORKER_EXIT', 'Could not start PDF extractor') }
  signal?.addEventListener('abort', abort, { once: true })
  async function request(page?: number, measure?: boolean): Promise<Exclude<Reply, { type: 'error' }>> {
    if (signal?.aborted) throw aborted()
    if (stopping) throw new PdfExtractError('CLOSED', 'PDF extractor closed', page)
    if (pending) throw new PdfExtractError('BUSY', 'PDF extractor busy', page)
    pending = Promise.withResolvers<Reply>()
    const timer = setTimeout(() => { void close(new PdfExtractError('TIMED_OUT', 'PDF extraction timed out', page)) }, timeoutMs)
    try {
      transport.send(page, measure)
      const result = await pending.promise
      if (result.type === 'error') {
        const error = new PdfExtractError(result.code, result.message, page)
        if (result.code !== 'PAGE_FAILED') await close(error)
        throw error
      }
      return result
    } finally { clearTimeout(timer); pending = undefined }
  }
  try {
    const result = await request()
    if (result.type !== 'ready' || result.projectionId !== PDF_PROJECTION)
      throw new PdfExtractError('INCOMPATIBLE_RUNTIME', 'Incompatible PDF worker')
    return { info: result.info, projectionId: result.projectionId, close: () => close(), async page(number, measure) {
      if (!Number.isInteger(number) || number < 1 || number > result.info.pageCount)
        throw new PdfExtractError('INVALID_INPUT', 'Invalid page', number)
      const reply = await request(number, measure)
      if (reply.type !== 'page' || reply.shard.page !== number) throw new PdfExtractError('BAD_REPLY', 'Unexpected page', number)
      return reply.shard
    } }
  } catch (error) { await close(); throw error }
}

/** Optional background pass. Let the host serialize foreground pulls between yields or during the rest interval. */
export async function* backgroundPages(pdf: PdfExtractor, pages: Iterable<number>, signal?: AbortSignal): AsyncGenerator<PageShard> {
  for (const page of pages) {
    signal?.throwIfAborted()
    const start = performance.now()
    const shard = await pdf.page(page)
    const rest = (performance.now() - start) * 4
    yield shard
    await delay(rest, undefined, { signal })
  }
}
