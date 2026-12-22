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
