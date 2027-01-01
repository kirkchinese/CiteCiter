/**
 * `frameAt(t)`: the pure sample of a timed scene. Same scene and time give the same frame on every host; seeking needs
 * no history. Reduced motion keeps the lecture advancing but turns reveals into short fades, moves and camera pans
 * into cuts, the pointer into a static marker and erasing into an instant removal.
 */
import type { Rect, Vec2 } from '../protocol/types.ts'
import type { ElementModel, FrameItem, FrameMap, FrameState, GeoValue, Ink, RebuildEnv, SolvedGeometry, Track } from './model.ts'
import type { TimedScene } from './timeline.ts'
import { beatAt } from './timeline.ts'
import { lerpRect } from '../util/rect.ts'
import { revealFront } from './display.ts'
import { sampleSheet } from './sheet.ts'

export type Motion = 'full' | 'reduced'

export interface FrameOptions {
  readonly motion?: Motion
}

export const easeInOut = (p: number): number => p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
const clamp01 = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v
const progress = (t: number, track: { readonly start: number; readonly end: number }): number => track.end <= track.start ? (t >= track.start ? 1 : 0) : clamp01((t - track.start) / (track.end - track.start))

const REDUCED_FADE = 150
const POINTER_HOLD = 3000
const POINTER_FADE = 400
const REST_AFTER_WRITE = 700

/** Value of each scene parameter at time t. */
export function paramsAt(timed: TimedScene, t: number, motion: Motion = 'full'): Record<string, number> {
  const params: Record<string, number> = { ...timed.model.initial.params }
  for (const track of timed.tracks) {
    if (track.start > t) break
    if (track.kind !== 'param') continue
    const p = motion === 'reduced' ? (t >= track.start ? 1 : 0) : easeInOut(progress(t, track))
    params[track.name] = track.from + (track.to - track.from) * p
  }
  return params
}

/** Camera rect at time t. */
export function cameraAt(timed: TimedScene, t: number, motion: Motion = 'full'): Rect {
  let camera = timed.model.initial.camera
  for (const track of timed.tracks) {
    if (track.start > t) break
    if (track.kind !== 'camera') continue
    const p = motion === 'reduced' ? 1 : easeInOut(progress(t, track))
    camera = p >= 1 ? track.to : lerpRect(camera, track.to, p)
  }
  return camera
}

/** Fade of a focus that ends by itself, ms before the end of its beat or scene. */
const FOCUS_RELEASE_MS = 300

/**
 * When a focus that began at `since` ends by itself: at the end of the first beat from then on that asks a question
 * or waits, else at the end of the scene, so the question, the finished board and its note show all of the board.
 */
function focusRelease(timed: TimedScene, since: number): number {
  for (let i = 0; i < timed.timings.length; i += 1) {
    const end = timed.beatStart[i]! + timed.timings[i]!.ms
    if (end <= since) continue
    const then = timed.model.beats[i]?.then
    if (then === 'wait' || (typeof then === 'object' && then !== null)) return end
  }
  return timed.duration
}

function focusAt(timed: TimedScene, t: number, motion: Motion): { readonly keys: ReadonlySet<string> | null; readonly amount: number; readonly since: number } {
  let keys: ReadonlySet<string> | null = null
  let amount = 0
  let since = 0
  let previous: ReadonlySet<string> | null = null
  for (const track of timed.tracks) {
    if (track.start > t) break
    if (track.kind !== 'focus') continue
    previous = keys
    const p = motion === 'reduced' ? 1 : progress(t, track)
    if (track.keys === null) { keys = previous; amount = 1 - p; if (p >= 1) { keys = null; amount = 0 } }
    else { keys = new Set(track.keys); amount = p; since = track.start }
  }
  if (keys === null || timed.model.endsFocus !== true) return { keys, amount, since }
  // The player holds a question 1 ms before the end of its beat, so the next beat's instant answer stays hidden:
  // the board is whole by then.
  const left = focusRelease(timed, since) - t
  if (left <= 1) return { keys: null, amount: 0, since }
  return { keys, amount: left < FOCUS_RELEASE_MS && motion !== 'reduced' ? amount * left / FOCUS_RELEASE_MS : amount, since }
}

