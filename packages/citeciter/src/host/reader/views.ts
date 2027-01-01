import { randomUUID } from 'node:crypto'
import { lstat, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import { sameRevision, type Anchor, type Box } from '@citeciter/reader'
import { READER_HANDLE_GONE, readerFormat, type ReaderEntryInfo, type ReaderInput, type ReaderResult } from '../../shared/reader.ts'
import { workspaceFile, type WorkspaceFilesApi } from '../workspace-files.ts'
import { windowBytes } from './files.ts'
import { ReaderLibrary, type ReaderBook } from './library.ts'
import { assets } from './scheduler.ts'

type Job = ReaderResult<'readerFollow'>
interface View {
  id: string; owner: string; sourceId: string; book: ReaderBook; seq: number; release(): void
  onClose: AbortController; verify?: (signal: AbortSignal) => Promise<void>; send?: (job: Job) => void; folder?: string | undefined
  /** Absolute path of a workspace preview, for the comparison's repository. */
  path?: string | undefined
}
interface Selection {
  owner: string; sourceId: string; anchor: Anchor; excerpt: string; title: string; png?: string; created: number
}

/** A browser cannot choose its identity. A non-owner never receives library metadata, handles or worker assets. */
export function owner(peer: PeerScope | undefined): PeerScope {
  if (peer?.principal.kind !== 'owner' || peer.signal.aborted) throw new Error('Reader access denied')
  return peer
}

/** A PNG preview is user content, not proof of geometry. The attachment service decodes it again before model use. */
export function pngOf(encoded: string) {
  const data = Buffer.from(encoded, 'base64')
  if (data.length < 45 || data.length > 2 * 1024 * 1024 || !data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
      data.readUInt32BE(8) !== 13 || data.toString('ascii', 12, 16) !== 'IHDR' || data.toString('ascii', -8 + data.length, data.length - 4) !== 'IEND')
    throw new Error('Invalid region preview')
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20)
  if (!width || !height || width > 1600 || height > 1600 || width * height > 2_000_000) throw new Error('Image budget exceeded')
  return { data, width, height }
}

/** Session-bound byte handles and short-lived selection receipts, never model capabilities. */
export class ReaderViews {
  readonly library: ReaderLibrary
  workspace: WorkspaceFilesApi | undefined
  readonly #views = new Map<string, View>()
  readonly #selections = new Map<string, Selection>()
  readonly #jobs = new Map<string, { view: View; resolve(value: string | null): void }>()
  /** Renders waiting for a reader of their edition to open in a browser. */
  readonly #waiting = new Set<{ revision: string; wake(): void }>()

  constructor(root: string) { this.library = new ReaderLibrary(root) }

