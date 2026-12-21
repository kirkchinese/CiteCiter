/**
 * Shape validation (layer 1) with zod: types, enums and bounds. Semantic checks (one content key, references, cues,
 * content parsing, layout and timing) live in the validator. Beats are checked one at a time so a bad beat does not
 * discard the accepted prefix.
 */
import { z } from 'zod'
import { ID_PATTERN, LIMITS } from './limits.ts'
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

export const targetSchema = z.union([z.string().min(1).max(80), targetObjectSchema])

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
  table: z.array(z.array(z.string().max(LIMITS.cellChars)).min(1).max(LIMITS.tableCols)).min(1).max(LIMITS.tableRows).optional(),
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

const checkSchema = z.object({
  ask: z.string().min(1).max(LIMITS.askChars),
  choices: z.array(z.string().min(1).max(LIMITS.choiceChars)).min(2).max(5).optional(),
  answer: z.number().int().min(0).max(4).optional(),
  explain: z.string().min(1).max(LIMITS.explainChars).optional(),
  hint: z.string().min(1).max(LIMITS.hintChars).optional(),
}).strict()

export const beatSchema = z.object({
  id: id.optional(),
  say: z.string().max(LIMITS.sayChars).optional(),
  do: z.array(actionSchema).max(LIMITS.actionsPerBeat).optional(),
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

function firstIssue(prefix: string, error: z.ZodError): ShapeIssue {
  const issue = error.issues[0]
  if (issue === undefined) return { path: prefix, message: 'invalid value' }
  // Unions report every branch; the first path segment still names the offending key.
  return { path: formatPath(prefix, issue.path), message: issue.message }
}

/** Check one beat's shape. @returns the parsed beat or the first issue. */
export function parseBeat(value: unknown, prefix: string): { readonly beat: BeatSpec } | { readonly issue: ShapeIssue } {
  const result = beatSchema.safeParse(value)
  return result.success ? { beat: result.data as BeatSpec } : { issue: firstIssue(prefix, result.error) }
}

/** Check a scene header. */
export function parseScene(value: unknown, prefix = 'scene'): { readonly scene: SceneSpec } | { readonly issue: ShapeIssue } {
  const result = sceneSchema.safeParse(value)
  return result.success ? { scene: result.data as SceneSpec } : { issue: firstIssue(prefix, result.error) }
}

/** Check `board_inspect` arguments. */
export function parseInspectArgs(value: unknown): { readonly args: BoardInspectArgs } | { readonly issue: ShapeIssue } {
  const result = inspectArgsSchema.safeParse(value ?? {})
  return result.success ? { args: result.data as BoardInspectArgs } : { issue: firstIssue('', result.error) }
}
