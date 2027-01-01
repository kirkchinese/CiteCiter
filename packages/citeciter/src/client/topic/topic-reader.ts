/**
 * Paced reading of a Topic's answers, for the bundle's read-aloud control inside a Topic. Adapted from `Reader` in
 * `reader.ts` and `createPcmPlayer` in `player.ts` of `@deepseek-ai/dsh-client-ui-read-aloud` 0.4.0-rc.2 (MIT License,
 * Copyright (c) DeepSeek), which the bundle does not export; its Reader always asks the Host root, which cannot see a
 * Topic. Only message readings: auditions stay the bundle's. A reply's segments are requested one by one, each only
 * when little of the received audio is still unplayed, so stopping early leaves the later segments unsynthesized.
 */
import { useSyncExternalStore } from 'react'
import type { ReadAloudFrame, ReadAloudPlan, ReadAloudSegment, ReadAloudTarget } from '../../shared/read-aloud.ts'

/** The bundle's `ReaderState`, which its control and notice components select from. */
export interface TopicReaderState {
  readonly reading: (ReadAloudTarget & { readonly phase: 'loading' | 'playing' }) | null
  readonly notice: (ReadAloudTarget & { readonly seq: number; readonly kind: string }) | null
  readonly sample: null
  readonly sampleNotice: null
}

/** Gapless playback of PCM chunks in arrival order. */
export interface PcmPlayer {
  enqueue(pcm: Uint8Array, sampleRate: number): void
  /** @returns seconds of queued audio not yet played. */
  bufferedSeconds(): number
  close(): void
}

/** Host calls and the audio output a reader drives. */
export interface TopicReaderPorts {
  plan(target: ReadAloudTarget, signal: AbortSignal): Promise<ReadAloudPlan>
  synthesize(request: ReadAloudSegment, signal: AbortSignal): AsyncIterable<ReadAloudFrame>
  /** Called while the click is handled, so the browser lets the output start. */
  createPlayer(): PcmPlayer
  /** A reading started (`true`) or ended (`false`), for the window's one voice (`../voice.ts`). */
  speaking(on: boolean): void
}

/** An observable snapshot, as the bundle's `HostObservable` reads. */
export interface ReaderStore {
  getSnapshot(): TopicReaderState
  subscribe(listener: () => void): () => void
  set(state: TopicReaderState): void
}

function store(initial: TopicReaderState): ReaderStore {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    set(next) { state = next; for (const listener of [...listeners]) listener() },
  }
}

interface Run { readonly target: ReadAloudTarget; readonly abort: AbortController; readonly player: PcmPlayer; drain?: ReturnType<typeof setTimeout>; closing?: true }
interface Kept { readonly target: ReadAloudTarget; readonly plan: ReadAloudPlan; readonly next: number }

/** Synthesis failure classes that may pass, after which the reading continues from the failed segment. */
const PASSING: ReadonlySet<string> = new Set(['rate-limited', 'service-unavailable', 'timeout', 'service-error'])
const SLACK_MS = 20
const same = (a: ReadAloudTarget, b: ReadAloudTarget): boolean => a.sessionId === b.sessionId && a.messageId === b.messageId

/** Classify a failure as the bundle does: by the Remote code, never by class. */
function failureOf(error: unknown): { kind: string; passing: boolean } {
  const failure = typeof error === 'object' && error !== null && (error as { isDSHRemoteError?: unknown }).isDSHRemoteError === true
    ? error as { code?: unknown; details?: { code?: unknown } } : undefined
  if (failure === undefined || typeof failure.code !== 'string') return { kind: 'failed', passing: true }
  if (failure.code !== 'readAloud/synthesis-failed') return { kind: 'failed', passing: false }
  const code = failure.details?.code
  return typeof code !== 'string' ? { kind: 'failed', passing: true } : { kind: code, passing: PASSING.has(code) }
}

