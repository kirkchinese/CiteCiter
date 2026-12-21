/**
 * MathJax 4 math provider (`@citeciter/lecture-engine/math`): TeX input, SVG output with the bundled TeX font and no
 * font cache, walked through liteDOM into glyph outlines. Runs in Node, workers and the main thread without a DOM.
 * Bundlers should map `#default-font/*` to `@mathjax/mathjax-tex-font/mjs/*` so the default font is not shipped twice.
 */
import { mathjax } from '@mathjax/src/js/mathjax.js'
import { TeX } from '@mathjax/src/js/input/tex.js'
import { SVG } from '@mathjax/src/js/output/svg.js'
import { liteAdaptor } from '@mathjax/src/js/adaptors/liteAdaptor.js'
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
import { MathJaxTexFont } from '@mathjax/mathjax-tex-font/js/svg.js'
import type { MathGlyph, MathLayout, MathProvider } from './provider.ts'
import { type Mat, IDENTITY, apply, multiply, parsePath, parseTransform, pathBounds, pathToD, scale, transformPath } from '../util/path.ts'
import { cssToToken } from '../util/colors.ts'
import type { ColorToken } from '../protocol/types.ts'
import { advance } from '../text/metrics.ts'

export const MATHJAX_VERSION = '4.1.3'

/** TeX commands that define macros, environments or colors; each formula must stand alone. */
const MACRO_DEFINITION = /\\(?:(?:re)?newcommand|(?:re)?newenvironment|newdelimiter|def|let|DeclareMathOperator|definecolor)(?![A-Za-z])/u

type Node = LiteElement | LiteText

interface Walk {
  readonly m: Mat
  readonly part?: string
  readonly color?: ColorToken
}

function createProvider(): MathProvider {
  const adaptor = liteAdaptor()
  RegisterHTMLHandler(adaptor)
  // No `newcommand` package: a definition would outlive its formula inside this shared converter and change how
  // later, unrelated formulas render, so layout would depend on history.
  const tex = new TeX({
    packages: ['base', 'ams', 'configmacros', 'html', 'cancel', 'color', 'boldsymbol'],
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
        container = doc.convert(source, { display, em: 16, ex: 8, containerWidth: 100_000 }) as LiteElement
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
            const segs = transformPath([['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']], multiply(toEm, m))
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
            const value = adaptor.textContent(el)
            const size = Number((attr(el, 'font-size') ?? '1000').replace('px', '')) * em
            const [ox, oy] = apply(multiply(toEm, m), 0, 0)
            let x = ox
            for (const ch of value) {
              const w = advance(ch, 'print') * size
              if (ch.trim() !== '') push({ ch, box: [x, oy - 0.88 * size, w, size], text: { value: ch, x, y: oy, size }, ...extra })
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
