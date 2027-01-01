/**
 * Shape validation (layer 1) with zod: types, enums and bounds. Semantic checks (one content key, references, cues,
 * content parsing, layout and timing) live in the validator. Beats are checked one at a time so a bad beat does not
 * discard the accepted prefix.
 */
import { z } from 'zod'
import { ID_PATTERN, LIMITS } from './limits.ts'
import { codeSceneSchema, sheetSchema, shotSchema } from '../code/pins.ts'
import type { BeatSpec, BoardInspectArgs, SceneSpec } from './types.ts'

const id = z.string().regex(ID_PATTERN, 'must be a letter followed by letters, digits, "_" or "-" (at most 32)')
const finite = z.number()
const vec2 = z.tuple([finite, finite])
const color = z.enum(['chalk', 'yellow', 'pink', 'blue', 'green', 'orange', 'red', 'dim'])
const coord = z.union([finite, z.string().min(1).max(LIMITS.expressionChars)])

export const targetObjectSchema = z.object({
  el: id.optional(),
  part: z.string().min(1).max(40).optional(),
  text: z.string().min(1).max(LIMITS.textChars).optional(),
  nth: z.number().int().min(1).max(50).optional(),
  uv: vec2.optional(),
  uvRect: z.tuple([finite, finite, finite, finite]).optional(),
  xy: vec2.optional(),
  x: finite.optional(),
  region: z.string().min(1).max(40).optional(),
  rect: z.tuple([finite, finite, finite, finite]).optional(),
}).strict()

/**
 * A bare `[x, y]`, the form models write most for arrow and line ends: a point on the board, or in the axes the element
 * names with `frame`. It stays a point (`{"xy"}` without `el`), so the builder can tell which.
 */
const boardPoint = vec2.transform(([x, y]) => ({ xy: [x, y] as [number, number] }))

export const targetSchema = z.union([z.string().min(1).max(80), targetObjectSchema, boardPoint], {
  error: 'a target is an element id, "id#part", a board point [x, y] (in axes units with "frame"), or an object such as {"el":"axes","xy":[1,2]} or {"rect":[x,y,w,h]}',
})

