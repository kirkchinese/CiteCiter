/**
 * Lecture player (`@citeciter/lecture-engine/player`): the main-thread clock and state machine. It owns play, pause,
 * seek, step and rate; holds at `wait`/`check` beats (waiting-student) and at the end of a lecture still being written
 * (waiting-teacher); schedules optional narration audio per beat with cue-time alignment; and publishes low-frequency
 * snapshots (≤10 Hz) for UI. Rendering happens in the render host (worker or inline); no animation frames run here.
 * Paused or ended: no timers. Hidden narration needs only the next beat deadline.
 */
import type { BeatTiming, CheckSpec, Id } from '../protocol/types.ts'
import type { Motion } from '../engine/frame.ts'
import { type FeedCall, type FeedScene, type LiveBeat, LectureFeed } from './feed.ts'
import { retimeBeat } from '../engine/timeline.ts'
import { narrationTiming } from '../timing/narration.ts'
import type { RendererChannel } from '../worker/client.ts'
import type { FromHost, HostStats } from '../worker/protocol.ts'
import type { LegacyBoardCall } from '../legacy/v4.ts'

export type PlayerState = 'idle' | 'buffering' | 'playing' | 'paused' | 'waiting-student' | 'waiting-teacher' | 'ended'

export interface PlayerBeatInfo {
  readonly scene: number
  readonly sceneId: Id
  readonly beat: Id
  readonly index: number
  /** Narration without cue marks. */
  readonly text: string
  readonly cues: readonly { readonly name: string; readonly offset: number }[]
}

/** Narration prepared for one beat (TTS or a system voice). */
export interface PreparedNarration {
  readonly sayMs: number
  /** Cue times when known; missing cues scale proportionally from canonical timing. */
  readonly cues?: Readonly<Record<string, number>>
  readonly words?: readonly (readonly [number, number])[]
  readonly source?: 'tts' | 'system-voice'
  /** Start audio `offsetMs` into the narration at a playback rate. */
  start(offsetMs: number, rate: number): void
  stop(): void
}

/** Optional narration provider (the plugin's TTS bridge). Nothing is synthesized unless the player asks. */
export interface NarrationSource {
  /** False while narration is off: beats then play at their canonical timing without waiting for audio. */
  readonly active?: boolean
  /** Report late audio before continuing silently. */
  timedOut?(): void
  prepare(beat: PlayerBeatInfo, signal: AbortSignal): Promise<PreparedNarration | null>
}

export interface PlayerSnapshot {
  readonly state: PlayerState
  readonly renderFailure: string | null
  readonly t: number
  readonly duration: number
  readonly rate: number
  readonly motion: Motion
  /** The host is still writing this lecture (provisional beats or an open stream). */
  readonly live: boolean
  readonly scene: { readonly index: number; readonly id: Id; readonly title: string } | null
  readonly beat: { readonly index: number; readonly id: Id; readonly count: number; readonly chapter?: string } | null
  /** Current sentence of the narration and the spoken part of it (karaoke). */
  readonly caption: { readonly text: string; readonly spoken: number } | null
  readonly check: CheckSpec | null
  readonly ticks: readonly { readonly t: number; readonly id: Id; readonly chapter?: string; readonly scene: number }[]
  readonly scenes: readonly { readonly t: number; readonly title: string }[]
}

/** What "ask about this moment" quotes (the plugin formats and escapes it). */
export interface BoardMoment {
  readonly sceneTitle: string
  readonly beat: Id
  readonly t: number
  readonly narration: string
}

/** A position in one lecture, independent of any measured audio durations. */
export interface LecturePosition {
  readonly scene: Id
  readonly beat: Id
  readonly fraction: number
  /** The newest round the lecture had then, so a reopened board can tell that another one was written since. */
  readonly round?: number
  /** Only same-player reconnects retain user intent. A bookmark saved on close has none. */
  readonly resume?: 'play' | 'follow' | 'question'
}

export interface PlayerOptions {
  readonly narration?: NarrationSource
  /** Absolute clock (ms), comparable with the worker's (performance.timeOrigin + now). */
  readonly now?: () => number
  readonly setTimer?: (fn: () => void, ms: number) => unknown
  readonly clearTimer?: (handle: unknown) => void
  /** Snapshot interval while playing, ms (default 100 = 10 Hz). */
  readonly tickMs?: number
  /** Max wait for late narration before playing a beat silently (default 3 s). */
  readonly bufferMs?: number
}

interface Timeline {
  readonly scenes: readonly FeedScene[]
  readonly sceneStart: readonly number[]
  /** Global beats in order. */
  readonly beats: readonly { readonly scene: number; readonly local: number; readonly start: number; readonly timing: BeatTiming; readonly then: FeedScene['beats'][number]['spec']['then']; readonly info: PlayerBeatInfo; readonly chapter?: string; readonly provisional: boolean }[]
  /** Where each answer of the teacher begins; one entry while the student asked once. */
  readonly rounds: readonly { readonly round: number; readonly start: number }[]
  readonly duration: number
}

/** Most narration audio kept prepared, by spoken duration (R5: six minutes). */
const MAX_PREPARED_MS = 6 * 60_000

