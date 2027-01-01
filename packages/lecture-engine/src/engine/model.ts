/**
 * Compiled runtime model: element geometry ("inks") in element-local coordinates, tracks tied to beats and actions,
 * scene models, and the pure frame sample renderers read. Models live in one thread (Host, worker or main thread)
 * and may hold functions; only specs, resolved beats and frames cross thread boundaries.
 */
import type { BeatSpec, BeatThen, ColorToken, FontToken, Id, Rect, ResolvedBeat, SceneSpec, ShapeKind, Vec2 } from '../protocol/types.ts'
import type { SheetLayout } from './sheet.ts'
import type { ElementOp } from './display.ts'

/** Palette token, or an exact CSS color kept for legacy scenes. */
export type InkColor = ColorToken | `#${string}`

export interface Glyph {
  readonly ch: string
  /** Left edge relative to the run origin. */
  readonly x: number
  readonly w: number
  /** Outline for math glyphs, in run-local units (origin = run origin). */
  readonly d?: string
  /** Vertical box of an outline glyph relative to the baseline: [top, height]. */
  readonly v?: readonly [number, number]
  /** Offset of the character in the element's plain text (text substring targets). */
  readonly o?: number
  readonly color?: InkColor
  /** A formula's background, drawn translucent (see MathGlyph.alpha). */
  readonly alpha?: number
  /** Part name (TeX \part, list item, table cell, code line). */
  readonly part?: string
  /**
   * A character the math font lacks, written as text inside a formula: its face, font size and baseline below the
   * run's baseline, in run-local units. Renderers center it in `w` like any text glyph.
   */
  readonly text?: { readonly font: 'hand' | 'print'; readonly size: number; readonly dy: number; readonly bold?: true }
}

/** A line of glyphs drawn with one font at one size. Origin is the left end of the baseline, element-local. */
export interface GlyphRun {
  readonly font: FontToken | 'math'
  readonly size: number
  readonly x: number
  readonly y: number
  readonly glyphs: readonly Glyph[]
  readonly color: InkColor
  readonly bold?: boolean
}

export type Ink =
  | { readonly t: 'glyphs'; readonly run: GlyphRun; readonly ms: number }
  | {
    readonly t: 'stroke'
    readonly d: string
    readonly length: number
    readonly width: number
    readonly color: InkColor
    readonly dash?: boolean
    readonly fill?: InkColor
    readonly fillAlpha?: number
    /** Translucent strokes (highlight bands). */
    readonly alpha?: number
    readonly ms: number
    readonly part?: string
  }
  | { readonly t: 'fill'; readonly d: string; readonly color: InkColor; readonly alpha?: number; readonly ms: number }
  | { readonly t: 'image'; readonly asset: string; readonly rect: Rect; readonly crop?: Rect; readonly ms: number }
  | { readonly t: 'placeholder'; readonly rect: Rect; readonly label: string; readonly ms: number }

export type ElementKind = 'text' | 'math' | 'list' | 'code' | 'sheet' | 'table' | 'shape' | 'axes' | 'plot' | 'geo' | 'svg' | 'image' | 'group' | 'mark' | 'arrow'
export type ElementRole = 'content' | 'annotation' | 'member' | 'frame'
export type RevealMode = 'write' | 'draw' | 'fade'

/** Coordinate frame of an axes element: maps frame units to board units. */
export interface FrameMap {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  /** Board rect of the plotting area. */
  readonly area: Rect
}

export interface ElementModel {
  /** `${id}:${generation}`; an id reused after erase gets a new generation. */
  readonly key: string
  readonly id: Id
  readonly kind: ElementKind
  readonly role: ElementRole
  /** Board box at creation. */
  readonly box: Rect
  readonly panel: number
  /** Ink in element-local coordinates (origin = box top-left), in reveal order. */
  readonly inks: readonly Ink[]
  readonly sheet?: SheetLayout
  readonly reveal: RevealMode
  readonly color: ColorToken
  /** Smallest font size used (reports). */
  readonly minSize?: number
  /** Plain content for reports, citations and moments. */
  readonly text: string
  /** Addressable parts, element-local rects. */
  readonly parts: Readonly<Record<string, Rect>>
  /** Frame (axes id) for plots, geometry and frame-relative shapes. */
  readonly frame?: Id
  readonly frameMap?: FrameMap
  /** Annotation target element id. */
  readonly target?: Id
  readonly members?: readonly Id[]
  /** Scene parameters this element reads; geometry is rebuilt when they change. */
  readonly params?: readonly string[]
  readonly rebuild?: (params: Readonly<Record<string, number>>, env?: RebuildEnv) => SolvedGeometry
  /** Plot expressions (for {el, x} targets). */
  readonly plotSpec?: { readonly y?: string; readonly x?: string; readonly yt?: string }
  /** A dot shape (trace targets). */
  readonly dot?: boolean
  /** Which shape a shape element is: a highlight fills a closed one inside its outline and runs along an open one. */
  readonly shape?: ShapeKind
  /** Sampled path for `trace` (board units). */
  readonly trail?: readonly Vec2[]
  /** Geometry facts for constructions (frame units). */
  readonly geo?: GeoValue
  /** Kept from a previous scene (visible from the start, never revealed). */
  readonly kept?: boolean
  /** Written by Citer, not the model: the scene's title (see sceneTitle in accept.ts). */
  readonly byCiter?: true
  /** The cells a shape fills (board rect as parseCells gives it): writing in them is its label. */
  readonly cells?: Rect
}

