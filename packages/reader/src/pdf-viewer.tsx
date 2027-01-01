import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { anchor, litBoxes, pagePart } from './anchor.ts'
import type { ByteSource } from './bytes.ts'
import { PDF_PROJECTION, type Affine, type Anchor, type Box, type Fixed, type PageShard, type PdfInfo, type ReadingPlace } from './model.ts'
import { clamp, pdfInfo, type projectPage } from './pdf.ts'
import { pageLayout } from './passages.ts'
import { rasters, rotateBox, untilAborted } from './raster.ts'
import { asError, destination, useRows, useSelectionEmitter, type ReaderProps } from './window.ts'

type Runtime = typeof import('./browser-pdf.ts')
interface OpenBook { runtime: Runtime; doc: PDFDocumentProxy }
/** PNG in intrinsic orientation. `toPage` maps image UV to unrotated page UV. */
export interface Crop { anchor: Anchor; blob: Blob; width: number; height: number; toPage: Affine }
/** One explicitly requested crop, in original page UV. The owner must authorize the request before calling. */
export type PdfRenderer = (page: number, box: Box, detail: 'overview' | 'detail' | 'paper', signal: AbortSignal) => Promise<Crop>
/** Trusted offline distribution, not book-provided data. The host chooses how to load each resource. */
export interface BrowserPdfAssets {
  version: string
  workerSource: string | ((signal: AbortSignal) => Promise<string>)
  fetchBinary(kind: 'cmaps' | 'standard_fonts' | 'wasm', filename: string, signal: AbortSignal): Promise<Uint8Array>
}
/** Display dimensions in CSS pixels; angle includes intrinsic page rotation. */
export interface PageLayer {
  number: number; angle: number; width: number; height: number; text?: Box; columns?: Box[]
  /** Offset of the untrimmed raster relative to the visible paper, in CSS pixels. */
  origin: [number, number]; visible: number; visibleHeight: number
}

function textBounds(shard: PageShard): Box | undefined {
  if (!shard.runs.length || shard.quality === 'no-text') return
  let l = 1, t = 1, r = 0, b = 0
  for (const { box } of shard.runs) {
    l = Math.min(l, box[0]); t = Math.min(t, box[1]); r = Math.max(r, box[2]); b = Math.max(b, box[3])
  }
  return [l, t, r, b]
}
export interface PdfViewerProps extends ReaderProps {
  source: ByteSource
  assets: BrowserPdfAssets
  /** Reserve a right margin without changing the scroll viewport or allocating additional rasters. */
  gutter?: number
  /** Fit the indicated interval of unrotated page x-coordinates, expanded to include all page text. */
  trim?: { left: number; right: number }
  /** Sibling of the disposable text surface. Rendered only for mounted pages. */
  renderPage?(layer: PageLayer): ReactNode
  /** Set false on an inactive tab to destroy the document and worker. */
  active?: boolean
  zoom?: ReadingPlace['zoom']
  rotation?: ReadingPlace['rotation']
  /** Replace text selection with a single-page region picker. */
  region?: boolean
  onInfo?(info: PdfInfo): void
  onPaint?(page: number): void
  onTextError?(page: number): void
  /** Omit to receive only the region anchor without generating a preview. */
  onCrop?(crop: Crop): void
  /** Supplies an on-demand renderer only while this document is live. Pass a stable callback. */
  onRenderer?(renderer: PdfRenderer | undefined): void
}

