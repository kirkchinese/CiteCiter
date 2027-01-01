/**
 * Model-facing lecture protocol: what `board_lecture` accepts, what the engine resolves and pins in the tool result
 * `meta`, and the portable lecture document. All coordinates are board units: panel 1 spans 1600×900, x right, y down.
 */
import type { CodeScene, CodeShot, CodeSlice } from '../code/types.ts'

/** Model-chosen id: a letter, then letters, digits, '_' or '-', at most 32 characters. */
export type Id = string
/** Board units, or frame units when an element names a `frame`. */
export type Vec2 = readonly [x: number, y: number]
/** `[x, y, w, h]` in board units. */
export type Rect = readonly [x: number, y: number, w: number, h: number]

export type ColorToken = 'chalk' | 'yellow' | 'pink' | 'blue' | 'green' | 'orange' | 'red' | 'dim'
export type SizeToken = 'xs' | 's' | 'm' | 'l' | 'xl'
export type FontToken = 'hand' | 'print' | 'mono'
export type StrokeToken = 'thin' | 'normal' | 'bold'
export type LayoutTemplate = 'full' | 'title-main' | 'title-2col' | 'title-main-side' | 'grid-2x2'
export type Speed = 'instant' | 'fast' | 'normal' | 'slow'
export type Dir8 = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
export type Anchor = 'center' | 'top' | 'bottom' | 'left' | 'right' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
export type Align = 'start' | 'center' | 'end'
/** Names a `[[cue]]` in the same beat's narration; numbers match `[[1]]`. */
export type CueRef = string | number

/** Object form of a target: an element plus an optional part, substring, image point or frame point. */
export interface TargetObject {
  readonly el?: Id
  /** TeX `\part` name, list item `3`, table `r2c3`/`r2`, code `L4`/`L4-L6`, polygon side `AB`, vertex id. */
  readonly part?: string
  /** Substring of a text element. */
  readonly text?: string
  /** Occurrence of `text`, 1-based. */
  readonly nth?: number
  /** Crop-local point in an image, [0,1]². */
  readonly uv?: Vec2
  /** Crop-local rectangle in an image: [u0, v0, u1, v1]. */
  readonly uvRect?: readonly [number, number, number, number]
  /**
   * With `el` (an axes id), a point in its units. Alone, the parsed form of a bare `[x, y]`: a board point, or a point
   * of the axes the element being made names with `frame`.
   */
  readonly xy?: Vec2
  /** Point on a plot at this x. */
  readonly x?: number
  /** A region of the scene. */
  readonly region?: Id
  /** A board rectangle. */
  readonly rect?: Rect
}

/** What an action or placement points at: `"id"`, `"id#part"` or an object. */
export type TargetRef = string | TargetObject

export interface PlacementSpec {
  /** Region id; elements stack top-down in it. Default: the scene's main region. */
  readonly in?: Id
  /** Grid cells, `"B2:H4"`, or `"B2:H4@2"` on panel 2. */
  readonly cells?: string
  /** Absolute position of `anchor` (default topLeft); axes units when the element names a `frame`. */
  readonly pos?: Vec2
  readonly anchor?: Anchor
  readonly below?: Id
  readonly above?: Id
  readonly rightOf?: Id
  readonly leftOf?: Id
  /** Label placement next to a target in direction `dir`. */
  readonly near?: TargetRef
  readonly dir?: Dir8
  readonly gap?: number
  readonly align?: Align
  readonly w?: number
  readonly h?: number
}

export interface StyleSpec {
  readonly color?: ColorToken
  /** Size token or font size in units, 24–120. */
  readonly size?: SizeToken | number
  readonly font?: FontToken
  readonly stroke?: StrokeToken
  readonly dash?: boolean
  readonly fill?: ColorToken | 'none'
}

export interface AxisSpec {
  readonly range: readonly [number, number]
  readonly step?: number
  readonly label?: string
  /** Keeps its range, draws nothing: no line, ticks, numbers, label or grid lines of its own. */
  readonly hidden?: boolean
}

export interface AxesSpec {
  readonly x: AxisSpec
  readonly y: AxisSpec
  readonly grid?: boolean
  /** Uniform scale on both axes (geometry). */
  readonly equal?: boolean
  /** Frame only: nothing is drawn. */
  readonly hidden?: boolean
}

/** A frame coordinate: a number or an expression of scene parameters. */
export type Coord = number | string

