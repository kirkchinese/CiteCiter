/** Incremental lecture state: scenes with their live board, flow cursors, beats and tracks. Immutable between beats. */
import type { Id, ImageRef, Rect, SceneSpec, Vec2 } from '../protocol/types.ts'
import type { BeatModel, ElementModel, GeoValue, SceneModel, TrackSpec } from './model.ts'
import type { RegionDef } from '../layout/grid.ts'
import type { MathProvider } from '../math/provider.ts'
import type { Era } from './era.ts'

export interface LiveElement {
  readonly id: Id
  readonly key: string
  /** Current board box (after moves). */
  readonly box: Rect
  readonly model: ElementModel
  /** Flow region key ("main@1") when flow-placed. */
  readonly flow?: string
  /**
   * Where the engine that made an old lecture placed the element, when this engine draws it elsewhere (a frame those
   * engines ignored): erasing a region still takes what it took then, so the lecture's later beats find what they found.
   */
  readonly was?: Rect
}

export interface SceneState {
  readonly id: Id
  readonly index: number
  readonly spec: SceneSpec
  readonly regions: ReadonlyMap<string, RegionDef>
  readonly main: string
  /** Flow cursor y per region key. */
  readonly cursors: ReadonlyMap<string, number>
  /** Live elements in creation (z) order. */
  readonly live: ReadonlyMap<Id, LiveElement>
  readonly generations: ReadonlyMap<Id, number>
  /** Every element ever created in the scene, by key. */
  readonly elements: ReadonlyMap<string, ElementModel>
  readonly geo: ReadonlyMap<Id, GeoValue>
  readonly beats: readonly BeatModel[]
  readonly tracks: readonly TrackSpec[]
  /** State before each beat, for `replaceFrom`. */
  readonly prior: readonly SceneState[]
  readonly camera: Rect
  readonly params: Readonly<Record<string, number>>
  readonly pointer: Vec2 | null
  readonly panels: number
  readonly auto: number
  /** Canonical duration so far, ms. */
  readonly endMs: number
  readonly initial: SceneModel['initial']
  readonly recomputed: boolean
  readonly legacy?: boolean
  /** What the engine that made the scene did differently; the whole scene follows it. */
  readonly era: Era
}

export interface LectureState {
  readonly scenes: readonly SceneState[]
}

export const EMPTY_LECTURE: LectureState = { scenes: [] }

/** Resolves `{asset}` / `{citation}` image references (provided by the host app). */
export type ImageResolver = (ref: ImageRef) => { readonly key: string; readonly width: number; readonly height: number } | null

export interface EngineOptions {
  /** Math layout; the MathJax provider from `./math` in production. Defaults to the plain-text fallback. */
  readonly math?: MathProvider
  readonly images?: ImageResolver
}

/** Freeze a scene state into the model that timing, frames and renderers use. */
export function sceneModel(scene: SceneState): SceneModel {
  return {
    id: scene.id,
    index: scene.index,
    title: scene.spec.title,
    spec: scene.spec,
    elements: scene.elements,
    beats: scene.beats,
    tracks: scene.tracks,
    initial: scene.initial,
    ...(scene.legacy === true ? { legacy: true } : {}),
    ...(scene.era.endsFocus ? { endsFocus: true } : {}),
    ...(scene.recomputed ? { recomputed: true } : {}),
  }
}
