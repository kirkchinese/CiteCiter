import { randomUUID } from 'node:crypto'
import { open, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { AnnotationSchema, EditionSchema, FLOW_PROJECTION, MAX_FLOW_BYTES, MAX_PAGES, MAX_PDF_BYTES, PDF_PROJECTION, PRIOR_PDF_PROJECTION,
  ReadingPlaceSchema, sameRevision, textHash, validateAnchor, type Anchor, type Annotation, type Coverage,
  type Edition, type Query, type ReadingPlace, type Shard, type Unit } from '@citeciter/reader'
import { z } from 'zod'
import { readerFolder, readerFormat, UPLOAD_CHUNK, type ReaderFormat, type ReaderInput, type ReaderResult, type ReaderRow } from '../../shared/reader.ts'
import { movePath } from '../move-path.ts'
import { absent, atomic, digest, directory, fileSize, readJson, Serial, windowBytes } from './files.ts'
import { infoSchema, type IndexBook, type Info } from './index-contract.ts'
import { IndexScheduler } from './scheduler.ts'

const stateSchema = z.strictObject({ place: ReadingPlaceSchema.optional(), notes: z.array(AnnotationSchema).max(256) })
const progressSchema = z.string().max(MAX_PAGES).regex(/^[0txb]*$/u)
const manifestSchema = z.strictObject({ edition: EditionSchema, total: z.int().positive().max(250_000) })
type Frame = ReaderResult<'library'>
type State = z.infer<typeof stateSchema>
const metadata = z.strictObject({ folder: readerFolder })

async function folderHint(root: string): Promise<string | undefined> {
  const data = await readJson(join(root, 'meta.json'), metadata, 2048).catch((_missingHint: unknown) => undefined)
  return data?.folder
}

/** The page of a reading place in a fixed layout, for the home view's "读到第 n 页". */
const placePage = (place: ReadingPlace | undefined) => typeof place?.unit === 'number' ? place.unit : undefined
/** A cover is the first page drawn 240 px wide by a reader, kept beside the edition's bytes. */
export const COVER_WIDTH = 240
const COVER_BYTES = 256 * 1024
function coverPath(root: string, edition: Edition) { return join(revisionPath(root, edition), 'cover.png') }
async function hasCover(root: string, edition: Edition) {
  return fileSize(coverPath(root, edition), COVER_BYTES).then(() => true, (_none: unknown) => false)
}

/** Read only the place prefix of a note-heavy file on a cold catalog load. Earlier versions wrote small files in either order. */
async function lastRead(root: string, edition: Edition): Promise<{ readAt?: number; page?: number }> {
  try {
    const path = join(root, 'state.json')
    const size = await fileSize(path, 2 * 1024 * 1024)
    const fd = await open(path, 'r')
    try {
      const data = Buffer.alloc(Math.min(size, 4096))
      const { bytesRead } = await fd.read(data, 0, data.length, 0)
      const text = data.toString('utf8', 0, bytesRead)
      const end = text.indexOf(',"notes":')
      const record: unknown = JSON.parse(bytesRead === size ? text : end > 0 ? `${text.slice(0, end)}}` : '{}')
      const { place } = z.object({ place: ReadingPlaceSchema.optional() }).parse(record)
      if (!place || !sameRevision(edition, place)) return {}
      const page = placePage(place)
      return { readAt: place.updatedAt, ...(page && { page }) }
    } finally { await fd.close() }
  } catch (missingPlace) { return {} }
}

function counts(edition: Edition, total: number, status: string): Coverage {
  const pending = edition.layout === 'flow' ? 0 : status.split('0').length - 1
  const failed = status.split('x').length - 1
  return { total, pending, failed, indexed: total - pending - failed, noText: status.split('b').length - 1 }
}

function revisionPath(root: string, edition: Edition) { return join(root, 'revisions', edition.revision) }
function derivedPath(root: string, edition: Edition) { return join(revisionPath(root, edition), `index-${textHash(edition.projectionId)}`) }

/** A published edition never changes bytes. Only its local state and disposable index can be rewritten. */
export class ReaderBook {
  readonly root: string
  readonly edition: Edition
  readonly info: Info
  readonly index: IndexBook
  readonly stop = new AbortController()
  readonly writes = new Serial()
  readonly transient: boolean
  readonly #scheduler: IndexScheduler
  readonly #notify: (row: ReaderRow) => void
  readonly #folder: string | undefined
  #markers: string[]
  #state: State | undefined
  #background: Promise<void> | undefined
  #pause: AbortController | undefined
  #users = 0
  #units: Promise<string[]> | undefined
  /** A cover was drawn for this edition. */
  cover = false

  constructor(root: string, edition: Edition, info: Info, status: string, scheduler: IndexScheduler,
    transient: boolean, notify: (row: ReaderRow) => void, folder?: string) {
    this.root = root; this.edition = edition; this.info = info; this.transient = transient
    this.#scheduler = scheduler; this.#notify = notify; this.#markers = [...status]
    this.#folder = folder
    this.index = { edition, total: info.total, path: join(revisionPath(root, edition), 'source.bin'), derived: derivedPath(root, edition) }
  }
  row(): ReaderRow {
    const page = placePage(this.#state?.place)
    return { edition: this.edition, progress: counts(this.edition, this.info.total, this.#markers.join('')),
      folder: this.#folder, readAt: this.#state?.place?.updatedAt, ...(page && { page }), ...(this.cover && { cover: true as const }),
      ...(this.#background && { indexing: true as const }) }
  }

  /** Save only a basename beside the existing strict manifest and state. Failure must not prevent saving a document. */
  async rememberFolder(name: string | undefined) {
    const parsed = metadata.safeParse({ folder: name })
    if (parsed.success) await atomic(join(this.root, 'meta.json'), parsed.data, 2048).catch((_unavailableHint: unknown) => undefined)
  }

  /** Where the bytes were last read from on disk, beside the manifest; a hint for the comparison's repository. */
  async rememberOrigin(path: string | undefined) {
    if (path && isAbsolute(path) && path.length <= 4096) await atomic(join(this.root, 'origin.json'), { path }, 8192).catch((_unavailableHint: unknown) => undefined)
  }
  async origin(): Promise<string | undefined> {
    return (await readJson(join(this.root, 'origin.json'), z.strictObject({ path: z.string().max(4096) }), 8192).catch((_none: unknown) => undefined))?.path
  }

  async state(): Promise<State> {
    this.stop.signal.throwIfAborted()
    if (this.#state) return this.#state
    const state = await readJson(join(this.root, 'state.json'), stateSchema).catch((error: unknown) => {
      if (!absent(error)) throw error
      return { notes: [] }
    })
    return this.#state ??= state
  }

  #checkState() {
    this.stop.signal.throwIfAborted()
    if (this.transient) throw new Error('Save the workspace snapshot first')
  }
  place(place: ReadingPlace) {
    this.#checkState()
    if (!sameRevision(place, this.edition) || (typeof place.unit === 'number'
      ? this.edition.layout !== 'fixed' || place.unit > this.info.total
      : this.edition.layout !== 'flow' || !/^u\d+$/u.test(place.unit))) throw new Error('Invalid reading place')
    return this.writes.run(async () => {
      const state = { place: { ...place, updatedAt: Date.now() }, notes: (await this.state()).notes }
      await atomic(join(this.root, 'state.json'), state); this.#state = state
      this.#notify(this.row())
    })
  }
  note(id: string, note: Annotation | null, expected: number) {
    this.#checkState()
    return this.writes.run(async () => {
      const previous = await this.state()
      const old = previous.notes.find(n => n.id === id)
      if (expected !== (old?.rev ?? 0) || (!old && !note)) throw new Error('Annotation changed; reload before editing')
      const notes = previous.notes.filter(n => n.id !== id)
      if (note) {
        if (note.id !== id || notes.length >= 256) throw new Error('Invalid annotation')
        const anchor = await this.validate(note.anchor, this.stop.signal)
        notes.push({ ...note, anchor, rev: expected + 1, updatedAt: Date.now() })
      }
      const state = { ...previous, notes }
      await atomic(join(this.root, 'state.json'), state); this.#state = state
      return notes
    })
  }
  read(unit: Unit, signal: AbortSignal): Promise<Shard> { return this.#page(unit, signal, false) }
  /**
   * Units from `from` on in reading order, at most `count`: pages of a PDF up to its last page, text blocks of a flow
   * document as the worker splits them.
   */
  async following(from: Unit, count: number, signal: AbortSignal): Promise<Unit[]> {
    if (typeof from === 'number') return Array.from({ length: Math.max(0, Math.min(count, this.info.total - from + 1)) }, (_, i) => from + i)
    // An edition never changes, so its block keys are asked from the worker once.
    const units = await (this.#units ??= this.#scheduler.run('units', { book: this.index, from: 'u0', count: this.info.total }, this.stop.signal)
      .catch((error: unknown) => { this.#units = undefined; throw error }))
    signal.throwIfAborted()
    const at = units.indexOf(from)
    if (at < 0) throw new Error('Unknown flow block')
    return units.slice(at, at + count)
  }
  /** Character metrics are transient: request only the page being marked, never every page on import. */
  measure(page: number, signal: AbortSignal) {
    if (this.edition.format !== 'pdf' || !Number.isSafeInteger(page) || page < 1 || page > this.info.total) throw new Error('Invalid page')
    return this.#scheduler.run('measure', { book: this.index, page }, AbortSignal.any([signal, this.stop.signal]))
  }
  validate(value: Anchor, signal: AbortSignal) {
    return validateAnchor(value, this.edition, unit => this.read(unit, signal))
  }
  find(query: Query, cursor: string | undefined, signal: AbortSignal, units?: Unit[]) {
    return this.#scheduler.run('find', { book: this.index, query, completed: this.#markers.join(''),
      ...(cursor && { cursor }), ...(units && { units }) }, AbortSignal.any([signal, this.stop.signal]))
  }

  /** Background work is driven by live views. Each page is a preemption point; a failed page never blocks later ones. */
  acquire(): () => void {
    this.stop.signal.throwIfAborted()
    const release = this.#scheduler.retain()
    this.#users++
    this.#resume()
    let active = true
    return () => {
      if (!active) return
      active = false
      if (!--this.#users) this.#pause?.abort()
      release()
    }
  }
  #resume() {
    if (!this.#users || this.stop.signal.aborted || this.#background || !this.#markers.includes('0')) return
    this.#pause = new AbortController()
    const signal = AbortSignal.any([this.#pause.signal, this.stop.signal])
    this.#background = this.#build(signal).catch((_interrupted: unknown) => {
      // A cancelled view or unavailable disk leaves unfinished pages for the next open.
    }).finally(() => {
      this.#background = undefined
      if (signal.aborted && this.#users) this.#resume()
      else if (!this.stop.signal.aborted) this.#notify(this.row())
    })
  }
  async #build(signal: AbortSignal) {
    let dirty = 0, last = 0
    try {
      for (let i = 0; i < this.#markers.length; i++) {
        signal.throwIfAborted()
        if (this.#markers[i] !== '0') continue
        const start = performance.now()
        try { await this.#page(i + 1, signal, true) } catch (pageFailed) {
          signal.throwIfAborted()
          this.#markers[i] = 'x'
        }
        if (++dirty >= 16) { await this.#checkpoint(); dirty = 0 }
        if (performance.now() - last >= 250) { this.#notify(this.row()); last = performance.now() }
        await delay(Math.min(1000, Math.ceil((performance.now() - start) * 4)), undefined, { signal })
      }
    } finally {
      if (!this.stop.signal.aborted) {
        if (dirty) await this.#checkpoint()
        this.#notify(this.row())
        if (!signal.aborted) await this.#scheduler.run('pause', {}, signal, true)
      }
    }
  }
  #checkpoint() { return this.writes.run(() => atomic(join(this.index.derived, 'progress.json'), this.#markers.join(''))) }
  async #page(unit: Unit, signal: AbortSignal, low: boolean): Promise<Shard> {
    const shard = await this.#scheduler.run('page', { book: this.index, unit }, AbortSignal.any([signal, this.stop.signal]), low)
    if ('page' in shard) {
      const before = this.#markers[shard.page - 1]
      this.#markers[shard.page - 1] = shard.quality === 'no-text' ? 'b' : 't'
      if (!low && (before === 'x' || before === '0')) { await this.#checkpoint(); this.#notify(this.row()) }
    }
    return shard
  }
  async close() {
    this.stop.abort()
    await this.#background
    await this.writes.settle()
  }
}

interface Upload {
  owner: string; id: string; request: ReaderInput<'importBegin'>; root: string; path: string; next: number
  serial: Serial; touchedAt: number; published?: Edition
}

/** Immutable library, scoped uploads and a metadata-only catalog. All filesystem identifiers are generated or validated UUIDs. */
export class ReaderLibrary {
  readonly root: string
  readonly #scheduler = new IndexScheduler()
  readonly #publish = new Serial()
  readonly #uploads = new Map<string, Upload>()
  readonly #requests = new Map<string, Upload>()
  readonly #catalog = new Map<string, ReaderRow>()
  readonly #open = new Map<string, Promise<ReaderBook>>()
  readonly #listeners = new Set<(frame: Frame) => void>()
  #ready: Promise<void> | undefined
  constructor(root: string) { this.root = join(root, 'library') }
  initialize() { return this.#ready ??= this.#load() }
  async #load() {
    await directory(this.root)
    const books = await directory(join(this.root, 'books'))
    const staging = await directory(join(this.root, 'staging'))
    for (const item of await readdir(staging, { withFileTypes: true })) {
      if (item.isDirectory() && z.uuid().safeParse(item.name).success) await rm(join(staging, item.name), { recursive: true, force: true })
    }
    for (const item of await readdir(books, { withFileTypes: true })) {
      if (!item.isDirectory() || !z.uuid().safeParse(item.name).success) continue
      try {
        const root = join(books, item.name)
        const { edition, total } = await readJson(join(root, 'manifest.json'), manifestSchema)
        if (edition.documentId !== item.name) continue
        // Leave published bytes, the old manifest and annotations intact for downgrade. Rebuild
        // only disposable shards when a reader opens a pre-correction edition.
        if (edition.format === 'pdf' && edition.projectionId === PRIOR_PDF_PROJECTION) edition.projectionId = PDF_PROJECTION
        const status = await this.#status(root, edition, total)
        this.#catalog.set(item.name, { edition, progress: counts(edition, total, status),
          folder: await folderHint(root), ...await lastRead(root, edition), ...(await hasCover(root, edition) && { cover: true as const }) })
      } catch (corruptManifest) { /* One damaged entry must not hide unrelated documents. */ }
    }
  }
  async #status(root: string, edition: Edition, total: number) {
    if (edition.layout === 'flow') return ''
    const state = await readJson(join(derivedPath(root, edition), 'progress.json'), progressSchema).catch((_missingCheckpoint: unknown) => '')
    return state.length === total ? state : '0'.repeat(total)
  }
  #emit(frame: Frame) { for (const listener of this.#listeners) listener(frame) }
  #upsert(row: ReaderRow) {
    this.#catalog.set(row.edition.documentId, row); this.#emit({ type: 'upsert', document: row })
  }
  async *follow(signal: AbortSignal): AsyncGenerator<Frame> {
    await this.initialize()
    const pending = new Map<string, Frame>()
    let wake: (() => void) | undefined
    const notify = (frame: Frame) => {
      if (frame.type !== 'baseline') pending.set(frame.type === 'remove' ? frame.documentId : frame.document.edition.documentId, frame)
      wake?.()
    }
    const abort = () => wake?.()
    signal.addEventListener('abort', abort, { once: true })
    this.#listeners.add(notify)
    try {
      yield { type: 'baseline', documents: [...this.#catalog.values()] }
      while (!signal.aborted) {
        if (!pending.size) await new Promise<void>(resolve => { wake = resolve })
        for (const [key, frame] of pending) { pending.delete(key); yield frame }
      }
    } finally { signal.removeEventListener('abort', abort); this.#listeners.delete(notify) }
  }
  async open(id: string, revision: string): Promise<ReaderBook> {
    await this.initialize()
    const row = this.#catalog.get(id)
    if (!row || row.edition.revision !== revision) throw new Error('Document unavailable')
    const existing = this.#open.get(id)
    if (existing) return existing
    const pending = this.#loadBook(join(this.root, 'books', id), row.edition, false)
    this.#open.set(id, pending)
    try { return await pending } catch (error) { this.#open.delete(id); throw error }
  }
  /** Every saved document, for matching titles. O(library). */
  async documents(): Promise<ReaderRow[]> {
    await this.initialize()
    return [...this.#catalog.values()]
  }
  /** The saved book with the same bytes, if any, found the way {@link publish} deduplicates uploads. */
  async saved(edition: Edition): Promise<ReaderBook | undefined> {
    await this.initialize()
    const row = [...this.#catalog.values()].find(r => r.edition.revision === edition.revision && r.edition.format === edition.format)
    return row && this.open(row.edition.documentId, row.edition.revision)
  }
  async #loadBook(root: string, edition: Edition, transient: boolean) {
    await directory(root); await directory(join(root, 'revisions'))
    const folder = await directory(revisionPath(root, edition))
    const info = await readJson(join(folder, 'info.json'), infoSchema, 12 * 1024 * 1024)
    if (await fileSize(join(folder, 'source.bin'), edition.bytes) !== edition.bytes) throw new Error('Document changed')
    const markers = await this.#status(root, edition, info.total)
    await directory(derivedPath(root, edition))
    const book = new ReaderBook(root, edition, info, markers, this.#scheduler, transient, row => {
      if (!transient && this.#catalog.has(edition.documentId)) this.#upsert(row)
    }, await folderHint(root))
    book.cover = await hasCover(root, edition)
    return book
  }
  /** The cover of a saved edition, or no bytes when none was drawn yet. */
  async cover(documentId: string, revision: string): Promise<Uint8Array> {
    await this.initialize()
    const row = this.#catalog.get(documentId)
    if (!row?.cover || row.edition.revision !== revision) return new Uint8Array()
    const path = coverPath(join(this.root, 'books', documentId), row.edition)
    return fileSize(path, COVER_BYTES).then(() => readFile(path), (_gone: unknown) => new Uint8Array())
  }
  /** Keep the cover a reader drew: a PNG of {@link COVER_WIDTH} px width; the row tells every follower. */
  async putCover(documentId: string, revision: string, png: Buffer) {
    await this.initialize()
    const row = this.#catalog.get(documentId)
    if (!row || row.edition.revision !== revision || row.edition.format !== 'pdf') throw new Error('Document unavailable')
    if (png.length < 45 || png.length > COVER_BYTES || !png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
      png.toString('ascii', 12, 16) !== 'IHDR' || png.readUInt32BE(16) !== COVER_WIDTH || png.readUInt32BE(20) < 1 || png.readUInt32BE(20) > 4 * COVER_WIDTH)
      throw new Error('Invalid cover')
    const path = coverPath(join(this.root, 'books', documentId), row.edition)
    const pending = `${path}.${randomUUID()}.part`
    try { await writeFile(pending, png, { flag: 'wx', mode: 0o600 }); await movePath(pending, path) }
    catch (error) { await rm(pending, { force: true }); throw error }
    const book = await this.#open.get(documentId)?.catch((_closed: unknown) => undefined)
    if (book) book.cover = true
    this.#upsert(book && !book.stop.signal.aborted ? book.row() : { ...row, cover: true })
  }

  async begin(owner: string, request: ReaderInput<'importBegin'>) {
    await this.initialize()
    return this.#publish.run(async () => {
      if (readerFormat(request.name) !== request.format || request.size > (request.format === 'pdf' ? MAX_PDF_BYTES : MAX_FLOW_BYTES))
        throw new Error('Unsupported document format or size')
      for (const item of this.#uploads.values()) if (Date.now() - item.touchedAt > 30 * 60 * 1000) await this.cancel(item.owner, item.id)
      const key = `${owner}:${request.requestId}`
      const existing = this.#requests.get(key)
      if (existing) {
        if (existing.request.name !== request.name || existing.request.size !== request.size || existing.request.format !== request.format)
          throw new Error('Upload identity conflict')
        return this.#state(existing)
      }
      if ([...this.#uploads.values()].filter(job => !job.published).length >= 4) throw new Error('Too many pending imports')
      const id = randomUUID(), root = await directory(join(this.root, 'staging', id)), path = join(root, 'upload.bin')
      await (await open(path, 'wx', 0o600)).close()
      const upload = { owner, request, id, root, path, next: 0, touchedAt: Date.now(), serial: new Serial() }
      this.#uploads.set(id, upload); this.#requests.set(key, upload)
      return this.#state(upload)
    })
  }
  #state(upload: Upload) { return { uploadId: upload.id, nextByte: upload.next, maxChunk: UPLOAD_CHUNK } }
  #get(owner: string, id: string) {
    const item = this.#uploads.get(id)
    if (!item || item.owner !== owner) throw new Error('Unknown upload')
    item.touchedAt = Date.now()
    return item
  }
  async put(owner: string, id: string, offset: number, bytes: Uint8Array, signal: AbortSignal) {
    const item = this.#get(owner, id)
    return item.serial.run(async () => {
      if (item.published || !bytes.length || bytes.length > UPLOAD_CHUNK || offset > item.next || offset + bytes.length > item.request.size)
        throw new Error('Invalid upload window')
      signal.throwIfAborted()
      if (offset < item.next) {
        const previous = await windowBytes(item.path, offset, bytes.length, item.next, signal)
        if (!Buffer.from(bytes).equals(previous)) throw new Error('Upload retry conflict')
        return this.#state(item)
      }
      const file = await open(item.path, 'r+')
      try {
        let done = 0
        while (done < bytes.length) {
          const { bytesWritten } = await file.write(bytes, done, bytes.length - done, offset + done)
          if (!bytesWritten) throw new Error('Short upload write')
          done += bytesWritten
        }
        item.next += done
      } finally { await file.close() }
      return this.#state(item)
    })
  }
  async finish(owner: string, id: string, signal: AbortSignal, transient = false): Promise<ReaderBook> {
    const item = this.#get(owner, id)
    return item.serial.run(async () => {
      if (item.published) return this.open(item.published.documentId, item.published.revision)
      if (item.next !== item.request.size) throw new Error('Incomplete upload')
      const edition = await this.#stage(item.root, item.id, item.request, signal)
      if (transient) {
        this.#forget(item)
        return this.#loadBook(item.root, edition, true)
      }
      const book = await this.publish(item.root, edition, signal)
      item.published = book.edition
      return book
    })
  }
  async #stage(root: string, id: string, request: { format: ReaderFormat; size: number; name: string }, signal: AbortSignal, importedAt?: number) {
    const path = join(root, 'upload.bin')
    const revision = await digest(path, signal)
    const info = await this.#scheduler.run('inspect', { path, format: request.format }, signal)
    const edition = makeEdition(id, request.name, request.format, request.size, revision, info, importedAt)
    await directory(join(root, 'revisions'))
    const folder = await directory(revisionPath(root, edition))
    await atomic(join(folder, 'info.json'), info, 12 * 1024 * 1024)
    await atomic(join(root, 'manifest.json'), { edition, total: info.total })
    signal.throwIfAborted()
    await movePath(path, join(folder, 'source.bin'), signal)
    return edition
  }
  /** Legacy UUIDs are already cited in Topic logs, so identical bytes under different UUIDs must stay distinct. */
  async importLegacy(input: { documentId: string; title: string; format: 'markdown' | 'text'; importedAt: number; bytes: Uint8Array }, signal: AbortSignal) {
    await this.initialize()
    signal.throwIfAborted()
    if (!input.bytes.length || input.bytes.length > MAX_FLOW_BYTES) throw new Error('Unsupported legacy document size')
    const root = await directory(join(this.root, 'staging', randomUUID()))
    try {
      await writeFile(join(root, 'upload.bin'), input.bytes, { flag: 'wx', mode: 0o600, signal })
      const edition = await this.#stage(root, input.documentId, { name: input.title, format: input.format, size: input.bytes.length }, signal, input.importedAt)
      return await this.publish(root, edition, signal, true)
    } finally { await rm(root, { recursive: true, force: true }) }
  }
  /** Publish the entire staged tree in one rename. Ordinary uploads deduplicate by digest, migrations by identity. */
  publish(root: string, edition: Edition, signal: AbortSignal, preserveId = false) {
    return this.#publish.run(async () => {
      signal.throwIfAborted()
      const existing = preserveId ? this.#catalog.get(edition.documentId)
        : [...this.#catalog.values()].find(r => r.edition.revision === edition.revision && r.edition.format === edition.format)
      if (existing) {
        if (existing.edition.revision !== edition.revision || existing.edition.format !== edition.format) throw new Error('Document identity conflict')
        await rm(root, { recursive: true, force: true })
        return this.open(existing.edition.documentId, edition.revision)
      }
      const target = join(this.root, 'books', edition.documentId)
      await movePath(root, target, signal)
      const book = await this.#loadBook(target, edition, false)
      this.#open.set(edition.documentId, Promise.resolve(book))
      this.#upsert(book.row())
      return book
    })
  }
  #forget(item: Upload) { this.#uploads.delete(item.id); this.#requests.delete(`${item.owner}:${item.request.requestId}`) }
  async cancel(owner: string, id: string) {
    const item = this.#uploads.get(id)
    if (!item || item.owner !== owner) return
    await item.serial.run(async () => { this.#forget(item); await rm(item.root, { recursive: true, force: true }) })
  }
  async delete(id: string, revision: string) {
    return this.#publish.run(async () => {
      const book = await this.open(id, revision)
      await book.close()
      const trash = join(this.root, 'staging', randomUUID())
      await movePath(book.root, trash)
      this.#open.delete(id); this.#catalog.delete(id)
      this.#emit({ type: 'remove', documentId: id, revision })
      await rm(trash, { recursive: true, force: true })
    })
  }
  async close() {
    await this.#scheduler.close()
    await this.#publish.settle()
    await Promise.allSettled([...this.#open.values()].map(async value => (await value).close()))
  }
}

function makeEdition(documentId: string, name: string, format: ReaderFormat, bytes: number, revision: string, info: Info, importedAt?: number): Edition {
  const fixed = format === 'pdf'
  return EditionSchema.parse({ schema: 2, documentId, revision, rendition: revision, bytes, format, importedAt: importedAt ?? Date.now(),
    title: importedAt === undefined ? name.split(/[\\/]/u).at(-1) : name, layout: fixed ? 'fixed' : 'flow', projectionId: fixed ? PDF_PROJECTION : FLOW_PROJECTION,
    ...(fixed && { pageCount: info.total }), outlineState: info.outline.length ? (fixed ? 'embedded' : 'derived') : 'none' })
}
