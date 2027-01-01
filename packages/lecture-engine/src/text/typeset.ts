/**
 * Rich board text: `**bold**`, `$inline TeX$` and line breaks, wrapped greedily with simple CJK line-breaking rules
 * (no closing punctuation at a line start, no opening punctuation at a line end). Output is glyph runs in
 * element-local coordinates; widths come from the deterministic metrics.
 */
import type { Align, FontToken } from '../protocol/types.ts'
import type { Glyph, GlyphRun, InkColor } from '../engine/model.ts'
import type { MathGlyph, MathLayout, MathProvider } from '../math/provider.ts'
import { BASELINE, LINE_HEIGHT, advance, boldAdvance, charClass, writeMs } from './metrics.ts'
import { fmt } from '../util/path.ts'

export type RichSegment =
  | { readonly t: 'text'; readonly s: string; readonly bold: boolean; readonly o: number }
  | { readonly t: 'math'; readonly tex: string; readonly o: number }

const blank = (ch: string | undefined): boolean => ch === undefined || /\s/u.test(ch)
/** Length of the run of asterisks that starts at `at`. */
const stars = (source: string, at: number): number => { let n = 0; while (source[at + n] === '*') n += 1; return n }

/**
 * Whether a run of asterisks opens bold text: a word follows, and a run at least as long closes it later. Asterisks
 * behind a number are significance marks (`.08*** and .31***`), so a pair with a digit before both ends opens nothing.
 */
function opensBold(source: string, at: number, count: number): boolean {
  if (count > 3 || blank(source[at + count])) return false
  for (let i = source.indexOf('**', at + count); i >= 0;) {
    const n = stars(source, i)
    if (n >= count && !blank(source[i - 1])) return !(/\d/u.test(source[at - 1] ?? '') && /\d/u.test(source[i - 1]!))
    i = source.indexOf('**', i + n)
  }
  return false
}

/** Parse rich text into lines of segments. Offsets index the plain text (markup removed, TeX kept). */
export function parseRich(source: string): { readonly lines: readonly (readonly RichSegment[])[]; readonly plain: string } {
  const lines: RichSegment[][] = [[]]
  let plain = ''
  /** Asterisks that opened the bold text; 0 outside it. */
  let bold = 0
  let i = 0
  let buffer = ''
  let bufferStart = 0
  const flush = () => {
    if (buffer !== '') lines[lines.length - 1]!.push({ t: 'text', s: buffer, bold: bold > 0, o: bufferStart })
    buffer = ''
  }
  const add = (ch: string) => {
    if (buffer === '') bufferStart = plain.length
    buffer += ch
    plain += ch
  }
  while (i < source.length) {
    const ch = source[i]!
    if (ch === '\\' && (source[i + 1] === '$' || source[i + 1] === '*')) { add(source[i + 1]!); i += 2; continue }
    if (ch === '\r') { i += 1; continue }
    if (ch === '\n') { flush(); lines.push([]); plain += '\n'; i += 1; continue }
    if (ch === '*' && source[i + 1] === '*') {
      const count = stars(source, i)
      const closes = bold > 0 && count >= bold && !blank(source[i - 1])
      const opens = bold === 0 && opensBold(source, i, count)
      for (let k = closes ? bold : opens ? count : 0; k < count; k += 1) add('*')
      if (closes || opens) { flush(); bold = closes ? 0 : count }
      i += count
      continue
    }
    if (ch === '$') {
      // `$$…$$` inside text is the same formula in a line.
      const mark = source[i + 1] === '$' ? '$$' : '$'
      const end = source.indexOf(mark, i + mark.length)
      if (end > i + mark.length) {
        flush()
        const tex = source.slice(i + mark.length, end)
        lines[lines.length - 1]!.push({ t: 'math', tex, o: plain.length })
        plain += tex
        i = end + mark.length
        continue
      }
    }
    add(ch)
    i += 1
  }
  flush()
  return { lines, plain }
}

const NO_START = new Set([...'，。、；：！？）」』】》〉”’,.;:!?)]}%…—·'])
const NO_END = new Set([...'（「『【《〈“‘([{'])

interface Atom {
  readonly kind: 'chars' | 'space' | 'math'
  readonly width: number
  readonly chars?: readonly { readonly ch: string; readonly w: number; readonly o: number }[]
  readonly bold: boolean
  readonly math?: MathLayout
  readonly o: number
  readonly tex?: string
}

