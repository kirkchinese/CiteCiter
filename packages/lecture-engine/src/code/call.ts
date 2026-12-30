/** The live tap and execute run the same compiler. Only the checked, compiled prefix becomes a pin. */
import { LiveCall, argsBytes, type CallOutcome, type Rejection } from '../engine/call.ts'
import type { BeatOutcome, BeatRejected } from '../engine/accept.ts'
import type { EngineOptions, LectureState, SceneState } from '../engine/state.ts'
import { LIMITS } from '../protocol/limits.ts'
import { dropStray, firstIssue, type ShapeIssue } from '../protocol/schema.ts'
import type { ActionSpec, BeatSpec, BoardLectureArgs, SceneSpec, Vec2 } from '../protocol/types.ts'
import type { CodeBeatSpec, CodeEffect, CodeHeader, CodeLectureArgs, CodeLook, CodeScene, CodeShot, CodeSlice, CodeSource } from './types.ts'
import { codeBeatSchema, headerSchema, parseCodeRef, parseLook, resolveLook } from './schema.ts'
import { textMathProvider } from '../math/provider.ts'
import { typeset } from '../text/typeset.ts'
import { parseNarration } from '../timing/narration.ts'

function partScene(state: LectureState, header: CodeHeader): SceneSpec | undefined {
  const { part, reason, plan, effects } = header
  if (!part) return undefined
  const code: CodeScene = {
    kind: part.kind, ...(part.kind === 'change' ? { n: state.scenes.filter(s => s.spec.code?.kind === 'change').length + 1 } : {}),
    ...(part.before ? { before: part.before } : {}), ...(part.after ? { after: part.after } : {}),
    ...(reason ? { reason } : {}), ...(plan ? { plan } : {}), ...(effects ? { effects } : {}),
  }
  return { title: part.title, code }
}

function overview(scene: SceneState, beat: CodeBeatSpec, actions: ActionSpec[]): void {
  const code = scene.spec.code!
  const show = beat.show ?? (scene.beats.length === 0 ? 'before' : scene.beats.length === 1 ? 'after' : 'plan')
  const size = [44, 40, 36, 32, 28].find(size => [code.before!, code.after!].every(text =>
    typeset(text, { size, maxWidth: 594, font: 'hand', align: 'start', color: 'chalk', math: textMathProvider }).height <= 270)) ?? 28
  for (const key of ['before', 'after'] as const) {
    if (key === 'after' && show === 'before') break
    if (scene.live.has(key)) continue
    const x = key === 'before' ? 88 : 906
    if (key === 'after') actions.push({ op: 'draw', el: { shape: 'arrow', points: [[704, 277], [844, 277]], color: 'chalk' } })
    actions.push({ op: 'write', el: { text: key === 'before' ? '以前' : '现在', color: key === 'before' ? 'pink' : 'green', size: 40, pos: [x, 132] }, dur: 350 },
      { op: 'write', el: { id: key, text: code[key]!, pos: [x, 200], w: 594, h: 270, size }, dur: 780 })
  }
  if (show === 'plan' && code.plan?.length && !scene.live.has('plan')) {
    const plan = code.plan.length > 12 ? [...code.plan.slice(0, 11), '…'] : code.plan
    const columns = plan.length > 6 ? 2 : 1
    const rows = Math.ceil(plan.length / columns)
    const pitch = Math.min(96, 366 / rows)
    plan.forEach((text, i) => {
      const x = 88 + 744 * Math.floor(i / rows), y = 492 + pitch * (i % rows)
      actions.push({ op: 'write', el: { id: i ? `plan${i + 1}` : 'plan', text: `${i + 1}`, color: 'yellow', size: 42, pos: [x, y] }, dur: 100 },
        { op: 'write', el: { text, size: rows > 4 ? 32 : 40, pos: [x + 68, y], w: columns === 1 ? 1360 : 630, h: pitch - 8 }, dur: 450 })
    })
  }
}

