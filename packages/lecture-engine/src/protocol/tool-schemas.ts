/**
 * Model-visible parameter schemas of `board_lecture` and `board_inspect` in the DSH tool dialect (types, enum, items,
 * properties, mandatory additionalProperties, exact-one oneOf, a `json` escape type and per-property
 * `required: true`; no $ref, numeric bounds, lengths or patterns). Bounds live in descriptions and in the validator.
 * The plugin passes these objects to its DSH tool definitions unchanged.
 */

/** One schema node of the DSH tool dialect. */
export type DshValueSchema =
  | { readonly type: 'string'; readonly enum?: readonly string[]; readonly description?: string }
  | { readonly type: 'number' | 'integer'; readonly description?: string }
  | { readonly type: 'boolean'; readonly description?: string }
  | { readonly type: 'array'; readonly items?: DshValueSchema; readonly description?: string }
  | { readonly type: 'object'; readonly properties?: DshParameterSchema; readonly additionalProperties: boolean; readonly description?: string }
  | { readonly type: 'json'; readonly description?: string }
  | { readonly oneOf: readonly [DshValueSchema, DshValueSchema, ...DshValueSchema[]]; readonly description?: string }

/** A property map (the tool parameter root or an object's properties). */
export type DshParameterSchema = { readonly [key: string]: DshValueSchema & { readonly required?: true } }

export interface SchemaOptions {
  /**
   * Allow unknown keys at the DSH level so one stray key rejects only its beat (the engine validator is strict and
   * names it). Default false, matching a closed schema the model reads as authoritative.
   */
  readonly openObjects?: boolean
}

const str = { type: 'string' } as const
const num = { type: 'number' } as const
const int = { type: 'integer' } as const
const bool = { type: 'boolean' } as const
const vec = { type: 'array', items: num, description: '[x, y]' } as const
const color = { type: 'string', enum: ['chalk', 'yellow', 'pink', 'blue', 'green', 'orange', 'red', 'dim'] } as const