interface Surface { root: HTMLElement; shard: PageShard; rotation: number }
function boxStyle([x, y, right, bottom]: Box): CSSProperties {
  return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${(right - x) * 100}%`, height: `${(bottom - y) * 100}%` }
}

/** Clip to text nodes, not Selection.toString(): a PDF run can be empty, synthetic or only partially selected. */
function capture(range: Range, surfaces: Map<number, Surface>, labels?: string[] | null): Fixed[] {
  const parts: Fixed[] = []
  for (const [page, { root, shard, rotation }] of [...surfaces].sort(([a], [b]) => a - b)) {
    if (!range.intersectsNode(root)) continue
    const bounds = root.getBoundingClientRect()
    let start = -1, end = 0, boxes: Box[] = []
    function finish() {
      if (start >= 0 && start < end && boxes.length) parts.push(pagePart(shard, { start, end }, boxes, labels?.[page - 1]))
      start = -1; boxes = []
    }
    const runs = new Map(shard.runs.map(run => [run.item, run]))
    for (const node of root.querySelectorAll<HTMLElement>('[data-run]')) {
      const text = node.firstChild
      if (!(text instanceof Text) || !range.intersectsNode(text)) continue
      const run = runs.get(Number(node.dataset.run))!
      const a = range.startContainer === text ? range.startOffset : 0
      const b = range.endContainer === text ? range.endOffset : text.length
      if (a >= b || !text.data.slice(a, b).trim()) continue
      const fragment = new Range()
      fragment.setStart(text, a); fragment.setEnd(text, b)
      const rect = fragment.getBoundingClientRect()
      const box = rotateBox([clamp((rect.left - bounds.left) / bounds.width), clamp((rect.top - bounds.top) / bounds.height),
        clamp((rect.right - bounds.left) / bounds.width), clamp((rect.bottom - bounds.top) / bounds.height)], -rotation)
      const prev = boxes.at(-1)
      if (prev && (box[1] < prev[1] - 0.05 || box[0] - prev[2] > 0.12 || prev[0] - box[2] > 0.12)) finish()
      if (start < 0) start = run.start + a
      end = run.start + b
      boxes.push(box)
    }
    finish()
  }
  return parts
}

function Region({ submit }: { submit(box: Box): void }) {
  const [box, setBox] = useState<Box>()
  const origin = useRef<[number, number] | undefined>(undefined)
  function point(e: PointerEvent): [number, number] {
    const r = e.currentTarget.getBoundingClientRect()
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]
  }
  function drag(e: PointerEvent): Box | undefined {
    if (!origin.current) return
    const [x, y] = origin.current, [u, v] = point(e)
    const rect: Box = [Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)]
    setBox(rect)
    return rect
  }
  function adjust(e: KeyboardEvent) {
    const rect: Box = box ?? [0.2, 0.2, 0.8, 0.8]
    if (e.key === 'Enter') { submit(rect); return }
    if (e.key === 'Escape') { setBox(undefined); return }
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const dx = (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')) * 0.005
    const dy = (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')) * 0.005
    const [a, b, c, d] = rect
    const x = e.shiftKey ? 0 : Math.max(-a, Math.min(dx, 1 - c))
    const y = e.shiftKey ? 0 : Math.max(-b, Math.min(dy, 1 - d))
    setBox([a + x, b + y, e.shiftKey ? Math.max(a + 0.01, clamp(c + dx)) : c + x,
      e.shiftKey ? Math.max(b + 0.01, clamp(d + dy)) : d + y])
  }
  return <div tabIndex={0} className="cr-region" role="group" aria-label="Select area" onKeyDown={adjust}
    onFocus={() => setBox(current => current ?? [0.2, 0.2, 0.8, 0.8])}
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); origin.current = point(e); setBox(undefined) }}
    onPointerMove={drag} onPointerCancel={() => { origin.current = undefined; setBox(undefined) }}
    onPointerUp={e => {
      const rect = drag(e); origin.current = undefined
      if (rect && rect[2] - rect[0] > 0.002 && rect[3] - rect[1] > 0.002) submit(rect)
    }}>{box && <div className="cr-box" style={boxStyle(box)} />}</div>
}

interface PageProps {
  open: OpenBook
  props: PdfViewerProps
  number: number
  top: number
  width: number
  height: number
  zoom: ReadingPlace['zoom']
  rotation: number
  priority: number
  surfaces: Map<number, Surface>
  measure(index: number, height: number): void
  /** Cited parts on this page. */
  highlight: Fixed[]
  pin(index: number): void
}

function Page(args: PageProps) {
  const { open, props, number, top, width, height, zoom, rotation, surfaces, measure, highlight, priority } = args
  const [page, setPage] = useState<PDFPageProxy>()
  const [layout, setLayout] = useState<Pick<PageLayer, 'text' | 'columns'>>()
  const [length, setLength] = useState<number>()
  const measured = useRef<PageShard | undefined>(undefined)
  const [error, setError] = useState<Error>()
  const [generation, setGeneration] = useState(0)
  const evicted = useRef(false)
  const current = useRef(args); current.current = args
  const root = useRef<HTMLDivElement>(null)
  const cache = useRef<Awaited<ReturnType<typeof projectPage>> | undefined>(undefined)
  const cropTask = useRef<AbortController | undefined>(undefined)
  useEffect(() => {
    let live = true
    open.doc.getPage(number).then(result => { if (live) setPage(result) }).catch(error => {
      if (live) { setError(asError(error)); current.current.props.onError?.(asError(error)) }
    })
    return () => { live = false; cropTask.current?.abort() }
  }, [open, number])
  const angle = ((page?.rotate ?? 0) + rotation) % 360
  const size = page?.getViewport({ scale: 1, rotation: angle })
  const trim = zoom === 'fit' && layout?.text && props.trim && props.trim.right > props.trim.left
    ? rotateBox([clamp(Math.min(props.trim.left, layout.text[0] - .01)), 0,
      clamp(Math.max(props.trim.right, layout.text[2] + .01)), 1], angle) : undefined
  const visibleX = trim ? trim[2] - trim[0] : 1, visibleY = trim ? trim[3] - trim[1] : 1
  const requested = zoom === 'fit' ? Math.max(1, width - 24) / ((size?.width ?? 612) * visibleX) : zoom * 96 / 72
  const scale = Math.min(requested, 12_000 / Math.max(size?.width ?? 612, size?.height ?? 792))
  const [fitted, setFitted] = useState<number>()
  useEffect(() => {
    if (!page || zoom !== 'fit') { setFitted(undefined); return }
    if (!fitted) { setFitted(scale); return }
    if (fitted === scale) return
    const timer = setTimeout(() => setFitted(scale), 100)
    return () => clearTimeout(timer)
  }, [page, zoom, fitted, scale])
  const paintedScale = zoom === 'fit' && fitted ? fitted : scale
  const ratio = scale / paintedScale
  const w = size ? size.width * scale : Math.max(1, width - 24), h = size ? size.height * scale : height - 12
  const shown = w * visibleX, shownHeight = h * visibleY
  const origin: [number, number] = trim ? [-w * trim[0], -h * trim[1]] : [0, 0]
  const whole: CSSProperties = { position: 'absolute', left: origin[0], top: origin[1], width: w, height: h }
  useLayoutEffect(() => {
    if (page && width && shownHeight > 0) measure(number - 1, shownHeight + 12)
  }, [page, number, width, shownHeight, measure])
  useEffect(() => {
    if (priority === 0 && evicted.current) setGeneration(g => g + 1)
  }, [priority])
  useEffect(() => {
    if (!page || !width) return
    const controller = new AbortController(), { signal } = controller
    evicted.current = false
    setError(undefined)
    const priority = current.current.priority
    void rasters.schedule(priority, signal, () => open.runtime.paint({
      doc: open.doc, page, surface: root.current!, scale: paintedScale, rotation: angle, cache, signal,
      priority: () => current.current.priority,
      onPaint: () => current.current.props.onPaint?.(number),
      onText: shard => {
        surfaces.set(number, { root: root.current!, shard, rotation: angle })
        if (measured.current !== shard) {
          measured.current = shard
          setLength(shard.text.length)
          const text = textBounds(shard)
          setLayout(text ? { text, ...(current.current.props.renderPage && { columns: pageLayout(shard).columns }) } : undefined)
        }
      },
      onTextError: () => current.current.props.onTextError?.(number),
      onEvict: () => { evicted.current = true; surfaces.delete(number); controller.abort() },
    })).catch(error => {
      if (!signal.aborted && priority !== 0 && asError(error).message === 'Raster budget exhausted') evicted.current = true
      else if (!signal.aborted) { setError(asError(error)); current.current.props.onError?.(asError(error)) }
    })
    return () => { controller.abort(); surfaces.delete(number) }
  }, [page, open, surfaces, number, paintedScale, angle, generation, !!width, priority === 3])
  function region(box: Box) {
    if (!page) return
    cropTask.current?.abort()
    const controller = cropTask.current = new AbortController()
    const original = rotateBox(box, -angle)
    const selection = anchor(props.edition, [{ kind: 'page', page: number, boxes: [original] }])
    props.onSelection?.(selection)
    if (!props.onCrop) return
    open.runtime.crop(open.doc, page, original, controller.signal).then(result => {
      if (!controller.signal.aborted) current.current.props.onCrop?.({ ...result, anchor: selection })
    }).catch(error => { if (!controller.signal.aborted) current.current.props.onError?.(asError(error)) })
  }
  return <div data-page={number} role="group" aria-label={String(number)} className="cr-page"
    onPointerDown={() => args.pin(number - 1)} style={{ top, width: shown, height: shownHeight, left: Math.max(12, (width - shown) / 2) }}>
    <div className="cr-clip"><div style={whole}>
      <div ref={root} className="cr-surface" style={ratio === 1 ? undefined : {
        width: w / ratio, height: h / ratio, transformOrigin: '0 0', transform: `scale(${ratio})`,
      }} />
      {highlight.flatMap(part => litBoxes(part, length)).map((box, i) => <div key={i} className="cr-box" style={boxStyle(rotateBox(box, angle))} />)}
    </div></div>
    {page && props.renderPage?.({ number, angle, width: w, height: h, origin, visible: shown, visibleHeight: shownHeight, ...layout })}
    {props.region && <div className="cr-clip"><div style={whole}><Region submit={region} /></div></div>}
    {error && <span role="alert" className="cr-error">{error.message}</span>}
  </div>
}

function Pages({ open, props }: { open: OpenBook; props: PdfViewerProps }) {
  const dest = destination(props)
  const place = dest && 'zoom' in dest ? dest : undefined
  const zoom = props.zoom ?? place?.zoom ?? 'fit', rotation = props.rotation ?? place?.rotation ?? 0
  const count = open.doc.numPages
  const index = typeof dest?.unit === 'number' && dest.unit <= count ? dest.unit - 1 : -1
  const overview = typeof zoom === 'number' && zoom < 0.5
  const state = useRows(props, count, 840, overview ? 11 : 5, 1, index, dest?.yFraction ?? 0, i => i + 1, zoom, rotation)
  const surfaces = useRef(new Map<number, Surface>()).current
  const [info, setInfo] = useState<PdfInfo>()
  const latest = useRef(props); latest.current = props
  useEffect(() => {
    const receive = props.onRenderer
    if (!receive) return
    const controller = new AbortController()
    receive(async (number, box, detail, request) => {
      const signal = AbortSignal.any([request, controller.signal])
      signal.throwIfAborted()
      if (!Number.isInteger(number) || number < 1 || number > count) throw new RangeError('Invalid page')
      const region = anchor(latest.current.edition, [{ kind: 'page', page: number, boxes: [box] }])
      const page = await untilAborted(open.doc.getPage(number), signal)
      const result = await open.runtime.crop(open.doc, page, box, signal, detail)
      return { ...result, anchor: region }
    })
    return () => { controller.abort(); receive(undefined) }
  }, [props.onRenderer, open, count])
  useEffect(() => {
    let live = true
    pdfInfo(open.doc).then(value => { if (live) { setInfo(value); latest.current.onInfo?.(value) } })
      .catch(error => { if (live) latest.current.onError?.(asError(error)) })
    return () => { live = false }
  }, [open])
  const highlight = dest && 'anchor' in dest ? dest.anchor : undefined
  const move = state.move
  useEffect(() => {
    const part = highlight?.parts[0]
    if (part?.kind !== 'page' || !part.boxes[0]) return
    let live = true
    open.doc.getPage(part.page).then(page => {
      if (!live) return
      const [x, y] = rotateBox(part.boxes[0]!, page.rotate + rotation)
      move(part.page - 1, Math.max(0, y - 0.08))
      const node = state.scroller.current!
      node.scrollLeft = Math.max(0, x * node.scrollWidth - node.clientWidth / 3)
    }).catch(error => { if (live) latest.current.onError?.(asError(error)) })
    return () => { live = false }
  }, [props.target?.revision, open, move])
  const emit = useSelectionEmitter(props.onSelection)
  function select() {
    state.setPin(undefined)
    const s = window.getSelection()
    if (props.region || !s?.rangeCount || s.isCollapsed) return emit()
    const range = s.getRangeAt(0)
    if (!state.scroller.current?.contains(range.commonAncestorContainer)) return
    try {
      const parts = capture(range, surfaces, info?.labels)
      if (parts.length) emit(anchor(props.edition, parts))
    } catch (error) { props.onError?.(asError(error)) }
  }
  return <div className="cr-reader cr-pdf" aria-label={props.ariaLabel ?? props.edition.title} role="region" tabIndex={0}
    ref={state.scroller} onScroll={state.scroll} onKeyDown={state.key} onKeyUp={select} onPointerUp={select}
    onPointerCancel={() => state.setPin(undefined)}>
    <div className="cr-track" style={{ height: state.heights.top(count) + 12 }}>
      {state.width > 0 && state.rows.map(i => <Page key={i} number={i + 1} props={props} open={open}
        highlight={highlight?.parts.filter((p): p is Fixed => p.kind === 'page' && p.page === i + 1) ?? []}
        priority={overview && i !== state.current ? 3 : i >= state.first && i <= state.last ? 0 : 2}
        width={Math.max(1, state.width - Math.max(0, props.gutter ?? 0))} height={state.heights.height(i)}
        top={state.heights.top(i) + 12} zoom={zoom} rotation={rotation} pin={state.setPin} surfaces={surfaces} measure={state.measure} />)}
    </div>
  </div>
}

function ActivePdf({ restore, ...props }: PdfViewerProps & { restore: ReadingPlace | undefined }) {
  const { source, assets, edition } = props
  const initial = useRef({ restore, revision: props.target?.revision })
  const [open, setOpen] = useState<OpenBook>()
  const [error, setError] = useState<Error>()
  const latest = useRef(props); latest.current = props
  const fail = useCallback((reason: unknown) => {
    setOpen(undefined); setError(asError(reason)); latest.current.onError?.(asError(reason))
  }, [])
  useEffect(() => {
    setOpen(undefined); setError(undefined)
    if (source.rendition !== edition.rendition || source.length !== edition.bytes || edition.projectionId !== PDF_PROJECTION) {
      fail(new Error('Wrong PDF rendition or projection')); return
    }
    const controller = new AbortController(), { signal } = controller
    const reject = (reason: unknown) => { if (!signal.aborted) { controller.abort(); fail(reason) } }
    const pinned: ByteSource = { length: source.length, rendition: source.rendition,
      read: (offset, length, signal) => latest.current.source.read(offset, length, signal) }
    import('./browser-pdf.ts').then(async runtime => {
      const doc = await runtime.openBrowserPdf(pinned, signal, reject, assets)
      if (doc.numPages !== edition.pageCount) throw new Error('PDF page count changed')
      if (!signal.aborted) setOpen({ runtime, doc })
    }).catch(reject)
    return () => controller.abort()
  }, [source.rendition, source.length, assets?.version, edition.rendition, edition.projectionId, edition.bytes, edition.pageCount, fail])
  if (error) return <div role="alert" className="cr-error">{error.message}</div>
  if (!open) return <div className="cr-reader" aria-busy="true" />
  const { restore: place, revision } = initial.current
  const target = place && revision === props.target?.revision ? { revision: revision ?? -1, place } : undefined
  return <Pages props={target ? { ...props, target } : props} open={open} />
}

/** Inline source objects are safe; byte identity is the revision, rendition and length, not a callback reference. */
export function PdfViewer(props: PdfViewerProps) {
  const [hidden, setHidden] = useState(false)
  const { edition, active = true } = props
  const key = `${edition.documentId}:${edition.revision}:${edition.rendition}`
  const last = useRef<{ key: string; revision: number | undefined; place: ReadingPlace } | undefined>(undefined)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const visibility = () => {
      clearTimeout(timer)
      if (document.hidden) timer = setTimeout(() => setHidden(true), 30_000)
      else setHidden(false)
    }
    visibility()
    document.addEventListener('visibilitychange', visibility)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visibility) }
  }, [])
  if (!active || hidden) return null
  const revision = props.target?.revision
  const restore = last.current?.key === key && last.current.revision === revision ? last.current.place : undefined
  return <ActivePdf key={key} {...props} restore={restore}
    onPlace={place => { last.current = { key, revision, place }; props.onPlace?.(place) }} />
}
