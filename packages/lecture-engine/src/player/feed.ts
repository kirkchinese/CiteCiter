/**
 * Lecture feed: the playback-side view of a lecture, folded from committed calls (arguments + pinned meta) and live
 * provisional beats (beat spec + resolution from the host's live tap). It needs no layout engine or math: timing comes
 * from the pinned resolution, narration from the beat specs. The render host folds the same inputs with the full engine.
 */
import type { BeatSpec, BeatTiming, BoardLectureArgs, Id, LectureCallMeta, ResolvedBeat, SceneSpec } from '../protocol/types.ts'
import type { BeatModel, Narration } from '../engine/model.ts'
import { parseNarration, resolveThen } from '../timing/narration.ts'
import { canonicalTiming, retimeBeat } from '../engine/timeline.ts'

export interface FeedBeat {
  readonly id: Id
  readonly spec: BeatSpec
  readonly resolved: ResolvedBeat
  readonly narration: Narration
  readonly provisional: boolean
  /** See {@link FeedCall.round}. */
  readonly round?: number | undefined
}

export interface FeedScene {
  readonly id: Id
  readonly title: string
  readonly spec: SceneSpec
  readonly beats: readonly FeedBeat[]
  readonly legacy?: boolean
  /** The render host draws something at the scene's first moment (Citer's title or kept writing); see FromHost "scenes". */
  readonly drawnAtStart?: boolean
}

/** A committed call as the player receives it. */
export interface FeedCall {
  readonly callId: string
  readonly args: BoardLectureArgs
  readonly meta: LectureCallMeta
  /** Which question of the student this call answers. Calls of one answer share the number, later answers have larger ones. */
  readonly round?: number | undefined
}

/** A live beat accepted by the host's tap (provisional until its call commits). */
export interface LiveBeat {
  readonly callId: string
  /** Present on the first beat of a call that starts a scene. */
  readonly scene?: SceneSpec
  readonly replaceFrom?: Id
  readonly spec: BeatSpec
  readonly resolved: ResolvedBeat
  /** See {@link FeedCall.round}. */
  readonly round?: number | undefined
}

function beatModel(b: FeedBeat, index: number): BeatModel {
  return { id: b.id, index, spec: b.spec, resolved: b.resolved, narration: b.narration, then: resolveThen(b.spec.then, b.narration), ...(b.spec.chapter === undefined ? {} : { chapter: b.spec.chapter }), created: [] }
}

function applyCall(scenes: readonly FeedScene[], header: { readonly newScene: boolean; readonly scene?: SceneSpec; readonly replaceFrom?: Id }, beats: readonly FeedBeat[]): FeedScene[] {
  const out = [...scenes]
  if (header.newScene) {
    const spec = header.scene ?? { title: 'Lecture' }
    out.push({ id: `s${out.length + 1}`, title: spec.title, spec, beats: [] })
  } else if (out.length === 0) out.push({ id: 's1', title: 'Lecture', spec: { title: 'Lecture' }, beats: [] })
  let current = out[out.length - 1]!
  if (header.replaceFrom !== undefined) {
    const at = current.beats.findIndex(b => b.id === header.replaceFrom)
    if (at >= 0) current = { ...current, beats: current.beats.slice(0, at) }
  }
  out[out.length - 1] = { ...current, beats: [...current.beats, ...beats] }
  return out
}

/** Immutable fold of calls and live beats. */
export class LectureFeed {
  readonly committed: readonly FeedScene[]
  readonly scenes: readonly FeedScene[]
  readonly #live: readonly LiveBeat[]

  constructor(committed: readonly FeedScene[] = [], live: readonly LiveBeat[] = []) {
    this.committed = committed
    this.#live = live
    let scenes: readonly FeedScene[] = committed
    let call: string | null = null
    for (const beat of live) {
      const first = beat.callId !== call
      call = beat.callId
      const header = first ? { newScene: beat.scene !== undefined, ...(beat.scene === undefined ? {} : { scene: beat.scene }), ...(beat.replaceFrom === undefined ? {} : { replaceFrom: beat.replaceFrom }) } : { newScene: false }
      scenes = applyCall(scenes, header, [{ id: beat.resolved.id, spec: beat.spec, resolved: beat.resolved, narration: parseNarration(beat.spec.say), provisional: true, round: beat.round }])
    }
    this.scenes = scenes
  }

  /** Fold one committed call; provisional beats of that call are dropped (the commit carries them). */
  commit(call: FeedCall): LectureFeed {
    const accepted = call.meta.accepted
    const beats: FeedBeat[] = []
    for (let i = 0; i < accepted; i += 1) {
      const spec = (call.args.beats[i] ?? {}) as BeatSpec
      beats.push({ id: call.meta.beats[i]!.id, spec, resolved: call.meta.beats[i]!, narration: parseNarration(spec.say), provisional: false, round: call.round })
    }
    const committed = applyCall(this.committed, { newScene: call.meta.newScene, ...(call.args.scene === undefined ? {} : { scene: call.args.scene }), ...(call.meta.replaceFrom === undefined ? {} : { replaceFrom: call.meta.replaceFrom }) }, beats)
    return new LectureFeed(committed, this.#live.filter(b => b.callId !== call.callId))
  }

  live(beat: LiveBeat): LectureFeed {
    return new LectureFeed(this.committed, [...this.#live, beat])
  }

  /** Drop provisional beats of an aborted call. */
  abort(callId: string): LectureFeed {
    return new LectureFeed(this.committed, this.#live.filter(b => b.callId !== callId))
  }

  get hasLive(): boolean { return this.#live.length > 0 }

  /** Beat models for timing (no element geometry). */
  beatModels(scene: number): BeatModel[] {
    return (this.scenes[scene]?.beats ?? []).map(beatModel)
  }

  /** Timing of each beat, honoring overrides (audio). */
  timings(scene: number, overrides: ReadonlyMap<Id, BeatTiming>): BeatTiming[] {
    return this.beatModels(scene).map(b => overrides.get(b.id) ?? canonicalTiming(b))
  }
}

export { retimeBeat }
