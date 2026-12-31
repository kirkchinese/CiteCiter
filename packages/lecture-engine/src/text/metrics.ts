/**
 * Deterministic text metrics without a browser. CJK ideographs, kana, hangul and full-width forms take 1 em and are
 * rendered centered in their cell; Latin and digits use the advance table of the bundled handwriting font (`hand`) or
 * the Arial-compatible table (`print`); `mono` uses 0.6 em cells; anything else 0.6 em.
 */
import type { FontToken } from '../protocol/types.ts'
import { HAND_ADVANCES, HAND_ASCENT, HAND_DESCENT, PRINT_ADVANCES, PRINT_ASCENT, PRINT_DESCENT } from './font-tables.ts'

/** Line height as a multiple of the font size. */
export const LINE_HEIGHT = 1.35
/** Baseline offset from the line top as a multiple of the font size (glyphs read centered in the line). */
export const BASELINE = 1.0
/** Cell width of `mono` and of unknown characters, in em. */
export const MONO_ADVANCE = 0.6
export const FALLBACK_ADVANCE = 0.6

function decode(table: readonly number[]): Map<number, number> {
  const out = new Map<number, number>()
  let i = 0
  while (i < table.length) {
    const first = table[i]!
    const count = table[i + 1]!
    for (let k = 0; k < count; k += 1) out.set(first + k, table[i + 2 + k]! / 1000)
    i += 2 + count
  }
  return out
}

const HAND = decode(HAND_ADVANCES)
const PRINT = decode(PRINT_ADVANCES)

export const FONT_VERTICAL = {
  hand: { ascent: HAND_ASCENT / 1000, descent: HAND_DESCENT / 1000 },
  print: { ascent: PRINT_ASCENT / 1000, descent: PRINT_DESCENT / 1000 },
  mono: { ascent: 0.8, descent: 0.2 },
} as const

export type CharClass = 'cjk' | 'latin' | 'space' | 'other'

/** True for characters laid out in a full 1 em cell. */
export function isWide(cp: number): boolean {
  return (cp >= 0x1100 && cp <= 0x115f)
    || (cp >= 0x2e80 && cp <= 0x303e)
    || (cp >= 0x3041 && cp <= 0x33ff)
    || (cp >= 0x3400 && cp <= 0x4dbf)
    || (cp >= 0x4e00 && cp <= 0x9fff)
    || (cp >= 0xa960 && cp <= 0xa97f)
    || (cp >= 0xac00 && cp <= 0xd7a3)
    || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xfe30 && cp <= 0xfe4f)
    || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0xffe0 && cp <= 0xffe6)
    || (cp >= 0x20000 && cp <= 0x3fffd)
}

export function charClass(ch: string): CharClass {
  const cp = ch.codePointAt(0) ?? 0
  if (ch === ' ' || ch === '\t' || cp === 0xa0 || cp === 0x3000) return cp === 0x3000 ? 'cjk' : 'space'
  if (isWide(cp)) return 'cjk'
  if (cp < 0x0250 || (cp >= 0x1e00 && cp <= 0x1eff) || (cp >= 0x2000 && cp <= 0x206f)) return 'latin'
  return 'other'
}

/** Advance width in em of one character in a font. */
export function advance(ch: string, font: FontToken): number {
  const cp = ch.codePointAt(0) ?? 0
  if (isWide(cp)) return 1
  if (font === 'mono') return MONO_ADVANCE
  const table = font === 'hand' ? HAND : PRINT
  const value = table.get(cp)
  if (value !== undefined) return value
  if (cp === 0x09) return 4 * (table.get(0x20) ?? 0.25)
  return FALLBACK_ADVANCE
}

/**
 * Bold has no face of its own: the hand face has one weight, and a browser's synthetic bold differs between browsers
 * and closed the counters of digits and the gaps between narrow letters under any outline. A bold narrow glyph (Latin,
 * digits, Greek, symbols) is the plain glyph with a round outline of this many em, and its advance grows as much, so
 * bold keeps the spacing of plain text.
 */
export const BOLD_OUTLINE = 0.04
/** Outline in em of a bold wide (CJK) character, which also takes the bold face and 3 % more advance. */
export const BOLD_WIDE_OUTLINE = 0.012

/** Advance width in em of one character of bold text (see {@link BOLD_OUTLINE}). */
export function boldAdvance(ch: string, font: FontToken): number {
  const plain = advance(ch, font)
  if (font === 'mono') return plain
  const cls = charClass(ch)
  return cls === 'cjk' || cls === 'space' ? plain * 1.03 : plain + BOLD_OUTLINE
}

/** Width in em of a string without wrapping. */
export function measure(text: string, font: FontToken): number {
  let w = 0
  for (const ch of text) w += advance(ch, font)
  return w
}

/** How the board writes one character a math font lacks; sizes and widths in em of the math around it. */
export interface MathTextFace {
  readonly font: 'hand' | 'print'
  readonly size: number
  readonly w: number
}

/**
 * The face of a character a math font lacks, given the size MathJax picks for such text (matched to the math font's
 * x-height). Wide characters (CJK, kana, hangul, full-width forms) are written in the hand face at the full size of
 * the math around them, like the board's prose; anything else keeps the print face at MathJax's size.
 */
export function mathTextFace(ch: string, fallbackSize: number): MathTextFace {
  if (isWide(ch.codePointAt(0) ?? 0)) return { font: 'hand', size: 1, w: advance(ch, 'hand') }
  return { font: 'print', size: fallbackSize, w: advance(ch, 'print') * fallbackSize }
}

/** Write-on time weight of one character in ms at normal speed (timing model v1). */
export function writeMs(ch: string): number {
  const c = charClass(ch)
  if (c === 'space') return 0
  return c === 'cjk' ? 120 : 45
}
