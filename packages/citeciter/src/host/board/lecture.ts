/**
 * One Topic's lecture on the Host: the committed calls folded from the Topic log, the beats the live tap accepted
 * while the model is still writing a call, and the followers (`lecture` streams) that receive both. Log events arrive
 * through the feature fold in order and cost O(event); layout runs only when a call is folded, once per call.
 */
import {
  BeatStreamScanner, LectureProjection, LiveCall, acceptCall, checkMeta, plainMath, type CallOutcome, type EngineOptions,
  CodeCall, acceptCodeCall, type BeatOutcome, type CodeSource, type LectureCallMeta, type LectureState, type LegacyBoardCall, type MathProvider,
} from '@citeciter/lecture-engine'
import type { AssistantStreamFrame } from '@deepseek-ai/dsh-agent'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { BOARD_TOOLS, LEGACY_BOARD_TOOLS, overviewPreview, type OverviewPreview, type CaptureJob, type LectureFrame, type ScreenState, type Speaker, type WireFeedCall, type WireLiveBeat } from '../../shared/board.ts'
import { SpeechPool } from './speech.ts'
import { CODE_TOOL, type CodeFileBody, type CodeMaterial } from '../../shared/code.ts'

/** A committed call as followers receive it: arguments plus the normalized pinned resolution. */
export interface CommittedCall {
  readonly callId: string
  /** The Topic turn that wrote it. */
  readonly turn: number
  readonly args: Record<string, unknown>
  readonly meta: LectureCallMeta
}

/** Counts for the Topic row. */
export interface LectureCounts {
  readonly scenes: number
  readonly beats: number
}

/** What a Topic lecture needs from its environment. */
export interface TopicLectureHost {
  /** The shared math provider, loaded on first use. */
  readonly math: () => Promise<MathProvider>
  /** Publish the scene and beat counts on the Topic row. */
  readonly counted: (counts: LectureCounts) => void
  /** Report a recoverable problem. */
  readonly warn: (message: string) => void
}

/** A record waiting to be folded (layout needs the math provider, which loads asynchronously). */
type Pending =
  | { readonly kind: 'call'; readonly callId: string; readonly turn: number; readonly args: unknown; readonly meta: unknown; readonly code: boolean }
  | { readonly kind: 'legacy'; readonly call: LegacyBoardCall }

/** One `board_lecture` tool call being streamed by the model. */
interface StreamingCall {
  readonly callId: string
  readonly scanner: BeatStreamScanner
  header: { scene?: unknown; replaceFrom?: unknown; part?: unknown; plan?: unknown; effects?: unknown }
  live: LiveCall | CodeCall | null
  preview?: OverviewPreview
  /** Some providers sort JSON keys. Never apply a beat to the preceding part while its own header is incomplete. */
  deferred?: unknown[]
  /** Beats sent to followers for this call. */
  readonly sent: WireLiveBeat[]
  /** Set when a beat failed or the stream was malformed: nothing more is sent for this call. */
  held: boolean
  /** Followers were told that this call is being written. */
  announced: boolean
}

type Follower = (frame: LectureFrame) => void

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null

/**
 * Wire form of a committed call. The meta is plain JSON from the engine; the record type only erases its fields.
 * @param call - a committed call.
 * @returns the `lecture` frame payload.
 */
function wireCall(call: CommittedCall): WireFeedCall {
  return { callId: call.callId, turn: call.turn, args: call.args, meta: call.meta as unknown as Record<string, unknown> }
}

/**
 * Parse logged tool arguments.
 * @param text - the raw `arguments` string of a `tool/call` event.
 * @returns the arguments, or `undefined` when they are not a JSON object.
 */
function parseArgs(text: string): Record<string, unknown> | undefined {
  try {
    return record(JSON.parse(text)) ?? undefined
  } catch (_malformedArguments: unknown) {
    return undefined
  }
}

