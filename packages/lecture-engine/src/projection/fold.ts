/**
 * Lecture projection: an incremental fold over committed `board_lecture` call/result pairs (and legacy
 * `blackboard_apply` batches) in log order. Each accepted call replays with its pinned meta (layout and timing), so
 * engine upgrades do not move old lectures; calls without valid meta are recomputed and their scene is marked.
 * The host keeps one projection per Topic and feeds only new events.
 */
import type { LectureCallMeta, LectureCallRecord } from '../protocol/types.ts'
import { type CallOutcome, acceptCall } from '../engine/call.ts'
import { type EngineOptions, type LectureState, EMPTY_LECTURE, sceneModel } from '../engine/state.ts'
import type { SceneModel } from '../engine/model.ts'
import { checkMeta } from './meta.ts'
import { type LegacyBoardCall, appendLegacyBatch } from '../legacy/v4.ts'

export interface ProjectedCall {
  readonly callId: string
  readonly outcome: CallOutcome
  /** Meta was missing, invalid or did not replay; the current engine recomputed the call. */
  readonly recomputed: boolean
}

export interface ProjectionSnapshot {
  readonly scenes: readonly SceneModel[]
  readonly calls: number
  readonly recomputed: number
}

type Rects = Readonly<Record<string, readonly number[]>> | undefined

/** Equal rectangles, or both absent. */
function sameRect(a: readonly number[] | undefined, b: readonly number[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return a.length === b.length && a.every((value, i) => value === b[i])
}

/** The same keys with equal rectangles. */
function sameRects(a: Rects, b: Rects): boolean {
  const left = a ?? {}
  const right = b ?? {}
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && sameRect(left[key], right[key]))
}

/**
 * Whether a pinned replay used the pin as recorded: the same scene, header and beats, every box and move taken from
 * the pin rather than computed, the pinned camera, cues that are the narration's own, and action timing that fits each
 * beat. Anything else means the pin does not belong to these arguments, or this engine cannot reproduce it.
 * @param outcome - the replay with `meta` pinned.
 * @param meta - the pin from the log.
 * @returns true when the replay honored the pin.
 */
function honors(outcome: CallOutcome, meta: LectureCallMeta): boolean {
  const replay = outcome.meta
  if (outcome.accepted !== meta.accepted || replay.newScene !== meta.newScene || replay.scene !== meta.scene) return false
  if ((replay.replaceFrom ?? null) !== (meta.replaceFrom ?? null)) return false
  const scene = outcome.state.scenes[outcome.state.scenes.length - 1]
  const models = scene === undefined ? [] : scene.beats.slice(scene.beats.length - outcome.accepted)
  return meta.beats.every((pin, i) => {
    const got = replay.beats[i]
    const model = models[i]
    if (got === undefined || model === undefined || got.id !== pin.id || pin.sayMs > pin.ms) return false
    // A different action count makes the engine schedule the beat itself instead of using the pinned timing.
    if (got.actions.length !== pin.actions.length || !pin.actions.every(([start, end]) => start >= 0 && start <= end && end <= pin.ms)) return false
    const cues = model.narration.cues
    if (cues.length !== Object.keys(pin.cues).length) return false
    if (!cues.every(cue => Object.hasOwn(pin.cues, cue.name) && pin.cues[cue.name]! >= 0 && pin.cues[cue.name]! <= pin.sayMs)) return false
    return got.ms === pin.ms && got.sayMs === pin.sayMs && sameRects(got.boxes, pin.boxes) && sameRects(got.moves, pin.moves) && sameRect(got.camera, pin.camera)
  })
}

export class LectureProjection {
  #state: LectureState = EMPTY_LECTURE
  readonly #options: EngineOptions
  #calls = 0
  #recomputed = 0
  #models = new Map<string, SceneModel>()

  constructor(options: EngineOptions) {
    this.#options = options
  }

  get state(): LectureState { return this.#state }

  /** Fold one committed call (its result was not an error). */
  apply(record: LectureCallRecord): ProjectedCall {
    this.#calls += 1
    const meta = checkMeta(record.meta)
    const args = meta?.compiled ?? record.args
    let outcome: CallOutcome | null = null
    if (meta !== null) {
      const replayed = acceptCall(this.#state, args, this.#options, meta)
      if (honors(replayed, meta)) outcome = replayed
    }
    const recomputed = outcome === null
    if (outcome === null) {
      // Recompute the call as one unit. A readable meta still records how many beats the call kept, so a beat that
      // was rejected then stays rejected even if this engine would accept it.
      outcome = acceptCall(this.#state, args, this.#options, meta === null ? undefined : { ...meta, beats: [] })
    }
    if (recomputed) {
      this.#recomputed += 1
      const scenes = outcome.state.scenes
      const last = scenes[scenes.length - 1]
      if (last !== undefined && !last.recomputed) outcome = { ...outcome, state: { scenes: [...scenes.slice(0, -1), { ...last, recomputed: true }] } }
    }
    this.#state = outcome.state
    this.#models.clear()
    return { callId: record.callId, outcome, recomputed }
  }

  /** Fold one successful legacy `blackboard_apply` batch into a read-only legacy scene. */
  applyLegacy(call: LegacyBoardCall): void {
    this.#state = appendLegacyBatch(this.#state, call, this.#options)
    this.#models.clear()
  }

  /** Scene models for timing, frames and rendering (cached until the next fold). */
  scenes(): SceneModel[] {
    return this.#state.scenes.map(scene => {
      const key = `${scene.id}:${scene.beats.length}:${scene.tracks.length}`
      let model = this.#models.get(key)
      if (model === undefined) { model = sceneModel(scene); this.#models.set(key, model) }
      return model
    })
  }

  snapshot(): ProjectionSnapshot {
    return { scenes: this.scenes(), calls: this.#calls, recomputed: this.#recomputed }
  }
}

export type { LectureCallMeta }
