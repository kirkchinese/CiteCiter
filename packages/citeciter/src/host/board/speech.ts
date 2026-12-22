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

interface Synthesis {
  readonly controller: AbortController
  readonly frames: SpeakFrame[]
  readonly listeners: Set<() => void>
  done: boolean
}

/** One producer per spoken text in this resident Topic. Replay recent frames across takeovers and reconnects. */
export class SpeechPool {
  readonly #jobs = new Map<string, Synthesis>()

  async *read(ctx: Context, text: string, voice: string | undefined, signal: AbortSignal, transferred: () => boolean): AsyncGenerator<SpeakFrame> {
    if (signal.aborted) return
    const key = JSON.stringify([ctx.get('textToSpeech')?.snapshot().selected, voice, text])
    let job = this.#jobs.get(key)
    if (!job) {
      // Two playing/prefetched beats plus two recent ones. Never let a slow consumer grow an unbounded queue.
      if (this.#jobs.size >= 4) {
        const oldest = [...this.#jobs].find(([, other]) => other.done)
        if (!oldest) { yield { type: 'failed', code: 'rate-limited', message: 'too many pending beats' }; return }
        this.#jobs.delete(oldest[0])
      }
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
        if (frame) { cursor++; yield frame }
        else if (current.done) break
        else await new Promise<void>(resolve => { wake = resolve })
      }
    } finally { signal.removeEventListener('abort', release); release() }
  }

  async #produce(key: string, job: Synthesis, ctx: Context, text: string, voice: string | undefined): Promise<void> {
    let bytes = 0
    try {
      for await (const frame of speak(ctx, text, voice, job.controller.signal)) {
        if (job.controller.signal.aborted) break
        if (frame.type === 'audio') bytes += frame.data.length
        if (bytes > 12 * 1024 * 1024) throw new Error('audio exceeds the per-beat limit')
        job.frames.push(frame)
        for (const notify of job.listeners) notify()
      }
    } catch (error: unknown) {
      job.frames.push({ type: 'failed', code: 'service-error', message: String(error).slice(0, 500) })
    } finally {
      job.done = true
      if ((!bytes || job.frames.at(-1)?.type === 'failed') && this.#jobs.get(key) === job) this.#jobs.delete(key)
      for (const notify of job.listeners) notify()
    }
  }

  dispose(): void {
    for (const job of this.#jobs.values()) {
      job.controller.abort()
      for (const notify of job.listeners) notify()
    }
    this.#jobs.clear()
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
export async function* speak(ctx: Context, text: string, voice: string | undefined, signal: AbortSignal): AsyncGenerator<SpeakFrame> {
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
  yield { type: 'format', encoding: 'pcm-s16le', sampleRate }
  // Whole 16-bit samples per frame, so a frame never splits a sample.
  const frameBytes = Math.max(2, Math.round(sampleRate * FRAME_MS / 1000) * 2)
  let pending = Buffer.alloc(0)
  try {
    for await (const chunk of tts.synthesize(spec, signal)) {
      pending = pending.length === 0 ? Buffer.from(chunk) : Buffer.concat([pending, chunk])
      while (pending.length >= frameBytes) {
        yield { type: 'audio', data: pending.subarray(0, frameBytes).toString('base64') }
        pending = pending.subarray(frameBytes)
      }
    }
    const whole = pending.length - (pending.length % 2)
    if (whole > 0) yield { type: 'audio', data: pending.subarray(0, whole).toString('base64') }
  } catch (error: unknown) {
    if (signal.aborted) return
    yield { type: 'failed', code: failureCode(error), message: (error instanceof Error ? error.message : String(error)).slice(0, 500) }
  }
}
