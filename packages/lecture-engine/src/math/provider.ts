/**
 * Math layout contract. A provider turns TeX into glyph outlines and metrics in em units (origin at the left end of the
 * baseline, y down). The MathJax provider (`@citeciter/lecture-engine/math`) is exact and identical on the Host, in
 * workers and in Node; the text provider here is the dependency-free last resort.
 */
import type { ColorToken } from '../protocol/types.ts'
import { isWide } from '../text/metrics.ts'

/** One drawable item of a formula, in em units. */
export interface MathGlyph {
  /** Character when known (for morph matching and reports). */
  readonly ch: string
  /** Box of the item: x, y (top, y down from the baseline), w, h. */
  readonly box: readonly [number, number, number, number]
  /** Filled outline in em units (absolute within the formula). Absent for text items. */
  readonly d?: string
  /**
   * A character the math font lacks (e.g. CJK in \text{}), written as text in a board face: `x`, `y` is the left end
   * of its baseline and `size` its font size; renderers center it in `box`.
   */
  readonly text?: { readonly value: string; readonly x: number; readonly y: number; readonly size: number; readonly font: 'hand' | 'print'; readonly bold?: true }
  /** `\part{name}{…}` that contains the item. */
  readonly part?: string
  /** `\color{…}` mapped to a palette token. */
  readonly color?: ColorToken
  /** A background (`\colorbox`, `\bbox[color]`): drawn this translucent behind what follows, so chalk reads on it. */
  readonly alpha?: number
}

export interface MathLayout {
  readonly width: number
  readonly ascent: number
  readonly descent: number
  readonly glyphs: readonly MathGlyph[]
}

export interface MathProvider {
  /** Pinned identity, e.g. "mathjax@4.1.3/tex". */
  readonly id: string
  /**
   * Lay out TeX. `\part{name}{…}` marks parts.
   * @throws an Error with a TeX message when the input is invalid.
   */
  layout(tex: string, display: boolean): MathLayout
}

const GREEK: Readonly<Record<string, string>> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ',
  sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Pi: 'Π', times: '×', cdot: '·',
  div: '÷', pm: '±', le: '≤', ge: '≥', ne: '≠', approx: '≈', infty: '∞', to: '→', sqrt: '√', sum: 'Σ', int: '∫',
}

/** Readable text when a formula cannot be drawn, or for a screen reader. */
export function plainMath(tex: string): string {
  return tex.replace(/\\part\{[^}]*\}/gu, '')
    .replace(/\\[dt]?frac\{([^}]*)\}\{([^}]*)\}/gu, '($1)/($2)')
    .replace(/\\([A-Za-z]+)/gu, (_m, name: string) => Object.hasOwn(GREEK, name) ? GREEK[name]! : '')
    .replace(/\\[,;! ]/gu, ' ').replace(/[{}$]/gu, '')
    .replace(/\^2/gu, '²').replace(/\^3/gu, '³')
}

/** Plain-text fallback: approximates TeX with Unicode and lays it out at 0.6 em per character, 1 em for wide ones. */
export const textMathProvider: MathProvider = {
  id: 'text-fallback/1',
  layout(tex: string): MathLayout {
    const text = plainMath(tex)
    const glyphs: MathGlyph[] = []
    let x = 0
    for (const ch of text) {
      if (ch === ' ') { x += 0.3; continue }
      const wide = isWide(ch.codePointAt(0) ?? 0)
      const w = wide ? 1 : 0.6
      glyphs.push({ ch, box: [x, -0.75, w, 1], text: { value: ch, x, y: 0, size: 1, font: wide ? 'hand' : 'print' } })
      x += w
    }
    return { width: x, ascent: 0.8, descent: 0.25, glyphs }
  },
}