const placementShape = {
  in: z.string().min(1).max(40).optional(),
  cells: z.string().regex(/^[A-Pa-p][1-9](?::[A-Pa-p][1-9])?(?:@[1-8])?$/u, 'cells look like "B2:H4" or "B2:H4@2"').optional(),
  pos: vec2.optional(),
  anchor: z.enum(['center', 'top', 'bottom', 'left', 'right', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight']).optional(),
  below: id.optional(),
  above: id.optional(),
  rightOf: id.optional(),
  leftOf: id.optional(),
  near: targetSchema.optional(),
  dir: z.enum(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']).optional(),
  gap: z.number().min(0).max(400).optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  w: z.number().min(8).max(12_800).optional(),
  h: z.number().min(8).max(900).optional(),
}

export const placementSchema = z.object(placementShape).strict()

const axisSchema = z.object({
  range: z.tuple([finite, finite]),
  step: z.number().positive().optional(),
  label: z.string().max(LIMITS.labelChars).optional(),
  hidden: z.boolean().optional(),
}).strict()

const geoSchema = z.union([
  z.object({ point: z.tuple([coord, coord]) }).strict(),
  z.object({ segment: z.tuple([id, id]) }).strict(),
  z.object({ line: z.tuple([id, id]) }).strict(),
  z.object({ ray: z.tuple([id, id]) }).strict(),
  z.object({ polygon: z.array(id).min(3).max(LIMITS.polygonVertices) }).strict(),
  z.object({ circle: z.object({ center: id, through: id.optional(), r: z.number().positive().optional() }).strict() }).strict(),
  z.object({ midpoint: z.tuple([id, id]) }).strict(),
  z.object({ intersect: z.tuple([z.string().min(1).max(80), z.string().min(1).max(80)]), pick: z.union([z.literal(0), z.literal(1)]).optional() }).strict(),
  z.object({ perpendicular: z.object({ through: id, to: z.string().min(1).max(80) }).strict() }).strict(),
  z.object({ parallel: z.object({ through: id, to: z.string().min(1).max(80) }).strict() }).strict(),
  z.object({ foot: z.object({ from: id, to: z.string().min(1).max(80) }).strict() }).strict(),
  z.object({ angle: z.tuple([id, id, id]), right: z.boolean().optional(), value: z.boolean().optional() }).strict(),
  z.object({ on: z.string().min(1).max(80), t: coord }).strict(),
], { error: 'geo must be exactly one construction such as {"point":[x,y]}, {"segment":["A","B"]} or {"polygon":["A","B","C"]}' })

export const elementSchema = z.object({
  id: id.optional(),
  text: z.string().min(1).max(LIMITS.textChars).optional(),
  math: z.string().min(1).max(LIMITS.texChars).optional(),
  list: z.array(z.string().min(1).max(LIMITS.itemChars)).min(1).max(LIMITS.listItems).optional(),
  ordered: z.boolean().optional(),
  code: z.string().min(1).max(LIMITS.codeChars).optional(),
  lang: z.string().max(20).optional(),
  table: z.array(z.array(z.string().max(LIMITS.cellChars)).min(1).max(LIMITS.tableCols, `a table row has at most ${LIMITS.tableCols} cells`))
    .min(1).max(LIMITS.tableRows, `a table has at most ${LIMITS.tableRows} rows`).optional(),
  header: z.boolean().optional(),
  shape: z.enum(['line', 'arrow', 'doubleArrow', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'path', 'brace', 'dot']).optional(),
  points: z.array(vec2).min(1).max(LIMITS.points).optional(),
  d: z.string().min(1).max(LIMITS.pathChars).optional(),
  r: z.number().positive().max(2000).optional(),
  from: targetSchema.optional(),
  to: targetSchema.optional(),
  label: z.string().min(1).max(LIMITS.labelChars).optional(),
  axes: z.object({ x: axisSchema, y: axisSchema, grid: z.boolean().optional(), equal: z.boolean().optional(), hidden: z.boolean().optional() }).strict().optional(),
  plot: z.string().min(1).max(LIMITS.expressionChars).optional(),
  param: z.object({ x: z.string().min(1).max(LIMITS.expressionChars), y: z.string().min(1).max(LIMITS.expressionChars), t: z.tuple([finite, finite]) }).strict().optional(),
  domain: z.tuple([finite, finite]).optional(),
  geo: geoSchema.optional(),
  frame: id.optional(),
  svg: z.string().min(1).max(LIMITS.svgChars).optional(),
  image: z.union([z.object({ asset: z.string().min(1).max(200) }).strict(), z.object({ citation: z.string().min(1).max(200) }).strict()]).optional(),
  fit: z.enum(['contain', 'cover']).optional(),
  group: z.array(id).min(1).max(50).optional(),
  ...placementShape,
  color: color.optional(),
  size: z.union([z.enum(['xs', 's', 'm', 'l', 'xl']), z.number().min(LIMITS.minFontSize).max(LIMITS.maxFontSize)]).optional(),
  font: z.enum(['hand', 'print', 'mono']).optional(),
  stroke: z.enum(['thin', 'normal', 'bold']).optional(),
  dash: z.boolean().optional(),
  fill: z.union([color, z.literal('none')]).optional(),
}).strict()

export const actionSchema = z.object({
  op: z.enum(['write', 'draw', 'show', 'mark', 'arrow', 'point', 'focus', 'move', 'morph', 'erase', 'camera', 'set', 'trace', 'wait']),
  el: elementSchema.optional(),
  target: targetSchema.optional(),
  targets: z.union([z.array(targetSchema).min(1).max(50), z.string().min(1).max(60)]).optional(),
  as: z.enum(['underline', 'circle', 'box', 'highlight', 'strike', 'check', 'cross', 'brace']).optional(),
  from: targetSchema.optional(),
  to: targetSchema.optional(),
  bend: z.number().min(-1).max(1).optional(),
  place: placementSchema.optional(),
  into: z.string().min(1).max(LIMITS.texChars).optional(),
  along: z.string().min(1).max(80).optional(),
  param: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,15}$/u, 'parameter names are letters and digits').optional(),
  value: finite.optional(),
  zoom: z.number().min(0.5).max(4).optional(),
  tap: z.boolean().optional(),
  ms: z.number().int().min(0).max(LIMITS.maxDurMs).optional(),
  id: id.optional(),
  label: z.string().min(1).max(LIMITS.labelChars).optional(),
  color: color.optional(),
  at: z.union([z.number().int().min(0).max(99), z.string().min(1).max(32)]).optional(),
  with: z.boolean().optional(),
  speed: z.enum(['instant', 'fast', 'normal', 'slow']).optional(),
  dur: z.number().int().min(0).max(LIMITS.maxDurMs).optional(),
}).strict()

export const checkSchema = z.object({
  ask: z.string().min(1).max(LIMITS.askChars),
  choices: z.array(z.string().min(1).max(LIMITS.choiceChars)).min(2).max(5).optional(),
  answer: z.number().int().min(0).max(4).optional(),
  explain: z.string().min(1).max(LIMITS.explainChars).optional(),
  hint: z.string().min(1).max(LIMITS.hintChars).optional(),
}).strict()

/** Label series a model writes into choices itself; the card letters its choices already. */
const LABELS = ['ABCDE', 'abcde', '12345', 'ＡＢＣＤＥ', '①②③④⑤'].map(series => [...series])
const OPEN = '(（[【'
const CLOSE = ')）]】'
const AFTER = '.．、)）:：'

/** The choice without its own leading `mark` ("A. ", "A、", "(A)", "1)", "①"), or null when it has none. */
function unlabelled(choice: string, mark: string, circled: boolean): string | null {
  let rest = choice.trimStart()
  if (OPEN.includes(rest[0] ?? '') && rest.slice(1).trimStart().startsWith(mark)) {
    rest = rest.slice(1).trimStart().slice(mark.length).trimStart()
    if (!CLOSE.includes(rest[0] ?? '')) return null
    rest = rest.slice(1)
  } else if (rest.startsWith(mark)) {
    rest = rest.slice(mark.length).trimStart()
    // "1.5", "1．5" and "1.５" are numbers and "A.foo" a name, not labels: a digit of any width or a Latin letter
    // right after the dot.
    if (AFTER.includes(rest[0] ?? '') && !((rest[0] === '.' || rest[0] === '．') && /[\p{Nd}\p{Script=Latin}]/u.test(rest[1] ?? ''))) rest = rest.slice(1)
    else if (!circled) return null
  } else return null
  rest = rest.trim()
  return rest === '' ? null : rest
}

/** The choices without one complete series of own labels, or null when they have none. */
function stripLabels(choices: readonly string[]): string[] | null {
  for (const marks of LABELS) {
    if (choices.length > marks.length) continue
    const out = choices.map((choice, i) => unlabelled(choice, marks[i]!, marks[0] === '①'))
    // Labels whose removal would make two choices alike were part of what tells them apart.
    if (out.every((choice): choice is string => choice !== null) && new Set(out).size === new Set(choices).size) return out
  }
  return null
}

/**
 * Choices that letter or number themselves in order ("A. …", "B. …") lose those labels, so the card, the answer
 * summary and the message to the model show each letter once. A choice that merely starts with a letter ("A 股")
 * keeps it, because only a complete series in order counts. Choices labelled twice ("A. 1. …") keep both: the host
 * and the client both parse a spec, and a second pass must change nothing.
 */
export function unlabelChoices(choices: readonly string[]): string[] {
  const once = stripLabels(choices)
  return once !== null && stripLabels(once) === null ? once : [...choices]
}

export const beatSchema = z.object({
  id: id.optional(),
  say: z.string().max(LIMITS.sayChars).optional(),
  // Counted after multi-target marks expand; a beat's time limit bounds the rest.
  do: z.array(actionSchema).max(LIMITS.actionsPerBeat, `at most ${LIMITS.actionsPerBeat} actions and marks per beat; split it into two beats`).optional(),
  pause: z.number().int().min(0).max(LIMITS.maxDurMs).optional(),
  then: z.union([z.enum(['go', 'wait']), z.object({ check: checkSchema }).strict()]).optional(),
  chapter: z.string().min(1).max(LIMITS.chapterChars).optional(),
}).strict()

export const sceneSchema = z.object({
  title: z.string().min(1).max(LIMITS.titleChars),
  layout: z.enum(['full', 'title-main', 'title-2col', 'title-main-side', 'grid-2x2']).optional(),
  regions: z.array(z.object({ id, cells: z.string().regex(/^[A-Pa-p][1-9](?::[A-Pa-p][1-9])?$/u, 'cells look like "B2:H4"') }).strict()).max(LIMITS.regions).optional(),
  keep: z.array(id).max(LIMITS.keep).optional(),
  params: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,15}$/u), finite).optional(),
}).strict()

