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
    let recomputed = meta === null
    let outcome: CallOutcome
    if (meta !== null) {
      outcome = acceptCall(this.#state, record.args, this.#options, meta)
      if (outcome.accepted !== meta.accepted || outcome.meta.beats.some((b, i) => b.id !== meta.beats[i]?.id)) {
        recomputed = true
        outcome = acceptCall(this.#state, record.args, this.#options)
      }
    } else outcome = acceptCall(this.#state, record.args, this.#options)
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