interface PointerState { readonly at: Vec2; readonly tap: number; readonly alpha: number; readonly writing: boolean }

function pointerAt(timed: TimedScene, t: number, motion: Motion, front: (track: Track & { kind: 'reveal' }, p: number) => Vec2 | null): PointerState | null {
  let writing: (Track & { kind: 'reveal' }) | null = null
  let lastEnded: (Track & { kind: 'reveal' }) | null = null
  let point: Track & { kind: 'pointer' } | null = null
  let pointFrom: Vec2 | null = null
  let pointPos: Vec2 | null = null
  for (const track of timed.tracks) {
    if (track.start > t) break
    if (track.kind === 'reveal' && track.mode !== 'fade' && track.end - track.start >= 120) {
      if (t < track.end) { if (writing === null || track.start >= writing.start) writing = track }
      else if (lastEnded === null || track.end >= lastEnded.end) lastEnded = track
    } else if (track.kind === 'pointer') {
      pointFrom = pointPos
      point = track
      pointPos = t >= track.end || motion === 'reduced' ? track.to : track.to === null ? pointFrom : ((): Vec2 => {
        const from: Vec2 = pointFrom ?? track.to
        const p = easeInOut(progress(t, track))
        return [from[0] + (track.to[0] - from[0]) * p, from[1] + (track.to[1] - from[1]) * p] as Vec2
      })()
    }
  }
  if (motion === 'reduced') {
    if (point !== null && pointPos !== null && t - point.end < POINTER_HOLD) return { at: pointPos, tap: 0, alpha: 1, writing: false }
    return null
  }
  if (writing !== null && (point === null || writing.start >= point.start)) {
    const at = front(writing, progress(t, writing))
    if (at !== null) return { at, tap: 0, alpha: 1, writing: true }
  }
  if (point !== null && pointPos !== null && (lastEnded === null || point.start >= lastEnded.start || writing !== null)) {
    const since = t - point.end
    const alpha = since <= POINTER_HOLD ? 1 : clamp01(1 - (since - POINTER_HOLD) / POINTER_FADE)
    const tap = point.tap && since >= 0 && since < 450 ? Math.sin(Math.PI * since / 450) : 0
    if (alpha > 0) return { at: pointPos, tap, alpha, writing: false }
  }
  if (lastEnded !== null) {
    const since = t - lastEnded.end
    if (since < REST_AFTER_WRITE + POINTER_FADE) {
      const at = front(lastEnded, 1)
      const alpha = since <= REST_AFTER_WRITE ? 1 : clamp01(1 - (since - REST_AFTER_WRITE) / POINTER_FADE)
      if (at !== null) return { at, tap: 0, alpha, writing: false }
    }
  }
  return null
}

/** Translate+scale from an element's model box to its current box. */
function boxTransform(model: ElementModel, box: Rect): (p: Vec2) => Vec2 {
  const sx = model.box[2] === 0 ? 1 : box[2] / model.box[2]
  const sy = model.box[3] === 0 ? 1 : box[3] / model.box[3]
  return p => [box[0] + p[0] * sx, box[1] + p[1] * sy]
}

/**
 * Sample a scene.
 * @param timed - scene laid out in time.
 * @param t - ms from the scene start (clamped to [0, duration]).
 */
