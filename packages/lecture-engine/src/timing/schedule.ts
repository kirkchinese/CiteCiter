/**
 * Action scheduling inside a beat (Manim chaining + bookmark cues):
 * start = cue time if `at`, the previous start if `with`, else the previous end; duration = `dur` or natural × speed;
 * beat length = max(narration, last action end) + pause (default 400). Waits and checks add no canonical time. A cue
 * the narration does not have is the beat's start for `at: 0`, and otherwise the previous end.
 */
import type { CueRef, Speed } from '../protocol/types.ts'

export const SPEED_FACTOR: Readonly<Record<Speed, number>> = { instant: 0, fast: 0.6, normal: 1, slow: 1.6 }
export const DEFAULT_PAUSE = 400

export interface ScheduleItem {
  readonly at?: CueRef
  readonly with?: boolean
  readonly dur?: number
  readonly speed?: Speed
  /** Natural duration at normal speed, ms. */
  readonly natural: number
}

export interface BeatSchedule {
  readonly actions: readonly (readonly [number, number])[]
  /** max(narration, actions) + pause. */
  readonly ms: number
}

export const cueKey = (ref: CueRef): string => String(ref)

/**
 * Time of a cue in a timing record: own, finite entries only, so a name that Object.prototype carries never reads as
 * a time.
 * @returns the time, or `undefined` when the record has no such cue.
 */
export function cueTime(cues: Readonly<Record<string, number>>, name: string): number | undefined {
  if (!Object.hasOwn(cues, name)) return undefined
  const value = cues[name]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function scheduleBeat(items: readonly ScheduleItem[], cues: Readonly<Record<string, number>>, sayMs: number, pause: number | undefined): BeatSchedule {
  let prevStart = 0
  let prevEnd = 0
  let last = 0
  const actions: [number, number][] = []
  for (const item of items) {
    const start = item.at !== undefined ? (cueTime(cues, cueKey(item.at)) ?? (cueKey(item.at) === '0' ? 0 : prevEnd)) : item.with === true ? prevStart : prevEnd
    const dur = item.dur ?? Math.round(item.natural * SPEED_FACTOR[item.speed ?? 'normal'])
    const end = start + dur
    actions.push([Math.round(start), Math.round(end)])
    prevStart = start
    prevEnd = end
    last = Math.max(last, end)
  }
  return { actions, ms: Math.round(Math.max(sayMs, last) + (pause ?? DEFAULT_PAUSE)) }
}

/** Clamp helper for natural durations. */
export const clampMs = (value: number, lo: number, hi: number): number => Math.round(Math.max(lo, Math.min(hi, value)))
