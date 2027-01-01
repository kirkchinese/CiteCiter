import { AnnotationMode, getDocument, PDFDataRangeTransport, PDFWorker, PermissionFlag, TextLayer, version, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { ByteWindows, CHUNK, type ByteSource } from './bytes.ts'
import { checkPdf, checkPdfVersion, pdfOptions, projectPage } from './pdf.ts'
import { planCrop, rasters, RenderCleanup, untilAborted } from './raster.ts'
import type { Affine, Box, PageShard } from './model.ts'
import type { BrowserPdfAssets } from './pdf-viewer.tsx'

const resources = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' } as const
const cleanup = new WeakMap<PDFDocumentProxy, RenderCleanup>()

/** A dedicated port prevents PDF.js from falling back to parsing on the UI thread. */
export async function openBrowserPdf(source: ByteSource, signal: AbortSignal, fail: (error: unknown) => void, assets: BrowserPdfAssets) {
  checkPdfVersion(version, assets?.version)
  if (!assets.workerSource || typeof assets.fetchBinary !== 'function') throw new Error('Missing offline PDF.js assets')
  signal.throwIfAborted()
  const workerText = typeof assets.workerSource === 'string' ? assets.workerSource : await assets.workerSource(signal)
  signal.throwIfAborted()
  if (!workerText) throw new Error('Missing PDF.js worker')
  const windows = new ByteWindows(source)
  const url = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' }))
  let port: Worker
  try { port = new Worker(url, { type: 'module', name: 'Citer PDF' }) } finally { URL.revokeObjectURL(url) }
  const worker = PDFWorker.create({ port })
  const failed = Promise.withResolvers<never>()
  const reject = (reason: unknown) => {
    if (signal.aborted) return
    failed.reject(reason); fail(reason); close()
  }
  class Ranges extends PDFDataRangeTransport {
    override requestDataRange(begin: number, end: number) {
      windows.read(begin, end).then(bytes => { if (!signal.aborted) this.onDataRange(begin, bytes) }).catch(reject)
    }
    override abort() { windows.close() }
  }
  class BinaryDataFactory {
    async fetch({ kind, filename }: { kind: keyof typeof resources; filename: string }) {
      try {
        if (!Object.hasOwn(resources, kind) || !/^[A-Za-z0-9_-]+\.(?:bcmap|pfb|ttf|wasm|js)$/u.test(filename))
          throw new Error('Invalid PDF.js resource')
        const bytes = await assets.fetchBinary(resources[kind], filename, signal)
        signal.throwIfAborted()
        if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 2 * 1024 * 1024) throw new Error('Missing PDF.js resource')
        return new Uint8Array(bytes)
      } catch (error) { reject(error); throw error }
    }
  }
  const task = getDocument({ ...pdfOptions, worker, range: new Ranges(source.length, null), rangeChunkSize: CHUNK,
    BinaryDataFactory })
  let closed = false
  function close() {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', close)
    windows.close()
    failed.reject(signal.reason ?? new Error('PDF closed'))
    const terminate = () => { worker.destroy(); port.terminate(); TextLayer.cleanup() }
    const timeout = setTimeout(terminate, 1000)
    void task.destroy().catch((_alreadyDestroyed: unknown) => undefined).finally(() => { clearTimeout(timeout); terminate() })
  }
  signal.addEventListener('abort', close, { once: true })
  task.onPassword = () => reject(new Error('Password-protected PDFs are unsupported'))
  port.onerror = error => reject(new Error(error.message || 'PDF worker unavailable'))
  try {
    const doc = await Promise.race([task.promise, failed.promise])
    await checkPdf(doc, PermissionFlag.COPY)
    cleanup.set(doc, new RenderCleanup())
    return doc
  } catch (error) { close(); throw error }
}

async function render(page: PDFPageProxy, canvas: HTMLCanvasElement, scale: number, rotation: number, signal: AbortSignal, transform?: Affine) {
  signal.throwIfAborted()
  const viewport = page.getViewport({ scale, rotation })
  const canvasContext = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  const task = page.render({ canvas: null, canvasContext, viewport, annotationMode: AnnotationMode.DISABLE, ...(transform && { transform }) })
  const cancel = () => task.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try { await task.promise; signal.throwIfAborted() } finally { signal.removeEventListener('abort', cancel) }
}

