/**
 * Render host: folds the lecture with the full engine (pinned replay plus live beats), samples frames for the shared
 * clock and draws them. It runs inside the worker (OffscreenCanvas) or inline on the main thread with the same code.
 * It requests animation frames only while playing and visible; paused, ended or hidden costs nothing.
 */
import type { BeatTiming, Id } from '../protocol/types.ts'
import type { MathProvider } from '../math/provider.ts'
import { type EngineOptions, type LectureState, sceneModel } from '../engine/state.ts'
import { LectureProjection } from '../projection/fold.ts'
import { acceptBeat, startScene, truncateScene } from '../engine/accept.ts'
import { beatAt, type TimedScene, timeScene } from '../engine/timeline.ts'
import { type Motion, frameAt } from '../engine/frame.ts'
import { displayList } from '../engine/display.ts'
import { describeMoment } from '../engine/report.ts'
import { CanvasRenderer, captureFrame } from '../render-canvas/index.ts'
import { THEMES } from '../engine/style.ts'
import type { FromHost, HostStats, ThemeId, ToHost } from './protocol.ts'
import type { LiveBeat } from '../player/feed.ts'
import { LIMITS } from '../protocol/limits.ts'
import { expand, unionAll } from '../util/rect.ts'

export interface HostEnvironment {
  readonly math: MathProvider
  readonly post: (message: FromHost, transfer?: Transferable[]) => void
  readonly requestFrame: (callback: () => void) => number
  readonly cancelFrame: (handle: number) => void
  /** Absolute time in ms comparable across threads (performance.timeOrigin + performance.now()). */
  readonly now: () => number
  /** Canvas to draw on when the init message carries none (inline mode). */
  readonly canvas?: OffscreenCanvas | HTMLCanvasElement
  readonly loadAsset?: (key: string) => Promise<ImageBitmap | null>
  readonly engine?: Omit<EngineOptions, 'math'>
}

export class RenderHost {
  readonly #env: HostEnvironment
  readonly #options: EngineOptions
  #projection: LectureProjection
  #live: LectureState | null = null
  #liveCall: string | null = null
  #provisional: LiveBeat[] = []
  #renderer: CanvasRenderer | null = null
  #theme: ThemeId = 'chalk'
  #motion: Motion = 'full'
  #visible = true
  #clock = { t: 0, at: 0, rate: 1, playing: false, until: 0 }
  #timed: TimedScene[] | null = null
  #starts: number[] = []
  readonly #overrides = new Map<number, Map<Id, BeatTiming>>()
  #raf: number | null = null
  #lastDrawn = -1
  readonly #frameTimes: number[] = []
  #frames = 0
  #rebuilds = 0
  #disposed = false
  readonly #assetWaiters = new Map<string, (bitmap: ImageBitmap | null) => void>()

  constructor(env: HostEnvironment) {
    this.#env = env
    this.#options = { ...(env.engine ?? {}), math: env.math }
    this.#projection = new LectureProjection(this.#options)
  }