/** A long reference is legal: pin only the window around the requested rows, never a whole large file. */
function windowOf(source: CodeSlice, look?: CodeLook): CodeSlice {
  const rows = source.rows
  if (rows.length <= 120) return source
  const target = look ? rows.findIndex(row => row[look.side] === look.from) : rows.findIndex(row => row.kind !== 'context')
  const start = Math.min(rows.length - 120, Math.max(0, target - 24))
  return { ...source, rows: rows.slice(start, start + 120) }
}

function draw(scene: SceneState, actions: ActionSpec[], beat: CodeBeatSpec, sheet: CodeSlice, look: CodeLook | undefined, change: boolean): boolean {
  const old = [...scene.live.keys()].filter(id => id.startsWith('sketch'))
  if (change || beat.draw) {
    const targets = change && scene.live.has('sheet') ? ['sheet', ...old] : old
    if (targets.length) actions.push({ op: 'erase', targets, dur: 290 })
  }
  if (change) actions.push({ op: 'show', el: { id: 'sheet', sheet } })
  if (!beat.draw) return !change && old.length > 0
  const index = look ? sheet.rows.findIndex(row => row[look.side] === look.from) : -1
  const bottom = index >= 0 && index < Math.min(9, sheet.rows.length * 0.5)
  const shift = ([x, y]: Vec2): Vec2 => [1080 + x, (bottom ? 510 : 150) + y]
  for (const [i, el] of beat.draw.entries()) {
    actions.push({ op: el.shape ? 'draw' : 'write', el: { ...el, id: `sketch${bottom ? 'B' : 'T'}${i}`, size: el.size ?? 30,
      ...(el.pos ? { pos: shift(el.pos) } : {}), ...(el.points ? { points: el.points.map(shift) } : {}) } })
  }
  return !!beat.draw.length
}

/** A large same-size replacement is normally N removed rows then N added rows. Keep matching offsets together. */
function replacement(all: CodeSlice, look: CodeLook): CodeSlice | undefined {
  const rows = all.rows
  const index = rows.findIndex(row => row[look.side] === look.from)
  if (index === -1 || rows[index]!.kind === 'context') return undefined
  let start = index, end = index + 1
  while (start && rows[start - 1]!.kind !== 'context') start--
  while (end < rows.length && rows[end]!.kind !== 'context') end++
  const count = (end - start) / 2
  if (!Number.isInteger(count) || count <= 60) return undefined
  const middle = start + count
  if (!rows.slice(start, middle).every(r => r.kind === 'remove') || !rows.slice(middle, end).every(r => r.kind === 'add')) return undefined
  const focus = index - (look.side === 'old' ? start : middle)
  const length = Math.min(60, Math.max(7, look.to - look.from + 1))
  const offset = Math.max(0, Math.min(focus - 3, count - length))
  return { ...all, rows: [...rows.slice(start + offset, start + offset + length), ...rows.slice(middle + offset, middle + offset + length)] }
}

/** Keep one scrollable sheet for multiple ranges of a hunk. A short file can serve the same purpose for path ranges. */
function context(source: CodeSource, slice: CodeSlice, effect: boolean, look?: CodeLook): CodeSlice {
  const all = source.slice(slice.hunk && !effect ? { hunk: slice.hunk } : { path: slice.path })
  if (typeof all === 'string' || all.file !== slice.file || !all.rows.length) return slice
  if (look && all.rows.length > 120) {
    const paired = replacement(all, look)
    if (paired) return paired
  }
  if (!effect) return all.rows.length <= 120 ? all : slice
  if (slice.rows.length > 2 || !look) return slice
  const i = all.rows.findIndex(row => row[look.side] === look.from)
  return i < 0 ? slice : { ...slice, rows: all.rows.slice(Math.max(0, i - 3), i + 4) }
}