const compiledElement = elementSchema.extend({ sheet: sheetSchema.optional() })
const compiledAction = actionSchema.extend({ el: compiledElement.optional() })
const compiledBeat = beatSchema.extend({ code: shotSchema.optional(), do: z.array(compiledAction).max(LIMITS.actionsPerBeat).optional() })
const compiledScene = sceneSchema.extend({ code: codeSceneSchema.optional() })
export const compiledArgsSchema = z.strictObject({ scene: compiledScene.optional(), replaceFrom: id.optional(), beats: z.array(compiledBeat).max(LIMITS.beatsPerCall) })

export const inspectArgsSchema = z.object({
  at: z.array(z.string().min(1).max(40)).max(4).optional(),
  images: z.boolean().optional(),
}).strict()

/** A shape problem: a JSON-ish path and a message. */
export interface ShapeIssue { readonly path: string; readonly message: string }

function formatPath(prefix: string, path: readonly PropertyKey[]): string {
  let out = prefix
  for (const key of path) out += typeof key === 'number' ? `[${key}]` : `${out === '' ? '' : '.'}${String(key)}`
  return out
}

/**
 * The first problem of a failed parse. Given the schema and the value it parsed, the message names what the object at
 * fault takes (its keys, the values of the field, or the form a value must have), so no one has to look it up.
 */
export function firstIssue(prefix: string, error: z.ZodError, schema?: z.ZodType, value?: unknown): ShapeIssue {
  const first = error.issues[0]
  if (first === undefined) return { path: prefix, message: 'invalid value' }
  const issue = schema === undefined ? first : deepest(first)
  // Unions report every branch; the first path segment still names the offending key.
  return { path: formatPath(prefix, issue.path), message: schema === undefined ? issue.message : described(issue, schema, value) }
}

/**
 * The problem inside the one branch of a union that the value took (the object of a `{"check": {…}}`), so the message
 * names the key at fault instead of every form the union has; a union with its own message keeps it.
 */
function deepest(issue: z.core.$ZodIssue): z.core.$ZodIssue {
  if (issue.code !== 'invalid_union' || issue.message !== 'Invalid input') return issue
  for (const branch of issue.errors) {
    const first = branch[0]
    // A branch of another type, or another fixed value, is not the one the value took.
    if (first === undefined || (first.path.length === 0 && (first.code === 'invalid_type' || first.code === 'invalid_value'))) continue
    // An unknown key says more than the key it stands for being missing: its message lists the keys there are.
    const inner = branch.find(i => i.code === 'unrecognized_keys') ?? first
    return deepest({ ...inner, path: [...issue.path, ...inner.path] })
  }
  return issue
}

/** Keys the format hides from the model: images come only with a conversation's own pictures. */
const HIDDEN_KEYS: ReadonlySet<string> = new Set(['image', 'fit', 'uv', 'uvRect'])

interface Def {
  readonly type: string
  readonly shape?: Readonly<Record<string, z.ZodType>>
  readonly innerType?: z.ZodType
  readonly element?: z.ZodType
  readonly options?: readonly z.ZodType[]
  readonly items?: readonly z.ZodType[]
  readonly in?: z.ZodType
  readonly entries?: Readonly<Record<string, string | number>>
  readonly values?: readonly unknown[]
  readonly checks?: readonly { readonly _zod: { readonly def: { readonly check?: string; readonly format?: string; readonly value?: unknown; readonly inclusive?: boolean } } }[]
}
const defOf = (schema: z.ZodType): Def => (schema as unknown as { readonly _zod: { readonly def: Def } })._zod.def

/** The schema without its optional, default and transform wrappers. */
function bare(schema: z.ZodType): z.ZodType {
  let s = schema
  for (let d = defOf(s); ; d = defOf(s)) {
    if ((d.type === 'optional' || d.type === 'nullable' || d.type === 'default' || d.type === 'readonly') && d.innerType !== undefined) s = d.innerType
    else if (d.type === 'pipe' && d.in !== undefined) s = d.in
    else return s
  }
}

/** The schema of the value at `path`; in a union, the branch that has the key. */
function schemaAt(root: z.ZodType, path: readonly PropertyKey[]): z.ZodType | undefined {
  let s: z.ZodType | undefined = bare(root)
  for (const key of path) {
    if (s === undefined) return undefined
    let d = defOf(s)
    if (d.type === 'union') {
      const branch: z.ZodType | undefined = d.options?.map(bare).find(o => typeof key === 'number' ? defOf(o).type === 'array' : defOf(o).shape?.[String(key)] !== undefined)
      if (branch === undefined) return undefined
      d = defOf(branch)
    }
    const next: z.ZodType | undefined = d.type === 'object' ? d.shape?.[String(key)] : d.type === 'array' ? d.element : d.type === 'tuple' && typeof key === 'number' ? d.items?.[key] : undefined
    s = next === undefined ? undefined : bare(next)
  }
  return s
}

/** The keys an object schema takes, as the model sees them; of a union, those of its objects. */
function keysOf(schema: z.ZodType): string[] {
  const d = defOf(bare(schema))
  if (d.type === 'union') return [...new Set((d.options ?? []).flatMap(keysOf))]
  return d.type === 'object' ? Object.keys(d.shape ?? {}).filter(key => !HIDDEN_KEYS.has(key)) : []
}