export interface TypesetOptions {
  readonly font: FontToken
  /** Font size in board units. */
  readonly size: number
  /** Wrap width in board units; Infinity disables wrapping. */
  readonly maxWidth: number
  readonly align: Align
  readonly color: InkColor
  readonly math: MathProvider
  readonly bold?: boolean
  /** Bold advances of engines before 0.5 (3 % wider), for calls they pinned. */
  readonly legacyBold?: boolean
  /**
   * Lines never break after opening or before closing punctuation, also beside a Latin word, a number or text of
   * another weight, and symbols take their measured advances (scenes from engine 0.8, see Era.typography).
   */
  readonly strict?: boolean
  /** Part name attached to every glyph (list items, table cells, code lines). */
  readonly part?: string
}

export interface TypesetResult {
  readonly runs: readonly GlyphRun[]
  readonly width: number
  readonly height: number
  /** Write-on time at normal speed, ms (CJK 120, other 45, math glyph 90). */
  readonly writeMs: number
  readonly lines: number
  /** Longest unbreakable atom exceeded the wrap width. */
  readonly overflow: boolean
  readonly plain: string
}

function atomsOf(segments: readonly RichSegment[], opts: TypesetOptions): Atom[] {
  const atoms: Atom[] = []
  const em = opts.size
  for (const seg of segments) {
    if (seg.t === 'math') {
      const layout = opts.math.layout(opts.strict === true ? tidyTex(seg.tex) : seg.tex, false)
      atoms.push({ kind: 'math', width: layout.width * em, bold: false, math: layout, o: seg.o, tex: seg.tex })
      continue
    }
    const bold = seg.bold || opts.bold === true
    const strict = opts.strict === true
    let word: { ch: string; w: number; o: number }[] = []
    let offset = seg.o
    const flushWord = () => {
      if (word.length > 0) atoms.push({ kind: 'chars', width: word.reduce((s, c) => s + c.w, 0), chars: word, bold, o: word[0]!.o })
      word = []
    }
    for (const ch of seg.s) {
      const cls = charClass(ch)
      const w = (!bold ? advance(ch, opts.font, strict) : opts.legacyBold === true ? advance(ch, opts.font) * (opts.font === 'mono' ? 1 : 1.03) : boldAdvance(ch, opts.font, strict)) * em
      // Punctuation joins the atom before it only in its own weight; across a change of weight the line keeps them
      // together instead (see glued).
      const joins = atoms.length > 0 && atoms[atoms.length - 1]!.kind === 'chars' && (!strict || atoms[atoms.length - 1]!.bold === bold)
      if (cls === 'space') {
        flushWord()
        atoms.push({ kind: 'space', width: w, bold, o: offset })
      } else if (cls === 'cjk') {
        // A CJK character is its own atom; closing punctuation sticks to the previous atom.
        if (NO_START.has(ch) && word.length === 0 && joins) {
          const prev = atoms.pop()!
          atoms.push({ ...prev, width: prev.width + w, chars: [...prev.chars!, { ch, w, o: offset }] })
        } else {
          flushWord()
          word = [{ ch, w, o: offset }]
          if (!NO_END.has(ch)) flushWord()
        }
      } else if (NO_START.has(ch) && word.length === 0 && joins) {
        const prev = atoms.pop()!
        atoms.push({ ...prev, width: prev.width + w, chars: [...prev.chars!, { ch, w, o: offset }] })
      } else {
        word.push({ ch, w, o: offset })
      }
      offset += ch.length
    }
    flushWord()
  }
  return atoms
}

/**
 * TeX as MathJax reads it: the text argument of `\colorbox` and `\fcolorbox` is text already, so a `\text{…}` in it
 * would be written out literally (scenes from engine 0.8).
 */
export function tidyTex(tex: string): string {
  return tex.replace(/\\(colorbox\{[^{}]*\}|fcolorbox\{[^{}]*\}\{[^{}]*\})\{\\text\{([^{}]*)\}\}/gu, (_all, box: string, text: string) => `\\${box}{${text}}`)
}

/** Split an atom that is wider than the line into character chunks. */
function splitAtom(atom: Atom, maxWidth: number): Atom[] {
  if (atom.kind !== 'chars' || atom.chars === undefined || atom.chars.length < 2) return [atom]
  const out: Atom[] = []
  let chunk: { ch: string; w: number; o: number }[] = []
  let width = 0
  for (const c of atom.chars) {
    if (chunk.length > 0 && width + c.w > maxWidth) {
      out.push({ ...atom, chars: chunk, width, o: chunk[0]!.o })
      chunk = []
      width = 0
    }
    chunk.push(c)
    width += c.w
  }
  if (chunk.length > 0) out.push({ ...atom, chars: chunk, width, o: chunk[0]!.o })
  return out
}

