import type { PDFPageProxy, TextContent, TextItem } from 'pdfjs-dist/types/src/display/api.d.ts'
import type { Run } from './model.ts'

// PDF.js 6.3.289 drawOPS. Read the flat outline rather than executing a font or redrawing the page.
// Accept only a single, closed, straight-sided contour. Curves, several contours and odd sizes abstain.
export function printedSign(path: ArrayLike<number>): '−' | '<' | '>' | undefined {
  if ((path.length !== 13 && path.length !== 22) || path[0] !== 0 || path[path.length - 1] !== 4) return
  const xs: number[] = [], ys: number[] = []
  for (let i = 0; i < path.length - 1; i += 3) {
    if (i && path[i] !== 1) return
    xs.push(path[i + 1]!); ys.push(path[i + 2]!)
  }
  const left = Math.min(...xs), low = Math.min(...ys), w = Math.max(...xs) - left, h = Math.max(...ys) - low
  if (!(w >= 0.38 && w <= 1.05 && left >= -0.05 && low + h / 2 >= 0.16 && low + h / 2 <= 0.45)) return
  // Start vertex and winding are arbitrary. A crossed path through the same vertices is not a match.
  function polygon(vertices: number[][], tolerance: number) {
    return xs.some((_, i) => [1, -1].some(step => vertices.every(([x, y], j) => {
      const k = (i + step * j + xs.length) % xs.length
      return Math.abs((xs[k]! - left) / w - x!) < tolerance && Math.abs((ys[k]! - low) / h - y!) < tolerance
    })))
  }
  if (xs.length === 4) {
    if (h > 0.018 && h < 0.13 && w >= h * 6 && polygon([[0, 0], [0, 1], [1, 1], [1, 0]], 0.02)) return '−'
    return
  }
  if (h < 0.35 || h > 0.85 || w < h * 0.8 || w > h * 1.6) return
  const chevron = [[1, 0], [1, 0.08], [0.09, 0.5], [1, 0.92], [1, 1], [0, 0.54], [0, 0.46]]
  if (polygon(chevron, 0.035)) return '<'
  if (polygon(chevron.map(([x, y]) => [1 - x!, y!]), 0.035)) return '>'
  return undefined
}

// Keep the pinned PDF.js implementation detail here, out of wire types and the main Host bundle.
// Browser fonts normally have no paths. The worker's own font fallback supplies the same drawOPS
// as Node's disableFontFace path. If unsupported, retain the text and attach a warning instead.
async function outlines(page: PDFPageProxy, font: string, chars: Set<string>) {
  const { commonObjs, _transport } = page as unknown as {
    commonObjs: { has(id: string): boolean; get(id: string): { path?: ArrayLike<number> } }
    _transport?: { messageHandler?: { sendWithPromise(name: string, data: { id: string }): Promise<unknown> } }
  }
  const pathId = (c: string) => `${font}_path_${c}`
  if ([...chars].some(c => !commonObjs.has(pathId(c))))
    await _transport?.messageHandler?.sendWithPromise('FontFallback', { id: font })
  return (c: string) => commonObjs.has(pathId(c)) ? commonObjs.get(pathId(c)).path : undefined
}

// A digit or punctuation glyph in a different font, glued to a number and unusually wide for
// a digit, is suspect. Neither a font name nor the textual context is evidence for a replacement.
function candidates(content: TextContent, runs: Run[]) {
  const byFont = new Map<string, Run[]>()
  for (let i = 0; i + 1 < runs.length; i++) {
    const run = runs[i]!, a = content.items[run.item] as TextItem
    if (run.dir !== 'ltr' || a.hasEOL || !/^[0-9.,]$/u.test(a.str) || !(a.height > 0 && a.width >= a.height * 0.63)) continue
    const b = content.items[runs[i + 1]!.item] as TextItem
    if (a.fontName === b.fontName || !/^[.,]?\d/u.test(b.str) || Math.abs(a.transform[5] - b.transform[5]) > a.height * 0.15 ||
        Math.abs(b.transform[4] - a.transform[4] - a.width) > a.height * 0.12) continue
    let list = byFont.get(a.fontName)
    if (!list) byFont.set(a.fontName, list = [])
    list.push(run)
  }
  return byFont
}

type Operations = Awaited<ReturnType<PDFPageProxy['getOperatorList']>>
type Glyph = { unicode: string; fontChar: string; isInFont: boolean; accent?: unknown; width: number }
/** A character can refer to multiple glyphs. Do not guess which one the text item came from. */
function charMap(ops: Operations, fonts: Map<string, Run[]>, measure: boolean) {
  const maps = new Map<string, Map<string, Glyph | null>>()
  const stack: string[] = []
  let font = ''
  for (let i = 0; i < ops.fnArray.length; i++) {
    const args = ops.argsArray[i]
    switch (ops.fnArray[i]) {
      case 10: case 74: stack.push(font); break // save / begin form
      case 11: case 75: font = stack.pop() ?? ''; break
      case 37: font = args[0]; break // setFont
      case 44: { // showText (including expanded TJ operators)
        if (!measure && !fonts.has(font)) break
        let map = maps.get(font)
        if (!map) maps.set(font, map = new Map())
        for (const g of args[0] as (number | Glyph)[]) {
          if (typeof g === 'number' || (!measure && !/^[0-9.,]$/u.test(g.unicode))) continue
          const prior = map.get(g.unicode)
          map.set(g.unicode, prior === undefined || (prior?.fontChar === g.fontChar && prior.width === g.width) ? g : null)
        }
      }
    }
  }
  return maps
}