function samples(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

/**
 * Open one Web Audio output; chunks play back to back, and after a gap in arrival the next chunk starts at once.
 * @param context - audio output.
 * @returns the player, which closes the context when closed.
 */
export function createPcmPlayer(context: AudioContext = new AudioContext()): PcmPlayer {
  const playing = new Set<AudioBufferSourceNode>()
  let end = 0
  return {
    enqueue(pcm, sampleRate) {
      const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
      const buffer = context.createBuffer(1, pcm.byteLength >> 1, sampleRate)
      const channel = buffer.getChannelData(0)
      for (let index = 0; index < channel.length; index++) channel[index] = view.getInt16(index * 2, true) / 32_768
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      const start = Math.max(end, context.currentTime + 0.03)
      source.start(start)
      end = start + buffer.duration
      playing.add(source)
      source.addEventListener('ended', () => { playing.delete(source) }, { once: true })
    },
    bufferedSeconds: () => Math.max(0, end - context.currentTime),
    close() {
      for (const source of playing) source.stop()
      playing.clear()
      void context.close()
    },
  }
}

/** One reading at a time among the Topics of this window. */
export class TopicReader {
  readonly state: ReaderStore = store({ reading: null, notice: null, sample: null, sampleNotice: null })
  /** A `useReader` hook over this reader's state, in place of the one the bundle's entry injects. */
  readonly use = <R>(select: (state: TopicReaderState) => R): R => useSyncExternalStore(this.state.subscribe, () => select(this.state.getSnapshot()))

  private current: Run | undefined
  private kept: Kept | undefined
  private notices = 0

  private readonly ports: TopicReaderPorts

  constructor(ports: TopicReaderPorts) { this.ports = ports }

  /** Stop the reading of this message, or start it and stop any other; an interrupted one continues. */
  toggle(target: ReadAloudTarget): void {
    const active = this.current?.target
    this.stop()
    if (active !== undefined && same(active, target)) return
    const kept = this.kept !== undefined && same(this.kept.target, target) ? this.kept : undefined
    this.kept = undefined
    const run: Run = { target, abort: new AbortController(), player: this.ports.createPlayer() }
    this.current = run
    this.state.set({ ...this.state.getSnapshot(), reading: { ...target, phase: 'loading' }, notice: null })
    this.ports.speaking(true)
    void this.read(run, kept)
  }

  /** Drop the reading, interrupted reading and notice of a Topic that left the screen. */
  leave(sessionId: string): void {
    if (this.current?.target.sessionId === sessionId) this.stop()
    if (this.kept?.target.sessionId === sessionId) this.kept = undefined
    const state = this.state.getSnapshot()
    if (state.notice?.sessionId === sessionId) this.state.set({ ...state, notice: null })
  }

  /** Retire a notice once it was shown; a newer one stays. */
  dismissNotice(seq: number): void {
    const state = this.state.getSnapshot()
    if (state.notice?.seq === seq) this.state.set({ ...state, notice: null })
  }

  /** Stop the reading in progress, when another voice of the window started. */
  stop(): void {
    const run = this.current
    if (run === undefined) return
    this.release(run)
    this.state.set({ ...this.state.getSnapshot(), reading: null })
  }

  dispose(): void {
    this.stop()
    this.kept = undefined
  }

  private release(run: Run): void {
    this.current = undefined
    run.abort.abort()
    clearTimeout(run.drain)
    run.player.close()
    this.ports.speaking(false)
  }

  private async read(run: Run, kept: Kept | undefined): Promise<void> {
    let plan = kept?.plan
    let next = kept?.next ?? 0
    let failure: string | undefined
    try {
      plan ??= await this.ports.plan(run.target, run.abort.signal)
      if (plan.segments.length === 0) failure = 'no-text'
      for (const segment of plan.segments.slice(next)) {
        await this.playedDownTo(run, plan.dispatchBelowMs)
        if (run !== this.current) return
        const request: ReadAloudSegment = { ...run.target, seq: plan.seq, voice: plan.voice, ...segment }
        for await (const frame of this.ports.synthesize(request, run.abort.signal)) {
          if (run !== this.current) return
          run.player.enqueue(samples(frame.pcm), plan.sampleRate)
          this.audible(run)
        }
        // Counted only once the segment was received in full, so a failure leaves `next` at the failed segment.
        next++
      }
    } catch (error) {
      if (run !== this.current) return
      const { kind, passing } = failureOf(error)
      failure = kind
      if (plan !== undefined && passing) this.kept = { target: run.target, plan, next }
    }
    // Audio already received plays to its end before the run ends, also after a failure.
    run.closing = true
    await this.playedDownTo(run, 0)
    if (run !== this.current) return
    this.release(run)
    this.state.set({ ...this.state.getSnapshot(), reading: null, notice: failure === undefined ? null : { ...run.target, seq: ++this.notices, kind: failure } })
  }

  /** Wait until at most `ms` of queued audio is unplayed, or until the run stops. */
  private async playedDownTo(run: Run, ms: number): Promise<void> {
    for (;;) {
      const excess = run.player.bufferedSeconds() * 1000 - ms
      if (run !== this.current || excess <= 0) return
      await new Promise<void>((resolve) => {
        const wake = (): void => { clearTimeout(timer); run.abort.signal.removeEventListener('abort', wake); resolve() }
        const timer = setTimeout(wake, excess + SLACK_MS)
        run.abort.signal.addEventListener('abort', wake, { once: true })
      })
    }
  }

  /** Audio was queued: the run is audible until the queue runs out while more audio is still expected. */
  private audible(run: Run): void {
    this.phase(run, 'playing')
    clearTimeout(run.drain)
    const check = (): void => {
      if (run !== this.current || run.closing === true) return
      const left = run.player.bufferedSeconds() * 1000
      if (left <= 0) this.phase(run, 'loading')
      else run.drain = setTimeout(check, left + SLACK_MS)
    }
    run.drain = setTimeout(check, run.player.bufferedSeconds() * 1000 + SLACK_MS)
  }

  private phase(run: Run, phase: 'loading' | 'playing'): void {
    const state = this.state.getSnapshot()
    if (state.reading?.phase !== phase) this.state.set({ ...state, reading: { ...run.target, phase } })
  }
}
