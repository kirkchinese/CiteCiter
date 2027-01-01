/** Shared test helpers: sample lectures, MathJax provider, SVG frames at beat boundaries. */
import { mathJaxProvider } from '../src/math/mathjax.ts'
import { EMPTY_LECTURE, type LectureState, sceneModel } from '../src/engine/state.ts'
import { acceptCall, type CallOutcome } from '../src/engine/call.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { displayList } from '../src/engine/display.ts'
import { toSvg } from '../src/render-svg/index.ts'
import { LECTURES } from '../demo/lectures/index.ts'
import type { BoardLectureArgs } from '../src/protocol/types.ts'

export const math = mathJaxProvider()
export const options = { math }
export { LECTURES }

export function run(calls: readonly unknown[], state: LectureState = EMPTY_LECTURE): { readonly state: LectureState; readonly outcomes: CallOutcome[] } {
  const outcomes: CallOutcome[] = []
  for (const call of calls) {
    const outcome = acceptCall(state, call, options)
    outcomes.push(outcome)
    state = outcome.state
  }
  return { state, outcomes }
}

/** SVG of every scene at every beat end (and the start), keyed "s1/b3". */
export function beatFrames(state: LectureState): Map<string, string> {
  const out = new Map<string, string>()
  for (const scene of state.scenes) {
    const timed = timeScene(sceneModel(scene))
    out.set(`${scene.id}/start`, toSvg(displayList(timed, frameAt(timed, 0)), { width: 800 }))
    timed.model.beats.forEach((b, i) => {
      const t = timed.beatStart[i]! + timed.timings[i]!.ms
      out.set(`${scene.id}/${b.id}`, toSvg(displayList(timed, frameAt(timed, t)), { width: 800 }))
    })
  }
  return out
}

/** Deterministic PRNG for property tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type { BoardLectureArgs }
