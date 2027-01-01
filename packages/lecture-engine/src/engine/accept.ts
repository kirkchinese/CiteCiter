/**
 * The incremental validator and resolver. `acceptBeat` checks one beat against the current scene (shape, one content
 * key, references, cues, content, layout, timing, budgets), places and builds its elements, schedules its actions and
 * returns the next state plus the pinned resolution. `execute`, the live stream tap and replay all run this chain, so
 * a committed prefix equals what was played.
 */
import type { ActionSpec, ColorToken, Dir8, ElementSpec, Id, PlacementSpec, Rect, ResolvedBeat, SceneSpec, TargetRef, Vec2 } from '../protocol/types.ts'
import { ID_PATTERN, LIMITS } from '../protocol/limits.ts'
import { parseBeat, parseScene } from '../protocol/schema.ts'
import type { BeatModel, ElementKind, ElementModel, ElementRole, FrameMap, GeoValue, GlyphRun, Ink, RebuildEnv, RevealMode, TrackBody, TrackSpec } from './model.ts'
import type { EngineOptions, LectureState, LiveElement, SceneState } from './state.ts'
import { BOARD_H, BOARD_W, MARGIN, type RegionDef, insideMargin, panelOf, panelRect, parseCells, regionRect, sceneRegions } from '../layout/grid.ts'
import { type PlaceEnv, PlacementError, dirOf, place } from '../layout/place.ts'
import { eraOf } from './era.ts'
import { codeSizer, listSizer, mathSizer, substringRect, tableSizer, textSizer, type Built, type Sizer, type TextStyle } from './build-text.ts'
import { axesHidden, axesSizer, besideRect, clipToArea, endTangent, fillInk, fitLabel, frameMatrix, frameScale, frameToBoard, geoInks, imageSizer, inkBounds, insetPolygon, layoutLabel, localize, markInks, placeholderBuilt, plotInks, samplePlot, shapePaths, strokeInk, svgSizer, trailOf, type MarkKind } from './build-graphics.ts'
import { FONT_SIZES, fontSize, strokeWidth } from './style.ts'
import { type GeoEnv, angleDegrees, geoDependencies, geoParams, solveGeo } from '../geometry/geo.ts'
import { parseSvg } from '../geometry/svg-subset.ts'
import { compileExpression } from '../util/expr.ts'
import { arrowheadSegs, ellipseSegs, flatten, fmt, parsePath, pathBounds, polylineSegs, rectSegs, transformPath, type Mat, type Seg } from '../util/path.ts'
import { borderPoint, bottom, center, expand, roundRect, unionAll } from '../util/rect.ts'
import { narrationTiming, parseNarration, resolveThen } from '../timing/narration.ts'
import { type ScheduleItem, clampMs, cueKey, scheduleBeat } from '../timing/schedule.ts'
import { type MathProvider, textMathProvider } from '../math/provider.ts'
import { type TypesetResult, alignRuns, tidyTex, typeset } from '../text/typeset.ts'
import { OVERLAP_LIMIT } from '../layout/place.ts'
import { overlapRatio } from '../util/rect.ts'
import { layoutSheet } from './sheet.ts'

export class BeatError extends Error {
  readonly path: string
  constructor(path: string, message: string) {
    super(message)
    this.path = path
  }
}

const FULL_CAMERA: Rect = [0, 0, BOARD_W, BOARD_H]

/** A cue name: a number or a word starting with a letter. */
const CUE_NAME = /^(?:\d{1,2}|[A-Za-z][A-Za-z0-9_-]{0,31})$/u
const TEXT_KINDS = new Set<ElementKind>(['text', 'math', 'list', 'code', 'table'])
/** Kinds whose inside is meant to hold other content: a value in a box, a label on a plot or a picture. */
export const CONTAINERS: ReadonlySet<string> = new Set<ElementKind>(['shape', 'axes', 'plot', 'image', 'svg'])

/**
 * Whether an element is a line, arrow, polyline or brace, whose bounding box is mostly empty board.
 * @param model - the element.
 * @returns true for line-like shapes.
 */
export function isThin(model: { readonly kind: string; readonly text: string }): boolean {
  return model.kind === 'shape' && /^(?:line|arrow|doubleArrow|polyline|brace)\b/u.test(model.text)
}

// ---------------------------------------------------------------- scenes

/** Id of the title Citer writes: the model marks, points at, focuses, erases and keeps it like its own writing. */
export const TITLE_ID = 'title'
const TITLE_LAYOUTS: ReadonlySet<string> = new Set(['title-main', 'title-2col', 'title-main-side'])

/** A title as Citer compares and writes it: one line of text, bold markers off for the comparison only. */
const titleLine = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/gu, ' ').replace(/\s+/gu, ' ').trim()
const sameTitle = (a: string, b: string) => titleLine(a.replace(/\*\*/gu, '')) === titleLine(b.replace(/\*\*/gu, ''))

/**
 * Vertical extent of the ink of laid-out runs, [top, height] in their coordinates: text glyphs from 0.9 em above their
 * baseline to 0.2 em below it, where the handwriting's strokes are, not its 1.35 em line box; formula glyphs by their
 * outline box. Content written into the second row of cells starts just below a title centred in its strip.
 */
function inkBand(runs: readonly GlyphRun[]): readonly [number, number] {
  let top = Infinity
  let bottom = -Infinity
  for (const run of runs) {
    for (const g of run.glyphs) {
      const size = g.text?.size ?? run.size
      const base = run.y + (g.text?.dy ?? 0)
      const [t, b] = g.v !== undefined ? [run.y + g.v[0], run.y + g.v[0] + g.v[1]] : [base - 0.9 * size, base + 0.2 * size]
      top = Math.min(top, t)
      bottom = Math.max(bottom, b)
    }
  }
  return top === Infinity ? [0, 0] : [top, bottom - top]
}

/** Where an element's ink stands on the board: glyphs by their ink band (see inkBand), strokes, fills and pictures by their bounds. */
function inkRect(model: ElementModel): Rect | null {
  const rects: Rect[] = []
  for (const ink of model.inks) {
    if (ink.t !== 'glyphs' || ink.run.glyphs.length === 0) continue
    const { run } = ink
    const first = run.glyphs[0]!
    const last = run.glyphs[run.glyphs.length - 1]!
    const [top, h] = inkBand([run])
    rects.push([model.box[0] + run.x + first.x, model.box[1] + top, last.x + last.w - first.x, h])
  }
  const rest = inkBounds(model.inks.filter(ink => ink.t !== 'glyphs'))
  if (rest !== null) rects.push([model.box[0] + rest[0], model.box[1] + rest[1], rest[2], rest[3]])
  return unionAll(rects)
}

/**
 * The scene's title, written by Citer in the `title` region of the title-* layouts. The model names every scene and
 * picks these layouts for a title it then rarely writes, so boards opened on an empty band. Chalk and centred like a
 * heading, one line from the large size down to body size, then wrapped, at most two lines, always inside its strip;
 * a title that does not fit even so is not written, since cut or piled up it would read worse than none. Visible from
 * the scene's first moment at no cost in time. Code lectures draw their own heading.
 */
function sceneTitle(spec: SceneSpec, regions: ReadonlyMap<string, RegionDef>, math: MathProvider, strict: boolean): ElementModel | null {
  if (spec.code !== undefined || !TITLE_LAYOUTS.has(spec.layout ?? 'title-main')) return null
  const region = regions.get('title')?.rect
  if (region === undefined) return null
  const text = titleLine(spec.title)
  if (text === '') return null
  const lay = (size: number, maxWidth: number) => {
    for (const provider of [math, textMathProvider]) {
      try { return typeset(text, { font: 'hand', size, maxWidth, align: 'center', color: 'chalk', math: provider, ...(strict ? { strict } : {}) }) } catch (error) { if (!(error instanceof Error)) throw error /* TeX the title cannot hold: write it as text */ }
    }
    return null
  }
  const fits = (laid: TypesetResult) => laid.width <= region[2] + 0.5 && inkBand(laid.runs)[1] <= region[3] + 0.5
  // Larger than a line of body text in size l, so it reads as the heading.
  let size = 60
  let laid = lay(size, Infinity)
  while (laid !== null && !fits(laid) && size > FONT_SIZES.m) laid = lay(size = Math.max(FONT_SIZES.m, size - 2), Infinity)
  if (laid !== null && !fits(laid)) {
    laid = lay(size, region[2])
    while (laid !== null && (laid.lines > 2 || !fits(laid)) && size > LIMITS.minFontSize) laid = lay(size = Math.max(LIMITS.minFontSize, size - 2), region[2])
  }
  if (laid === null || laid.lines > 2 || !fits(laid)) return null
  const w = Math.ceil(laid.width + 1)
  // The box is the ink's band, so what stands just below the strip is not taken to overlap the title's line box.
  const [top, h] = inkBand(laid.runs)
  const box: Rect = [Math.round(region[0] + (region[2] - w) / 2), Math.round(region[1] + (region[3] - h) / 2), w, Math.ceil(h)]
  const runs = alignRuns(laid.runs, w, 'center').map(run => ({ ...run, y: run.y - top }))
  return {
    key: `${TITLE_ID}:0`, id: TITLE_ID, kind: 'text', role: 'content', box, panel: 1, reveal: 'write', color: 'chalk', text: laid.plain, parts: {},
    inks: runs.map(run => ({ t: 'glyphs', run, ms: 0 })), minSize: size, kept: true, byCiter: true,
  }
}

/**
 * Keys of an action, or of the element it makes, whose values name another element (`"id"`, `"id#part"` or
 * `{ el: "id" }`).
 */
const REFERENCE_KEYS: ReadonlySet<string> = new Set(['target', 'targets', 'from', 'to', 'near', 'below', 'above', 'rightOf', 'leftOf', 'group', 'el'])

/** Whether an action names element `id` as what it acts on or is placed by. */
function names(value: unknown, id: Id, key = ''): boolean {
  if (typeof value === 'string') return REFERENCE_KEYS.has(key) && value.split('#')[0] === id
  if (Array.isArray(value)) return value.some(v => names(v, id, key))
  if (value === null || typeof value !== 'object') return false
  return Object.entries(value).some(([k, v]) => names(v, id, k))
}

/**
 * Whether a scene's first beat writes its own title (in the title strip, by the id title, or the scene's title as text
 * anywhere) or puts something over the strip, by cells or a position. Actions up to that one that act on Citer's
 * title, such as erasing or marking it, find it instead: it then goes the usual way.
 */
function claimsTitle(scene: SceneState, actions: readonly ActionSpec[]): boolean {
  const title = scene.live.get(TITLE_ID)
  if (title?.model.byCiter !== true) return false
  const strip = scene.regions.get('title')?.rect
  const at = actions.findIndex(action => {
    if (action.op !== 'write' && action.op !== 'draw' && action.op !== 'show') return false
    const el = action.el
    if (el === undefined) return false
    if (el.id === TITLE_ID || el.in?.replace(/@1$/u, '') === 'title') return true
    if (el.text !== undefined && sameTitle(el.text, scene.spec.title)) return true
    if (strip === undefined) return false
    const cells = el.cells === undefined ? null : parseCells(el.cells)
    if (cells !== null && cells.panel === 1) {
      const top = Math.max(cells.rect[1], strip[1])
      const bottom = Math.min(cells.rect[1] + cells.rect[3], strip[1] + strip[3])
      if (bottom - top >= 20 && cells.rect[0] < strip[0] + strip[2] && cells.rect[0] + cells.rect[2] > strip[0]) return true
    }
    return el.pos !== undefined && el.frame === undefined && el.pos[0] >= strip[0] - 10 && el.pos[0] <= strip[0] + strip[2] && el.pos[1] >= strip[1] - 10 && el.pos[1] < strip[1] + strip[3]
  })
  return at >= 0 && !actions.slice(0, at + 1).some(action => names(action, TITLE_ID))
}

/** The scene as it would have begun without Citer's title. */
function withoutTitle(scene: SceneState): SceneState {
  const title = scene.live.get(TITLE_ID)!
  const live = new Map(scene.live)
  live.delete(TITLE_ID)
  const elements = new Map(scene.elements)
  elements.delete(title.key)
  const generations = new Map(scene.generations)
  generations.delete(TITLE_ID)
  return { ...scene, live, elements, generations, initial: { ...scene.initial, kept: scene.initial.kept.filter(k => k !== title.key) } }
}

/**
 * Start a new scene (clean board except `keep`).
 * @param engine - engine that made the scene's first call when it is replayed; the scene keeps that engine's rules.
 * @param math - typesets `$…$` in the title Citer writes.
 */
export function startScene(lecture: LectureState, spec: SceneSpec, engine?: string, math?: MathProvider): LectureState {
  const previous = lecture.scenes[lecture.scenes.length - 1]
  const era = eraOf(engine)
  const { regions, main } = sceneRegions(spec, era.margin)
  const live = new Map<Id, LiveElement>()
  const elements = new Map<string, ElementModel>()
  const generations = new Map<Id, number>()
  const geo = new Map<Id, GeoValue>()
  const kept: string[] = []
  for (const id of spec.keep ?? []) {
    const el = previous?.live.get(id)
    if (el === undefined) continue
    const model: ElementModel = { ...el.model, box: el.box, kept: true }
    // An old element keeps where its engine had put it into the next old scene, so that scene's erases find it too.
    live.set(id, { id, key: el.key, box: el.box, model, ...(el.was !== undefined && era.frameByNumbers && previous!.era.frameByNumbers ? { was: el.was } : {}) })
    elements.set(el.key, model)
    generations.set(id, previous!.generations.get(id) ?? 0)
    const value = previous!.geo.get(id)
    if (value !== undefined) geo.set(id, value)
    kept.push(el.key)
  }
  const title = era.writesTitle && !live.has(TITLE_ID) ? sceneTitle(spec, regions, math ?? textMathProvider, era.typography) : null
  if (title !== null) {
    live.set(TITLE_ID, { id: TITLE_ID, key: title.key, box: title.box, model: title })
    elements.set(title.key, title)
    generations.set(TITLE_ID, 0)
    kept.push(title.key)
  }
  // Kept writing that stands only on another panel is where the scene opens, or nobody would see it.
  const panels = new Set([...live.values()].filter(el => el.model.byCiter !== true).map(el => panelOf(el.box)))
  const camera = era.fillCells && panels.size === 1 && !panels.has(1) ? panelRect([...panels][0]!) : FULL_CAMERA
  const params = { ...(spec.params ?? {}) }
  const scene: SceneState = {
    id: `s${lecture.scenes.length + 1}`,
    index: lecture.scenes.length + 1,
    spec,
    regions,
    main,
    cursors: new Map(),
    live,
    generations,
    elements,
    geo,
    beats: [],
    tracks: [],
    prior: [],
    camera,
    params,
    pointer: null,
    panels: era.fillCells ? Math.max(1, ...panels) : 1,
    auto: 0,
    endMs: 0,
    initial: { camera, params, kept },
    recomputed: false,
    era,
  }
  return { scenes: [...lecture.scenes, scene] }
}

/** Drop beat `beatId` and later beats of the current scene. */
export function truncateScene(lecture: LectureState, beatId: Id): LectureState | null {
  const scene = lecture.scenes[lecture.scenes.length - 1]
  if (scene === undefined) return null
  const index = scene.beats.findIndex(b => b.id === beatId)
  if (index < 0) return null
  const before = scene.prior[index]!
  return { scenes: [...lecture.scenes.slice(0, -1), before] }
}

// ---------------------------------------------------------------- draft

interface ActionResult {
  readonly natural: number
  readonly tracks: readonly (TrackBody & { readonly rel?: readonly [number, number | null] })[]
}

class Draft {
  readonly live: Map<Id, LiveElement>
  readonly generations: Map<Id, number>
  readonly elements: Map<string, ElementModel>
  readonly geo: Map<Id, GeoValue>
  readonly cursors: Map<string, number>
  camera: Rect
  params: Record<string, number>
  pointer: Vec2 | null
  panels: number
  auto: number
  readonly warnings: string[] = []
  /** Plain facts for the model that ask for no correction, such as writing that went on on another panel. */
  readonly notes: string[] = []
  readonly created: string[] = []
  readonly boxes: Record<Id, Rect> = {}
  readonly moves: Record<string, Rect> = {}
  readonly scene: SceneState
  readonly options: EngineOptions
  readonly pinned: ResolvedBeat | undefined
  readonly beat: number
  /** Cells of the boxes this beat draws, so text written into them before the box is its label too. */
  boxCells: readonly Rect[] = []
  /** An action of this first beat so far acted on Citer's title, which must then stay. */
  titleNamed = false
  /** Key of Citer's title when writing of this first beat landed on its ink and it gave way. */
  titleGone: string | null = null