/** Use PDF font advances, scaled to the actual run width. A synthetic space can absorb the
 * unaccounted-for word gap; unsupported directions or ambiguous widths remain unmeasured. */
function measureRuns(runs: Run[], content: TextContent, maps: ReturnType<typeof charMap>) {
  for (const run of runs) {
    const item = content.items[run.item] as TextItem, font = maps.get(item.fontName)
    if (!font || run.dir !== 'ltr' || item.str.length < 2 || item.height <= 0 || item.transform[0] <= 0 ||
        Math.abs(item.transform[1]) > item.height * 0.02) continue
    const widths: number[] = []
    let total = 0, spaces = 0
    for (const c of item.str) {
      const width = font.get(c)?.width
      if (c === ' ' && !width) { spaces++; widths.push(0); continue }
      if (!width || width < 0 || !Number.isFinite(width)) break
      if (c.length === 2) widths.push(width / 2)
      widths.push(width / c.length); total += width
    }
    if (widths.length !== item.str.length || !total) continue
    const gap = spaces ? (item.width * 1000 / item.height - total) / spaces : 0
    if (spaces && !(gap > 0 && gap < 2000)) continue
    total += gap * spaces
    let x = 0
    run.advances = widths.slice(0, -1).map(w => (x += w || gap) / total)
  }
}

/** A margin alone may be a section divider. Require positive evidence of a page-sized scan. */
function scan(ops: Operations, view: number[]) {
  const stack: number[][] = []
  let matrix = [1, 0, 0, 1, 0, 0]
  const [x, y, r, t] = view as [number, number, number, number]
  for (let i = 0; i < ops.fnArray.length; i++) {
    const op = ops.fnArray[i]!, args = ops.argsArray[i]
    if (op === 10 || op === 74) stack.push(matrix)
    if (op === 11 || op === 75) { matrix = stack.pop() ?? [1, 0, 0, 1, 0, 0]; continue }
    const [a, b, c, d, e, f] = matrix as [number, number, number, number, number, number]
    if (op === 12 || (op === 74 && args[0])) {
      const [u, v, w, z, l, k] = op === 12 ? args : args[0]
      matrix = [a*u+c*v, b*u+d*v, a*w+c*z, b*w+d*z, a*l+c*k+e, b*l+d*k+f]
    } else if (op === 85 || op === 86 || op === 83) {
      const width = Math.min(r, e + Math.max(0, a) + Math.max(0, c)) - Math.max(x, e + Math.min(0, a) + Math.min(0, c))
      const height = Math.min(t, f + Math.max(0, b) + Math.max(0, d)) - Math.max(y, f + Math.min(0, b) + Math.min(0, d))
      if (width > (r - x) * 0.8 && height > (t - y) * 0.8 && Math.abs(a*d - b*c) > 0.7 * (r-x) * (t-y)) return true
    }
  }
  return false
}

/** Fast path never requests a display list. Replacement preserves every UTF-16 offset and run ID. */
export async function checkGlyphs(page: PDFPageProxy, content: TextContent, runs: Run[], text: string, measure: boolean) {
  const fonts = candidates(content, runs)
  const margin = text.length <= 512 && !!text.trim() && runs.length > 0 && runs.every(r =>
    r.box[3] < 0.09 || r.box[1] > 0.91 || !text.slice(r.start, r.end).trim())
  if (!fonts.size && !margin && !measure) return { text, suspect: false, scan: false }
  for (const list of fonts.values()) for (const run of list) run.unreliable = true
  try {
    const ops = await page.getOperatorList({ annotationMode: 0 })
    if (margin && scan(ops, page.view)) return { text, suspect: false, scan: true }
    const maps = charMap(ops, fonts, measure)
    if (measure) measureRuns(runs, content, maps)
    if (fonts.size && fonts.size <= 8) {
      const output = text.split('')
      for (const [font, list] of fonts) {
        const map = maps.get(font)
        if (!map) continue
        const signs = new Set<string>()
        for (const run of list) {
          const g = map.get(text[run.start]!)
          if (g?.isInFont && !g.accent) signs.add(g.fontChar)
        }
        const path = await outlines(page, font, signs)
        for (const run of list) {
          const item = content.items[run.item] as TextItem, g = map.get(item.str)
          const shape = g?.isInFont && !g.accent && path(g.fontChar)
          const sign = shape && printedSign(shape)
          if (!sign) continue
          run.original = item.str
          item.str = output[run.start] = sign
        }
      }
      text = output.join('')
    }
  } catch (unavailableOutline) {
    // Extraction must still work when an unrelated image or Type 3 font cannot be rendered.
    text = content.items.map(i => 'str' in i ? i.str + (i.hasEOL ? '\n' : '') : '').join('')
    return { text, suspect: true, scan: false }
  }
  return { text, suspect: !!fonts.size, scan: false }
}
