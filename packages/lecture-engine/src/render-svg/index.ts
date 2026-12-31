/**
 * SVG string backend (`@citeciter/lecture-engine/render-svg`): the same display list as the canvas renderer, as a
 * deterministic SVG document for export, golden tests and headless rendering. Clean ink (no chalk grain).
 */
import type { DisplayList, DrawOp, ElementOp } from '../engine/display.ts'
import type { Glyph, GlyphRun } from '../engine/model.ts'
import { type Theme, CHALK_THEME, inkCss } from '../engine/style.ts'
import { BOLD_OUTLINE, BOLD_WIDE_OUTLINE, isWide } from '../text/metrics.ts'
import { fmt } from '../util/path.ts'

export const FONT_FAMILIES = {
  hand: "CiterHand, 'Patrick Hand', KaiTi, STKaiti, 'Kaiti SC', 'AR PL UKai CN', cursive",
  print: "Arial, Arimo, 'Liberation Sans', Helvetica, 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', sans-serif",
  mono: "Consolas, Menlo, 'DejaVu Sans Mono', 'Courier New', 'Microsoft YaHei', monospace",
} as const

export interface SvgOptions {
  readonly width?: number
  readonly height?: number
  readonly theme?: Theme
  /** URL or data URI for an image asset key; images without one draw as placeholders. */
  readonly resolveAsset?: (key: string) => string | null
  /** Include the teacher's pointer and the eraser. Default true. */
  readonly overlays?: boolean
}

const esc = (s: string): string => s.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;')

function family(run: GlyphRun): string {
  return run.font === 'math' ? FONT_FAMILIES.print : FONT_FAMILIES[run.font]
}

/**
 * Where and how a text glyph is written, shared by both renderers: centered in its cell, on the run's baseline in the
 * run's font, or for text inside a formula on its own baseline in its own face and size.
 */
export function glyphText(run: GlyphRun, g: Glyph): { readonly x: number; readonly y: number; readonly family: string; readonly size: number; readonly bold: boolean } {
  const x = run.x + g.x + g.w / 2
  const t = g.text
  return t === undefined
    ? { x, y: run.y, family: family(run), size: run.size, bold: run.bold === true }
    : { x, y: run.y + t.dy, family: FONT_FAMILIES[t.font], size: t.size, bold: t.bold === true }
}

/**
 * How a glyph of a bold run is inked, shared by both renderers: a wide (CJK) character in the bold face with a light
 * outline, anything else in the plain face with a round outline that layout gave room for ({@link BOLD_OUTLINE}).
 */
export function boldInk(ch: string, size: number): { readonly face: boolean; readonly outline: number } {
  return isWide(ch.codePointAt(0) ?? 0) ? { face: true, outline: size * BOLD_WIDE_OUTLINE } : { face: false, outline: size * BOLD_OUTLINE }
}

