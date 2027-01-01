/** Builders for text-like elements: text, math, list, code and table. Ink is element-local (origin = box top-left). */
import type { Align, ColorToken, FontToken, Rect } from '../protocol/types.ts'
import type { Glyph, GlyphRun, Ink, InkColor } from './model.ts'
import type { MathLayout, MathProvider } from '../math/provider.ts'
import { alignRuns, mathText, offsetRuns, scalePath, typeset } from '../text/typeset.ts'
import { LINE_HEIGHT, BASELINE, advance, writeMs } from '../text/metrics.ts'
import { pathToD, polylineSegs } from '../util/path.ts'
import { LIMITS } from '../protocol/limits.ts'

/** Content laid out in a w×h box at the origin. */
export interface Built {
  readonly inks: readonly Ink[]
  readonly parts: Readonly<Record<string, Rect>>
  readonly text: string
  readonly minSize?: number
  /** Natural reveal time at normal speed before clamping, ms. */
  readonly revealMs: number
  readonly warnings?: readonly string[]
}

/** Two-phase layout: natural size under constraints, then ink for a final box size. */
export interface Sizer {
  natural(maxW: number, maxH: number): readonly [number, number]
  build(w: number, h: number): Built
}

export interface TextStyle {
  readonly font: FontToken
  readonly size: number
  readonly color: ColorToken
  readonly align: Align
  /** Bold advances of engines before 0.5, for calls they pinned (see TypesetOptions.legacyBold). */
  readonly legacyBold?: boolean
  /** Line breaks and symbol widths of scenes from engine 0.8 (see TypesetOptions.strict). */
  readonly strict?: boolean
}

const legacy = (style: TextStyle): { readonly legacyBold?: true; readonly strict?: true } => ({ ...(style.legacyBold === true ? { legacyBold: true } : {}), ...(style.strict === true ? { strict: true } : {}) })

function glyphInks(runs: readonly GlyphRun[]): Ink[] {
  return runs.map(run => ({ t: 'glyphs', run, ms: run.glyphs.reduce((s, g) => s + (run.font === 'math' ? 90 : writeMs(g.ch)), 0) }))
}

/** Each cell or list item was typeset independently. Its glyph offsets must address the combined plain text. */
function rebase(run: GlyphRun, offset: number): GlyphRun {
  return { ...run, glyphs: run.glyphs.map(g => g.o === undefined ? g : { ...g, o: offset + g.o }) }
}

function runBounds(runs: readonly GlyphRun[], pick: (g: Glyph) => boolean): Rect | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const run of runs) {
    for (const g of run.glyphs) {
      if (!pick(g)) continue
      // Em box of the glyph (tighter than the line box) so marks hug the characters.
      const top = g.v !== undefined ? run.y + g.v[0] : run.y - 0.9 * run.size
      const h = g.v !== undefined ? g.v[1] : 1.12 * run.size
      x0 = Math.min(x0, run.x + g.x)
      x1 = Math.max(x1, run.x + g.x + g.w)
      y0 = Math.min(y0, top)
      y1 = Math.max(y1, top + h)
    }
  }
  return x0 === Infinity ? null : [x0, y0, x1 - x0, y1 - y0]
}

/** Local rect of the nth occurrence of a substring in a text element's glyph runs. */
export function substringRect(runs: readonly GlyphRun[], plain: string, text: string, nth = 1): Rect | null {
  let from = -1
  for (let k = 0; k < nth; k += 1) {
    from = plain.indexOf(text, from + 1)
    if (from < 0) return null
  }
  const to = from + text.length
  return runBounds(runs, g => g.o !== undefined && g.o >= from && g.o < to && g.ch.trim() !== '')
}

// ---------------------------------------------------------------- text

export function textSizer(source: string, style: TextStyle, math: MathProvider, fixedW?: number): Sizer & { readonly plain: () => string; readonly runs: (w: number) => readonly GlyphRun[] } {
  let size = style.size
  const layout = (maxW: number) => typeset(source, { font: style.font, size, maxWidth: maxW, align: style.align, color: style.color, math, ...legacy(style) })
  return {
    natural(maxW, maxH) {
      const width = fixedW ?? maxW
      // Each measurement starts from the given size; the last one is what build writes.
      size = style.size
      let ts = layout(width)
      // Shrink to fit a bounded height (cells), never below the minimum size.
      while (Number.isFinite(maxH) && ts.height > maxH + 0.5 && size > LIMITS.minFontSize) {
        size = Math.max(LIMITS.minFontSize, size - 2)
        ts = layout(width)
      }
      return [fixedW ?? Math.min(width, Math.ceil(ts.width + 1)), Math.ceil(ts.height)]
    },
    build(w) {
      const ts = layout(w + 0.5)
      const runs = alignRuns(ts.runs, w, style.align)
      const warnings = ts.overflow ? ['a word is wider than its box'] : []
      return { inks: glyphInks(runs), parts: {}, text: ts.plain, minSize: size, revealMs: ts.writeMs, warnings }
    },
    plain: () => layout(Infinity).plain,
    runs: (w: number) => alignRuns(layout(w + 0.5).runs, w, style.align),
  }
}

