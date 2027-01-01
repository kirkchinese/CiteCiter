/** Deterministic code-sheet layout. Only the host resolves references; frames consume frozen rows. */
import type { ColorToken, Rect } from '../protocol/types.ts'
import type { CodeLine, CodeLook, CodeShot, CodeSlice, CodeState } from '../code/types.ts'
import type { TimedScene } from './timeline.ts'
import { LIMITS } from '../protocol/limits.ts'
import type { DrawOp, ElementOp } from './display.ts'
import type { Glyph, InkColor } from './model.ts'
import { advance } from '../text/metrics.ts'
import { hashString } from '../util/hash.ts'
import { ellipseSegs, pathToD, rectSegs } from '../util/path.ts'

type SheetRow = CodeLine
type SheetPhase = CodeState
export interface SheetNote {
  readonly line: `L${number}` | `old${number}`
  readonly text: string
  readonly color?: ColorToken
  readonly size?: number
}

export interface SheetLayout {
  readonly sheet: CodeSlice
  readonly box: Rect
  readonly size: number
  readonly pitch: number
  readonly gutter: number
  readonly rows: readonly { line: SheetRow; runs: readonly (readonly Glyph[])[] }[]
  readonly revision: string
}

const HEADER = 62
const PAD = 17
const INSET = 24
const plain = '#efe9da'
const keywords = new Set('async await function import from export class const let var if else return throw try catch new as type interface public private readonly null undefined true false for while in of def self with raise except pass None True False fn pub use match mut struct impl'.split(' '))

const palette: readonly InkColor[] = [plain, 'pink', 'pink', 'green', 'orange', 'dim', 'blue', 'yellow']
type Lex = '/*' | '`' | ''

/** Read token lengths in UTF-16, not glyph counts. Keep independent lexical state for the two sides of a patch. */
function highlight(row: CodeLine, lang: string, state: { old: Lex; new: Lex }): InkColor[] {
  const { text, tokens } = row
  if (tokens && tokens.length % 2 === 0) {
    const colors: InkColor[] = []
    for (let i = 0; i < tokens.length; i += 2) {
      const length = tokens[i]!
      if (length <= 0 || length + colors.length > text.length) break
      for (let j = 0; j < length; j++) colors.push(palette[tokens[i + 1]!] ?? plain)
    }
    if (colors.length === text.length) return colors
  }
  const colors: InkColor[] = []
  const hash = /^(?:py|python|sh|bash|shellscript|powershell|ruby|rb|yaml|r|toml|dockerfile)$/iu.test(lang)
  const word = /[\p{L}_$][\p{L}\p{N}_$]*|\d+(?:\.\d+)?|./suy
  let mode = row.kind === 'remove' ? state.old : state.new
  for (let i = 0; i < text.length;) {
    const start = i, ch = text[i]!
    let color: InkColor = plain
    if (mode === '/*' || (!mode && !hash && text.startsWith('/*', i))) {
      const end = text.indexOf('*/', i + (mode ? 0 : 2))
      mode = end < 0 ? '/*' : ''
      i = end < 0 ? text.length : end + 2
      color = 'dim'
    } else if (mode === '`' || ch === '`' || ch === '"' || ch === "'") {
      const quote = mode || ch
      if (!mode) i++
      mode = quote === '`' ? '`' : ''
      while (i < text.length) {
        const c = text[i++]
        if (c === quote) { mode = ''; break }
        if (c === '\\' && i < text.length) i++
      }
      color = 'green'
    } else if (hash ? ch === '#' : text.startsWith('//', i)) {
      i = text.length
      color = 'dim'
    } else {
      word.lastIndex = i
      const token = word.exec(text)![0]
      i += token.length
      color = /^\d/u.test(token) ? 'orange' : keywords.has(token) ? 'pink' : /^[\p{L}_$]/u.test(token) && text[i] === '(' ? 'blue' : plain
    }
    for (let j = start; j < i; j++) colors.push(color)
  }
  if (row.kind !== 'add') state.old = mode
  if (row.kind !== 'remove') state.new = mode
  return colors
}

