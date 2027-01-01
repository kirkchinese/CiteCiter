/** Map arbitrary CSS colors (from SVG or TeX) to the nearest palette token so every board stays legible. */
import type { ColorToken } from '../protocol/types.ts'

const NAMED: Readonly<Record<string, string>> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff', navy: '#000080',
  yellow: '#ffff00', gold: '#ffd700', orange: '#ffa500', pink: '#ffc0cb', magenta: '#ff00ff', fuchsia: '#ff00ff',
  purple: '#800080', violet: '#ee82ee', cyan: '#00ffff', aqua: '#00ffff', teal: '#008080', brown: '#a52a2a',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', darkgray: '#a9a9a9', lightgray: '#d3d3d3', crimson: '#dc143c',
  maroon: '#800000', olive: '#808000', skyblue: '#87ceeb', steelblue: '#4682b4', royalblue: '#4169e1',
  darkred: '#8b0000', darkgreen: '#006400', darkblue: '#00008b', tomato: '#ff6347', coral: '#ff7f50', salmon: '#fa8072',
}

/** Parse a CSS color to RGB 0–255, or null for none/transparent/unknown. */
export function parseCssColor(value: string): readonly [number, number, number] | null {
  const v = value.trim().toLowerCase()
  if (v === '' || v === 'none' || v === 'transparent' || v === 'currentcolor' || v === 'inherit') return null
  const hex = NAMED[v] ?? v
  let m = /^#([0-9a-f]{3})$/u.exec(hex)
  if (m !== null) {
    const s = m[1]!
    return [parseInt(s[0]! + s[0]!, 16), parseInt(s[1]! + s[1]!, 16), parseInt(s[2]! + s[2]!, 16)]
  }
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/u.exec(hex)
  if (m !== null) {
    const s = m[1]!
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
  }
  m = /^rgba?\(\s*([\d.]+)%?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/u.exec(v)
  if (m !== null) return [Number(m[1]), Number(m[2]), Number(m[3])]
  return null
}

/** Nearest palette token by hue; dark, light and gray colors become chalk or dim. */
export function cssToToken(value: string): ColorToken | null {
  const rgb = parseCssColor(value)
  if (rgb === null) return null
  const [r, g, b] = rgb.map(c => c / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min)
  if (s < 0.2 || max - min < 0.12) return l > 0.35 && l < 0.7 ? 'dim' : 'chalk'
  let h = 0
  if (max === r) h = ((g - b) / (max - min) + 6) % 6
  else if (max === g) h = (b - r) / (max - min) + 2
  else h = (r - g) / (max - min) + 4
  h *= 60
  if (h < 15 || h >= 345) return l > 0.75 ? 'pink' : 'red'
  if (h < 40) return 'orange'
  if (h < 70) return 'yellow'
  if (h < 165) return 'green'
  if (h < 260) return 'blue'
  if (h < 345) return 'pink'
  return 'chalk'
}