/** A spoken review need not be about any one caller. Only an explicit code reference selects a sheet. */
function recap(state: LectureState, beat: CodeBeatSpec, actions: ActionSpec[]): void {
  const scene = state.scenes.at(-1)!
  const effects = scene.spec.code!.effects?.slice(0, 5) ?? []
  const changes = state.scenes.filter(s => s.spec.code?.kind === 'change').slice(-6)
  const outgoing = [...scene.live.keys()].filter(id => id === 'sheet' || id.startsWith('sketch'))
  if (outgoing.length) actions.push({ op: 'erase', targets: outgoing, dur: 280 })
  if (effects.length && !scene.live.has('effect0')) {
    const pitch = Math.min(145, 515 / effects.length)
    for (const [i, effect] of effects.entries()) {
      const y = 153 + pitch * i, id = `effect${i}`
      const place = `${effect.path.split(/[/\\]/u).at(-1)}:${effect.line}${effect.name ? ` ${effect.name}` : ''}`
      const size = effects.length > 3 ? 32 : 36
      actions.push(
        { op: 'write', el: { id, text: place, pos: [76, y + 2], font: 'mono', w: 520, h: pitch - 10, size: 28 }, dur: 330 },
        { op: 'write', el: { id: `${id}Tag`, text: effect.verdict === 'check' ? '要确认' : '不用改', color: effect.verdict === 'check' ? 'orange' : 'dim', pos: [625, y], size }, dur: 175 },
        { op: 'write', el: { id: `${id}Text`, text: effect.text, pos: [770, y], w: 760, h: pitch - 12, size }, dur: 440 },
      )
    }
  } else if (!effects.length && !scene.live.has('recap0')) {
    changes.forEach(({ spec }, i) => {
      const y = 158 + i * 65
      actions.push({ op: 'draw', el: { id: `recap${i}Tick`, shape: 'polyline', points: [[90, y + 26], [103, y + 40], [130, y + 9]], color: 'green' }, dur: 125 },
        { op: 'write', el: { id: `recap${i}`, text: spec.title, pos: [160, y], size: 38, w: 1320, h: 60 }, dur: 350 })
    })
  }
  const text = parseNarration(beat.say).text || beat.note
  if (!text) return
  if (!effects.length && !scene.live.has('impact')) {
    actions.push({ op: 'write', el: { id: 'impact', text, pos: [90, 184 + changes.length * 65], w: 1400, h: 112, size: 42 }, dur: 680 })
    return
  }
  // Keep the latest conclusion, not a stack of repeated assurances. No new claim is inferred from a negative search.
  if (scene.live.has('conclusion')) actions.push({ op: 'erase', targets: ['conclusion'], dur: 180 })
  if (!beat.note && /(?:没有|无需|不用|不需要|不牵动|不涉及|无)(?:其他|其它|别的|更多|任何)|no (?:other|further) (?:callers|changes|files|references)/iu.test(text)
    && !/(?:但|不过|疑问|留意|注意|需要确认|风险|缺|然而|\bbut\b|\bhowever\b)/iu.test(text)) return
  actions.push({ op: 'write', el: { id: 'conclusion', text, color: 'yellow', pos: [90, 689], w: 1400, h: 148, size: 36 }, dur: 680 },
    { op: 'mark', as: 'underline', target: 'conclusion', color: 'yellow' })
}