function columns(text: string, size: number, colors?: readonly InkColor[], indent = 0, font: 'mono' | 'hand' = 'mono'): Glyph[] {
  let x = 0, offset = 0
  const result: Glyph[] = []
  for (const ch of text) {
    const value = ch === '\t' ? '  ' : ch
    if (indent > 0 && !ch.trim()) { indent -= value.length; offset += ch.length; continue }
    const w = (ch === '\t' ? 2 * advance(' ', font) : advance(ch, font)) * size
    result.push({ ch: value, x, w, ...(colors ? { color: colors[offset] ?? plain, o: offset } : {}) })
    offset += ch.length
    x += w
  }
  return result
}

const span = (glyphs: readonly Glyph[]) => glyphs.length ? glyphs.at(-1)!.x + glyphs.at(-1)!.w : 0

function wrap(glyphs: readonly Glyph[], width: number, size: number): Glyph[][] {
  const lines: Glyph[][] = []
  const code = glyphs[0]?.o !== undefined
  const indent = Math.min(width * 0.35, (glyphs.find(g => g.ch.trim())?.x ?? 0) + 2 * size * advance(' ', 'mono'))
  for (let start = 0; start < glyphs.length;) {
    const x = start && code ? indent : 0
    const shift = x - glyphs[start]!.x
    let end = start, boundary = start
    while (end < glyphs.length) {
      const g = glyphs[end]!
      if (g.x + shift + g.w > width && end > start) break
      if (g.ch === '.') boundary = end
      end++
      if (/^[\s,;:|=&+\-/*({[<>]+$/u.test(g.ch)) boundary = end
    }
    if (end < glyphs.length && boundary > start && glyphs[boundary - 1]!.x + shift > x + size) end = boundary
    const run = glyphs.slice(start, end).map(g => ({ ...g, x: g.x + shift }))
    if (x) run.unshift({ ch: '↪', color: 'dim', x: -size * 1.2, w: size })
    lines.push(run)
    start = end
  }
  return lines.length ? lines : [[]]
}

/** Remove common indentation before scaling. Only wrap if even the smallest readable code is too wide. */
export function layoutSheet(sheet: CodeSlice, box: Rect): SheetLayout {
  const [, , width, height] = box
  if (!box.every(Number.isFinite) || width < 220 || height < 140 || width > 1600 || height > 900) throw new Error('Invalid sheet box')
  const expanded = sheet.rows.map(r => r.text.replaceAll('\t', '  '))
  const indent = Math.min(...expanded.filter(line => line.trim()).map(line => line.search(/\S/u)))
  const text = expanded.map(line => line.slice(indent))
  const digits = Math.max(2, ...sheet.rows.map(r => String(Math.max(r.new ?? 0, r.old ?? 0)).length))
  const gutter = 96 + (digits - 2) * 14
  const available = width - gutter - INSET
  if (available < LIMITS.minFontSize * 3) throw new Error('Widen the sheet to fit its line numbers')
  const longest = Math.max(...text.map(line => span(columns(line, 1))))
  const size = Math.min(26, Math.max(LIMITS.minFontSize, Math.floor(Math.min(available / Math.max(1, longest), (height - HEADER - 2 * PAD) / (1.4 * sheet.rows.length)))))
  const state = { old: '', new: '' } as { old: Lex; new: Lex }
  const rows = sheet.rows.map(line => ({ line, runs: wrap(columns(line.text, size, highlight(line, sheet.lang, state), indent), available, size) }))
  const count = rows.reduce((n, r) => n + r.runs.length, 0)
  const room = height - HEADER - 2 * PAD
  const pitch = Math.max(size * 1.4, Math.min(52, room / count))
  const revision = hashString(JSON.stringify([sheet, box])).toString(36)
  return { sheet, box, size, pitch, gutter, rows, revision }
}

export interface SheetFrame {
  readonly ink: ElementOp
  /** Both original and current line anchors, in board coordinates. Hidden rows have no anchor. */
  readonly lines: ReadonlyMap<string, Rect>
  readonly notes: readonly { line: string; box: Rect; start: number }[]
}

const opacity = (kind: SheetRow['kind'], phase: SheetPhase) => Number(!(kind === 'add' && phase === 'old') && !(kind === 'remove' && phase === 'new'))
const mix = (a: number, b: number, p: number) => a + (b - a) * p

/** Vertical offset in visual lines (one long source line may wrap many times). */
function scroll(layout: SheetLayout, phase: SheetPhase, look?: CodeLook): number {
  if (!look) return 0
  // A pitch computed as room / 14 can round back to 13.999…, hiding the first row of an exactly fitting sheet.
  const capacity = Math.max(1, Math.floor((layout.box[3] - HEADER - PAD * 2) / layout.pitch + 1e-8))
  let total = 0, target = 0
  for (const { line, runs } of layout.rows) {
    if (!opacity(line.kind, phase)) continue
    if (line[look.side] === look.from) {
      const col = look.cols?.[0]
      target = total + (col === undefined ? 0 : Math.max(0, runs.findIndex(run => run.some(g => (g.o ?? -1) >= col))))
    }
    total += runs.length
  }
  return Math.max(0, Math.min(total - capacity, target - Math.floor(capacity * 0.4)))
}

/** Sample a transition in normalized time. No timers, previous frame, filesystem or ambient palette. */
export function sheetFrame(layout: SheetLayout, settings: {
  readonly from?: SheetPhase; readonly to?: SheetPhase; readonly progress?: number; readonly reduced?: boolean
  readonly notes?: readonly SheetNote[]; readonly key?: string
  readonly look?: CodeLook | undefined; readonly previous?: CodeLook | undefined; readonly anchor?: CodeLook | undefined
  readonly conclusion?: string | undefined; readonly sketch?: 'top' | 'bottom' | undefined
} = {}): SheetFrame {
  const { sheet, box, rows, size, pitch, gutter } = layout
  const [left, top, width, height] = box
  const key = settings.key ?? 'sheet'
  const from = settings.from ?? 'diff', to = settings.to ?? from
  const p = settings.reduced ? 1 : Math.min(1, Math.max(0, settings.progress ?? 1))
  if (!Number.isFinite(p)) throw new Error('Invalid change time')
  const ease = p * p * (3 - 2 * p)
  const original = mix(Number(from === 'old'), Number(to === 'old'), ease)
  const ops: DrawOp[] = []
  const lines = new Map<string, Rect>()
  const weights = new Map<string, number>()
  const fill = (d: string, color: InkColor, alpha = 1) => ops.push({ op: 'fill', d, color, alpha, seed: ops.length })
  const line = (d: string, color: InkColor, width = 3, alpha = 1) => ops.push({ op: 'stroke', d, color, width, alpha, seed: ops.length, dash: false, length: 1600, prefix: 1 })
  const glyphs = (glyphs: readonly Glyph[], x: number, y: number, size: number, color: InkColor, alpha = 1, font: 'hand' | 'mono' = 'mono') => {
    ops.push({ op: 'glyphs', run: { glyphs, font, x, y, size, color }, alpha, reveal: glyphs.length, seed: ops.length })
  }
  const write = (s: string, x: number, y: number, size: number, color: InkColor, alpha = 1) => glyphs(columns(s, size), x, y, size, color, alpha)
  const rect = (x: number, y: number, w: number, h: number, color: InkColor, alpha = 1) => fill(pathToD(rectSegs(x, y, w, h)), color, alpha)
  const x2 = left + width, y2 = top + height
  const paper = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}Z`
  for (let d = 18; d >= 0; d -= 2) fill(paper(left - d, top + 12 - d, width + d * 2, height + d * 2, 12 + d), '#000000', 0.036)
  fill(paper(left, top, width, height, 12), '#14201c')
  line(paper(left, top, width, height, 12), '#34443e', 1.2)
  line(`M${left} ${top + HEADER}H${x2}`, '#2b3a34', 1.5)
  const add = rows.filter(r => r.line.kind === 'add').length
  const remove = rows.filter(r => r.line.kind === 'remove').length
  const changes = add || remove
  const count = [add ? `+${add}` : '', remove ? `−${remove}` : ''].filter(Boolean).join('  ')
  const limit = width - 2 * INSET - (changes ? span(columns(count, 24)) + INSET : 0)
  const path = sheet.path.split(/[/\\]/u)
  let header = path.pop()!
  while (path.length && span(columns(`${path.length > 1 ? '…/' : ''}${path.at(-1)}/${header}`, 24)) <= limit) header = `${path.pop()}/${header}`
  if (path.length) header = `…/${header}`
  const pathSize = Math.min(24, limit / Math.max(1, span(columns(header, 1))))
  const lastSlash = Math.max(header.lastIndexOf('/'), header.lastIndexOf('\\'))
  const folder = header.slice(0, lastSlash + 1)
  write(folder, left + 28, top + 40, pathSize, 'dim')
  write(header.slice(lastSlash + 1), left + 28 + span(columns(folder, pathSize)), top + 40, pathSize, plain)
  if (changes) {
    if (add) write(`+${add}`, x2 - INSET - span(columns(count, 24)), top + 40, 24, 'green')
    if (remove) write(`−${remove}`, x2 - INSET - span(columns(`−${remove}`, 24)), top + 40, 24, 'red')
  }
  for (const cx of [left + 46, x2 - 46]) {
    const dot = (j: number, k: number, radius: number, color: InkColor, a: number) => fill(pathToD(ellipseSegs(cx + j, top + k, radius, radius)), color, a)
    dot(1, 5, 14, '#000000', 0.28)
    dot(0, 1, 12, '#b8843b', 1)
    for (let i = 0; i < 10; i++) dot(-i * 0.38, -i * 0.4, 11 - i * 0.94, '#ffecac', 0.21)
  }
  const codeX = left + gutter
  const y0 = top + HEADER + PAD
  const offset = mix(scroll(layout, from, settings.previous), scroll(layout, to, settings.anchor ?? settings.look), ease)
  let y = y0 - offset * pitch
  const { look } = settings
  const pointed = new Map<string, Rect>()
  const marked: Rect[] = []
  for (const { line: source, runs } of rows) {
    const weight = mix(opacity(source.kind, from), opacity(source.kind, to), ease)
    if (weight <= 0) continue
    const h = pitch * weight * runs.length
    const nextY = y + h
    if (nextY <= y0 || y >= y2 - PAD) { y = nextY; continue }
    const firstVisible = Math.max(y0, y), lastVisible = Math.min(y2 - PAD, nextY)
    const alpha = Math.max(0, (weight - 0.55) / 0.45)
    const removed = source.kind === 'remove'
    const emphasis = alpha * (1 - original)
    if (source.kind !== 'context' && emphasis > 0) {
      const tint = removed ? 'red' : 'green'
      rect(left + 1, firstVisible, width - 2, lastVisible - firstVisible, tint, 0.11 * emphasis)
      rect(left + 1, firstVisible, 5, lastVisible - firstVisible, tint, 0.96 * emphasis)
    }
    const first = runs[0]!, tip = first.find(g => g.ch.trim())?.x ?? 0
    const bounds: Rect = [codeX + tip, firstVisible, Math.max(1, ...runs.map(run => span(run) - tip)), lastVisible - firstVisible]
    const active = look && (source[look.side] ?? -1) >= look.from && (source[look.side] ?? Infinity) <= look.to
    if (active && !look.cols && alpha > 0.6) marked.push(bounds)
    for (const id of [source.old && `old${source.old}`, source.new && `L${source.new}`]) {
      if (!id) continue
      lines.set(id, bounds)
      weights.set(id, alpha)
    }
    if (alpha > 0) {
      const baseline = y + pitch * weight / 2 + size * 0.32
      // Never derive source numbers from animated row positions. Use the old gutter before the transition.
      const number = original > 0.5 && source.old ? source.old : source.new ?? source.old
      const fits = (base: number) => base >= y0 + size * 0.6 && base <= y2 - PAD - size * 0.12
      if (number && fits(baseline)) write(String(number), codeX - 38 - span(columns(String(number), 21)), baseline - 1, 21, '#7d8e85', alpha)
      if (source.kind !== 'context' && emphasis > 0 && fits(baseline)) write(removed ? '−' : '+', codeX - 24, baseline, size, removed ? 'red' : 'green', emphasis)
      for (const [i, run] of runs.entries()) {
        const rowY = baseline + i * pitch * weight
        if (!fits(rowY)) continue
        glyphs(run, codeX, rowY, size, plain, removed ? alpha - emphasis * 0.31 : alpha)
        if (active && look.cols) {
          const [a, b] = look.cols
          const chars = run.filter(g => g.o !== undefined && g.o >= a && g.o < b)
          if (chars.length) {
            line(`M${codeX + chars[0]!.x} ${rowY + 5} L${codeX + span(chars)} ${rowY + 6}`, 'yellow', 4, alpha)
            pointed.set(anchor(look), [codeX, y + i * pitch * weight, span(run), pitch * weight])
          }
        }
        if (removed && emphasis > 0) line(`M${codeX + (run.find(g => g.o !== undefined && g.ch.trim())?.x ?? 0)} ${rowY - size * 0.3}H${codeX + span(run)}`, '#efb6ad', 2.6, emphasis)
      }
    }
    y = nextY
  }
  if (offset > 0.01) write('···', left + 26, y0 - 1, 24, 'dim')
  if (y > y2 - PAD + 0.01) write('···', left + 26, y2 - 1, 24, 'dim')
  if (ease === 1 && !lines.size && rows.every(row => !opacity(row.line.kind, to))) {
    const caption = to === 'new' ? '改后无此段代码' : '改前无此段代码'
    glyphs(columns(caption, 32, undefined, 0, 'hand'), codeX, y0 + 54, 32, 'dim', 1, 'hand')
  }
  if (marked.length) {
    const x = Math.min(...marked.map(r => r[0])) - 8, y = marked[0]![1]
    const right = Math.max(...marked.map(r => r[0] + r[2])) + 8, bottom = marked.at(-1)![1] + marked.at(-1)![3]
    line(`M${x + 20} ${y} C${x - 12} ${y + 1} ${x - 12} ${bottom} ${x + 18} ${bottom} Q${right} ${bottom + 3} ${right} ${bottom - 7} Q${right + 20} ${y} ${right - 23} ${y} Q${x + 8} ${y - 4} ${x} ${y + 5}`, 'yellow', 4)
  }

  // Fit the notes into the right margin in line order, pushing neighbours apart in both directions.
  const textX = x2 + 85
  const marginTop = settings.sketch === 'top' ? 480 : top
  const marginBottom = settings.sketch === 'bottom' ? 500 : settings.conclusion ? y2 - 110 : y2
  const notes = (settings.notes ?? []).flatMap(note => {
    const target = pointed.get(note.line) ?? lines.get(note.line)
    if (!target) {
      if (!rows.some(r => `L${r.line.new}` === note.line || `old${r.line.old}` === note.line)) throw new Error(`Unknown sheet line ${note.line}`)
      return []
    }
    const font = note.size ?? 36
    const room = 1560 - textX
    const tag = /^(要确认|不用改) · /u.exec(note.text)
    const chunks = wrap(columns(note.text.slice(tag?.[0].length ?? 0), font, undefined, 0, 'hand'), room, font)
    const h = (chunks.length + Number(!!tag)) * font * 1.18
    const center = target[1] + target[3] / 2
    return [{ note, center, h, font, tag: tag?.[1], chunks, y: center - h / 2, start: Math.min(x2 - 6, target[0] + target[2] + 28), alpha: weights.get(note.line)! }]
  })
  let needed = notes.reduce((n, note) => n + note.h + 6, 0)
  while (notes.length > 1 && needed > marginBottom - marginTop) needed -= notes.shift()!.h + 6
  notes.sort((a, b) => a.center - b.center)
  let cursor = marginTop
  for (const item of notes) { item.y = Math.max(cursor, item.y); cursor = item.y + item.h + 6 }
  cursor = marginBottom
  for (let i = notes.length - 1; i >= 0; i--) {
    const item = notes[i]!
    item.y = Math.min(cursor - item.h, item.y)
    cursor = item.y - 6
  }
  for (const { note, center, h, font, tag, chunks, y, start, alpha } of notes) {
    const color = note.color ?? 'yellow'
    const end = textX - 19, mid = y + h / 2
    // Bend only once the arrow is past the code sheet, even when a neighbouring note moved.
    line(`M${start} ${center} H${x2} C${x2 + 30} ${center} ${end - 30} ${mid} ${end} ${mid} M${end - 16} ${mid - 10} L${end} ${mid} ${end - 16} ${mid + 10}`, color, 3.6, alpha)
    if (tag) glyphs(columns(tag, font, undefined, 0, 'hand'), textX, y + font * 0.92, font, tag === '要确认' ? 'orange' : 'dim', alpha, 'hand')
    chunks.forEach((run, i) => glyphs(run, textX, y + ((i + Number(!!tag)) * 1.18 + 0.92) * font, font, tag ? 'chalk' : color, alpha, 'hand'))
  }
  if (settings.conclusion) {
    const size = 36
    const chunks = wrap(columns(settings.conclusion, size, undefined, 0, 'hand'), 1560 - textX, size).slice(0, 2)
    const y = settings.sketch === 'bottom' ? 864 : y2 - 24
    chunks.forEach((run, i) => glyphs(run, textX, y - (chunks.length - i - 1) * size * 1.2, size, 'chalk', 1, 'hand'))
    line(`M${textX} ${y + 14} q120 4 ${Math.max(...chunks.map(span))} 0`, 'yellow', 5)
  }
  const rev = `${layout.revision}:${from}:${to}:${offset}:${hashString(JSON.stringify([settings.notes, settings.look, settings.sketch, settings.conclusion]))}`
  return { ink: { key, rev, tx: 0, ty: 0, sx: 1, sy: 1, alpha: 1, box: [left - 18, top - 14, notes.length || settings.conclusion ? 1580 - left : width + 36, height + 44], settled: ease === 1, ops },
    lines, notes: notes.map(({ note, y, h, chunks, start }) => ({ line: note.line, box: [textX, y, Math.max(...chunks.map(span)), h], start })) }
}

const anchor = (look: CodeLook): SheetNote['line'] => look.side === 'old' ? `old${look.from}` : `L${look.from}`

/** Project only beats of this sheet generation, never those of the incoming sheet during a slide. */
export function sampleSheet(layout: SheetLayout, timed: TimedScene, key: string, beat: number, t: number, reduced: boolean) {
  const tracks = timed.byKey.get(key) ?? []
  const first = tracks.find(tr => tr.kind === 'reveal')?.beat ?? 0
  const end = Math.min(beat, (tracks.find(tr => tr.kind === 'erase')?.beat ?? Infinity) - 1)
  const notes: SheetNote[] = []
  let shot: CodeShot | undefined, previous: CodeShot | undefined, lastLook: CodeLook | undefined, conclusion: string | undefined
  let sketch: 'top' | 'bottom' | undefined
  for (let i = first; i <= end; i++) {
    const model = timed.model.beats[i]!
    const current = model.spec.code
    if (!current) continue
    previous = shot
    if (shot?.look) lastLook = shot.look
    shot = current
    const drawing = model.created.find(id => id.startsWith('sketch'))
    if (!shot.sketch) sketch = undefined
    else if (drawing) sketch = drawing.startsWith('sketchT') ? 'top' : 'bottom'
    if (shot.note && !shot.look) conclusion = shot.note
    if (shot.note && shot.look) {
      const line = anchor(shot.look)
      const look = shot.look
      const removed = look.side === 'old' && layout.rows.some(r => r.line.kind === 'remove' && r.line.old === look.from)
      notes.push({ line, text: shot.note, color: removed ? 'dim' : i === end ? 'yellow' : 'blue' })
    }
  }
  const progress = !previous || reduced || end !== beat ? 1 : Math.min(1, (t - timed.beatStart[beat]!) / Math.max(1, Math.min(420, timed.timings[beat]!.ms - 1)))
  const ink = sheetFrame(layout, { key, notes, progress, from: previous?.state ?? shot?.state ?? 'diff', to: shot?.state ?? 'diff',
    previous: lastLook, anchor: shot?.look ?? lastLook, look: shot?.look, conclusion, sketch }).ink
  const text = [shot?.look && anchor(shot.look), shot?.note, layout.sheet.path, shot?.state].filter(Boolean).join(' · ')
  return { ink, text }
}
