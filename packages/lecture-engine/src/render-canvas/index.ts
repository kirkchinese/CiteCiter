/**
 * Canvas 2D renderer (`@citeciter/lecture-engine/render-canvas`): draws display lists with a chalk look (seeded
 * double strokes and a fixed grain mask, no per-frame noise), write-on by glyph sweep and path prefix, eraser
 * sweeps, and a cached static layer of settled elements. Works on an OffscreenCanvas in a worker or an
 * HTMLCanvasElement on the main thread. Frames are pure functions of the display list.
 */
import type { DisplayList, DrawOp, ElementOp } from '../engine/display.ts'
import type { GlyphRun } from '../engine/model.ts'
import { type Theme, CHALK_THEME, inkCss } from '../engine/style.ts'
import { CHALK_GRIP, CHALK_STICK, FONT_FAMILIES, boldInk, glyphText } from '../render-svg/index.ts'
import { seeded } from '../util/hash.ts'
import { HAND_FONT_WOFF_BASE64 } from './font-data.ts'

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

/** Most dashes one stroke enumerates (about 98,000 board units, 60 board widths). */
const MAX_DASHES = 4096

export interface CanvasRendererOptions {
  readonly theme?: Theme
  readonly transparent?: boolean
  /** Resolve an image asset key to a bitmap (called once per key). */
  readonly loadAsset?: (key: string) => Promise<ImageBitmap | null>
  /** Called when an asset finished loading so the host can redraw. */
  readonly onAssetReady?: () => void
}

export interface RenderStats {
  readonly ms: number
  readonly active: number
  readonly cached: number
  readonly rebuilt: boolean
}

