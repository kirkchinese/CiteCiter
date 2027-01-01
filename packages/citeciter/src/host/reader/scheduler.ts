import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import type { IndexReply, IndexRequest } from './index-contract.ts'

const source = import.meta.url.endsWith('/scheduler.ts')
export const assets = source ? dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')))
  : join(dirname(fileURLToPath(import.meta.url)), 'pdfjs')
const workerUrl = source ? new URL('./index-worker.ts', import.meta.url) : new URL('./reader-index.js', import.meta.url)
const extractorUrl = source ? import.meta.resolve('@citeciter/reader/worker') : new URL('./reader-worker.js', import.meta.url).href

/** One index thread per host. Interactive work jumps ahead of speculative pages between pulls. */
export class IndexScheduler {
  #worker: Worker | undefined
  #urgent: Array<() => Promise<void>> = []
  #background: Array<() => Promise<void>> = []
  #draining: Promise<void> | undefined
  #stop = new AbortController()
  #leases = 0

  retain() {
    this.#leases++
    let live = true
    return () => {
      if (!live) return
      live = false
      if (!--this.#leases && !this.#draining) this.#drain()
    }
  }

  run<K extends keyof IndexRequest>(op: K, input: IndexRequest[K], signal: AbortSignal, low = false): Promise<IndexReply[K]> {
    if (this.#stop.signal.aborted) return Promise.reject(new Error('Reader disposed'))
    const deferred = Promise.withResolvers<IndexReply[K]>()
    const combined = AbortSignal.any([signal, this.#stop.signal])
    const queue = low ? this.#background : this.#urgent
    queue.push(async () => {
      try {
        combined.throwIfAborted()
        this.#worker ??= new Worker(workerUrl, { execArgv: ['--no-addons'],
          workerData: { worker: extractorUrl, assets, electron: !!process.versions.electron },
          resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 16 } })
        const active = this.#worker
        const reply = Promise.withResolvers<IndexReply[K]>()
        const fail = (reason: unknown) => { reply.reject(reason) }
        const exit = () => fail(new Error('Reader worker exited'))
        const message = (result: { ok: true; value: IndexReply[K] } | { ok: false; message: string }) => {
          if (result.ok) reply.resolve(result.value)
          else fail(new Error(result.message))
        }
        const abort = () => { active.postMessage({ op: 'abort' }); fail(combined.reason) }
        const timeout = setTimeout(() => fail(new Error('Reader operation timed out')), 25_000)
        combined.addEventListener('abort', abort, { once: true })
        active.once('message', message).once('error', fail).once('exit', exit)
        try {
          active.postMessage({ op, input })
          deferred.resolve(await reply.promise)
        } catch (error) {
          this.#worker = undefined
          await active.terminate()
          throw error
        } finally {
          clearTimeout(timeout)
          combined.removeEventListener('abort', abort)
          active.off('message', message).off('exit', exit).off('error', fail)
        }
      } catch (error) { deferred.reject(error) }
    })
    if (!this.#draining) this.#drain()
    return deferred.promise
  }

  #drain() {
    this.#draining = Promise.resolve().then(async () => {
      for (;;) {
        const next = this.#urgent.shift() ?? this.#background.shift()
        if (!next) break
        await next()
      }
      if (!this.#leases && this.#worker) {
        const stale = this.#worker
        this.#worker = undefined
        await stale.terminate()
      }
    }).finally(() => {
      this.#draining = undefined
      if (this.#urgent.length || this.#background.length || (!this.#leases && this.#worker)) this.#drain()
    })
  }

  async close() {
    this.#stop.abort()
    while (this.#draining) await this.#draining
    await this.#worker?.terminate()
    this.#worker = undefined
  }
}