/** Parameters of `board_lecture`. */
export function boardLectureParameters(options: SchemaOptions = {}): DshParameterSchema {
  const open = options.openObjects === true
  const target: DshValueSchema = {
    description: 'Element id, "id#part" (TeX \\part name, list item number, table r2c3, code L4 or L4-L6, polygon side AB), or an object.',
    oneOf: [
      str,
      {
        type: 'object', additionalProperties: open, properties: {
          el: str, part: str, text: { type: 'string', description: 'Substring of a text element.' }, nth: int,
          uv: { type: 'array', items: num, description: 'Point in an image, crop-local [0,1].' },
          uvRect: { type: 'array', items: num, description: '[u0, v0, u1, v1] in an image, crop-local.' },
          xy: { type: 'array', items: num, description: 'Coordinates in an axes frame.' },
          x: { type: 'number', description: 'Point on a y = f(x) plot at this x.' },
          region: str, rect: { type: 'array', items: num, description: '[x, y, w, h] board units' },
        },
      },
    ],
  }
  const placement: DshParameterSchema = {
    in: { type: 'string', description: 'Region id; elements stack top-down. Default: the main region.' },
    cells: { type: 'string', description: '16x9 grid of 100-unit cells, columns A-P, rows 1-9, e.g. "B2:H4"; "@2" for panel 2.' },
    pos: { ...vec, description: 'Absolute position in board units (1600x900, y down) of the anchor point (default topLeft).' },
    anchor: { type: 'string', enum: ['center', 'top', 'bottom', 'left', 'right', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'] },
    below: str, above: str, rightOf: str, leftOf: str,
    near: target, dir: { type: 'string', enum: ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] },
    gap: num, align: { type: 'string', enum: ['start', 'center', 'end'] }, w: num, h: num,
  }
  const axis: DshValueSchema = { type: 'object', additionalProperties: open, properties: { range: { type: 'array', items: num, required: true }, step: num, label: str } }
  const element: DshValueSchema = {
    type: 'object', additionalProperties: open,
    description: 'Exactly one of text, math, list, code, table, shape, axes, plot, param, geo, svg, image, group.',
    properties: {
      id: { type: 'string', description: 'Your id for later actions: a letter, then letters, digits, _ or -.' },
      text: { type: 'string', description: 'Short board text (at most 600 characters); **bold** and $inline TeX$ allowed. Write keywords, not sentences.' },
      math: { type: 'string', description: 'Display TeX. \\part{name}{...} makes "id#name" targetable.' },
      list: { type: 'array', items: str }, ordered: bool,
      code: { type: 'string', description: 'At most 80 lines; parts L1, L2, … for line marks.' }, lang: str,
      table: { type: 'array', items: { type: 'array', items: str }, description: 'Rows of cells, at most 12x8.' }, header: bool,
      shape: { type: 'string', enum: ['line', 'arrow', 'doubleArrow', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'path', 'brace', 'dot'] },
      points: { type: 'array', items: vec, description: 'Board units, or frame units with frame.' },
      d: { type: 'string', description: 'SVG path data for shape "path", board units.' }, r: num,
      from: target, to: target, label: str,
      axes: { type: 'object', additionalProperties: open, properties: { x: axis, y: axis, grid: bool, equal: bool, hidden: bool } },
      plot: { type: 'string', description: 'y as an expression of x, e.g. "0.5*x^2-1": numbers, x, scene params, + - * / ^, pi, e, sin cos tan sqrt abs exp log min max.' },
      param: { type: 'object', additionalProperties: open, properties: { x: str, y: str, t: { type: 'array', items: num } }, description: 'Parametric curve x(t), y(t) over t [from, to].' },
      domain: { type: 'array', items: num },
      geo: { type: 'json', description: 'One construction: {"point":[x,y]} {"segment":["A","B"]} {"line":[..]} {"ray":[..]} {"polygon":["A","B","C"]} {"circle":{"center":"O","through":"A"}} {"midpoint":["A","B"]} {"intersect":["c","l"],"pick":0} {"perpendicular":{"through":"C","to":"AB"}} {"parallel":{..}} {"foot":{"from":"C","to":"AB"}} {"angle":["B","A","C"],"right":true} {"on":"c","t":0.3}. Point coordinates may be expressions of scene params. Needs frame.' },
      frame: { type: 'string', description: 'Axes element whose coordinates points, plots and geo use.' },
      svg: { type: 'string', description: 'Plain SVG (path, line, polyline, polygon, rect, circle, ellipse, text, g); drawn element by element; colors become chalk colors.' },
      image: { type: 'object', additionalProperties: open, properties: { asset: str, citation: str } },
      fit: { type: 'string', enum: ['contain', 'cover'] },
      group: { type: 'array', items: str },
      ...placement,
      color, size: { oneOf: [{ type: 'string', enum: ['xs', 's', 'm', 'l', 'xl'] }, num] },
      font: { type: 'string', enum: ['hand', 'print', 'mono'] }, stroke: { type: 'string', enum: ['thin', 'normal', 'bold'] },
      dash: bool, fill: str,
    },
  }
  const action: DshValueSchema = {
    type: 'object', additionalProperties: open,
    properties: {
      op: {
        type: 'string', required: true, enum: ['write', 'draw', 'show', 'mark', 'arrow', 'point', 'focus', 'move', 'morph', 'erase', 'camera', 'set', 'trace', 'wait'],
        description: 'write: text/math/list/code/table by hand. draw: shape/axes/plot/geo/svg. show: fade in (image). mark: annotate target. arrow: from -> to. point: teacher pointer to target ("off" hides). focus: dim all but targets ("off"). move: target to place. morph: target into new text/TeX. erase: targets, "all" or "region:<id>". camera: target, "panel:N" or "reset". set: param to value. trace: dot target along a curve. wait: ms.',
      },
      el: element,
      target, targets: { oneOf: [{ type: 'array', items: target }, str] },
      as: { type: 'string', enum: ['underline', 'circle', 'box', 'highlight', 'strike', 'check', 'cross', 'brace'] },
      from: target, to: target, bend: num,
      place: { type: 'object', additionalProperties: open, properties: placement },
      into: str, along: str, param: str, value: num, zoom: num, tap: bool, ms: int,
      id: str, label: str, color,
      at: { description: 'Start at cue [[at]] of this beat.', oneOf: [int, str] },
      with: { type: 'boolean', description: 'Start together with the previous action; otherwise after it ends.' },
      speed: { type: 'string', enum: ['instant', 'fast', 'normal', 'slow'] },
      dur: { type: 'integer', description: 'Explicit duration in ms, 0-10000.' },
    },
  }
  return {
    scene: {
      type: 'object', additionalProperties: open,
      description: 'Start a new scene with a clean board. Omit to continue the current scene. Put scene before beats.',
      properties: {
        title: { type: 'string', required: true },
        layout: { type: 'string', enum: ['full', 'title-main', 'title-2col', 'title-main-side', 'grid-2x2'] },
        regions: { type: 'array', items: { type: 'object', additionalProperties: open, properties: { id: { type: 'string', required: true }, cells: { type: 'string', required: true } } } },
        keep: { type: 'array', items: str, description: 'Element ids carried over from the previous scene.' },
        params: { type: 'json', description: 'Initial parameter values, e.g. {"k": 1}.' },
      },
    },
    replaceFrom: { type: 'string', description: 'Beat id of the current scene; it and later beats are dropped before appending.' },
    beats: {
      type: 'array', required: true,
      description: '1-24 beats in teaching order. One idea per beat.',
      items: {
        type: 'object', additionalProperties: open,
        properties: {
          id: str,
          say: { type: 'string', description: "What you say, in the user's language, at most two sentences; spoken aloud, so write formulas as words. Put [[n]] where an action with at:n starts." },
          do: { type: 'array', items: action, description: 'At most 12 actions.' },
          pause: { type: 'integer', description: 'Silence after the beat in ms, default 400.' },
          then: {
            oneOf: [
              { type: 'string', enum: ['go', 'wait'] },
              {
                type: 'object', additionalProperties: open, properties: {
                  check: {
                    type: 'object', additionalProperties: open, properties: {
                      ask: { type: 'string', required: true }, choices: { type: 'array', items: str }, answer: int, explain: str, hint: str,
                    },
                  },
                },
              },
            ],
          },
          chapter: str,
        },
      },
    },
  }
}

/** Parameters of `board_inspect`. */
export function boardInspectParameters(): DshParameterSchema {
  return {
    at: { type: 'array', items: str, description: 'Moments: "b4" (end of beat 4), "b4:start", "b4:2" (cue 2), "b4:50%", "end". At most 4; default ["end"].' },
    images: { type: 'boolean', description: 'Also return rendered frames (only for models that accept images, with a Citer page open).' },
  }
}