  get state(): LectureState { return this.#live ?? this.#projection.state }

  /** Scenes laid out in time (cached until the lecture or a timing override changes). */
  timed(): readonly TimedScene[] {
    if (this.#timed === null) {
      this.#timed = this.state.scenes.map((scene, i) => timeScene(sceneModel(scene), this.#overrides.get(i)))
      let t = 0
      this.#starts = this.#timed.map(s => { const start = t; t += s.duration; return start })
    }
    return this.#timed
  }

  /** Scene index and local time of a global lecture time. */
  locate(t: number): { readonly scene: number; readonly local: number } {
    const timed = this.timed()
    if (timed.length === 0) return { scene: -1, local: 0 }
    let scene = 0
    for (let i = 0; i < timed.length; i += 1) if (this.#starts[i]! <= t) scene = i
    return { scene, local: t - this.#starts[scene]! }
  }

  #invalidate(): void {
    this.#timed = null
    this.#lastDrawn = -1
    this.#publishScenes()
    this.#safeDraw()
  }

  /** Scenes drawn at their start, as last sent: their indices. A lecture without any sends nothing. */
  #drawnAtStart = ''

  #publishScenes(): void {
    // What the board shows at the scene's first moment, ink and all: a kept axes without lines or an instant erase
    // leaves it empty, an instant first beat does not. Scenes of earlier engines keep their cover as it was.
    const timed = this.timed()
    // Only what the camera shows counts: writing on another panel leaves the view empty.
    const drawn = this.state.scenes.map((scene, i) => {
      if (!scene.era.writesTitle) return false
      const list = displayList(timed[i]!, frameAt(timed[i]!, 0))
      const [cx, cy, cw, ch] = list.camera
      return list.elements.some(e => e.alpha > 0 && e.ops.length > 0 && e.box[0] < cx + cw && e.box[0] + e.box[2] > cx && e.box[1] < cy + ch && e.box[1] + e.box[3] > cy)
    })
    const key = drawn.flatMap((d, i) => d ? [i] : []).join(',')
    if (key === this.#drawnAtStart) return
    this.#drawnAtStart = key
    this.#env.post({ type: 'scenes', drawnAtStart: drawn })
  }

  #applyLive(beat: LiveBeat): void {
    let state = this.state
    if (beat.callId !== this.#liveCall) {
      this.#liveCall = beat.callId
      if (beat.scene !== undefined || state.scenes.length === 0 || state.scenes.at(-1)?.legacy === true) state = startScene(state, beat.scene ?? { title: 'Lecture' }, undefined, this.#options.math)
      else if (beat.replaceFrom !== undefined) state = truncateScene(state, beat.replaceFrom) ?? state
    }
    const outcome = acceptBeat(state, beat.spec, 'beats[live]', this.#options, beat.resolved)
    if (outcome.ok) this.#live = outcome.state
    else this.#env.post({ type: 'error', message: `live beat ${beat.resolved.id}: ${outcome.message}` })
  }

  /** Rebase only the still-provisional calls, never the committed log. */
  #settle(callId: string): void {
    this.#live = null
    this.#liveCall = null
    this.#provisional = this.#provisional.filter(beat => beat.callId !== callId)
    for (const beat of this.#provisional) this.#applyLive(beat)
    this.#invalidate()
  }

  handle(message: ToHost): void {
    if (this.#disposed) return
    switch (message.type) {
      case 'init': {
        const canvas = message.canvas ?? this.#env.canvas
        if (canvas === undefined) { this.#env.post({ type: 'error', message: 'no canvas' }); return }
        this.#theme = message.theme
        this.#motion = message.motion
        this.#renderer = new CanvasRenderer(canvas, { theme: THEMES[this.#theme], loadAsset: key => this.#loadAsset(key), onAssetReady: () => { this.#lastDrawn = -1; this.#safeDraw() } })
        this.#renderer.resize(message.width, message.height)
        this.#safeDraw()
        return
      }
      case 'calls': {
        this.#projection = new LectureProjection(this.#options)
        for (const call of message.legacy ?? []) this.#projection.applyLegacy(call)
        for (const call of message.calls) this.#projection.apply(call)
        // Audio timing belongs to the lecture it was measured on; the player sends it again for the new one.
        this.#overrides.clear()
        this.#provisional = []
        this.#live = null
        this.#liveCall = null
        this.#invalidate()
        return
      }
      case 'commit': {
        this.#projection.apply(message.call)
        this.#settle(message.call.callId)
        return
      }
      case 'live': this.#provisional.push(message.beat); this.#applyLive(message.beat); this.#invalidate(); return
      case 'abort': this.#settle(message.callId); return
      case 'clock': {
        this.#clock = { t: message.t, at: message.at, rate: message.rate, playing: message.playing, until: message.until }
        this.#lastDrawn = -1
        if (message.playing) this.#schedule()
        else this.#cancel()
        this.#safeDraw()
        return
      }
      case 'timing': {
        const map = this.#overrides.get(message.scene) ?? new Map<Id, BeatTiming>()
        if (message.timing === null) map.delete(message.beat)
        else map.set(message.beat, message.timing)
        this.#overrides.set(message.scene, map)
        this.#invalidate()
        return
      }
      case 'resize': this.#renderer?.resize(message.width, message.height); this.#lastDrawn = -1; this.#safeDraw(); return
      case 'theme': this.#theme = message.theme; this.#renderer?.setTheme(THEMES[message.theme]); this.#lastDrawn = -1; this.#safeDraw(); return
      case 'motion': this.#motion = message.motion; this.#lastDrawn = -1; this.#safeDraw(); return
      case 'visible': {
        this.#visible = message.visible
        if (!message.visible) { this.#cancel(); this.#renderer?.releaseLayers() } else { this.#lastDrawn = -1; this.#schedule(); this.#safeDraw() }
        return
      }
      case 'capture': void this.#capture(message.id, message.at, message.width, message.height); return
      case 'sketch': this.#sketch(message); return
      case 'stats': this.#env.post({ type: 'stats', id: message.id, stats: this.stats() }); return
      case 'formula': {
        let layout = null
        try {
          if (message.tex.length <= LIMITS.texChars) layout = this.#env.math.layout(message.tex, false)
        } catch (_invalidTex: unknown) { /* The UI keeps its readable plain-text version. */ }
        this.#env.post({ type: 'formula', id: message.id, layout })
        return
      }
      case 'describe': {
        const { scene, local } = this.locate(message.t)
        const timed = this.timed()[scene]
        this.#env.post({ type: 'described', id: message.id, text: timed === undefined ? '' : describeMoment(timed, this.#sampleTime(timed, local)) })
        return
      }
      case 'asset': this.#assetWaiters.get(message.key)?.(message.bitmap); this.#assetWaiters.delete(message.key); return
      case 'dispose': this.#disposed = true; this.#cancel(); this.#renderer?.releaseLayers(); return
    }
  }

  /** Current global time from the shared clock. */
  now(): number {
    const c = this.#clock
    if (!c.playing) return c.t
    return Math.min(c.until, Math.max(0, c.t + (this.#env.now() - c.at) * c.rate))
  }

  #schedule(): void {
    if (this.#raf !== null || !this.#clock.playing || !this.#visible || this.#renderer === null) return
    this.#raf = this.#env.requestFrame(() => {
      this.#raf = null
      this.#safeDraw()
      if (this.#clock.playing && this.now() < this.#clock.until) this.#schedule()
    })
  }

  /** Draw, keeping the frame loop alive when one frame fails; the first failure is reported once. */
  #safeDraw(): void {
    try {
      this.#draw()
    } catch (error) {
      if (this.#reportedError) return
      this.#reportedError = true
      this.#env.post({ type: 'error', message: `frame failed: ${error instanceof Error ? error.message : String(error)}` })
    }
  }

  #reportedError = false

  #cancel(): void {
    if (this.#raf !== null) { this.#env.cancelFrame(this.#raf); this.#raf = null }
  }

  /** A paused jump to the beginning of a part should show its first explanation, not a blank board. */
  #sampleTime(scene: TimedScene, t: number): number {
    if (!this.#clock.playing && scene.model.spec.code) {
      const index = beatAt(scene, t)
      if (scene.beatStart[index] === t) return Math.max(t, (scene.beatStart[index + 1] ?? scene.duration) - 1)
    }
    return t
  }

  #draw(): void {
    if (this.#renderer === null || !this.#visible) return
    const t = this.now()
    if (t === this.#lastDrawn) return
    this.#lastDrawn = t
    const timed = this.timed()
    const { scene, local } = this.locate(t)
    const start = performance.now()
    if (scene < 0) {
      this.#renderer.render({ camera: [0, 0, 1600, 900], elements: [], pointer: null, eraser: null })
      return
    }
    const list = displayList(timed[scene]!, frameAt(timed[scene]!, this.#sampleTime(timed[scene]!, local), { motion: this.#motion }))
    const stats = this.#renderer.render(list)
    if (stats.rebuilt) this.#rebuilds += 1
    this.#frames += 1
    this.#frameTimes.push(performance.now() - start)
    if (this.#frameTimes.length > 600) this.#frameTimes.shift()
  }

  /** Editor cards crop the same pinned ink, including inherited sketches on later beats. No second player or clock. */
  #sketch({ id, scene, beat, width, height, transparent }: Extract<ToHost, { type: 'sketch' }>): void {
    const timed = this.timed()[scene]
    if (!timed?.model.beats[beat]?.spec.code?.sketch || width <= 0 || height <= 0) return
    try {
      const t = (timed.beatStart[beat + 1] ?? timed.duration) - 0.01
      const frame = frameAt(timed, t)
      const list = displayList(timed, { ...frame, items: frame.items.filter(item => item.key.startsWith('sketch')) })
      const rect = unionAll(list.elements.map(el => el.box))
      if (!rect) return
      const camera = expand(rect, 14)
      const canvas = new OffscreenCanvas(width, height)
      new CanvasRenderer(canvas, { theme: THEMES[this.#theme], transparent }).render({ ...list, camera, eraser: null, pointer: null })
      const image = canvas.transferToImageBitmap()
      this.#env.post({ type: 'sketch', id, image, aspect: camera[2] / camera[3] }, [image])
    } catch (error) { this.#env.post({ type: 'error', message: `sketch: ${String(error)}` }) }
  }

  async #capture(id: number, at: readonly number[], width: number, height: number): Promise<void> {
    try {
      const timed = this.timed()
      const images: Blob[] = []
      for (const t of at.slice(0, 8)) {
        const { scene, local } = this.locate(t)
        if (scene < 0) continue
        const list = displayList(timed[scene]!, frameAt(timed[scene]!, local, { motion: this.#motion }))
        images.push(await captureFrame({ ...list, pointer: null }, width, height, { theme: THEMES[this.#theme], ...(this.#env.loadAsset === undefined ? {} : { loadAsset: this.#env.loadAsset }) }))
      }
      this.#env.post({ type: 'captured', id, images })
    } catch (error) {
      this.#env.post({ type: 'capture-failed', id, message: error instanceof Error ? error.message : String(error) })
    }
  }

  /** Data URIs decode here; other keys are asked from the main thread (`need-asset`) unless the host env resolves them. */
  async #loadAsset(key: string): Promise<ImageBitmap | null> {
    if (key.startsWith('data:image/')) {
      try { return await createImageBitmap(await (await fetch(key)).blob()) } catch (error) { if (error instanceof Error) return null; throw error }
    }
    if (this.#env.loadAsset !== undefined) return this.#env.loadAsset(key)
    return new Promise(resolve => { this.#assetWaiters.set(key, resolve); this.#env.post({ type: 'need-asset', key }) })
  }

  stats(): HostStats {
    const sorted = [...this.#frameTimes].sort((a, b) => a - b)
    const pick = (q: number) => sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!
    return { frames: this.#frames, p50: pick(0.5), p95: pick(0.95), max: sorted[sorted.length - 1] ?? 0, rafActive: this.#raf !== null, rebuilds: this.#rebuilds }
  }
}