/**
 * Whether a line may not break between `a` and `b`: a formula and the punctuation touching it stay together; with
 * `strict` (see TypesetOptions) also any closing punctuation and what stands before it, and any opening punctuation
 * and what follows, so 「；」 never starts a line after a number nor 「（」 ends one.
 */
function glued(a: Atom, b: Atom, strict: boolean): boolean {
  if (a.kind === 'math' && b.kind === 'chars') return NO_START.has(b.chars![0]!.ch)
  if (a.kind === 'chars' && b.kind === 'math') return NO_END.has(a.chars!.at(-1)!.ch)
  if (strict && a.kind === 'chars' && b.kind === 'chars') return NO_START.has(b.chars![0]!.ch) || NO_END.has(a.chars!.at(-1)!.ch)
  return false
}

/**
 * Whether the line may not break between atoms `i - 1` and `i`: see glued; with `strict` also across spaces next to
 * the punctuation, so 「（ hello ）」 neither ends a line with its bracket nor starts one with the other.
 */
function gluedAt(atoms: readonly Atom[], i: number, strict: boolean): boolean {
  if (glued(atoms[i - 1]!, atoms[i]!, strict)) return true
  if (!strict || (atoms[i - 1]!.kind !== 'space' && atoms[i]!.kind !== 'space')) return false
  let l = i - 1
  while (l >= 0 && atoms[l]!.kind === 'space') l -= 1
  let r = i
  while (r < atoms.length && atoms[r]!.kind === 'space') r += 1
  const left = atoms[l]
  const right = atoms[r]
  return (left?.kind === 'chars' && NO_END.has(left.chars!.at(-1)!.ch)) || (right?.kind === 'chars' && NO_START.has(right.chars![0]!.ch))
}

