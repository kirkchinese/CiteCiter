import { createHash } from 'node:crypto'
import { open, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parentPort, Worker, workerData, type MessagePort } from 'node:worker_threads'
import { extractLimits, OpenRequestSchema, PageRequestSchema, type ExtractCode, type OpenRequest, type Reply } from './extract-ipc.ts'
import { MAX_PDF_BYTES, PDF_PROJECTION } from './model.ts'
import { checkPdf, checkPdfVersion, CopyRestrictedError, PageLimitError, pdfInfo, pdfOptions, projectPage } from './pdf.ts'

/** Only the plugin resolves immutable private paths. Recheck the opened handle before allocating. */
async function read(source: string | Uint8Array): Promise<Uint8Array> {
  if (source instanceof Uint8Array) return source
  const file = await open(source, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || !stat.size || stat.size > MAX_PDF_BYTES) throw new Error('Invalid PDF size')
    const data = new Uint8Array(stat.size)
    for (let cursor = 0; cursor < data.length;) {
      const { bytesRead } = await file.read(data, cursor, data.length - cursor, cursor)
      if (!bytesRead) throw new Error('Short PDF read')
      cursor += bytesRead
    }
    return data
  } finally { await file.close() }
}

async function assetVersion(root: string): Promise<string> {
  const hash = createHash('sha256')
  for (const kind of ['cmaps', 'standard_fonts', 'wasm']) {
    for (const filename of (await readdir(join(root, kind))).sort()) {
      if (!/\.(?:bcmap|ttf|pfb|js|wasm)$/u.test(filename)) continue
      hash.update(`${kind}/${filename}\0`).update(await readFile(join(root, kind, filename)))
    }
  }
  return `cmaps-fonts-wasm-${hash.digest('hex').slice(0, 16)}`
}

function failure(code: ExtractCode, message: string): Reply { return { type: 'error', code, message } }

async function extract(port: MessagePort, request: OpenRequest) {
  const { assets, source, pdfUrl, pdfWorkerUrl } = request
  let pdf: typeof import('pdfjs-dist/legacy/build/pdf.mjs')
  try {
    pdf = await import(pdfUrl)
    checkPdfVersion(pdf.version, await assetVersion(assets))
    pdf.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  } catch (missingRuntime) {
    port.postMessage(failure('INCOMPATIBLE_RUNTIME', 'Missing or incompatible PDF.js runtime or offline assets'))
    return
  }
  const task = pdf.getDocument({ ...pdfOptions, data: await read(source), disableFontFace: true,
    cMapUrl: join(assets, 'cmaps') + '/', standardFontDataUrl: join(assets, 'standard_fonts') + '/',
    wasmUrl: join(assets, 'wasm') + '/' })
  task.onPassword = () => { port.postMessage(failure('PASSWORD_REQUIRED', 'Password-protected PDFs are unsupported')) }
  const doc = await task.promise
  await checkPdf(doc, pdf.PermissionFlag.COPY)
  const info = await pdfInfo(doc)
  port.postMessage({ type: 'ready', info, projectionId: PDF_PROJECTION } satisfies Reply)
  let pulls = 0
  port.on('message', async (value: unknown) => {
    try {
      const request = PageRequestSchema.parse(value)
      // Page cleanup alone retains shared PDF.js fonts and image resources across an entire book.
      // Pulls are serialized; trim between them, never concurrently with the next page.
      if (++pulls % 256 === 0) await doc.cleanup()
      const page = await doc.getPage(request.page)
      try {
        const { shard } = await projectPage(page, undefined, request.measure)
        port.postMessage({ type: 'page', shard } satisfies Reply)
      } finally { page.cleanup() }
    } catch (pageError) {
      port.postMessage(failure('PAGE_FAILED', 'Page extraction failed or exceeded its text budget'))
    }
  })
}

/** In a fork the outer event loop monitors RSS even if the PDF parser blocks its own thread. No timer between pulls. */
function supervise() {
  let parser: Worker | undefined, watchdog: ReturnType<typeof setInterval> | undefined
  let ceiling = 0, stopped = false
  function finish(reply: Reply) {
    if (stopped) return
    clearInterval(watchdog)
    if (reply.type === 'error' && reply.code !== 'PAGE_FAILED') {
      stopped = true
      void parser?.terminate()
    }
    process.send!(reply)
  }
  function checkMemory() {
    if (process.memoryUsage.rss() > ceiling) finish(failure('MEMORY_LIMIT', 'PDF extractor RSS limit exceeded'))
  }
  process.on('disconnect', () => process.exit(0))
  process.on('message', (value: unknown) => {
    if (stopped) return
    if (!parser) {
      const request = OpenRequestSchema.parse(value)
      ceiling = request.rssLimitMb * 1024 * 1024
      parser = new Worker(pathToFileURL(process.argv[1]!), {
        workerData: request, resourceLimits: extractLimits, execArgv: ['--no-addons'],
      })
      parser.on('message', (reply: Reply) => { checkMemory(); finish(reply) })
      parser.on('error', (error: NodeJS.ErrnoException) => finish(failure(
        error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'MEMORY_LIMIT' : 'WORKER_EXIT', 'PDF parser worker failed')))
      parser.on('exit', () => finish(failure('WORKER_EXIT', 'PDF parser worker exited')))
    } else parser.postMessage(PageRequestSchema.parse(value))
    watchdog = setInterval(checkMemory, 100)
    checkMemory()
  })
}

if (parentPort) {
  const port = parentPort
  void extract(port, OpenRequestSchema.parse(workerData)).catch((error: unknown) => {
    port.postMessage(error instanceof PageLimitError ? failure('PAGE_LIMIT', error.message)
      : error instanceof CopyRestrictedError ? failure('COPY_RESTRICTED', error.message)
      : failure('OPEN_FAILED', 'PDF could not be opened'))
  })
} else if (process.send) supervise()
else throw new Error('The PDF extractor needs a parent message channel')
