/**
 * Safe SVG subset: `svg, g[transform], path, line, polyline, polygon, rect, circle, ellipse, text, tspan` with stroke,
 * fill, width, dash and opacity. Scripts, foreign objects, images, links and `use` are rejected; other unknown tags
 * are ignored with a warning. No DOM is needed, so it runs in Node and workers.
 */
import { type Mat, type Seg, IDENTITY, apply, ellipseSegs, multiply, parsePath, parseTransform, polylineSegs, rectSegs, transformPath } from '../util/path.ts'

export interface SvgItem {
  readonly kind: 'shape' | 'text'
  /** Path in SVG user units after transforms (shapes). */
  readonly segs?: readonly Seg[]
  readonly stroke: string | null
  readonly fill: string | null
  readonly width: number
  readonly dash: boolean
  readonly closed: boolean
  readonly arrowEnd: boolean
  readonly opacity: number
  /** Text items: content, baseline position and size in user units after transforms. */
  readonly text?: string
  readonly x?: number
  readonly y?: number
  readonly size?: number
  readonly anchor?: 'start' | 'middle' | 'end'
}

export interface SvgDoc {
  readonly viewBox: readonly [number, number, number, number]
  readonly items: readonly SvgItem[]
  readonly warnings: readonly string[]
}

interface XmlNode {
  readonly tag: string
  readonly attrs: Readonly<Record<string, string>>
  readonly children: XmlNode[]
  text: string
}

const FORBIDDEN = new Set(['script', 'foreignobject', 'image', 'use', 'a', 'iframe', 'object', 'embed', 'animate', 'set', 'animatetransform', 'animatemotion'])
const IGNORED = new Set(['title', 'desc', 'defs', 'style', 'marker', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'pattern', 'filter', 'metadata', 'symbol'])

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/giu, (_m, e: string) => {
    const k = e.toLowerCase()
    if (k === 'lt') return '<'
    if (k === 'gt') return '>'
    if (k === 'amp') return '&'
    if (k === 'quot') return '"'
    if (k === 'apos') return "'"
    return String.fromCodePoint(k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10))
  })
}

