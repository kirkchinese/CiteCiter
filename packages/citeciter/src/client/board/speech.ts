/**
 * Narration voice of the board: each beat's narration is synthesized on the Host (`speak`), collected as PCM and
 * played through Web Audio. The player asks only for beats it is about to play, and cancels requests it no longer
 * needs, so nothing is synthesized while the board is paused or closed.
 */
import type { NarrationSource, PlayerBeatInfo, PreparedNarration } from '@citeciter/lecture-engine/player'
import type { BoardClient } from './board-client.ts'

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

export class SpeechNarration implements NarrationSource {
  readonly #client: BoardClient
  readonly #topicId: string
  readonly #failed: (code: string, message: string) => void
  #enabled = false
  #broken = false
  #audio: AudioContext | null = null

  /**
   * @param client - board calls.
   * @param topicId - the Topic whose narration is spoken.
   * @param failed - reports the first synthesis failure (its code and message); later beats then play silently.
   */
  constructor(client: BoardClient, topicId: string, failed: (code: string, message: string) => void) {
    this.#client = client
    this.#topicId = topicId
    this.#failed = failed
  }

  /** Whether narration is spoken (the voice setting). */
  set enabled(on: boolean) {
    this.#enabled = on
    if (on) this.#broken = false
  }

  get enabled(): boolean {
    return this.#enabled && !this.#broken
  }

  /** Whether the player should wait for narration: voice is on and a user gesture unlocked audio. */
  get active(): boolean {
    return this.enabled && this.#audio !== null
  }

  /** Create or resume the audio context; call from a user gesture such as Play, which browsers require. */
  unlock(): void {
    if (!this.#enabled || typeof AudioContext === 'undefined') return
    this.#audio ??= new AudioContext()
    if (this.#audio.state === 'suspended') void this.#audio.resume().catch((_blocked: unknown) => undefined)
  }

  async prepare(beat: PlayerBeatInfo, signal: AbortSignal): Promise<PreparedNarration | null> {
    const audio = this.#audio
    if (!this.enabled || audio === null || beat.text.trim() === '') return null
    let sampleRate = 0
    const parts: Uint8Array[] = []
    let length = 0
    for await (const frame of this.#client.speak({ topicId: this.#topicId, text: beat.text.slice(0, 400) }, signal)) {
      if (frame.type === 'format') sampleRate = frame.sampleRate
      else if (frame.type === 'audio') {
        const bytes = decodeBase64(frame.data)
        if (length + bytes.length > MAX_BYTES) break
        parts.push(bytes)
        length += bytes.length
      } else {
        // Disabled voice, sign-in, quota, rate limits: report once and play the rest of the lecture silently.
        this.#broken = true
        this.#failed(frame.code, frame.message)
        return null
      }
    }
    const samples = Math.floor(length / 2)
    if (signal.aborted || sampleRate === 0 || samples === 0) return null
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
        node = audio.createBufferSource()
        node.buffer = buffer
        node.playbackRate.value = rate
        node.connect(audio.destination)
        node.start(0, Math.max(0, offsetMs / 1000))
      },
      stop,
    }
  }

  /** Release the audio context. */
  dispose(): void {
    void this.#audio?.close().catch((_closed: unknown) => undefined)
    this.#audio = null
  }
}
