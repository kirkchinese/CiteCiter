/**
 * One open board: the Topic's `lecture` stream feeding a lecture player, the render worker, narration voice and the
 * captures `board_inspect` asks for. Lecture content from the wire is checked with the engine before the player sees
 * it. Lives in the board page's chunk.
 */
import { checkMeta, parseBeat, parseScene, textMathProvider, type LegacyBoardCall } from '@citeciter/lecture-engine'
import { LecturePlayer, type FeedCall, type LiveBeat } from '@citeciter/lecture-engine/player'
import { createRenderer, type RendererChannel } from '@citeciter/lecture-engine/worker'
import workerSource from '@citeciter/lecture-engine/worker-bundle?raw'
import type { CaptureJob, LectureFrame, WireFeedCall, WireLiveBeat } from '../../shared/board.ts'
import { failureText } from '../streams.ts'
import type { BoardClient, LectureStream } from './board-client.ts'
import { SpeechNarration } from './speech.ts'

/** What the board page shows besides the player's own snapshot. */
export interface BoardView {
  readonly status: 'connecting' | 'ready' | 'failed'
  readonly failure: string
  /** No lecture has been written in this Topic yet. */
  readonly empty: boolean
  /** The model is writing a `board_lecture` call. */
  readonly writing: boolean
  /** Why the step being written was rejected, until the call settles. */
  readonly held: string | null
  /** Why narration plays silently, once voice failed: the Host's code and message. */
  readonly voiceFailure: { readonly code: string; readonly message: string } | null
}

const INITIAL: BoardView = { status: 'connecting', failure: '', empty: true, writing: false, held: null, voiceFailure: null }

/** Largest PNG a capture reply carries (the wire limit). */
const MAX_PNG_BYTES = 2 * 1024 * 1024

/**
 * A committed call from the wire, or `undefined` when its pinned resolution or beats are malformed.
 * @param call - wire call.
 * @returns the feed call.
 */
function feedCall(call: WireFeedCall): FeedCall | undefined {
  const meta = checkMeta(call.meta)
  const beats = call.args['beats']
  if (meta === null || !Array.isArray(beats) || beats.length < meta.accepted) return undefined
  for (let i = 0; i < meta.accepted; i += 1) if ('issue' in parseBeat(beats[i], `beats[${i}]`)) return undefined
  const scene = call.args['scene']
  if (scene !== undefined && 'issue' in parseScene(scene)) return undefined
  return { callId: call.callId, args: call.args as unknown as FeedCall['args'], meta }
}

/**
 * A live beat from the wire, or `undefined` when malformed.
 * @param beat - wire beat.
 * @returns the live beat.
 */
function liveBeat(beat: WireLiveBeat): LiveBeat | undefined {
  const spec = parseBeat(beat.spec, 'beat')
  if ('issue' in spec) return undefined
  // The resolved beat has the shape of one pinned beat; check it through a one-beat meta.
  const meta = checkMeta({ v: 1, engine: 'wire', timing: 1, scene: 's1', newScene: false, accepted: 1, beats: [beat.resolved] })
  if (meta === null) return undefined
  let scene: LiveBeat['scene']
  if (beat.scene !== undefined) {
    const parsed = parseScene(beat.scene)
    if ('issue' in parsed) return undefined
    scene = parsed.scene
  }
  return {
    callId: beat.callId,
    ...(scene === undefined ? {} : { scene }),
    ...(beat.replaceFrom === undefined ? {} : { replaceFrom: beat.replaceFrom }),
    spec: spec.beat,
    resolved: meta.beats[0]!,
  }
}

/**
 * Base64 of bytes, in chunks that keep `String.fromCharCode` within argument limits.
 * @param bytes - binary data.
 * @returns base64 text.
 */
function encodeBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export class BoardSession {
  readonly player: LecturePlayer
  readonly #client: BoardClient
  readonly #topicId: string
  readonly #speech: SpeechNarration
  readonly #listeners = new Set<() => void>()
  readonly #lifetime = new AbortController()
  #view: BoardView = INITIAL
  #stream: LectureStream | null = null
  #channel: RendererChannel | null = null
  #calls: FeedCall[] = []
  #legacy: readonly LegacyBoardCall[] = []
  #loaded = false
  #pendingPlay: string | null = null
  #visible = true

  /**
   * @param client - board calls.
   * @param topicId - the Topic.
   */
  constructor(client: BoardClient, topicId: string) {
    this.#client = client
    this.#topicId = topicId
    this.#speech = new SpeechNarration(client, topicId, (code, message) => { this.#set({ voiceFailure: { code, message } }) })
    this.player = new LecturePlayer({ narration: this.#speech })
  }

  // ---------------------------------------------------------------- view

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  readonly getView = (): BoardView => this.#view

  #set(patch: Partial<BoardView>): void {
    const next = { ...this.#view, ...patch }
    if ((Object.keys(patch) as (keyof BoardView)[]).every(key => next[key] === this.#view[key])) return
    this.#view = next
    for (const listener of [...this.#listeners]) listener()
  }

  // ---------------------------------------------------------------- stream

  /** Start following the lecture. */
  start(): void {
    if (this.#stream !== null || this.#lifetime.signal.aborted) return
    const stream = this.#client.lecture(this.#topicId)
    this.#stream = stream
    void this.#pump(stream)
  }

  async #pump(stream: LectureStream): Promise<void> {
    try {
      for await (const item of stream) {
        if (this.#lifetime.signal.aborted) return
        if (item.value.type === 'baseline') item.accept()
        this.#frame(item.value)
      }
    } catch (error: unknown) {
      if (!this.#lifetime.signal.aborted) this.#set({ status: 'failed', failure: failureText(error) })
    }
  }

  #frame(frame: LectureFrame): void {
    switch (frame.type) {
      case 'baseline': {
        const snapshot = this.player.getSnapshot()
        const resume = this.#loaded && (snapshot.state === 'playing' || snapshot.state === 'buffering')
        this.#calls = frame.calls.flatMap(call => feedCall(call) ?? [])
        const legacy = frame.legacy as LegacyBoardCall[]
        this.#legacy = legacy
        this.player.load(this.#calls, legacy)
        let live = 0
        for (const wire of frame.live) {
          const beat = liveBeat(wire)
          if (beat !== undefined) { this.player.live(beat); live += 1 }
        }
        if (!frame.writing) this.player.streamEnded()
        // A reconnect keeps the student's place; the first baseline starts at the beginning.
        if (this.#loaded) {
          this.player.seek(snapshot.t)
          if (resume) this.player.play()
        }
        this.#loaded = true
        this.#set({ status: 'ready', failure: '', empty: this.#calls.length === 0 && legacy.length === 0 && live === 0, writing: frame.writing, held: null })
        this.#playPending()
        return
      }
      case 'commit': {
        const call = feedCall(frame.call)
        if (call === undefined) return
        this.#calls.push(call)
        this.player.commit(call)
        this.#set({ empty: false, held: null })
        this.#playPending()
        return
      }
      case 'live': {
        const beat = liveBeat(frame.beat)
        if (beat === undefined) return
        this.player.live(beat)
        this.#set({ empty: false, writing: true })
        return
      }
      case 'abort':
        this.player.abort(frame.callId)
        this.#set({ held: null })
        return
      case 'held':
        this.#set({ held: frame.reason })
        return
      case 'writing':
        if (!frame.active) this.player.streamEnded()
        this.#set({ writing: frame.active })
        return
      case 'capture':
        void this.#capture(frame.job)
        return
    }
  }

  // ---------------------------------------------------------------- playback

  /**
   * Play one committed call from its first step; waits for the call when it has not arrived yet.
   * @param callId - a `board_lecture` call.
   */
  playCall(callId: string): void {
    this.#pendingPlay = callId
    this.#playPending()
  }

  #playPending(): void {
    const callId = this.#pendingPlay
    if (callId === null || !this.#loaded) return
    const call = this.#calls.find(candidate => candidate.callId === callId)
    const first = call?.meta.beats[0]
    if (call === undefined || first === undefined) return
    const timeline = this.player.timeline()
    const beat = timeline.beats.find(candidate => timeline.scenes[candidate.scene]?.id === call.meta.scene && candidate.info.beat === first.id)
    if (beat === undefined) return
    this.#pendingPlay = null
    this.player.seek(beat.start)
    this.play()
  }

  /** Play from a user gesture (also unlocks audio). */
  play(): void {
    this.#speech.unlock()
    this.player.play()
  }

  /** Toggle from a user gesture. */
  toggle(): void {
    this.#speech.unlock()
    this.player.toggle()
  }

  /** Continue after a question from a user gesture. */
  continue(): void {
    this.#speech.unlock()
    this.player.continue()
  }

  /** Narration voice on or off; a change reloads timing so beats are measured again. */
  setVoice(on: boolean): void {
    if (this.#speech.enabled === on) return
    this.#speech.enabled = on
    this.#set({ voiceFailure: null })
    if (!this.#loaded) return
    const snapshot = this.player.getSnapshot()
    this.player.load(this.#calls, this.#legacy)
    this.player.seek(snapshot.t)
  }

  /** Stage visibility: the tab, the viewport and the page. Hidden pauses playback and frame work. */
  setVisible(visible: boolean): void {
    if (visible === this.#visible) return
    this.#visible = visible
    this.player.setVisible(visible)
  }

  // ---------------------------------------------------------------- renderer

  /**
   * Hand a fresh canvas to a renderer (a worker when the page allows it).
   * @param canvas - a canvas never transferred before.
   * @param width - backing width in device pixels.
   * @param height - backing height in device pixels.
   * @returns detach, which releases the renderer.
   */
  attach(canvas: HTMLCanvasElement, width: number, height: number): () => void {
    let detached = false
    let current: RendererChannel | null = null
    const motion = this.player.getSnapshot().motion
    void createRenderer({ canvas, width, height, workerSource, loadMath: async () => textMathProvider, theme: 'chalk', motion }).then((channel) => {
      if (detached || this.#lifetime.signal.aborted) { channel.dispose(); return }
      current = channel
      this.#channel = channel
      this.player.attach(channel)
    }, (error: unknown) => {
      if (!detached) this.#set({ status: 'failed', failure: failureText(error) })
    })
    return () => {
      detached = true
      if (this.#channel === current) this.#channel = null
      current?.dispose()
    }
  }

  /**
   * The stage changed size.
   * @param width - device pixels.
   * @param height - device pixels.
   */
  resize(width: number, height: number): void {
    this.#channel?.send({ type: 'resize', width, height })
  }

  async #capture(job: CaptureJob): Promise<void> {
    const signal = this.#lifetime.signal
    try {
      const blobs = await this.player.capture(job.at, job.width, job.height)
      const frames: { at: number; png: string }[] = []
      for (const [i, blob] of blobs.entries()) {
        const bytes = new Uint8Array(await blob.arrayBuffer())
        if (bytes.length > MAX_PNG_BYTES) throw new Error('a rendered frame exceeds 2 MiB')
        frames.push({ at: job.at[i] ?? 0, png: encodeBase64(bytes) })
      }
      await this.#client.captureReply({ topicId: this.#topicId, jobId: job.jobId, frames }, signal)
    } catch (error: unknown) {
      if (signal.aborted) return
      await this.#client.captureReply({ topicId: this.#topicId, jobId: job.jobId, frames: [], failure: failureText(error).slice(0, 500) }, signal)
        .catch((_replyFailed: unknown) => undefined)
    }
  }

  /** Close the stream, the renderer and audio. */
  dispose(): void {
    this.#lifetime.abort()
    void this.#stream?.dispose()
    this.#stream = null
    this.player.dispose()
    this.#channel?.dispose()
    this.#channel = null
    this.#speech.dispose()
    this.#listeners.clear()
  }
}