  constructor(scene: SceneState, options: EngineOptions, beat: number, pinned: ResolvedBeat | undefined) {
    this.scene = scene
    this.options = options
    this.beat = beat
    this.pinned = pinned
    this.live = new Map(scene.live)
    this.generations = new Map(scene.generations)
    this.elements = new Map(scene.elements)
    this.geo = new Map(scene.geo)
    this.cursors = new Map(scene.cursors)
    this.camera = scene.camera
    this.params = { ...scene.params }
    this.pointer = scene.pointer
    this.panels = scene.panels
    this.auto = scene.auto
  }

  get math() { return this.options.math ?? textMathProvider }
  get cameraPanel(): number { return panelOf(this.camera) }

  /**
   * Writing of the first beat whose ink lands on the ink of Citer's title is the model's own heading, however it was
   * placed: the title gives way as if it had never been written, and no overlap is reported.
   * @returns the warnings to keep.
   */
  givesWay(model: ElementModel, warnings: readonly string[]): readonly string[] {
    const title = this.live.get(TITLE_ID)
    if (this.beat !== 0 || this.titleNamed || title?.model.byCiter !== true || model.byCiter === true) return warnings
    const a = inkRect(model)
    const b = inkRect(title.model)
    if (a === null || b === null || overlapRatio(a, b) <= OVERLAP_LIMIT) return warnings
    this.live.delete(TITLE_ID)
    this.elements.delete(title.key)
    this.generations.delete(TITLE_ID)
    this.titleGone = title.key
    return warnings.filter(w => !w.endsWith(` overlaps ${TITLE_ID}`))
  }

  visibleIds(): string {
    const ids = [...this.live.keys()].filter(id => !id.startsWith('_'))
    return ids.length === 0 ? 'nothing yet' : ids.join(', ')
  }

  need(id: Id, path: string): LiveElement {
    const el = this.live.get(id)
    if (el === undefined) throw new BeatError(path, `"${id}" is not on the board (visible: ${this.visibleIds()})`)
    return el
  }

  nextKey(id: Id): string {
    const generation = (this.generations.get(id) ?? -1) + 1
    this.generations.set(id, generation)
    return `${id}:${generation}`
  }

  autoId(prefix: string): Id {
    this.auto += 1
    return `_${prefix}${this.auto}`
  }

  env(): PlaceEnv {
    const scene = this.scene
    return {
      regionRect: name => regionRect(scene.regions, name),
      main: scene.main,
      margin: scene.era.margin,
      ...(scene.era.fillCells ? { columns: true } : {}),
      cursor: key => this.cursors.get(key),
      obstacles: exclude => [...this.live.values()].filter(el => !exclude.has(el.id) && (el.model.role === 'content' || el.model.role === 'frame') && el.model.kind !== 'group' && !(el.model.frame !== undefined && exclude.has(el.model.frame))).map(el => ({
        id: el.id,
        box: el.box,
        ...(el.id.startsWith('_') ? { label: unnamed(el.model.kind, el.model.text) } : {}),
        ...(CONTAINERS.has(el.model.kind) ? { container: true } : {}),
        ...(isThin(el.model) ? { thin: true } : {}),
      })),
      annotations: exclude => [...this.live.values()].filter(el => !exclude.has(el.id) && (el.model.role === 'annotation' || el.model.role === 'member') && el.model.kind !== 'axes').map(el => ({ id: el.id, box: el.box })),
      liveBox: id => this.live.get(id)?.box,
      panel: this.cameraPanel,
    }
  }

  geoEnv(): GeoEnv {
    return { get: id => this.geo.get(id) }
  }

  frameOf(id: Id, path: string): { readonly el: LiveElement; readonly map: FrameMap } {
    const el = this.need(id, path)
    if (el.model.kind !== 'axes' || el.model.frameMap === undefined) throw new BeatError(path, `"${id}" is a ${el.model.kind}, not an axes frame`)
    return { el, map: currentFrame(el) }
  }

  /**
   * Key of the next creation of `id` in this beat inside `boxes`: the id itself, then `id~2`, `id~3`… when the beat
   * erases and writes the same id again, so each creation replays with its own pinned box.
   */
  pinKey(id: Id): string {
    const n = (this.#made.get(id) ?? 0) + 1
    return n === 1 ? id : `${id}~${n}`
  }

  /** Pinned box of the next creation of `id`, when replaying a committed beat. */
  pinnedBox(id: Id): Rect | undefined {
    const key = this.pinKey(id)
    // Own entries only: an id such as "constructor" must not read Object.prototype as a pinned box.
    return this.pinned !== undefined && Object.hasOwn(this.pinned.boxes, key) ? this.pinned.boxes[key] : undefined
  }

  readonly #made = new Map<Id, number>()

  /** @param pin - the pinned box the replay kept in its resolution while the element took the box its geometry gives. */
  add(model: ElementModel, flow: string | undefined, pin?: Rect): LiveElement {
    // The title Citer writes takes none of the model's places.
    if ([...this.live.values()].filter(el => el.model.byCiter !== true).length >= LIMITS.liveElements) throw new BeatError('', `the board holds at most ${LIMITS.liveElements} elements; erase some first`)
    const live: LiveElement = { id: model.id, key: model.key, box: model.box, model, ...(flow === undefined ? {} : { flow }), ...(pin === undefined ? {} : { was: pin }) }
    this.live.set(model.id, live)
    this.elements.set(model.key, model)
    this.created.push(model.key)
    this.boxes[this.pinKey(model.id)] = pin ?? model.box
    this.#made.set(model.id, (this.#made.get(model.id) ?? 0) + 1)
    if (model.geo !== undefined) this.geo.set(model.id, model.geo)
    this.panels = Math.max(this.panels, model.panel)
    if (this.panels > LIMITS.panels) throw new BeatError('', `a scene has at most ${LIMITS.panels} panels`)
    return live
  }
}

/** Frame map of an axes element at its current box (moves shift the frame). */
export function currentFrame(el: LiveElement): FrameMap {
  const map = el.model.frameMap!
  const sx = el.model.box[2] === 0 ? 1 : el.box[2] / el.model.box[2]
  const sy = el.model.box[3] === 0 ? 1 : el.box[3] / el.model.box[3]
  const [ax, ay, aw, ah] = map.area
  return { ...map, area: [el.box[0] + (ax - el.model.box[0]) * sx, el.box[1] + (ay - el.model.box[1]) * sy, aw * sx, ah * sy] }
}

// ---------------------------------------------------------------- targets

interface Resolved {
  readonly rect: Rect
  readonly point: Vec2
  readonly el?: LiveElement
  readonly side?: readonly [Vec2, Vec2]
  readonly label: string
  /** A point in axes units: a shape drawn to it ends there, not short of it. */
  readonly exact?: true
  /** The target is the whole element, not a part, a substring or a point of it. */
  readonly whole?: true
  /** The structural part the target names (a table cell, row or column, a code line, a list item). */
  readonly part?: string
  /** A rect the model gave (a board rect, a region, part of an image): a highlight covers exactly it. */
  readonly cover?: true
}

function partRect(el: LiveElement, local: Rect): Rect {
  const sx = el.model.box[2] === 0 ? 1 : el.box[2] / el.model.box[2]
  const sy = el.model.box[3] === 0 ? 1 : el.box[3] / el.model.box[3]
  return [el.box[0] + local[0] * sx, el.box[1] + local[1] * sy, local[2] * sx, local[3] * sy]
}

function glyphRuns(model: ElementModel) {
  return model.inks.flatMap(ink => ink.t === 'glyphs' ? [ink.run] : [])
}

/** Number of addressable code lines (`L1`…`Ln` parts); 0 for elements without lines. */
function lineCount(parts: Readonly<Record<string, Rect>>): number {
  let count = 0
  while (parts[`L${count + 1}`] !== undefined) count += 1
  return count
}

function resolvePart(d: Draft, el: LiveElement, part: string, path: string): Resolved {
  const label = `${el.id}#${part}`
  const value = el.model.geo
  if (value?.type === 'polygon' && el.model.frame !== undefined) {
    const frame = d.live.get(el.model.frame)
    const idx = value.names.findIndex((n, i) => part === n + value.names[(i + 1) % value.names.length]! || part === value.names[(i + 1) % value.names.length]! + n)
    if (idx >= 0 && frame !== undefined) {
      const map = currentFrame(frame)
      const a = frameToBoard(map, value.points[idx]!)
      const b = frameToBoard(map, value.points[(idx + 1) % value.points.length]!)
      const rect: Rect = [Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.abs(b[0] - a[0]) + 12, Math.abs(b[1] - a[1]) + 12]
      return { rect, point: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], el, side: [a, b], label }
    }
  }
  const parts = el.model.parts
  const own = (name: string): Rect | undefined => Object.hasOwn(parts, name) ? parts[name] : undefined
  const name = own(part) !== undefined ? part : part.replace(/^#/u, '')
  const direct = own(name)
  if (direct !== undefined) { const rect = partRect(el, direct); return { rect, point: center(rect), el, label, part: name } }
  const range = /^L(\d{1,4})\s*-\s*L?(\d{1,4})$/u.exec(part)
  const lines = lineCount(parts)
  if (range !== null && lines > 0) {
    // Model-given bounds: check them against the element's real lines before iterating.
    const from = Number(range[1])
    const to = Number(range[2])
    if (from < 1 || to < from || to > lines) throw new BeatError(path, `"${el.id}" has lines L1-L${lines}; "${part}" is outside them`)
    const rects: Rect[] = []
    for (let i = from; i <= to; i += 1) { const r = parts[`L${i}`]; if (r !== undefined) rects.push(r) }
    const u = unionAll(rects)
    if (u !== null) { const rect = partRect(el, u); return { rect, point: center(rect), el, label } }
  }
  if (/^\d+$/u.test(part) && parts[`L${part}`] !== undefined) { const rect = partRect(el, parts[`L${part}`]!); return { rect, point: center(rect), el, label } }
  // A structural part takes precedence over the shorthand for visible text.
  if (part !== '' && TEXT_KINDS.has(el.model.kind) && el.model.kind !== 'math') {
    const local = substringRect(glyphRuns(el.model), el.model.text, part)
    if (local !== null) { const rect = partRect(el, local); return { rect, point: center(rect), el, label } }
  }
  const names = Object.keys(parts)
  if (value?.type === 'polygon') names.push(...value.names.map((n, i) => n + value.names[(i + 1) % value.names.length]!))
  const hint = names.length > 0
    ? ` (parts: ${names.slice(0, 16).join(', ')})`
    : el.model.kind === 'shape' && /polygon|polyline/u.test(el.model.text)
      // Sides have names only when the vertices do: a geo polygon over named points.
      ? '; a shape has no named sides: build it from geo points with {"polygon":["A","B","C"]} to target sides like "tri#AB", or target the whole shape'
      : '; it has no parts: target the whole element'
  throw new BeatError(path, `"${el.id}" has no part "${part}"${hint}`)
}

/**
 * Resolve a target to board geometry.
 * @param frame - axes of the element being made: a bare `[x, y]` is in its units.
 */
function resolveTarget(d: Draft, ref: TargetRef, path: string, frame?: FrameMap): Resolved {
  if (typeof ref === 'string') {
    const hash = ref.indexOf('#')
    const id = hash < 0 ? ref : ref.slice(0, hash)
    if (id.startsWith('region:')) return resolveTarget(d, { region: id.slice(7) }, path)
    const el = d.need(id, path)
    if (hash >= 0) return resolvePart(d, el, ref.slice(hash + 1), path)
    return { rect: el.box, point: center(el.box), el, label: id, whole: true }
  }
  if (ref.region !== undefined) {
    const name = /@\d$/u.test(ref.region) ? ref.region : `${ref.region}@${d.cameraPanel}`
    const r = regionRect(d.scene.regions, name)
    if (r === null) throw new BeatError(path, `region "${ref.region}" does not exist (regions: ${[...d.scene.regions.keys()].join(', ')})`)
    return { rect: r.rect, point: center(r.rect), label: `region ${ref.region}`, cover: true }
  }
  if (ref.rect !== undefined) return { rect: ref.rect, point: center(ref.rect), label: 'rect', cover: true }
  if (ref.el === undefined && ref.xy !== undefined) {
    // A bare [x, y]: a board point, or a point of the axes the element names with "frame".
    const p: Vec2 = frame === undefined ? ref.xy : frameToBoard(frame, ref.xy)
    return { rect: [p[0] - 4, p[1] - 4, 8, 8], point: p, label: `(${fmt(ref.xy[0])}, ${fmt(ref.xy[1])})`, ...(frame === undefined ? {} : { exact: true as const }) }
  }
  if (ref.el === undefined) throw new BeatError(path, 'a target object needs "el", "region", "rect" or "xy"')
  const el = d.need(ref.el, `${path}.el`)
  if (ref.xy !== undefined) {
    if (el.model.kind !== 'axes') throw new BeatError(path, `"xy" needs an axes element; "${el.id}" is a ${el.model.kind}`)
    const p = frameToBoard(currentFrame(el), ref.xy)
    return { rect: [p[0] - 4, p[1] - 4, 8, 8], point: p, el, label: `${el.id}(${fmt(ref.xy[0])}, ${fmt(ref.xy[1])})`, exact: true }
  }
  if (ref.x !== undefined) {
    const spec = el.model.plotSpec
    if (el.model.kind !== 'plot' || spec?.y === undefined || el.model.frame === undefined) throw new BeatError(path, `"x" needs a y = f(x) plot; "${el.id}" is a ${el.model.kind}`)
    const frame = d.need(el.model.frame, path)
    const y = compileExpression(spec.y, ['x', ...Object.keys(d.params)]).evaluate({ ...d.params, x: ref.x })
    if (!Number.isFinite(y)) throw new BeatError(path, `plot "${el.id}" is not defined at x = ${fmt(ref.x)}`)
    const p = frameToBoard(currentFrame(frame), [ref.x, y])
    return { rect: [p[0] - 4, p[1] - 4, 8, 8], point: p, el, label: `${el.id}(x = ${fmt(ref.x)})`, exact: true }
  }
  if (ref.uv !== undefined || ref.uvRect !== undefined) {
    const image = el.model.inks.find(i => i.t === 'image' || i.t === 'placeholder')
    if (image === undefined || (image.t !== 'image' && image.t !== 'placeholder')) throw new BeatError(path, `"uv" needs an image; "${el.id}" is a ${el.model.kind}`)
    const r = partRect(el, image.rect)
    if (ref.uv !== undefined) {
      const p: Vec2 = [r[0] + ref.uv[0] * r[2], r[1] + ref.uv[1] * r[3]]
      return { rect: [p[0] - 4, p[1] - 4, 8, 8], point: p, el, label: `${el.id} uv` }
    }
    const [u0, v0, u1, v1] = ref.uvRect!
    const rect: Rect = [r[0] + Math.min(u0, u1) * r[2], r[1] + Math.min(v0, v1) * r[3], Math.abs(u1 - u0) * r[2], Math.abs(v1 - v0) * r[3]]
    return { rect, point: center(rect), el, label: `${el.id} region`, cover: true }
  }
  if (ref.text !== undefined) {
    const local = substringRect(glyphRuns(el.model), el.model.text, ref.text, ref.nth ?? 1)
    if (local === null) throw new BeatError(path, `"${el.id}" does not contain "${ref.text}"${(ref.nth ?? 1) > 1 ? ` ${ref.nth} times` : ''}`)
    const rect = partRect(el, local)
    return { rect, point: center(rect), el, label: `"${ref.text}" in ${el.id}` }
  }
  if (ref.part !== undefined) return resolvePart(d, el, ref.part, path)
  return { rect: el.box, point: center(el.box), el, label: el.id, whole: true }
}

/** Preferred label direction: outward from a polygon side or away from the other points of a frame. */
function preferredDir(d: Draft, target: Resolved): Dir8 | undefined {
  if (target.side !== undefined && target.el?.model.geo?.type === 'polygon' && target.el.model.frame !== undefined) {
    const frame = d.live.get(target.el.model.frame)
    if (frame !== undefined) {
      const map = currentFrame(frame)
      const pts = target.el.model.geo.points.map(p => frameToBoard(map, p))
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
      return dirOf(target.point[0] - cx, target.point[1] - cy)
    }
  }
  const model = target.el?.model
  if (model?.geo?.type === 'point' && model.frame !== undefined) {
    const others = [...d.live.values()].filter(e => e.model.frame === model.frame && e.model.geo?.type === 'point' && e.id !== model.id)
    if (others.length === 0) {
      const frame = d.live.get(model.frame)
      if (frame !== undefined) { const [fx, fy] = center(currentFrame(frame).area); if (Math.hypot(target.point[0] - fx, target.point[1] - fy) > 1) return dirOf(target.point[0] - fx, target.point[1] - fy) }
    }
    if (others.length > 0) {
      const cx = others.reduce((s, e) => s + center(e.box)[0], 0) / others.length
      const cy = others.reduce((s, e) => s + center(e.box)[1], 0) / others.length
      return dirOf(target.point[0] - cx, target.point[1] - cy)
    }
  }
  return undefined
}

// ---------------------------------------------------------------- elements

const CONTENT_KEYS = ['text', 'math', 'list', 'code', 'sheet', 'table', 'shape', 'axes', 'plot', 'geo', 'svg', 'image', 'group'] as const

function kindOf(el: ElementSpec, path: string): ElementKind {
  const present: string[] = CONTENT_KEYS.filter(k => el[k] !== undefined)
  if (el.param !== undefined && el.plot === undefined) present.push('plot')
  if (present.length !== 1) {
    if (present.length === 0 && el.points !== undefined) throw new BeatError(path, 'points need a shape (e.g. "shape": "polygon") or a frame plot')
    throw new BeatError(path, present.length === 0 ? 'element needs one of text, math, list, code, table, shape, axes, plot, geo, svg, image, group' : `element has ${present.join(' and ')}; use exactly one content key per element`)
  }
  return present[0] as ElementKind
}

function placementOf(el: ElementSpec): PlacementSpec {
  const out: Record<string, unknown> = {}
  for (const key of ['in', 'cells', 'pos', 'anchor', 'below', 'above', 'rightOf', 'leftOf', 'near', 'dir', 'gap', 'align', 'w', 'h'] as const) if (el[key] !== undefined) out[key] = el[key]
  return out as PlacementSpec
}

const isTitleRegion = (d: Draft, el: ElementSpec): boolean => (el.in ?? '').replace(/@\d$/u, '') === 'title' && d.scene.regions.has('title')

interface Created {
  readonly model: ElementModel
  readonly flow?: string
  readonly natural: number
  readonly warnings: readonly string[]
  /** A pinned box this engine draws elsewhere; the resolution keeps it, so the replay still honors its pin. */
  readonly pin?: Rect
  /** Placed on another panel than the camera shows, as a full region or chain goes on: the camera pans there. */
  readonly pans?: true
  /** Plain facts for the model about where it went (see Draft.notes). */
  readonly notes?: readonly string[]
}

function checkTex(d: Draft, tex: string, path: string): void {
  for (const m of tex.matchAll(/\\part\{([^}]*)\}/gu)) {
    if (!/^[A-Za-z0-9_-]{1,24}$/u.test(m[1]!)) throw new BeatError(path, `\\part name "${m[1]}" must be letters, digits, "_" or "-"`)
  }
  try { d.math.layout(tex, true) } catch (error) { throw new BeatError(path, error instanceof Error ? error.message : String(error)) }
}

