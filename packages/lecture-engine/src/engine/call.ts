/**
 * One `board_lecture` call: an optional new scene, an optional `replaceFrom`, then beats accepted one by one until the
 * first rejection. `LiveCall` drives the same chain incrementally from the stream scanner; `acceptCall` runs it on
 * complete arguments (execute) or replays it with pinned meta (projection).
 */
import type { Id, LectureCallMeta, ResolvedBeat, SceneSpec } from '../protocol/types.ts'
import { LIMITS } from '../protocol/limits.ts'
import { parseScene } from '../protocol/schema.ts'
import { FORMAT_COMPLETE } from '../protocol/guidance.ts'
import { type BeatAccepted, type BeatOutcome, acceptBeat, startScene, truncateScene } from './accept.ts'
import type { EngineOptions, LectureState } from './state.ts'
import { ENGINE_ID } from '../version.ts'

export interface Rejection {
  /** Index of the rejected beat in the call (−1 for call-level problems). */
  readonly beat: number
  readonly beatId?: string
  readonly path: string
  readonly message: string
}

export interface CallOutcome {
  readonly state: LectureState
  readonly accepted: number
  readonly total: number
  readonly sceneId: Id | null
  readonly sceneTitle: string
  readonly newScene: boolean
  /** Canonical duration of the scene after the call, ms. */
  readonly durationMs: number
  readonly beatIds: readonly Id[]
  /** Element ids visible at the end of the scene. */
  readonly visible: readonly Id[]
  /** Content on the board at the end of the scene that was written without an id, so it cannot be referred to. */
  readonly unnamed: number
  readonly warnings: readonly string[]
  /** Plain facts that ask for no correction, such as writing that went on on another panel. */
  readonly notes?: readonly string[]
  readonly rejection?: Rejection
  readonly meta: LectureCallMeta
}

/** Incremental driver of one call (the live tap and execute share it). */
export class LiveCall {
  readonly #base: LectureState
  #state: LectureState
  readonly #options: EngineOptions
  readonly #pinned: LectureCallMeta | undefined
  readonly #compiled: boolean
  #started = false
  #newScene = false
  #replaceFrom: Id | undefined
  #accepted: ResolvedBeat[] = []
  #warnings: string[] = []
  #notes: string[] = []
  #rejection: Rejection | undefined
  #total = 0

  constructor(base: LectureState, options: EngineOptions, pinned?: LectureCallMeta, compiled = pinned !== undefined) {
    this.#base = base
    this.#state = base
    this.#options = options
    this.#pinned = pinned
    this.#compiled = compiled
  }