export class TopicLecture {
  readonly #host: TopicLectureHost
  #projection: LectureProjection | null = null
  #options: EngineOptions | null = null
  /** Committed records in log order, folded or not. */
  readonly #queue: Pending[] = []
  #folded = 0
  readonly #committed: CommittedCall[] = []
  readonly #legacy: LegacyBoardCall[] = []
  /** `tool/call` events whose result has not been logged yet, by call id. */
  readonly #calls = new Map<string, { readonly name: string; readonly args: string }>()
  /** Outcomes `execute` computed whose `tool/result` has not been folded yet, in execution order. */
  readonly #executed = new Map<string, CallOutcome>()
  /** Live tap state of the current model attempt, by tool-call index. */
  #attempt: string | null = null
  readonly #streaming = new Map<number, StreamingCall & { name: string }>()
  /** The assistant message committed but its tools have not yet logged their results. */
  readonly #pendingLive = new Map<string, StreamingCall>()
  /** Live input that arrived before the math provider was ready. */
  #backlog: (() => void)[] | null = null
  readonly #followers = new Map<Follower, string>()
  #speaker: string | undefined
  #screen: ScreenState = 'closed'
  #browserPeer: string | undefined
  readonly audio = new SpeechPool()
  #turnOpen = false
  /** The latest turn of the Topic log. */
  #turn = 0
  #teaching = false
  readonly #narrations = new Map<string, number>()
  readonly #captures = new Map<string, (reply: { frames: { at: number; png: string }[]; failure?: string }) => void>()
  #ready: Promise<void> | null = null
  #disposed = false
  #code?: { source: CodeSource | undefined; load: () => Promise<CodeMaterial | undefined>; file: (key: string) => Promise<CodeFileBody> }
  #material?: CodeMaterial
  #codeWork: Promise<void> = Promise.resolve()

  constructor(host: TopicLectureHost) {
    this.#host = host
  }

  /** Called after restore: frozen pins replay even if this installation no longer has the material. */
  bindCode(source: CodeSource | undefined, load: () => Promise<CodeMaterial | undefined>, file: (key: string) => Promise<CodeFileBody>): void {
    this.#code = { source, load, file }
  }

