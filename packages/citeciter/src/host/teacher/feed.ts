/** Per-peer live watches. No source history is opened, even on reconnect. */
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { TeacherEvidenceInput, TeacherFrame, TeacherMarker } from '../../shared/teacher.ts'
import { spanHash } from '../evidence.ts'
import type { EvidenceClaim, EvidenceClaimRequest, EvidencePrepareRequest, PreparedEvidence } from '../feature.ts'
import { remember, TeacherDetector } from './detector.ts'

interface Watch {
  peerId: string
  detector: TeacherDetector
  signal: AbortSignal
  wake?: () => void
}

/** A stalled peer remembers only the six marker ids it already saw, not a queue of source activity. */
export class TeacherFeed {
  readonly kind = 'teacher'
  readonly #watches = new Map<string, Set<Watch>>()
  readonly #prepared = new Map<string, TeacherMarker>()
  readonly #enabled: () => boolean
  readonly #closed = new AbortController()

  constructor(enabled: () => boolean) { this.#enabled = enabled }

  close(): void {
    this.#closed.abort()
    this.#watches.clear()
    this.#prepared.clear()
  }

  append(sourceId: string, event: SessionEvent): void {
    const watchers = this.#watches.get(sourceId)
    if (!watchers || !this.#enabled()) return
    for (const watch of watchers) {
      if (!watch.signal.aborted && watch.detector.append(event)) watch.wake?.()
    }
  }

  async *follow(sourceId: string, peerId: string, lifetime: AbortSignal): AsyncGenerator<TeacherFrame> {
    const signal = AbortSignal.any([lifetime, this.#closed.signal])
    if (signal.aborted) return
    if (!this.#enabled()) {
      yield { type: 'baseline', markers: [] }
      return
    }
    const watchers = this.#watches.get(sourceId) ?? new Set<Watch>()
    const watch: Watch = { peerId, detector: new TeacherDetector(), signal }
    watchers.add(watch)
    this.#watches.set(sourceId, watchers)
    const stop = () => {
      if (!watchers.delete(watch)) return
      if (!watchers.size) this.#watches.delete(sourceId)
      watch.wake?.()
    }
    signal.addEventListener('abort', stop, { once: true })
    const sent = new Set<string>()
    try {
      yield { type: 'baseline', markers: [] }
      while (!signal.aborted && this.#enabled()) {
        const current = watch.detector.markers
        const expired = [...sent].find(id => !current.has(id))
        if (expired !== undefined) {
          sent.delete(expired)
          yield { type: 'remove', id: expired }
          continue
        }
        const marker = [...current.values()].find(item => !sent.has(item.id))
        if (marker) {
          sent.add(marker.id)
          yield { type: 'upsert', marker }
          continue
        }
        await new Promise<void>(resolve => { watch.wake = resolve })
      }
    } finally {
      signal.removeEventListener('abort', stop)
      stop()
    }
  }

  /** Only the owner that saw the marker can prepare it. Never accept client-supplied text or seqs. */
  async prepare({ sourceId, topicId, input, peer, signal }: EvidencePrepareRequest<TeacherEvidenceInput>): Promise<PreparedEvidence> {
    signal.throwIfAborted()
    if (this.#enabled() && peer?.principal.kind === 'owner' && !peer.signal.aborted) {
      for (const watch of this.#watches.get(sourceId) ?? []) {
        if (watch.peerId !== peer.id || watch.signal.aborted) continue
        const marker = watch.detector.markers.get(input.markerId)
        if (!marker) continue
        remember(this.#prepared, `${topicId}:${marker.id}`, marker, 64)
        return { evidenceId: marker.id, quote: marker.quote }
      }
    }
    throw new Error('Review marker no longer available')
  }

  /** An edited quote is not attested. A draft can outlive its watch; its own text also carries every seq. */
  claim({ topicId, quotes, claimed }: EvidenceClaimRequest): EvidenceClaim[] {
    const claims: EvidenceClaim[] = []
    quotes.forEach((text, quote) => {
      if (claimed.has(quote) || !text.startsWith('Source excerpts') || text.length > 2048) return
      const marker = this.#prepared.get(`${topicId}:${spanHash(text)}`)
      if (marker?.quote !== text) return
      claims.push({
        quote, record: { kind: this.kind, seqs: marker.seqs, hash: marker.id },
        location: `source conversation excerpts at seq ${marker.seqs.join(', ')}; compare these events, do not infer causation from order; ` +
          `the whole events: read_source_session({"fromSeq":${Math.min(...marker.seqs)},"throughSeq":${Math.max(...marker.seqs)},"detail":"full"})`,
      })
    })
    return claims
  }
}