/** Register the bundled handwriting font with a FontFaceSet (`self.fonts` in workers, `document.fonts` on the main thread). */
export async function loadHandFont(fonts: FontFaceSet): Promise<void> {
  for (const face of fonts) if (face.family.replace(/["']/gu, '') === 'CiterHand') return
  const bytes = Uint8Array.from(atob(HAND_FONT_WOFF_BASE64), c => c.charCodeAt(0))
  const face = new FontFace('CiterHand', bytes.buffer)
  await face.load()
  fonts.add(face)
}

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

const ctx2d = (c: AnyCanvas): Ctx => c.getContext('2d') as Ctx

function fontFor(run: GlyphRun, size: number, bold = run.bold === true): string {
  const family = run.font === 'math' ? FONT_FAMILIES.print : FONT_FAMILIES[run.font]
  return `${bold ? 'bold ' : ''}${size}px ${family}`
}

export class CanvasRenderer {
  readonly #canvas: AnyCanvas
  readonly #ctx: Ctx
  #theme: Theme
  /** The list being drawn has no chalk look ({@link DisplayList.plain}). */
  #plain = false
  /** Settled ink without grain, appended to incrementally. */
  #static: AnyCanvas | null = null
  /** `#static` with the grain applied once over all of it; recomputed whenever `#static` changes. */
  #grained: AnyCanvas | null = null
  #staticSig = ''
  #staticKeys: string[] = []
  #active: AnyCanvas | null = null
  #grain: CanvasPattern | null = null
  readonly #paths = new Map<string, Path2D>()
  readonly #assets = new Map<string, ImageBitmap | null | 'loading'>()
  readonly #options: CanvasRendererOptions

  constructor(canvas: AnyCanvas, options: CanvasRendererOptions = {}) {
    this.#canvas = canvas
    this.#ctx = ctx2d(canvas)
    this.#theme = options.theme ?? CHALK_THEME
    this.#options = options
  }

  get width(): number { return this.#canvas.width }
  get height(): number { return this.#canvas.height }

  /** Resize the backing store (device pixels). Drops cached layers. */
  resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width))
    const h = Math.max(1, Math.round(height))
    if (this.#canvas.width === w && this.#canvas.height === h) return
    this.#canvas.width = w
    this.#canvas.height = h
    this.#static = null
    this.#grained = null
    this.#active = null
    this.#staticSig = ''
  }

  setTheme(theme: Theme): void {
    this.#theme = theme
    this.#staticSig = ''
    this.#grain = null
  }

  /** Drop cached layers (hidden stage); they are rebuilt on the next frame. */
  releaseLayers(): void {
    this.#static = null
    this.#grained = null
    this.#active = null
    this.#staticSig = ''
    this.#paths.clear()
  }

  #path(d: string): Path2D {
    let p = this.#paths.get(d)
    if (p === undefined) {
      p = new Path2D(d)
      if (this.#paths.size > 4000) this.#paths.delete(this.#paths.keys().next().value!)
      this.#paths.set(d, p)
    }
    return p
  }

  #grainPattern(ctx: Ctx): CanvasPattern | null {
    if (this.#theme.grain <= 0 || this.#plain) return null
    if (this.#grain !== null) return this.#grain
    const size = 128
    const c = makeCanvas(size, size)
    const g = ctx2d(c)
    const rand = seeded(0x5eed)
    const image = g.createImageData(size, size)
    for (let i = 0; i < size * size; i += 1) {
      const r = rand()
      // Sparse specks remove ink; most pixels are untouched.
      const a = r < 0.16 ? 255 * (0.25 + rand() * 0.55) * this.#theme.grain : r < 0.3 ? 70 * this.#theme.grain : 0
      image.data[i * 4 + 3] = a
    }
    g.putImageData(image, 0, 0)
    this.#grain = ctx.createPattern(c as CanvasImageSource, 'repeat')
    return this.#grain
  }

  /** World → device transform for a camera rect, letterboxed. */
  #view(camera: DisplayList['camera']): { readonly s: number; readonly ox: number; readonly oy: number } {
    const s = Math.min(this.#canvas.width / camera[2], this.#canvas.height / camera[3])
    const ox = (this.#canvas.width - camera[2] * s) / 2 - camera[0] * s
    const oy = (this.#canvas.height - camera[3] * s) / 2 - camera[1] * s
    return { s, ox, oy }
  }

  #asset(key: string): ImageBitmap | null {
    const cached = this.#assets.get(key)
    if (cached === 'loading') return null
    if (cached !== undefined) return cached
    const load = this.#options.loadAsset
    if (load === undefined) { this.#assets.set(key, null); return null }
    this.#assets.set(key, 'loading')
    load(key).then(bitmap => { this.#assets.set(key, bitmap); this.#staticSig = ''; this.#options.onAssetReady?.() }, () => { this.#assets.set(key, null) })
    return null
  }

  #drawGlyphs(ctx: Ctx, op: Extract<DrawOp, { op: 'glyphs' }>, view: number): void {
    const run = op.run
    const full = Math.floor(op.reveal + 1e-9)
    const partial = op.reveal - full
    const count = Math.min(run.glyphs.length, partial > 0.001 ? full + 1 : full)
    if (count <= 0) return
    ctx.save()
    ctx.globalAlpha *= op.alpha
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    const font = fontFor(run, run.size)
    // Bold narrow glyphs are the plain face with an outline (see boldInk); only wide ones take the bold face.
    const plainFont = run.bold === true ? fontFor(run, run.size, false) : font
    let current = font
    ctx.font = font
    const jitter = seeded(op.seed)
    for (let i = 0; i < count; i += 1) {
      const g = run.glyphs[i]!
      if (g.d === undefined && g.ch.trim() === '') continue
      const color = inkCss(this.#theme, g.color ?? run.color)
      ctx.fillStyle = color
      const clip = i === full && partial > 0.001
      if (clip) {
        ctx.save()
        ctx.beginPath()
        const top = g.v !== undefined ? run.y + g.v[0] - 6 : run.y - run.size * 1.25
        const h = g.v !== undefined ? g.v[1] + 12 : run.size * 1.7
        ctx.rect(run.x + g.x - 3, top, (g.w + 3) * partial, h)
        ctx.clip()
      }
      // Small seeded offsets keep repeated letters from looking stamped.
      const dx = (jitter() - 0.5) * 0.8 / view
      const dy = (jitter() - 0.5) * 0.8 / view
      if (g.d !== undefined) {
        ctx.save()
        ctx.translate(run.x + dx, run.y + dy)
        if (g.alpha !== undefined) ctx.globalAlpha *= g.alpha
        ctx.fill(this.#path(g.d))
        ctx.restore()
      } else {
        const at = glyphText(run, g)
        const bold = run.bold === true && g.text === undefined ? boldInk(g.ch, run.size) : null
        // Text inside a formula has its own face, size and baseline.
        const want = g.text !== undefined ? `${at.bold ? 'bold ' : ''}${at.size}px ${at.family}` : bold !== null && !bold.face ? plainFont : font
        if (want !== current) { ctx.font = want; current = want }
        const cx = at.x + dx
        const cy = at.y + dy
        ctx.fillText(g.ch, cx, cy)
        if (bold !== null) {
          ctx.lineWidth = bold.outline
          ctx.strokeStyle = color
          ctx.strokeText(g.ch, cx, cy)
        }
      }
      if (clip) { ctx.restore(); current = '' }
    }
    ctx.restore()
  }

  #drawStroke(ctx: Ctx, op: Extract<DrawOp, { op: 'stroke' }>, view: number): void {
    if (op.prefix <= 0.0005) return
    const path = this.#path(op.d)
    const color = inkCss(this.#theme, op.color)
    ctx.save()
    ctx.globalAlpha *= op.alpha
    if (op.fill !== undefined && op.prefix >= 0.999) {
      ctx.globalAlpha *= op.fillAlpha ?? 0.22
      ctx.fillStyle = inkCss(this.#theme, op.fill)
      ctx.fill(path)
      ctx.globalAlpha /= op.fillAlpha ?? 0.22
    }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    const total = op.length + 1
    const shown = op.length * op.prefix
    if (op.dash) {
      const pattern: number[] = []
      let at = 0
      // Bounded: a degenerate, enormous stroke stops dashing after MAX_DASHES instead of building a huge pattern.
      const end = Math.min(shown, 24 * MAX_DASHES)
      while (at < end) { pattern.push(Math.min(14, end - at), 10); at += 24 }
      if (pattern.length > 0) pattern[pattern.length - 1] = total
      ctx.setLineDash(pattern.length > 0 ? pattern : [0, total])
    } else if (op.prefix < 0.999) ctx.setLineDash([shown, total])
    ctx.lineWidth = op.width
    ctx.stroke(path)
    if (this.#theme.grain > 0 && !this.#plain && op.alpha >= 0.99) {
      // A thinner second pass, offset by a seeded sub-pixel amount, roughens the edge like chalk.
      const rand = seeded(op.seed)
      ctx.globalAlpha *= 0.35
      ctx.lineWidth = op.width * 0.55
      ctx.translate((rand() - 0.5) * 1.6 / view, (rand() - 0.5) * 1.6 / view)
      ctx.stroke(path)
    }
    ctx.restore()
  }

  #drawOp(ctx: Ctx, op: DrawOp, view: number): void {
    switch (op.op) {
      case 'glyphs': this.#drawGlyphs(ctx, op, view); return
      case 'stroke': this.#drawStroke(ctx, op, view); return
      case 'fill': {
        ctx.save()
        ctx.globalAlpha *= op.alpha
        ctx.fillStyle = inkCss(this.#theme, op.color)
        ctx.fill(this.#path(op.d))
        ctx.restore()
        return
      }
      case 'image': {
        const bitmap = this.#asset(op.asset)
        const [x, y, w, h] = op.rect
        ctx.save()
        ctx.globalAlpha *= op.alpha
        if (bitmap === null) {
          ctx.strokeStyle = inkCss(this.#theme, 'dim')
          ctx.setLineDash([8, 8])
          ctx.lineWidth = 2
          ctx.strokeRect(x, y, w, h)
        } else {
          ctx.beginPath()
          ctx.rect(x, y, w * op.reveal, h)
          ctx.clip()
          ctx.drawImage(bitmap, x, y, w, h)
        }
        ctx.restore()
        return
      }
      case 'placeholder': {
        const [x, y, w, h] = op.rect
        ctx.save()
        ctx.globalAlpha *= op.alpha
        ctx.strokeStyle = inkCss(this.#theme, 'dim')
        ctx.setLineDash([10, 8])
        ctx.lineWidth = 2
        ctx.strokeRect(x, y, w, h)
        ctx.fillStyle = inkCss(this.#theme, 'dim')
        ctx.font = `24px ${FONT_FAMILIES.print}`
        ctx.textAlign = 'center'
        ctx.fillText(op.label, x + w / 2, y + h / 2)
        ctx.restore()
      }
    }
  }

  #drawElement(ctx: Ctx, el: ElementOp, view: number): void {
    ctx.save()
    if (el.erasedBefore !== undefined) {
      ctx.beginPath()
      ctx.rect(el.erasedBefore, -10_000, 40_000, 20_000)
      ctx.clip()
    }
    ctx.globalAlpha = el.alpha
    ctx.transform(el.sx, 0, 0, el.sy, el.tx, el.ty)
    for (const op of el.ops) this.#drawOp(ctx, op, view * Math.min(el.sx, el.sy))
    ctx.restore()
  }

  #applyGrain(ctx: Ctx, x: number, y: number, w: number, h: number): void {
    const pattern = this.#grainPattern(ctx)
    if (pattern === null || w <= 0 || h <= 0) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = pattern
    ctx.fillRect(x, y, w, h)
    ctx.restore()
  }

  #layer(which: 'static' | 'grained' | 'active'): AnyCanvas {
    const current = which === 'static' ? this.#static : which === 'grained' ? this.#grained : this.#active
    if (current !== null && current.width === this.#canvas.width && current.height === this.#canvas.height) return current
    const layer = makeCanvas(this.#canvas.width, this.#canvas.height)
    if (which === 'static') this.#static = layer
    else if (which === 'grained') this.#grained = layer
    else this.#active = layer
    return layer
  }

  /** Draw one frame. */
  render(list: DisplayList): RenderStats {
    const start = performance.now()
    const ctx = this.#ctx
    this.#plain = list.plain === true
    const { s, ox, oy } = this.#view(list.camera)
    const settled = list.elements.filter(e => e.settled)
    const active = list.elements.filter(e => !e.settled)
    const cameraSig = `${list.camera.join(',')}|${this.#canvas.width}x${this.#canvas.height}|${this.#theme.id}|${this.#plain}`
    const sigOf = (e: ElementOp) => `${e.key}#${e.rev}@${e.tx.toFixed(1)},${e.ty.toFixed(1)},${e.sx.toFixed(3)},${e.sy.toFixed(3)},${e.alpha.toFixed(3)}`
    const keys = settled.map(sigOf)
    let rebuilt = false
    const staticLayer = this.#layer('static')
    const sctx = ctx2d(staticLayer)
    const prefixOk = this.#staticSig === cameraSig && keys.length >= this.#staticKeys.length && this.#staticKeys.every((k, i) => keys[i] === k)
    let changed = false
    if (!prefixOk) {
      sctx.setTransform(1, 0, 0, 1, 0, 0)
      sctx.clearRect(0, 0, staticLayer.width, staticLayer.height)
      sctx.setTransform(s, 0, 0, s, ox, oy)
      for (const el of settled) this.#drawElement(sctx, el, s)
      this.#staticKeys = keys
      this.#staticSig = cameraSig
      rebuilt = true
      changed = true
    } else if (keys.length > this.#staticKeys.length) {
      sctx.setTransform(s, 0, 0, s, ox, oy)
      for (const el of settled.slice(this.#staticKeys.length)) this.#drawElement(sctx, el, s)
      this.#staticKeys = keys
      changed = true
    }
    // Grain is applied once to the whole settled ink, so appending in steps and drawing at once give equal pixels.
    const fresh = this.#grained === null || this.#grained.width !== staticLayer.width || this.#grained.height !== staticLayer.height
    const grained = this.#layer('grained')
    if (changed || fresh) {
      const gctx = ctx2d(grained)
      gctx.setTransform(1, 0, 0, 1, 0, 0)
      gctx.globalCompositeOperation = 'source-over'
      gctx.globalAlpha = 1
      gctx.clearRect(0, 0, grained.width, grained.height)
      gctx.drawImage(staticLayer as CanvasImageSource, 0, 0)
      this.#applyGrain(gctx, 0, 0, grained.width, grained.height)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    if (this.#options.transparent) ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height)
    else {
      ctx.fillStyle = this.#theme.background
      ctx.fillRect(0, 0, this.#canvas.width, this.#canvas.height)
    }
    ctx.drawImage(grained as CanvasImageSource, 0, 0)
    if (active.length > 0) {
      const layer = this.#layer('active')
      const actx = ctx2d(layer)
      actx.setTransform(1, 0, 0, 1, 0, 0)
      actx.clearRect(0, 0, layer.width, layer.height)
      actx.setTransform(s, 0, 0, s, ox, oy)
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (const el of active) {
        this.#drawElement(actx, el, s)
        x0 = Math.min(x0, el.box[0]); y0 = Math.min(y0, el.box[1]); x1 = Math.max(x1, el.box[0] + el.box[2]); y1 = Math.max(y1, el.box[1] + el.box[3])
      }
      const pad = 12
      this.#applyGrain(actx, x0 * s + ox - pad, y0 * s + oy - pad, (x1 - x0) * s + 2 * pad, (y1 - y0) * s + 2 * pad)
      ctx.drawImage(layer as CanvasImageSource, 0, 0)
    }
    ctx.setTransform(s, 0, 0, s, ox, oy)
    if (list.eraser !== null) this.#drawEraser(ctx, list.eraser.at, list.eraser.alpha)
    if (list.pointer !== null) this.#drawPointer(ctx, list.pointer)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    return { ms: performance.now() - start, active: active.length, cached: settled.length, rebuilt }
  }

  #drawPointer(ctx: Ctx, pointer: NonNullable<DisplayList['pointer']>): void {
    const [x, y] = pointer.at
    ctx.save()
    ctx.globalAlpha = pointer.alpha
    if (pointer.tap > 0) {
      ctx.beginPath()
      ctx.arc(x, y, 10 + pointer.tap * 18, 0, Math.PI * 2)
      ctx.strokeStyle = this.#theme.pointer
      ctx.lineWidth = 3
      ctx.globalAlpha = pointer.alpha * 0.6 * (1 - pointer.tap * 0.5)
      ctx.stroke()
      ctx.globalAlpha = pointer.alpha
    }
    ctx.translate(x, y)
    ctx.rotate(-35 * Math.PI / 180)
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 6
    ctx.shadowOffsetX = 2
    ctx.shadowOffsetY = 3
    ctx.fillStyle = this.#theme.pointer
    ctx.fill(this.#path(CHALK_STICK))
    ctx.shadowColor = 'transparent'
    ctx.globalAlpha = pointer.alpha * 0.5
    ctx.fillStyle = this.#theme.ink.dim
    ctx.fill(this.#path(CHALK_GRIP))
    ctx.restore()
  }

  #drawEraser(ctx: Ctx, at: readonly [number, number], alpha: number): void {
    const [x, y] = at
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = '#6b5b4b'
    ctx.beginPath()
    ctx.roundRect(x - 34, y - 60, 68, 120, 10)
    ctx.fill()
    ctx.fillStyle = '#cfc6b8'
    ctx.beginPath()
    ctx.roundRect(x - 34, y - 60, 20, 120, 8)
    ctx.fill()
    ctx.restore()
  }
}

/** Render one display list into a fresh offscreen canvas and encode it (frame capture for self-checks and export). */
export async function captureFrame(list: DisplayList, width: number, height: number, options: CanvasRendererOptions & { readonly type?: string } = {}): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height)
  const renderer = new CanvasRenderer(canvas, options)
  renderer.render(list)
  return canvas.convertToBlob({ type: options.type ?? 'image/png' })
}
