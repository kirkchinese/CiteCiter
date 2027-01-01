/**
 * Timeline: maps beats to playback time. Canonical timing comes from the resolved beats; narration audio (TTS or a
 * system voice) can replace a beat's narration length and cue times, and the same schedule function re-runs with the
 * pinned action durations. Addresses (`b4`, `b4:start`, `b4:2`, `b4:50%`, `end`) stay stable across retiming.
 */
import type { BeatTiming, Id } from '../protocol/types.ts'
import type { BeatModel, SceneModel, Track } from './model.ts'
import { LIMITS } from '../protocol/limits.ts'
import { cueTime, scheduleBeat } from '../timing/schedule.ts'
import { narrationTiming } from '../timing/narration.ts'

export interface TimedScene {
  readonly model: SceneModel
  readonly timings: readonly BeatTiming[]
  readonly beatStart: readonly number[]
  readonly duration: number
  /** Absolute tracks sorted by start. */
  readonly tracks: readonly Track[]
  readonly byKey: ReadonlyMap<string, readonly Track[]>
  /** Times where playback holds for the student (ends of `wait` and `check` beats). */
  readonly stops: readonly { readonly beat: number; readonly at: number }[]
}

/** Canonical timing of a beat from its resolution. */
export function canonicalTiming(beat: BeatModel): BeatTiming {
  const words = narrationTiming(beat.narration).words
  return { beat: beat.id, source: 'canonical', sayMs: beat.resolved.sayMs, cues: beat.resolved.cues, words, actions: beat.resolved.actions, ms: beat.resolved.ms }
}

/**
 * Re-time a beat for a measured narration (audio). Action durations stay pinned; starts follow the new cues.
 * @param sayMs - measured narration length.
 * @param cues - measured cue times (ms from the beat start); missing cues scale proportionally.
 */
export function retimeBeat(beat: BeatModel, sayMs: number, cues: Readonly<Record<string, number>>, source: BeatTiming['source'], words?: BeatTiming['words']): BeatTiming {
  const canonical = beat.resolved
  // Measured audio is outside input: non-finite lengths fall back to the canonical timing.
  const said = Number.isFinite(sayMs) && sayMs >= 0 ? Math.min(sayMs, LIMITS.beatMs) : canonical.sayMs
  sayMs = said
  const ratio = canonical.sayMs > 0 ? sayMs / canonical.sayMs : 1
  const allCues: Record<string, number> = {}
  for (const [name, ms] of Object.entries(canonical.cues)) {
    if (name in Object.prototype) continue
    const measured = cueTime(cues, name)
    allCues[name] = Math.round(Math.max(0, Math.min(sayMs, measured ?? ms * ratio)))
  }
  const actions = beat.spec.do ?? []
  const items = actions.map((a, i) => {
    const [s, e] = canonical.actions[i] ?? [0, 0]
    return { natural: 0, dur: e - s, ...(a.at === undefined ? {} : { at: a.at }), ...(a.with === undefined ? {} : { with: a.with }) }
  })
  const schedule = scheduleBeat(items, allCues, sayMs, beat.spec.pause)
  return { beat: beat.id, source, sayMs: Math.round(sayMs), cues: allCues, ...(words === undefined ? {} : { words }), actions: schedule.actions, ms: schedule.ms }
}

const holds = (beat: BeatModel): boolean => beat.then === 'wait' || typeof beat.then === 'object'

/** Lay a scene out in time with optional per-beat overrides. */
export function timeScene(model: SceneModel, overrides?: ReadonlyMap<Id, BeatTiming>): TimedScene {
  const timings = model.beats.map(b => overrides?.get(b.id) ?? canonicalTiming(b))
  const beatStart: number[] = []
  let t = 0
  for (const timing of timings) { beatStart.push(t); t += timing.ms }
  const tracks: Track[] = model.tracks.map(spec => {
    const timing = timings[spec.beat]!
    const [as, ae] = timing.actions[spec.action] ?? [0, 0]
    const base = beatStart[spec.beat]!
    // Implicit tracks (a camera pan that follows a write) are timed relative to their action, not scheduled; keep
    // them inside their beat so the beat's last frame shows where the beat leaves the board.
    const beatEnd = base + timing.ms
    const start = Math.min(beatEnd, base + as + (spec.rel?.[0] ?? 0))
    const end = Math.min(beatEnd, spec.rel?.[1] === null || spec.rel?.[1] === undefined ? base + ae : base + as + spec.rel[1])
    return { ...spec, start, end: Math.max(start, end) } as Track
  })
  tracks.sort((a, b) => a.start - b.start || a.beat - b.beat || a.action - b.action)
  const byKey = new Map<string, Track[]>()
  const add = (key: string, track: Track) => { const list = byKey.get(key); if (list === undefined) byKey.set(key, [track]); else list.push(track) }
  for (const track of tracks) {
    switch (track.kind) {
      case 'reveal': case 'move': case 'trace': add(track.key, track); break
      case 'morph': add(track.key, track); add(track.next, track); break
      case 'erase': for (const key of track.keys) add(key, track); break
      default: break
    }
  }
  const stops = model.beats.flatMap((b, i) => holds(b) ? [{ beat: i, at: beatStart[i]! + timings[i]!.ms }] : [])
  return { model, timings, beatStart, duration: t, tracks, byKey, stops }
}

/** Beat index at a time (the last beat that started at or before t). */
export function beatAt(timed: TimedScene, t: number): number {
  let lo = 0
  let hi = timed.beatStart.length - 1
  if (hi < 0) return -1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (timed.beatStart[mid]! <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}

/**
 * Resolve an address to a time: "b4" (end of beat 4), "b4:start", "b4:2" (cue 2), "b4:50%", "end", or a beat id.
 * @returns null for unknown beats or cues.
 */
export function resolveAddress(timed: TimedScene, address: string): number | null {
  const a = address.trim()
  if (a === 'end') return timed.duration
  if (a === 'start') return 0
  const m = /^([A-Za-z][\w-]*)(?::(start|end|\d+%|[\w-]+))?$/u.exec(a)
  if (m === null) return null
  const index = timed.model.beats.findIndex(b => b.id === m[1])
  if (index < 0) return null
  const start = timed.beatStart[index]!
  const timing = timed.timings[index]!
  const sub = m[2]
  if (sub === undefined || sub === 'end') return start + timing.ms
  if (sub === 'start') return start
  if (sub.endsWith('%')) return start + timing.ms * Math.min(100, Number(sub.slice(0, -1))) / 100
  const cue = cueTime(timing.cues, sub)
  return cue === undefined ? null : start + cue
}

/** Human address of a time, e.g. "b3 (12.4 s)". */
export function addressOf(timed: TimedScene, t: number): string {
  const i = beatAt(timed, t)
  if (i < 0) return 'start'
  return timed.model.beats[i]!.id
}