function compile(lecture: LectureState, beat: CodeBeatSpec, source: CodeSource, path: string, ref: ReturnType<typeof parseCodeRef> | undefined): BeatSpec | ShapeIssue {
  const scene = lecture.scenes.at(-1)!
  const { code, title } = scene.spec
  const { show, look, note, state, draw: sketch, code: _ref, ...common } = beat
  const actions: ActionSpec[] = []
  const spec: BeatSpec = { ...common, do: actions }
  const error = (key: string, message: string) => ({ path: `${path}.${key}`, message })
  if (!scene.beats.length) {
    if (code!.n) actions.push({ op: 'write', el: { id: 'number', text: String(code!.n), pos: [72, 35], color: 'yellow', size: 54 }, dur: 120 })
    actions.push({ op: 'write', el: { id: 'title', text: title, pos: [code!.n ? 152 : 72, 35], size: 52, w: 1360, h: 94 }, dur: 560 })
  }
  if (code!.kind === 'overview') {
    if (sketch) return error('draw', 'use draw in a change part')
    overview(scene, beat, actions)
    return spec
  }
  if (show) return error('show', 'use show only in the overview')
  if (code!.kind === 'effect') {
    if (!ref) { recap(lecture, beat, actions); return spec }
    const list = [...scene.live.keys()].filter(id => /^(?:effect|recap|impact|conclusion)/u.test(id))
    if (list.length) actions.push({ op: 'erase', targets: list, dur: 280 })
  }
  const previous = scene.live.get('sheet')?.model.sheet?.sheet
  const parsed = look ? parseLook(look) : undefined
  if (typeof parsed === 'string') return error('look', parsed)
  if (!ref && previous?.hunk && previous.rows.length === 120 && parsed && !previous.rows.some(r => r[parsed.side] === parsed.from)) ref = { hunk: previous.hunk }
  if (typeof ref === 'string') return error('code', ref)
  const sourceRows = ref ? source.slice(ref) : previous
  if (typeof sourceRows === 'string') return error('code', sourceRows)
  if (!sourceRows) {
    if (look || state || sketch || code!.kind === 'change' && !beat.say) return error('code', 'name the code first, for example code:"h1"')
    if (note) actions.push({ op: 'write', el: { text: note, pos: [100, 250], size: 44, color: 'yellow' } })
    return spec
  }
  const target = parsed ? resolveLook(parsed, sourceRows) : undefined
  if (typeof target === 'string') return error('look', target)
  const full = ref && ref.from ? context(source, sourceRows, code!.kind === 'effect', target)
    : target && sourceRows.rows.length > 120 ? replacement(sourceRows, target) ?? sourceRows : sourceRows
  const sheet = windowOf(full, target)
  const side = sheet.rows.some(r => r.new !== undefined) ? 'new' : 'old'
  const numbers = sheet.rows.flatMap(row => row[side] ?? [])
  if (!numbers.length) return error('code', 'this range has no rows; choose a hunk or a different range')
  const changed = !previous || sheet.file !== previous.file || sheet.hunk !== previous.hunk || sheet.rows.length !== previous.rows.length
    || sheet.rows.some((r, i) => r.old !== previous.rows[i]!.old || r.new !== previous.rows[i]!.new)
  const previousShot = scene.beats.at(-1)?.spec.code
  const requested = state ?? (changed ? 'diff' : previousShot?.state ?? 'diff')
  let phase = requested
  if (target && requested !== 'diff' && sheet.rows.some(row => (row[target.side] ?? -1) >= target.from && (row[target.side] ?? Infinity) <= target.to && row[requested] === undefined)) {
    // Never guess a different line when a state would hide the one the teacher named.
    phase = 'diff'
  }
  const hasSketch = draw(scene, actions, beat, sheet, target, changed)
  const effect = target ? code!.effects?.find(e => e.file === sheet.file && e.line >= target.from && e.line <= target.to) : undefined
  const label = effect ? `${effect.verdict === 'ok' ? '不用改' : '要确认'} · ${note ?? effect.text}` : note
  const shot: CodeShot = {
    file: sheet.file, ...(sheet.hunk ? { hunk: sheet.hunk } : {}), side, from: numbers[0]!, to: numbers.at(-1)!, state: phase,
    ...(target ? { look: target } : {}), ...(label ? { note: label.slice(0, 300) } : {}), ...(hasSketch ? { sketch: true } : {}),
  }
  return { ...spec, code: shot }
}

/** Incremental code call. Await begin and each beat in order; no resolver is needed to replay finish().meta. */
export class CodeCall {
  readonly #call: LiveCall
  readonly #source: CodeSource
  #scene?: SceneSpec
  #rejection?: Rejection
  readonly #beats: BeatSpec[] = []
  readonly #repairs: string[] = []
  #warnings: readonly string[] = []
  #left: readonly number[] = []
  #effects: readonly CodeEffect[] = []
  #lastLook: string | undefined