/** One geometric construction; positions are solved by the engine in the element's frame. */
export type GeoSpec =
  | { readonly point: readonly [Coord, Coord] }
  | { readonly segment: readonly [Id, Id] }
  | { readonly line: readonly [Id, Id] }
  | { readonly ray: readonly [Id, Id] }
  | { readonly polygon: readonly Id[] }
  | { readonly circle: { readonly center: Id; readonly through?: Id; readonly r?: number } }
  | { readonly midpoint: readonly [Id, Id] }
  | { readonly intersect: readonly [string, string]; readonly pick?: 0 | 1 }
  | { readonly perpendicular: { readonly through: Id; readonly to: string } }
  | { readonly parallel: { readonly through: Id; readonly to: string } }
  | { readonly foot: { readonly from: Id; readonly to: string } }
  | { readonly angle: readonly [Id, Id, Id]; readonly right?: boolean; readonly value?: boolean }
  | { readonly on: string; readonly t: Coord }

export type ShapeKind = 'line' | 'arrow' | 'doubleArrow' | 'rect' | 'circle' | 'ellipse' | 'polygon' | 'polyline' | 'path' | 'brace' | 'dot'

/** Image reference agreed with the reader: a Topic-local logged attachment or an authorized document crop. */
export type ImageRef = { readonly asset: string } | { readonly citation: string }

/** Exactly one content key decides the kind. */
export interface ElementSpec extends PlacementSpec, StyleSpec {
  readonly id?: Id
  readonly text?: string
  readonly math?: string
  readonly list?: readonly string[]
  readonly ordered?: boolean
  readonly code?: string
  /** Frozen source rows. Only the code compiler may supply these. */
  readonly sheet?: CodeSlice
  readonly lang?: string
  readonly table?: readonly (readonly string[])[]
  readonly header?: boolean
  readonly shape?: ShapeKind
  readonly points?: readonly Vec2[]
  readonly d?: string
  readonly r?: number
  readonly from?: TargetRef
  readonly to?: TargetRef
  readonly label?: string
  readonly axes?: AxesSpec
  /** y as an expression of x. */
  readonly plot?: string
  readonly param?: { readonly x: string; readonly y: string; readonly t: readonly [number, number] }
  readonly domain?: readonly [number, number]
  readonly geo?: GeoSpec
  /**
   * Axes element whose units plots, geo and this element's points, from/to and near points, pos, a circle's r and
   * path data use. Shapes are cut off at the axes like plots.
   */
  readonly frame?: Id
  readonly svg?: string
  readonly image?: ImageRef
  readonly fit?: 'contain' | 'cover'
  readonly group?: readonly Id[]
}

export type MarkStyle = 'underline' | 'circle' | 'box' | 'highlight' | 'strike' | 'check' | 'cross' | 'brace'
export type ActionOp = 'write' | 'draw' | 'show' | 'mark' | 'arrow' | 'point' | 'focus' | 'move' | 'morph' | 'erase' | 'camera' | 'set' | 'trace' | 'wait'

export interface ActionSpec {
  readonly op: ActionOp
  /** write, draw, show */
  readonly el?: ElementSpec
  /** mark, point ("off"), move, morph, camera ("reset", "panel:N", region id), trace */
  readonly target?: TargetRef
  /** focus ("off"), erase ("all", "region:<id>") */
  readonly targets?: readonly TargetRef[] | string
  readonly as?: MarkStyle
  readonly from?: TargetRef
  readonly to?: TargetRef
  readonly bend?: number
  readonly place?: PlacementSpec
  readonly into?: string
  readonly along?: string
  readonly param?: string
  readonly value?: number
  readonly zoom?: number
  readonly tap?: boolean
  readonly ms?: number
  /** Id of a created annotation (mark, arrow). */
  readonly id?: Id
  readonly label?: string
  readonly color?: ColorToken
  readonly at?: CueRef
  readonly with?: boolean
  readonly speed?: Speed
  readonly dur?: number
}

export interface CheckSpec {
  readonly ask: string
  /** 2–5 choices. */
  readonly choices?: readonly string[]
  /** Index into choices. */
  readonly answer?: number
  readonly explain?: string
  readonly hint?: string
}

export type BeatThen = 'go' | 'wait' | { readonly check: CheckSpec }

