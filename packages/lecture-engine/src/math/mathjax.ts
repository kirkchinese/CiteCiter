/**
 * MathJax 4 math provider (`@citeciter/lecture-engine/math`): TeX input, SVG output with the bundled TeX font and no
 * font cache, walked through liteDOM into glyph outlines. Runs in Node, workers and the main thread without a DOM.
 * Bundlers should map `#default-font/*` to `@mathjax/mathjax-tex-font/mjs/*` so the default font is not shipped twice.
 */
import { mathjax } from '@mathjax/src/js/mathjax.js'
import { TeX } from '@mathjax/src/js/input/tex.js'
import { SVG } from '@mathjax/src/js/output/svg.js'
import { LiteAdaptor } from '@mathjax/src/js/adaptors/liteAdaptor.js'
import type { LiteElement } from '@mathjax/src/js/adaptors/lite/Element.js'
import type { LiteText } from '@mathjax/src/js/adaptors/lite/Text.js'
import { RegisterHTMLHandler } from '@mathjax/src/js/handlers/html.js'
import '@mathjax/src/js/input/tex/base/BaseConfiguration.js'
import '@mathjax/src/js/input/tex/ams/AmsConfiguration.js'
import '@mathjax/src/js/input/tex/html/HtmlConfiguration.js'
import '@mathjax/src/js/input/tex/configmacros/ConfigMacrosConfiguration.js'
import '@mathjax/src/js/input/tex/cancel/CancelConfiguration.js'
import '@mathjax/src/js/input/tex/color/ColorConfiguration.js'
import '@mathjax/src/js/input/tex/boldsymbol/BoldsymbolConfiguration.js'
import '@mathjax/src/js/input/tex/bbox/BboxConfiguration.js'
import '@mathjax/src/js/input/tex/enclose/EncloseConfiguration.js'
import { MathJaxTexFont } from '@mathjax/mathjax-tex-font/js/svg.js'
import type { MathGlyph, MathLayout, MathProvider } from './provider.ts'
import { type Mat, type Seg, IDENTITY, apply, arcSegs, multiply, parsePath, parseTransform, pathBounds, pathToD, scale, transformPath } from '../util/path.ts'
import { cssToToken } from '../util/colors.ts'
import type { ColorToken } from '../protocol/types.ts'
import { mathTextFace } from '../text/metrics.ts'

export const MATHJAX_VERSION = '4.1.3'

/** TeX commands that define macros, environments or colors; each formula must stand alone. */
const MACRO_DEFINITION = /\\(?:(?:re)?newcommand|(?:re)?newenvironment|newdelimiter|def|let|DeclareMathOperator|definecolor)(?![A-Za-z])/u

