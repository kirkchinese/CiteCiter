/**
 * One open board: the Topic's `lecture` stream feeding a lecture player, the render worker, narration voice and the
 * captures `board_inspect` asks for. Lecture content from the wire is checked with the engine before the player sees
 * it. Lives in the board page's chunk.
 */
import { checkMeta, parseBeat, parseScene, textMathProvider, type LegacyBoardCall, type MathLayout } from '@citeciter/lecture-engine'
import { LecturePlayer, type FeedCall, type LiveBeat } from '@citeciter/lecture-engine/player'
import { createRenderer, type RendererChannel } from '@citeciter/lecture-engine/worker'
import workerSource from '@citeciter/lecture-engine/worker-bundle?raw'
import type { CaptureJob, LectureFrame, OverviewPreview, ScreenState, Speaker, WireFeedCall, WireLiveBeat } from '../../shared/board.ts'
import type { CodeMaterial, CodeFileBody } from '../../shared/code.ts'
import type { CodeEditorProps } from '../code/contract.ts'
import { failureText } from '../streams.ts'
import type { BoardClient, LectureStream, MountedBoard } from './board-client.ts'
import { alreadyPlaying, PLAYING } from './playing.ts'
import type { PlayRequest } from './index.tsx'
import { SpeechNarration, type VoiceStatus } from './speech.ts'

/** What the board page shows besides the player's own snapshot. */
export interface BoardView {
  readonly material?: CodeMaterial | undefined
  readonly preview?: OverviewPreview | undefined
  readonly status: 'connecting' | 'ready' | 'failed'
  readonly failure: string
  /** No lecture has been written in this Topic yet. */
  readonly empty: boolean
  /** The model is writing a `board_lecture` call. */
  readonly writing: boolean
  /** Why the step being written was rejected, until the call settles. */
  readonly held: string | null
  readonly voice: VoiceStatus
  readonly speaker: Speaker
  readonly screen: ScreenState
}

const INITIAL: BoardView = { status: 'connecting', failure: '', empty: true, writing: false, held: null, voice: { state: 'off' }, speaker: 'available', screen: 'closed' }

/** Largest PNG a capture reply carries (the wire limit). */
const MAX_PNG_BYTES = 2 * 1024 * 1024

/**
 * A committed call from the wire, or `undefined` when its pinned resolution or beats are malformed.
 * @param call - wire call.
 * @returns the feed call.
 */
export function feedCall(call: WireFeedCall): FeedCall | undefined {
  const meta = checkMeta(call.meta)
  const beats = call.args['beats']
  if (meta === null || !Array.isArray(beats) || beats.length < meta.accepted) return undefined
  const accepted = []
  for (let i = 0; i < meta.accepted; i += 1) {
    const parsed = parseBeat(beats[i], `beats[${i}]`, true)
    if ('issue' in parsed) return undefined
    // Keep written actions for the renderer's own expansion, but use the replay-safe check on both sides.
    accepted.push(parsed.beat.then === undefined ? beats[i] : { ...beats[i], then: parsed.beat.then })
  }
  const scene = call.args['scene']
  if (scene !== undefined && 'issue' in parseScene(scene, 'scene', true)) return undefined
  return { callId: call.callId, round: call.turn, args: { ...call.args, beats: accepted } as FeedCall['args'], meta }
}

/**
 * A live beat from the wire, or `undefined` when malformed.
 * @param beat - wire beat.
 * @returns the live beat.
 */
