import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import { z } from 'zod'
import { PICTURE_COUNT, TOTAL_BYTES, type NotesBegin, type NotesFinish, type NotesPicture, type NotesRefused, type NotesSaved, type NotesStarted } from '../../shared/notes.ts'
import { spanHash } from '../evidence.ts'
import { atomic, directory, readJson } from '../reader/files.ts'
import { markdown, type Note } from './markdown.ts'
import { destination, refusal, validPicture, writeNote, type Destination } from './write.ts'

interface Options {
  target(): Destination | undefined
  snapshot(input: NotesBegin, date: string, signal: AbortSignal): Promise<Note>
  assets(topicId: string): string
  exists(topicId: string): boolean
  warn(message: string): void
}

interface Pending {
  saveId: string
  topicId: string
  cancel: AbortController
  signal: AbortSignal
  pictures: Map<string, Buffer>
  bytes: number
  ready?: { note: Note; root: string; target: Destination; time: string; receipt: string }
}

const expired = { refused: 'expired' } as const
const stamp = z.strictObject({ destination: z.string(), date: z.iso.date() })

/** Only an owner connection can supply a picture or finish the save it started. */
export function noteOwner(peer: PeerScope | undefined, signal: AbortSignal) {
  signal.throwIfAborted()
  if (peer?.principal.kind !== 'owner' || peer.signal.aborted) throw new Error('Note access denied')
  return peer
}

/** At most one bounded set of images per connection. No vault files exist before the final RPC. */
export class NoteSaves {
  readonly #options: Options
  readonly #pending = new Map<string, Pending>()
  readonly #work = new Set<Promise<unknown>>()
  readonly #closed = new AbortController()

  constructor(options: Options) { this.#options = options }

  async #track<T>(work: Promise<T>) {
    this.#work.add(work)
    try { return await work } finally { this.#work.delete(work) }
  }

  begin(peer: PeerScope, input: NotesBegin, signal: AbortSignal) {
    return this.#track(this.#begin(peer, input, signal))
  }

  async #begin(peer: PeerScope, input: NotesBegin, signal: AbortSignal): Promise<NotesStarted | NotesRefused> {
    const target = this.#options.target()
    if (!target) return { refused: 'disabled' }
    const { topicId } = input
    this.#pending.get(peer.id)?.cancel.abort()
    const cancel = new AbortController()
    const lifetime = AbortSignal.any([this.#closed.signal, peer.signal, cancel.signal])
    if (lifetime.aborted) return expired
    const pending: Pending = { saveId: randomUUID(), topicId, cancel, signal: lifetime, pictures: new Map(), bytes: 0 }
    this.#pending.set(peer.id, pending)
    lifetime.addEventListener('abort', () => this.#pending.delete(peer.id), { once: true })
    const request = AbortSignal.any([lifetime, signal])
    try {
      const root = await destination(target)
      if (typeof root !== 'string') return root
      const local = new Date(Date.now() - input.offset * 60000).toISOString()
      const note = await this.#options.snapshot(input, local.slice(0, 10), request)
      if (markdown(note, new Map()).empty) return { refused: 'empty' }
      const receipt = spanHash(join(root, target.folder))
      const last = await readJson(join(this.#options.assets(topicId), 'notes.json'), stamp, 1024).catch((_noPreviousSave: unknown) => undefined)
      request.throwIfAborted()
      pending.ready = { note, root, target, receipt, time: local.slice(11, 16).replace(':', '') }
      const scenes = note.scenes.slice(0, PICTURE_COUNT).map(scene => ({ key: scene.id, title: scene.spec.title.slice(0, 512) }))
      return { saveId: pending.saveId, scenes, ...(last?.destination === receipt && { earlier: last.date }) }
    } catch (error) {
      if (request.aborted) return expired
      const result = refusal(error)
      if (result.refused === 'failed') {
        // Never pass arbitrary exception messages to the logger: they may quote a note or a file path.
        const cause = error instanceof Error && ['Unknown Topic', 'Topic is no longer resident'].includes(error.message)
          ? error.message : error instanceof Error ? error.constructor.name : 'unknown error'
        this.#options.warn(`Could not prepare note for ${topicId}: ${cause}`)
      }
      return result
    }
    finally { if (!pending.ready) cancel.abort() }
  }

  picture(peer: PeerScope, input: NotesPicture): Record<string, never> | NotesRefused {
    const pending = this.#pending.get(peer.id)
    if (pending?.saveId !== input.saveId || !pending.ready) return expired
    if (!pending.ready.note.scenes.slice(0, PICTURE_COUNT).some(scene => scene.id === input.scene) || pending.pictures.has(input.scene)) return expired
    const bytes = Buffer.from(input.png, 'base64')
    if (validPicture(bytes) && pending.bytes + bytes.length <= TOTAL_BYTES) {
      pending.pictures.set(input.scene, bytes)
      pending.bytes += bytes.length
    }
    return {}
  }

  finish(peer: PeerScope, input: NotesFinish, signal: AbortSignal) {
    return this.#track(this.#finish(peer, input, signal))
  }

  async #finish(peer: PeerScope, input: NotesFinish, signal: AbortSignal): Promise<NotesSaved | NotesRefused> {
    const pending = this.#pending.get(peer.id)
    if (pending?.saveId !== input.saveId || !pending.ready) return expired
    const { note, target, root, receipt, time } = pending.ready
    delete pending.ready
    try {
      if (input.cancel || !this.#options.exists(note.topicId)) return expired
      const now = this.#options.target()
      if (!now || now.vault !== target.vault || now.folder !== target.folder) return { refused: 'disabled' }
      const result = await writeNote(target, root, note, time, pending.pictures, AbortSignal.any([signal, pending.signal]))
      if ('path' in result && this.#options.exists(note.topicId)) {
        // This receipt belongs to the Topic, not the vault. Losing it must never turn a successful save into a retry.
        try {
          const dir = await directory(this.#options.assets(note.topicId))
          await atomic(join(dir, 'notes.json'), { date: note.date, destination: receipt }, 1024)
        } catch (_receiptFailed) { this.#options.warn('Could not record the date of the last note') }
      }
      return result
    } finally { pending.cancel.abort() }
  }

  async deleting(topicId: string) {
    for (const save of this.#pending.values()) if (save.topicId === topicId) save.cancel.abort()
    await Promise.allSettled(this.#work)
  }

  async close() {
    this.#closed.abort()
    await Promise.allSettled(this.#work)
  }
}
