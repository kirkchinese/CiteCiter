/**
 * Narration audio through the Host's optional `textToSpeech` service. The Host speaks only while the voice setting is
 * on and only text that a beat of the Topic's lecture says, because synthesis may be billed per character (product
 * rule 16). Audio leaves as base64 PCM frames of about a quarter second.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-text-to-speech'
import type { SpeakFrame, SpeechInfo } from '../../shared/board.ts'

/** Milliseconds of audio per `audio` frame. */
const FRAME_MS = 250
const MAX_SECONDS = 6 * 60
const MAX_PCM_BYTES = MAX_SECONDS * 96_000 * 2
const MAX_BEAT_BYTES = 8 * 1024 * 1024
type AudioFrame = Exclude<SpeakFrame, { type: 'audio' }> | { type: 'audio'; data: Buffer }

interface Synthesis {
  readonly controller: AbortController
  readonly frames: AudioFrame[]
  readonly listeners: Set<() => void>
  done: boolean
}

/** One producer per spoken text in this resident Topic. Replay recent frames across takeovers and reconnects. */
export class SpeechPool {
  readonly #jobs = new Map<string, Synthesis>()
  readonly #cache = new Map<string, { job: Synthesis; bytes: number; seconds: number }>()
  #seconds = 0
  #bytes = 0

