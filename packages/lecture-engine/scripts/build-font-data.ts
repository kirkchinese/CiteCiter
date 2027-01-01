/**
 * Generate the deterministic font tables and the embedded handwriting font.
 * Reads WOFF 1.0 files from the Fontsource dev dependencies, extracts advance widths for every mapped
 * code point and writes `src/text/font-tables.ts` and `src/render-canvas/font-data.ts`.
 * Run: node scripts/build-font-data.ts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fontsource = join(root, 'node_modules', '@fontsource')

interface FontTables {
  readonly unitsPerEm: number
  readonly ascender: number
  readonly descender: number
  readonly advances: Map<number, number>
}

function readWoff(path: string): FontTables {
  const data = readFileSync(path)
  if (data.toString('latin1', 0, 4) !== 'wOFF') throw new Error(`${path} is not WOFF 1.0`)
  const numTables = data.readUInt16BE(12)
  const tables = new Map<string, Buffer>()
  for (let i = 0; i < numTables; i += 1) {
    const at = 44 + i * 20
    const tag = data.toString('latin1', at, at + 4)
    const offset = data.readUInt32BE(at + 4)
    const compLength = data.readUInt32BE(at + 8)
    const origLength = data.readUInt32BE(at + 12)
    const raw = data.subarray(offset, offset + compLength)
    tables.set(tag, compLength < origLength ? inflateSync(raw) : Buffer.from(raw))
  }
  const table = (tag: string): Buffer => {
    const value = tables.get(tag)
    if (value === undefined) throw new Error(`${path} lacks ${tag}`)
    return value
  }
  const head = table('head')
  const hhea = table('hhea')
  const hmtx = table('hmtx')
  const cmap = table('cmap')
  const unitsPerEm = head.readUInt16BE(18)
  const ascender = hhea.readInt16BE(4)
  const descender = hhea.readInt16BE(6)
  const numberOfHMetrics = hhea.readUInt16BE(34)
  const advanceOf = (glyph: number): number => hmtx.readUInt16BE(Math.min(glyph, numberOfHMetrics - 1) * 4)
  const advances = new Map<number, number>()
  const subtables = cmap.readUInt16BE(2)
  let best: { offset: number, format: number } | null = null
  for (let i = 0; i < subtables; i += 1) {
    const platform = cmap.readUInt16BE(4 + i * 8)
    const encoding = cmap.readUInt16BE(6 + i * 8)
    const offset = cmap.readUInt32BE(8 + i * 8)
    const format = cmap.readUInt16BE(offset)
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10))
    if (!unicode) continue
    if (best === null || format === 12) best = { offset, format }
  }
  if (best === null) throw new Error(`${path} has no Unicode cmap`)
  if (best.format === 4) {
    const o = best.offset
    const segX2 = cmap.readUInt16BE(o + 6)
    const ends = o + 14
    const starts = ends + segX2 + 2
    const deltas = starts + segX2
    const rangeOffsets = deltas + segX2
    for (let s = 0; s < segX2 / 2; s += 1) {
      const end = cmap.readUInt16BE(ends + s * 2)
      const start = cmap.readUInt16BE(starts + s * 2)
      const delta = cmap.readInt16BE(deltas + s * 2)
      const rangeOffset = cmap.readUInt16BE(rangeOffsets + s * 2)
      for (let cp = start; cp <= end && cp !== 0xffff; cp += 1) {
        let glyph: number
        if (rangeOffset === 0) glyph = (cp + delta) & 0xffff
        else {
          const at = rangeOffsets + s * 2 + rangeOffset + (cp - start) * 2
          glyph = cmap.readUInt16BE(at)
          if (glyph !== 0) glyph = (glyph + delta) & 0xffff
        }
        if (glyph !== 0) advances.set(cp, advanceOf(glyph))
      }
    }
  } else if (best.format === 12) {
    const o = best.offset
    const groups = cmap.readUInt32BE(o + 12)
    for (let g = 0; g < groups; g += 1) {
      const start = cmap.readUInt32BE(o + 16 + g * 12)
      const end = cmap.readUInt32BE(o + 20 + g * 12)
      const glyph = cmap.readUInt32BE(o + 24 + g * 12)
      for (let cp = start; cp <= end; cp += 1) advances.set(cp, advanceOf(glyph + cp - start))
    }
  } else throw new Error(`${path}: cmap format ${best.format} unsupported`)
  return { unitsPerEm, ascender, descender, advances }
}

/** Encode advances in thousandths of an em as a run-length list: [firstCodePoint, count, w1, w2, ...]. */
function encode(font: FontTables): number[] {
  const scale = 1000 / font.unitsPerEm
  const points = [...font.advances.keys()].filter(cp => cp >= 0x20 && cp <= 0x2fff).sort((a, b) => a - b)
  const out: number[] = []
  let i = 0
  while (i < points.length) {
    let j = i
    while (j + 1 < points.length && points[j + 1] === points[j]! + 1) j += 1
    out.push(points[i]!, j - i + 1)
    for (let k = i; k <= j; k += 1) out.push(Math.round(font.advances.get(points[k]!)! * scale))
    i = j + 1
  }
  return out
}