  /**
   * Copy one file of a Session's filesystem into a private, unpublished spool that the isolated parser can open. Reads
   * follow the filesystem's read access, also outside the workspace and below DSH's home; the file must not change while
   * it is copied.
   */
  async #spool(ownerId: string, sessionId: string, path: string, signal: AbortSignal) {
    const api = this.workspace
    const format = readerFormat(path)
    if (!api || !format) throw new Error('Workspace reading is not available')
    const file = await workspaceFile(api, sessionId, path, signal)
    if (!file) throw new Error('Source session unavailable')
    const stat = await file.stat(signal)
    const size = stat.bytes
    if (!size) throw new Error('Empty or unknown document size')
    const check = (next: typeof stat) => {
      if (next.version !== stat.version || next.bytes !== size || next.absolutePath !== stat.absolutePath) throw new Error('Workspace document changed')
    }
    const verify = async (signal: AbortSignal) => { check(await file.stat(signal)) }
    const name = path.split(/[\\/]/u).at(-1)!
    if (name.length > 200) throw new Error('Document name too long')
    const upload = await this.library.begin(ownerId, { name, format, size, requestId: randomUUID() })
    try {
      for (let offset = 0; offset < size;) {
        const length = Math.min(upload.maxChunk, size - offset)
        const part = await file.readBytes({ offset, length }, signal)
        check(part)
        if (part.offset !== offset || part.data.length !== length) throw new Error('Short workspace read')
        await this.library.put(ownerId, upload.uploadId, offset, part.data, signal)
        offset += length
      }
      await verify(signal)
      return { book: await this.library.finish(ownerId, upload.uploadId, signal, true), verify, stat }
    } catch (error) { await this.library.cancel(ownerId, upload.uploadId); throw error }
  }
  async #workspace(ownerId: string, sourceId: string, path: string, signal: AbortSignal) {
    // Drop the spool at tab close unless explicitly saved.
    const { book, verify, stat } = await this.#spool(ownerId, sourceId, path, signal)
    {
      // A preview of a saved file is that document: its marks, runs and notes follow one id, and a save cannot swap it.
      const saved = await this.library.saved(book.edition).catch(async (error: unknown) => {
        await book.close(); await rm(book.root, { recursive: true, force: true }); throw error
      })
      if (!saved) return { book, verify, folder: stat.absolutePath.split(/[\\/]/u).at(-2), path: stat.absolutePath }
      await book.close(); await rm(book.root, { recursive: true, force: true })
      await saved.rememberOrigin(stat.absolutePath)
      return { book: saved, path: stat.absolutePath }
    }
  }
  /**
   * Put a file the model opened into the library, as a preview does on "ask": identical bytes are the saved document.
   * @param sessionId - the Topic, whose filesystem scope resolves relative paths.
   * @returns the published book and the file's absolute path.
   */
  async importFile(sessionId: string, path: string, signal: AbortSignal) {
    const { book, stat } = await this.#spool(`topic:${sessionId}`, sessionId, path, signal)
    await book.close()
    await book.rememberFolder(stat.absolutePath.split(/[\\/]/u).at(-2))
    const published = await this.library.publish(book.root, book.edition, signal)
    await published.rememberOrigin(stat.absolutePath)
    return { book: published, path: stat.absolutePath }
  }
  async open(peer: PeerScope, input: ReaderInput<'readerOpen'>, signal: AbortSignal): Promise<ReaderEntryInfo> {
    if (this.#views.size >= 24) throw new Error('Too many open readers')
    const result = 'path' in input ? await this.#workspace(peer.id, input.sourceId, input.path, signal)
      : { book: await this.library.open(input.documentId, input.revision) }
    const id = randomUUID(), controller = new AbortController()
    const view: View = { ...result, id, sourceId: input.sourceId, owner: peer.id, seq: -1, onClose: controller, release: result.book.acquire() }
    this.#views.set(id, view)
    const disconnected = () => { void this.closeView(view) }
    peer.signal.addEventListener('abort', disconnected, { once: true, signal: controller.signal })
    try {
      peer.signal.throwIfAborted(); signal.throwIfAborted()
      return await this.describe(view)
    } catch (error) { await this.closeView(view); throw error }
  }
  view(peer: PeerScope, id: string) {
    const view = this.#views.get(id)
    if (!view || view.owner !== peer.id || view.book.stop.signal.aborted) throw new Error(READER_HANDLE_GONE)
    return view
  }
  async describe(view: View): Promise<ReaderEntryInfo> {
    return { handle: view.id, transient: view.book.transient, ...view.book.row(), ...await view.book.state() }
  }
  /** The book of an edition a reader of this source shows now; a reader out of sight closes its handle. */
  showing(sourceId: string, documentId: string, revision: string): ReaderBook | undefined {
    return [...this.#views.values()].find(({ send, sourceId: source, book: { edition } }) =>
      send && source === sourceId && edition.documentId === documentId && edition.revision === revision)?.book
  }
  async save(view: View, signal: AbortSignal): Promise<ReaderEntryInfo> {
    if (!view.book.transient) return this.describe(view)
    await view.verify?.(signal)
    const old = view.book
    view.release(); await old.close()
    await old.rememberFolder(view.folder)
    view.book = await this.library.publish(old.root, old.edition, signal)
    view.release = view.book.acquire()
    await view.book.rememberOrigin(view.path)
    delete view.verify
    return this.describe(view)
  }
  async closeView(view: View) {
    if (!this.#views.delete(view.id)) return
    view.onClose.abort(); view.release()
    if (view.book.transient) {
      await view.book.close()
      await rm(view.book.root, { recursive: true, force: true })
    }
  }
  async delete(input: ReaderInput<'readerDelete'>) {
    if (input.confirm !== input.documentId) throw new Error('Document confirmation mismatch')
    await this.library.delete(input.documentId, input.revision)
    for (const view of this.#views.values()) if (view.book.edition.documentId === input.documentId) {
      view.send?.({ type: 'deleted' }); await this.closeView(view)
    }
  }
  async bytes(view: View, input: ReaderInput<'readerBytes'>, signal: AbortSignal) {
    const { book } = view
    return windowBytes(book.index.path, input.offset, input.length, book.edition.bytes,
      AbortSignal.any([signal, book.stop.signal, view.onClose.signal]))
  }
  async asset({ kind, filename }: ReaderInput<'readerAsset'>, signal: AbortSignal) {
    const valid = kind === 'cmaps' ? filename.endsWith('.bcmap') : kind === 'standard_fonts' ? /\.(?:pfb|ttf)$/u.test(filename) : /\.(?:wasm|js)$/u.test(filename)
    if (kind !== 'worker' && (!valid || !/^[A-Za-z0-9_-]+\.[a-z]+$/u.test(filename))) throw new Error('Invalid offline asset')
    const path = kind === 'worker' ? join(assets, 'legacy/build/pdf.worker.min.mjs') : join(assets, kind, filename)
    // Package managers hard-link immutable distribution assets. Only private library files must have one link.
    const info = await lstat(path)
    if (!info.isFile() || info.size < 1 || info.size > 2 * 1024 * 1024) throw new Error('Invalid offline asset')
    return new Uint8Array(await readFile(path, { signal }))
  }
  async validate(view: View, input: ReaderInput<'readerValidate'>, signal: AbortSignal) {
    if (view.book.transient) throw new Error('Save this workspace snapshot before asking')
    const anchor = await view.book.validate(input.anchor, signal)
    const hasRegion = anchor.parts.some(part => !part.quote)
    if (hasRegion !== !!input.png) throw new Error('Region preview required only for a crop')
    if (input.png) pngOf(input.png)
    const excerpt = anchor.parts.map(part => part.quote?.exact ?? '').join('\n')
    // Characters, as the quote it becomes (20 000 with its label): a byte count refused a Chinese passage a third as long.
    if (excerpt.length > 18_000) throw new Error('Please select a shorter passage')
    const selectionId = randomUUID(), title = view.book.edition.title
    for (const [id, value] of this.#selections) if (Date.now() - value.created > 300_000) this.#selections.delete(id)
    if (this.#selections.size >= 16) this.#selections.delete(this.#selections.keys().next().value!)
    this.#selections.set(selectionId, { anchor, owner: view.owner, sourceId: view.sourceId, title, excerpt,
      ...(input.png && { png: input.png }), created: Date.now() })
    return { selectionId, anchor, title, excerpt }
  }
  peek(peer: PeerScope, sourceId: string, id: string) {
    const selection = this.#selections.get(id)
    if (!selection || selection.owner !== peer.id || selection.sourceId !== sourceId || Date.now() - selection.created > 300_000)
      throw new Error('Expired reader selection')
    return selection
  }
  take(peer: PeerScope, sourceId: string, id: string) {
    const selection = this.peek(peer, sourceId, id)
    this.#selections.delete(id)
    return selection
  }
  async *follow(view: View, signal: AbortSignal): AsyncGenerator<Job> {
    const queue: Job[] = []
    let wake: (() => void) | undefined
    const send = (job: Job) => { queue.push(job); wake?.() }
    const end = () => wake?.()
    const stop = AbortSignal.any([signal, view.onClose.signal])
    stop.addEventListener('abort', end, { once: true })
    view.send = send
    for (const waiter of this.#waiting) if (waiter.revision === view.book.edition.revision) waiter.wake()
    try {
      yield { type: 'ready' }
      while (!stop.aborted || queue.length) {
        if (!queue.length) await new Promise<void>(resolve => { wake = resolve })
        const job = queue.shift()
        if (job) yield job
      }
    } finally {
      if (view.send === send) delete view.send
      stop.removeEventListener('abort', end)
    }
  }
  reply(view: View, jobId: string, png: string | null) {
    const job = this.#jobs.get(jobId)
    if (job?.view === view) job.resolve(png)
  }
  /**
   * Render a page area in a browser reader of the edition. When the model has just opened the document its reader opens a
   * moment later, so `waitMs` lets the render wait for one instead of failing at once.
   */
  async render(book: ReaderBook, page: number, box: Box, detail: 'detail' | 'overview' | 'paper', signal: AbortSignal, waitMs = 0) {
    const find = () => [...this.#views.values()].find(v => v.send && sameRevision(book.edition, v.book.edition))
    let target = find()
    if (!target && waitMs > 0) {
      const ready = Promise.withResolvers<void>()
      const waiter = { revision: book.edition.revision, wake: () => ready.resolve() }
      const timer = setTimeout(waiter.wake, waitMs)
      const stop = AbortSignal.any([signal, book.stop.signal])
      stop.addEventListener('abort', waiter.wake, { once: true })
      this.#waiting.add(waiter)
      try { await ready.promise } finally { this.#waiting.delete(waiter); clearTimeout(timer); stop.removeEventListener('abort', waiter.wake) }
      signal.throwIfAborted()
      target = find()
    }
    if (!target?.send) return null
    const jobId = randomUUID(), reply = Promise.withResolvers<string | null>()
    const stop = AbortSignal.any([signal, target.onClose.signal, book.stop.signal])
    const abort = () => reply.resolve(null)
    stop.throwIfAborted()
    stop.addEventListener('abort', abort, { once: true })
    const timeout = setTimeout(abort, 10_000)
    this.#jobs.set(jobId, { view: target, resolve: reply.resolve })
    try {
      target.send({ type: 'crop', jobId, page, box, detail })
      return await reply.promise
    } finally { this.#jobs.delete(jobId); clearTimeout(timeout); stop.removeEventListener('abort', abort) }
  }
  async close() {
    await Promise.allSettled([...this.#views.values()].map(view => this.closeView(view)))
    this.#selections.clear()
    await this.library.close()
  }
}
