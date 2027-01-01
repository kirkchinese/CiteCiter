/** Messages between the player (main thread) and the render host (worker or inline). Structured-clone safe. */
import type { BeatTiming, LectureCallRecord } from '../protocol/types.ts'
import type { Motion } from '../engine/frame.ts'
import type { LegacyBoardCall } from '../legacy/v4.ts'
import type { LiveBeat } from '../player/feed.ts'
import type { MathLayout } from '../math/provider.ts'

export type ThemeId = 'chalk' | 'white'

export type ToHost =
  | { readonly type: 'init'; readonly canvas?: OffscreenCanvas; readonly width: number; readonly height: number; readonly theme: ThemeId; readonly motion: Motion }
  /** Replace the committed lecture (legacy batches first, then lecture calls in log order). */
  | { readonly type: 'calls'; readonly calls: readonly LectureCallRecord[]; readonly legacy?: readonly LegacyBoardCall[] }
  | { readonly type: 'commit'; readonly call: LectureCallRecord }
  | { readonly type: 'live'; readonly beat: LiveBeat }
  | { readonly type: 'abort'; readonly callId: string }
  /** Global lecture time `t` was valid at absolute time `at` (performance.timeOrigin + now); never advance past `until`. */
  | { readonly type: 'clock'; readonly t: number; readonly at: number; readonly rate: number; readonly playing: boolean; readonly until: number }
  | { readonly type: 'timing'; readonly scene: number; readonly timing: BeatTiming | null; readonly beat: string }
  | { readonly type: 'resize'; readonly width: number; readonly height: number }
  | { readonly type: 'theme'; readonly theme: ThemeId }
  | { readonly type: 'motion'; readonly motion: Motion }
  | { readonly type: 'visible'; readonly visible: boolean }
  | { readonly type: 'capture'; readonly id: number; readonly at: readonly number[]; readonly width: number; readonly height: number }
  | { readonly type: 'sketch'; readonly id: number; readonly scene: number; readonly beat: number; readonly width: number; readonly height: number; readonly transparent: boolean }
  /** Describe what is visible at global lecture time `t` (one line for a draft quote). */
  | { readonly type: 'describe'; readonly id: number; readonly t: number }
  | { readonly type: 'formula'; readonly id: number; readonly tex: string }
  | { readonly type: 'stats'; readonly id: number }
  /** Answer to `need-asset` (the bitmap is transferred). */
  | { readonly type: 'asset'; readonly key: string; readonly bitmap: ImageBitmap | null }
  | { readonly type: 'dispose' }

export interface HostStats {
  readonly frames: number
  readonly p50: number
  readonly p95: number
  readonly max: number
  /** An animation frame is currently requested. */
  readonly rafActive: boolean
  readonly rebuilds: number
}

export type FromHost =
  | { readonly type: 'ready'; readonly mathMs: number; readonly fontMs: number; readonly cjkFont: string }
  | { readonly type: 'captured'; readonly id: number; readonly images: readonly Blob[] }
  | { readonly type: 'sketch'; readonly id: number; readonly image: ImageBitmap; readonly aspect: number }
  | { readonly type: 'capture-failed'; readonly id: number; readonly message: string }
  | { readonly type: 'described'; readonly id: number; readonly text: string }
  /** Only geometry crosses the worker boundary, never arbitrary SVG or markup. */
  | { readonly type: 'formula'; readonly id: number; readonly layout: MathLayout | null }
  | { readonly type: 'stats'; readonly id: number; readonly stats: HostStats }
  | { readonly type: 'error'; readonly message: string }
  /**
   * Per scene, whether the board shows any ink at its first moment: Citer's title, writing kept from the scene before,
   * or a first beat written at once. Sent when it changes; scenes made before engine 0.7 are always reported empty.
   */
  | { readonly type: 'scenes'; readonly drawnAtStart: readonly boolean[] }
  /** The renderer needs an image asset the main thread can resolve. */
  | { readonly type: 'need-asset'; readonly key: string }