// ---------------------------------------------------------------- math

const MATH_PAD = 0.15

export function mathSizer(layout: MathLayout, tex: string, style: TextStyle): Sizer & { readonly scaleFor: (maxW: number) => number } {
  const em = style.size
  const fullW = layout.width * em
  const fullH = (layout.ascent + layout.descent + 2 * MATH_PAD) * em
  const scaleFor = (maxW: number) => Math.min(1, maxW / Math.max(1, fullW))
  return {
    scaleFor,
    natural(maxW, maxH) {
      let k = scaleFor(maxW)
      if (Number.isFinite(maxH)) k = Math.min(k, maxH / fullH)
      k = Math.max(0.6, k)
      return [Math.ceil(fullW * k), Math.ceil(fullH * k)]
    },
    build(w, h) {
      const k = Math.max(0.3, Math.min(w / Math.max(1, fullW), h / Math.max(1, fullH)))
      const scale = em * k
      const contentW = layout.width * scale
      const x = style.align === 'center' ? (w - contentW) / 2 : style.align === 'end' ? w - contentW : 0
      const y = (MATH_PAD + layout.ascent) * scale
      const glyphs: Glyph[] = layout.glyphs.map(g => ({
        ch: g.ch,
        x: g.box[0] * scale,
        w: g.box[2] * scale,
        v: [g.box[1] * scale, g.box[3] * scale] as const,
        ...(g.d === undefined ? {} : { d: scalePath(g.d, scale) }),
        ...(g.part === undefined ? {} : { part: g.part }),
        ...(g.color === undefined ? {} : { color: g.color }),
        ...(g.alpha === undefined ? {} : { alpha: g.alpha }),
        ...(g.text === undefined ? {} : { text: mathText(g.text, scale) }),
      }))
      const run: GlyphRun = { font: 'math', size: scale, x, y, glyphs, color: style.color }
      const parts: Record<string, Rect> = {}
      for (const name of new Set(layout.glyphs.map(g => g.part).filter((p): p is string => p !== undefined))) {
        const r = runBounds([run], g => g.part === name)
        if (r !== null) parts[name] = [r[0] - 4, r[1] - 4, r[2] + 8, r[3] + 8]
      }
      const warnings = k < 0.6 - 1e-6 ? [`formula scaled to ${Math.round(k * 100)}%`] : []
      return { inks: [{ t: 'glyphs', run, ms: glyphs.length * 90 }], parts, text: tex, minSize: scale, revealMs: glyphs.length * 90, warnings }
    },
  }
}

// ---------------------------------------------------------------- list

export function listSizer(items: readonly string[], ordered: boolean, style: TextStyle, math: MathProvider): Sizer {
  const em = style.size
  const bullets = items.map((_, i) => ordered ? `${i + 1}.` : '•')
  const indent = Math.max(...bullets.map(b => b.split('').reduce((s, ch) => s + advance(ch, style.font) * em, 0))) + 0.45 * em
  const gap = 0.2 * em
  const lay = (maxW: number) => {
    let y = 0
    let width = 0
    let ms = 0
    let text = ''
    const runs: GlyphRun[] = []
    const parts: Record<string, Rect> = {}
    items.forEach((item, i) => {
      const ts = typeset(item, { font: style.font, size: em, maxWidth: Math.max(em * 2, maxW - indent), align: 'start', color: style.color, math, part: String(i + 1), ...legacy(style) })
      const bulletGlyphs: Glyph[] = []
      let bx = 0
      for (const ch of bullets[i]!) { const w = advance(ch, style.font) * em; bulletGlyphs.push({ ch, x: bx, w, part: String(i + 1) }); bx += w }
      runs.push({ font: style.font, size: em, x: 0, y: y + BASELINE * em, glyphs: bulletGlyphs, color: ordered ? style.color : 'yellow' })
      text += `${i === 0 ? '' : '\n'}${bullets[i]} `
      for (const run of offsetRuns(ts.runs, indent, y)) runs.push(rebase(run, text.length))
      text += ts.plain
      parts[String(i + 1)] = [-6, y - 4, indent + ts.width + 12, ts.height + 8]
      width = Math.max(width, indent + ts.width)
      ms += ts.writeMs + 120
      y += ts.height + gap
    })
    return { runs, parts, width, height: y - gap, ms, text }
  }
  return {
    natural(maxW) { const l = lay(maxW); return [Math.ceil(l.width + 1), Math.ceil(l.height)] },
    build(w) {
      const l = lay(w + 0.5)
      return { inks: glyphInks(l.runs), parts: l.parts, text: l.text, minSize: em, revealMs: l.ms }
    },
  }
}