/**
 * Whether an element fills its place: placed only by cells, or only `in` a region the scene made of cells, in a scene
 * of an engine from 0.6 on. The big regions of the templates are no such place: filling half the board by accident
 * would be worse than a natural size.
 */
function fillsPlace(d: Draft, el: ElementSpec): boolean {
  if (!d.scene.era.fillCells) return false
  if (el.pos !== undefined || el.below !== undefined || el.above !== undefined || el.rightOf !== undefined || el.leftOf !== undefined || el.near !== undefined) return false
  if (el.cells !== undefined) return true
  const region = el.in?.replace(/@\d$/u, '')
  return region !== undefined && (d.scene.spec.regions ?? []).some(r => r.id === region)
}

function sizerFor(d: Draft, el: ElementSpec, kind: ElementKind, style: TextStyle, path: string): { readonly sizer: Sizer; readonly natural: (b: Built) => number; readonly gap: number; readonly fills?: true } {
  const lineGap = Math.max(16, 0.5 * 1.35 * style.size)
  const fills = fillsPlace(d, el)
  const filled = fills ? { fills: true as const } : {}
  switch (kind) {
    case 'text': {
      if ((el.text ?? '').includes('$')) for (const m of (el.text ?? '').matchAll(/\$([^$]+)\$/gu)) checkTex(d, m[1]!, `${path}.text`)
      return { sizer: textSizer(el.text!, style, d.math, el.w), natural: b => clampMs(b.revealMs, 300, 6000), gap: lineGap }
    }
    case 'math': {
      // A formula is TeX already; the delimiters a model writes around it as in prose would be drawn.
      const tex = d.scene.era.typography ? tidyTex(bareTex(el.math!)) : el.math!
      checkTex(d, tex, `${path}.math`)
      const layout = d.math.layout(tex, true)
      // Smaller than 60 % of its size the board does not write it: wider than the board even then, half of it is lost.
      if (d.scene.era.typography && layout.width * style.size * 0.6 > BOARD_W - 2 * d.scene.era.margin) {
        throw new BeatError(`${path}.math`, `the formula is ${Math.round(layout.width * style.size)} wide, more than the board holds even written smaller; write long words as text, which wraps, with $…$ around the formula parts, or split it`)
      }
      return { sizer: mathSizer(layout, tex, style), natural: b => clampMs(b.revealMs, 300, 6000), gap: lineGap }
    }
    case 'list': return { sizer: listSizer(el.list!, el.ordered === true, style, d.math), natural: b => clampMs(b.revealMs, 300, 6000), gap: lineGap }
    case 'code': {
      const lines = el.code!.split('\n').length
      if (lines > LIMITS.codeLines) throw new BeatError(`${path}.code`, `code has ${lines} lines; at most ${LIMITS.codeLines}`)
      return { sizer: codeSizer(el.code!, el.lang ?? '', style), natural: b => clampMs(b.revealMs, 300, 6000), gap: lineGap }
    }
    case 'table': return { sizer: tableSizer(el.table!, el.header === true, style, d.math), natural: b => clampMs(b.revealMs, 300, 6000), gap: lineGap }
    case 'axes': {
      const fine = d.scene.era.fitsAxes
      if (fine) {
        for (const axis of ['x', 'y'] as const) {
          const [a, b] = el.axes![axis].range
          const span = Math.abs(b - a)
          const size = Math.max(Math.abs(a), Math.abs(b))
          // A span too large to be a number, or lost in the size of its ends, would come out as no axis at all.
          if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(span) || (span > 0 && span < size * 1e-9)) {
            throw new BeatError(`${path}.axes.${axis}.range`, `axis ${axis} from ${a} to ${b} cannot be drawn; give ends whose difference is a finite number not lost in their size`)
          }
        }
      }
      const sizer = axesSizer(el.axes!, style.color, strokeWidth(el.stroke, 'thin'), 24, { ...(el.w === undefined ? {} : { w: el.w }), ...(el.h === undefined ? {} : { h: el.h }) }, d.math, fills, fine)
      const [x0, x1] = el.axes!.x.range
      const [y0, y1] = el.axes!.y.range
      if (x0 === x1 || y0 === y1) throw new BeatError(`${path}.axes`, 'axis ranges need two different numbers')
      return { sizer, natural: () => axesHidden(el.axes!) ? 0 : 900, gap: 24, ...filled }
    }
    case 'svg': {
      let doc
      try { doc = parseSvg(el.svg!) } catch (error) { throw new BeatError(`${path}.svg`, error instanceof Error ? error.message : String(error)) }
      for (const w of doc.warnings) d.warnings.push(w)
      return { sizer: svgSizer(doc, false, style.color, { ...(el.w === undefined ? {} : { w: el.w }), ...(el.h === undefined ? {} : { h: el.h }) }, fills), natural: b => clampMs(b.revealMs * 0.6 + 150, 600, 5000), gap: 24, ...filled }
    }
    case 'image': {
      const ref = el.image!
      const resolved = d.options.images?.(ref) ?? null
      const name = 'asset' in ref ? ref.asset : ref.citation
      if (resolved === null) {
        if (d.options.images !== undefined) throw new BeatError(`${path}.image`, `image "${name}" is not available in this conversation`)
        const w = el.w ?? 480
        const h = el.h ?? 320
        return { sizer: { natural: () => [w, h], build: (bw, bh) => placeholderBuilt(`image ${name}`, bw, bh) }, natural: () => 300, gap: 24 }
      }
      return { sizer: imageSizer(resolved.key, resolved.width, resolved.height, el.fit ?? 'contain', { ...(el.w === undefined ? {} : { w: el.w }), ...(el.h === undefined ? {} : { h: el.h }) }, fills), natural: () => 300, gap: 24, ...filled }
    }
    case 'shape': {
      const shape = el.shape!
      // A line or arrow given only a place runs across it; it has no points of its own to draw.
      const across = shape === 'line' || shape === 'arrow' || shape === 'doubleArrow'
      const w = el.w ?? (el.r !== undefined ? el.r * 2 : shape === 'dot' ? 14 : shape === 'circle' ? 120 : 240)
      const h = el.h ?? (el.r !== undefined ? el.r * 2 : shape === 'dot' ? 14 : shape === 'circle' ? 120 : across ? 24 : 150)
      const sw = strokeWidth(el.stroke)
      // Placed by cells, a shape with an area fills them, a circle is the largest one in them, a line runs across;
      // w, h and r still win, and a dot stays a dot.
      const area = shape === 'rect' || shape === 'ellipse' || shape === 'circle'
      const fill = fills && el.r === undefined && (across ? el.w === undefined : area && (el.w === undefined || el.h === undefined))
      const natural = (maxW: number, maxH: number): readonly [number, number] => {
        const fw = Number.isFinite(maxW) ? maxW : w
        const fh = Number.isFinite(maxH) ? maxH : h
        if (!fill) return [w, h]
        if (across) return [el.w ?? fw, h]
        if (shape === 'circle') { const dia = Math.min(el.w ?? fw, el.h ?? fh); return [dia, dia] }
        return [el.w ?? fw, el.h ?? fh]
      }
      const fitted = d.scene.era.fillCells
      return {
        sizer: {
          natural,
          build(bw, bh) {
            const { segs } = across ? { segs: polylineSegs([[sw / 2, bh / 2], [bw - sw / 2, bh / 2]]) } : shapePaths(shape, [], [sw / 2, sw / 2, bw - sw, bh - sw], el.r, undefined)
            const fill = el.fill !== undefined && el.fill !== 'none' ? el.fill : undefined
            const inks: Ink[] = shape === 'dot' ? [{ t: 'fill', d: polyD(segs), color: style.color, ms: 120 }] : [strokeInk(segs, sw, style.color, { ...(el.dash === true ? { dash: true } : {}), ...(fill === undefined ? {} : { fill }) })]
            const head = Math.max(14, sw * 3.2)
            if (shape === 'arrow' || shape === 'doubleArrow') inks.push(strokeInk(arrowheadSegs(bw - sw / 2, bh / 2, 0, head), sw, style.color))
            if (shape === 'doubleArrow') inks.push(strokeInk(arrowheadSegs(sw / 2, bh / 2, Math.PI, head), sw, style.color))
            if (el.label !== undefined && shape !== 'dot') {
              const size = fontSize(el.size, 's')
              // Inside a shape with an area the label fits its box: wrapped, then smaller (an ellipse leaves less room).
              const room = shape === 'circle' || shape === 'ellipse' ? 0.7 : 1
              const label = fitted && area ? fitLabel(el.label, size, style.color, d.math, Math.max(size, bw * room - 2 * sw - 12), Math.max(size, bh * room - 2 * sw - 8), d.scene.era.typography) : { ...layoutLabel(el.label, size, style.color, d.math, d.scene.era.typography), fits: true }
              inks.push(...label.at((bw - label.width) / 2, (bh - label.height) / 2, 300))
              if (!label.fits) {
                const len = inks.reduce((s, i) => s + (i.t === 'stroke' ? i.length : 0), 0)
                return { inks, parts: {}, text: `${shape} "${el.label}"`, revealMs: len, warnings: ['its label does not fit inside it; give it more cells or write the label as its own text'] }
              }
            }
            const len = inks.reduce((s, i) => s + (i.t === 'stroke' ? i.length : 0), 0)
            return { inks, parts: {}, text: `${shape}${el.label === undefined ? '' : ` "${el.label}"`}`, revealMs: len }
          },
        },
        natural: b => clampMs(0.6 * b.revealMs + 150, 250, 3000),
        gap: 24,
        ...(fill ? { fills: true as const } : {}),
      }
    }
    default: throw new BeatError(path, `${kind} cannot be placed this way`)
  }
}

const polyD = (segs: readonly Seg[]): string => {
  let out = ''
  for (const s of segs) out += s[0] === 'Z' ? 'Z' : `${s[0]}${s.slice(1).map(v => fmt(v as number)).join(' ')}`
  return out
}

function baseModel(id: Id, key: string, kind: ElementKind, role: ElementRole, box: Rect, built: Built, reveal: RevealMode, color: ColorToken, extra: Partial<ElementModel> = {}): ElementModel {
  return {
    key, id, kind, role, box, panel: panelOf(box), inks: built.inks, reveal, color, text: built.text, parts: built.parts,
    ...(built.minSize === undefined ? {} : { minSize: built.minSize }),
    ...extra,
  }
}

/** Label glyph ink beside a board anchor, choosing a clear direction. */
function placeLabel(d: Draft, text: string, anchor: Rect, color: ColorToken, size: number, exclude: ReadonlySet<Id>, prefer: Dir8 | undefined, fixed: Dir8 | undefined, ticks: readonly Rect[] = []) {
  const { width: w, height: h, at } = layoutLabel(text, size, color, d.math, d.scene.era.typography)
  const first = fixed ?? prefer
  const order: Dir8[] = fixed !== undefined && ticks.length === 0 ? [fixed] : [...(first === undefined ? [] : [first]), 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'n']
  const env = d.env()
  const obstacles = [...env.obstacles(exclude), ...env.annotations(exclude)]
  let best: { box: Rect; score: number; dir: Dir8 } | null = null
  candidates: for (const gap of ticks.length === 0 ? [8] : [8, 24, 48, 72, 96, 120]) {
    for (const dir of order) {
      const box = besideRect(anchor, dir, w, h, gap)
      let score = 0
      for (const tick of ticks) if (overlapRatio(box, tick) > 0) score += 1
      for (const o of obstacles) score += overlapRatio(box, o.box)
      if (best === null || score < best.score - 1e-9) best = { box, score, dir }
      if (score <= OVERLAP_LIMIT) break candidates
    }
  }
  const chosen = best!
  return { inks: at(chosen.box[0], chosen.box[1]), at, box: chosen.box, dir: chosen.dir }
}

/** A live element after a move or a change: wherever an old engine had placed it, it is now where both place it. */
function withoutWas(el: LiveElement): LiveElement {
  if (el.was === undefined) return el
  const { was: _was, ...rest } = el
  return rest
}

/** Text of a scene made before 0.5 keeps the narrower bold of its engine, so it fits its pinned boxes. */
const legacyText = (d: Draft): { readonly legacyBold?: true; readonly strict?: true } => ({ ...(d.scene.era.legacyBold ? { legacyBold: true } : {}), ...(d.scene.era.typography ? { strict: true } : {}) })

/** A number as the model wrote it, to six significant digits: 0.00056 stays 0.00056, not the 0 two decimals give. */
const exact = (v: number): string => String(Number(v.toPrecision(6)))

/** `$…$`, `$$…$$`, `\(…\)` or `\[…\]` around the whole of a formula, taken off once; anything else stays as written. */
export function bareTex(tex: string): string {
  const t = tex.trim()
  for (const [open, close] of [['$$', '$$'], ['\\[', '\\]'], ['\\(', '\\)'], ['$', '$']] as const) {
    if (t.length <= open.length + close.length || !t.startsWith(open) || !t.endsWith(close)) continue
    // An escaped dollar at the end is the formula's own: `$5\$`.
    if (close.startsWith('$') && t[t.length - close.length - 1] === '\\') continue
    const inner = t.slice(open.length, t.length - close.length)
    // `$a$ = $b$` is two formulas of prose, not one in delimiters; a `$` inside braces belongs to \text{…}.
    if (open.startsWith('$') && dollarOutsideBraces(inner)) return tex
    return inner.trim() === '' ? tex : inner.trim()
  }
  return tex
}

/** Whether an unescaped `$` stands outside every brace group of `tex`. */
function dollarOutsideBraces(tex: string): boolean {
  let depth = 0
  for (let i = 0; i < tex.length; i += 1) {
    const ch = tex[i]
    if (ch === '\\') { i += 1; continue }
    if (ch === '{') depth += 1
    else if (ch === '}') depth = Math.max(0, depth - 1)
    else if (ch === '$' && depth === 0) return true
  }
  return false
}