/** A short picture of what a schema takes: `{ask, choices}`, `"go" | "wait"`, `[x, y]`, `a number`. */
function formOf(schema: z.ZodType): string {
  const d = defOf(bare(schema))
  switch (d.type) {
    case 'object': return `{${keysOf(schema).join(', ')}}`
    case 'enum': return Object.values(d.entries ?? {}).map(v => JSON.stringify(v)).join(' | ')
    case 'literal': return (d.values ?? []).map(v => JSON.stringify(v)).join(' | ')
    case 'tuple': {
      const items = d.items ?? []
      if (items.every(item => defOf(bare(item)).type === 'number')) return items.length === 2 ? '[x, y]' : items.length === 4 ? '[x, y, w, h]' : `[${items.length} numbers]`
      return `[${items.map(formOf).join(', ')}]`
    }
    case 'array': return d.element === undefined ? 'a list' : `a list of ${formOf(d.element)}`
    case 'union': return (d.options ?? []).map(formOf).join(' or ')
    case 'string': return 'text'
    case 'number': {
      // The bounds a value must keep, so a refusal of 1.5 or 20 says why.
      const checks = (d.checks ?? []).map(c => c._zod.def)
      const kind = checks.some(c => c.format === 'safeint' || c.format === 'int32') ? 'a whole number' : 'a number'
      const min = checks.find(c => c.check === 'greater_than')
      const max = checks.find(c => c.check === 'less_than')
      if (min !== undefined && max !== undefined && min.inclusive === true && max.inclusive === true) return `${kind} from ${String(min.value)} to ${String(max.value)}`
      if (min !== undefined) return `${kind} ${min.inclusive === true ? 'of at least' : 'above'} ${String(min.value)}`
      if (max !== undefined) return `${kind} ${max.inclusive === true ? 'up to' : 'below'} ${String(max.value)}`
      return kind
    }
    case 'boolean': return 'true or false'
    default: return d.type
  }
}

/** The value at `path` inside `value`. */
function valueAt(value: unknown, path: readonly PropertyKey[]): unknown {
  let v = value
  for (const key of path) v = v !== null && typeof v === 'object' ? (v as Record<PropertyKey, unknown>)[key] : undefined
  return v
}

/** A value as a message names it: the value itself when it is short, else its kind. */
function shown(value: unknown): string {
  const text = JSON.stringify(value)
  if (text !== undefined && text.length <= 40) return text
  return Array.isArray(value) ? 'a list' : value === null ? 'null' : typeof value === 'object' ? 'an object' : typeof value
}

/** Keys that are content of their own: written as a shape they are the element's kind, not a shape. */
const OWN_KINDS = 'axes, plot, param, geo, svg, text, math, list, code and table'

/** A zod issue said with what the object at fault takes. */
function described(issue: z.core.$ZodIssue, schema: z.ZodType, value: unknown): string {
  const at = schemaAt(schema, issue.path)
  switch (issue.code) {
    case 'unrecognized_keys': {
      const keys = at === undefined ? [] : keysOf(at)
      // An action also takes its element's keys beside el; anywhere else only the object's own keys are meant.
      const candidates = keys.length === 0 ? undefined : keys.includes('el') ? [...keys, ...ELEMENT_KEYS] : keys
      const suggestion = issue.keys[0] === undefined ? undefined : nearest(issue.keys[0], undefined, candidates)
      return `${issue.message}${suggestion === undefined ? '' : `; did you mean ${suggestion}?`}${keys.length === 0 ? '' : `; this object takes ${keys.join(', ')}`}`
    }
    case 'invalid_value': {
      const field = issue.path.at(-1)
      const values = issue.values.map(v => String(v)).join(', ')
      const given = valueAt(value, issue.path)
      if (given === undefined) return `missing; give one of ${values}`
      const square = field === 'shape' && typeof given === 'string' && given.toLowerCase() === 'square' ? '; a square is a rect with w or h' : ''
      return `${shown(given)} is not one of ${values}${field === 'shape' ? `; ${OWN_KINDS} are keys of their own, beside id` : ''}${square}`
    }
    case 'invalid_union':
      // A union with its own message says it best; the others list their forms.
      return issue.message === 'Invalid input' && at !== undefined ? `expected ${formOf(at)}, not ${shown(valueAt(value, issue.path))}` : issue.message
    case 'invalid_type':
      if (at === undefined) return issue.message
      return valueAt(value, issue.path) === undefined ? `missing; give ${formOf(at)}` : `expected ${formOf(at)}, not ${shown(valueAt(value, issue.path))}`
    case 'too_big':
    case 'too_small':
      // A point or range of the wrong length is the wrong form, not a long list.
      return at !== undefined && defOf(bare(at)).type === 'tuple' ? `expected ${formOf(at)}, not ${shown(valueAt(value, issue.path))}` : issue.message
    default:
      return issue.message
  }
}

const ELEMENT_KEYS: ReadonlySet<string> = new Set(Object.keys(elementSchema.shape))
const ACTION_KEYS: ReadonlySet<string> = new Set(Object.keys(actionSchema.shape))
const PLACEMENT_KEYS: ReadonlySet<string> = new Set(Object.keys(placementShape))
/** Keys that keep their action meaning on every op. */
const ACTION_TIMING: ReadonlySet<string> = new Set(['op', 'el', 'place', 'at', 'with', 'speed', 'dur'])
/** Ops that act on one target, and ops that act on a list. */
const SINGLE_TARGET: ReadonlySet<string> = new Set(['mark', 'point', 'move', 'morph', 'camera', 'trace'])
const MANY_TARGETS: ReadonlySet<string> = new Set(['focus', 'erase'])

const plainObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Alignment words models use for the board's `start`/`center`/`end`. */
const ALIGN: Readonly<Record<string, string>> = { left: 'start', right: 'end', middle: 'center', top: 'start', bottom: 'end' }
/** Direction words models use for the board's compass points. */
const DIRECTION: Readonly<Record<string, string>> = {
  right: 'e', left: 'w', up: 'n', above: 'n', top: 'n', down: 's', below: 's', bottom: 's',
  'top-right': 'ne', 'bottom-right': 'se', 'bottom-left': 'sw', 'top-left': 'nw',
}
const ALIGNS: ReadonlySet<string> = new Set(['start', 'center', 'end'])
const DIRS: ReadonlySet<string> = new Set(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'])
const ANCHORS: ReadonlySet<string> = new Set(['center', 'top', 'bottom', 'left', 'right', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'])

/** Words for a side of a box, as models write them: "top-left", "upper left", "middle", "end", "NE". */
const SIDE_WORDS: Readonly<Record<string, 'top' | 'bottom' | 'left' | 'right' | 'mid'>> = {
  top: 'top', upper: 'top', up: 'top', above: 'top', north: 'top', n: 'top',
  bottom: 'bottom', lower: 'bottom', down: 'bottom', below: 'bottom', south: 'bottom', s: 'bottom',
  left: 'left', west: 'left', w: 'left', start: 'left',
  right: 'right', east: 'right', e: 'right', end: 'right',
  center: 'mid', centre: 'mid', middle: 'mid', mid: 'mid', centered: 'mid', centred: 'mid',
}

/** The vertical and horizontal side a placement word names, or null when it names none or two opposite ones. */
function sidesOf(word: string): { readonly v?: 'top' | 'bottom'; readonly h?: 'left' | 'right' } | null {
  const compass = /^(n|s)?(e|w)?$/u.exec(word.toLowerCase())
  const parts = compass !== null && word.length > 0 ? [compass[1], compass[2]].filter((p): p is string => p !== undefined)
    : word.replace(/([a-z])([A-Z])/gu, '$1 $2').toLowerCase().match(/top|upper|bottom|lower|left|right|center|centre|middle|mid|north|south|east|west|above|below|start|end|up|down|[a-z]+/gu) ?? []
  let v: 'top' | 'bottom' | undefined
  let h: 'left' | 'right' | undefined
  for (const part of parts) {
    const side = Object.hasOwn(SIDE_WORDS, part) ? SIDE_WORDS[part] : undefined
    if (side === undefined) return null
    if (side === 'top' || side === 'bottom') { if (v !== undefined && v !== side) return null; v = side }
    else if (side === 'left' || side === 'right') { if (h !== undefined && h !== side) return null; h = side }
  }
  return parts.length === 0 ? null : { ...(v === undefined ? {} : { v }), ...(h === undefined ? {} : { h }) }
}

/** A placement word in the form the board takes, or undefined when it means nothing certain there. */
function placeWord(key: 'align' | 'dir' | 'anchor', word: string): string | undefined {
  if (key === 'align' && Object.hasOwn(ALIGN, word)) return ALIGN[word]
  if (key === 'dir' && Object.hasOwn(DIRECTION, word)) return DIRECTION[word]
  // "above" says where the element goes, not which of its sides stands at the point: the anchor is its other side.
  // With another side word it could be either, so it is refused with the anchors there are; align has no use for it.
  const going = word.trim().toLowerCase().match(/above|below|up(?!per)|down/gu)
  if (going !== null && key !== 'dir') {
    if (key === 'align' || word.trim().toLowerCase() !== going[0]) return undefined
    return going[0] === 'above' || going[0] === 'up' ? 'bottom' : 'top'
  }
  const sides = sidesOf(word)
  if (sides === null) return undefined
  const { v, h } = sides
  if (key === 'anchor') return v !== undefined && h !== undefined ? `${v}${h === 'left' ? 'Left' : 'Right'}` : v ?? h ?? 'center'
  if (key === 'dir') return v === undefined && h === undefined ? undefined : `${v === undefined ? '' : v === 'top' ? 'n' : 's'}${h === undefined ? '' : h === 'left' ? 'w' : 'e'}`
  if (v !== undefined && h !== undefined) return undefined
  return h === 'left' || v === 'top' ? 'start' : h === 'right' || v === 'bottom' ? 'end' : 'center'
}

const SHAPES: ReadonlySet<string> = new Set(elementSchema.shape.shape.unwrap().options)
/** Shape names models use for the board's own, by their letters only ("double-arrow", "Rectangle"). */
const SHAPE_WORDS: Readonly<Record<string, string>> = {
  ...Object.fromEntries([...SHAPES].map(shape => [shape.toLowerCase(), shape])),
  rectangle: 'rect', box: 'rect', oval: 'ellipse', point: 'dot', segment: 'line', vector: 'arrow', triangle: 'polygon',
}
/** Content keys other than shape, by the names models give them as a shape. */
const OTHER_CONTENT: Readonly<Record<string, string>> = {
  text: 'text', math: 'math', list: 'list', code: 'code', table: 'table', axes: 'axes', axis: 'axes', plot: 'plot', param: 'param', geo: 'geo', svg: 'svg',
}

/**
 * An element or placement with the words models use mapped to the board's: alignment, direction and anchor words
 * ("middle", "top-left", "end"), and a shape name of another spelling; a shape that names the element's other content
 * key (`"shape": "axes"` beside `axes`) says nothing that key does not, so it goes.
 * @returns the value itself when nothing changed.
 */
function wordsNormalized(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const legal = { align: ALIGNS, dir: DIRS, anchor: ANCHORS } as const
  for (const key of ['align', 'dir', 'anchor'] as const) {
    const word = value[key]
    if (typeof word !== 'string' || legal[key].has(word)) continue
    const mapped = placeWord(key, word)
    if (mapped !== undefined) out[key] = mapped
  }
  const shape = value['shape']
  let dropShape = false
  if (typeof shape === 'string' && !SHAPES.has(shape)) {
    const word = shape.toLowerCase().replace(/[\s_-]+/gu, '')
    const other = Object.hasOwn(OTHER_CONTENT, word) ? OTHER_CONTENT[word] : undefined
    const named = Object.hasOwn(SHAPE_WORDS, word) ? SHAPE_WORDS[word] : undefined
    if (other !== undefined && value[other] !== undefined) dropShape = true
    else if (named !== undefined && !Object.values(OTHER_CONTENT).some(key => value[key] !== undefined)) out['shape'] = named
    else if (word === 'square' && ['points', 'from', 'to', 'd'].every(key => value[key] === undefined) && [value['w'], value['h']].some(side => typeof side === 'number')) {
      // A square placed by its size: one side, the smaller if both are given. From corners or cells alone it is refused.
      const side = Math.min(900, ...[value['w'], value['h']].filter((s): s is number => typeof s === 'number'))
      Object.assign(out, { shape: 'rect', w: side, h: side })
    }
  }
  if (!dropShape && Object.keys(out).length === 0) return value
  const next = { ...value, ...out }
  if (dropShape) delete next['shape']
  return next
}

/** Keys of an action's timing that models also write inside its element or placement. */
const TIMING_KEYS = ['at', 'with', 'speed', 'dur'] as const
/** Content keys written as the op: `{"op": "list", "list": [...]}` is a write. */
const CONTENT_OPS: Readonly<Record<string, 'write' | 'draw'>> = { text: 'write', math: 'write', list: 'write', code: 'write', table: 'write', shape: 'draw', axes: 'draw', plot: 'draw', geo: 'draw', svg: 'draw' }

/** Whether a size field would be refused: anything but a number within the placement bounds. */
const outOfBounds = (key: 'w' | 'h', value: unknown) => typeof value !== 'number' || value < 8 || value > (key === 'w' ? 12_800 : 900)

/**
 * An element with what says nothing taken out, so it cannot cost the beat: an empty label is no label, a lone [x, y]
 * is the one point of `points`, and a w or h the element does not use (a shape drawn from its points other than a
 * circle or ellipse, a plot, a geo construction) goes when it would be refused.
 * @returns the value itself when nothing changed.
 */
function elementCleaned(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...value }
  let changed = false
  if (typeof out['label'] === 'string' && out['label'].trim() === '') { delete out['label']; changed = true }
  const points = out['points']
  if (Array.isArray(points) && points.length === 2 && points.every(p => typeof p === 'number')) { out['points'] = [points]; changed = true }
  const shape = out['shape']
  const fromCoordinates = typeof shape === 'string' && shape !== 'circle' && shape !== 'ellipse' && (out['points'] !== undefined || out['from'] !== undefined || out['d'] !== undefined)
  if (fromCoordinates || out['plot'] !== undefined || out['param'] !== undefined || out['geo'] !== undefined) {
    for (const key of ['w', 'h'] as const) if (out[key] !== undefined && outOfBounds(key, out[key])) { delete out[key]; changed = true }
  }
  return changed ? out : value
}

/** An element as models write it, with its words and the parts that say nothing normalized ({@link wordsNormalized}). */
const elementNormalized = (value: Record<string, unknown>): Record<string, unknown> => elementCleaned(wordsNormalized(value))

/** What of an element with axes and a plot belongs to the plot; everything else is the axes'. */
const PLOT_PART: ReadonlySet<string> = new Set(['plot', 'param', 'domain', 'color', 'stroke', 'dash', 'fill', 'label'])

/** The id a curve split from its axes gets: the axes' id and "-plot", within the 32 characters of an id. */
export const plotIdOf = (axes: string): string => `${axes.slice(0, 27)}-plot`

/**
 * Axes and their curve written as one element with an id (`{"id":"g","axes":{…},"plot":"2*x"}`) are the axes, then
 * the plot in their frame: the axes keep the id, the placement, the cue and the duration; the plot takes the curve and
 * its style and the id `<id>-plot`, which the warning names so the model can point at it.
 * @returns the actions it stands for.
 */
function splitGraph(action: unknown, warnings: string[]): unknown[] {
  if (!plainObject(action) || (action['op'] !== 'write' && action['op'] !== 'draw' && action['op'] !== 'show')) return [action]
  const el = action['el']
  if (!plainObject(el) || el['axes'] === undefined || (el['plot'] === undefined && el['param'] === undefined) || typeof el['id'] !== 'string' || el['frame'] !== undefined) return [action]
  if (['text', 'math', 'list', 'code', 'table', 'shape', 'geo', 'svg', 'image', 'group'].some(key => el[key] !== undefined)) return [action]
  const id = plotIdOf(el['id'])
  const axes = Object.fromEntries(Object.entries(el).filter(([key]) => !PLOT_PART.has(key)))
  const plot = { id, ...Object.fromEntries(Object.entries(el).filter(([key]) => PLOT_PART.has(key))), frame: el['id'] }
  const { at: _cue, with: _with, dur: _dur, ...later } = action
  warnings.push(`${el['id']}: axes and their plot are two elements; the curve is "${id}", drawn in the frame of "${el['id']}"`)
  return [{ ...action, el: axes }, { ...later, op: 'draw', el: plot }]
}

/**
 * Models often write element keys beside `el` (`{"op":"write","el":{…},"pos":[x,y],"size":"l"}`) or a move's target
 * placement on the action itself. Each has one meaning, so the keys are moved where they belong before validation. A
 * key given in both places with the same value says it once; with two values it stays, and fails validation if the
 * action does not take it.
 * @param action - one raw action.
 * @returns the action, normalized when anything moved.
 */
function normalizeAction(action: unknown): unknown {
  if (!plainObject(action)) return action
  const op = action['op']
  if (typeof action['bend'] === 'number' && Math.abs(action['bend']) > 1) return normalizeAction({ ...action, bend: Math.sign(action['bend']) })
  // An empty label of an arrow, a mark or a pointer is no label.
  if (typeof action['label'] === 'string' && action['label'].trim() === '') {
    const { label: _empty, ...rest } = action
    return normalizeAction(rest)
  }
  // A cue written as it stands in say, or with spaces, is that cue: "[[1]]" and " 1" are cue 1.
  const cue = action['at']
  if (typeof cue === 'string') {
    const name = cue.trim().replace(/^\[\[\s*(.*?)\s*\]\]$/u, '$1')
    if (name !== cue && name !== '') return normalizeAction({ ...action, at: name })
  }
  // A content key written as the op names what is written or drawn: `{"op":"list","list":[…]}`.
  if (typeof op === 'string' && Object.hasOwn(CONTENT_OPS, op)) {
    const el = action['el']
    if (action[op] !== undefined || (plainObject(el) && el[op] !== undefined)) return normalizeAction({ ...action, op: CONTENT_OPS[op] })
  }
  // One target where the op takes one, a list where it takes several.
  if (SINGLE_TARGET.has(op as string) && action['target'] === undefined && action['targets'] !== undefined) {
    const targets = action['targets']
    const one = Array.isArray(targets) && targets.length === 1 ? targets[0] : typeof targets === 'string' && targets !== 'all' && !targets.startsWith('region:') ? targets : undefined
    if (one !== undefined) {
      const { targets: _list, ...rest } = action
      return normalizeAction({ ...rest, target: one })
    }
  }
  if (MANY_TARGETS.has(op as string) && action['targets'] === undefined && action['target'] !== undefined) {
    const { target, ...rest } = action
    return { ...rest, targets: [target] }
  }
  // One element id where the op takes a list: `{"op":"focus","targets":"recap"}`.
  const list = action['targets']
  if (MANY_TARGETS.has(op as string) && typeof list === 'string' && list !== 'all' && list !== 'off' && !list.startsWith('region:')) return { ...action, targets: [list] }
  const creates = op === 'write' || op === 'draw' || op === 'show'
  if (!creates && op !== 'move') return action
  const into = creates ? 'el' : 'place'
  const nested = action[into]
  if (nested !== undefined && !plainObject(nested)) return action
  // A cue or timing written inside the element starts the action: `"el": {…, "at": 1}`.
  const timing = nested === undefined ? [] : TIMING_KEYS.filter(key => Object.hasOwn(nested, key) && !Object.hasOwn(action, key))
  if (nested !== undefined && timing.length > 0) {
    const inner = Object.fromEntries(Object.entries(nested).filter(([key]) => !(timing as readonly string[]).includes(key)))
    return normalizeAction({ ...action, ...Object.fromEntries(timing.map(key => [key, nested[key]])), [into]: inner })
  }
  const normalize = creates ? elementNormalized : wordsNormalized
  if (nested !== undefined && normalize(nested) !== nested) return normalizeAction({ ...action, [into]: normalize(nested) })
  const allowed = creates ? ELEMENT_KEYS : PLACEMENT_KEYS
  const target: Record<string, unknown> = { ...nested }
  const rest: Record<string, unknown> = {}
  let moved = false
  for (const [key, value] of Object.entries(action)) {
    if (creates && key === 'place' && plainObject(value) && Object.keys(value).every(k => PLACEMENT_KEYS.has(k) && !Object.hasOwn(target, k))) {
      // `place` on a write means where the new element goes.
      Object.assign(target, value)
      moved = true
    } else if (Object.hasOwn(target, key) && !ACTION_KEYS.has(key) && JSON.stringify(target[key]) === JSON.stringify(value)) moved = true
    else if (ACTION_TIMING.has(key) || !allowed.has(key) || Object.hasOwn(target, key)) rest[key] = value
    else { target[key] = value; moved = true }
  }
  return moved ? { ...rest, [into]: normalize(target) } : action
}

/**
 * A mark of several targets (`{"op":"mark","targets":["a","b"],"as":"cross"}`, crossing out half an array) becomes one
 * mark per target, the first at the action's time and the rest together with it.
 * @param action - one raw action.
 * @returns the actions it stands for.
 */
function expandMarks(action: unknown): unknown[] {
  if (!plainObject(action) || action['op'] !== 'mark' || action['target'] !== undefined || !Array.isArray(action['targets']) || action['targets'].length < 2) return [action]
  const { targets, ...rest } = action as Record<string, unknown> & { targets: unknown[] }
  return targets.slice(0, MARKS_PER_ACTION).map((target, i) => {
    if (i === 0) return { ...rest, target }
    const { at: _cue, ...later } = rest
    return { ...later, target, with: true }
  })
}

/** Most marks one multi-target mark expands into. */
const MARKS_PER_ACTION = 24

const STYLE_KEYS = new Set(['color', 'fill', 'font', 'size', 'stroke', 'dash', 'emphasis', 'bold', 'italic', 'opacity', 'style'])
const LEGAL_KEYS = [...new Set([...ELEMENT_KEYS, ...Object.keys(actionSchema.shape), 'answer', 'choices', 'position', ...STYLE_KEYS])]

/** Suggest a close key, but never apply a spelling correction to authored content. */
function nearest(key: string, value?: unknown, candidates: readonly string[] = LEGAL_KEYS): string | undefined {
  if (key.length < 3 || key.length > 16) return undefined
  const source = key.toLowerCase()
  let best: string | undefined
  let score = key.length < 5 ? 2 : 3
  for (const candidate of candidates) {
    if (Math.abs(key.length - candidate.length) > score) continue
    let row = Array.from({ length: key.length + 1 }, (_, i) => i)
    for (const ch of candidate.toLowerCase()) {
      const next = [row[0]! + 1]
      for (let i = 0; i < key.length; i++) next.push(Math.min(next[i]! + 1, row[i + 1]! + 1, row[i]! + Number(ch !== source[i])))
      row = next
    }
    const distance = row[key.length]!
    // An ambiguous typo such as cellor is as close to cells as to color. Only prefer a style that fits the value.
    const fitsStyle = distance === score && best !== undefined && value !== undefined && STYLE_KEYS.has(candidate)
      && (elementSchema.shape as Record<string, z.ZodType>)[candidate]?.safeParse(value).success
    if (distance < score || fitsStyle) { score = distance; best = candidate }
  }
  return best
}

/** Cosmetic mistakes cannot cost the rest of a lecture. Unknown semantic and placement fields remain strict. */
function styles(value: unknown, schema: typeof actionSchema | typeof elementSchema, warnings: string[]): unknown {
  if (!plainObject(value) || Object.keys(value).length > 64) return value
  const out = { ...value }
  for (const [key, field] of Object.entries(value)) {
    const known = Object.hasOwn(schema.shape, key)
    if (known && !STYLE_KEYS.has(key)) continue
    const match = known || STYLE_KEYS.has(key) ? key : nearest(key, field)
    if (match === undefined || !STYLE_KEYS.has(match)) continue
    if (known && (schema.shape as Record<string, z.ZodType>)[key]!.safeParse(field).success) continue
    delete out[key]
    if (schema === elementSchema && key === 'stroke' && (field === 'dash' || field === 'dashed') && out['dash'] === undefined) {
      out['dash'] = true
      warnings.push(`stroke:${field} interpreted as dash:true`)
    } else {
      const field = (elementSchema.shape as Record<string, z.ZodType>)[match]
      const suggestion = field !== undefined ? `${match}: ${formOf(field)}` : match === 'emphasis' || match === 'bold' ? '**bold** in text' : 'color or stroke'
      warnings.push(`ignored style ${key.slice(0, 24)}; use ${suggestion}`)
    }
  }
  if (schema === actionSchema && out['el'] !== undefined) out['el'] = styles(out['el'], elementSchema, warnings)
  return out
}

const BEAT_KEYS: ReadonlySet<string> = new Set([...Object.keys(beatSchema.shape), 'code'])

/**
 * Drop short stray keys of a beat that has its narration, with a warning: a note beside `say` must not cost the rest of
 * the lecture. A key that holds a list or an object may be the drawing itself and stays an error, as in a beat without `say`.
 * @param beat - one raw beat.
 * @param known - the beat's own keys.
 * @param warn - told about the dropped keys.
 * @returns the beat without them.
 */
export function dropStray(beat: Record<string, unknown>, known: ReadonlySet<string>, warn: (message: string) => void): Record<string, unknown> {
  if (typeof beat['say'] !== 'string' || beat['say'] === '') return beat
  const stray = Object.keys(beat).filter(key => !known.has(key) && (beat[key] === null || typeof beat[key] !== 'object'))
  if (stray.length === 0) return beat
  warn(`ignored beat key ${stray.map(key => key.slice(0, 24)).join(', ')}`)
  return Object.fromEntries(Object.entries(beat).filter(([key]) => !stray.includes(key)))
}

/** Keys written one level off: a cue beside `do` starts its first action, a `then` on an action belongs to the beat. */
function levelled(beat: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(beat['do'])) return beat
  const out = { ...beat }
  let actions = beat['do'] as unknown[]
  const first = actions[0]
  if (out['at'] !== undefined && plainObject(first)) {
    if (first['at'] === undefined && first['with'] === undefined) actions = [{ ...first, at: out['at'] }, ...actions.slice(1)]
    delete out['at']
  }
  actions = actions.map(action => {
    if (!plainObject(action) || action['then'] === undefined) return action
    const { then, ...rest } = action
    out['then'] ??= then
    return rest
  })
  return { ...out, do: actions }
}

/**
 * A beat with misplaced keys moved, its actions normalized by {@link normalizeAction}, multi-target marks expanded and
 * graphs split ({@link splitGraph}).
 * @returns the beat, and for each of its actions the index of the action the model wrote, for messages.
 */
function normalizeBeat(value: unknown, warnings: string[]): { readonly beat: unknown; readonly written: readonly number[] } {
  if (!plainObject(value)) return { beat: value, written: [] }
  const beat = dropStray(levelled(value), BEAT_KEYS, message => { warnings.push(message) })
  if (!Array.isArray(beat['do'])) return { beat, written: [] }
  const actions = beat['do'] as unknown[]
  const normalized: unknown[] = []
  const written: number[] = []
  actions.forEach((action, i) => {
    for (const mark of expandMarks(action)) {
      for (const part of splitGraph(styles(normalizeAction(mark), actionSchema, warnings), warnings)) { normalized.push(part); written.push(i) }
    }
  })
  return { beat: { ...beat, do: normalized }, written }
}

/** Check one beat's shape. @returns the parsed beat or the first issue. */
export function parseBeat(value: unknown, prefix: string, replay = false, compiled = replay): { readonly beat: BeatSpec; readonly warnings: string[]; readonly written: readonly number[] } | { readonly issue: ShapeIssue } {
  const warnings: string[] = []
  // A union of then values reports only "Invalid input" for a check with too few or too many choices.
  const choices = plainObject(value) && plainObject(value['then']) && plainObject(value['then']['check']) ? value['then']['check']['choices'] : undefined
  if (Array.isArray(choices) && (choices.length < 2 || choices.length > 5)) {
    return { issue: { path: `${prefix}.then.check.choices`, message: `a check takes 2–5 choices, not ${choices.length}; ask the rest in a second check` } }
  }
  const schema = compiled ? compiledBeat : beatSchema
  const { beat: normalized, written } = normalizeBeat(value, warnings)
  const result = schema.safeParse(normalized)
  const then = result.data?.then
  if (typeof then === 'object' && then.check.choices !== undefined) then.check.choices = unlabelChoices(then.check.choices)
  if (typeof then === 'object' && then.check.answer !== undefined && then.check.answer >= (then.check.choices?.length ?? 0)) {
    if (!replay) return { issue: { path: `${prefix}.then.check.answer`, message: 'answer must be a zero-based index into choices' } }
    // Older pins accepted any index in 0..4. Strip only the invalid grade from the parsed copy, never the log.
    delete then.check.answer
  }
  if (result.success) return { beat: result.data as BeatSpec, warnings, written }
  // The path names the action as the model wrote it, though a mark of several targets or a graph became several.
  const issue = firstIssue('', result.error, schema, normalized)
  const path = issue.path.replace(/^do\[(\d+)\]/u, (_all, i: string) => `do[${written[Number(i)] ?? i}]`)
  return { issue: { path: `${prefix}${path === '' ? '' : path.startsWith('[') ? path : `.${path}`}`, message: issue.message } }
}

/** Check a scene header. */
export function parseScene(value: unknown, prefix = 'scene', compiled = false): { readonly scene: SceneSpec } | { readonly issue: ShapeIssue } {
  const schema = compiled ? compiledScene : sceneSchema
  const result = schema.safeParse(value)
  return result.success ? { scene: result.data as SceneSpec } : { issue: firstIssue(prefix, result.error, schema, value) }
}

/** Check `board_inspect` arguments. */
export function parseInspectArgs(value: unknown): { readonly args: BoardInspectArgs } | { readonly issue: ShapeIssue } {
  const result = inspectArgsSchema.safeParse(value ?? {})
  return result.success ? { args: result.data as BoardInspectArgs } : { issue: firstIssue('', result.error) }
}