function glyphsSvg(op: Extract<DrawOp, { op: 'glyphs' }>, theme: Theme, clipId: () => string, defs: string[]): string {
  const run = op.run
  const full = Math.floor(op.reveal + 1e-9)
  const partial = op.reveal - full
  const parts: string[] = []
  const color = (c: string | undefined) => inkCss(theme, c ?? run.color)
  // Bold glyphs carry their face and outline (see boldInk); plain glyphs carry nothing.
  const bold = (ch: string, fill: string): string => {
    if (run.bold !== true) return ''
    const ink = boldInk(ch, run.size)
    return `${ink.face ? ' font-weight="bold"' : ''} stroke="${fill}" stroke-width="${fmt(ink.outline)}" stroke-linejoin="round"`
  }
  const textGlyphs: { x: number; ch: string; color: string; bold: string }[] = []
  const pathGlyphs: string[] = []
  const emit = (index: number, clip: string | null) => {
    const g = run.glyphs[index]!
    if (g.d !== undefined) {
      pathGlyphs.push(`<path d="${g.d}" transform="translate(${fmt(run.x)} ${fmt(run.y)})" fill="${color(g.color)}"${g.alpha === undefined ? '' : ` fill-opacity="${fmt(g.alpha, 3)}"`}${clip === null ? '' : ` clip-path="url(#${clip})"`}/>`)
    } else if (g.ch.trim() !== '') {
      if (g.text !== undefined) {
        const at = glyphText(run, g)
        parts.push(`<text x="${fmt(at.x)}" y="${fmt(at.y)}" font-family="${esc(at.family)}" font-size="${fmt(at.size)}"${at.bold ? ' font-weight="bold"' : ''} fill="${color(g.color)}"${clip === null ? '' : ` clip-path="url(#${clip})"`}>${esc(g.ch)}</text>`)
      } else if (clip === null) textGlyphs.push({ x: run.x + g.x + g.w / 2, ch: g.ch, color: color(g.color), bold: bold(g.ch, color(g.color)) })
      else parts.push(`<text x="${fmt(run.x + g.x + g.w / 2)}" y="${fmt(run.y)}" fill="${color(g.color)}"${bold(g.ch, color(g.color))} clip-path="url(#${clip})">${esc(g.ch)}</text>`)
    }
  }
  for (let i = 0; i < Math.min(full, run.glyphs.length); i += 1) emit(i, null)
  if (partial > 0.001 && full < run.glyphs.length) {
    const g = run.glyphs[full]!
    const id = clipId()
    const top = g.v !== undefined ? run.y + g.v[0] - 4 : run.y - run.size * 1.2
    const h = g.v !== undefined ? g.v[1] + 8 : run.size * 1.6
    defs.push(`<clipPath id="${id}"><rect x="${fmt(run.x + g.x - 2)}" y="${fmt(top)}" width="${fmt(g.w * partial + 2)}" height="${fmt(h)}"/></clipPath>`)
    emit(full, id)
  }
  // Group consecutive text glyphs of one color and ink into one element with per-glyph positions.
  let i = 0
  while (i < textGlyphs.length) {
    let j = i
    while (j + 1 < textGlyphs.length && textGlyphs[j + 1]!.color === textGlyphs[i]!.color && textGlyphs[j + 1]!.bold === textGlyphs[i]!.bold) j += 1
    const slice = textGlyphs.slice(i, j + 1)
    parts.push(`<text x="${slice.map(t => fmt(t.x)).join(' ')}" y="${fmt(run.y)}" fill="${slice[0]!.color}"${slice[0]!.bold}>${esc(slice.map(t => t.ch).join(''))}</text>`)
    i = j + 1
  }
  const attrs = `font-family="${esc(family(run))}" font-size="${fmt(run.size)}" text-anchor="middle"${op.alpha < 1 ? ` opacity="${fmt(op.alpha, 3)}"` : ''}`
  return `<g ${attrs}>${pathGlyphs.join('')}${parts.join('')}</g>`
}

function dashArray(length: number, prefix: number, dashed: boolean): string | null {
  if (!dashed) return prefix >= 0.999 ? null : `${fmt(length * prefix)} ${fmt(length + 1)}`
  const pattern: number[] = []
  let at = 0
  // Bounded like the canvas renderer: an enormous stroke stops dashing after 4096 dashes.
  const limit = Math.min(length * prefix, 24 * 4096)
  while (at < limit) {
    const dash = Math.min(14, limit - at)
    pattern.push(dash, 10)
    at += 24
  }
  if (pattern.length === 0) return `0 ${fmt(length + 1)}`
  pattern[pattern.length - 1] = length + 1
  return pattern.map(v => fmt(v)).join(' ')
}

function opSvg(op: DrawOp, theme: Theme, clipId: () => string, defs: string[], resolveAsset: SvgOptions['resolveAsset']): string {
  switch (op.op) {
    case 'stroke': {
      const dash = dashArray(op.length, op.prefix, op.dash)
      const fill = op.fill === undefined ? 'none' : inkCss(theme, op.fill)
      return `<path d="${op.d}" fill="${fill}"${op.fill === undefined ? '' : ` fill-opacity="${fmt(op.fillAlpha ?? 0.22, 3)}"`} stroke="${inkCss(theme, op.color)}" stroke-width="${fmt(op.width)}" stroke-linecap="round" stroke-linejoin="round"${dash === null ? '' : ` stroke-dasharray="${dash}"`}${op.alpha < 1 ? ` opacity="${fmt(op.alpha, 3)}"` : ''}/>`
    }
    case 'fill': return `<path d="${op.d}" fill="${inkCss(theme, op.color)}"${op.alpha < 1 ? ` fill-opacity="${fmt(op.alpha, 3)}"` : ''}/>`
    case 'glyphs': return glyphsSvg(op, theme, clipId, defs)
    case 'image': {
      const href = resolveAsset?.(op.asset) ?? null
      const [x, y, w, h] = op.rect
      if (href === null) return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="${inkCss(theme, 'dim')}" stroke-dasharray="8 8"/>`
      const id = clipId()
      defs.push(`<clipPath id="${id}"><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w * op.reveal)}" height="${fmt(h)}"/></clipPath>`)
      return `<image href="${esc(href)}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" clip-path="url(#${id})"/>`
    }
    case 'placeholder': {
      const [x, y, w, h] = op.rect
      return `<g opacity="${fmt(op.alpha, 3)}"><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="${inkCss(theme, 'dim')}" stroke-width="2" stroke-dasharray="10 8"/><text x="${fmt(x + w / 2)}" y="${fmt(y + h / 2)}" font-family="${esc(FONT_FAMILIES.print)}" font-size="24" text-anchor="middle" fill="${inkCss(theme, 'dim')}">${esc(op.label)}</text></g>`
    }
  }
}