function parseXml(source: string): XmlNode {
  const root: XmlNode = { tag: '#root', attrs: {}, children: [], text: '' }
  const stack: XmlNode[] = [root]
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/\s*([A-Za-z][\w:-]*)\s*>|<\s*([A-Za-z][\w:-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/gu
  let consumed = 0
  for (let m = re.exec(source); m !== null; m = re.exec(source)) {
    if (m.index !== consumed) throw new Error('svg: malformed markup')
    consumed = re.lastIndex
    const top = stack[stack.length - 1]!
    if (m[1] !== undefined) { top.text += m[1]; continue }
    if (m[2] !== undefined) {
      const tag = m[2].toLowerCase()
      if (top.tag !== tag) throw new Error(`svg: unexpected </${m[2]}>`)
      stack.pop()
      continue
    }
    if (m[3] !== undefined) {
      const attrs: Record<string, string> = {}
      const attrRe = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu
      for (let a = attrRe.exec(m[4] ?? ''); a !== null; a = attrRe.exec(m[4] ?? '')) attrs[a[1]!.toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? '')
      const node: XmlNode = { tag: m[3].toLowerCase(), attrs, children: [], text: '' }
      top.children.push(node)
      if (m[5] !== '/') stack.push(node)
      continue
    }
    if (m[6] !== undefined) top.text += decodeEntities(m[6])
  }
  if (consumed !== source.length) throw new Error('svg: malformed markup')
  if (stack.length !== 1) throw new Error(`svg: <${stack[stack.length - 1]!.tag}> is not closed`)
  return root
}

interface Style {
  readonly stroke: string | null
  readonly fill: string | null
  readonly width: number
  readonly dash: boolean
  readonly opacity: number
  readonly size: number
  readonly anchor: 'start' | 'middle' | 'end'
  readonly arrowEnd: boolean
}

function styleOf(node: XmlNode, parent: Style): Style {
  const css: Record<string, string> = {}
  for (const part of (node.attrs['style'] ?? '').split(';')) {
    const i = part.indexOf(':')
    if (i > 0) css[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim()
  }
  const get = (name: string): string | undefined => css[name] ?? node.attrs[name]
  const stroke = get('stroke')
  const fill = get('fill')
  const width = get('stroke-width')
  const dash = get('stroke-dasharray')
  const opacity = get('opacity')
  const size = get('font-size')
  const anchor = get('text-anchor')
  const marker = get('marker-end')
  return {
    stroke: stroke === undefined ? parent.stroke : stroke === 'none' ? null : stroke,
    fill: fill === undefined ? parent.fill : fill === 'none' ? null : fill,
    width: width === undefined ? parent.width : Number.parseFloat(width) || parent.width,
    dash: dash === undefined ? parent.dash : dash !== 'none' && dash.trim() !== '',
    opacity: opacity === undefined ? parent.opacity : Math.max(0, Math.min(1, Number.parseFloat(opacity))) * parent.opacity,
    size: size === undefined ? parent.size : Number.parseFloat(size) || parent.size,
    anchor: anchor === 'middle' || anchor === 'end' ? anchor : anchor === 'start' ? 'start' : parent.anchor,
    arrowEnd: marker !== undefined && marker !== 'none',
  }
}

const n = (v: string | undefined, fallback = 0): number => {
  if (v === undefined) return fallback
  const x = Number.parseFloat(v)
  return Number.isFinite(x) ? x : fallback
}

function pointsOf(value: string | undefined): [number, number][] {
  const nums = (value ?? '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/giu)?.map(Number) ?? []
  const out: [number, number][] = []
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i]!, nums[i + 1]!])
  return out
}

/** Parse the subset. @throws for forbidden content or malformed markup. */
export function parseSvg(source: string): SvgDoc {
  const root = parseXml(source.trim())
  const svg = root.children.find(c => c.tag === 'svg')
  if (svg === undefined) throw new Error('svg: missing <svg> root')
  const warnings: string[] = []
  const items: SvgItem[] = []
  const rootStyle: Style = { stroke: null, fill: '#000000', width: 1, dash: false, opacity: 1, size: 16, anchor: 'start', arrowEnd: false }
  const ignored = new Set<string>()
  const walk = (node: XmlNode, m: Mat, parent: Style) => {
    for (const child of node.children) {
      if (FORBIDDEN.has(child.tag)) throw new Error(`svg: <${child.tag}> is not allowed`)
      if (Object.keys(child.attrs).some(k => k.startsWith('on') || k === 'href' || k === 'xlink:href')) throw new Error(`svg: event handlers and links are not allowed (<${child.tag}>)`)
      if (IGNORED.has(child.tag)) continue
      const transform = child.attrs['transform']
      const cm = transform === undefined ? m : multiply(m, parseTransform(transform))
      const style = styleOf(child, parent)
      const shape = (segs: Seg[], closed: boolean) => {
        items.push({ kind: 'shape', segs: transformPath(segs, cm), stroke: style.stroke, fill: closed ? style.fill : (style.fill !== null && style.stroke === null ? style.fill : null), width: style.width * Math.sqrt(Math.abs(cm[0] * cm[3] - cm[1] * cm[2])), dash: style.dash, closed, arrowEnd: style.arrowEnd, opacity: style.opacity })
      }
      const a = child.attrs
      switch (child.tag) {
        case 'svg': case 'g': walk(child, cm, style); break
        case 'path': {
          const segs = parsePath(a['d'] ?? '')
          const closed = segs.some(s => s[0] === 'Z')
          shape(segs, closed)
          break
        }
        case 'line': shape([['M', n(a['x1']), n(a['y1'])], ['L', n(a['x2']), n(a['y2'])]], false); break
        case 'polyline': shape(polylineSegs(pointsOf(a['points'])), false); break
        case 'polygon': shape(polylineSegs(pointsOf(a['points']), true), true); break
        case 'rect': shape(rectSegs(n(a['x']), n(a['y']), n(a['width']), n(a['height'])), true); break
        case 'circle': shape(ellipseSegs(n(a['cx']), n(a['cy']), n(a['r']), n(a['r'])), true); break
        case 'ellipse': shape(ellipseSegs(n(a['cx']), n(a['cy']), n(a['rx']), n(a['ry'])), true); break
        case 'text': {
          const content = (child.text + child.children.filter(c => c.tag === 'tspan').map(c => c.text).join('')).replace(/\s+/gu, ' ').trim()
          if (content === '') break
          const [x, y] = apply(cm, n(a['x']), n(a['y']))
          const k = Math.sqrt(Math.abs(cm[0] * cm[3] - cm[1] * cm[2]))
          items.push({ kind: 'text', text: content, x, y, size: style.size * k, anchor: style.anchor, stroke: null, fill: style.fill ?? style.stroke, width: 0, dash: false, closed: false, arrowEnd: false, opacity: style.opacity })
          break
        }
        default: ignored.add(child.tag)
      }
    }
  }
  const style = styleOf(svg, rootStyle)
  walk(svg, IDENTITY, style)
  if (ignored.size > 0) warnings.push(`svg: ignored <${[...ignored].join('>, <')}>`)
  if (items.length === 0) throw new Error('svg: nothing drawable')
  const vb = (svg.attrs['viewbox'] ?? '').split(/[\s,]+/u).map(Number)
  let viewBox: [number, number, number, number]
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2]! > 0 && vb[3]! > 0) viewBox = [vb[0]!, vb[1]!, vb[2]!, vb[3]!]
  else {
    const w = n(svg.attrs['width'], 0)
    const h = n(svg.attrs['height'], 0)
    if (w > 0 && h > 0) viewBox = [0, 0, w, h]
    else {
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (const item of items) {
        for (const s of item.segs ?? []) {
          for (let i = 1; i + 1 < s.length; i += 2) {
            const x = s[i] as number
            const y = s[i + 1] as number
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
          }
        }
        if (item.x !== undefined && item.y !== undefined) { x0 = Math.min(x0, item.x); x1 = Math.max(x1, item.x); y0 = Math.min(y0, item.y - (item.size ?? 0)); y1 = Math.max(y1, item.y) }
      }
      viewBox = x0 === Infinity ? [0, 0, 100, 100] : [x0 - 4, y0 - 4, Math.max(1, x1 - x0 + 8), Math.max(1, y1 - y0 + 8)]
    }
  }
  return { viewBox, items, warnings }
}