const HOLD = (then: unknown): boolean => then === 'wait' || (typeof then === 'object' && then !== null)

/** Narration cache key: the beat and its exact text, so a rewritten beat with a reused id is spoken anew. */
const narrationKey = (info: PlayerBeatInfo): string => `${info.sceneId}/${info.beat}/${info.text}`

export class LecturePlayer {
  #feed = new LectureFeed()
  #legacy: readonly LegacyBoardCall[] = []
  #channel: RendererChannel | null = null
  #unlisten: (() => void) | null = null
  readonly #opts: Required<Omit<PlayerOptions, 'narration'>> & { readonly narration?: NarrationSource }
  #state: PlayerState = 'idle'
  #renderFailure: string | null = null
  #t0 = 0
  #at = 0
  #rate = 1
  #motion: Motion = 'full'
  #visible = true
  #resumeOnShow = false
  #streaming = false
  /** Only natural playback at the tail follows a later append. A seek or manual pause opts out. */
  #followTail = false
  /** The newest round this player has dealt with. */
  #round = -1
  #passedHold = -1
  #timeline: Timeline | null = null
  /** Per scene, whether the render host draws something at its first moment (FromHost "scenes"). */
  #drawnAtStart: readonly boolean[] = []
  readonly #overrides = new Map<string, BeatTiming>()
  /** Narration text each override was measured on. */
  readonly #overrideText = new Map<string, string>()
  readonly #prepared = new Map<string, Promise<PreparedNarration | null> | PreparedNarration | null>()
  #abort: AbortController | null = null
  #speaking: PreparedNarration | null = null
  #event: unknown = null
  #tick: unknown = null
  /** Late-narration wait while buffering: its timer and the resolver that ends the wait early. */
  #buffer: { readonly timer: unknown; readonly resolve: (value: null) => void } | null = null
  /** Bumped whenever a beat is entered, so a finished narration wait knows whether it still owns the clock. */
  #generation = 0
  #disposed = false
  #listeners = new Set<() => void>()
  #snapshot: PlayerSnapshot | null = null
  #currentBeat = -1
  #pendingStats = new Map<number, (stats: HostStats) => void>()
  #statsId = 0