export interface BeatSpec {
  /** Absolute editor state, from the code compiler only. */
  readonly code?: CodeShot
  /** Default `b<n>`, numbered across the scene. */
  readonly id?: Id
  /** Spoken narration with `[[cue]]` marks. */
  readonly say?: string
  readonly do?: readonly ActionSpec[]
  /** Silence after the beat in ms, default 400. */
  readonly pause?: number
  readonly then?: BeatThen
  /** Navigation label. */
  readonly chapter?: string
}

export interface SceneSpec {
  /** Part header, from the code compiler only. */
  readonly code?: CodeScene
  readonly title: string
  readonly layout?: LayoutTemplate
  readonly regions?: readonly { readonly id: Id; readonly cells: string }[]
  /** Element ids carried over from the previous scene. */
  readonly keep?: readonly Id[]
  readonly params?: Readonly<Record<string, number>>
}

/** Arguments of `board_lecture`. */
export interface BoardLectureArgs {
  /** Starts a new scene; omit to continue the current one. */
  readonly scene?: SceneSpec
  /** Drop this beat of the current scene and later ones before appending. */
  readonly replaceFrom?: Id
  /** 1–24 beats. */
  readonly beats: readonly BeatSpec[]
}

/** Arguments of `board_inspect`. */
export interface BoardInspectArgs {
  /** Addresses: "b4", "b4:start", "b4:2", "b4:50%", "end"; at most 4; default ["end"]. */
  readonly at?: readonly string[]
  /** Honored only for image-capable models with a connected page. */
  readonly images?: boolean
}

// ---------------------------------------------------------------- durable resolution (tool-result meta)

/** Model-invisible resolution of one accepted call. Replay trusts it after shape checks. */
export interface LectureCallMeta {
  readonly v: 1
  /** "lecture-engine@x.y.z" */
  readonly engine: string
  readonly timing: 1
  readonly scene: Id
  readonly newScene: boolean
  readonly replaceFrom?: Id
  /** Accepted prefix length of `beats`. */
  readonly accepted: number
  readonly beats: readonly ResolvedBeat[]
  /** Accepted board arguments of a code lecture. Replay never resolves code references again. */
  readonly compiled?: BoardLectureArgs
  /** Unambiguous repairs of model input, kept out of the visible transcript. */
  readonly repairs?: readonly string[]
}

/** Pinned layout and canonical timing of one accepted beat. */
export interface ResolvedBeat {
  readonly id: Id
  /** Canonical duration including the pause. */
  readonly ms: number
  readonly sayMs: number
  /** Cue name → ms from the beat start. */
  readonly cues: Readonly<Record<string, number>>
  /** `[start, end]` of each action in `do`, ms from the beat start. */
  readonly actions: readonly (readonly [start: number, end: number])[]
  /** Boxes of elements created in this beat, by element id. */
  readonly boxes: Readonly<Record<Id, Rect>>
  /** Destination boxes of `move` actions, by action index. */
  readonly moves?: Readonly<Record<string, Rect>>
  /** Camera at the end of the beat when it differs from the panel view. */
  readonly camera?: Rect
  readonly warnings?: readonly string[]
}

/** Timing of one beat once its narration source is known (canonical, TTS or a system voice). */
export interface BeatTiming {
  readonly beat: Id
  readonly source: 'canonical' | 'tts' | 'system-voice'
  readonly sayMs: number
  readonly cues: Readonly<Record<string, number>>
  /** `[offset in narration, ms]` word starts for karaoke subtitles. */
  readonly words?: readonly (readonly [offset: number, ms: number])[]
  readonly actions: readonly (readonly [number, number])[]
  readonly ms: number
}

/** One committed `board_lecture` call as stored in a Topic log: arguments plus the pinned result meta. */
export interface LectureCallRecord {
  readonly callId: string
  readonly args: unknown
  readonly meta?: unknown
}

/** Portable form for export, import and a standalone app. */
export interface LectureDocument {
  readonly format: 'citer-lecture'
  readonly version: 1
  readonly title: string
  readonly scenes: readonly {
    readonly spec: SceneSpec
    readonly beats: readonly BeatSpec[]
    readonly resolved: readonly ResolvedBeat[]
    /** Engine that made the scene, when it is an older one: the scene keeps its rules (see engine/era.ts). */
    readonly engine?: string
  }[]
  readonly assets: Readonly<Record<string, { readonly mediaType: string; readonly width: number; readonly height: number }>>
}
