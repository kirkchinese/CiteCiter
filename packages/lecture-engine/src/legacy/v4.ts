/**
 * Legacy converter: boards written with the v4 `blackboard_apply` tool become a read-only "legacy scene". Each
 * successful batch is one silent beat in which its changes appear instantly. The old 1000×680 percent canvas is
 * scaled by 900/680 and centered (x offset 138); text keeps the old 14 px size (≈18.5 units, below the new minimum).
 * Timelines are not converted; HTML elements become placeholders. Original colors are kept.
 */
import type { ColorToken, Id, Rect, ResolvedBeat } from '../protocol/types.ts'
import type { BeatModel, ElementKind, ElementModel, Ink, InkColor, TrackSpec } from '../engine/model.ts'
import type { EngineOptions, LectureState, LiveElement, SceneState } from '../engine/state.ts'
import { codeSizer, mathSizer, tableSizer, textSizer, type Built } from '../engine/build-text.ts'
import { placeholderBuilt, svgSizer } from '../engine/build-graphics.ts'
import { parseSvg } from '../geometry/svg-subset.ts'
import { parseCssColor } from '../util/colors.ts'
import { CHALK_THEME } from '../engine/style.ts'
import { EDGE, sceneRegions } from '../layout/grid.ts'
import { eraOf } from '../engine/era.ts'
import { textMathProvider } from '../math/provider.ts'
import { roundRect, unionAll, intersection } from '../util/rect.ts'

/** One committed v4 call: its arguments (`{ ops: [...] }`) and call id. */
export interface LegacyBoardCall {
  readonly callId: string
  readonly args: unknown
}

const SCALE = 900 / 680
const X_OFFSET = (1600 - 1000 * SCALE) / 2
const LEGACY_SIZE = 14 * SCALE
const BEAT_MS = 1500

interface V4Element { readonly id: string; readonly kind: string; readonly content: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly color?: string; readonly fontSize?: string }

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown): number | undefined => typeof v === 'number' && Number.isFinite(v) ? v : undefined

function hexOf(css: string | undefined): InkColor | null {
  if (css === undefined) return null
  const rgb = parseCssColor(css)
  if (rgb === null) return null
  return `#${rgb.map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`
}

/** v4 coordinates are percentages of the old canvas; clamp logged values to a sane band around it. */
const pct = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

function legacyBox(e: V4Element): Rect {
  return [X_OFFSET + pct(e.x, -50, 150) * 10 * SCALE, pct(e.y, -50, 150) * 6.8 * SCALE, Math.max(4, pct(e.w, 0, 200) * 10 * SCALE), Math.max(4, pct(e.h, 0, 200) * 6.8 * SCALE)]
}

/**
 * Source of each legacy element, so a later `update` can merge into it. Model text stays display text; keying by the
 * immutable model keeps the lookup valid in every state that shares it.
 */
const SOURCES = new WeakMap<ElementModel, V4Element>()

function fontSizeOf(value: string | undefined): number {
  if (value === undefined) return LEGACY_SIZE
  const m = /^([\d.]+)(px|em|rem|%)$/u.exec(value)
  if (m === null) return LEGACY_SIZE
  const n = Number(m[1])
  const px = m[2] === 'px' ? n : m[2] === '%' ? 14 * n / 100 : 14 * n
  return Math.max(8, Math.min(120, px * SCALE))
}