  /** PCM payload only; the wire encoding is generated on demand. */
  get cachedBytes(): number { return this.#bytes }

  #remember(key: string, job: Synthesis, bytes: number, sampleRate: number): void {
    const seconds = bytes / (2 * sampleRate)
    if (!(seconds > 0 && seconds <= MAX_SECONDS)) return
    this.#cache.set(key, { job, bytes, seconds })
    this.#bytes += bytes
    this.#seconds += seconds
    for (const [oldest, clip] of this.#cache) {
      if (this.#seconds <= MAX_SECONDS + 1e-8 && this.#bytes <= MAX_PCM_BYTES) break
      this.#cache.delete(oldest)
      this.#seconds -= clip.seconds
      this.#bytes -= clip.bytes
    }
  }

  async *read(ctx: Context, text: string, voice: string | undefined, signal: AbortSignal, transferred: () => boolean): AsyncGenerator<SpeakFrame> {
    if (signal.aborted) return
    const settings = ctx.get('textToSpeech')?.snapshot()
    const selected = settings?.providers.find(p => p.id === settings.selected)
    const key = JSON.stringify([settings?.selected, voice ?? selected?.voice, text])
    const hit = this.#cache.get(key)
    if (hit) { this.#cache.delete(key); this.#cache.set(key, hit) }
    let job = hit?.job ?? this.#jobs.get(key)
    if (!job) {
      // Limit work, not completed beats: five short sentences must not exhaust a six-minute replay budget.
      if (this.#jobs.size >= 4) { yield { type: 'failed', code: 'rate-limited', message: 'too many pending beats' }; return }
      job = { controller: new AbortController(), frames: [], listeners: new Set(), done: false }
      this.#jobs.set(key, job)
      void this.#produce(key, job, ctx, text, voice)
    }
    const current = job
    let wake: (() => void) | undefined
    const notify = (): void => { wake?.() }
    current.listeners.add(notify)
    const release = (): void => {
      notify()
      if (current.listeners.delete(notify) && !current.listeners.size && !current.done && !transferred()) {
        current.controller.abort()
        if (this.#jobs.get(key) === current) this.#jobs.delete(key)
      }
    }
    signal.addEventListener('abort', release, { once: true })
    try {
      let cursor = 0
      while (!signal.aborted && !current.controller.signal.aborted) {
        const frame = current.frames[cursor]
        if (frame) { cursor++; yield frame.type === 'audio' ? { type: 'audio', data: frame.data.toString('base64') } : frame }
        else if (current.done) break
        else await new Promise<void>(resolve => { wake = resolve })
      }
    } finally { signal.removeEventListener('abort', release); release() }
  }

  async #produce(key: string, job: Synthesis, ctx: Context, text: string, voice: string | undefined): Promise<void> {
    let bytes = 0
    let sampleRate = 0
    try {
      for await (const frame of speak(ctx, text, voice, job.controller.signal)) {
        if (job.controller.signal.aborted) break
        if (frame.type === 'format') sampleRate = frame.sampleRate
        if (frame.type === 'audio') bytes += frame.data.length
        if (bytes > MAX_BEAT_BYTES) throw new Error('audio exceeds the per-beat limit')
        job.frames.push(frame)
        for (const notify of job.listeners) notify()
      }
    } catch (error: unknown) {
      job.frames.push({ type: 'failed', code: 'service-error', message: String(error).slice(0, 500) })
    } finally {
      job.done = true
      if (this.#jobs.get(key) === job) {
        this.#jobs.delete(key)
        if (!job.controller.signal.aborted && bytes && job.frames.at(-1)?.type !== 'failed') this.#remember(key, job, bytes, sampleRate)
      }
      for (const notify of job.listeners) notify()
    }
  }

  cancelPending(): void {
    for (const job of this.#jobs.values()) {
      job.controller.abort()
      for (const notify of job.listeners) notify()
    }
    this.#jobs.clear()
  }

  dispose(): void {
    this.cancelPending()
    for (const { job } of this.#cache.values()) job.controller.abort()
    this.#cache.clear()
    this.#bytes = this.#seconds = 0
  }
}

/**
 * What the selected speech provider offers.
 * @param ctx - a context that may inject `textToSpeech`.
 * @returns availability, provider and voices.
 */
export function speechInfo(ctx: Context): SpeechInfo {
  const tts = ctx.get('textToSpeech')
  if (tts === undefined) return { available: false, reason: 'no-service' }
  const snapshot = tts.snapshot()
  const provider = snapshot.providers.find(view => view.id === snapshot.selected)
  if (provider === undefined) return { available: false, reason: 'no-provider' }
  if (provider.availability.phase === 'unavailable') return { available: false, reason: 'sign-in-required' }
  if (provider.availability.phase === 'failed') return { available: false, reason: 'failed' }
  return { available: true, provider: provider.name.slice(0, 200), location: provider.location, voices: provider.voices.slice(0, 200).map(voice => voice.slice(0, 100)) }
}

/**
 * Failure code of a synthesis error: the provider's own code when it has one.
 * @param error - what the provider threw.
 * @returns a short code.
 */
function failureCode(error: unknown): string {
  const code = error !== null && typeof error === 'object' && 'code' in error ? (error as { code: unknown }).code : undefined
  return typeof code === 'string' && code.length <= 60 ? code : 'service-error'
}

/**
 * Speak one narration.
 * @param ctx - a context that may inject `textToSpeech`.
 * @param text - the spoken text (already checked against the lecture).
 * @param voice - an optional voice the provider offers.
 * @param signal - stops synthesis when the board stops listening.
 * @yields the audio format, then PCM frames; a failure ends the stream with one `failed` frame.
 */
async function* speak(ctx: Context, text: string, voice: string | undefined, signal: AbortSignal): AsyncGenerator<AudioFrame> {
  const tts = ctx.get('textToSpeech')
  if (tts === undefined) {
    yield { type: 'failed', code: 'service-unavailable', message: 'this DSH has no speech synthesis' }
    return
  }
  // A provider that cannot speak yet (no sign-in or API key) is reported as such before any text leaves.
  const info = speechInfo(ctx)
  if (!info.available) {
    yield { type: 'failed', code: info.reason, message: info.reason === 'sign-in-required' ? 'speech synthesis needs a DeepSeek sign-in or API key' : 'no speech provider is available' }
    return
  }
  let spec: ReturnType<typeof tts.resolve>
  try {
    spec = tts.resolve({ text, ...(voice === undefined ? {} : { voice }) })
  } catch (error: unknown) {
    yield { type: 'failed', code: 'text-rejected', message: (error instanceof Error ? error.message : String(error)).slice(0, 500) }
    return
  }
  const { sampleRate } = spec.provider.info.audio
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96_000) throw new Error('Unsupported audio sample rate')
  yield { type: 'format', encoding: 'pcm-s16le', sampleRate }
  // Whole 16-bit samples per frame, so a frame never splits a sample.
  const frameBytes = Math.max(2, Math.round(sampleRate * FRAME_MS / 1000) * 2)
  let pending = Buffer.alloc(frameBytes)
  let used = 0
  try {
    for await (const chunk of tts.synthesize(spec, signal)) {
      for (let offset = 0; offset < chunk.byteLength;) {
        const size = Math.min(frameBytes - used, chunk.byteLength - offset)
        pending.set(chunk.subarray(offset, offset + size), used)
        used += size
        offset += size
        if (used === frameBytes) {
          yield { type: 'audio', data: pending }
          pending = Buffer.alloc(frameBytes)
          used = 0
        }
      }
    }
    const whole = used - (used % 2)
    if (whole > 0) {
      // An exact-size allocation avoids retaining an entire producer chunk or backing slab for a short final frame.
      const tail = Buffer.alloc(whole)
      pending.copy(tail, 0, 0, whole)
      yield { type: 'audio', data: tail }
    }
  } catch (error: unknown) {
    if (signal.aborted) return
    yield { type: 'failed', code: failureCode(error), message: (error instanceof Error ? error.message : String(error)).slice(0, 500) }
  }
}
