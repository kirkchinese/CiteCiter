/** Style tokens: font sizes, stroke widths and per-kind defaults. Colors resolve per theme in the renderers. */
import type { ColorToken, SizeToken, StrokeToken } from '../protocol/types.ts'

export const FONT_SIZES: Readonly<Record<SizeToken, number>> = { xs: 24, s: 30, m: 38, l: 50, xl: 68 }
export const STROKE_WIDTHS: Readonly<Record<StrokeToken, number>> = { thin: 3, normal: 5, bold: 8 }

export function fontSize(size: SizeToken | number | undefined, fallback: SizeToken | number): number {
  const value = size ?? fallback
  return typeof value === 'number' ? value : FONT_SIZES[value]
}

export function strokeWidth(stroke: StrokeToken | undefined, fallback: StrokeToken = 'normal'): number {
  return STROKE_WIDTHS[stroke ?? fallback]
}

/** Colors for a chalkboard (dark) and a whiteboard (light) theme. */
export interface Theme {
  readonly id: 'chalk' | 'white'
  readonly background: string
  readonly ink: Readonly<Record<ColorToken, string>>
  /** Chalk grain strength 0–1 (0 = clean marker look). */
  readonly grain: number
  readonly pointer: string
  readonly dimAlpha: number
}

export const CHALK_THEME: Theme = {
  id: 'chalk',
  background: '#1d2b27',
  ink: { chalk: '#f2ead8', yellow: '#f3d58a', pink: '#f2a7bd', blue: '#9cc8f2', green: '#a9d99d', orange: '#f5b37c', red: '#f08a7e', dim: '#9aa79f' },
  grain: 0.55,
  pointer: '#f2ead8',
  dimAlpha: 0.28,
}

export const WHITE_THEME: Theme = {
  id: 'white',
  background: '#fbfaf6',
  ink: { chalk: '#1f2430', yellow: '#b7791f', pink: '#c2336b', blue: '#1d5fbf', green: '#23803a', orange: '#c4561c', red: '#c62828', dim: '#8a8f98' },
  grain: 0,
  pointer: '#1f2430',
  dimAlpha: 0.22,
}

export const THEMES = { chalk: CHALK_THEME, white: WHITE_THEME } as const

/** CSS color of an ink color in a theme (legacy hex colors pass through). */
export function inkCss(theme: Theme, color: string): string {
  return color.startsWith('#') ? color : (theme.ink[color as ColorToken] ?? theme.ink.chalk)
}