  constructor(base: LectureState, options: EngineOptions, source: CodeSource) {
    this.#call = new LiveCall(base, options, undefined, true)
    this.#source = source
  }

  get state(): LectureState { return this.#call.state }
  get rejected(): boolean { return this.#rejection !== undefined || this.#call.rejected }
  get accepted() { return this.#call.accepted }
  /** Indexes of the sent effects that the part left out. */
  get left(): readonly number[] { return this.#left }
  /** The effects the part keeps, in the order they were sent. */
  get effects(): readonly CodeEffect[] { return this.#effects }

  async begin(value: unknown): Promise<Rejection | null> {
    const parsed = headerSchema.safeParse(normalize(value, this.#repairs))
    if (!parsed.success) return this.#rejection = { beat: -1, ...firstIssue('', parsed.error) }
    const { replaceFrom, ...header } = parsed.data
    if (!header.part && !this.state.scenes.at(-1)?.spec.code) return this.#rejection = { beat: -1, path: 'part', message: 'before beats add "part": {"kind":"change","title":"…"}' }
    const checked = await this.#source.prepare(header as Pick<CodeLectureArgs, 'part' | 'plan' | 'effects'>)
    if (typeof checked === 'string') return this.#rejection = { beat: -1, path: 'part', message: checked }
    const left = checked.left ?? []
    this.#left = left.map(item => item.index)
    this.#effects = checked.effects ?? []
    this.#warnings = left.map(({ index, reason }) => `Left out effects[${index}] ${header.effects?.[index]?.at ?? ''}: ${reason}`)
    const scene = partScene(this.state, checked)
    if (scene) this.#scene = scene
    return this.#call.begin(scene, replaceFrom)
  }

  async beat(value: unknown): Promise<BeatOutcome> {
    const index = this.#beats.length, path = `beats[${index}]`
    if (this.rejected) return { ok: false, path, message: 'not applied after an earlier rejection' }
    const reject = (issue: ShapeIssue): BeatRejected => {
      this.#rejection = { beat: index, ...issue }
      return { ok: false, ...issue }
    }
    const parsed = codeBeatSchema.safeParse(value && typeof value === 'object' && !Array.isArray(value)
      ? dropStray(value as Record<string, unknown>, CODE_BEAT_KEYS, message => { this.#repairs.push(`${path}: ${message}`) }) : value)
    if (!parsed.success) return reject(firstIssue(path, parsed.error))
    const scene = this.state.scenes.at(-1)!
    let beat = parsed.data as CodeBeatSpec
    if (beat.note && (!beat.look || beat.look === this.#lastLook) && Object.keys(beat).every(key => key === 'look' || key === 'note')) {
      const amended = this.#call.annotateLast(beat.note)
      if (amended) {
        this.#repairs.push('note → previous beat')
        this.#beats[this.#beats.length - 1] = amended.beat.spec
        return amended
      }
    }
    if (scene.spec.code?.kind === 'overview' && (beat.code || beat.look || beat.state)) {
      const { code: _code, look: _look, state: _state, ...rest } = beat
      beat = rest
      this.#repairs.push(`${path}: ignored overview code`)
    }
    if (beat.say && beat.say === scene.beats.at(-1)?.spec.say) {
      const { say: _say, ...rest } = beat
      beat = rest
      this.#repairs.push(`${path}: duplicate narration`)
    }
    let ref = beat.code ? parseCodeRef(beat.code) : undefined
    if (ref && typeof ref !== 'string' && ref.path && ref.from === undefined) {
      ref = this.#source.match?.(ref.path) ?? 'use a hunk like h1 or include a path and line range, such as src/x.ts:10-30'
      if (typeof ref !== 'string') this.#repairs.push(`${path}: bare path → hunk`)
    }
    if (ref && typeof ref !== 'string') await this.#source.need(ref)
    const compiled = compile(this.state, beat, this.#source, path, ref)
    if ('message' in compiled) return reject(compiled)
    if (beat.state && compiled.code && beat.state !== compiled.code.state) this.#repairs.push(`${path}: hidden line → diff`)
    const outcome = this.#call.beat(compiled)
    if (outcome.ok) {
      this.#lastLook = beat.look
      this.#beats.push(outcome.beat.spec)
    }
    return outcome
  }

  finish(total?: number): CallOutcome {
    const result = this.#call.finish(total ?? this.#beats.length + Number(this.#rejection !== undefined && this.#rejection.beat >= 0))
    const compiled: BoardLectureArgs = { ...(this.#scene && result.newScene ? { scene: this.#scene } : {}),
      ...(result.meta.replaceFrom ? { replaceFrom: result.meta.replaceFrom } : {}), beats: this.#beats }
    return { ...result, warnings: [...this.#warnings, ...result.warnings], ...(this.#rejection ? { rejection: this.#rejection } : {}), meta: { ...result.meta, compiled,
      ...(this.#repairs.length ? { repairs: this.#repairs } : {}) } }
  }
}

const CODE_BEAT_KEYS: ReadonlySet<string> = new Set(Object.keys(codeBeatSchema.shape))

function normalize(args: unknown, repairs: string[], complete = false): unknown {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return args
  const normalized = { ...args } as Record<string, unknown>
  const part = normalized['part']
  // Some providers nest the arrays in the header. Move only unambiguous keys and still check all the contents.
  if (part && typeof part === 'object' && !Array.isArray(part)) {
    const header = { ...part } as Record<string, unknown>
    for (const key of ['plan', 'effects', 'beats']) if (key in header && !(key in normalized)) {
      normalized[key] = header[key]
      delete header[key]
      repairs.push(`part.${key} → ${key}`)
    }
    normalized['part'] = header
    if (complete && header['kind'] === 'effect' && normalized['beats'] === undefined && Array.isArray(normalized['effects'])) {
      normalized['beats'] = normalized['effects'].map(effect => ({ say: effect?.text, code: effect?.at, look: `L${String(effect?.at).split(':').at(-1)}` }))
      repairs.push('effects → beats')
    }
  }
  return normalized
}

/** Execute a complete model call, keeping the same accepted prefix as a live stream. */
export async function acceptCodeCall(state: LectureState, args: unknown, options: EngineOptions, source: CodeSource): Promise<CallOutcome> {
  const refuse = (message: string) => new LiveCall(state, options).refuse('arguments', message)
  if (!args || typeof args !== 'object' || Array.isArray(args)) return refuse('give an object with beats')
  if (argsBytes(args) > LIMITS.argsBytes) return refuse('send fewer beats per call (48 KB limit)')
  const repairs: string[] = []
  const { beats, ...header } = normalize(args, repairs, true) as Record<string, unknown>
  if (!Array.isArray(beats) || !beats.length || beats.length > LIMITS.beatsPerCall) return refuse(`give 1–${LIMITS.beatsPerCall} beats at the top level: {"part":{"kind":"change","title":"…"},"beats":[{"code":"h1","say":"…"}]}`)
  const call = new CodeCall(state, options, source)
  let total = beats.length
  const generated = repairs.includes('effects → beats')
  let kept = 0
  if (!await call.begin(header)) for (const [i, beat] of beats.entries()) {
    // A beat made from an effect that was left out would show that unverified place.
    if (generated && call.left.includes(i)) { total--; continue }
    // The verified path, not the written one: `README.md` may stand for a file of another folder.
    const place = generated ? call.effects[kept++] : undefined
    const count = call.accepted.length
    if (!(await call.beat(place ? { ...beat, code: `${place.path}:${place.line}` } : beat)).ok) break
    if (count === call.accepted.length) total--
  }
  const result = call.finish(total)
  return repairs.length ? { ...result, meta: { ...result.meta, repairs: [...repairs, ...(result.meta.repairs ?? [])] } } : result
}