  material(material: CodeMaterial): void {
    if (this.#disposed) return
    this.#material = material
    this.#emit({ type: 'material', material })
  }

  /** Second screens may read only keys from their own lecture, never paths. */
  async file(key: string): Promise<CodeFileBody> {
    if (this.#disposed || !this.#code || !this.#material?.files.some(f => f.key === key && f.body !== 'none')) throw new Error('File not in this lecture')
    return this.#code.file(key)
  }

  // ---------------------------------------------------------------- log fold (synchronous, O(event))

  /**
   * Fold one log event: remember board tool calls and queue their successful results.
   * @param event - a Topic log event, in order.
   * @returns whether the event changed the committed lecture.
   */
  fold(event: SessionEvent): boolean {
    if (event.type === 'turn/start') { this.#turnOpen = true; this.#turn = event.data.turn; this.#teaching = false }
    if (event.type === 'turn/end') {
      this.#turnOpen = false
      if (this.#teaching && this.#folded === this.#queue.length) this.#emit({ type: 'writing', active: false })
      this.#teaching = false
    }
    if (event.type === 'tool/call') {
      const { callId, name, arguments: args } = event.data
      if (name === BOARD_TOOLS.lecture || name === CODE_TOOL || LEGACY_BOARD_TOOLS.includes(name)) this.#calls.set(callId, { name, args })
      if (name === BOARD_TOOLS.inspect) this.#inspectTurn = event.data.turn
      if (name === BOARD_TOOLS.lecture || name === CODE_TOOL) this.#teaching = true
      return false
    }
    if (event.type !== 'tool/result') return false
    const callId = event.data.message.toolCallId
    const call = this.#calls.get(callId)
    if (call === undefined) return false
    this.#calls.delete(callId)
    const failed = event.data.message.isError === true
    if (call.name === BOARD_TOOLS.lecture || call.name === CODE_TOOL) {
      if (failed) {
        this.#executed.delete(callId)
        this.#dropLive(callId)
        return false
      }
      const code = call.name === CODE_TOOL
      const args = code ? {} : parseArgs(call.args)
      if (args === undefined) return false
      this.#queue.push({ kind: 'call', callId, turn: this.#turn, args, meta: event.data.meta, code })
      return true
    }
    // Only successful `blackboard_apply` batches changed the earlier board; its other tools only read it.
    if (failed || call.name !== 'blackboard_apply') return false
    this.#queue.push({ kind: 'legacy', call: { callId, args: parseArgs(call.args) ?? {} } })
    return true
  }

  /** New log events were folded while resident: fold them into the projection and tell followers. */
  committed(): void {
    void this.ready().catch((error: unknown) => { this.#host.warn(`lecture fold failed: ${String(error)}`) })
  }

  /**
   * Wait until every queued record is folded (loads the math provider on first use).
   * @returns when the projection matches the log.
   */
  ready(): Promise<void> {
    const run = async (): Promise<void> => {
      if (this.#options === null) {
        const math = await this.#host.math()
        // No Topic asset resolver yet. Refuse new image references but preserve placeholders in older replays.
        this.#options = { math, images: () => null }
        this.#projection = new LectureProjection({ math })
      }
      this.#drain()
    }
    const next = (this.#ready ?? Promise.resolve()).then(run)
    this.#ready = next.catch((_failed: unknown) => undefined)
    return next
  }

  #drain(): void {
    const projection = this.#projection
    if (projection === null) return
    let changed = false
    while (this.#folded < this.#queue.length) {
      const item = this.#queue[this.#folded]!
      this.#folded += 1
      if (item.kind === 'legacy') {
        projection.applyLegacy(item.call)
        this.#legacy.push(item.call)
        changed = true
        continue
      }
      const pinned = this.#executed.get(item.callId)
      this.#executed.delete(item.callId)
      const meta = checkMeta(item.meta) ?? pinned?.meta
      const args = item.code ? meta?.compiled : item.args
      if (!args) { this.#dropLive(item.callId); this.#host.warn('Missing compiled code lecture'); continue }
      // Send the source rows once, as arguments. The resolution need not duplicate the compiled pin.
      const { compiled: _compiled, ...resolution } = meta ?? {}
      const { outcome } = projection.apply({ callId: item.callId, args, meta: meta ? resolution : undefined })
      if (outcome.accepted === 0) { this.#dropLive(item.callId); continue }
      const committed: CommittedCall = { callId: item.callId, turn: item.turn, args: args as Record<string, unknown>, meta: outcome.meta }
      this.#committed.push(committed)
      this.#count(committed)
      this.#dropLive(item.callId, false)
      this.#emit({ type: 'commit', call: wireCall(committed) })
      changed = true
    }
    if (this.#backlog !== null) {
      const backlog = this.#backlog
      this.#backlog = null
      for (const work of backlog) work()
    }
    if (changed) this.#host.counted(this.counts())
    if (changed && !this.#writing()) this.#emit({ type: 'writing', active: false })
  }

  #count(call: CommittedCall): void {
    const beats = Array.isArray(call.args['beats']) ? call.args['beats'] as unknown[] : []
    for (let i = 0; i < call.meta.accepted; i += 1) this.#addNarration(beats[i])
  }

  #addNarration(beat: unknown): void {
    const say = record(beat)?.['say']
    if (typeof say !== 'string') return
    const text = spoken(say)
    if (text !== '') this.#narrations.set(text, (this.#narrations.get(text) ?? 0) + 1)
  }

  /** Scene and beat counts of the committed lecture. */
  counts(): LectureCounts {
    const scenes = this.#projection?.state.scenes ?? []
    return { scenes: scenes.length, beats: scenes.reduce((sum, scene) => sum + scene.beats.length, 0) }
  }

  // ---------------------------------------------------------------- tools

  /** State a new call starts from: the committed lecture plus calls executed but not yet logged. */
  #base(): LectureState {
    let state = this.#projection!.state
    for (const outcome of this.#executed.values()) if (outcome.accepted > 0) state = outcome.state
    return state
  }

  /**
   * Run one `board_lecture` call against the current lecture.
   * @param callId - the tool call id.
   * @param args - the model's arguments (validated beat by beat).
   * @returns the outcome; its meta is pinned in the tool result.
   */
  async execute(callId: string, args: unknown): Promise<CallOutcome> {
    await this.ready()
    if (this.#code) {
      const source = this.#code.source
      if (!source) throw new Error('The frozen code is unavailable. Open a new change lecture.')
      const result = this.#codeWork.then(async () => {
        if (this.#disposed) throw new Error('The Topic closed')
        const outcome = await acceptCodeCall(this.#base(), args, this.#options!, source)
        if (outcome.accepted > 0) this.#executed.set(callId, outcome)
        return outcome
      })
      this.#codeWork = result.then(() => undefined, () => undefined)
      return result
    }
    const outcome = acceptCall(this.#base(), args, this.#options!)
    if (outcome.accepted > 0) this.#executed.set(callId, outcome)
    return outcome
  }

  /** The committed lecture state for inspection (after pending folds). */
  async state(): Promise<LectureState> {
    await this.ready()
    return this.#base()
  }

  /** A durable export cannot include calls still waiting for their tool result. */
  async committedState(): Promise<LectureState> {
    await this.ready()
    return this.#projection!.state
  }

  /**
   * Take one image inspection from the budget of the current model turn (two per turn), so a model cannot loop on
   * screenshots. The turn is the one of the latest logged `board_inspect` call.
   * @returns whether this inspection may add images.
   */
  takeImageQuota(): boolean {
    if (this.#inspectTurn !== this.#quotaTurn) {
      this.#quotaTurn = this.#inspectTurn
      this.#imagesLeft = 2
    }
    if (this.#imagesLeft <= 0) return false
    this.#imagesLeft -= 1
    return true
  }

  #inspectTurn: number | undefined
  #quotaTurn: number | undefined
  #imagesLeft = 2

  /** Whether any follower (an open board) could render a capture. */
  get watched(): boolean {
    return [...this.#followers.values()].some(peer => peer !== this.#browserPeer)
  }

  /**
   * Ask an open board to render committed moments.
   * @param at - global lecture times in ms (at most four).
   * @param signal - gives up early.
   * @param timeoutMs - how long to wait for a reply.
   * @returns PNG frames as base64, or a failure text.
   */
  capture(at: readonly number[], signal: AbortSignal, size: { readonly width: number; readonly height: number } = { width: 1280, height: 720 }, timeoutMs = 10_000): Promise<{ frames: { at: number; png: string }[]; failure?: string }> {
    if (!this.watched) return Promise.resolve({ frames: [], failure: 'no board is open' })
    const job: CaptureJob = { jobId: crypto.randomUUID(), at: at.slice(0, 4), width: size.width, height: size.height }
    return new Promise((resolve) => {
      const finish = (reply: { frames: { at: number; png: string }[]; failure?: string }): void => {
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
        this.#captures.delete(job.jobId)
        resolve(reply)
      }
      const onAbort = (): void => { finish({ frames: [], failure: 'cancelled' }) }
      const timer = setTimeout(() => { finish({ frames: [], failure: 'the board did not answer in time' }) }, timeoutMs)
      signal.addEventListener('abort', onAbort, { once: true })
      this.#captures.set(job.jobId, finish)
      this.#emit({ type: 'capture', job })
    })
  }

  /**
   * Deliver a board's capture reply.
   * @returns whether a job was waiting for it.
   */
  captured(jobId: string, reply: { frames: { at: number; png: string }[]; failure?: string }): boolean {
    const finish = this.#captures.get(jobId)
    if (finish === undefined) return false
    finish(reply)
    return true
  }

  /** Whether `text` is the spoken narration of a committed or live beat (the only text the Host speaks). */
  says(text: string): boolean {
    const target = spoken(text)
    if (this.#narrations.has(target)) return true
    // Provisional text is authorized only until its own call is dropped or committed.
    return this.#activeCalls().some(call => call.sent.some(({ spec }) => typeof spec['say'] === 'string' && spoken(spec['say']) === target))
  }

  #activeCalls(): StreamingCall[] { return [...this.#pendingLive.values(), ...this.#streaming.values()] }
  #writing(): boolean { return (this.#turnOpen && this.#teaching) || this.#activeCalls().some(call => call.announced) }

  // ---------------------------------------------------------------- live tap

  /**
   * Feed one assistant-stream frame of this Topic's agent.
   * @param frame - start, chunk or end of a model attempt.
   */
  stream(frame: AssistantStreamFrame): void {
    if (this.#disposed) return
    if (frame.type === 'start') {
      this.#abandonAttempt()
      this.#attempt = frame.attemptId
      return
    }
    if (frame.attemptId !== this.#attempt) return
    if (frame.type === 'end') {
      // A committed message runs its tool calls next, and their results commit or drop the live beats. An attempt
      // without a message (failed, retried, cancelled) never runs them.
      const runs = frame.outcome.kind === 'committed' && frame.outcome.eventType === 'assistant/message'
      if (!runs) this.#abandonAttempt()
      else {
        for (const call of this.#streaming.values()) if (call.name === BOARD_TOOLS.lecture || call.name === CODE_TOOL) this.#pendingLive.set(call.callId, call)
        this.#streaming.clear()
      }
      this.#attempt = null
      return
    }
    const chunk = frame.chunk
    if (chunk.type !== 'tool-call-delta') return
    let call = this.#streaming.get(chunk.index)
    if (call === undefined) {
      call = { callId: chunk.id, name: chunk.name ?? '', scanner: new BeatStreamScanner(!!this.#code), header: {}, live: null, sent: [], held: false, announced: false }
      this.#streaming.set(chunk.index, call)
    } else if (chunk.name !== undefined && call.name === '') call.name = chunk.name
    if (call.name !== (this.#code ? CODE_TOOL : BOARD_TOOLS.lecture) || call.held) return
    const target = call
    const work = (): void => { this.#scan(target, chunk.argumentsDelta) }
    if (this.#options === null || this.#folded < this.#queue.length) {
      if (this.#backlog === null) {
        this.#backlog = []
        this.committed()
      }
      this.#backlog.push(work)
      return
    }
    work()
  }

  #scan(call: StreamingCall & { name: string }, delta: string): void {
    if (call.held || this.#disposed) return
    if (!call.announced && delta !== '') {
      // Followers hear once that a lecture is being written, on the call's first argument text.
      call.announced = true
      this.#teaching = true
      this.#emit({ type: 'writing', active: true })
    }
    for (const event of call.scanner.push(delta)) {
      if (call.held) return
      switch (event.type) {
        case 'scene':
        case 'part':
        case 'plan':
        case 'effects':
        case 'replaceFrom':
          if (call.live !== null) {
            // The header must precede the beats; a late header changes what was already played.
            this.#hold(call, `"${event.type}" came after the first beat`)
            return
          }
          call.header[event.type] = event.value
          if (this.#code && !call.preview && call.header.plan) {
            const part = record(call.header.part)
            if (part?.['kind'] === 'overview') {
              const parsed = overviewPreview.safeParse({ callId: call.callId, title: part['title'], before: part['before'], after: part['after'], plan: call.header.plan })
              if (parsed.success) {
                call.preview = parsed.data
                this.#emit({ type: 'preview', preview: parsed.data })
              }
            }
          }
          break
        case 'beat': {
          const kind = record(call.header.part)?.['kind']
          if (this.#code && (!kind || kind === 'overview' && !call.header.plan || kind === 'effect' && !call.header.effects)) {
            (call.deferred ??= []).push(event.value)
          } else this.#beat(call, event.value)
          break
        }
        case 'error': this.#hold(call, event.message); return
        case 'end': for (const beat of call.deferred ?? []) this.#beat(call, beat); break
      }
    }
  }

  #beat(call: StreamingCall, value: unknown): void {
    if (this.#code) {
      const { source } = this.#code
      if (!source) { this.#hold(call, 'The frozen code is unavailable'); return }
      const first = !call.live
      const live = call.live ??= new CodeCall(this.#base(), this.#options!, source)
      if (!(live instanceof CodeCall)) return
      this.#codeWork = this.#codeWork.then(async () => {
        if (this.#disposed || call.held) return
        if (first) {
          const rejected = await live.begin(call.header)
          if (rejected) { this.#hold(call, rejected.message); return }
        }
        if (!this.#disposed && !call.held) this.#publishBeat(call, await live.beat(value), first)
      }).catch((error: unknown) => { this.#hold(call, String(error)) })
      return
    }
    let first = false
    if (call.live === null) {
      const base = this.#base()
      call.live = new LiveCall(base, this.#options!)
      const rejected = call.live.begin(call.header.scene, call.header.replaceFrom)
      if (rejected !== null) { this.#hold(call, rejected.message); return }
      first = true
    }
    if (call.live instanceof LiveCall) this.#publishBeat(call, call.live.beat(value), first)
  }

  #publishBeat(call: StreamingCall, outcome: BeatOutcome, first: boolean): void {
    if (this.#disposed || call.held) return
    if (!outcome.ok) { this.#hold(call, `${outcome.path}: ${outcome.message}`); return }
    const state = outcome.state
    // A note-only amendment has no new clock interval. Commit will replace the provisional beat in place.
    if (call.sent.length && call.sent.length === call.live?.accepted.length) return
    const scene = state.scenes[state.scenes.length - 1]
    const startsScene = first && scene !== undefined && state.scenes.length > this.#base().scenes.length
    const replaceFrom = first && typeof call.header.replaceFrom === 'string' && !startsScene ? call.header.replaceFrom : undefined
    const beat: WireLiveBeat = {
      callId: call.callId,
      turn: this.#turn,
      ...(startsScene ? { scene: scene.spec as unknown as Record<string, unknown> } : {}),
      ...(replaceFrom === undefined ? {} : { replaceFrom }),
      spec: outcome.beat.spec as unknown as Record<string, unknown>,
      resolved: outcome.resolved as unknown as Record<string, unknown>,
    }
    call.sent.push(beat)
    this.#emit({ type: 'live', beat })
  }

  #hold(call: StreamingCall, reason: string): void {
    call.held = true
    if (call.sent.length > 0) this.#emit({ type: 'held', callId: call.callId, reason: reason.slice(0, 1000) })
  }

  /** Drop the live beats of one call (its result failed or the attempt ended without running it). */
  #dropLive(callId: string, announce = true): void {
    const pending = this.#pendingLive.get(callId)
    this.#pendingLive.delete(callId)
    if (pending !== undefined) {
      pending.held = true
      if (announce && (pending.sent.length > 0 || pending.preview)) this.#emit({ type: 'abort', callId })
    }
    for (const [index, call] of this.#streaming) {
      if (call.callId !== callId) continue
      call.held = true
      this.#streaming.delete(index)
      if (announce && (call.sent.length > 0 || call.preview)) this.#emit({ type: 'abort', callId })
    }
    if (announce && !this.#writing()) this.#emit({ type: 'writing', active: false })
  }

  #abandonAttempt(): void {
    let any = false
    for (const call of this.#streaming.values()) {
      call.held = true
      if (call.sent.length > 0 || call.preview) { this.#emit({ type: 'abort', callId: call.callId }); any = true }
    }
    this.#streaming.clear()
    if ((any || this.#attempt !== null) && !this.#writing()) this.#emit({ type: 'writing', active: false })
  }

  // ---------------------------------------------------------------- followers

  speaker(peer: string): Speaker {
    return this.#speaker === peer ? 'here' : this.#speaker === undefined ? 'available' : this.#speaker === this.#browserPeer ? 'browser' : 'elsewhere'
  }

  /** A screen is an independent reader, never an authority to open another page. */
  follows(peer: string): boolean { return peer !== this.#browserPeer && [...this.#followers.values()].includes(peer) }

  screen(state: ScreenState): void {
    this.#screen = state
    this.#emit({ type: 'screen', screen: state })
  }

  releaseVoice(peer: string): void { if (this.#speaker === peer) this.#transfer(undefined) }

  #transfer(peer: string | undefined): void {
    if (this.#speaker === peer) return
    this.#speaker = peer
    for (const [send, id] of this.#followers) send({ type: 'speaker', speaker: this.speaker(id) })
  }

  /** A connected board may ask for exclusive narration after an explicit Play or speaker action. */
  claimVoice(peer: string): boolean {
    if (![...this.#followers.values()].includes(peer)) return false
    this.#transfer(peer)
    return true
  }

  /**
   * Follow the lecture: a baseline, then deltas until `signal` aborts.
   * @param signal - stream lifetime.
   * @yields lecture frames.
   */
  async *follow(signal: AbortSignal, peer: string = crypto.randomUUID(), browser = false): AsyncGenerator<LectureFrame> {
    await this.ready()
    if (this.#code && !this.#material) {
      try {
        const material = await this.#code.load()
        if (material) this.#material ??= material
      } catch (error) { this.#host.warn(`Code material unavailable; replaying the board only: ${String(error)}`) }
    }
    if (signal.aborted || this.#disposed) return
    const queue: LectureFrame[] = []
    let wake: (() => void) | null = null
    const follower: Follower = (frame) => { queue.push(frame); wake?.() }
    if (browser) this.#browserPeer = peer
    else if (this.#speaker === undefined) this.#transfer(peer)
    this.#followers.set(follower, peer)
    const stop = (): void => {
      wake?.()
      if (this.#followers.delete(follower) && this.#speaker === peer && ![...this.#followers.values()].includes(peer)) this.#transfer(undefined)
      if (this.#browserPeer === peer) this.#browserPeer = undefined
      if (this.#followers.size === 0) this.audio.cancelPending()
    }
    signal.addEventListener('abort', stop, { once: true })
    try {
      const live = this.#activeCalls().flatMap(call => call.sent)
      const preview = this.#activeCalls().find(call => call.preview && !call.sent.length)?.preview
      yield { type: 'baseline', calls: this.#committed.map(wireCall), legacy: this.#legacy, live, writing: this.#writing(), speaker: this.speaker(peer), screen: this.#screen,
        ...(this.#material ? { material: this.#material } : {}), ...(preview ? { preview } : {}) }
      while (!signal.aborted && !this.#disposed) {
        if (queue.length === 0) await new Promise<void>((resolve) => { wake = resolve })
        wake = null
        while (queue.length > 0 && !signal.aborted) yield queue.shift()!
      }
    } finally {
      signal.removeEventListener('abort', stop)
      stop()
    }
  }

  #emit(frame: LectureFrame): void {
    for (const follower of this.#followers.keys()) follower(frame)
  }

  /** The Topic left residency or was deleted: end followers and pending captures. */
  dispose(): void {
    this.#disposed = true
    for (const finish of [...this.#captures.values()]) finish({ frames: [], failure: 'the Topic closed' })
    this.#speaker = undefined
    this.audio.dispose()
    for (const follower of this.#followers.keys()) follower({ type: 'writing', active: false })
    this.#followers.clear()
  }
}

/**
 * Narration as it is spoken: cue marks removed and whitespace collapsed.
 * @param say - a beat's `say`.
 * @returns the spoken text.
 */
export function spoken(say: string): string {
  return say.replace(/\[\[\s*[A-Za-z0-9_-]{1,32}\s*\]\]/gu, '')
    .replace(/\$([^$]+)\$/gu, (_, tex: string) => plainMath(tex).replace(/_/gu, ' '))
    .replace(/\s+/gu, ' ').trim()
}