/**
 * Name of an element written without an id, for warnings: its kind and the start of its text, plus how to fix it.
 * @param kind - element kind.
 * @param text - its text, TeX or summary.
 * @returns for example `text "c" (no id)`.
 */
function unnamed(kind: string, text: string): string {
  const one = text.replace(/\s+/gu, ' ').trim()
  return `${kind}${one === '' ? '' : ` ${JSON.stringify(one.length > 16 ? `${one.slice(0, 15)}…` : one)}`} (no id)`
}

/** A circle, ellipse or dot placed by `pos` in an axes: the point is its centre. */
function centredInFrame(el: ElementSpec): boolean {
  return el.frame !== undefined && el.pos !== undefined && el.points === undefined && el.from === undefined && el.to === undefined && el.d === undefined
    && (el.shape === 'circle' || el.shape === 'ellipse' || el.shape === 'dot')
}

/**
 * Whether a shape is drawn from its own coordinates (points, connectors, path data or a centre in an axes).
 * @param reading - how a call pinned before 0.4 reads its frame ({@link legacyReading}): its engine drew a shape
 * with only `to`, or with a centre in board units, at its place instead.
 */
function drawnFromPoints(el: ElementSpec, reading?: LegacyReading): boolean {
  if (reading !== undefined) return el.points !== undefined || el.from !== undefined || el.d !== undefined || (reading === 'axes' && centredInFrame(el))
  return el.points !== undefined || el.from !== undefined || el.to !== undefined || el.d !== undefined || centredInFrame(el)
}

/**
 * How a call made by an engine before 0.4 reads an element's `frame`, which those engines ignored for connector
 * points, path data, a radius and a position: `axes` when they are axes units after all, `board` when they keep the
 * picture that engine drew. Points were always axes units.
 */
type LegacyReading = 'axes' | 'board'

/** The 8×8 board rect earlier engines made of a bare `[x, y]`, as a point again; any other target as it is. */
function asPoint(ref: TargetRef | undefined): Vec2 | undefined {
  if (ref === undefined || typeof ref !== 'object' || ref.el !== undefined) return undefined
  if (ref.xy !== undefined) return ref.xy
  if (ref.rect !== undefined) return [ref.rect[0] + ref.rect[2] / 2, ref.rect[1] + ref.rect[3] / 2]
  return undefined
}

/**
 * Decide {@link LegacyReading} from the numbers. Coordinates within the axes' ranges, give or take one range width,
 * that would be a speck in the board's corner as board units (all below 40), and a radius within one range width
 * that would be under 4 board units, are axes units: the model meant the graph, as in the vanished ε band. Anything
 * else, an element mixing both, or ranges so large that both readings are possible, keeps the old picture.
 */
function legacyReading(d: Draft, el: ElementSpec): LegacyReading {
  const frame = el.frame === undefined ? undefined : d.live.get(el.frame)
  if (frame === undefined || frame.model.kind !== 'axes' || frame.model.frameMap === undefined) return 'board'
  const coords: Vec2[] = []
  const add = (p: Vec2 | undefined) => { if (p !== undefined) coords.push(p) }
  if (el.shape !== undefined) {
    if (el.from !== undefined || el.to !== undefined) { add(asPoint(el.from)); add(asPoint(el.to)) }
    else if (el.d !== undefined) {
      try { for (const s of parsePath(el.d)) for (let i = 1; i + 1 < s.length; i += 2) coords.push([s[i] as number, s[i + 1] as number]) } catch (error) { if (!(error instanceof Error)) throw error /* unreadable path data: its error comes later */ }
    } else if (el.points === undefined) add(el.pos)
  } else {
    add(el.pos)
    if (typeof el.near === 'object') add(asPoint(el.near))
  }
  const r = el.shape === 'circle' ? el.r : undefined
  if (coords.length === 0 && r === undefined) return 'axes'
  const map = currentFrame(frame)
  const [x0, x1] = [Math.min(map.x0, map.x1), Math.max(map.x0, map.x1)]
  const [y0, y1] = [Math.min(map.y0, map.y1), Math.max(map.y0, map.y1)]
  const [sx, sy] = [x1 - x0, y1 - y0]
  const inAxes = coords.every(([x, y]) => x >= x0 - sx && x <= x1 + sx && y >= y0 - sy && y <= y1 + sy) && (r === undefined || r <= Math.max(sx, sy))
  const onBoard = coords.some(([x, y]) => x >= MARGIN || y >= MARGIN) || (r !== undefined && r >= 4)
  return inAxes && !onBoard ? 'axes' : 'board'
}

/** The element without `frame`, as engines before 0.4 placed text and shapes given by a position. */
function withoutFrame(el: ElementSpec): ElementSpec {
  const copy: { -readonly [K in keyof ElementSpec]?: ElementSpec[K] } = { ...el }
  delete copy.frame
  return copy as ElementSpec
}

/** The axes an element names with `frame`. A stored lecture whose older engine ignored a wrong one keeps playing. */
function frameOfElement(d: Draft, el: ElementSpec, path: string, label: string, warnings: string[]): { readonly el: LiveElement; readonly map: FrameMap } | undefined {
  if (el.frame === undefined) return undefined
  try {
    return d.frameOf(el.frame, `${path}.frame`)
  } catch (error) {
    if (d.pinned === undefined || !(error instanceof BeatError)) throw error
    warnings.push(`${label}: ${error.message}; frame ignored`)
    return undefined
  }
}

const PLACEMENT_ONLY = ['in', 'cells', 'below', 'above', 'rightOf', 'leftOf', 'near', 'align', 'anchor', 'gap'] as const
const SHAPE_ONLY = ['points', 'd', 'r', 'from', 'to'] as const

/**
 * Keys an element accepts but does nothing with, each with what to write instead: the model must never believe that
 * something it asked for is on the board when it is not.
 * @returns warnings naming the element by `label`.
 */
function ignoredKeys(el: ElementSpec, kind: ElementKind, label: string, reading?: LegacyReading): string[] {
  const out: string[] = []
  const fixed = kind === 'plot' || kind === 'geo' || (kind === 'shape' && drawnFromPoints(el, reading))
  if (fixed) {
    const sized = kind === 'shape' && (el.shape === 'circle' || el.shape === 'ellipse')
    const keys = [...PLACEMENT_ONLY, ...(centredInFrame(el) ? [] : ['pos'] as const), ...(sized ? [] : ['w', 'h'] as const)].filter(k => el[k] !== undefined)
    if (keys.length > 0) out.push(`${label}: ${keys.join(', ')} ${keys.length === 1 ? 'does' : 'do'} nothing for a ${kind === 'shape' ? `${el.shape} drawn from its points` : `${kind} drawn in its frame`}; its coordinates place it`)
  }
  const labelled = el.label !== undefined || (el.geo !== undefined && 'angle' in el.geo && el.geo.value === true)
  if (el.size !== undefined && kind === 'axes') out.push(`${label}: axes write their ticks and labels at one size; leave out size, or write a larger label as its own text`)
  else if (el.size !== undefined && !labelled && (kind === 'shape' || kind === 'plot' || kind === 'geo')) {
    out.push(`${label}: size sets only the size of a label here; ${el.shape === 'dot' ? 'give r for a bigger dot' : el.geo !== undefined && 'point' in el.geo ? 'use stroke "bold" for a bigger point' : 'use stroke ("thin", "normal" or "bold") for the line'}`)
  }
  if (kind === 'shape' && el.shape === 'dot' && el.label !== undefined && !fixed) out.push(`${label}: a dot placed by cells or pos draws no label; give it points: [[x, y]] or write the label as its own element with near`)
  if (kind === 'shape' && el.points !== undefined && el.from !== undefined && el.to !== undefined) out.push(`${label}: points are not used when from and to are given; give one of them`)
  if (kind === 'shape' && fixed && el.shape === 'circle' && el.r !== undefined && (el.w !== undefined || el.h !== undefined)) out.push(`${label}: w and h are not used when r sizes the circle`)
  if (kind === 'shape' && fixed && el.shape === 'ellipse' && (el.points?.length ?? 0) === 2 && (el.w !== undefined || el.h !== undefined)) out.push(`${label}: w and h are not used for an ellipse drawn between two points`)
  if (el.label !== undefined && kind !== 'shape' && kind !== 'plot' && kind !== 'geo') out.push(`${label}: label is drawn by shapes, plots and geo only; write it as its own element with near`)
  if (kind !== 'shape') {
    const keys = SHAPE_ONLY.filter(k => el[k] !== undefined)
    if (keys.length > 0) out.push(`${label}: ${keys.join(', ')} belong to shapes; a ${kind} does not use ${keys.length === 1 ? 'it' : 'them'}`)
  } else if (fixed && el.r !== undefined && el.shape !== 'circle' && el.shape !== 'dot') out.push(`${label}: r sizes circles and dots; a ${el.shape} takes its size from its points`)
  if (kind === 'plot' && el.param !== undefined && el.domain !== undefined) out.push(`${label}: domain is for y(x) plots; a param curve runs over its t range`)
  if (kind === 'plot' && el.fill !== undefined && el.fill !== 'none') out.push(`${label}: a plot is not filled; shade an area with a polygon shape (points in the frame) and fill`)
  return out
}

/** Whether two boxes are the same place on the board, give or take a label that moved. */
function agrees(a: Rect, b: Rect): boolean {
  const tolerance = Math.max(16, 0.25 * Math.max(a[2], a[3], b[2], b[3]))
  const [ax, ay] = center(a)
  const [bx, by] = center(b)
  return Math.abs(ax - bx) <= tolerance && Math.abs(ay - by) <= tolerance && Math.abs(a[2] - b[2]) <= tolerance && Math.abs(a[3] - b[3]) <= tolerance
}

/**
 * Create an element. A call made before 0.4 reads its frame as {@link legacyReading} decides; if the new reading still
 * fails where its engine accepted the element, the element is made as that engine made it, so no beat is lost.
 */
function createElement(d: Draft, el: ElementSpec, op: 'write' | 'draw' | 'show', path: string): Created {
  if (!d.scene.era.frameByNumbers) return buildElement(d, el, op, path, undefined)
  const reading = el.frame === undefined ? 'board' : legacyReading(d, el)
  const fixedShape = el.shape !== undefined && (el.points !== undefined || el.from !== undefined || el.d !== undefined)
  const frameLive = el.frame !== undefined && d.live.get(el.frame)?.model.kind === 'axes'
  // Those engines ignored the frame of text and of shapes given by a position, and of any element whose frame is gone.
  // Read in the axes, the 8×8 board rect they made of a bare [x, y] is that point again.
  const point = (ref: TargetRef | undefined): TargetRef | undefined => {
    const p = typeof ref === 'object' && ref.rect !== undefined && ref.rect[2] === 8 && ref.rect[3] === 8 ? asPoint(ref) : undefined
    return p === undefined ? ref : { xy: p }
  }
  const spec = el.frame !== undefined && reading === 'board' && (!fixedShape || !frameLive) ? withoutFrame(el)
    : reading === 'axes' && (el.from !== undefined || el.to !== undefined) ? { ...el, ...(el.from === undefined ? {} : { from: point(el.from)! }), ...(el.to === undefined ? {} : { to: point(el.to)! }) }
    : el
  const auto = d.auto
  const generation = el.id === undefined ? undefined : d.generations.get(el.id)
  try {
    return buildElement(d, spec, op, path, reading)
  } catch (error) {
    if (!(error instanceof BeatError) || reading === 'board' || el.frame === undefined) throw error
    d.auto = auto
    if (el.id !== undefined) { if (generation === undefined) d.generations.delete(el.id); else d.generations.set(el.id, generation) }
    return buildElement(d, fixedShape && frameLive ? el : withoutFrame(el), op, path, 'board')
  }
}

