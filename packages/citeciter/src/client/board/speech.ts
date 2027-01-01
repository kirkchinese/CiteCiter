/**
 * Narration voice of the board: each beat's narration is synthesized on the Host (`speak`), collected as PCM and
 * played through Web Audio. The player asks only for beats it is about to play, and cancels requests it no longer
 * needs, so nothing is synthesized while the board is paused or closed.
 */
import type { NarrationSource, PlayerBeatInfo, PreparedNarration } from '@citeciter/lecture-engine/player'
import type { SpeakFrame, SpeakInput } from '../../shared/board.ts'
import { claimVoice, releaseVoice } from '../voice.ts'

interface SpeechClient { speak(input: SpeakInput, signal: AbortSignal): AsyncIterable<SpeakFrame> }

/** Most PCM bytes kept for one beat (about 80 s at 48 kHz). */
const MAX_BYTES = 8 * 1024 * 1024

/**
 * Bytes of a base64 string.
 * @param data - base64 text.
 * @returns the decoded bytes.
 */
function decodeBase64(data: string): Uint8Array {
  const text = atob(data)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i)
  return bytes
}

export type VoiceStatus = { readonly state: 'on' | 'off' | 'blocked' } | { readonly state: 'failed'; readonly code: string; readonly message: string }

export class SpeechNarration implements NarrationSource {
  readonly #client: SpeechClient
  readonly #topicId: string
  readonly #changed: (status: VoiceStatus) => void
  readonly #create: () => AudioContext
  readonly #interrupted: () => void
  #enabled = false
  #status: VoiceStatus = { state: 'off' }
  #audio: AudioContext | null = null

  /**
   * @param client - board calls.
   * @param topicId - the Topic whose narration is spoken.
   * @param changed - report transitions even when the browser suspends audio after playback began.
   * @param create - opens the audio output.
   * @param interrupted - another voice of the window started after this one (`../voice.ts`); the board pauses.
   */
  constructor(client: SpeechClient, topicId: string, changed: (status: VoiceStatus) => void, create = () => new AudioContext(), interrupted = () => {}) {
    this.#client = client
    this.#topicId = topicId
    this.#changed = changed
    this.#create = create
    this.#interrupted = interrupted
  }

  get status(): VoiceStatus { return this.#status }

  #publish(status: VoiceStatus): void {
    if (this.#status.state === status.state) return
    this.#status = status
    // The lecture goes on in silence, so a reading that starts from here on must not pause it.
    if (status.state !== 'on') releaseVoice(this)
    this.#changed(status)
  }

  /** Apply the synced (Host-authorized) setting. An activated page can start live narration without another Play. */
  setEnabled(on: boolean, activated: boolean): void {
    this.#enabled = on
    if (!on) this.#publish({ state: 'off' })
    else if (activated || this.#audio !== null) this.unlock()
    else this.#publish({ state: 'blocked' })
  }

  get active(): boolean {
    return this.#enabled && this.#status.state === 'on' && this.#audio?.state === 'running'
  }

  /** Prime on the button's click, before the asynchronous config write consumes the gesture. Never synthesize here. */
  unlock(prime = false): void {
    if (!this.#enabled && !prime) return
    try {
      if (this.#audio === null || this.#audio.state === 'closed') this.#audio = this.#create()
      const audio = this.#audio
      const update = (): void => {
        if (audio === this.#audio && this.#enabled && this.#status.state !== 'failed') this.#publish({ state: audio.state === 'running' ? 'on' : 'blocked' })
      }
      audio.onstatechange = update
      if (this.#enabled) this.#publish({ state: audio.state === 'running' ? 'on' : 'blocked' })
      // resume() can stay pending indefinitely under autoplay policy. Report the suspended state synchronously.
      if (audio.state !== 'running') void audio.resume().then(update, update)
    } catch (error: unknown) { this.#fail('audio', String(error)) }
  }

  #fail(code: string, message: string): null {
    if (this.#enabled) this.#publish({ state: 'failed', code, message })
    return null
  }

  timedOut(): void { this.#fail('timeout', '') }

  async prepare(beat: PlayerBeatInfo, signal: AbortSignal): Promise<PreparedNarration | null> {
    try { return await this.#prepare(beat, signal) }
    catch (error: unknown) { return signal.aborted ? null : this.#fail('speech', String(error)) }
  }

  async #prepare(beat: PlayerBeatInfo, signal: AbortSignal): Promise<PreparedNarration | null> {
    const audio = this.#audio
    if (!this.active || audio === null || signal.aborted || beat.text.trim() === '') return null
    let sampleRate = 0
    const parts: Uint8Array[] = []
    let length = 0
    for await (const frame of this.#client.speak({ topicId: this.#topicId, text: beat.text.slice(0, 400) }, signal)) {
      if (signal.aborted || !this.active) return null
      if (frame.type === 'format') sampleRate = frame.sampleRate
      else if (frame.type === 'audio') {
        const bytes = decodeBase64(frame.data)
        if (length + bytes.length > MAX_BYTES) return this.#fail('invalid-audio', '')
        parts.push(bytes)
        length += bytes.length
      } else {
        // Disabled voice, sign-in, quota, rate limits: report once and play the rest of the lecture silently.
        return this.#fail(frame.code, frame.message)
      }
    }
    const samples = Math.floor(length / 2)
    if (signal.aborted || !this.active) return null
    if (sampleRate === 0 || samples === 0 || length % 2 !== 0) return this.#fail('invalid-audio', '')
    const buffer = audio.createBuffer(1, samples, sampleRate)
    const channel = buffer.getChannelData(0)
    let at = 0
    let carry: number | null = null
    for (const part of parts) {
      for (let i = 0; i < part.length; i += 1) {
        if (carry === null) { carry = part[i]!; continue }
        // Little-endian signed 16-bit samples.
        const value = (part[i]! << 8) | carry
        channel[at] = (value >= 0x8000 ? value - 0x10000 : value) / 0x8000
        at += 1
        carry = null
      }
    }
    let node: AudioBufferSourceNode | null = null
    const stop = (): void => {
      if (node === null) return
      try {
        node.stop()
      } catch (_notStarted: unknown) {
        // A node that never started cannot stop; disconnecting releases it either way.
      }
      node.disconnect()
      node = null
    }
    return {
      sayMs: samples / sampleRate * 1000,
      source: 'tts',
      start: (offsetMs, rate) => {
        stop()
        if (this.#status.state === 'on') claimVoice(this, this.#interrupted)
        try {
          node = audio.createBufferSource()
          node.buffer = buffer
          node.playbackRate.value = rate
          node.connect(audio.destination)
          node.start(0, Math.max(0, offsetMs / 1000))
        } catch (error: unknown) { stop(); this.#fail('audio', String(error)) }
      },
      stop,
    }
  }

  /** The board stopped playing, so its narration no longer holds the window's voice. */
  quiet(): void { releaseVoice(this) }

  /** Release the audio context. */
  dispose(): void {
    this.#enabled = false
    releaseVoice(this)
    if (this.#audio !== null) this.#audio.onstatechange = null
    void this.#audio?.close().catch((_closed: unknown) => undefined)
    this.#audio = null
  }
}