function liveBeat(beat: WireLiveBeat): LiveBeat | undefined {
  const spec = parseBeat(beat.spec, 'beat', true)
  if ('issue' in spec) return undefined
  // The resolved beat has the shape of one pinned beat; check it through a one-beat meta.
  const meta = checkMeta({ v: 1, engine: 'wire', timing: 1, scene: 's1', newScene: false, accepted: 1, beats: [beat.resolved] })
  if (meta === null) return undefined
  let scene: LiveBeat['scene']
  if (beat.scene !== undefined) {
    const parsed = parseScene(beat.scene, 'scene', true)
    if ('issue' in parsed) return undefined
    scene = parsed.scene
  }
  return {
    callId: beat.callId,
    round: beat.turn,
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
  #formulaId = 0
  readonly #formulas = new Map<number, { tex: string; ready: (layout: MathLayout | null) => void }>()
  #size: { width: number; height: number } | undefined
  #calls: FeedCall[] = []
  #loaded = false
  #voiceOn = false
  #pendingPlay: PlayRequest | null = null
  #visible = true
  #editor = false
  #sketchId = 0
  #sketch: { render(): void; draw(id: number, image: ImageBitmap, aspect: number): void } | undefined
  readonly #files = new Map<string, Promise<CodeFileBody>>()
  /** This board as the window's other boards see it. */
  readonly #presence: MountedBoard

  /**
   * @param client - board calls.
   * @param topicId - the Topic.
   */
  constructor(client: BoardClient, topicId: string) {
    this.#client = client
    this.#topicId = topicId
    this.#speech = new SpeechNarration(client, topicId, voice => {
      const changed = (voice.state === 'on') !== (this.#view.voice.state === 'on')
      this.#set({ voice })
      if (changed) this.player.narrationChanged()
    }, undefined, () => { this.player.pause() })
    this.player = new LecturePlayer({ narration: this.#speech, bufferMs: 10_000 })
    const player = this.player, visible = () => this.#visible
    // A paused or finished board leaves the window's voice to a reading (`../voice.ts`).
    player.subscribe(() => { if (!PLAYING.has(player.getSnapshot().state)) this.#speech.quiet() })
    this.#presence = { topicId, get playing() { return PLAYING.has(player.getSnapshot().state) }, get visible() { return visible() } }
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
    this.#client.boards.add(this.#presence)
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
        if (frame.material?.id !== this.#view.material?.id) this.#files.clear()
        const position = this.#loaded ? this.player.position(true) : this.#client.positions.get(this.#topicId)
        this.#calls = frame.calls.flatMap(call => feedCall(call) ?? [])
        const legacy = frame.legacy as LegacyBoardCall[]
        this.player.load(this.#calls, legacy, { reconnect: this.#loaded })
        this.#set({ speaker: frame.speaker, screen: frame.screen ?? 'closed', material: frame.material, preview: frame.preview })
        this.setVoice(this.#voiceOn)
        if (frame.writing) this.player.streamStarted()
        let live = 0
        for (const wire of frame.live) {
          const beat = liveBeat(wire)
          if (beat !== undefined) { this.player.live(beat, true); live += 1 }
        }
        if (!frame.writing) this.player.streamEnded()
        this.player.open(position, frame.writing)
        this.#loaded = true
        this.#set({ status: 'ready', failure: '', empty: this.#calls.length === 0 && legacy.length === 0 && live === 0, writing: frame.writing, held: null })
        this.#playPending()
        return
      }
      case 'material': this.#set({ material: frame.material }); return
      case 'preview': this.#set({ preview: frame.preview }); return
      case 'commit': {
        const call = feedCall(frame.call)
        if (call === undefined) return
        this.#calls.push(call)
        this.player.commit(call)
        this.#set({ empty: false, held: null, preview: undefined })
        this.#playPending()
        return
      }
      case 'live': {
        const beat = liveBeat(frame.beat)
        if (beat === undefined) return
        this.player.live(beat)
        this.#set({ empty: false, writing: true, preview: undefined })
        return
      }
      case 'abort':
        this.player.abort(frame.callId)
        this.#set({ held: null, preview: undefined, empty: this.player.timeline().beats.length === 0 })
        return
      case 'held':
        this.#set({ held: frame.reason })
        return
      case 'writing':
        if (frame.active) this.player.streamStarted()
        else this.player.streamEnded()
        this.#set({ writing: frame.active })
        return
      case 'speaker':
        this.#set({ speaker: frame.speaker })
        this.setVoice(this.#voiceOn)
        return
      case 'screen':
        this.#set({ screen: frame.screen })
        return
      case 'capture':
        void this.#capture(frame.job)
        return
    }
  }

  // ---------------------------------------------------------------- playback

  /**
   * Play one committed call from its first step; waits for the call when it has not arrived yet.
   * @param request - a transcript-card action or a call new for this window; never repeat it on tab remount.
   */
  playCall(request: PlayRequest): void {
    if (this.#client.played.get(this.#topicId) === request.seq) return
    this.#pendingPlay = request
    this.#playPending()
  }

  #playPending(): void {
    const request = this.#pendingPlay
    if (request === null || !this.#loaded) return
    if (alreadyPlaying(request, this.player.getSnapshot().state)) {
      this.#pendingPlay = null
      this.#client.played.set(this.#topicId, request.seq)
      return
    }
    const call = this.#calls.find(candidate => candidate.callId === request.callId)
    const first = call?.meta.beats[0]
    if (call === undefined || first === undefined) return
    const timeline = this.player.timeline()
    const beat = timeline.beats.find(candidate => timeline.scenes[candidate.scene]?.id === call.meta.scene && candidate.info.beat === first.id)
    if (beat === undefined) return
    this.#pendingPlay = null
    this.#client.played.set(this.#topicId, request.seq)
    this.player.pause()
    this.player.seek(beat.start)
    this.play()
  }

  /** Play from a user gesture (also unlocks audio). */
  play(): void {
    if (this.#voiceOn && this.#view.speaker !== 'here') void this.takeVoice()
    this.#tryUnlock()
    this.player.play()
  }

  /** Toggle from a user gesture. */
  toggle(): void {
    const { state } = this.player.getSnapshot()
    if (state === 'playing' || state === 'buffering' || state === 'waiting-teacher') this.player.pause()
    else this.play()
  }

  /** Continue after a question from a user gesture. */
  continue(): void {
    this.#tryUnlock()
    this.player.continue()
  }

  #tryUnlock(): void {
    if (this.#view.voice.state === 'blocked') this.#speech.unlock()
  }

  /** Call synchronously on the speaker click, before writing the setting, or to retry blocked/failed narration. */
  unlockVoice(): void { this.#speech.unlock(true) }

  /** Prime synchronously, but only the Host's speaker frame can authorize this window. */
  takeVoice(): Promise<boolean> {
    this.unlockVoice()
    return this.#client.claimVoice(this.#topicId).catch((_disconnected: unknown) => false)
  }

  /** Apply the setting only once the host has authorized synthesis. */
  setVoice(on: boolean): void {
    this.#voiceOn = on
    this.#speech.setEnabled(on && this.#view.speaker === 'here', navigator.userActivation?.hasBeenActive === true)
  }

  /** Stage visibility: the tab, the viewport and the page. Hidden narration continues without drawing. */
  setVisible(visible: boolean, editor = false): void {
    if (visible === this.#visible && editor === this.#editor) return
    this.#visible = visible
    this.#editor = editor
    this.player.setVisible(visible)
    this.#channel?.send({ type: 'visible', visible: visible && !editor })
  }

  /** A frozen key is immutable for a material. Keep successes while switching views; failures can be retried. */
  readonly file = (key: string): Promise<CodeFileBody> => {
    let value = this.#files.get(key)
    if (!value) {
      value = this.#client.file(this.#topicId, key, this.#lifetime.signal)
      this.#files.set(key, value)
      void value.catch(() => { if (this.#files.get(key) === value) this.#files.delete(key) })
    }
    return value
  }

  readonly spoken: CodeEditorProps['spoken'] = {
    subscribe: listener => this.player.subscribe(listener),
    getSnapshot: () => {
      const { beat, t } = this.player.getSnapshot()
      const current = beat && this.player.timeline().beats[beat.index]
      if (!current || !current.info.text) return 0
      const local = t - current.start
      if (local >= current.timing.sayMs) return 1
      const words = current.timing.words
      if (!words?.length) return Math.max(0, local / current.timing.sayMs)
      return (words.findLast(([, ms]) => ms <= local)?.[0] ?? 0) / current.info.text.length
    },
  }

  readonly attachSketch: CodeEditorProps['attachSketch'] = (canvas, width, height, options) => {
    canvas.width = width
    canvas.height = height
    let requested = -1, previous = -1
    const sketch = {
      render: () => {
        const index = this.player.getSnapshot().beat?.index
        if (index === undefined || index === previous || !this.#channel) return
        const current = this.player.timeline().beats[index]
        if (!current) return
        previous = index
        requested = ++this.#sketchId
        this.#channel.send({ type: 'sketch', id: requested, width, height, transparent: options?.transparent ?? false, scene: current.scene, beat: current.local })
      },
      draw: (id: number, image: ImageBitmap, aspect: number) => {
        if (id !== requested) return
        const ctx = canvas.getContext('2d')
        ctx?.clearRect(0, 0, width, height)
        ctx?.drawImage(image, 0, 0)
        options?.resize(aspect)
      },
    }
    this.#sketch = sketch
    const stop = this.player.subscribe(sketch.render)
    sketch.render()
    return () => { stop(); if (this.#sketch === sketch) this.#sketch = undefined }
  }

  // ---------------------------------------------------------------- renderer

  /** Ask the board worker for safe inline glyph geometry. Unmount cancels delivery. */
  formula(tex: string, ready: (layout: MathLayout | null) => void): () => void {
    const id = ++this.#formulaId
    this.#formulas.set(id, { tex, ready })
    this.#channel?.send({ type: 'formula', id, tex })
    return () => { this.#formulas.delete(id) }
  }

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
      if (this.#size !== undefined && (this.#size.width !== width || this.#size.height !== height)) channel.send({ type: 'resize', ...this.#size })
      channel.listen(message => {
        if (message.type === 'sketch') {
          try { this.#sketch?.draw(message.id, message.image, message.aspect) } finally { message.image.close() }
          return
        }
        if (message.type !== 'formula') return
        this.#formulas.get(message.id)?.ready(message.layout)
        this.#formulas.delete(message.id)
      })
      this.player.attach(channel)
      if (this.#editor) channel.send({ type: 'visible', visible: false })
      this.#sketch?.render()
      for (const [id, { tex }] of this.#formulas) channel.send({ type: 'formula', id, tex })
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
    this.#size = { width, height }
    this.#channel?.send({ type: 'resize', width, height })
  }

  async #capture(job: CaptureJob): Promise<void> {
    if (this.#client.captureReply === undefined) return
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
    const position = this.player.position()
    if (position !== undefined) this.#client.positions.set(this.#topicId, position)
    this.#client.boards.delete(this.#presence)
    this.#lifetime.abort()
    void this.#stream?.dispose()
    this.#stream = null
    this.player.dispose()
    this.#channel?.dispose()
    this.#channel = null
    this.#speech.dispose()
    this.#formulas.clear()
    this.#listeners.clear()
  }
}