function buildElement(d: Draft, el: ElementSpec, op: 'write' | 'draw' | 'show', path: string, reading: LegacyReading | undefined): Created {
  if (el.id !== undefined && d.live.has(el.id)) throw new BeatError(`${path}.id`, d.live.get(el.id)!.model.byCiter === true ? `"${el.id}" is the scene's title, which Citer wrote; erase it first or choose another id` : `"${el.id}" is already on the board; erase it first or choose another id`)
  const kind = kindOf(el, path)
  const id = el.id ?? d.autoId(kind[0]!)
  const key = d.nextKey(id)
  const pinnedBox = d.pinnedBox(id)
  const color: ColorToken = el.color ?? (kind === 'plot' ? 'blue' : 'chalk')
  const reveal: RevealMode = op === 'show' ? 'fade' : TEXT_KINDS.has(kind) ? 'write' : 'draw'
  const warnings: string[] = []
  // Warnings name elements by id; an element without one is named by its content, since the model cannot target it.
  const label = el.id ?? unnamed(kind, el.text ?? el.math ?? el.code ?? el.list?.join(' ') ?? el.label ?? '')
  const fillColor = el.fill ?? 'none'
  const sw = strokeWidth(el.stroke, kind === 'axes' ? 'thin' : 'normal')

  if (el.sheet) {
    const box = pinnedBox ?? [72, 160, 928, 700]
    const sheet = layoutSheet(el.sheet, box)
    const model: ElementModel = { id, key, kind, role: 'content', panel: 1, box, inks: [], reveal: 'fade', color, text: el.sheet.path, parts: {}, minSize: sheet.size, sheet }
    return { model, natural: 320, warnings }
  }

  // Group: logical container over live members.
  if (kind === 'group') {
    const members = el.group!.map((m, i) => d.need(m, `${path}.group[${i}]`))
    const box = roundRect(unionAll(members.map(m => m.box))!)
    const model: ElementModel = { key, id, kind, role: 'content', box: pinnedBox ?? box, panel: panelOf(box), inks: [], reveal: 'fade', color, text: `group ${el.group!.join(', ')}`, parts: {}, members: el.group! }
    return { model, natural: 0, warnings }
  }

  // Frame-bound or point-defined geometry: the geometry decides the box.
  warnings.push(...ignoredKeys(el, kind, label, reading))
  if (kind === 'plot' || kind === 'geo' || (kind === 'shape' && drawnFromPoints(el, reading))) {
    const fixed = createFixed(d, el, kind, id, key, color, reveal, sw, fillColor, path, pinnedBox, reading)
    return { ...fixed, warnings: [...warnings, ...fixed.warnings] }
  }
  if (kind === 'shape' && d.pinned === undefined && (el.shape === 'polygon' || el.shape === 'polyline' || el.shape === 'path')) {
    throw new BeatError(path, el.shape === 'path' ? 'path needs "d"' : `shape "${el.shape}" needs points`)
  }

  const size = fontSize(el.size, kind === 'code' || kind === 'table' ? 's' : isTitleRegion(d, el) ? 'l' : 'm')
  const style: TextStyle = { font: el.font ?? (kind === 'code' ? 'mono' : 'hand'), size, color, align: el.align ?? 'start', ...legacyText(d) }
  const { sizer, natural, gap, fills } = sizerFor(d, el, kind, style, path)
  let spec = placementOf(el)
  // With a frame, pos and a bare near point are in the axes' units, and the element goes with the axes.
  let frame = frameOfElement(d, el, path, label, warnings)
  const nearPoint = typeof spec.near === 'object' && spec.near.el === undefined && spec.near.xy !== undefined
  if (frame !== undefined && spec.pos === undefined && !nearPoint) {
    warnings.push(`${label}: "frame" places only pos and [x, y] points; give "pos": [x, y] in the units of axes "${frame.el.id}", or drop frame`)
    frame = undefined
  }
  const fine = d.scene.era.fitsAxes
  if (fine && spec.cells !== undefined && (spec.pos !== undefined || spec.below !== undefined || spec.above !== undefined || spec.rightOf !== undefined || spec.leftOf !== undefined)) {
    warnings.push(`${label}: it stands at its cells; cells decide before ${spec.pos !== undefined ? 'pos' : 'a relative place'}, so give one of them`)
  }
  if (fine && frame !== undefined && spec.cells === undefined) {
    // A point in axes units well beyond the axes puts the writing anywhere on the board, even on another panel.
    const at = spec.pos ?? (nearPoint && typeof spec.near === 'object' ? spec.near.xy : undefined)
    const { x0, x1, y0, y1 } = frame.map
    const [sx, sy] = [(x1 - x0) * 0.1, (y1 - y0) * 0.1]
    if (at !== undefined && (at[0] < x0 - sx || at[0] > x1 + sx || at[1] < y0 - sy || at[1] > y1 + sy)) {
      throw new BeatError(`${path}.${spec.pos !== undefined ? 'pos' : 'near'}`, `[${exact(at[0])}, ${exact(at[1])}] lies outside axes "${frame.el.id}" (x ${exact(x0)}..${exact(x1)}, y ${exact(y0)}..${exact(y1)}); give a point within them, or drop frame to place ${label} on the board`)
    }
  }
  if (frame !== undefined && spec.pos !== undefined) spec = { ...spec, pos: frameToBoard(frame.map, spec.pos) }
  let box: Rect
  let flow: string | undefined
  let pans = false
  const notes: string[] = []
  const env = d.env()
  // An older engine placed a framed pos in board units; replay keeps the pinned size at the point the axes give.
  const repin = pinnedBox !== undefined && frame !== undefined && spec.pos !== undefined
  if (pinnedBox !== undefined && !repin) {
    box = pinnedBox
    sizer.natural(box[2], box[3])
    const isFlow = spec.cells === undefined && spec.pos === undefined && spec.below === undefined && spec.above === undefined && spec.rightOf === undefined && spec.leftOf === undefined && spec.near === undefined
    if (isFlow) flow = `${(spec.in ?? d.scene.main).replace(/@\d$/u, '')}@${panelOf(box)}`
    // A below chain the engine went on with on a following panel (see continueBelow): the camera pans there again.
    // Cells and a position decide the place before below does, and never pan.
    if (spec.below !== undefined && spec.cells === undefined && spec.pos === undefined && env.columns === true) {
      const ref = env.liveBox(spec.below)
      if (ref !== undefined && panelOf(ref) !== panelOf(box)) pans = true
    }
  } else {
    let near: { rect: Rect; preferred?: Dir8 } | undefined
    const exclude = new Set<Id>([id])
    if (frame !== undefined) exclude.add(frame.el.id)
    if (spec.near !== undefined) {
      const target = resolveTarget(d, spec.near, `${path}.near`, frame?.map)
      if (target.el !== undefined) { exclude.add(target.el.id); if (target.el.model.frame !== undefined) exclude.add(target.el.model.frame) }
      const preferred = preferredDir(d, target)
      const anchor: Rect = target.side !== undefined ? [target.point[0] - 3, target.point[1] - 3, 6, 6] : target.rect
      near = { rect: anchor, ...(preferred === undefined ? {} : { preferred }) }
    }
    const measure = pinnedBox === undefined ? (w: number, h: number) => sizer.natural(w, h) : () => { sizer.natural(pinnedBox[2], pinnedBox[3]); return [pinnedBox[2], pinnedBox[3]] as const }
    try {
      // Graphics, and shapes that fill their place, scale to any width; those that fill it stand in its middle.
      const elastic = kind === 'axes' || kind === 'image' || kind === 'svg' || fills === true
      const centred = fills === true && kind !== 'axes'
      const inside = (kind === 'text' || kind === 'list' || kind === 'math') && d.scene.era.fillCells && spec.cells !== undefined ? labelRoom(d, spec.cells) : null
      const placed = place(env, { spec, natural: measure, gap, exclude, label, ...(near === undefined ? {} : { near }), ...(elastic ? { elastic } : {}), ...(centred ? { center: true } : {}), ...(inside === null ? {} : { inside }) })
      box = roundRect(placed.box)
      // Writing whose point lies in the axes but whose box reaches over their edge moves inward, where it is legible.
      if (fine && frame !== undefined && spec.pos !== undefined && spec.cells === undefined) {
        const [ax, ay, aw, ah] = frame.map.area
        const [px, py] = spec.pos
        if (px >= ax && px <= ax + aw && py >= ay && py <= ay + ah && box[2] <= aw && box[3] <= ah) {
          box = [Math.min(Math.max(box[0], ax), ax + aw - box[2]), Math.min(Math.max(box[1], ay), ay + ah - box[3]), box[2], box[3]]
        }
      }
      flow = placed.flow
      if (placed.pannedTo !== undefined && flow === undefined) pans = true
      if (pinnedBox === undefined) { warnings.push(...placed.warnings); notes.push(...(placed.notes ?? [])) }
    } catch (error) {
      if (error instanceof PlacementError) throw new BeatError(path, error.message)
      throw error
    }
  }
  const built = sizer.build(box[2], box[3])
  warnings.push(...(built.warnings ?? []).map(w => `${id}: ${w}`))
  const extra: Partial<ElementModel> = {}
  let role: ElementRole = 'content'
  if (kind === 'axes') {
    const frameMap = (sizer as ReturnType<typeof axesSizer>).frameFor(box)
    Object.assign(extra, { frameMap })
    role = 'frame'
    // Axes squeezed into a cell or two have no room for one readable tick (from engine 0.8).
    const [, , aw, ah] = frameMap.area
    // Only a drawn axis needs room along itself: a number line may be flat.
    if (fine && !axesHidden(el.axes!) && ((el.axes!.x.hidden !== true && aw < 60) || (el.axes!.y.hidden !== true && ah < 60))) warnings.push(`${label}: its plotting area is only ${Math.round(aw)}×${Math.round(ah)}, too small to read; give it more cells or a larger w and h`)
  }
  if (spec.near !== undefined) role = 'annotation'
  if (spec.near !== undefined && typeof spec.near === 'string') Object.assign(extra, { target: spec.near.split('#')[0]! })
  if (spec.near !== undefined && typeof spec.near === 'object' && spec.near.el !== undefined) Object.assign(extra, { target: spec.near.el })
  // An old scene's text and shapes given by a position were never part of their axes: they stay when the axes go.
  if (frame !== undefined && !d.scene.era.frameByNumbers) Object.assign(extra, { frame: frame.el.id })
  if (kind === 'shape' && el.shape !== undefined) Object.assign(extra, { shape: el.shape })
  if (fills === true && spec.cells !== undefined) {
    const c = parseCells(spec.cells)
    if (c !== null) {
      Object.assign(extra, { cells: c.rect })
      // A second box of the same shape on the same cells hides the first or doubles its outline (from engine 0.8).
      const same = fine ? [...d.live.values()].find(o => o.model.kind === kind && o.model.shape === el.shape && o.model.cells !== undefined && o.model.cells.every((v, i) => Math.abs(v - c.rect[i]!) < 0.5)) : undefined
      if (same !== undefined) warnings.push(`${label}: stands on the same cells as ${same.id.startsWith('_') ? `another ${el.shape ?? kind}` : same.id}; give it other cells, or erase the other first`)
    }
  }
  if (flow !== undefined) d.cursors.set(flow, Math.max(d.cursors.get(flow) ?? 0, bottom(box) + gap))
  const model = baseModel(id, key, kind, role, box, built, reveal, color, extra)
  const ms = op === 'show' ? 300 : natural(built)
  return { model, ...(flow === undefined ? {} : { flow }), natural: ms, warnings, ...(repin && pinnedBox !== undefined ? { pin: pinnedBox } : {}), ...(pans ? { pans: true as const } : {}), ...(notes.length > 0 ? { notes } : {}) }
}