// ---------------------------------------------------------------- code

const KEYWORDS = new Set(('break case catch class const continue def do else elif enum export extends false final finally for from func function '
  + 'go if import in interface is lambda let match new nil none null of package pass private public raise return self static struct '
  + 'super switch this throw true try type var void while with yield async await fn impl mut pub use int float double char bool string '
  + 'and or not print True False None').split(' '))

function tokenColors(line: string, lang: string): ColorToken[] {
  const colors: ColorToken[] = new Array<ColorToken>(line.length).fill('chalk')
  const commentStart = lang === 'python' || lang === 'py' || lang === 'sh' || lang === 'bash' || lang === 'ruby' ? '#' : '//'
  const re = /("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`[^`]*`?)|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)/gu
  let commentAt = -1
  for (let m = re.exec(line); m !== null; m = re.exec(line)) {
    const before = line.slice(0, m.index)
    const c = before.indexOf(commentStart)
    if (c >= 0) { commentAt = c; break }
    const color: ColorToken | null = m[1] !== undefined ? 'green' : m[2] !== undefined ? 'orange' : KEYWORDS.has(m[3] ?? '') ? 'blue' : null
    if (color !== null) for (let k = m.index; k < m.index + m[0].length; k += 1) colors[k] = color
  }
  if (commentAt < 0) commentAt = line.indexOf(commentStart)
  if (commentAt >= 0 && !/["'`]/u.test(line.slice(0, commentAt))) for (let k = commentAt; k < line.length; k += 1) colors[k] = 'dim'
  return colors
}

export function codeSizer(code: string, lang: string, style: TextStyle): Sizer & { readonly lineCount: number } {
  const lines = code.replace(/\r/gu, '').replace(/\t/gu, '  ').split('\n')
  while (lines.length > 1 && lines[lines.length - 1]!.trim() === '') lines.pop()
  const digits = String(lines.length).length
  const lay = (size: number) => {
    const cell = advance('a', 'mono') * size
    const gutter = (digits + 1.2) * cell
    const lineH = LINE_HEIGHT * size
    const width = gutter + Math.max(...lines.map(l => [...l].reduce((s, ch) => s + advance(ch, 'mono') * size, 0)))
    return { cell, gutter, lineH, width, height: lines.length * lineH }
  }
  let size = style.size
  return {
    lineCount: lines.length,
    natural(maxW) {
      size = style.size
      while (lay(size).width > maxW && size > LIMITS.minFontSize) size = Math.max(LIMITS.minFontSize, size - 1)
      const l = lay(size)
      return [Math.ceil(l.width + 1), Math.ceil(l.height)]
    },
    build() {
      const l = lay(size)
      const inks: Ink[] = []
      const parts: Record<string, Rect> = {}
      let ms = 0
      let offset = 0
      lines.forEach((line, i) => {
        const y = i * l.lineH + BASELINE * size
        const numberGlyphs: Glyph[] = []
        const label = String(i + 1).padStart(digits, ' ')
        let nx = 0
        for (const ch of label) { numberGlyphs.push({ ch, x: nx, w: l.cell }); nx += l.cell }
        const colors = tokenColors(line, lang.toLowerCase())
        const glyphs: Glyph[] = []
        let x = 0
        let k = 0
        for (const ch of line) {
          const w = advance(ch, 'mono') * size
          glyphs.push({ ch, x, w, o: offset + k, color: colors[k] ?? 'chalk', part: `L${i + 1}` })
          x += w
          k += ch.length
        }
        const lineMs = Math.min(900, glyphs.reduce((s, g) => s + (g.ch.trim() === '' ? 0 : 22), 0) + 60)
        inks.push({ t: 'glyphs', run: { font: 'mono', size, x: 0, y, glyphs: numberGlyphs, color: 'dim' }, ms: 40 })
        inks.push({ t: 'glyphs', run: { font: 'mono', size, x: l.gutter, y, glyphs, color: 'chalk' }, ms: lineMs })
        ms += lineMs + 40
        offset += line.length + 1
        parts[`L${i + 1}`] = [l.gutter - 8, i * l.lineH, Math.max(l.cell * 4, x + 16), l.lineH]
      })
      return { inks, parts, text: lines.join('\n'), minSize: size, revealMs: ms }
    },
  }
}

// ---------------------------------------------------------------- table

export function tableSizer(rows: readonly (readonly string[])[], header: boolean, style: TextStyle, math: MathProvider): Sizer {
  const em = style.size
  const cols = Math.max(...rows.map(r => r.length))
  const padX = 0.45 * em
  const padY = 0.2 * em
  const lay = (maxW: number) => {
    const natural = Array.from({ length: cols }, (_, c) => Math.max(em, ...rows.map((r, i) => {
      const cell = r[c] ?? ''
      if (cell === '') return 0
      return typeset(cell, { font: style.font, size: em, maxWidth: Infinity, align: 'start', color: style.color, math, bold: header && i === 0, ...legacy(style) }).width
    })))
    const available = Math.max(cols * 2 * em, maxW - cols * 2 * padX)
    let widths = natural.slice()
    const total = widths.reduce((s, w) => s + w, 0)
    if (total > available) {
      // Share each reduction across all equally wide columns, stopping at the next distinct width.
      const floor = 2 * em
      let excess = total - available
      for (let guard = 0; guard < cols && excess > 0.01; guard += 1) {
        const max = Math.max(...widths)
        if (max <= floor) break
        const tied = widths.filter(w => w === max).length
        const next = Math.max(floor, ...widths.filter(w => w < max), max - excess / tied)
        excess -= (max - next) * tied
        widths = widths.map(w => Math.min(w, next))
      }
    }
    const cells = rows.map((r, i) => Array.from({ length: cols }, (_, c) => typeset(r[c] ?? '', { font: style.font, size: em, maxWidth: widths[c]!, align: 'start', color: style.color, math, bold: header && i === 0, part: `r${i + 1}c${c + 1}`, ...legacy(style) })))
    const heights = cells.map(row => Math.max(LINE_HEIGHT * em, ...row.map(t => t.height)) + 2 * padY)
    const colW = widths.map(w => w + 2 * padX)
    return { cells, heights, colW, width: colW.reduce((s, w) => s + w, 0), height: heights.reduce((s, h) => s + h, 0) }
  }
  return {
    natural(maxW) {
      const l = lay(maxW)
      if (l.width > maxW + 1) throw new Error('table columns cannot fit this width; use fewer columns or a wider region')
      return [Math.ceil(Math.min(maxW, l.width + 1)), Math.ceil(l.height + 1)]
    },
    build(w) {
      const l = lay(w + 0.5)
      const inks: Ink[] = []
      const parts: Record<string, Rect> = {}
      const xs = [0]
      for (const cw of l.colW) xs.push(xs[xs.length - 1]! + cw)
      const ys = [0]
      for (const rh of l.heights) ys.push(ys[ys.length - 1]! + rh)
      const width = xs[xs.length - 1]!
      const height = ys[ys.length - 1]!
      const line = (points: [number, number][], widthPx: number, color: InkColor): Ink => {
        const d = pathToD(polylineSegs(points))
        let len = 0
        for (let i = 1; i < points.length; i += 1) len += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])
        return { t: 'stroke', d, length: len, width: widthPx, color, ms: 0.25 * len }
      }
      inks.push(line([[0, 0], [width, 0], [width, height], [0, height], [0, 0]], 3, 'chalk'))
      for (let r = 1; r < ys.length - 1; r += 1) inks.push(line([[0, ys[r]!], [width, ys[r]!]], header && r === 1 ? 4 : 2, header && r === 1 ? 'chalk' : 'dim'))
      for (let c = 1; c < xs.length - 1; c += 1) inks.push(line([[xs[c]!, 0], [xs[c]!, height]], 2, 'dim'))
      let ms = 0
      let text = ''
      l.cells.forEach((row, r) => {
        row.forEach((cell, c) => {
          text += c > 0 ? ' | ' : r > 0 ? '\n' : ''
          for (const run of offsetRuns(cell.runs, xs[c]! + padX, ys[r]! + padY + (l.heights[r]! - 2 * padY - cell.height) / 2)) {
            inks.push({ t: 'glyphs', run: rebase(header && r === 0 ? { ...run, color: 'yellow' } : run, text.length), ms: run.glyphs.reduce((s, g) => s + writeMs(g.ch), 0) * 0.6 })
          }
          text += cell.plain
          ms += cell.writeMs * 0.6
          parts[`r${r + 1}c${c + 1}`] = [xs[c]!, ys[r]!, l.colW[c]!, l.heights[r]!]
        })
        parts[`r${r + 1}`] = [0, ys[r]!, width, l.heights[r]!]
      })
      for (let c = 0; c < cols; c += 1) parts[`c${c + 1}`] = [xs[c]!, 0, l.colW[c]!, height]
      const lineMs = inks.filter(i => i.t === 'stroke').reduce((s, i) => s + i.ms, 0)
      return { inks, parts, text, minSize: em, revealMs: lineMs + ms }
    },
  }
}
