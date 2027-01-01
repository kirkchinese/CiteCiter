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

/**
 * Parameters of `board_lecture`. The schema travels with every model request, so it names the keys and leaves the
 * precise rules (limits, exactly-one choices, construction forms) to the validator, whose errors say what to fix.
 * Targets and placements recur in many places and the converted schema inlines each use, so they are described once.
 */
export function boardLectureParameters(options: SchemaOptions = {}): DshParameterSchema {
  const open = options.openObjects === true
  const target: DshValueSchema = {
    type: 'json',
    description: 'Target: element id; "id#part" (TeX \\part name, list item n, table r2c3, code L4 or L4-L6, polygon side AB, or visible text); [x, y]; or {el, text, nth}, {region}, {rect:[x,y,w,h]}, {el, xy:[x,y]} in axes, {el, x} on a plot.',
  }
  const ref: DshValueSchema = { type: 'json' }
  const placement: DshParameterSchema = {
    in: { type: 'string', description: 'Region id; default main.' },
    cells: { type: 'string', description: 'Grid cells A-P x 1-9, e.g. "B2:H4"; "@2" for panel 2. Shapes without points, svg and axes fill them.' },
    pos: { ...vec, description: '[x, y] of its top-left corner, or of anchor; board units, y down; axes units with frame.' },
    anchor: { type: 'string', description: 'topLeft by default.' },
    below: str, above: str, rightOf: str, leftOf: str,
    near: { type: 'json', description: 'A target; dir n … nw.' },
    dir: str, gap: num, align: { type: 'string', description: 'start center end' }, w: num, h: num,
  }
  const element: DshValueSchema = {
    type: 'object', additionalProperties: open,
    description: 'The new element: id and exactly one content key. Content: text short, **bold**, $TeX$; math display TeX; code with parts L1..; table rows; plot y(x) such as "exp(-x^2/2)", with scene params; param {x, y, t:[a,b]}; geo one construction such as {point:[x,y]} or {intersect:["c","l"]} with frame; svg plain SVG; group ids. A shape with points, from/to or d stands at those coordinates, anything else at its placement or below the last element of its region.',
    properties: {
      id: str, text: str, math: str, list: { type: 'array', items: str }, ordered: bool, code: str, lang: str,
      table: { type: 'array', items: { type: 'array', items: str } }, header: bool,
      shape: {
        type: 'string',
        description: 'line arrow doubleArrow brace: from, to or 2 points; rect: 2 corners; circle dot: 1 point (the center) and r; ellipse: 1 point and w, h, or 2 corners; polygon polyline: points; path: SVG d. Without points, rect ellipse circle fill their cells, a line spans them.',
      },
      points: { type: 'array', items: vec }, d: str, r: num,
      from: { type: 'json', description: 'A target.' }, to: ref, label: str,
      axes: { type: 'json', description: '{x:{range:[a,b],step,label,hidden}, y, grid, equal, hidden}; hidden keeps units, draws nothing.' },
      plot: str, param: { type: 'json' }, domain: { type: 'array', items: num }, geo: { type: 'json' },
      frame: { type: 'string', description: 'Axes id whose units plot, geo and this element\'s points, from, to, pos, near, r and d use; w, h and a dot\'s r stay in board units.' }, svg: str,
      group: { type: 'array', items: str },
      ...placement,
      color, size: { type: 'json', description: 'xs 24, s 30, m 38, l 50, xl 68 or 24-120.' }, font: str, stroke: str, dash: bool, fill: str,
    },
  }
  const action: DshValueSchema = {
    type: 'object', additionalProperties: open,
    properties: {
      op: {
        type: 'string', required: true, enum: ['write', 'draw', 'show', 'mark', 'arrow', 'point', 'focus', 'move', 'morph', 'erase', 'camera', 'set', 'trace', 'wait'],
        description: 'write or draw el; show fades el in; mark target as; arrow from to, its text in label; point at target ("off"); focus targets ("off"); move target to place; morph target into; erase targets, "all" or "region:<id>"; camera target, "panel:N" or "reset"; set param value; trace target along; wait ms.',
      },
      el: element,
      target, targets: { type: 'json', description: 'Targets, "all" or "region:<id>".' },
      as: { type: 'string', enum: ['underline', 'circle', 'box', 'highlight', 'strike', 'check', 'cross', 'brace'] },
      from: ref, to: ref, bend: num, place: { type: 'json', description: 'move: the target\'s new placement keys.' },
      into: str, along: str, param: str, value: num, zoom: num, tap: bool, ms: int, id: str, label: str, color: str,
      at: { type: 'json', description: 'Start at cue [[at]] of say.' },
      with: { type: 'boolean', description: 'Start with the previous action.' },
      speed: { type: 'string', enum: ['instant', 'fast', 'normal', 'slow'] }, dur: int,
    },
  }
  return {
    scene: {
      type: 'object', additionalProperties: open,
      description: 'Start a new scene on a clean board; omit to continue. Before beats.',
      properties: {
        title: { type: 'string', required: true, description: 'Citer writes it at the top in title-* layouts; do not write it again.' },
        layout: { type: 'string', enum: ['full', 'title-main', 'title-2col', 'title-main-side', 'grid-2x2'], description: 'Regions: main; title (row 1), main; title, left (A-H), right (I-P); title, main (A-J), side (K-P); a-d, quarters.' },
        regions: { type: 'json', description: 'Extra regions [{id, cells}].' },
        keep: { type: 'array', items: str, description: 'Ids kept from the previous scene.' },
        params: { type: 'json', description: 'Parameters, e.g. {"k": 1}.' },
      },
    },
    replaceFrom: { type: 'string', description: 'Replace this beat of the scene and the ones after it.' },
    beats: {
      type: 'array', required: true, description: '1-24 beats of at most 60 s.',
      items: {
        type: 'object', additionalProperties: open,
        properties: {
          id: str,
          say: { type: 'string', description: 'Spoken narration in the user\'s language; [[n]] marks cue n. Use $f_s$ for a short inline symbol, not spaced letters; speak longer equations in words.' },
          do: { type: 'array', items: action },
          pause: int,
          then: { type: 'json', description: '"go" by default. For questions use {check: {ask, choices (2-5), answer (0-based), explain, hint}}, not "wait".' },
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