export function frameAt(timed: TimedScene, t: number, options: FrameOptions = {}): FrameState {
  const motion = options.motion ?? 'full'
  const time = Math.max(0, Math.min(timed.duration, t))
  const beat = beatAt(timed, time)
  const model = timed.model
  const params = paramsAt(timed, time, motion)
  const camera = cameraAt(timed, time, motion)
  const focus = focusAt(timed, time, motion)
  const kept = new Set(model.initial.kept)
  const items: FrameItem[] = []
  const boxes = new Map<string, Rect>()
  const frames = new Map<string, FrameMap>()
  const geo = new Map<string, GeoValue>()
  const solved = new Map<string, SolvedGeometry>()
  const env: RebuildEnv = { frame: id => frames.get(id), geo: id => geo.get(id), setGeo: (id, v) => { geo.set(id, v) } }
  const paramTracks = timed.tracks.filter(tr => tr.kind === 'param' && tr.start <= time)
  const changed = (el: ElementModel): boolean => el.rebuild !== undefined && el.params?.some(name => paramTracks.some(tr => tr.kind === 'param' && tr.name === name)) === true
  const solve = (el: ElementModel): SolvedGeometry => {
    const cached = solved.get(el.key)
    if (cached !== undefined) return cached
    const value = el.rebuild!(params, env)
    solved.set(el.key, value)
    return value
  }
  let eraser: { at: Vec2; alpha: number } | null = null
  for (const [key, el] of model.elements) {
    const tracks = timed.byKey.get(key) ?? []
    let reveal = kept.has(key) ? 1 : -1
    let erase = 0
    let eraseFront: number | undefined
    let box = el.box
    let movedAt = -1
    let morph: { next: string; p: number } | undefined
    let settled = true
    let visible = kept.has(key)
    let fade = 1
    let revealStart = -1
    for (const track of tracks) {
      if (track.kind === 'reveal') {
        if (time < track.start) continue
        visible = true
        revealStart = track.start
        if (motion === 'reduced') {
          fade = clamp01((time - track.start) / Math.max(1, Math.min(REDUCED_FADE, track.end - track.start)))
          reveal = 1
          if (fade < 1) settled = false
        } else {
          reveal = progress(time, track)
          if (reveal < 1) settled = false
        }
      } else if (track.kind === 'erase') {
        if (time < track.start) continue
        const p = motion === 'reduced' ? 1 : progress(time, track)
        if (p >= 1) { visible = false; break }
        erase = p
        settled = false
        if (el.sheet) continue
        eraseFront = track.sweep[0] + p * track.sweep[2]
        const y = track.sweep[1] + track.sweep[3] / 2 + Math.sin(p * Math.PI * 6) * Math.min(60, track.sweep[3] / 3)
        eraser = { at: [eraseFront, y], alpha: clamp01(Math.min(p * 8, (1 - p) * 8)) }
      } else if (track.kind === 'move') {
        if (time < track.start) continue
        const p = motion === 'reduced' ? 1 : easeInOut(progress(time, track))
        box = p >= 1 ? track.to : lerpRect(track.from, track.to, p)
        movedAt = track.start
        if (p < 1) settled = false
      } else if (track.kind === 'morph') {
        if (track.key === key) {
          if (time < track.start) continue
          const p = motion === 'reduced' ? 1 : easeInOut(progress(time, track))
          if (p >= 1) { visible = false; break }
          morph = { next: track.next, p }
          settled = false
        } else if (track.next === key) {
          // The morph result appears when the transformation finishes (the source draws the transition).
          if (time < track.end && motion !== 'reduced') { visible = false; break }
          if (time >= track.start) { visible = true; reveal = 1 }
        }
      } else if (track.kind === 'trace') {
        if (time < track.start) continue
        const along = model.elements.get(track.along)
        if (along === undefined) continue
        let trail = along.trail
        // A dot can have been drawn before the curve. Its path must not depend on iteration order.
        if (changed(along)) {
          try { trail = solve(along).trail } catch (_undefinedHere: unknown) { continue }
        }
        if (trail === undefined || trail.length === 0) continue
        const p = motion === 'reduced' ? 1 : progress(time, track)
        const at = pointOnTrail(trail, p, along.plotSpec?.y !== undefined)
        box = [at[0] - el.box[2] / 2, at[1] - el.box[3] / 2, el.box[2], el.box[3]]
        movedAt = track.start
        if (p < 1) settled = false
      }
    }
    if (!visible) continue
    if (el.kind === 'axes' && el.frameMap !== undefined) {
      const sx = el.box[2] === 0 ? 1 : box[2] / el.box[2]
      const sy = el.box[3] === 0 ? 1 : box[3] / el.box[3]
      const [ax, ay, aw, ah] = el.frameMap.area
      frames.set(el.id, { ...el.frameMap, area: [box[0] + (ax - el.box[0]) * sx, box[1] + (ay - el.box[1]) * sy, aw * sx, ah * sy] })
    }
    if (el.geo !== undefined) geo.set(el.id, el.geo)
    let inks: readonly Ink[] | undefined
    let text: string | undefined
    let inkRev: string | undefined
    if (el.params !== undefined && changed(el)) {
      // Acceptance samples every tween, but a log written by an older engine may not have been checked: an element
      // that does not exist for these values is drawn as nothing rather than failing the whole frame.
      try {
        const current = solve(el)
        inks = current.inks
        if (movedAt < 0 || paramTracks.some(tr => tr.kind === 'param' && tr.start > movedAt && el.params!.includes(tr.name))) box = current.box
        text = current.text
      } catch (_undefinedHere: unknown) {
        inks = []
      }
      inkRev = el.params.map(name => `${name}=${params[name] ?? ''}`).join(',')
      if (paramTracks.some(tr => tr.end > time && el.params!.includes((tr as Track & { kind: 'param' }).name))) settled = false
    }
    const dim = focus.keys === null || focus.keys.has(key) || revealStart >= focus.since ? 0 : focus.amount
    if (dim > 0 && dim < 1) settled = false
    const opacity = fade * (1 - dim * 0.75)
    boxes.set(key, box)
    if (el.sheet) {
      const { ink, text } = sampleSheet(el.sheet, timed, key, beat, time, motion === 'reduced')
      const slide = easeInOut(erase)
      const sheet = { ...ink, tx: box[0] - el.box[0] - slide * 1040, ty: box[1] - el.box[1], alpha: opacity * reveal * (1 - slide), settled: settled && ink.settled }
      items.push({ key, reveal, erase, box, opacity, text, sheet, settled: sheet.settled })
      continue
    }
    items.push({ key, reveal: Math.max(0, reveal), erase, ...(eraseFront === undefined ? {} : { eraseFront }), box, opacity, ...(morph === undefined ? {} : { morph }), ...(inks === undefined ? {} : { inks }), ...(text === undefined ? {} : { text }), ...(inkRev === undefined ? {} : { inkRev }), settled })
  }
  const pointer = pointerAt(timed, time, motion, (track, p) => {
    const el = model.elements.get(track.key)
    if (el === undefined) return null
    const current = solved.get(el.key)
    const source = current === undefined ? el : { ...el, ...current }
    const local = revealFront(source, p)
    if (local === null) return null
    return boxTransform(source, boxes.get(track.key) ?? source.box)(local)
  })
  return { t: time, beat, camera, pointer, eraser: motion === 'reduced' ? null : eraser, focus: focus.keys === null ? null : [...focus.keys], params, items }
}

function pointOnTrail(trail: readonly Vec2[], p: number, byX: boolean): Vec2 {
  if (trail.length === 1 || p <= 0) return trail[0]!
  // On y(x), advance the independent variable uniformly, not the screen arc length.
  const distance = (a: Vec2, b: Vec2) => byX ? Math.abs(b[0] - a[0]) : Math.hypot(b[0] - a[0], b[1] - a[1])
  let total = 0
  for (let i = 1; i < trail.length; i += 1) total += distance(trail[i - 1]!, trail[i]!)
  let target = total * Math.min(1, p)
  for (let i = 1; i < trail.length; i += 1) {
    const a = trail[i - 1]!
    const b = trail[i]!
    const seg = distance(a, b)
    if (target <= seg || i === trail.length - 1) {
      const k = seg === 0 ? 0 : Math.min(1, target / seg)
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
    }
    target -= seg
  }
  return trail[trail.length - 1]!
}