interface PaintOptions {
  doc: PDFDocumentProxy
  page: PDFPageProxy
  surface: HTMLElement
  scale: number
  rotation: number
  priority(): number
  signal: AbortSignal
  cache: { current: Awaited<ReturnType<typeof projectPage>> | undefined }
  onPaint(): void
  onText(shard: PageShard): void
  onTextError(): void
  onEvict(): void
}

/** A visible raster and text layer have the exact same viewport, independent of raster DPR. */
export async function paint({ doc, page, surface, scale, rotation, priority, signal, cache, onPaint, onText, onTextError, onEvict }: PaintOptions) {
  const maintenance = cleanup.get(doc)!
  await untilAborted(maintenance.beforePaint(doc), signal)
  signal.throwIfAborted()
  const view = page.getViewport({ scale, rotation })
  // Five full-sized rows plus a requested image must fit concurrently.
  const limit = priority() === 3 ? 80_000 : 2_000_000
  const dpr = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(limit / (view.width * view.height)), 8192 / Math.max(view.width, view.height))
  const width = Math.max(1, Math.floor(view.width * dpr)), height = Math.max(1, Math.floor(view.height * dpr))
  const lease = rasters.acquire(width, height, priority, onEvict)
  let layer: InstanceType<typeof TextLayer> | undefined
  const dispose = () => {
    layer?.cancel(); rasters.release(lease); surface.replaceChildren(); maintenance.release(page)
  }
  try {
    await render(page, lease.canvas, scale, rotation, signal, [width / view.width, 0, 0, height / view.height, 0, 0])
    surface.replaceChildren(lease.canvas)
    onPaint()
    if (lease.thumbnail) {
      signal.addEventListener('abort', dispose, { once: true })
      return
    }
    const { content, shard } = cache.current ??= await untilAborted(projectPage(page, signal), signal)
    const text = document.createElement('div')
    text.className = 'cr-text'
    // Match PDF.js's document-local font measurements. A Chinese shell can otherwise widen untagged Latin runs.
    text.lang = content.lang || 'und'
    text.style.setProperty('--total-scale-factor', String(view.scale * page.userUnit))
    layer = new TextLayer({ textContentSource: content, viewport: view, container: text })
    await layer.render()
    signal.throwIfAborted()
    for (const run of shard.runs) {
      const span = layer.textDivs[run.item]!
      if (span.textContent !== shard.text.slice(run.start, run.end)) throw new Error('Text layer mismatch')
      span.dataset.run = String(run.item)
    }
    surface.append(text)
    onText(shard)
    signal.addEventListener('abort', dispose, { once: true })
  } catch (error) {
    if (signal.aborted || !surface.contains(lease.canvas)) { dispose(); throw error }
    // Text can exceed the projection budget while the original raster remains readable and croppable.
    signal.addEventListener('abort', dispose, { once: true })
    onTextError()
  }
}

/** Rasterize only the selected UV region in intrinsic orientation. */
export async function crop(doc: PDFDocumentProxy, page: PDFPageProxy, box: Box, signal: AbortSignal, detail: 'overview' | 'detail' | 'paper' = 'detail') {
  const view = page.getViewport({ scale: 1 })
  const { width, height, transform, toPage } = planCrop(box, view.width, view.height, view.rotation, detail)
  return rasters.schedule(1, signal, async () => {
    const lease = rasters.acquire(width, height, () => 1, () => {})
    try {
      await render(page, lease.canvas, 1, view.rotation, signal, transform)
      const blob = await new Promise<Blob | null>(resolve => lease.canvas.toBlob(resolve, 'image/png'))
      signal.throwIfAborted()
      if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('PNG exceeds crop budget')
      return { blob, width, height, toPage }
    } finally { rasters.release(lease); cleanup.get(doc)?.release(page) }
  })
}