  get state(): LectureState { return this.#state }
  get rejected(): boolean { return this.#rejection !== undefined }
  get accepted(): readonly ResolvedBeat[] { return this.#accepted }

  /**
   * Apply the call header. Must run before the first beat.
   * @returns a rejection when the header is invalid.
   */
  begin(scene: unknown, replaceFrom: unknown): Rejection | null {
    if (this.#started) return null
    this.#started = true
    if (scene !== undefined) {
      const parsed = parseScene(scene, 'scene', this.#compiled)
      if ('issue' in parsed) return this.#reject({ beat: -1, path: parsed.issue.path, message: parsed.issue.message })
      if (this.#state.scenes.length >= LIMITS.scenes) return this.#reject({ beat: -1, path: 'scene', message: `a lecture has at most ${LIMITS.scenes} scenes` })
      this.#state = startScene(this.#state, parsed.scene, this.#pinned?.engine, this.#options.math)
      this.#newScene = true
      if (replaceFrom !== undefined) this.#warnings.push('replaceFrom ignored: a new scene starts clean')
      return null
    }
    const last = this.#state.scenes[this.#state.scenes.length - 1]
    // The board of the earlier Citer is read-only history: a call without a scene starts a new one after it.
    if (last === undefined || last.legacy === true) {
      this.#state = startScene(this.#state, { title: 'Lecture' }, this.#pinned?.engine, this.#options.math)
      this.#newScene = true
      this.#warnings.push('no scene given; started scene "Lecture"')
    }
    if (replaceFrom !== undefined) {
      if (typeof replaceFrom !== 'string') return this.#reject({ beat: -1, path: 'replaceFrom', message: 'replaceFrom is a beat id' })
      const truncated = truncateScene(this.#state, replaceFrom)
      if (truncated === null) {
        // Usually a resend of a rejected beat, which was never added: there is nothing to replace, so the beats append.
        const ids = this.#state.scenes[this.#state.scenes.length - 1]?.beats.map(b => b.id) ?? []
        this.#warnings.push(`replaceFrom "${replaceFrom}" is not in the current scene (beats: ${ids.join(', ') || 'none'}); nothing was replaced`)
      } else {
        this.#state = truncated
        this.#replaceFrom = replaceFrom
      }
    }
    return null
  }

  /** Accept the next beat. After a rejection every later beat is refused. */
  beat(value: unknown): BeatOutcome {
    if (!this.#started) this.begin(undefined, undefined)
    const index = this.#total
    this.#total += 1
    if (this.#rejection !== undefined) return { ok: false, path: `beats[${index}]`, message: 'not applied after an earlier rejection' }
    if (index >= LIMITS.beatsPerCall) {
      // The complete call would be refused as a whole; a streamed call must not show more than it can keep.
      const message = `at most ${LIMITS.beatsPerCall} beats per call`
      this.#reject({ beat: index, path: 'beats', message })
      return { ok: false, path: `beats[${index}]`, message }
    }
    const pinned = this.#pinned !== undefined && index < this.#pinned.accepted ? this.#pinned.beats[index] : undefined
    const outcome = acceptBeat(this.#state, value, `beats[${index}]`, this.#options, pinned, this.#compiled)
    if (!outcome.ok) {
      this.#reject({ beat: index, ...(outcome.beatId === undefined ? {} : { beatId: outcome.beatId }), path: outcome.path, message: outcome.message })
      return outcome
    }
    this.#state = outcome.state
    this.#accepted.push(outcome.resolved)
    this.#warnings.push(...outcome.warnings)
    this.#notes.push(...(outcome.notes ?? []))
    return outcome
  }

  #reject(rejection: Rejection): Rejection {
    this.#rejection ??= rejection
    return rejection
  }

  /** A trailing note-only code beat decorates this call's last shot. No new action, timing or element is created. */
  annotateLast(note: string): BeatAccepted | undefined {
    const scene = this.#state.scenes.at(-1)
    const last = scene?.beats.at(-1)
    if (!this.#compiled || !this.#accepted.length || !scene || !last?.spec.say || !last.spec.code || last.spec.code.note) return undefined
    const beat = { ...last, spec: { ...last.spec, code: { ...last.spec.code, note } } }
    this.#state = { scenes: [...this.#state.scenes.slice(0, -1), { ...scene, beats: [...scene.beats.slice(0, -1), beat] }] }
    return { ok: true, state: this.#state, beat, resolved: beat.resolved, warnings: [] }
  }

  /**
   * Refuse the whole call before any beat, for example when the arguments are not an object.
   * @returns the outcome of a call without effect.
   */
  refuse(path: string, message: string, total = 0): CallOutcome {
    this.#reject({ beat: -1, path, message })
    return this.finish(total)
  }

  /**
   * Close the call: totals, visible elements and the meta to pin in the tool result. A call that accepted no beat has
   * no effect, whatever its meta claims: its new scene and its `replaceFrom` truncation are dropped, so the state is
   * the base state.
   */
  finish(total?: number): CallOutcome {
    const empty = this.#accepted.length === 0
    const state = empty ? this.#base : this.#state
    const newScene = !empty && this.#newScene
    const replaceFrom = empty ? undefined : this.#replaceFrom
    const scene = state.scenes[state.scenes.length - 1]
    const meta: LectureCallMeta = {
      v: 1,
      // The engine that made the call, kept through every replay: rules for old lectures read it.
      engine: this.#pinned?.engine ?? ENGINE_ID,
      timing: 1,
      scene: scene?.id ?? 's0',
      newScene,
      ...(replaceFrom === undefined ? {} : { replaceFrom }),
      accepted: this.#accepted.length,
      beats: this.#accepted,
    }
    return {
      state,
      accepted: this.#accepted.length,
      total: total ?? this.#total,
      sceneId: scene?.id ?? null,
      sceneTitle: scene?.spec.title ?? '',
      newScene,
      durationMs: scene?.endMs ?? 0,
      beatIds: this.#accepted.map(b => b.id),
      visible: scene === undefined ? [] : [...scene.live.keys()].filter(id => !id.startsWith('_')),
      unnamed: scene === undefined ? 0 : [...scene.live.values()].filter(el => el.id.startsWith('_') && el.model.role === 'content').length,
      warnings: this.#warnings,
      ...(this.#notes.length > 0 ? { notes: this.#notes } : {}),
      ...(this.#rejection === undefined ? {} : { rejection: this.#rejection }),
      meta,
    }
  }
}

/** Byte length of the serialized arguments (UTF-8). */
export function argsBytes(args: unknown): number {
  return new TextEncoder().encode(JSON.stringify(args) ?? '').length
}

/**
 * Accept a complete call.
 * @param pinned - meta of a committed call to replay (layout and timing are taken from it).
 */
export function acceptCall(state: LectureState, args: unknown, options: EngineOptions, pinned?: LectureCallMeta): CallOutcome {
  const call = new LiveCall(state, options, pinned)
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    return call.refuse('arguments', 'arguments must be an object with "beats"')
  }
  const record = args as { readonly scene?: unknown; readonly replaceFrom?: unknown; readonly beats?: unknown }
  if (pinned === undefined && argsBytes(args) > LIMITS.argsBytes) {
    return call.refuse('arguments', `arguments exceed ${LIMITS.argsBytes / 1024} KB; send fewer beats per call`)
  }
  const beats = Array.isArray(record.beats) ? record.beats : null
  if (beats === null || beats.length === 0) return call.refuse('beats', 'beats must be a non-empty array')
  if (beats.length > LIMITS.beatsPerCall) return call.refuse('beats', `at most ${LIMITS.beatsPerCall} beats per call`, beats.length)
  const header = call.begin(record.scene, record.replaceFrom)
  if (header !== null) return call.finish(beats.length)
  const limit = pinned === undefined ? beats.length : Math.min(beats.length, pinned.accepted)
  for (let i = 0; i < limit; i += 1) {
    const outcome = call.beat(beats[i])
    if (!outcome.ok) break
  }
  return call.finish(beats.length)
}

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

/**
 * Warnings that say the same of several elements, said once: "b3 segS, segL: size sets only …". A warning of the form
 * "<beat> <element>: <message>" joins the first one with its message; any other stays as it is.
 */
function grouped(warnings: readonly string[]): string[] {
  const out: string[] = []
  const groups = new Map<string, { readonly at: number; readonly subjects: (readonly [string, string])[] }>()
  for (const warning of warnings) {
    const m = /^(\S+) ([^:]+): (.+)$/su.exec(warning)
    if (m === null) { out.push(warning); continue }
    const [, beat, subject, message] = m as unknown as readonly [string, string, string, string]
    const group = groups.get(message)
    if (group === undefined) {
      groups.set(message, { at: out.length, subjects: [[beat, subject]] })
      out.push(warning)
      continue
    }
    group.subjects.push([beat, subject])
    const oneBeat = group.subjects.every(([b]) => b === group.subjects[0]![0])
    const who = oneBeat ? `${beat} ${group.subjects.map(([, s]) => s).join(', ')}` : group.subjects.map(([b, s]) => `${b} ${s}`).join(', ')
    out[group.at] = `${who}: ${message}`
  }
  return out
}

/**
 * Model-visible result text (compact; meta stays out of the model's view). A rejection says how to go on, because the
 * next call depends on it: accepted beats stay, so the rest continues without a header; a call that kept nothing is
 * sent again whole, header included. It also says that the format needs no looking up, because models that meet a
 * refusal otherwise search the disk for the plugin's source, which costs the student minutes.
 * @param header - the call's header field: `scene` on the board, `part` in a code lecture.
 */
export function renderCallResult(outcome: CallOutcome, header = 'scene'): string {
  const lines: string[] = []
  const name = `${header.charAt(0).toUpperCase()}${header.slice(1)} ${outcome.sceneId ?? '-'}`
  const title = outcome.sceneTitle === '' ? '' : ` "${outcome.sceneTitle}"`
  const range = outcome.beatIds.length === 0 ? 'no beats' : outcome.beatIds.length === 1 ? outcome.beatIds[0]! : `${outcome.beatIds[0]}-${outcome.beatIds[outcome.beatIds.length - 1]}`
  if (outcome.rejection === undefined) {
    lines.push(`${name}${title}: accepted ${range} of ${outcome.total} (${seconds(outcome.durationMs)}).`)
  } else {
    const r = outcome.rejection
    lines.push(`${name}${title}: accepted ${outcome.accepted === 0 ? 'nothing' : range} of ${outcome.total}.`)
    const where = r.beat < 0 ? r.path : `${r.beatId ?? `beats[${r.beat}]`} rejected: ${r.path.replace(/^beats\[\d+\]\.?/u, '') || 'beat'}`
    lines.push(`${`${where}${r.beat < 0 ? ':' : ''} ${r.message}.`.replace(/([.?!])\.$/u, '$1')} ${FORMAT_COMPLETE}`)
    if (outcome.accepted === 0) lines.push(`Nothing of this call was applied: send the whole call again, corrected, with its ${header} if it had one.`)
    else if (outcome.total > r.beat + 1) lines.push(`Not applied: beats ${r.beat + 2}-${outcome.total}. Send the rejected beat and the rest again in a new call, corrected and without ${header}, so they continue this ${header}.`)
    else lines.push(`Send it again in a new call, corrected and without ${header}, so it continues this ${header}.`)
  }
  const visible = outcome.visible
  const unnamed = outcome.unnamed === 0 ? '' : `; ${outcome.unnamed} more without an id, which cannot be targeted`
  // Every name and warning: a name left out could not be targeted next, a warning left out could not be fixed.
  lines.push(`Visible at end: ${visible.length === 0 ? 'nothing named' : visible.join(', ')} (${visible.length})${unnamed}.`)
  if (outcome.notes !== undefined && outcome.notes.length > 0) lines.push(`Notes: ${outcome.notes.join('; ')}.`)
  if (outcome.warnings.length > 0) lines.push(`Warnings: ${grouped(outcome.warnings).join('; ')}.`)
  return lines.join('\n')
}

export type { SceneSpec }