function elementSvg(el: ElementOp, theme: Theme, clipId: () => string, defs: string[], resolveAsset: SvgOptions['resolveAsset']): string {
  const body = el.ops.map(op => opSvg(op, theme, clipId, defs, resolveAsset)).join('')
  const transform = el.sx === 1 && el.sy === 1 ? `translate(${fmt(el.tx)} ${fmt(el.ty)})` : `matrix(${fmt(el.sx, 4)} 0 0 ${fmt(el.sy, 4)} ${fmt(el.tx)} ${fmt(el.ty)})`
  let out = `<g data-key="${esc(el.key)}" transform="${transform}"${el.alpha < 1 ? ` opacity="${fmt(el.alpha, 3)}"` : ''}>${body}</g>`
  if (el.erasedBefore !== undefined) {
    const id = clipId()
    defs.push(`<clipPath id="${id}"><rect x="${fmt(el.erasedBefore)}" y="-10000" width="20000" height="20000"/></clipPath>`)
    out = `<g clip-path="url(#${id})">${out}</g>`
  }
  return out
}

/** Chalk stick outline with its tip at the origin, pointing up-left after rotation. */
export const CHALK_STICK = 'M-6 9Q0-1 6 9L7 60Q0 64-7 60Z'
export const CHALK_GRIP = 'M-7 42L7 42L7 60Q0 64-7 60Z'

/** Pointer: a chalk stick whose tip sits at the point. */
export function pointerSvg(at: readonly [number, number], alpha: number, tap: number, theme: Theme): string {
  const [x, y] = at
  const ring = tap > 0 ? `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(10 + tap * 18)}" fill="none" stroke="${theme.pointer}" stroke-width="3" opacity="${fmt(0.6 * (1 - tap * 0.5), 3)}"/>` : ''
  return `<g opacity="${fmt(alpha, 3)}">${ring}<g transform="translate(${fmt(x)} ${fmt(y)}) rotate(-35)"><path d="${CHALK_STICK}" fill="${theme.pointer}"/><path d="${CHALK_GRIP}" fill="${theme.ink.dim}" fill-opacity="0.5"/><circle r="4" fill="${theme.pointer}"/></g></g>`
}

export function eraserSvg(at: readonly [number, number], alpha: number): string {
  const [x, y] = at
  return `<g opacity="${fmt(alpha, 3)}"><rect x="${fmt(x - 34)}" y="${fmt(y - 60)}" width="68" height="120" rx="10" fill="#6b5b4b"/><rect x="${fmt(x - 34)}" y="${fmt(y - 60)}" width="20" height="120" rx="8" fill="#cfc6b8"/></g>`
}

/** Render a display list to an SVG document string. */
export function toSvg(list: DisplayList, options: SvgOptions = {}): string {
  const theme = options.theme ?? CHALK_THEME
  const [cx, cy, cw, ch] = list.camera
  const width = options.width ?? 1600
  const height = options.height ?? Math.round(width * ch / cw)
  let clip = 0
  const clipId = () => `c${(clip += 1)}`
  const defs: string[] = []
  const body = list.elements.map(el => elementSvg(el, theme, clipId, defs, options.resolveAsset)).join('')
  const overlays = options.overlays === false ? '' : `${list.eraser === null ? '' : eraserSvg(list.eraser.at, list.eraser.alpha)}${list.pointer === null ? '' : pointerSvg(list.pointer.at, list.pointer.alpha, list.pointer.tap, theme)}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(cx)} ${fmt(cy)} ${fmt(cw)} ${fmt(ch)}" width="${width}" height="${height}">`
    + (defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '')
    + `<rect x="${fmt(cx)}" y="${fmt(cy)}" width="${fmt(cw)}" height="${fmt(ch)}" fill="${theme.background}"/>`
    + body + overlays + '</svg>'
}