/** @param reading - `board` draws a scene's old shape as its engine did: connectors, path data and radius on the board, uncut. */
function createFixed(d: Draft, el: ElementSpec, kind: ElementKind, id: Id, key: string, color: ColorToken, reveal: RevealMode, sw: number, fill: ColorToken | 'none', path: string, pinnedBox: Rect | undefined, reading?: LegacyReading): Created {
  const warnings: string[] = []
  const frame = el.frame === undefined ? undefined : d.frameOf(el.frame, `${path}.frame`)
  if ((kind === 'plot' || kind === 'geo') && frame === undefined) throw new BeatError(`${path}.frame`, `${kind} needs "frame": the id of an axes element`)
  const toBoard = (p: Vec2): Vec2 => frame === undefined ? p : frameToBoard(frame.map, p)
  const exclude = new Set<Id>([id, ...(frame === undefined ? [] : [frame.el.id])])
  const labelSizePx = fontSize(el.size, 'm')
  let inks: Ink[] = []
  let anchor: Rect
  let trail: Vec2[] | undefined
  let geo: GeoValue | undefined
  let params: string[] = []
  let rebuild: ((p: Readonly<Record<string, number>>, env?: RebuildEnv) => { readonly inks: readonly Ink[]; readonly trail?: readonly Vec2[]; readonly geo?: GeoValue; readonly parts?: Record<string, Rect>; readonly text?: string }) | undefined
  let natural = 500
  let text: string = kind
  let parts: Record<string, Rect> = {}
  let target: Id | undefined
  const style = { color, width: sw, dash: el.dash === true, fill, labelSize: labelSizePx }
  if (kind === 'plot') {
    const names = Object.keys(d.params)
    const f: { readonly y?: string; readonly x?: string; readonly yt?: string; readonly t?: readonly [number, number]; readonly domain?: readonly [number, number] } = el.plot !== undefined ? { y: el.plot, ...(el.domain === undefined ? {} : { domain: el.domain }) } : { x: el.param!.x, yt: el.param!.y, t: el.param!.t }
    try {
      if (f.y !== undefined) params = compileExpression(f.y, ['x', ...names]).vars.filter(v => v !== 'x')
      else params = [...compileExpression(el.param!.x, ['t', ...names]).vars, ...compileExpression(el.param!.y, ['t', ...names]).vars].filter(v => v !== 't')
    } catch (error) { throw new BeatError(`${path}.${el.plot !== undefined ? 'plot' : 'param'}`, error instanceof Error ? error.message : String(error)) }
    const map = frame!.map
    const sampled = samplePlot(map, f, d.params)
    if (sampled.lines.length === 0) throw new BeatError(`${path}.plot`, `the curve is not visible in the frame (check the expression and the axes ranges)`)
    inks = plotInks(sampled.lines, color, sw, el.dash === true)
    const total = inks.reduce((s, i) => s + (i.t === 'stroke' ? i.length : 0), 0)
    inks = inks.map(i => i.t === 'stroke' ? { ...i, ms: i.length / Math.max(1, total) * 1400 } : i)
    trail = sampled.lines.flat()
    anchor = inkBounds(inks)!
    natural = 1400
    text = el.plot !== undefined ? `y = ${el.plot}` : `x = ${el.param!.x}, y = ${el.param!.y}`
    let movingLabel: ((end: Vec2) => Ink[]) | undefined
    if (el.label !== undefined) {
      const last = trail[trail.length - 1]!
      const ticks = frame!.el.model.inks.flatMap(ink => {
        if (ink.t !== 'glyphs') return []
        const tick = partRect(frame!.el, expand(inkBounds([ink])!, 4))
        // A y(x) endpoint slides vertically. Pick one clear lane rather than switching sides during the tween.
        return params.length > 0 && f.y !== undefined ? [[tick[0], 0, tick[2], BOARD_H] as Rect] : [tick]
      })
      const placed = placeLabel(d, el.label, [last[0] - 4, last[1] - 4, 8, 8], color, labelSizePx, exclude, 'ne', el.dir, ticks)
      movingLabel = end => placed.at(placed.box[0] + end[0] - last[0], placed.box[1] + end[1] - last[1])
      inks.push(...placed.inks)
    }
    if (params.length > 0) {
      const frameId = frame!.el.id
      rebuild = (p, env) => {
        const fr = env?.frame(frameId) ?? map
        const lines = samplePlot(fr, f, p).lines
        const out = plotInks(lines, color, sw, el.dash === true)
        const end = lines[lines.length - 1]?.[lines[lines.length - 1]!.length - 1]
        if (movingLabel !== undefined && end !== undefined) out.push(...movingLabel(end))
        return { inks: out, trail: lines.flat() }
      }
    }
  } else if (kind === 'geo') {
    const spec = el.geo!
    const env = d.geoEnv()
    for (const dep of geoDependencies(spec)) {
      const base = dep.split('#')[0]!
      if (!d.geo.has(base) && !/^[A-Za-z]/u.test(dep)) throw new BeatError(`${path}.geo`, `"${dep}" does not exist`)
    }
    try { geo = solveGeo(spec, env, d.params) } catch (error) { throw new BeatError(`${path}.geo`, error instanceof Error ? error.message : String(error)) }
    try { params = geoParams(spec, d.params) } catch (error) { throw new BeatError(`${path}.geo`, error instanceof Error ? error.message : String(error)) }
    for (const dep of geoDependencies(spec)) {
      const depEl = d.live.get(dep.split('#')[0]!)
      if (depEl?.model.params !== undefined) params.push(...depEl.model.params)
    }
    params = [...new Set(params)]
    const map = frame!.map
    const g = geoInks(geo, map, style)
    inks = g.inks
    parts = g.parts
    anchor = g.anchor
    natural = geo.type === 'point' ? 300 : 500
    if (geo.type === 'line' || geo.type === 'circle') trail = trailOf(parsePath(inks[0]?.t === 'stroke' ? inks[0].d : 'M0 0'))
    const describe = (value: GeoValue) => value.type === 'point' ? `point (${fmt(value.p[0])}, ${fmt(value.p[1])})` : value.type === 'polygon' ? `polygon ${value.names.join(' ')}` : value.type === 'angle' ? `angle ${fmt(angleDegrees(value), 1)}°` : value.type
    text = describe(geo)
    const labelText = el.label ?? (geo.type === 'angle' && 'angle' in spec && spec.value === true ? `${fmt(angleDegrees(geo), 0)}°` : undefined)
    let label: ReturnType<typeof placeLabel> | undefined
    if (labelText !== undefined) {
      const prefer = geo.type === 'point' ? preferredDir(d, { rect: anchor, point: center(anchor), label: id, el: { id, key, box: anchor, model: { key, id, kind, role: 'member', box: anchor, panel: 1, inks: [], reveal, color, text, parts: {}, frame: frame!.el.id, geo } } }) : undefined
      label = placeLabel(d, labelText, anchor, color, labelSizePx, exclude, prefer, el.dir)
      inks.push(...label.inks)
    }
    if (params.length > 0) {
      const frameId = frame!.el.id
      rebuild = (p, renv) => {
        const fr = renv?.frame(frameId) ?? map
        const value = solveGeo(spec, { get: gid => renv?.geo(gid) ?? d.geo.get(gid) }, p)
        renv?.setGeo(id, value)
        // A point moved beyond the axes goes out of sight as a plotted curve does (from engine 0.8).
        const out = geoInks(value, fr, d.scene.era.fitsAxes ? { ...style, clip: true } : style)
        const extraInks = [...out.inks]
        // A point out of sight takes its label along (from engine 0.8).
        if (label !== undefined && (!d.scene.era.fitsAxes || out.inks.length > 0)) {
          const measured = el.label === undefined && value.type === 'angle'
            ? layoutLabel(`${fmt(angleDegrees(value), 0)}°`, labelSizePx, color, d.math, d.scene.era.typography) : undefined
          const b = besideRect(out.anchor, label.dir, measured?.width ?? label.box[2], measured?.height ?? label.box[3], 8)
          extraInks.push(...(measured ?? label).at(b[0], b[1]))
        }
        const curve = out.inks[0]
        return { inks: extraInks, parts: out.parts, geo: value, text: describe(value),
          ...(curve?.t === 'stroke' && (value.type === 'line' || value.type === 'circle') ? { trail: trailOf(parsePath(curve.d)) } : {}) }
      }
    }
  } else {
    // Shapes from points, connectors, path data or a centre. With a frame, every one of them is in the axes' units.
    const shape = el.shape!
    const map = frame?.map
    const name = el.id ?? unnamed(kind, shape)
    // Arrowhead size; connectors between things that stand close shrink it.
    let head = Math.max(14, sw * 3.2)
    /**
     * Points and outline. `inAxes` false reads connector points, path data and a centre in board units, as engines
     * before 0.4 did; only a stored lecture whose shape the axes would put out of sight is rebuilt that way.
     */
    const geometry = (inAxes: boolean): { readonly points: Vec2[]; readonly segs: Seg[] } => {
      const axes = inAxes ? map : undefined
      let points: Vec2[] = (el.points ?? []).map(p => toBoard(p))
      if (el.from !== undefined || el.to !== undefined) {
        if (el.from === undefined || el.to === undefined) throw new BeatError(path, 'connectors need both "from" and "to"')
        const a = resolveTarget(d, el.from, `${path}.from`, axes)
        const b = resolveTarget(d, el.to, `${path}.to`, axes)
        // A point in axes units is where the shape ends; an element or a board point keeps a gap before it.
        if (d.scene.era.fillCells) {
          const ends = connectorEnds(a, b, 8, shape === 'line' ? 0 : head)
          points = [ends.p0, ends.p1]
          if (shape !== 'line') head = ends.head
        } else points = [a.exact === true ? a.point : borderPoint(a.rect, b.point, 8), b.exact === true ? b.point : borderPoint(b.rect, a.point, 8)]
        target = a.el?.id
        if (a.el !== undefined) exclude.add(a.el.id)
        if (b.el !== undefined) exclude.add(b.el.id)
      } else if (points.length === 0 && el.d === undefined && el.pos !== undefined) points = [axes === undefined ? el.pos : frameToBoard(axes, el.pos)]
      return { points, segs: outline(points, axes) }
    }
    const outline = (points: readonly Vec2[], axes: FrameMap | undefined): Seg[] => {
      if (shape !== 'path' && points.length === 0) throw new BeatError(path, `shape "${shape}" needs points (or from/to)`)
      if ((shape === 'line' || shape === 'arrow' || shape === 'doubleArrow' || shape === 'brace' || shape === 'polyline') && points.length < 2) throw new BeatError(`${path}.points`, `shape "${shape}" needs at least two points`)
      if (shape === 'polygon' && points.length < 3) throw new BeatError(`${path}.points`, 'a polygon needs at least three points')
      if (pinnedBox === undefined) {
        if ((shape === 'brace' || shape === 'rect') && points.length !== 2) throw new BeatError(`${path}.points`, `${shape} takes exactly two points; give its two endpoints or opposite corners`)
        if (shape === 'circle' && points.length > 1) throw new BeatError(`${path}.points`, 'circle takes one center; use separate shapes for multiple points')
        if (shape === 'ellipse' && points.length > 2) throw new BeatError(`${path}.points`, 'ellipse takes one center point or two opposite corner points; use separate shapes for more')
        if (shape === 'path' && points.length > 0) throw new BeatError(`${path}.points`, 'path uses d, not points; use polyline to connect a list of points')
      }
      // A radius in board units where everything else is.
      const [sx, sy] = axes === undefined ? [1, 1] : frameScale(axes)
      const c = points[0]
      try {
        if (shape === 'path' && axes !== undefined) return transformPath(parsePath(el.d ?? 'M0 0'), frameMatrix(axes))
        if (shape === 'circle' && c !== undefined) {
          // r is in axes units, so on axes with unequal scales the circle is the ellipse those axes make of it, as a
          // geo circle or a plotted circle is; "equal" axes keep it round. Without r, w or h give its board diameter.
          const across = el.w ?? el.h
          const [rx, ry] = el.r !== undefined ? [el.r * sx, el.r * sy] : across !== undefined ? [across / 2, across / 2] : [60, 60]
          return ellipseSegs(c[0], c[1], rx, ry)
        }
        if (shape === 'ellipse' && points.length === 2) {
          const [a, b] = [points[0]!, points[1]!]
          return ellipseSegs((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2)
        }
        if (shape === 'ellipse' && c !== undefined && (el.w !== undefined || el.h !== undefined)) {
          const w = el.w ?? el.h! * 1.6
          const h = el.h ?? el.w! / 1.6
          return ellipseSegs(c[0], c[1], w / 2, h / 2)
        }
        return shapePaths(shape, points, null, el.r, el.d).segs
      } catch (error) { throw new BeatError(`${path}.d`, error instanceof Error ? error.message : String(error)) }
    }
    const old = reading === 'board'
    let { points, segs } = geometry(!old)
    let area: Seg[] | undefined
    let clipped = false
    if (map !== undefined && frame !== undefined && !old) {
      // Cut at the axes like a plot; a dot or a brace beside the axes is a marker, not part of the graph.
      // A path's Z closes only its own subpath (from engine 0.8); before, any Z closed all of them.
      const fine = d.scene.era.fitsAxes
      const closed = shape === 'polygon' || shape === 'rect' || shape === 'circle' || shape === 'ellipse' || (shape === 'path' && !fine && /z/iu.test(el.d ?? ''))
      const cut = shape === 'dot' || shape === 'brace' ? null : clipToArea(segs, map.area, closed)
      const b = pathBounds(segs)
      const [ax, ay, aw, ah] = map.area
      // A filled shape whose outline lies beyond the axes still shades them (from engine 0.8).
      const shades = fine && fill !== 'none' && cut?.fill !== undefined
      const outside = cut !== null ? cut.empty && !shades : b[0] > ax + aw + 1 || b[1] > ay + ah + 1 || b[0] + b[2] < ax - 1 || b[1] + b[3] < ay - 1
      if (outside) {
        const where = `axes "${frame.el.id}" (x ${exact(map.x0)}..${exact(map.x1)}, y ${exact(map.y0)}..${exact(map.y1)})`
        if (d.pinned === undefined) throw new BeatError(path, `${name} lies outside ${where}; with "frame" its points${shape === 'circle' && el.r !== undefined ? ' and r' : ''}${shape === 'path' ? ' and d' : ''} are in the axes' units`)
        // A stored lecture keeps what its engine drew: connector points, path data and a centre in board units.
        warnings.push(`${name} lies outside ${where}`)
        ;({ points, segs } = geometry(false))
      } else if (cut !== null && cut.clipped) {
        segs = cut.stroke
        clipped = true
        if (fill !== 'none') area = cut.fill
      }
    }
    const fillToken = fill === 'none' ? undefined : fill
    if (shape === 'dot') inks = [{ t: 'fill', d: polyD(segs), color, ms: 120 }]
    // A cut outline is open pieces; the part of its area inside the axes is filled on its own.
    else if (clipped) inks = [...(segs.length > 0 ? [strokeInk(segs, sw, color, el.dash === true ? { dash: true } : {})] : []), ...(area !== undefined && fillToken !== undefined ? [fillInk(area, fillToken, 0.22)] : [])]
    else inks = [strokeInk(segs, sw, color, { ...(el.dash === true ? { dash: true } : {}), ...(fillToken === undefined ? {} : { fill: fillToken }) })]
    // Arrowheads in axes are cut at their edge like the shaft (from engine 0.8).
    const headIn = (h: Seg[]): Seg[] => map !== undefined && frame !== undefined && !old && d.scene.era.fitsAxes ? clipToArea(h, map.area, false).stroke : h
    if ((shape === 'arrow' || shape === 'doubleArrow') && segs.length > 0) {
      const end = endTangent(segs)
      const tip = headIn(arrowheadSegs(end.x, end.y, end.angle, head))
      if (tip.length > 0) inks.push(strokeInk(tip, sw, color))
      if (shape === 'doubleArrow') {
        const start = endTangent(segs, true)
        const tail = headIn(arrowheadSegs(start.x, start.y, start.angle, head))
        if (tail.length > 0) inks.push(strokeInk(tail, sw, color))
      }
    }
    trail = trailOf(segs)
    anchor = inkBounds(inks)!
    const length = flatten(segs).length
    natural = shape === 'dot' ? 200 : clampMs(0.6 * length + 150, 250, 3000)
    text = `${shape}${el.label === undefined ? '' : ` "${el.label}"`}`
    if (el.label !== undefined) {
      if (shape === 'brace') {
        const a = points[0]!
        const b = points[1]!
        const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const depth = Math.max(16, Math.min(40, len * 0.08))
        const nx = -(b[1] - a[1]) / len
        const ny = (b[0] - a[0]) / len
        const tip: Rect = [mid[0] + nx * depth - 2, mid[1] + ny * depth - 2, 4, 4]
        const placed = placeLabel(d, el.label, tip, color, labelSizePx, exclude, dirOf(nx, ny), el.dir)
        inks.push(...placed.inks)
      } else if (shape === 'line' || shape === 'arrow' || shape === 'doubleArrow' || shape === 'polyline') {
        const ends = clipped ? trailOf(segs) : points
        const a = ends[0]!
        const b = ends[ends.length - 1]!
        const mid: Rect = [(a[0] + b[0]) / 2 - 2, (a[1] + b[1]) / 2 - 2, 4, 4]
        const placed = placeLabel(d, el.label, mid, color, labelSizePx, exclude, dirOf(-(b[1] - a[1]), b[0] - a[0]), el.dir)
        inks.push(...placed.inks)
      } else if (shape === 'dot') {
        const placed = placeLabel(d, el.label, anchor, color, labelSizePx, exclude, undefined, el.dir)
        inks.push(...placed.inks)
      } else {
        const label = layoutLabel(el.label, labelSizePx, color, d.math, d.scene.era.typography)
        const [cx, cy] = center(anchor)
        inks.push(...label.at(cx - label.width / 2, cy - label.height / 2, 300))
      }
    }
  }
  const bounds = inkBounds(inks) ?? anchor!
  const fresh = roundRect(expand(bounds, 2))
  // Geometry decides this box. A pin from an engine that drew it elsewhere (a frame it ignored) would leave marks,
  // pointing, focus and erasing at the old place.
  const box = pinnedBox !== undefined && agrees(pinnedBox, fresh) ? pinnedBox : fresh
  const local = localize(inks, box[0], box[1])
  const localParts = (source: Record<string, Rect>, origin: Rect) => Object.fromEntries(Object.entries(source).map(([k, r]) => [k, [r[0] - origin[0], r[1] - origin[1], r[2], r[3]] as Rect]))
  // In an old scene a shape given by a centre was drawn on its own, not as part of its axes, and lives on its own.
  const member = frame !== undefined && !(d.scene.era.frameByNumbers && centredInFrame(el))
  const role: ElementRole = member ? 'member' : target !== undefined ? 'annotation' : 'content'
  const model: ElementModel = {
    key, id, kind, role, box, panel: panelOf(box), inks: local, reveal, color, text, parts: localParts(parts, box),
    ...(member ? { frame: frame!.el.id } : {}),
    ...(target === undefined ? {} : { target }),
    ...(trail === undefined ? {} : { trail }),
    ...(geo === undefined ? {} : { geo }),
    ...(params.length > 0 && rebuild !== undefined ? { params, rebuild: (p: Readonly<Record<string, number>>, env?: RebuildEnv) => {
      const solved = rebuild!(p, env)
      const bounds = inkBounds(solved.inks)
      const current = bounds === null ? box : roundRect(expand(bounds, 2))
      return { ...solved, text: solved.text ?? text, box: current, parts: localParts(solved.parts ?? {}, current), inks: localize(solved.inks, current[0], current[1]) }
    } } : {}),
    ...(kind === 'plot' ? { plotSpec: el.plot !== undefined ? { y: el.plot } : { x: el.param!.x, yt: el.param!.y } } : {}),
    ...(kind === 'shape' && el.shape === 'dot' ? { dot: true } : {}),
    ...(kind === 'shape' && el.shape !== undefined ? { shape: el.shape } : {}),
  }
  if (kind === 'shape' || kind === 'plot') natural = reveal === 'fade' ? 300 : natural
  return { model, natural: reveal === 'fade' ? 300 : natural, warnings, ...(pinnedBox !== undefined && box !== pinnedBox ? { pin: pinnedBox } : {}) }
}

// ---------------------------------------------------------------- annotations

function createMark(d: Draft, action: ActionSpec, path: string): Created {
  const as: MarkKind = action.as ?? 'underline'
  if (action.target === undefined) throw new BeatError(`${path}.target`, 'mark needs a target')
  const target = resolveTarget(d, action.target, `${path}.target`)
  const id = action.id ?? d.autoId('m')
  if (d.live.has(id)) throw new BeatError(`${path}.id`, `"${id}" is already on the board`)
  const key = d.nextKey(id)
  const color: ColorToken = action.color ?? (as === 'check' ? 'green' : as === 'cross' || as === 'strike' ? 'red' : 'yellow')
  const width = strokeWidth('normal')
  const cover = as === 'highlight' && target.side === undefined ? highlightCover(target, color) : null
  const m = cover !== null ? { inks: cover, labelAnchor: target.rect, labelDir: 'ne' as const }
    : target.side !== undefined ? sideMarkInks(as, target.side, d, target, color, width)
    : markInks(as, target.rect, color, width, target.el?.model.kind === 'math', as === 'brace' && d.scene.era.fillCells ? roomBelow(d, target) : Infinity)
  const inks = [...m.inks]
  const exclude = new Set<Id>([id, ...(target.el === undefined ? [] : [target.el.id])])
  if (action.label !== undefined) inks.push(...placeLabel(d, action.label, m.labelAnchor, color, fontSize('s', 's'), exclude, m.labelDir, undefined).inks)
  const pinned = d.pinnedBox(id)
  const fresh = roundRect(expand(inkBounds(inks)!, 2))
  const box = pinned !== undefined && agrees(pinned, fresh) ? pinned : fresh
  const model: ElementModel = {
    key, id, kind: 'mark', role: 'annotation', box, panel: panelOf(box), inks: localize(inks, box[0], box[1]), reveal: 'draw', color,
    text: `${as} ${target.label}${action.label === undefined ? '' : ` "${action.label}"`}`, parts: {},
    ...(target.el === undefined ? {} : { target: target.el.id }),
  }
  return { model, natural: 450, warnings: [], ...(pinned !== undefined && box !== pinned ? { pin: pinned } : {}) }
}

/** Table parts a highlight covers between their grid lines: cells, rows and columns. */
const TABLE_PART = /^(?:r\d+c\d+|r\d+|c\d+)$/u

/** Band a highlight lays along a line or curve, as along a polygon side. */
function highlightBand(segs: readonly Seg[], color: ColorToken): Ink {
  const band = strokeInk(segs, 22, color)
  return band.t === 'stroke' ? { ...band, alpha: 0.38, ms: 450 } : band
}

/**
 * A highlight over the thing itself rather than a band behind a line of text: a shape, a table or a polygon inside
 * its outline (a closed path filled to its line), a band along a line, arrow or curve, a disc around a dot, a table
 * cell, row or column between its grid lines, an image, the plotting area of axes, a rect or region the model gave.
 * @returns null for text, lists, code, formulas and groups, which keep the band behind their letters.
 */
function highlightCover(target: Resolved, color: ColorToken): Ink[] | null {
  const fill = (segs: Seg[]): Ink[] => [fillInk(segs, color, 0.3)]
  const box = ([x, y, w, h]: Rect): Ink[] => fill(rectSegs(x, y, w, h))
  if (target.cover === true) return box(target.rect)
  const el = target.el
  if (el === undefined) return null
  const model = el.model
  if (target.part !== undefined) {
    // Grid lines are 2 units wide: the cell inside them.
    if (model.kind !== 'table' || !TABLE_PART.test(target.part)) return null
    const [x, y, w, h] = target.rect
    return box([x + 1, y + 1, w - 2, h - 2])
  }
  if (target.whole !== true) return null
  if (model.kind === 'image' || model.kind === 'svg') {
    const image = model.inks.find(i => i.t === 'image' || i.t === 'placeholder')
    const rect = image !== undefined && (image.t === 'image' || image.t === 'placeholder') ? image.rect : inkBounds(model.inks)
    return rect === null ? null : box(partRect(el, rect))
  }
  if (model.kind === 'axes') return box(currentFrame(el).area)
  if (model.kind !== 'shape' && model.kind !== 'table' && model.kind !== 'plot' && model.kind !== 'geo') return null
  const sx = model.box[2] === 0 ? 1 : el.box[2] / model.box[2]
  const sy = model.box[3] === 0 ? 1 : el.box[3] / model.box[3]
  const toBoard: Mat = [sx, 0, 0, sy, el.box[0], el.box[1]]
  if (model.dot === true || model.shape === 'dot' || model.geo?.type === 'point') {
    const dots = model.inks.filter(i => i.t === 'fill')
    const b = inkBounds(dots)
    if (b === null || dots.length !== 1 || dots[0]!.t !== 'fill' || dots[0]!.d.split('M').length > 2) return null
    const [x, y, w, h] = partRect(el, b)
    const r = Math.max(w, h) / 2 + 8
    return fill(ellipseSegs(x + w / 2, y + h / 2, r, r))
  }
  const outline = model.inks.find(i => i.t === 'stroke')
  if (outline === undefined || outline.t !== 'stroke') return null
  const segs = transformPath(parsePath(outline.d), toBoard)
  const half = outline.width / 2
  const shape = model.shape ?? (model.kind === 'table' || model.geo?.type === 'polygon' ? 'polygon' : model.geo?.type === 'circle' ? 'circle' : undefined)
  // Segment end points; for straight outlines, the vertices.
  const points = segs.flatMap(s => s[0] === 'Z' ? [] : [[s[s.length - 2] as number, s[s.length - 1] as number] as Vec2])
  const returns = points.length > 2 && Math.hypot(points[0]![0] - points[points.length - 1]![0], points[0]![1] - points[points.length - 1]![1]) < 0.5
  // An outline cut at the axes is open pieces; a band follows them.
  const closed = segs.filter(s => s[0] === 'M').length === 1 && points.length > 2 && (segs[segs.length - 1]![0] === 'Z' || returns)
  if (closed && (shape === 'circle' || shape === 'ellipse')) {
    const [x, y, w, h] = pathBounds(segs)
    return fill(ellipseSegs(x + w / 2, y + h / 2, Math.max(1, w / 2 - half), Math.max(1, h / 2 - half)))
  }
  if (closed && (shape === 'rect' || shape === 'polygon') && segs.every(s => s[0] === 'M' || s[0] === 'L' || s[0] === 'Z')) {
    if (returns) points.pop()
    return fill(polylineSegs(insetPolygon(points, half), true))
  }
  if (closed && (shape === 'rect' || shape === 'polygon' || shape === 'path')) return fill(segs)
  return [highlightBand(segs, color)]
}

/** Marks that follow a polygon side or segment instead of its bounding box. */
function sideMarkInks(kind: MarkKind, side: readonly [Vec2, Vec2], d: Draft, target: Resolved, color: ColorToken, width: number): { readonly inks: Ink[]; readonly labelAnchor: Rect; readonly labelDir: Dir8 } {
  const [a, b] = side
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const ux = (b[0] - a[0]) / len
  const uy = (b[1] - a[1]) / len
  let nx = -uy
  let ny = ux
  const out = preferredDir(d, target)
  if (out !== undefined) {
    const v: Record<Dir8, Vec2> = { n: [0, -1], ne: [0.7, -0.7], e: [1, 0], se: [0.7, 0.7], s: [0, 1], sw: [-0.7, 0.7], w: [-1, 0], nw: [-0.7, -0.7] }
    if (v[out][0] * nx + v[out][1] * ny < 0) { nx = -nx; ny = -ny }
  }
  const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const anchor: Rect = [mid[0] + nx * 14 - 3, mid[1] + ny * 14 - 3, 6, 6]
  const dir = dirOf(nx, ny)
  const off = (p: Vec2, k: number): Vec2 => [p[0] + nx * k, p[1] + ny * k]
  switch (kind) {
    case 'highlight': return { inks: [highlightBand(polylineSegs([a, b]), color)], labelAnchor: anchor, labelDir: dir }
    case 'underline': return { inks: [strokeInk(polylineSegs([off(a, 12), off(b, 12)]), width, color)], labelAnchor: anchor, labelDir: dir }
    case 'strike': return { inks: [strokeInk(polylineSegs([a, b]), width + 2, color)], labelAnchor: anchor, labelDir: dir }
    default: {
      const pts: Vec2[] = []
      const rx = len / 2 + 18
      const ry = 22
      for (let i = 0; i <= 48; i += 1) {
        const t = -Math.PI * 0.75 + i / 48 * Math.PI * 2
        const ex = Math.cos(t) * rx
        const ey = Math.sin(t) * ry
        pts.push([mid[0] + ux * ex + nx * ey, mid[1] + uy * ex + ny * ey])
      }
      return { inks: [strokeInk(polylineSegs(pts), width, color)], labelAnchor: anchor, labelDir: dir }
    }
  }
}

/**
 * Ends of a connector from `a` to `b`, `gap` short of each, with an arrowhead of `head`. Where things stand close the
 * gaps go first and then the head shrinks; under 14 units of free distance a short arrow crosses the edge of the bigger
 * of the two, so the direction never turns round.
 */
function connectorEnds(a: Resolved, b: Resolved, gap: number, head: number): { readonly p0: Vec2; readonly p1: Vec2; readonly head: number } {
  const ga = a.exact === true ? 0 : gap
  const gb = b.exact === true ? 0 : gap
  const q0: Vec2 = a.exact === true ? a.point : borderPoint(a.rect, b.point, 0)
  const q1: Vec2 = b.exact === true ? b.point : borderPoint(b.rect, a.point, 0)
  const dx = b.point[0] - a.point[0]
  const dy = b.point[1] - a.point[1]
  const len = Math.hypot(dx, dy) || 1
  const u: Vec2 = [dx / len, dy / len]
  const free = (q1[0] - q0[0]) * u[0] + (q1[1] - q0[1]) * u[1]
  if (free >= ga + gb + head * 1.5) return { p0: a.exact === true ? a.point : borderPoint(a.rect, b.point, ga), p1: b.exact === true ? b.point : borderPoint(b.rect, a.point, gb), head }
  if (free >= 14) {
    // As much gap as is left over a stub of twice the head.
    const spare = Math.max(0, (free - Math.min(head, free * 0.45) * 2) / 2)
    const g = Math.min(spare, ga, gb)
    return { p0: [q0[0] + u[0] * g, q0[1] + u[1] * g], p1: [q1[0] - u[0] * g, q1[1] - u[1] * g], head: Math.min(head, free * 0.45) }
  }
  const edge = a.rect[2] * a.rect[3] >= b.rect[2] * b.rect[3] ? q0 : q1
  return { p0: [edge[0] - u[0] * 13, edge[1] - u[1] * 13], p1: [edge[0] + u[0] * 13, edge[1] + u[1] * 13], head: 9 }
}

/**
 * Where writing placed in cells that lie inside the cells of a box (a rect, ellipse or circle filling them, drawn
 * before or in the same beat) goes: inside that box, its cells' part of it, with room to the outline. A model that
 * writes 膨胀阀 into the cells of its box means it as the box's label.
 */
function labelRoom(d: Draft, cells: string): Rect | null {
  const own = parseCells(cells)?.rect
  if (own === undefined) return null
  const within = (outer: Rect) => own[0] >= outer[0] - 0.5 && own[1] >= outer[1] - 0.5 && own[0] + own[2] <= outer[0] + outer[2] + 0.5 && own[1] + own[3] <= outer[1] + outer[3] + 0.5
  let box: Rect | null = null
  for (const el of d.live.values()) if (el.model.cells !== undefined && within(el.model.cells)) box = el.box
  if (box === null) {
    const later = d.boxCells.find(within)
    if (later === undefined) return null
    box = insideMargin(later, panelOf(later), d.scene.era.margin)
  }
  const x0 = Math.max(own[0], box[0])
  const y0 = Math.max(own[1], box[1])
  const x1 = Math.min(own[0] + own[2], box[0] + box[2])
  const y1 = Math.min(own[1] + own[3], box[1] + box[3])
  // Room to the outline where the writing's cells meet it.
  const pad = (a: number, b: number) => Math.abs(a - b) < 9 ? 14 : 4
  const r: Rect = [x0 + pad(x0, box[0]), y0 + pad(y0, box[1]), x1 - x0 - pad(x0, box[0]) - pad(x1, box[0] + box[2]), y1 - y0 - pad(y0, box[1]) - pad(y1, box[1] + box[3])]
  return r[2] > 20 && r[3] > 20 ? r : null
}

/** Free height below a target before the next content that stands under it. */
function roomBelow(d: Draft, target: Resolved): number {
  const [x, , w] = target.rect
  const base = bottom(target.rect)
  let room = Infinity
  for (const el of d.live.values()) {
    if (el.id === target.el?.id || (el.model.role !== 'content' && el.model.role !== 'frame') || el.box[1] < base - 2) continue
    if (el.box[0] < x + w && el.box[0] + el.box[2] > x) room = Math.min(room, el.box[1] - base)
  }
  return Math.max(0, room)
}

function createArrow(d: Draft, action: ActionSpec, path: string): Created {
  if (action.from === undefined || action.to === undefined) throw new BeatError(path, 'arrow needs "from" and "to"')
  const a = resolveTarget(d, action.from, `${path}.from`)
  const b = resolveTarget(d, action.to, `${path}.to`)
  const id = action.id ?? d.autoId('a')
  if (d.live.has(id)) throw new BeatError(`${path}.id`, `"${id}" is already on the board`)
  const key = d.nextKey(id)
  const color: ColorToken = action.color ?? 'chalk'
  const width = strokeWidth('normal')
  const ends = d.scene.era.fillCells ? connectorEnds(a, b, 10, 16) : { p0: borderPoint(a.rect, b.point, 10), p1: borderPoint(b.rect, a.point, 10), head: 16 }
  const { p0, p1 } = ends
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
  const bend = action.bend ?? 0
  let segs: Seg[]
  let mid: Vec2
  const nx = len === 0 ? 0 : -(p1[1] - p0[1]) / len
  const ny = len === 0 ? 0 : (p1[0] - p0[0]) / len
  if (bend !== 0) {
    const c: Vec2 = [(p0[0] + p1[0]) / 2 + nx * bend * len * 0.5, (p0[1] + p1[1]) / 2 + ny * bend * len * 0.5]
    segs = [['M', p0[0], p0[1]], ['Q', c[0], c[1], p1[0], p1[1]]]
    mid = [(p0[0] + 2 * c[0] + p1[0]) / 4, (p0[1] + 2 * c[1] + p1[1]) / 4]
  } else {
    segs = polylineSegs([p0, p1])
    mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
  }
  const end = endTangent(segs)
  const inks: Ink[] = [strokeInk(segs, width, color), strokeInk(arrowheadSegs(end.x, end.y, end.angle, ends.head), width, color)]
  const exclude = new Set<Id>([id, ...(a.el === undefined ? [] : [a.el.id]), ...(b.el === undefined ? [] : [b.el.id])])
  if (action.label !== undefined) inks.push(...placeLabel(d, action.label, [mid[0] - 2, mid[1] - 2, 4, 4], color, fontSize('s', 's'), exclude, dirOf(nx * (bend < 0 ? -1 : 1), ny * (bend < 0 ? -1 : 1)), undefined).inks)
  const pinned = d.pinnedBox(id)
  const fresh = roundRect(expand(inkBounds(inks)!, 2))
  const box = pinned !== undefined && agrees(pinned, fresh) ? pinned : fresh
  const model: ElementModel = {
    key, id, kind: 'arrow', role: 'annotation', box, panel: panelOf(box), inks: localize(inks, box[0], box[1]), reveal: 'draw', color,
    text: `arrow ${a.label} → ${b.label}${action.label === undefined ? '' : ` "${action.label}"`}`, parts: {},
    ...(a.el === undefined ? {} : { target: a.el.id }),
    trail: trailOf(segs),
  }
  return { model, natural: 500, warnings: [], ...(pinned !== undefined && box !== pinned ? { pin: pinned } : {}) }
}

// ---------------------------------------------------------------- actions

/** Elements that go with an element: annotations on it, frame members, group members. */
/** Whether every number in built inks is finite (a degenerate rebuild produces NaN or Infinity in its paths). */
function inksFinite(inks: readonly Ink[]): boolean {
  for (const ink of inks) {
    if (ink.t === 'stroke' && (/NaN|Infinity/u.test(ink.d) || !Number.isFinite(ink.length))) return false
    if (ink.t === 'glyphs' && (!Number.isFinite(ink.run.x) || !Number.isFinite(ink.run.y))) return false
  }
  return true
}

/** Parameter values a tween passes through, endpoints and exact midpoint included. */
function tweenSamples(from: number, to: number): number[] {
  const out: number[] = []
  for (let i = 0; i <= 32; i += 1) out.push(from + (to - from) * (i / 32))
  return out
}

/**
 * Check that every element driven by `param` exists at each value a `set` tween passes through, so playback, seeking
 * and capture never sample an undefined curve or construction (for example `1/k` while k crosses 0).
 */
function checkTween(d: Draft, param: string, from: number, to: number, path: string): void {
  const driven = [...d.live.values()].filter(el => el.model.rebuild !== undefined && el.model.params?.includes(param) === true)
  if (driven.length === 0) return
  for (const value of tweenSamples(from, to)) {
    const params = { ...d.params, [param]: value }
    const geo = new Map<Id, GeoValue>()
    const env: RebuildEnv = { frame: id => d.frameOf(id, path).map, geo: id => geo.get(id) ?? d.geo.get(id), setGeo: (id, v) => { geo.set(id, v) } }
    for (const el of driven) {
      let inks: readonly Ink[]
      try {
        const solved = el.model.rebuild!(params, env)
        inks = solved.inks
        // Later actions target the solved endpoint; the immutable creation model remains available for earlier frames.
        if (value === to) {
          d.live.set(el.id, { ...el, box: solved.box, model: { ...el.model, ...solved } })
          if (solved.geo !== undefined) d.geo.set(el.id, solved.geo)
        }
      } catch (error) {
        throw new BeatError(path, `"${el.id}" does not exist at ${param} = ${fmt(value)} on the way from ${fmt(from)} to ${fmt(to)} (${error instanceof Error ? error.message : String(error)}); choose values where it exists`)
      }
      if (!inksFinite(inks)) throw new BeatError(path, `"${el.id}" is not finite at ${param} = ${fmt(value)} on the way from ${fmt(from)} to ${fmt(to)}; choose values where it exists`)
    }
  }
}

function dependents(d: Draft, ids: ReadonlySet<Id>): Set<Id> {
  const out = new Set(ids)
  let grew = true
  while (grew) {
    grew = false
    for (const el of d.live.values()) {
      if (out.has(el.id)) continue
      const m = el.model
      if ((m.target !== undefined && out.has(m.target)) || (m.frame !== undefined && out.has(m.frame))) { out.add(el.id); grew = true }
    }
    for (const id of [...out]) {
      const members = d.live.get(id)?.model.members
      for (const member of members ?? []) if (!out.has(member) && d.live.has(member)) { out.add(member); grew = true }
    }
  }
  return out
}

function runAction(d: Draft, action: ActionSpec, index: number, path: string): ActionResult {
  switch (action.op) {
    case 'write': case 'draw': case 'show': {
      if (action.el === undefined) throw new BeatError(path, `${action.op} needs "el"`)
      const created = action.el.group !== undefined && action.op !== 'show' ? createElement(d, action.el, 'show', `${path}.el`) : createElement(d, action.el, action.op, `${path}.el`)
      d.warnings.push(...d.givesWay(created.model, created.warnings))
      d.notes.push(...(created.notes ?? []))
      const previousPanel = d.cameraPanel
      d.add(created.model, created.flow, created.pin)
      const tracks: (TrackBody & { rel?: readonly [number, number | null] })[] = []
      if (created.model.kind !== 'group') tracks.push({ kind: 'reveal', key: created.model.key, mode: created.model.reveal })
      if ((created.flow !== undefined || created.pans === true) && created.model.panel !== previousPanel) {
        const to = panelRect(created.model.panel)
        d.camera = to
        tracks.unshift({ kind: 'camera', to, rel: [0, 900] })
      }
      return { natural: created.natural, tracks }
    }
    case 'mark': case 'arrow': {
      const created = action.op === 'mark' ? createMark(d, action, path) : createArrow(d, action, path)
      d.add(created.model, undefined, created.pin)
      return { natural: created.natural, tracks: [{ kind: 'reveal', key: created.model.key, mode: 'draw' }] }
    }
    case 'point': {
      if (action.target === undefined || action.target === 'off') {
        d.pointer = null
        return { natural: 250, tracks: [{ kind: 'pointer', to: null, tap: false }] }
      }
      const target = resolveTarget(d, action.target, `${path}.target`)
      // The chalk rests just under what it points at (above it near the bottom edge), so it never hides the symbol.
      const [rx, ry, rw, rh] = target.rect
      const below = ry + rh + 8
      const tip: Vec2 = target.el === undefined || rh > BOARD_H / 3
        ? target.point
        : [Math.round(rx + rw / 2), Math.round(below <= BOARD_H - 48 ? below : Math.max(8, ry - 8))]
      const from = d.pointer ?? tip
      const distance = Math.hypot(tip[0] - from[0], tip[1] - from[1])
      d.pointer = tip
      return { natural: Math.min(900, 250 + 0.3 * distance), tracks: [{ kind: 'pointer', to: tip, tap: action.tap === true }] }
    }
    case 'focus': {
      const targets = action.targets
      if (targets === undefined || targets === 'off') return { natural: 300, tracks: [{ kind: 'focus', keys: null }] }
      if (typeof targets === 'string') throw new BeatError(`${path}.targets`, 'focus takes a list of targets or "off"')
      const keys: string[] = []
      targets.forEach((t, i) => {
        const r = resolveTarget(d, t, `${path}.targets[${i}]`)
        if (r.el === undefined) throw new BeatError(`${path}.targets[${i}]`, 'focus needs elements')
        for (const id of dependents(d, new Set([r.el.id]))) { const k = d.live.get(id)?.key; if (k !== undefined) keys.push(k) }
      })
      return { natural: 300, tracks: [{ kind: 'focus', keys: [...new Set(keys)] }] }
    }
    case 'erase': {
      const targets = action.targets ?? (action.target === undefined ? undefined : [action.target])
      if (targets === undefined) throw new BeatError(`${path}.targets`, 'erase needs targets, "all" or "region:<id>"')
      let ids = new Set<Id>()
      if (targets === 'all') ids = new Set(d.live.keys())
      else if (typeof targets === 'string') {
        const m = /^region:(.+)$/u.exec(targets)
        if (m === null) throw new BeatError(`${path}.targets`, 'erase takes a list, "all" or "region:<id>"')
        const r = resolveTarget(d, { region: m[1]! }, `${path}.targets`)
        for (const el of d.live.values()) { const [cx, cy] = center(el.was ?? el.box); if (cx >= r.rect[0] && cx <= r.rect[0] + r.rect[2] && cy >= r.rect[1] && cy <= r.rect[1] + r.rect[3]) ids.add(el.id) }
      } else {
        targets.forEach((t, i) => {
          const r = resolveTarget(d, t, `${path}.targets[${i}]`)
          if (r.el === undefined) throw new BeatError(`${path}.targets[${i}]`, 'erase needs element targets')
          ids.add(r.el.id)
        })
      }
      ids = dependents(d, ids)
      const erased = [...ids].map(id => d.live.get(id)!).filter(Boolean)
      if (erased.length === 0) return { natural: 0, tracks: [] }
      for (const el of erased) { d.live.delete(el.id); d.geo.delete(el.id) }
      for (const [key] of d.cursors) {
        const rest = [...d.live.values()].filter(el => el.flow === key)
        if (rest.length === 0) d.cursors.delete(key)
        else d.cursors.set(key, Math.max(...rest.map(el => bottom(el.box))) + 24)
      }
      const sweep = unionAll(erased.map(el => el.box))!
      return { natural: Math.min(1500, 400 + 120 * erased.length), tracks: [{ kind: 'erase', keys: erased.map(el => el.key), sweep }] }
    }
    case 'move': {
      if (action.target === undefined || action.place === undefined) throw new BeatError(path, 'move needs "target" and "place"')
      const target = resolveTarget(d, action.target, `${path}.target`)
      const el = target.el
      if (el === undefined) throw new BeatError(`${path}.target`, 'move needs an element')
      const [w0, h0] = [el.box[2], el.box[3]]
      const k = action.place.w !== undefined ? action.place.w / w0 : 1
      const pinned = d.pinned?.moves?.[String(index)]
      let to: Rect
      if (pinned !== undefined) to = pinned
      else {
        try {
          const placed = place(d.env(), { spec: action.place, natural: () => [w0 * k, h0 * k], gap: 24, exclude: dependents(d, new Set([el.id])), label: el.id })
          d.warnings.push(...placed.warnings)
          to = roundRect(placed.box)
        } catch (error) {
          if (error instanceof PlacementError) throw new BeatError(`${path}.place`, error.message)
          throw error
        }
      }
      d.moves[String(index)] = to
      const dx = to[0] - el.box[0]
      const dy = to[1] - el.box[1]
      const tracks: TrackBody[] = []
      for (const id of dependents(d, new Set([el.id]))) {
        const other = d.live.get(id)!
        const next: Rect = id === el.id ? to : [other.box[0] + dx, other.box[1] + dy, other.box[2], other.box[3]]
        tracks.push({ kind: 'move', key: other.key, from: other.box, to: next })
        d.live.set(id, { ...withoutWas(other), box: next })
      }
      return { natural: 600, tracks }
    }
    case 'morph': {
      if (action.target === undefined || action.into === undefined) throw new BeatError(path, 'morph needs "target" and "into"')
      const target = resolveTarget(d, action.target, `${path}.target`)
      const el = target.el
      if (el === undefined || (el.model.kind !== 'text' && el.model.kind !== 'math')) throw new BeatError(`${path}.target`, 'morph works on text and math elements')
      const kind = el.model.kind
      const runs = el.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run] : [])
      const size = el.model.minSize ?? runs[0]?.size ?? 38
      const style: TextStyle = { font: runs[0]?.font === 'math' || runs[0] === undefined ? 'hand' : runs[0].font, size: kind === 'math' ? fontSize(undefined, 'm') * (el.box[3] > 0 ? 1 : 1) : size, color: el.model.color, align: 'start', ...legacyText(d) }
      const spec: ElementSpec = kind === 'math' ? { math: action.into } : { text: action.into }
      const { sizer } = sizerFor(d, spec, kind, kind === 'math' ? { ...style, size: mathSizeOf(el) } : style, `${path}.into`)
      const pinned = d.pinned?.moves?.[String(index)]
      let box: Rect
      if (pinned !== undefined) box = pinned
      else {
        const [w, h] = sizer.natural(Math.max(el.box[2] * 1.6, 400), Infinity)
        box = roundRect([el.box[0], el.box[1], w, h])
      }
      d.moves[String(index)] = box
      const built = sizer.build(box[2], box[3])
      const key = d.nextKey(el.id)
      const model: ElementModel = { ...el.model, key, box, panel: panelOf(box), inks: built.inks, parts: built.parts, text: built.text, ...(built.minSize === undefined ? {} : { minSize: built.minSize }) }
      d.elements.set(key, model)
      d.live.set(el.id, { ...withoutWas(el), key, box, model })
      return { natural: 900, tracks: [{ kind: 'morph', key: el.key, next: key }] }
    }
    case 'camera': {
      const t = action.target ?? 'reset'
      let to: Rect
      if (t === 'reset') to = panelRect(d.cameraPanel)
      else if (typeof t === 'string' && /^panel:\d+$/u.test(t)) {
        const n = Number(t.slice(6))
        if (n < 1 || n > LIMITS.panels) throw new BeatError(`${path}.target`, `panels are 1–${LIMITS.panels}`)
        to = panelRect(n)
        d.panels = Math.max(d.panels, n)
      } else {
        const r = typeof t === 'string' && !d.live.has(t.split('#')[0]!) && d.scene.regions.has(t.replace(/@\d$/u, '')) ? resolveTarget(d, { region: t }, `${path}.target`) : resolveTarget(d, t, `${path}.target`)
        const zoom = action.zoom ?? Math.min(4, Math.max(1, Math.min(BOARD_W / (r.rect[2] + 160), BOARD_H / (r.rect[3] + 90))))
        const w = BOARD_W / zoom
        const h = BOARD_H / zoom
        const [cx, cy] = center(r.rect)
        const panel = panelOf(r.rect)
        const p = panelRect(panel)
        const x = Math.max(p[0], Math.min(p[0] + p[2] - w, cx - w / 2))
        const y = Math.max(0, Math.min(BOARD_H - h, cy - h / 2))
        to = [x, y, w, h]
      }
      d.camera = roundRect(to)
      return { natural: 900, tracks: [{ kind: 'camera', to: d.camera }] }
    }
    case 'set': {
      if (action.param === undefined || action.value === undefined) throw new BeatError(path, 'set needs "param" and "value"')
      if (!Object.hasOwn(d.params, action.param)) throw new BeatError(`${path}.param`, `parameter "${action.param}" is not declared in scene.params${Object.keys(d.params).length > 0 ? ` (declared: ${Object.keys(d.params).join(', ')})` : ''}`)
      const from = d.params[action.param]!
      checkTween(d, action.param, from, action.value, `${path}.value`)
      d.params = { ...d.params, [action.param]: action.value }
      return { natural: 1200, tracks: [{ kind: 'param', name: action.param, from, to: action.value }] }
    }
    case 'trace': {
      if (action.target === undefined || action.along === undefined) throw new BeatError(path, 'trace needs "target" (a dot) and "along" (a curve)')
      const target = resolveTarget(d, action.target, `${path}.target`)
      const el = target.el
      if (el === undefined || !(el.model.dot === true || el.model.geo?.type === 'point')) throw new BeatError(`${path}.target`, 'trace moves a dot or a point')
      const along = d.need(action.along.split('#')[0]!, `${path}.along`)
      if (along.model.trail === undefined || along.model.trail.length < 2) throw new BeatError(`${path}.along`, `"${along.id}" is not a curve (use a plot, a line, a path or a circle)`)
      const end = along.model.trail[along.model.trail.length - 1]!
      const pinned = d.pinned?.moves?.[String(index)]
      const box: Rect = pinned ?? roundRect([end[0] - el.box[2] / 2, end[1] - el.box[3] / 2, el.box[2], el.box[3]])
      d.moves[String(index)] = box
      d.live.set(el.id, { ...withoutWas(el), box })
      return { natural: 2000, tracks: [{ kind: 'trace', key: el.key, along: along.key }] }
    }
    case 'wait': {
      if (action.ms === undefined && action.dur === undefined) throw new BeatError(`${path}.ms`, 'wait needs "ms"')
      return { natural: action.ms ?? action.dur ?? 0, tracks: [] }
    }
  }
}