/** Lay out rich text. @throws for invalid inline TeX (the message starts with "TeX:"). */
export function typeset(source: string, opts: TypesetOptions): TypesetResult {
  const { lines: richLines, plain } = parseRich(source)
  const em = opts.size
  const lineGap = LINE_HEIGHT * em
  const runs: GlyphRun[] = []
  let y = 0
  let maxW = 0
  let ms = 0
  let lineCount = 0
  let overflow = false
  const laid: { atoms: Atom[]; width: number }[] = []
  for (const segments of richLines) {
    const atoms = atomsOf(segments, opts).flatMap(a => a.width > opts.maxWidth ? splitAtom(a, opts.maxWidth) : [a])
    const groups: Atom[][] = []
    atoms.forEach((atom, i) => { if (i > 0 && gluedAt(atoms, i, opts.strict === true)) groups.at(-1)!.push(atom); else groups.push([atom]) })
    // A group wider than a line breaks inside after all, as its atoms did alone.
    for (let g = groups.length - 1; g >= 0; g--) {
      if (groups[g]!.length > 1 && groups[g]!.reduce((sum, atom) => sum + atom.width, 0) > opts.maxWidth + 0.01) groups.splice(g, 1, ...groups[g]!.map(atom => [atom]))
    }
    let line: Atom[] = []
    let width = 0
    const push = () => {
      while (line.length > 0 && line[line.length - 1]!.kind === 'space') { width -= line[line.length - 1]!.width; line.pop() }
      laid.push({ atoms: line, width })
      line = []
      width = 0
    }
    for (const group of groups) {
      const first = group[0]!, total = group.reduce((sum, atom) => sum + atom.width, 0)
      if (first.kind === 'space' && line.length === 0) continue
      if (line.length > 0 && width + total > opts.maxWidth + 0.01 && first.kind !== 'space') push()
      if (total > opts.maxWidth + 0.01) overflow = true
      for (const atom of group) { line.push(atom); width += atom.width }
    }
    push()
  }
  for (const { atoms, width } of laid) {
    let ascent = BASELINE * em
    let descent = (LINE_HEIGHT - BASELINE) * em
    for (const a of atoms) {
      if (a.math !== undefined) {
        ascent = Math.max(ascent, a.math.ascent * em + 0.12 * em)
        descent = Math.max(descent, a.math.descent * em + 0.12 * em)
      }
    }
    const baseline = y + ascent
    const shift = opts.align === 'center' ? 'center' : opts.align === 'end' ? 'end' : 'start'
    lineCount += 1
    maxW = Math.max(maxW, width)
    let x = 0
    let current: { glyphs: Glyph[]; bold: boolean; x: number } | null = null
    const lineRuns: GlyphRun[] = []
    const closeText = () => {
      if (current !== null && current.glyphs.length > 0) {
        lineRuns.push({ font: opts.font, size: em, x: current.x, y: baseline, glyphs: current.glyphs, color: opts.color, ...(current.bold ? { bold: true } : {}) })
      }
      current = null
    }
    for (const atom of atoms) {
      if (atom.kind === 'math' && atom.math !== undefined) {
        closeText()
        const glyphs: Glyph[] = atom.math.glyphs.map(g => {
          const base = {
            ch: g.ch,
            x: g.box[0] * em,
            w: g.box[2] * em,
            v: [g.box[1] * em, g.box[3] * em] as const,
            o: atom.o,
            ...(g.part === undefined ? {} : { part: g.part }),
            ...(g.color === undefined ? {} : { color: g.color }),
            ...(g.alpha === undefined ? {} : { alpha: g.alpha }),
            ...(g.text === undefined ? {} : { text: mathText(g.text, em) }),
          }
          return g.d === undefined ? base : { ...base, d: scalePath(g.d, em) }
        })
        lineRuns.push({ font: 'math', size: em, x, y: baseline, glyphs, color: opts.color })
        ms += glyphs.length * 90
        x += atom.width
        continue
      }
      if (atom.kind === 'space') {
        if (current !== null) (current as { glyphs: Glyph[] }).glyphs.push({ ch: ' ', x: x - (current as { x: number }).x, w: atom.width, o: atom.o })
        x += atom.width
        continue
      }
      if (current === null || (current as { bold: boolean }).bold !== atom.bold) { closeText(); current = { glyphs: [], bold: atom.bold, x } }
      const run = current as { glyphs: Glyph[]; bold: boolean; x: number }
      for (const c of atom.chars ?? []) {
        run.glyphs.push({ ch: c.ch, x: x - run.x, w: c.w, o: c.o, ...(opts.part === undefined ? {} : { part: opts.part }) })
        ms += writeMs(c.ch)
        x += c.w
      }
    }
    closeText()
    for (const run of lineRuns) runs.push(shiftRun(run, shift === 'start' ? 0 : 0))
    // Alignment is applied once the final box width is known (see alignRuns).
    y += Math.max(lineGap, ascent + descent)
  }
  return { runs, width: maxW, height: Math.max(y, lineGap), writeMs: ms, lines: lineCount, overflow, plain }
}

function shiftRun(run: GlyphRun, dx: number): GlyphRun {
  return dx === 0 ? run : { ...run, x: run.x + dx }
}

/** Re-align typeset runs inside a box of width `boxWidth` (lines are grouped by baseline). */
export function alignRuns(runs: readonly GlyphRun[], boxWidth: number, align: Align): GlyphRun[] {
  if (align === 'start') return [...runs]
  const byLine = new Map<number, GlyphRun[]>()
  for (const run of runs) {
    const list = byLine.get(run.y) ?? []
    list.push(run)
    byLine.set(run.y, list)
  }
  const out: GlyphRun[] = []
  for (const list of byLine.values()) {
    const last = list[list.length - 1]!
    const lastGlyph = last.glyphs[last.glyphs.length - 1]
    const lineWidth = last.x + (lastGlyph === undefined ? 0 : lastGlyph.x + lastGlyph.w)
    const dx = align === 'center' ? (boxWidth - lineWidth) / 2 : boxWidth - lineWidth
    for (const run of list) out.push(shiftRun(run, dx))
  }
  return out
}

/** Translate all runs (used when an element's content is offset inside its box). */
export function offsetRuns(runs: readonly GlyphRun[], dx: number, dy: number): GlyphRun[] {
  return runs.map(run => ({ ...run, x: run.x + dx, y: run.y + dy }))
}

/** Scale a path of absolute M/L/C/Q/Z commands by a factor without reparsing curves. */
export function scalePath(d: string, factor: number): string {
  return d.replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu, n => fmt(Number(n) * factor, 2))
}

/** A formula's text item as a glyph's text at a scale: face, font size and baseline offset for the renderers. */
export function mathText(text: NonNullable<MathGlyph['text']>, factor: number): NonNullable<Glyph['text']> {
  return { font: text.font, size: text.size * factor, dy: text.y * factor, ...(text.bold === true ? { bold: true as const } : {}) }
}
