/**
 * Main-thread side of the renderer (`@citeciter/lecture-engine/worker`): starts the render host in a Blob-URL module
 * worker with an OffscreenCanvas, or inline on the main thread when workers or OffscreenCanvas are unavailable.
 * Hosts pass the prebuilt worker bundle source (`dist/lecture-worker.js`, e.g. imported with `?raw`).
 */
import type { FromHost, ThemeId, ToHost } from './protocol.ts'
import type { Motion } from '../engine/frame.ts'
import type { MathProvider } from '../math/provider.ts'

export interface RendererChannel {
  readonly mode: 'worker' | 'inline'
  send(message: ToHost): void
  /** Subscribe to host messages. @returns unsubscribe. */
  listen(listener: (message: FromHost) => void): () => void
  /** Boot timings reported by the host. */
  readonly ready: { readonly mathMs: number; readonly fontMs: number; readonly cjkFont: string }
  dispose(): void
}

export interface RendererOptions {
  readonly canvas: HTMLCanvasElement
  /** Device-pixel size of the backing store. */
  readonly width: number
  readonly height: number
  readonly theme?: ThemeId
  readonly motion?: Motion
  /** Source text of the worker bundle; without it the renderer runs inline. */
  readonly workerSource?: string
  /** Math provider factory for inline mode (lazy import of `./math`). */
  readonly loadMath: () => Promise<MathProvider>
  readonly loadAsset?: (key: string) => Promise<ImageBitmap | null>
  /** Force a mode (tests, diagnostics). */
  readonly prefer?: 'worker' | 'inline'
  /** Worker boot timeout, ms (default 10 s). */
  readonly timeoutMs?: number
}

function workerSupported(canvas: HTMLCanvasElement): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof canvas.transferControlToOffscreen === 'function'
}

async function startWorker(options: RendererOptions): Promise<RendererChannel> {
  const url = URL.createObjectURL(new Blob([options.workerSource!], { type: 'text/javascript' }))
  const worker = new Worker(url, { type: 'module', name: 'citer-lecture' })
  const listeners = new Set<(message: FromHost) => void>()
  const ready = await new Promise<FromHost & { type: 'ready' }>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('lecture worker did not start')), options.timeoutMs ?? 10_000)
    const onMessage = (event: MessageEvent<FromHost>) => {
      if (event.data.type !== 'ready') return
      clearTimeout(timer)
      worker.removeEventListener('message', onMessage)
      resolve(event.data)
    }
    worker.addEventListener('message', onMessage)
    worker.addEventListener('error', event => { clearTimeout(timer); reject(new Error(event.message || 'lecture worker failed')) }, { once: true })
  }).catch((error: unknown) => {
    worker.terminate()
    URL.revokeObjectURL(url)
    throw error
  })
  worker.addEventListener('message', (event: MessageEvent<FromHost>) => {
    const data = event.data
    if (data.type === 'need-asset') {
      const load = options.loadAsset ?? (() => Promise.resolve(null))
      void load(data.key).catch(() => null).then(bitmap => { worker.postMessage({ type: 'asset', key: data.key, bitmap } satisfies ToHost, bitmap === null ? [] : [bitmap]) })
      return
    }
    for (const l of listeners) l(data)
  })
  worker.addEventListener('error', event => {
    for (const listener of listeners) listener({ type: 'error', message: event.message || 'lecture worker failed' })
  })
  const offscreen = options.canvas.transferControlToOffscreen()
  worker.postMessage({ type: 'init', canvas: offscreen, width: options.width, height: options.height, theme: options.theme ?? 'chalk', motion: options.motion ?? 'full' } satisfies ToHost, [offscreen])
  return {
    mode: 'worker',
    ready: { mathMs: ready.mathMs, fontMs: ready.fontMs, cjkFont: ready.cjkFont },
    send: message => worker.postMessage(message),
    listen: listener => { listeners.add(listener); return () => { listeners.delete(listener) } },
    dispose: () => { worker.postMessage({ type: 'dispose' } satisfies ToHost); worker.terminate(); URL.revokeObjectURL(url); listeners.clear() },
  }
}

async function startInline(options: RendererOptions): Promise<RendererChannel> {
  const [{ RenderHost }, { loadHandFont }] = await Promise.all([import('./host.ts'), import('../render-canvas/index.ts')])
  const t0 = performance.now()
  const math = await options.loadMath()
  math.layout('x', true)
  const mathMs = performance.now() - t0
  const t1 = performance.now()
  await loadHandFont(document.fonts).catch(() => undefined)
  const fontMs = performance.now() - t1
  const listeners = new Set<(message: FromHost) => void>()
  const host = new RenderHost({
    math,
    canvas: options.canvas,
    post: message => { queueMicrotask(() => { for (const l of listeners) l(message) }) },
    requestFrame: callback => requestAnimationFrame(callback),
    cancelFrame: handle => cancelAnimationFrame(handle),
    now: () => performance.timeOrigin + performance.now(),
    ...(options.loadAsset === undefined ? {} : { loadAsset: options.loadAsset }),
  })
  host.handle({ type: 'init', width: options.width, height: options.height, theme: options.theme ?? 'chalk', motion: options.motion ?? 'full' })
  return {
    mode: 'inline',
    ready: { mathMs, fontMs, cjkFont: 'system' },
    send: message => host.handle(message),
    listen: listener => { listeners.add(listener); return () => { listeners.delete(listener) } },
    dispose: () => { host.handle({ type: 'dispose' }); listeners.clear() },
  }
}

/** Start the renderer: a worker when possible, otherwise inline with the same budgets. */
export async function createRenderer(options: RendererOptions): Promise<RendererChannel> {
  if (options.prefer !== 'inline' && options.workerSource !== undefined && workerSupported(options.canvas)) {
    try {
      return await startWorker(options)
    } catch (error) {
      if (options.prefer === 'worker') throw error
      // Worker start failed before the canvas was transferred: fall back to the main thread.
    }
  }
  return startInline(options)
}