  constructor(options: PlayerOptions = {}) {
    this.#opts = {
      now: options.now ?? (() => performance.timeOrigin + performance.now()),
      setTimer: options.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
      clearTimer: options.clearTimer ?? (h => clearTimeout(h as ReturnType<typeof setTimeout>)),
      tickMs: options.tickMs ?? 100,
      bufferMs: options.bufferMs ?? 3000,
      ...(options.narration === undefined ? {} : { narration: options.narration }),
    }
  }

  // ---------------------------------------------------------------- wiring

  /** Connect a renderer channel; the current lecture and clock are sent to it. */
  attach(channel: RendererChannel): void {
    this.#unlisten?.()
    this.#channel = channel
    // A new render host reports from nothing: it says only what is drawn.
    this.#drawnAtStart = []
    this.#timeline = null
    this.#unlisten = channel.listen(m => this.#onHost(m))
    this.#sendLecture()
    this.#sendClock()
  }

  #onHost(message: FromHost): void {
    if (message.type === 'error') {
      this.#renderFailure = message.message.slice(0, 500)
      this.pause()
      this.#emit()
    }
    if (message.type === 'stats') { this.#pendingStats.get(message.id)?.(message.stats); this.#pendingStats.delete(message.id) }
    if (message.type === 'scenes') {
      this.#drawnAtStart = message.drawnAtStart
      this.#timeline = null
      this.#emit()
    }
  }

  /** Acknowledge a renderer error without restarting playback. */
  dismissRenderFailure(): void { this.#renderFailure = null; this.#emit() }

  /** Ask the render host for frame statistics. */
  stats(): Promise<HostStats | null> {
    if (this.#channel === null) return Promise.resolve(null)
    const id = (this.#statsId += 1)
    return new Promise(resolve => { this.#pendingStats.set(id, resolve); this.#channel!.send({ type: 'stats', id }) })
  }

  #sendLecture(): void {
    const ch = this.#channel
    if (ch === null) return
    ch.send({ type: 'calls', calls: this.#calls.map(c => ({ callId: c.callId, args: c.args, meta: c.meta })), legacy: this.#legacy })
    // A renderer attached mid-lecture also needs the beats still being written and the stage state.
    for (const beat of this.#liveBeats) ch.send({ type: 'live', beat })
    for (const [key, timing] of this.#overrides) ch.send({ type: 'timing', scene: Number(key.split('/')[0]), beat: key.split('/')[1]!, timing })
    ch.send({ type: 'motion', motion: this.#motion })
    ch.send({ type: 'visible', visible: this.#visible })
  }

  #calls: FeedCall[] = []
  /** Provisional beats of calls not yet committed or aborted, in arrival order. */
  #liveBeats: LiveBeat[] = []

  /** Reset to the start, paused. Only a reconnect to this lecture may reuse its completed, billed audio. */
  load(calls: readonly FeedCall[], legacy: readonly LegacyBoardCall[] = [], options: { reconnect?: boolean } = {}): void {
    this.#stopAudio()
    this.#calls = [...calls]
    this.#liveBeats = []
    this.#legacy = legacy
    let feed = new LectureFeed()
    for (const call of calls) feed = feed.commit(call)
    const legacyScene: FeedScene = {
      id: 's1', title: 'Board (earlier version)', spec: { title: 'Board (earlier version)' }, legacy: true,
      beats: legacy.map((_, i) => ({ id: `b${i + 1}`, spec: { id: `b${i + 1}` }, resolved: { id: `b${i + 1}`, ms: 1500, sayMs: 0, cues: {}, actions: [], boxes: {} }, narration: { text: '', cues: [], sentences: [] }, provisional: false })),
    }
    this.#feed = legacy.length > 0 ? new LectureFeed([legacyScene, ...feed.committed.map((s, i) => ({ ...s, id: `s${i + 2}` }))]) : feed
    this.#overrides.clear()
    this.#overrideText.clear()
    this.#cancelPending()
    if (options.reconnect) {
      for (const [key, value] of this.#prepared) if (value === null) this.#prepared.delete(key)
    } else this.#prepared.clear()
    this.#timeline = null
    this.#t0 = 0
    this.#resumeOnShow = false
    this.#streaming = false
    this.#followTail = false
    this.#clearTimers()
    this.#passedHold = -1
    this.#state = this.timeline().beats.length > 0 ? 'paused' : 'idle'
    this.#round = this.timeline().rounds.at(-1)?.round ?? -1
    this.#sendLecture()
    this.#sendClock()
    this.#emit()
  }

  /** A call committed (its provisional beats become permanent). */
  commit(call: FeedCall): void {
    this.#calls.push(call)
    this.#liveBeats = this.#liveBeats.filter(beat => beat.callId !== call.callId)
    this.#feed = this.#feed.commit(call)
    this.#timeline = null
    this.#channel?.send({ type: 'commit', call: { callId: call.callId, args: call.args, meta: call.meta } })
    if (!this.#startRound()) this.#resumeIfWaiting()
  }

  /** A provisional beat from the live stream. `settled`: it belongs to a lecture being loaded, {@link open} decides what plays. */
  live(beat: LiveBeat, settled = false): void {
    this.#streaming = true
    this.#liveBeats.push(beat)
    this.#feed = this.#feed.live(beat)
    this.#timeline = null
    this.#channel?.send({ type: 'live', beat })
    if (settled) {
      if (this.#state === 'idle') this.#state = 'paused'
      this.#round = this.timeline().rounds.at(-1)?.round ?? -1
      this.#sendClock()
      this.#emit()
    } else if (!this.#startRound()) this.#resumeIfWaiting()
  }

  /**
   * The student asked again and the first beat of the answer arrived: play it from there, wherever the earlier part was
   * left. A lecture that is playing goes on and reaches the new round by itself.
   * @returns whether the clock moved.
   */
  #startRound(): boolean {
    const newest = this.timeline().rounds.at(-1)
    if (newest === undefined || newest.round <= this.#round) return false
    this.#round = newest.round
    if (this.#state === 'playing' || this.#state === 'buffering') return false
    if (this.#state === 'idle') this.#state = 'paused'
    this.seek(newest.start)
    // Silent autoplay waits until the stage becomes visible.
    this.play()
    return true
  }

  /** The stream for a call was abandoned: drop its provisional beats and return to the last committed beat. */
  abort(callId: string): void {
    // Read the clock before the lecture shrinks: now() clamps to the new, shorter duration.
    const raw = this.#state === 'playing' ? this.#t0 + (this.#opts.now() - this.#at) * this.#rate : this.#t0
    const following = this.#state === 'playing' || this.#state === 'buffering' || this.#state === 'waiting-teacher'
    this.#liveBeats = this.#liveBeats.filter(beat => beat.callId !== callId)
    this.#feed = this.#feed.abort(callId)
    this.#timeline = null
    this.#channel?.send({ type: 'abort', callId })
    const tl = this.timeline()
    // The corrected call starts its round again.
    this.#round = Math.min(this.#round, tl.rounds.at(-1)?.round ?? -1)
    if (raw > tl.duration - 0.5) {
      this.pause()
      if (tl.beats.length === 0) this.#state = 'idle'
      this.seek(tl.duration)
      if (following && this.#streaming && tl.beats.length > 0) {
        this.#followTail = true
        this.#state = 'waiting-teacher'
        this.#sendClock()
      }
    }
    this.#emit()
  }

  /** One model turn can write several calls separated by long reasoning gaps. */
  streamStarted(): void {
    this.#streaming = true
    if (this.#followTail && this.#state === 'ended') this.#state = 'waiting-teacher'
    this.#emit()
  }

  /** The model stopped writing (stream closed); waiting-teacher becomes ended at the end. */
  streamEnded(): void {
    this.#streaming = false
    if (this.#state === 'waiting-teacher') this.#state = 'ended'
    this.#emit()
  }

  // ---------------------------------------------------------------- timeline

  timeline(): Timeline {
    if (this.#timeline !== null) return this.#timeline
    const scenes = this.#feed.scenes.map((scene, s) => this.#drawnAtStart[s] === true ? { ...scene, drawnAtStart: true } : scene)
    const sceneStart: number[] = []
    const beats: Timeline['beats'][number][] = []
    const rounds: Timeline['rounds'][number][] = []
    let t = 0
    scenes.forEach((scene, s) => {
      sceneStart.push(t)
      const models = this.#feed.beatModels(s)
      models.forEach((b, i) => {
        const key = `${s}/${b.id}`
        // Audio timing applies only to the text it was measured on; a rewritten beat with the same id falls back.
        const override = this.#overrideText.get(key) === b.narration.text ? this.#overrides.get(key) : undefined
        const timing = override ?? { beat: b.id, source: 'canonical' as const, sayMs: b.resolved.sayMs, cues: b.resolved.cues, actions: b.resolved.actions, ms: b.resolved.ms }
        const round = scene.beats[i]?.round ?? 0
        if (round > (rounds.at(-1)?.round ?? -1)) rounds.push({ round, start: t })
        beats.push({ scene: s, local: i, start: t, timing, then: b.then, info: { scene: s, sceneId: scene.id, beat: b.id, index: i, text: b.narration.text, cues: b.narration.cues }, ...(b.chapter === undefined ? {} : { chapter: b.chapter }), provisional: scene.beats[i]?.provisional === true })
        t += timing.ms
      })
    })
    this.#timeline = { scenes, sceneStart, beats, rounds, duration: t }
    return this.#timeline
  }

  /**
   * Beat the UI shows at t. Held at a beat's end (a check or wait, the end of what is written, the end of the lecture)
   * the finished beat stays on screen, although the next beat starts at the same instant.
   */
  #shownBeat(t: number): number {
    const atEnd = this.#state === 'waiting-student' || this.#state === 'waiting-teacher' || this.#state === 'ended'
    return atEnd && t > 0.5 ? this.beatAt(t - 1) : this.beatAt(t)
  }

  /** Index of the beat playing at global time t. */
  beatAt(t: number): number {
    const beats = this.timeline().beats
    let found = -1
    for (let i = 0; i < beats.length; i += 1) { if (beats[i]!.start <= t + 1e-6) found = i; else break }
    return found
  }

  // ---------------------------------------------------------------- clock

  now(): number {
    const tl = this.timeline()
    if (this.#state !== 'playing') return Math.min(this.#t0, tl.duration)
    return Math.min(this.#until(), this.#t0 + (this.#opts.now() - this.#at) * this.#rate)
  }

  /** Next time playback must stop: a hold beat end (not yet continued) or the end of what is available. */
  #until(): number {
    const tl = this.timeline()
    for (const b of tl.beats) {
      const end = b.start + b.timing.ms
      if (end > this.#t0 + 0.5 && HOLD(b.then) && end > this.#passedHold + 0.5) return end
    }
    return tl.duration
  }

  #sendClock(): void {
    const t = this.#state === 'playing' ? this.#t0 : this.now()
    // Held at a beat's end (a question, the end of what is written, the end), the board shows that beat's last frame;
    // the next beat starts at the same instant and its instant actions would otherwise reveal the answer.
    const held = this.#state === 'waiting-student' || this.#state === 'waiting-teacher' || this.#state === 'ended'
    this.#channel?.send({ type: 'clock', t: held && t > 1 ? t - 1 : t, at: this.#at, rate: this.#rate, playing: this.#state === 'playing' && this.#visible, until: this.#until() })
  }

  /** Stop every timer: the beat event, the snapshot tick and a late-narration wait. */
  #clearTimers(): void {
    this.#clearClock()
    this.#clearBuffer()
  }

  /** Stop the beat event and the snapshot tick; a late-narration wait keeps running (it ends a buffering state). */
  #clearClock(): void {
    if (this.#event !== null) { this.#opts.clearTimer(this.#event); this.#event = null }
    if (this.#tick !== null) { this.#opts.clearTimer(this.#tick); this.#tick = null }
  }

  /** End a late-narration wait: its timer stops and the waiting beat gives up (it then sees who owns the clock). */
  #clearBuffer(): void {
    const buffer = this.#buffer
    if (buffer === null) return
    this.#buffer = null
    this.#opts.clearTimer(buffer.timer)
    buffer.resolve(null)
  }

  #armTimers(): void {
    this.#clearClock()
    if (this.#state !== 'playing' || this.#disposed) return
    const t = this.now()
    const tl = this.timeline()
    const until = this.#until()
    const nextBeat = tl.beats[this.beatAt(t) + 1]
    const target = Math.min(until, nextBeat?.start ?? Infinity)
    const wait = Math.max(0, (target - t) / this.#rate)
    this.#event = this.#opts.setTimer(() => { this.#event = null; this.#onEvent() }, wait)
    const tick = () => { this.#tick = this.#opts.setTimer(() => { this.#emit(); if (this.#state === 'playing') tick() }, this.#opts.tickMs) }
    if (this.#visible) tick()
  }

  #onEvent(): void {
    if (this.#state !== 'playing') return
    const t = this.now()
    const until = this.#until()
    if (t >= until - 0.5) {
      this.#t0 = until
      this.#stopAudio()
      const tl = this.timeline()
      const beat = tl.beats.find(b => Math.abs(b.start + b.timing.ms - until) < 1)
      if (beat !== undefined && HOLD(beat.then) && until < tl.duration + 0.5 && until > this.#passedHold + 0.5) this.#state = 'waiting-student'
      else this.#state = this.#streaming || this.#feed.hasLive ? 'waiting-teacher' : 'ended'
      this.#followTail = this.#state !== 'waiting-student'
      this.#sendClock()
      this.#clearTimers()
      this.#emit()
      return
    }
    this.#enterBeat(this.beatAt(t))
    this.#armTimers()
    this.#emit()
  }

  #enterBeat(index: number): void {
    if (index === this.#currentBeat || this.#disposed) return
    this.#currentBeat = index
    this.#generation += 1
    const tl = this.timeline()
    const beat = tl.beats[index]
    if (beat === undefined) return
    const next = tl.beats[index + 1]
    void this.#narrate(index, this.now() - beat.start)
    if (next !== undefined && !HOLD(beat.then)) void this.#prepare(next.info)
  }

  // ---------------------------------------------------------------- narration

  #prepare(info: PlayerBeatInfo): Promise<PreparedNarration | null> {
    const source = this.#opts.narration
    const key = narrationKey(info)
    const existing = this.#prepared.get(key)
    if (existing !== undefined) return Promise.resolve(existing)
    if (source === undefined || source.active === false || this.#disposed || !info.text.trim()) return Promise.resolve(null)
    this.#abort ??= new AbortController()
    const signal = this.#abort.signal
    const promise = source.prepare(info, signal).then(result => {
      // A request cancelled by pause or seek is dropped, so the beat is prepared again when it is reached.
      if (signal.aborted) { result?.stop(); return null }
      this.#prepared.set(key, result)
      if (result !== null) this.#trimPrepared()
      return result
    }, (_failed: unknown) => {
      if (!signal.aborted) this.#prepared.set(key, null)
      return null
    })
    this.#prepared.set(key, promise)
    return promise
  }

  /**
   * Keep at most six minutes of prepared narration (R5), dropping the least recently used beats first but never the
   * current or the next one. A dropped beat is prepared again if the student goes back to it.
   */
  #trimPrepared(): void {
    const beats = this.timeline().beats
    const keep = new Set<string>()
    for (const index of [this.#currentBeat, this.#currentBeat + 1]) {
      const beat = beats[index]
      if (beat !== undefined) keep.add(narrationKey(beat.info))
    }
    let total = 0
    for (const value of this.#prepared.values()) if (value !== null && !(value instanceof Promise)) total += value.sayMs
    for (const [key, value] of this.#prepared) {
      if (total <= MAX_PREPARED_MS) break
      if (keep.has(key) || value === null || value instanceof Promise) continue
      value.stop()
      this.#prepared.delete(key)
      total -= value.sayMs
    }
  }

  /** Cancel narration requests still in flight (pause, seek, stop): beats nobody hears are never synthesized. */
  #cancelPending(): void {
    if (this.#abort === null) return
    let pending = false
    for (const [key, value] of this.#prepared) if (value instanceof Promise) { this.#prepared.delete(key); pending = true }
    if (!pending) return
    this.#abort.abort()
    this.#abort = null
  }

  async #narrate(index: number, offset: number): Promise<void> {
    if (this.#opts.narration === undefined || this.#opts.narration.active === false) return
    const tl = this.timeline()
    const beat = tl.beats[index]
    if (beat === undefined || !beat.info.text.trim()) return
    const key = narrationKey(beat.info)
    let prepared = this.#prepared.get(key)
    if (prepared === undefined || prepared instanceof Promise) {
      const pending = prepared instanceof Promise ? prepared : this.#prepare(beat.info)
      // Hold the clock while late audio arrives, at most bufferMs; then play the beat silently.
      const resumeAt = this.now()
      this.#state = 'buffering'
      this.#t0 = resumeAt
      this.#sendClock()
      this.#emit()
      const generation = this.#generation
      this.#clearBuffer()
      const timeout = new Promise<null>(resolve => {
        const timer = this.#opts.setTimer(() => {
          if (this.#buffer?.timer === timer) this.#buffer = null
          this.#opts.narration?.timedOut?.()
          resolve(null)
        }, this.#opts.bufferMs)
        this.#buffer = { timer, resolve }
      })
      prepared = await Promise.race([pending, timeout])
      // A pause, seek, newer beat or dispose during the wait owns the clock now.
      if (this.#state !== 'buffering' || generation !== this.#generation) return
      this.#clearBuffer()
      this.#state = 'playing'
      this.#at = this.#opts.now()
      if (prepared === null) this.#prepared.set(key, null)
    }
    if (prepared === null || prepared === undefined) { this.#sendClock(); this.#armTimers(); this.#emit(); return }
    // Most recently heard last, so trimming drops the beats heard longest ago.
    this.#prepared.delete(key)
    this.#prepared.set(key, prepared)
    const overrideKey = `${beat.info.scene}/${beat.info.beat}`
    if (this.#overrideText.get(overrideKey) !== beat.info.text) {
      const models = this.#feed.beatModels(beat.scene)
      const model = models[beat.local]!
      const canonicalWords = narrationTiming(model.narration).words
      const timing = retimeBeat(model, prepared.sayMs, prepared.cues ?? {}, prepared.source ?? 'tts', prepared.words ?? canonicalWords.map(([o, ms]) => [o, Math.round(ms * prepared!.sayMs / Math.max(1, model.resolved.sayMs))] as const))
      this.#overrides.set(overrideKey, timing)
      this.#overrideText.set(overrideKey, beat.info.text)
      this.#timeline = null
      this.#channel?.send({ type: 'timing', scene: beat.scene, beat: beat.info.beat, timing })
    }
    if (this.#disposed || this.#state !== 'playing') return
    this.#speaking?.stop()
    this.#speaking = prepared
    if (offset < prepared.sayMs) prepared.start(Math.max(0, offset), this.#rate)
    this.#sendClock()
    this.#armTimers()
    this.#emit()
  }

  #stopAudio(): void {
    this.#speaking?.stop()
    this.#speaking = null
  }

  /** Change narration in place: keep provisional input, student holds and user pauses. Start speaking at this beat. */
  narrationChanged(): void {
    if (this.#disposed) return
    const playing = this.#state === 'playing' || this.#state === 'buffering'
    const t = this.now()
    const index = this.#shownBeat(t)
    const beat = this.timeline().beats[index]
    const fraction = beat === undefined ? 0 : (t - beat.start) / Math.max(1, beat.timing.ms)
    this.#generation += 1
    this.#stopAudio()
    this.#clearTimers()
    this.#cancelPending()
    for (const [key, prepared] of this.#prepared) if (prepared === null) this.#prepared.delete(key)
    for (const key of this.#overrides.keys()) {
      const [scene, id] = key.split('/')
      this.#channel?.send({ type: 'timing', scene: Number(scene), beat: id!, timing: null })
    }
    this.#overrides.clear()
    this.#overrideText.clear()
    this.#timeline = null
    const current = this.timeline().beats[index]
    const speaking = this.#opts.narration?.active === true
    this.#t0 = current === undefined ? 0 : current.start + (playing && speaking ? 0 : current.timing.ms * fraction)
    this.#passedHold = -1
    if (playing || (this.#resumeOnShow && speaking)) {
      this.#state = 'paused'
      this.play()
    } else { this.#sendClock(); this.#emit() }
  }

  // ---------------------------------------------------------------- transport

  play(): void {
    if (this.#disposed || this.timeline().beats.length === 0) return
    this.#followTail = false
    // At the end, play again what the student asked last. Beats appended behind a clock that stands still are not the end.
    if (this.#state !== 'waiting-student' && this.now() >= this.timeline().duration - 0.5 && !this.#streaming) {
      this.#t0 = this.timeline().rounds.at(-1)?.start ?? 0
      this.#passedHold = -1
    }
    if (this.#state === 'waiting-student') {
      this.#passedHold = this.#t0
      if (this.#t0 >= this.timeline().duration) {
        this.#followTail = true
        this.#state = this.#streaming || this.#feed.hasLive ? 'waiting-teacher' : 'ended'
        this.#sendClock()
        this.#emit()
        return
      }
    }
    this.#resumeOnShow = !this.#visible && this.#opts.narration?.active !== true
    if (this.#resumeOnShow) { this.#state = 'paused'; this.#emit(); return }
    this.#state = 'playing'
    this.#at = this.#opts.now()
    this.#currentBeat = -1
    this.#sendClock()
    this.#enterBeat(this.beatAt(this.#t0))
    this.#armTimers()
    this.#emit()
  }

  pause(): void {
    this.#resumeOnShow = false
    this.#followTail = false
    if (this.#state !== 'playing' && this.#state !== 'buffering' && this.#state !== 'waiting-teacher') return
    this.#t0 = this.now()
    this.#state = 'paused'
    this.#stopAudio()
    this.#cancelPending()
    this.#clearTimers()
    this.#sendClock()
    this.#emit()
  }

  toggle(): void {
    if (this.#state === 'playing' || this.#state === 'buffering') this.pause()
    else this.play()
  }

  /** Continue after a wait or check. */
  continue(): void {
    if (this.#state === 'waiting-student') this.play()
  }

  /** Seek to a global time; playback state is kept (a scrub should pause first). */
  seek(t: number): void {
    this.#followTail = false
    const tl = this.timeline()
    const wasPlaying = this.#state === 'playing' || this.#state === 'buffering'
    this.#t0 = Math.max(0, Math.min(tl.duration, t))
    this.#at = this.#opts.now()
    this.#passedHold = -1
    for (const b of tl.beats) { const end = b.start + b.timing.ms; if (end <= this.#t0 + 0.5) this.#passedHold = end }
    this.#stopAudio()
    this.#cancelPending()
    this.#clearBuffer()
    this.#currentBeat = -1
    if (!wasPlaying && this.#state !== 'idle') this.#state = this.#t0 >= tl.duration - 0.5 && !this.#streaming ? 'ended' : 'paused'
    this.#sendClock()
    if (wasPlaying) { this.#state = 'playing'; this.#enterBeat(this.beatAt(this.#t0)); this.#armTimers() }
    this.#emit()
  }

  /** Jump to the start of a beat (global index). */
  seekBeat(index: number): void {
    const beat = this.timeline().beats[Math.max(0, index)]
    if (beat !== undefined) this.seek(beat.start)
  }

  /** Remember a beat rather than a global time: prior speech timings can differ after a reopen. */
  position(reconnecting = false): LecturePosition | undefined {
    const t = this.now()
    const beat = this.timeline().beats[this.#shownBeat(t)]
    if (beat === undefined) return undefined
    const resume = this.#resumeOnShow || this.#state === 'playing' || this.#state === 'buffering' ? 'play'
      : this.#followTail ? 'follow' : this.#state === 'waiting-student' ? 'question' : undefined
    return { scene: beat.info.sceneId, beat: beat.info.beat, fraction: (t - beat.start) / Math.max(1, beat.timing.ms),
      ...(this.#round >= 0 ? { round: this.#round } : {}), ...(reconnecting && resume ? { resume } : {}) }
  }

  /**
   * Show a lecture just loaded: where the student left it, or at the newest round when one was written since.
   * @param position - where this board was left, if it was open before.
   * @param writing - the teacher is writing the newest round now, so it plays by itself.
   */
  open(position: LecturePosition | undefined, writing: boolean): void {
    const newest = this.timeline().rounds.at(-1)
    const seen = position !== undefined && (newest === undefined || (position.round ?? newest.round) >= newest.round)
    // Playback a lost connection interrupted goes on, as it does while connected.
    if (position !== undefined && (seen || position.resume === 'play')) { this.restore(position); return }
    if (newest === undefined) return
    this.seek(newest.start)
    if (writing) this.play()
  }

  /** Restore a closed board paused, or restore live intent after a reconnect. */
  restore(position: LecturePosition): void {
    this.pause()
    const tl = this.timeline()
    const beat = tl.beats.find(b => b.info.sceneId === position.scene && b.info.beat === position.beat)
    if (!beat) { this.seek(tl.rounds.at(-1)?.start ?? 0); return }
    const end = beat.start + beat.timing.ms
    const at = Math.min(end - (HOLD(beat.then) && !position.resume ? 1 : 0), beat.start + beat.timing.ms * position.fraction)
    this.seek(at)
    if (position.resume === 'question' && HOLD(beat.then)) {
      this.#state = 'waiting-student'
      this.#t0 = end
    } else if (position.resume === 'follow' && at >= tl.duration) {
      this.#followTail = true
      this.#state = this.#streaming || this.#feed.hasLive ? 'waiting-teacher' : 'ended'
    } else if (position.resume === 'play' || position.resume === 'follow') { this.play(); return }
    else return
    this.#sendClock()
    this.#emit()
  }

  next(): void {
    const i = this.#shownBeat(this.now())
    const tl = this.timeline()
    if (i + 1 < tl.beats.length) this.seekBeat(i + 1)
    else this.seek(tl.duration)
  }

  previous(): void {
    const t = this.now()
    const i = this.#shownBeat(t)
    const beat = this.timeline().beats[i]
    if (beat !== undefined && t - beat.start > 1200) this.seekBeat(i)
    else this.seekBeat(i - 1)
  }

  setRate(rate: number): void {
    const t = this.now()
    this.#rate = Math.max(0.5, Math.min(2, rate))
    this.#t0 = t
    this.#at = this.#opts.now()
    if (this.#speaking !== null) { const beat = this.timeline().beats[this.beatAt(t)]; this.#speaking.stop(); if (beat !== undefined) this.#speaking.start(t - beat.start, this.#rate) }
    this.#sendClock()
    this.#armTimers()
    this.#emit()
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    this.#channel?.send({ type: 'motion', motion })
    this.#emit()
  }

  /** Never draw while hidden. Only a silent, automatically paused lecture resumes when shown again. */
  setVisible(visible: boolean): void {
    if (this.#visible === visible) return
    this.#visible = visible
    this.#channel?.send({ type: 'visible', visible })
    if (!visible && this.#opts.narration?.active !== true && (this.#state === 'playing' || this.#state === 'buffering')) {
      this.pause()
      this.#resumeOnShow = true
      return
    }
    if (visible && this.#resumeOnShow) { this.play(); return }
    this.#sendClock()
    if (this.#state === 'playing') this.#armTimers()
    this.#emit()
  }

  /** Release audio, timers and the renderer subscription. A disposed player never starts audio or timers again. */
  dispose(): void {
    this.#disposed = true
    this.#generation += 1
    if (this.#state === 'playing' || this.#state === 'buffering') this.#state = 'paused'
    this.#stopAudio()
    this.#abort?.abort()
    this.#prepared.clear()
    this.#clearTimers()
    this.#unlisten?.()
    this.#unlisten = null
    this.#channel = null
    this.#listeners.clear()
  }

  // ---------------------------------------------------------------- snapshots

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  #emit(): void {
    this.#snapshot = null
    for (const l of this.#listeners) l()
  }

  #resumeIfWaiting(): void {
    if (this.#followTail && (this.#state === 'waiting-teacher' || this.#state === 'ended') && this.#t0 < this.timeline().duration && !this.#disposed) {
      // The teacher wrote the next beat: enter it (narration, prefetch) as if playback had reached it normally.
      this.#state = 'waiting-teacher'
      this.play()
      return
    }
    if (this.#state === 'ended' && this.#t0 < this.timeline().duration - 0.5) this.#state = 'paused'
    this.#sendClock()
    this.#emit()
  }

  getSnapshot(): PlayerSnapshot {
    // Stable between notifications (useSyncExternalStore requires it); the playing tick refreshes it at ≤10 Hz.
    if (this.#snapshot !== null) return this.#snapshot
    const tl = this.timeline()
    const t = this.now()
    const i = this.#shownBeat(t)
    const beat = tl.beats[i]
    const scene = beat === undefined ? (tl.scenes.length > 0 ? 0 : -1) : beat.scene
    let caption: PlayerSnapshot['caption'] = null
    if (beat !== undefined) {
      const models = this.#feed.beatModels(beat.scene)
      const model = models[beat.local]
      if (model !== undefined && model.narration.text !== '') {
        const local = t - beat.start
        const words = beat.timing.words ?? narrationTiming(model.narration).words
        let offset = 0
        for (const [o, ms] of words) if (ms <= local) offset = o
        if (local >= beat.timing.sayMs) offset = model.narration.text.length
        const sentence = model.narration.sentences.find(([s, e]) => offset >= s && offset < e) ?? model.narration.sentences[model.narration.sentences.length - 1]
        if (sentence !== undefined) caption = { text: model.narration.text.slice(sentence[0], sentence[1]).trim(), spoken: Math.max(0, Math.min(1, (offset - sentence[0]) / Math.max(1, sentence[1] - sentence[0]))) }
      }
    }
    // The check of the beat the player holds at: it ends exactly at t0 (the next beat may start there with its own).
    const held = this.#state === 'waiting-student' ? tl.beats.find(b => Math.abs(b.start + b.timing.ms - this.#t0) < 1 && HOLD(b.then)) : undefined
    const check = held !== undefined && typeof held.then === 'object' ? (held.then as { check: CheckSpec }).check : null
    const snap: PlayerSnapshot = {
      state: this.#state,
      renderFailure: this.#renderFailure,
      t,
      duration: tl.duration,
      rate: this.#rate,
      motion: this.#motion,
      live: this.#streaming || this.#feed.hasLive,
      scene: scene < 0 ? null : { index: scene, id: tl.scenes[scene]!.id, title: tl.scenes[scene]!.title },
      beat: beat === undefined ? null : { index: i, id: beat.info.beat, count: tl.beats.length, ...(beat.chapter === undefined ? {} : { chapter: beat.chapter }) },
      caption,
      check,
      ticks: tl.beats.map(b => ({ t: b.start, id: b.info.beat, scene: b.scene, ...(b.chapter === undefined ? {} : { chapter: b.chapter }) })),
      scenes: tl.scenes.map((s, k) => ({ t: tl.sceneStart[k]!, title: s.title })),
    }
    this.#snapshot = snap
    return snap
  }

  /** The moment under the playhead, for an "ask about this moment" draft. */
  moment(): BoardMoment | null {
    const tl = this.timeline()
    const t = this.now()
    const beat = tl.beats[this.#shownBeat(t)]
    if (beat === undefined) return null
    return { sceneTitle: tl.scenes[beat.scene]!.title, beat: beat.info.beat, t: t - (tl.sceneStart[beat.scene] ?? 0), narration: beat.info.text }
  }

  /**
   * One line naming what is visible on the board under the playhead (`Visible: …`), from the render host's own
   * projection. Held at a beat's end it describes that beat's end, not the next beat's start.
   * @param timeoutMs - give up after this long, for example when no renderer answers.
   * @returns the line, or an empty string when the board is empty or no renderer is attached.
   */
  describe(timeoutMs = 2000): Promise<string> {
    const ch = this.#channel
    if (ch === null) return Promise.resolve('')
    const t = this.now()
    const atEnd = this.#state === 'waiting-student' || this.#state === 'waiting-teacher' || this.#state === 'ended'
    const id = (this.#statsId += 1)
    return new Promise((resolve) => {
      const finish = (text: string): void => { off(); this.#opts.clearTimer(timer); resolve(text) }
      const off = ch.listen((m) => { if (m.type === 'described' && m.id === id) finish(m.text) })
      const timer = this.#opts.setTimer(() => { finish('') }, timeoutMs)
      ch.send({ type: 'describe', id, t: atEnd && t > 0.5 ? t - 1 : t })
    })
  }

  /** Request PNG frames at global times from the render host. */
  capture(at: readonly number[], width = 1280, height = 720): Promise<readonly Blob[]> {
    const ch = this.#channel
    if (ch === null) return Promise.reject(new Error('no renderer'))
    const id = (this.#statsId += 1)
    return new Promise((resolve, reject) => {
      const off = ch.listen(m => {
        if (m.type === 'captured' && m.id === id) { off(); resolve(m.images) }
        if (m.type === 'capture-failed' && m.id === id) { off(); reject(new Error(m.message)) }
      })
      ch.send({ type: 'capture', id, at, width, height })
    })
  }
}

export { LectureFeed, type FeedCall, type FeedScene, type LiveBeat } from './feed.ts'
