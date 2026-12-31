/** Portable `LectureDocument` export and import (standalone apps play lectures exported from a Topic). */
import type { LectureCallMeta, LectureDocument } from '../protocol/types.ts'
import type { EngineOptions, LectureState } from '../engine/state.ts'
import { EMPTY_LECTURE } from '../engine/state.ts'
import { acceptCall } from '../engine/call.ts'
import { startScene } from '../engine/accept.ts'
import { parseScene } from '../protocol/schema.ts'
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
      ...(scene.era.engine === ENGINE_ID ? {} : { engine: scene.era.engine }),
    })),
    assets: {},
  }
}

/** Rebuild lecture state from a document, replaying each scene with its pinned resolution and the rules of its maker. */
export function fromLectureDocument(doc: LectureDocument, options: EngineOptions): LectureState {
  let state = EMPTY_LECTURE
  for (const scene of doc.scenes) {
    // The scene starts with its maker's rules, whoever made the beats that survived in it.
    const parsed = parseScene(scene.spec, 'scene', true)
    if ('issue' in parsed) continue
    state = startScene(state, parsed.scene, scene.engine, options.math)
    for (let i = 0; i < scene.beats.length; i += 24) {
      const beats = scene.beats.slice(i, i + 24)
      const resolved = scene.resolved.slice(i, i + 24)
      const meta: LectureCallMeta = { v: 1, engine: scene.engine ?? ENGINE_ID, timing: 1, scene: '', newScene: false, accepted: resolved.length, beats: resolved }
      state = acceptCall(state, { beats }, options, meta).state
    }
  }
  return state
}