function markdownToText(md: string): string {
  return md.replace(/\r/gu, '').split('\n').filter(line => !/^\s*\|[\s:|-]+\|\s*$/u.test(line)).map(line => line
    // A table inside other text keeps its cells, without the bars around them.
    .replace(/^\s*\|(.*)\|\s*$/u, (_row, cells: string) => cells.split('|').map(cell => cell.trim()).join('  ·  '))
    .replace(/^#{1,6}\s+(.+)$/u, (_line, title: string) => `**${title.replaceAll('**', '').trim()}**`)
    .replace(/^\s*[-*+]\s+/u, '• ')
    .replace(/`([^`]*)`/gu, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')).join('\n')
}

function markdownTable(md: string): string[][] {
  return md.split(/\r?\n/u).filter(l => l.trim().startsWith('|') && !/^\|[\s:|-]+\|$/u.test(l.trim())).map(l => l.trim().replace(/^\||\|$/gu, '').split('|').map(c => c.trim()))
}

function recolor(inks: readonly Ink[], color: InkColor | null): Ink[] {
  if (color === null) return [...inks]
  return inks.map(ink => ink.t === 'glyphs' ? { ...ink, run: { ...ink.run, color } } : ink.t === 'stroke' && ink.color === 'chalk' ? { ...ink, color } : ink)
}

/** Relative luminance of a color (WCAG 2). */
function luminance(color: string): number {
  const [r, g, b] = (parseCssColor(color) ?? [0, 0, 0]).map(c => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const BOARD_LUMINANCE = luminance(CHALK_THEME.background)
/** Text colors of the old light canvas that would vanish on today's dark board. */
const vanishes = (color: string): boolean => (luminance(color) + 0.05) / (BOARD_LUMINANCE + 0.05) < 2.2

/** @param onPicture - the element stands on a drawing, which brings its own background. */
function buildLegacy(e: V4Element, options: EngineOptions, onPicture: boolean): { readonly built: Built; readonly kind: ElementKind } {
  const box = legacyBox(e)
  const size = fontSizeOf(e.fontSize)
  const math = options.math ?? textMathProvider
  const style = { font: 'print' as const, size, color: 'chalk' as ColorToken, align: 'start' as const }
  const own = hexOf(e.color)
  const color = own !== null && !onPicture && vanishes(own) ? null : own
  try {
    switch (e.kind) {
      case 'text': case 'markdown': {
        const sizer = textSizer(e.kind === 'markdown' ? markdownToText(e.content) : e.content.replace(/\$/gu, '\\$'), style, math, box[2])
        const built = sizer.build(box[2], box[3])
        return { built: { ...built, inks: recolor(built.inks, color) }, kind: 'text' }
      }
      case 'math': {
        const tex = e.content.trim().replace(/^\$\$?([\s\S]+?)\$\$?$/u, '$1')
        const sizer = mathSizer(math.layout(tex, true), tex, { ...style, size: size * 1.2 })
        const built = sizer.build(box[2], box[3])
        return { built: { ...built, inks: recolor(built.inks, color) }, kind: 'math' }
      }
      case 'table': {
        const rows = markdownTable(e.content)
        if (rows.length === 0) break
        const built = tableSizer(rows, true, style, math).build(box[2], box[3])
        return { built, kind: 'table' }
      }
      case 'svg': {
        const built = svgSizer(parseSvg(e.content), true, 'chalk', {}).build(box[2], box[3])
        return { built, kind: 'svg' }
      }
      case 'image': return { built: { inks: [{ t: 'image', asset: e.content, rect: [0, 0, box[2], box[3]], ms: 0 }], parts: {}, text: 'image', revealMs: 0 }, kind: 'image' }
      default: break
    }
  } catch (error) {
    if (!(error instanceof Error)) throw error
    // Content the new engine cannot draw (bad TeX, unsupported SVG) falls through to a placeholder.
  }
  if (e.kind === 'code') return { built: codeSizer(e.content, '', style).build(box[2], box[3]), kind: 'code' }
  return { built: placeholderBuilt(e.kind === 'html' ? 'HTML preview' : `${e.kind} (earlier board)`, box[2], box[3]), kind: e.kind === 'html' ? 'svg' : 'text' }
}

function emptyLegacyScene(lecture: LectureState): SceneState {
  const spec = { title: 'Board (earlier version)', layout: 'full' as const }
  const { regions, main } = sceneRegions(spec, EDGE)
  const camera: Rect = [0, 0, 1600, 900]
  return {
    id: `s${lecture.scenes.length + 1}`, index: lecture.scenes.length + 1, spec, regions, main, cursors: new Map(), live: new Map(), generations: new Map(),
    elements: new Map(), geo: new Map(), beats: [], tracks: [], prior: [], camera, params: {}, pointer: null, panels: 1, auto: 0, endMs: 0,
    initial: { camera, params: {}, kept: [] }, recomputed: false, legacy: true, era: eraOf('lecture-engine@0.0.0'),
  }
}

/** Append one successful v4 batch to the lecture as a beat of the trailing legacy scene. */
export function appendLegacyBatch(lecture: LectureState, call: LegacyBoardCall, options: EngineOptions): LectureState {
  const args = isObj(call.args) ? call.args : {}
  const ops = Array.isArray(args['ops']) ? args['ops'] : []
  const last = lecture.scenes[lecture.scenes.length - 1]
  const scene = last?.legacy === true ? last : emptyLegacyScene(lecture)
  const base = last?.legacy === true ? lecture.scenes.slice(0, -1) : lecture.scenes
  const live = new Map(scene.live)
  const elements = new Map(scene.elements)
  const generations = new Map(scene.generations)
  const tracks: TrackSpec[] = []
  const created: string[] = []
  const beatIndex = scene.beats.length
  const actions: [number, number][] = []
  const boxes: Record<Id, Rect> = {}
  const eraseKeys = (ids: readonly string[], action: number) => {
    const gone = ids.map(id => live.get(id)).filter((e): e is LiveElement => e !== undefined)
    if (gone.length === 0) return
    for (const e of gone) live.delete(e.id)
    tracks.push({ kind: 'erase', keys: gone.map(e => e.key), sweep: unionAll(gone.map(e => e.box))!, beat: beatIndex, action })
  }
  const state = new Map<string, V4Element>()
  for (const [id, el] of live) {
    const source = SOURCES.get(el.model)
    if (source !== undefined) state.set(id, source)
  }
  ops.forEach((raw, action) => {
    actions.push([0, 0])
    if (!isObj(raw)) return
    const op = raw['op']
    if (op === 'clear') { eraseKeys([...live.keys()], action); return }
    if (op === 'remove' && typeof raw['id'] === 'string') { eraseKeys([raw['id']], action); return }
    if (op === 'clear_region') {
      const r: V4Element = { id: '', kind: '', content: '', x: num(raw['x']) ?? 0, y: num(raw['y']) ?? 0, w: num(raw['w']) ?? 0, h: num(raw['h']) ?? 0 }
      const region = legacyBox(r)
      eraseKeys([...live.values()].filter(e => intersection(e.box, region) !== null).map(e => e.id), action)
      return
    }
    if (op === 'focus') {
      const id = raw['id']
      const key = typeof id === 'string' ? live.get(id)?.key : undefined
      tracks.push({ kind: 'focus', keys: key === undefined ? null : [key], beat: beatIndex, action })
      return
    }
    if (op !== 'set' && op !== 'update') return
    const id = raw['id']
    if (typeof id !== 'string') return
    const previous = state.get(id)
    const style = isObj(raw['style']) ? raw['style'] : {}
    const merged: V4Element = op === 'set'
      ? { id, kind: String(raw['kind'] ?? 'text'), content: String(raw['content'] ?? ''), x: num(raw['x']) ?? 0, y: num(raw['y']) ?? 0, w: num(raw['w']) ?? 10, h: num(raw['h']) ?? 10, ...(typeof style['color'] === 'string' ? { color: style['color'] } : {}), ...(typeof style['fontSize'] === 'string' ? { fontSize: style['fontSize'] } : {}) }
      : previous === undefined ? { id, kind: 'text', content: '', x: 0, y: 0, w: 10, h: 10 } : {
        ...previous,
        ...(typeof raw['content'] === 'string' ? { content: raw['content'] } : {}),
        ...(num(raw['x']) === undefined ? {} : { x: num(raw['x'])! }),
        ...(num(raw['y']) === undefined ? {} : { y: num(raw['y'])! }),
        ...(num(raw['w']) === undefined ? {} : { w: num(raw['w'])! }),
        ...(num(raw['h']) === undefined ? {} : { h: num(raw['h'])! }),
        ...(typeof style['color'] === 'string' ? { color: style['color'] } : {}),
        ...(typeof style['fontSize'] === 'string' ? { fontSize: style['fontSize'] } : {}),
      }
    if (op === 'update' && previous === undefined) return
    if (live.has(id)) eraseKeys([id], action)
    const generation = (generations.get(id) ?? -1) + 1
    generations.set(id, generation)
    const key = `${id}:${generation}`
    const box = roundRect(legacyBox(merged))
    const onPicture = [...live.values()].some(el => (el.model.kind === 'svg' || el.model.kind === 'image') && intersection(el.box, box) !== null)
    const { built, kind } = buildLegacy(merged, options, onPicture)
    const model: ElementModel = { key, id, kind, role: 'content', box, panel: 1, inks: built.inks, reveal: 'fade', color: 'chalk', text: built.text, parts: built.parts, ...(built.minSize === undefined ? {} : { minSize: built.minSize }) }
    SOURCES.set(model, merged)
    elements.set(key, model)
    live.set(id, { id, key, box, model })
    state.set(id, merged)
    created.push(key)
    boxes[id] = box
    tracks.push({ kind: 'reveal', key, mode: 'fade', beat: beatIndex, action })
  })
  const id = `b${beatIndex + 1}`
  const resolved: ResolvedBeat = { id, ms: BEAT_MS, sayMs: 0, cues: {}, actions, boxes }
  const beat: BeatModel = { id, index: beatIndex, spec: { id }, resolved, narration: { text: '', cues: [], sentences: [] }, then: 'go', created }
  const next: SceneState = {
    ...scene, live, elements, generations, beats: [...scene.beats, beat], tracks: [...scene.tracks, ...tracks], prior: [...scene.prior, scene], endMs: scene.endMs + BEAT_MS,
  }
  return { scenes: [...base, next] }
}

/** Convert a list of v4 batches into a lecture holding one legacy scene. */
export function convertLegacyBoard(calls: readonly LegacyBoardCall[], options: EngineOptions): LectureState {
  let state: LectureState = { scenes: [] }
  for (const call of calls) state = appendLegacyBatch(state, call, options)
  return state
}
