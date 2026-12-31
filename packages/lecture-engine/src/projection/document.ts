/** Portable `LectureDocument` export and import (standalone apps play lectures exported from a Topic). */
import type { LectureCallMeta, LectureDocument } from '../protocol/types.ts'
import type { EngineOptions, LectureState } from '../engine/state.ts'
import { EMPTY_LECTURE } from '../engine/state.ts'
import { acceptCall } from '../engine/call.ts'
import { ENGINE_ID } from '../version.ts'

/** Export the non-legacy scenes of a lecture with their pinned resolution. */
export function toLectureDocument(state: LectureState, title: string): LectureDocument {
  return {
    format: 'citer-lecture',
    version: 1,
    title,
    scenes: state.scenes.filter(s => s.legacy !== true).map(scene => ({
      spec: scene.spec,
      beats: scene.beats.map(b => b.spec),
      resolved: scene.beats.map(b => b.resolved),
      ...(scene.beats.some(b => b.engine !== undefined) ? { engines: scene.beats.map(b => b.engine ?? ENGINE_ID) } : {}),
    })),
    assets: {},
  }
}

/** Rebuild lecture state from a document, replaying each scene with its pinned resolution and the engines that made it. */
export function fromLectureDocument(doc: LectureDocument, options: EngineOptions): LectureState {
  let state = EMPTY_LECTURE
  for (const scene of doc.scenes) {
    const engineAt = (i: number) => scene.engines?.[i] ?? ENGINE_ID
    let i = 0
    while (i < scene.beats.length) {
      // One replay per run of beats made by one engine, at most 24 beats.
      let end = i + 1
      while (end < scene.beats.length && end - i < 24 && engineAt(end) === engineAt(i)) end += 1
      const beats = scene.beats.slice(i, end)
      const resolved = scene.resolved.slice(i, end)
      const meta: LectureCallMeta = { v: 1, engine: engineAt(i), timing: 1, scene: '', newScene: i === 0, accepted: resolved.length, beats: resolved }
      state = acceptCall(state, i === 0 ? { scene: scene.spec, beats } : { beats }, options, meta).state
      i = end
    }
  }
  return state
}