/** Commands whose argument MathJax writes as text, with `$…$` and `\(…\)` inside it as math. */
const TEXT_COMMAND = /\\(?:text(?:bf|it|rm|sf|tt|up|md|sl|normal)?|mbox)\s*\{/gu

/**
 * Escapes in text arguments, which MathJax writes literally (`\text{年化利率\%}` showed the backslash): `\%`, `\&`,
 * `\#`, `\_` and `\ ` become the plain character; `\$`, `\{` and `\}` become a little math, since the plain character
 * would open math or end the argument. Math inside the text keeps its escapes, where they already work.
 */
export function unescapeText(source: string): string {
  let out = ''
  let at = 0
  TEXT_COMMAND.lastIndex = 0
  for (let m = TEXT_COMMAND.exec(source); m !== null; m = TEXT_COMMAND.exec(source)) {
    const open = m.index + m[0].length
    // The argument ends at its matching brace; escaped braces do not count.
    let depth = 1
    let end = open
    while (end < source.length && depth > 0) {
      const c = source[end]!
      if (c === '\\') { end += 2; continue }
      if (c === '{') depth += 1
      else if (c === '}') depth -= 1
      end += 1
    }
    if (depth > 0) break
    const body = source.slice(open, end - 1)
    let text = ''
    let math: '' | '$' | ')' = ''
    for (let i = 0; i < body.length; i += 1) {
      const c = body[i]!
      const next = body[i + 1] ?? ''
      if (math !== '') {
        if (c === '\\') { text += c + next; i += 1; if (math === ')' && next === ')') math = ''; continue }
        if (c === '$' && math === '$') math = ''
        text += c
        continue
      }
      if (c === '$') { math = '$'; text += c; continue }
      if (c !== '\\') { text += c; continue }
      if (next === '(') { math = ')'; text += '\\('; i += 1; continue }
      if (next === '\\') { text += '\\\\'; i += 1; continue }
      if ('%&#_ '.includes(next) && next !== '') { text += next; i += 1; continue }
      if (next === '$' || next === '{' || next === '}') { text += `\\(\\${next}\\)`; i += 1; continue }
      text += c
    }
    out += source.slice(at, open) + text + '}'
    at = end
    TEXT_COMMAND.lastIndex = end
  }
  return out + source.slice(at)
}

type Node = LiteElement | LiteText

interface Walk {
  readonly m: Mat
  readonly part?: string
  readonly color?: ColorToken
}

/** The size MathJax gives text the math font lacks, in em of the math around it ("884px" → 0.884). */
const fallbackSize = (fontSize: unknown): number => Number(String(fontSize ?? '1000').replace('px', '')) / 1000

/** How translucent a formula's background is, like a highlight: chalk stays readable on it. */
const BACKGROUND_ALPHA = 0.3

/** A closed rect, clockwise on screen or, with `reverse`, counter-clockwise. */
function rectRing(x: number, y: number, w: number, h: number, reverse: boolean): Seg[] {
  const pts: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
  if (reverse) pts.reverse()
  return [['M', ...pts[0]!], ...pts.slice(1).map(p => ['L', ...p] as Seg), ['Z']]
}

/**
 * An outline as one filled path: the band between an outer and an inner contour wound the other way, so the
 * renderers' nonzero fill leaves the inside, and what is written there, free.
 */
function outlineSegs(shape: 'rect' | 'ellipse', cx: number, cy: number, rx: number, ry: number, sw: number): Seg[] {
  const half = sw / 2
  if (shape === 'rect') return [...rectRing(cx - rx - half, cy - ry - half, 2 * (rx + half), 2 * (ry + half), false), ...rectRing(cx - rx + half, cy - ry + half, Math.max(0, 2 * (rx - half)), Math.max(0, 2 * (ry - half)), true)]
  return [...arcSegs(cx, cy, rx + half, ry + half, 0, 2 * Math.PI), ['Z'], ...arcSegs(cx, cy, Math.max(0, rx - half), Math.max(0, ry - half), 0, -2 * Math.PI), ['Z']]
}

/**
 * liteDOM measures text the math font lacks with fixed widths (1 em for CJK, 0.6 em for anything else). This adaptor
 * measures it in the faces the board writes it in, so the room MathJax leaves is exactly the width that is drawn.
 */
class BoardAdaptor extends LiteAdaptor {
  override nodeSize(node: LiteElement, em = 1, local = false): [number, number] {
    if (this.kind(node) !== 'text') return super.nodeSize(node, em, local)
    const size = fallbackSize(this.getAttribute(node, 'font-size'))
    let w = 0
    for (const ch of this.textContent(node)) w += mathTextFace(ch, size).w
    return [w, 0.8]
  }
}

function createProvider(): MathProvider {
  const adaptor = new BoardAdaptor(null, {})
  RegisterHTMLHandler(adaptor)
  // No `newcommand` package: a definition would outlive its formula inside this shared converter and change how
  // later, unrelated formulas render, so layout would depend on history.
  const tex = new TeX({
    packages: ['base', 'ams', 'configmacros', 'html', 'cancel', 'color', 'boldsymbol', 'bbox', 'enclose'],
    macros: { part: ['\\class{part-#1}{#2}', 2] },
    formatError: (_jax: unknown, error: unknown) => { throw error },
  })
  // Inline breaking would split a formula into several <svg> pieces; the board wraps text itself.
  const svg = new SVG({ fontData: MathJaxTexFont, fontCache: 'none', linebreaks: { inline: false } })
  const doc = mathjax.document('', { InputJax: tex, OutputJax: svg })
  const em = 1 / 1000
  const toEm: Mat = scale(em)

  const attr = (node: LiteElement, name: string): string | null => {
    const value = adaptor.getAttribute(node, name) as string | null | undefined
    return value === undefined || value === null || value === '' ? null : String(value)
  }
  const num = (node: LiteElement, name: string): number => Number(attr(node, name) ?? 0)

  return {
    id: `mathjax@${MATHJAX_VERSION}/tex`,
    layout(source: string, display: boolean): MathLayout {
      if (MACRO_DEFINITION.test(source)) throw new Error('TeX: macro and color definitions are not supported; write the formula out and use \\color{yellow} and the other board colors')
      // Labels and equation numbers must not carry over from earlier formulas.
      tex.reset()
      let container: LiteElement
      try {
        container = doc.convert(unescapeText(source), { display, em: 16, ex: 8, containerWidth: 100_000 }) as LiteElement
      } catch (error) {
        const message = error !== null && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error)
        throw new Error(`TeX: ${message}`)
      }
      const root = adaptor.firstChild(container) as LiteElement
      const viewBox = (attr(root, 'viewBox') ?? '0 0 0 0').split(/\s+/u).map(Number)
      const minY = viewBox[1] ?? 0
      const height = viewBox[3] ?? 0
      const width = (viewBox[2] ?? 0) * em
      const glyphs: MathGlyph[] = []
      const push = (glyph: MathGlyph) => { glyphs.push(glyph) }
      const visit = (node: Node, ctx: Walk): void => {
        const kind = adaptor.kind(node)
        if (kind === '#text' || kind === '#comment') return
        const el = node as LiteElement
        const transform = attr(el, 'transform')
        const m = transform === null ? ctx.m : multiply(ctx.m, parseTransform(transform))
        const classes = (attr(el, 'class') ?? '').split(/\s+/u)
        const partClass = classes.find(c => c.startsWith('part-'))
        const fill = attr(el, 'fill')
        const color = fill === null || fill === 'currentColor' ? ctx.color : (cssToToken(fill) ?? ctx.color)
        const next: Walk = { m, ...(partClass === undefined ? (ctx.part === undefined ? {} : { part: ctx.part }) : { part: partClass.slice(5) }), ...(color === undefined ? {} : { color }) }
        const extra = { ...(next.part === undefined ? {} : { part: next.part }), ...(next.color === undefined ? {} : { color: next.color }) }
        switch (kind) {
          case 'path': {
            const d = attr(el, 'd')
            if (d === null) return
            const segs = transformPath(parsePath(d), multiply(toEm, m))
            const box = pathBounds(segs)
            const code = attr(el, 'data-c')
            const ch = code === null ? '' : String.fromCodePoint(parseInt(code, 16))
            push({ ch, box, d: pathToD(segs, 4), ...extra })
            return
          }
          case 'rect': {
            const x = num(el, 'x')
            const y = num(el, 'y')
            const w = num(el, 'width')
            const h = num(el, 'height')
            if (w <= 0 || h <= 0) return
            // A frame (\boxed, \fbox, \enclose{box}) is an outline around its content; a fraction bar or rule is filled.
            if (fill === 'none') {
              const segs = transformPath(outlineSegs('rect', x + w / 2, y + h / 2, w / 2, h / 2, num(el, 'stroke-width')), multiply(toEm, m))
              push({ ch: '', box: pathBounds(segs), d: pathToD(segs, 4), ...extra })
              return
            }
            const segs = transformPath([['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']], multiply(toEm, m))
            // A colored background (\colorbox, \bbox[color]) lies translucent behind the content drawn after it.
            const background = fill !== null && fill !== 'currentColor' ? { alpha: BACKGROUND_ALPHA } : {}
            push({ ch: '', box: pathBounds(segs), d: pathToD(segs, 4), ...extra, ...background })
            return
          }
          case 'ellipse': {
            const rx = num(el, 'rx')
            const ry = num(el, 'ry')
            if (rx <= 0 || ry <= 0) return
            const segs = transformPath(fill === 'none'
              ? outlineSegs('ellipse', num(el, 'cx'), num(el, 'cy'), rx, ry, num(el, 'stroke-width'))
              : [...arcSegs(num(el, 'cx'), num(el, 'cy'), rx, ry, 0, 2 * Math.PI), ['Z']], multiply(toEm, m))
            push({ ch: '', box: pathBounds(segs), d: pathToD(segs, 4), ...extra })
            return
          }
          case 'polygon': {
            // The sides of a \bbox border.
            const values = (attr(el, 'points') ?? '').trim().split(/[\s,]+/u).map(Number)
            if (values.length < 6 || values.some(v => !Number.isFinite(v))) return
            const pts: Seg[] = []
            for (let i = 0; i + 1 < values.length; i += 2) pts.push([pts.length === 0 ? 'M' : 'L', values[i]!, values[i + 1]!] as Seg)
            const segs = transformPath([...pts, ['Z']], multiply(toEm, m))
            push({ ch: '', box: pathBounds(segs), d: pathToD(segs, 4), ...extra })
            return
          }
          case 'line': {
            const x1 = num(el, 'x1')
            const y1 = num(el, 'y1')
            const x2 = num(el, 'x2')
            const y2 = num(el, 'y2')
            const sw = Number(attr(el, 'stroke-width') ?? 40) / 2
            const len = Math.hypot(x2 - x1, y2 - y1)
            if (len === 0) return
            const nx = -(y2 - y1) / len * sw
            const ny = (x2 - x1) / len * sw
            const segs = transformPath([['M', x1 + nx, y1 + ny], ['L', x2 + nx, y2 + ny], ['L', x2 - nx, y2 - ny], ['L', x1 - nx, y1 - ny], ['Z']], multiply(toEm, m))
            push({ ch: '', box: pathBounds(segs), d: pathToD(segs, 4), ...extra })
            return
          }
          case 'text': {
            const toFormula = multiply(toEm, m)
            // Em of the math around the text: scripts and fractions scale it.
            const local = Math.hypot(toFormula[0], toFormula[1]) / em
            const size = fallbackSize(attr(el, 'font-size'))
            const bold = attr(el, 'font-weight') === 'bold' ? { bold: true as const } : {}
            const [ox, oy] = apply(toFormula, 0, 0)
            let x = ox
            for (const ch of adaptor.textContent(el)) {
              const face = mathTextFace(ch, size)
              const s = face.size * local
              const w = face.w * local
              if (ch.trim() !== '') push({ ch, box: [x, oy - 0.88 * s, w, s], text: { value: ch, x, y: oy, size: s, font: face.font, ...bold }, ...extra })
              x += w
            }
            return
          }
          case 'title': case 'desc': case 'defs': case 'style': return
          default:
            for (const child of adaptor.childNodes(el)) visit(child as Node, next)
        }
      }
      for (const child of adaptor.childNodes(root)) visit(child as Node, { m: IDENTITY })
      return { width, ascent: -minY * em, descent: (height + minY) * em, glyphs }
    },
  }
}

let shared: MathProvider | null = null

/** The process-wide MathJax provider, created on first use (≈5 ms after the modules are loaded). */
export function mathJaxProvider(): MathProvider {
  shared ??= createProvider()
  return shared
}
