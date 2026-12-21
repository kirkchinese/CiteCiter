import { MAX_PDF_BYTES } from './model.ts'

/** Immutable, already authorized rendition. Implementations must recheck the version on every read. */
export interface ByteSource {
  length: number
  rendition: string
  read(offset: number, length: number, signal: AbortSignal): Promise<Uint8Array>
}
export const CHUNK = 256 * 1024
const WINDOW = 4 * CHUNK

interface Request { begin: number; end: number; resolve(bytes: Uint8Array): void; reject(reason: unknown): void }

/** Limit concurrent reads even when PDF.js asks for multiple large regions. No shared or pooled buffer is transferred. */
export class ByteWindows {
  #source: ByteSource
  #abort = new AbortController()
  #queue: Request[] = []
  #busy = 0
  constructor(source: ByteSource) {
    if (!Number.isInteger(source.length) || source.length <= 0 || source.length > MAX_PDF_BYTES) throw new RangeError('Invalid byte source')
    this.#source = source
  }
  async read(begin: number, end: number): Promise<Uint8Array> {
    if (!Number.isInteger(begin) || !Number.isInteger(end) || begin < 0 || end > this.#source.length || end <= begin)
      throw new RangeError('Invalid byte window')
    this.#abort.signal.throwIfAborted()
    const result = new Uint8Array(end - begin)
    const jobs: Promise<void>[] = []
    for (let pos = begin; pos < end; pos += WINDOW) {
      const deferred = Promise.withResolvers<Uint8Array>()
      this.#queue.push({ begin: pos, end: Math.min(end, pos + WINDOW), ...deferred })
      jobs.push(deferred.promise.then(bytes => { result.set(bytes, pos - begin) }))
    }
    queueMicrotask(() => this.#pump())
    await Promise.all(jobs)
    return result
  }
  #pump() {
    while (this.#busy < 2 && this.#queue.length) {
      const first = this.#queue.shift()!, batch = [first]
      let end = first.end
      while (this.#queue[0]?.begin === end && this.#queue[0].end - first.begin <= WINDOW) {
        end = this.#queue[0].end; batch.push(this.#queue.shift()!)
      }
      this.#busy++
      const signal = this.#abort.signal
      Promise.resolve().then(() => {
        signal.throwIfAborted()
        return this.#source.read(first.begin, end - first.begin, signal)
      }).then(bytes => {
        signal.throwIfAborted()
        if (!(bytes instanceof Uint8Array) || bytes.byteLength !== end - first.begin) throw new Error('Invalid byte reply')
        for (const r of batch) r.resolve(bytes.subarray(r.begin - first.begin, r.end - first.begin))
      }).catch(error => { for (const r of batch) r.reject(error) })
        .finally(() => { this.#busy--; this.#pump() })
    }
  }
  close(): void {
    this.#abort.abort()
    for (const job of this.#queue.splice(0)) job.reject(this.#abort.signal.reason)
  }
}