function chunk(values: readonly number[]): string {
  const lines: string[] = []
  for (let i = 0; i < values.length; i += 24) lines.push('  ' + values.slice(i, i + 24).join(', ') + ',')
  return lines.join('\n')
}

const handPath = join(fontsource, 'patrick-hand', 'files', 'patrick-hand-latin-400-normal.woff')
const printPath = join(fontsource, 'arimo', 'files', 'arimo-latin-400-normal.woff')
const hand = readWoff(handPath)
const print = readWoff(printPath)
const em = (font: FontTables, v: number) => Math.round(v * 1000 / font.unitsPerEm)

const tables = [
  '/**',
  ' * Generated by scripts/build-font-data.ts. Do not edit.',
  ' * Advance widths in thousandths of an em, run-length encoded as [firstCodePoint, count, ...widths].',
  ' * hand: Patrick Hand (SIL OFL 1.1, latin subset, bundled). print: Arimo, metric-compatible with Arial/Liberation Sans.',
  ' */',
  `export const HAND_ASCENT = ${em(hand, hand.ascender)}`,
  `export const HAND_DESCENT = ${em(hand, -hand.descender)}`,
  'export const HAND_ADVANCES: readonly number[] = [',
  chunk(encode(hand)),
  ']',
  `export const PRINT_ASCENT = ${em(print, print.ascender)}`,
  `export const PRINT_DESCENT = ${em(print, -print.descender)}`,
  'export const PRINT_ADVANCES: readonly number[] = [',
  chunk(encode(print)),
  ']',
  '',
].join('\n')
writeFileSync(join(root, 'src', 'text', 'font-tables.ts'), tables)

const base64 = readFileSync(handPath).toString('base64')
const lines: string[] = []
for (let i = 0; i < base64.length; i += 120) lines.push(`  '${base64.slice(i, i + 120)}',`)
const fontData = [
  '/**',
  ' * Generated by scripts/build-font-data.ts. Do not edit.',
  ' * Patrick Hand, latin subset, WOFF 1.0. Copyright (c) 2010-2012 Patrick Wagesreiter. SIL Open Font License 1.1',
  ' * (full text in assets/fonts/OFL-PatrickHand.txt).',
  ' */',
  'export const HAND_FONT_WOFF_BASE64 = [',
  ...lines,
  "].join('')",
  '',
].join('\n')
writeFileSync(join(root, 'src', 'render-canvas', 'font-data.ts'), fontData)
writeFileSync(join(root, 'assets', 'fonts', 'OFL-PatrickHand.txt'), readFileSync(join(fontsource, 'patrick-hand', 'LICENSE')))
console.log(JSON.stringify({ hand: { upm: hand.unitsPerEm, glyphs: hand.advances.size, ascent: em(hand, hand.ascender), descent: em(hand, -hand.descender) }, print: { upm: print.unitsPerEm, glyphs: print.advances.size }, fontBytes: readFileSync(handPath).length }))