function mathSizeOf(el: LiveElement): number {
  const run = el.model.inks.find(i => i.t === 'glyphs')
  return run?.t === 'glyphs' ? run.run.size : fontSize(undefined, 'm')
}

// ---------------------------------------------------------------- beats

export interface BeatAccepted {
  readonly ok: true
  readonly state: LectureState
  readonly resolved: ResolvedBeat
  readonly beat: BeatModel
  readonly warnings: readonly string[]
  /** Plain facts that ask for no correction, such as writing that went on on another panel. */
  readonly notes?: readonly string[]
}

export interface BeatRejected {
  readonly ok: false
  readonly path: string
  readonly message: string
  readonly beatId?: string
}

export type BeatOutcome = BeatAccepted | BeatRejected

/**
 * Accept one beat into the current scene.
 * @param lecture - state before the beat (not modified).
 * @param raw - beat value as written by the model.
 * @param path - error path prefix, e.g. "beats[3]".
 * @param options - math provider and image resolver.
 * @param pinned - resolution from the tool-result meta to replay instead of recomputing layout and timing.
 */
export function acceptBeat(lecture: LectureState, raw: unknown, path: string, options: EngineOptions, pinned?: ResolvedBeat, compiled = pinned !== undefined): BeatOutcome {
  const current = lecture.scenes[lecture.scenes.length - 1]
  if (current === undefined) return { ok: false, path, message: 'no scene yet: start one with "scene": {"title": …}' }
  const parsed = parseBeat(raw, path, pinned !== undefined, compiled)
  if ('issue' in parsed) return { ok: false, path: parsed.issue.path, message: parsed.issue.message }
  const spec = parsed.beat
  // A first beat that writes its own title, or puts something over the title strip, takes the place of Citer's.
  const scene = current.beats.length === 0 && claimsTitle(current, spec.do ?? []) ? withoutTitle(current) : current
  const index = scene.beats.length
  const id = spec.id ?? `b${index + 1}`
  if (!ID_PATTERN.test(id)) return { ok: false, path: `${path}.id`, message: 'beat ids are a letter followed by letters, digits, "_" or "-"' }
  if (scene.beats.some(b => b.id === id)) return { ok: false, path: `${path}.id`, message: `beat "${id}" already exists in this scene; use replaceFrom to redo it`, beatId: id }
  if (index >= LIMITS.beatsPerScene) return { ok: false, path, message: `a scene has at most ${LIMITS.beatsPerScene} beats; start a new scene`, beatId: id }
  const narration = parseNarration(spec.say)
  const actions = spec.do ?? []
  const cueNames = new Set<string>()
  for (const cue of narration.cues) {
    // Cue names become record keys in the pinned timing: names Object.prototype already has would read as data.
    if (!CUE_NAME.test(cue.name) || cue.name in Object.prototype) return { ok: false, path: `${path}.say`, message: `cue [[${cue.name}]]: name cues with numbers, such as [[1]], or plain words`, beatId: id }
    if (cueNames.has(cue.name)) return { ok: false, path: `${path}.say`, message: `cue [[${cue.name}]] appears twice; give each cue its own name`, beatId: id }
    cueNames.add(cue.name)
  }
  for (let i = 0; i < actions.length; i += 1) {
    const at = actions[i]!.at
    if (at !== undefined && !cueNames.has(cueKey(at))) {
      return { ok: false, path: `${path}.do[${i}].at`, message: `cue [[${cueKey(at)}]] is not in say${cueNames.size > 0 ? ` (cues: ${[...cueNames].map(c => `[[${c}]]`).join(' ')})` : ''}`, beatId: id }
    }
  }
  const draft = new Draft(scene, options, index, pinned)
  draft.boxCells = actions.flatMap(a => {
    const el = a.op === 'draw' || a.op === 'show' ? a.el : undefined
    const c = el !== undefined && (el.shape === 'rect' || el.shape === 'ellipse' || el.shape === 'circle') && el.cells !== undefined ? parseCells(el.cells) : null
    return c === null ? [] : [c.rect]
  })
  const tracks: TrackSpec[] = []
  const items: ScheduleItem[] = []
  for (let i = 0; i < actions.length; i += 1) {
    const action = actions[i]!
    const actionPath = `${path}.do[${i}]`
    // An action of the first beat that acts on Citer's title keeps it there for the rest of the beat.
    if (index === 0 && names(action, TITLE_ID)) draft.titleNamed = true
    try {
      const result = runAction(draft, action, i, actionPath)
      for (const body of result.tracks) tracks.push({ ...body, beat: index, action: i } as TrackSpec)
      items.push({ natural: result.natural, ...(action.at === undefined ? {} : { at: action.at }), ...(action.with === undefined ? {} : { with: action.with }), ...(action.dur === undefined ? {} : { dur: action.dur }), ...(action.speed === undefined ? {} : { speed: action.speed }) })
    } catch (error) {
      if (error instanceof BeatError) return { ok: false, path: error.path === '' ? actionPath : error.path, message: error.message, beatId: id }
      return { ok: false, path: actionPath, message: error instanceof Error ? error.message : String(error), beatId: id }
    }
  }
  let sayMs: number
  let cues: Record<string, number>
  let schedule: { actions: readonly (readonly [number, number])[]; ms: number }
  const timing = narrationTiming(narration)
  if (pinned !== undefined && pinned.actions.length === actions.length) {
    sayMs = pinned.sayMs
    cues = { ...pinned.cues }
    schedule = { actions: pinned.actions, ms: pinned.ms }
  } else {
    sayMs = timing.sayMs
    cues = timing.cues
    schedule = scheduleBeat(items, cues, sayMs, spec.pause)
  }
  if (schedule.ms > LIMITS.beatMs) return { ok: false, path, message: `beat lasts ${(schedule.ms / 1000).toFixed(1)} s; split it (at most ${LIMITS.beatMs / 1000} s)`, beatId: id }
  if (scene.endMs + schedule.ms > LIMITS.sceneMs) return { ok: false, path, message: 'the scene is longer than 30 minutes; start a new scene', beatId: id }
  const warnings = [...new Set([...parsed.warnings, ...draft.warnings])].map(w => `${id} ${w}`)
  const then = resolveThen(spec.then, narration)
  if (spec.then === 'wait' && typeof then === 'object') warnings.unshift(`${id} shown as an open question; use check with choices instead of wait for questions`)
  const resolved: ResolvedBeat = {
    id,
    ms: schedule.ms,
    sayMs,
    cues,
    actions: schedule.actions.map(([s, e]) => [s, e] as const),
    boxes: draft.boxes,
    ...(Object.keys(draft.moves).length > 0 ? { moves: draft.moves } : {}),
    ...(draft.camera[0] !== FULL_CAMERA[0] || draft.camera[2] !== FULL_CAMERA[2] || draft.camera[1] !== 0 ? { camera: draft.camera } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  }
  const beat: BeatModel = {
    id,
    index,
    spec,
    resolved,
    narration,
    then,
    ...(spec.chapter === undefined ? {} : { chapter: spec.chapter }),
    created: draft.created,
  }
  const next: SceneState = {
    ...scene,
    cursors: draft.cursors,
    live: draft.live,
    generations: draft.generations,
    elements: draft.elements,
    geo: draft.geo,
    beats: [...scene.beats, beat],
    tracks: [...scene.tracks, ...tracks],
    // Redoing the first beat starts from the scene as it began, Citer's title included.
    prior: [...scene.prior, current],
    // Citer's title gave way to the first beat's own heading: the scene opens without it.
    ...(draft.titleGone === null ? {} : { initial: { ...scene.initial, kept: scene.initial.kept.filter(k => k !== draft.titleGone) } }),
    camera: draft.camera,
    params: draft.params,
    pointer: draft.pointer,
    panels: draft.panels,
    auto: draft.auto,
    endMs: scene.endMs + schedule.ms,
    recomputed: scene.recomputed,
  }
  const notes = draft.notes.map(n => `${id} ${n}`)
  return { ok: true, state: { scenes: [...lecture.scenes.slice(0, -1), next] }, resolved, beat, warnings, ...(notes.length > 0 ? { notes } : {}) }
}

export { parseScene }
export type { Ink }
