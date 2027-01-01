import { BoxSchema, type Affine, type Box } from './model.ts'

/** Clockwise transform from unrotated page UV to rendered UV (or negative degrees to invert). */
export function rotateBox([l, t, r, b]: Box, degrees: number): Box {
  switch ((degrees % 360 + 360) % 360) {
    case 0: return [l, t, r, b]
    case 90: return [1 - b, l, 1 - t, r]
    case 180: return [1 - r, 1 - b, 1 - l, 1 - t]
    case 270: return [t, 1 - r, b, 1 - l]
    default: throw new RangeError('Invalid rotation')
  }
}

/** Crop in intrinsic orientation only. Never allocate a full page at crop resolution. */
export function planCrop(box: Box, width: number, height: number, rotation: number, detail: 'overview' | 'detail' | 'paper' = 'detail') {
  const [l, t, r, b] = BoxSchema.parse(box)
  const w = r - l, h = b - t
  const toPage: Affine = rotation === 90 ? [0, -h, w, 0, l, b] : rotation === 180 ? [-w, 0, 0, -h, r, b] :
    rotation === 270 ? [0, h, -w, 0, r, t] : [w, 0, 0, h, l, t]
  const [x, y, right, bottom] = rotateBox(box, rotation)
  const cw = (right - x) * width, ch = (bottom - y) * height
  if (!(cw >= 0.1 && ch >= 0.1) || !Number.isFinite(cw + ch)) throw new RangeError('Crop too small')
  const edge = detail === 'detail' ? 1600 : detail === 'paper' ? 1568 : 1024
  const scale = Math.min(edge / Math.max(cw, ch), Math.sqrt(2_000_000 / (cw * ch)))
  const pixels = { width: Math.max(1, Math.floor(cw * scale)), height: Math.max(1, Math.floor(ch * scale)) }
  const sx = pixels.width / cw, sy = pixels.height / ch
  const transform: Affine = [sx, 0, 0, sy, -x * width * sx, -y * height * sy]
  return { ...pixels, transform, toPage }
}

export const RASTER_LIMIT = 12_000_000
export const PAGE_LIMIT = 3_000_000
const CROP_RESERVE = 2_000_000
interface Lease { canvas: HTMLCanvasElement; pixels: number; priority(): number; thumbnail: boolean; evict(): void }
interface Work { signal: AbortSignal; priority: number; run(): Promise<void>; reject(error: unknown): void }

/**
 * Wait for `work`, but no longer than `signal`. PDF.js never answers some calls of a destroyed document: an operator
 * list, a font fallback, a cleanup. One of them awaited on the queue below would keep every later page of every
 * document from being drawn.
 * @param work - the call to PDF.js.
 * @param signal - ends the wait when the page is no longer shown.
 * @returns the result of `work`; rejects with the signal's reason when that comes first.
 */
export function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = (): void => { reject(signal.reason as Error) }
    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
    void work.then(resolve, reject).finally(() => { signal.removeEventListener('abort', stop) })
  })
}

/** One serial raster queue across readers; allocate only after the previous task has settled. */
class RasterPool {
  #leases = new Set<Lease>()
  #queue: Work[] = []
  #busy = false
  #pixels = 0
  #thumbnails = 0
  #peak = 0
  stats() { return { pixels: this.#pixels, peak: this.#peak, canvases: this.#leases.size, pending: this.#queue.length, busy: this.#busy } }
  schedule<T>(priority: number, signal: AbortSignal, task: () => Promise<T>): Promise<T> {
    const result = Promise.withResolvers<T>()
    this.#queue.push({ priority, signal, reject: result.reject, run: async () => { result.resolve(await task()) } })
    if (!this.#busy) queueMicrotask(() => { void this.#pump() })
    return result.promise
  }
  async #pump() {
    if (this.#busy) return
    this.#busy = true
    while (this.#queue.length) {
      this.#queue.sort((a, b) => a.priority - b.priority)
      const task = this.#queue.shift()!
      try { task.signal.throwIfAborted(); await task.run() } catch (error) { task.reject(error) }
    }
    this.#busy = false
  }
  acquire(width: number, height: number, priority: () => number, evict: () => void): Lease {
    const pixels = width * height
    if (!Number.isSafeInteger(pixels) || pixels < 1 || pixels > PAGE_LIMIT) throw new RangeError('Invalid raster size')
    const thumbnail = priority() === 3
    const ceiling = priority() === 1 ? RASTER_LIMIT : RASTER_LIMIT - CROP_RESERVE
    const fits = () => this.#pixels + pixels <= ceiling && (!thumbnail || this.#thumbnails + pixels <= 1_000_000)
    for (const lease of [...this.#leases].sort((a, b) => b.priority() - a.priority())) {
      if (fits() || lease.priority() <= priority()) break
      this.release(lease)
      lease.evict()
    }
    if (!fits()) throw new Error('Raster budget exhausted')
    this.#pixels += pixels; this.#peak = Math.max(this.#pixels, this.#peak)
    if (thumbnail) this.#thumbnails += pixels
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const lease = { canvas, pixels, priority, thumbnail, evict }
    this.#leases.add(lease)
    return lease
  }
  release(lease: Lease) {
    if (!this.#leases.delete(lease)) return
    lease.canvas.width = lease.canvas.height = 0
    this.#pixels -= lease.pixels
    if (lease.thumbnail) this.#thumbnails -= lease.pixels
  }
}

/** Run maintenance on the serialized render queue. A cancelled PDF.js operator list can remain busy after task.promise settles. */
export class RenderCleanup {
  #released = new Set<{ cleanup(): boolean }>()
  #count = 0
  release(page: { cleanup(): boolean }) { this.#released.add(page) }
  async beforePaint(doc: { cleanup(): Promise<void> }) {
    for (const page of this.#released) {
      if (page.cleanup()) this.#released.delete(page)
    }
    if (++this.#count <= 24 || this.#released.size) return
    this.#count = 1
    try { await doc.cleanup() } catch (pagesStillBusy) { /* Maintenance must never reject the next paint. */ }
  }
}

export const rasters = new RasterPool()
/** Owned canvas pixels only; excludes the browser compositor and PDF.js decoder internals. */
export function rasterStats() { return rasters.stats() }