/** Solved together: local ink, its current board-space bounds and the evidence derived from it. */
export type SolvedGeometry = Pick<ElementModel, 'inks' | 'box' | 'text' | 'trail' | 'geo' | 'parts'>

/** Frame-time environment for parameter-driven rebuilds of plots and constructions. */
export interface RebuildEnv {
  frame(id: Id): FrameMap | undefined
  geo(id: Id): GeoValue | undefined
  setGeo(id: Id, value: GeoValue): void
}

/** Solved construction in frame units. */
export type GeoValue =
  | { readonly type: 'point'; readonly p: Vec2 }
  | { readonly type: 'line'; readonly a: Vec2; readonly b: Vec2; readonly extent: 'segment' | 'line' | 'ray' }
  | { readonly type: 'circle'; readonly c: Vec2; readonly r: number }
  | { readonly type: 'polygon'; readonly points: readonly Vec2[]; readonly names: readonly Id[] }
  | { readonly type: 'angle'; readonly vertex: Vec2; readonly a: Vec2; readonly b: Vec2 }

/** One timed effect. `beat`/`action` tie it to a scheduled action; `rel` offsets inside the action in ms. */
export type TrackBody =
  | { readonly kind: 'reveal'; readonly key: string; readonly mode: RevealMode }
  | { readonly kind: 'erase'; readonly keys: readonly string[]; readonly sweep: Rect }
  | { readonly kind: 'move'; readonly key: string; readonly from: Rect; readonly to: Rect }
  | { readonly kind: 'morph'; readonly key: string; readonly next: string }
  | { readonly kind: 'focus'; readonly keys: readonly string[] | null }
  | { readonly kind: 'pointer'; readonly to: Vec2 | null; readonly tap: boolean }
  | { readonly kind: 'camera'; readonly to: Rect }
  | { readonly kind: 'param'; readonly name: string; readonly from: number; readonly to: number }
  | { readonly kind: 'trace'; readonly key: string; readonly along: string }

export type TrackSpec = TrackBody & {
  readonly beat: number
  readonly action: number
  /** Start and end offsets inside the action, ms; default the whole action. */
  readonly rel?: readonly [number, number | null]
}

export type Track = TrackSpec & { readonly start: number; readonly end: number }

export interface Narration {
  /** Spoken text with cue marks removed. */
  readonly text: string
  readonly cues: readonly { readonly name: string; readonly offset: number }[]
  /** Sentence ranges `[start, end)` in `text`. */
  readonly sentences: readonly (readonly [number, number])[]
}

export interface BeatModel {
  readonly id: Id
  readonly index: number
  readonly spec: BeatSpec
  readonly resolved: ResolvedBeat
  readonly narration: Narration
  readonly then: BeatThen
  readonly chapter?: string
  /** Element keys created in this beat. */
  readonly created: readonly string[]
}

export interface SceneModel {
  readonly id: Id
  readonly index: number
  readonly title: string
  readonly spec: SceneSpec
  readonly elements: ReadonlyMap<string, ElementModel>
  readonly beats: readonly BeatModel[]
  readonly tracks: readonly TrackSpec[]
  readonly initial: { readonly camera: Rect; readonly params: Readonly<Record<string, number>>; readonly kept: readonly string[] }
  /** Converted v4 board (read-only, no narration). */
  readonly legacy?: boolean
  /** A focus ends at a question, a wait and the scene's end (Era.endsFocus). */
  readonly endsFocus?: true
  /** Some beats were recomputed because their pinned meta was missing or invalid. */
  readonly recomputed?: boolean
}

/** Pure sample of a scene at one time; renderers only read this (plus the scene model). */
export interface FrameItem {
  /** Frozen rows and their annotations, sampled together to use the same scroll and reveal. */
  readonly sheet?: ElementOp
  readonly key: string
  /** 0–1 reveal progress (1 = fully drawn). */
  readonly reveal: number
  /** 0–1 eraser progress over the item (1 = gone). */
  readonly erase: number
  /** Eraser front x in board units while erasing. */
  readonly eraseFront?: number
  readonly box: Rect
  readonly opacity: number
  readonly morph?: { readonly next: string; readonly p: number }
  /** Geometry rebuilt for animated parameters or traced dots. */
  readonly inks?: readonly Ink[]
  /** Current description when the solved construction changed. */
  readonly text?: string
  /** Parameter values the rebuilt `inks` were made for; equal values mean equal inks. */
  readonly inkRev?: string
  /** Element is static (fully revealed, not moving); renderers may cache it. */
  readonly settled: boolean
}

export interface FrameState {
  readonly t: number
  readonly beat: number
  readonly camera: Rect
  readonly pointer: { readonly at: Vec2; readonly tap: number; readonly alpha: number; readonly writing: boolean } | null
  readonly eraser: { readonly at: Vec2; readonly alpha: number } | null
  readonly focus: readonly string[] | null
  readonly params: Readonly<Record<string, number>>
  readonly items: readonly FrameItem[]
}
