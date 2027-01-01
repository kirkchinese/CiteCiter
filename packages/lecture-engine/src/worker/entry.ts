/**
 * Worker entry: bundled into a single ES module (`dist/lecture-worker.js`) that hosts create from a Blob URL. Loads
 * MathJax and the handwriting font, then serves render-host messages. Posts `ready` once it can draw.
 */
import { RenderHost } from './host.ts'
import { mathJaxProvider } from '../math/mathjax.ts'
import { loadHandFont } from '../render-canvas/index.ts'
import type { ToHost } from './protocol.ts'

interface WorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void
  addEventListener(type: 'message', listener: (event: MessageEvent<ToHost>) => void): void
  requestAnimationFrame(callback: () => void): number
  cancelAnimationFrame(handle: number): void
  readonly fonts: FontFaceSet
}

const scope = self as unknown as WorkerScope
const queue: ToHost[] = []
let host: RenderHost | null = null
scope.addEventListener('message', event => {
  if (host === null) queue.push(event.data)
  else host.handle(event.data)
})

const t0 = performance.now()
const math = mathJaxProvider()
math.layout('x', true)
const mathMs = performance.now() - t0
const t1 = performance.now()
let fontMs = 0
loadHandFont(scope.fonts).catch((error: unknown) => {
  // A missing handwriting font falls back to system fonts; layout is unaffected (metrics are tables).
  scope.postMessage({ type: 'error', message: `handwriting font: ${error instanceof Error ? error.message : String(error)}` })
}).finally(() => {
  fontMs = performance.now() - t1
  host = new RenderHost({
    math,
    post: (message, transfer) => scope.postMessage(message, transfer ?? []),
    requestFrame: callback => scope.requestAnimationFrame(callback),
    cancelFrame: handle => scope.cancelAnimationFrame(handle),
    now: () => performance.timeOrigin + performance.now(),
  })
  // CJK advances are 1 em in every font, so compare ink bounds against an unknown family's fallback.
  const probe = new OffscreenCanvas(64, 64).getContext('2d')!
  const ink = (font: string): string => {
    probe.font = font
    const m = probe.measureText('永')
    return [m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].map(v => v.toFixed(2)).join(',')
  }
  const fallback = ink('40px citer-missing-family')
  const kai = ink('40px KaiTi, STKaiti, "Kaiti SC", "AR PL UKai CN", citer-missing-family')
  scope.postMessage({ type: 'ready', mathMs, fontMs, cjkFont: kai !== fallback ? 'kaiti' : 'fallback' })
  for (const message of queue.splice(0)) host.handle(message)
})
