import { useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import '../src/reader.css'
import { buildFlow, FLOW_PROJECTION, PDF_ASSET_VERSION, PDF_PROJECTION, rasterStats, resolvePage, textHash, type Anchor, type ByteSource, type Edition, type PdfInfo, type ReadingPlace } from '../src/index.ts'
import { FlowViewer, PdfViewer, type BrowserPdfAssets, type Crop, type PdfRenderer, type ReaderTarget } from '../src/react.ts'

const start = performance.now()
const meta = await fetch('/study.pdf', { method: 'HEAD' })
const rendition = meta.headers.get('etag')!.slice(1, -1)
const assets: BrowserPdfAssets = {
  version: PDF_ASSET_VERSION,
  workerSource: async () => (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw')).default,
  async fetchBinary(kind, filename, signal) {
    const response = await fetch(`/assets/${kind}/${encodeURIComponent(filename)}`, { signal })
    if (!response.ok) throw new Error(`Missing ${kind} resource`)
    return new Uint8Array(await response.arrayBuffer())
  },
}
const probe = {
  renderer: undefined as PdfRenderer | undefined,
  reads: 0, bytes: 0, first: 0, initialBytes: 0, selections: 0, errors: [] as string[],
  info: null as PdfInfo | null, selection: null as Anchor | null, crop: null as Crop | null,
  place: null as ReadingPlace | null, stats: rasterStats, paints: [] as { page: number; time: number }[],
}
Object.assign(window, { probe })
function onRenderer(renderer: PdfRenderer | undefined) { probe.renderer = renderer }
const source: ByteSource = {
  length: Number(meta.headers.get('content-length')), rendition,
  async read(offset, length, signal) {
    probe.reads++
    const response = await fetch('/study.pdf', { headers: { Range: `bytes=${offset}-${offset + length - 1}` }, signal })
    if (response.status !== 206 || response.headers.get('etag') !== `"${rendition}"`) throw new Error('Stale data')
    const data = new Uint8Array(await response.arrayBuffer())
    probe.bytes += data.length
    return data
  },
}
const pdf: Edition = { schema: 2, documentId: '00000000-0000-4000-a000-000000000001', revision: rendition, rendition,
  format: 'pdf', layout: 'fixed', title: 'Field notes', bytes: source.length, pageCount: 1000, importedAt: 0,
  projectionId: PDF_PROJECTION, outlineState: 'embedded' }
const markdown = '# Mechanics\n\nA **spring** &amp; mass. Potential energy $E = kx^2/2$ is positive.\n\n$$\nF = -kx\n$$\n\n|Term|Meaning|\n|-|-|\n|F|Force|\n|k|Stiffness|\n\n' +
  'Before ' + '**force** [law](#definition) `k` '.repeat(20) + 'after.\n\n' +
  Array.from({ length: 2000 }, (_, i) => `## Chapter ${i + 1}\n\nRepeat this experiment.`).join('\n\n')
const text = Array.from({ length: 50000 }, (_, i) => `Sample ${i + 1} : repeated phrase`).join('\r\n')
function math(tex: string, displayMode: boolean) {
  const html = katex.renderToString(tex, { displayMode, trust: false, maxExpand: 500, maxSize: 10, throwOnError: true })
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}
function Demo() {
  const [format, setFormat] = useState<'pdf' | 'markdown' | 'text'>('pdf')
  const [target, setTarget] = useState<ReaderTarget>()
  const [zoom, setZoom] = useState<ReadingPlace['zoom']>(1)
  const [rotation, setRotation] = useState<ReadingPlace['rotation']>(0)
  const [region, setRegion] = useState(false)
  const [active, setActive] = useState(!new URLSearchParams(location.search).has('closed'))
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('Select text or drag an area.')
  const [preview, setPreview] = useState<string>()
  const jump = useRef<HTMLInputElement>(null)
  const rev = useRef(0)
  const flow = useMemo(() => {
    if (format === 'pdf') return
    const body = format === 'markdown' ? markdown : text
    const hash = textHash(body)
    const edition: Edition = { ...pdf, format, layout: 'flow', bytes: new TextEncoder().encode(body).length,
      projectionId: FLOW_PROJECTION, pageCount: undefined, revision: hash, rendition: hash }
    return { edition, book: buildFlow(body, format) }
  }, [format])
  function go() {
    const s = jump.current!.value
    const number = flow ? Number(s) : resolvePage(s.replace(/^:/u, ''), 1000, probe.info?.labels, s.startsWith(':'))
    if (!number || number < 1 || number > (flow?.book.length ?? 1000)) { setStatus('Unknown location'); return }
    setTarget({ revision: ++rev.current, unit: flow ? flow.book.block(number - 1).unit : number })
    jump.current!.value = ''
  }
  const callbacks = {
    ...(target && { target }),
    onSelection(anchor: Anchor) {
      probe.selections++
      probe.selection = anchor
      setStatus(anchor.parts.map(p => p.quote?.exact ?? 'Selected area').join(' · '))
    },
    onError(error: Error) { probe.errors.push(error.message); setStatus(error.message) },
    onPlace(place: ReadingPlace) { probe.place = place },
    onFind() { setStatus('Find requested') },
    onVisible(unit: string | number) { setPage(typeof unit === 'number' ? unit : (flow?.book.index(unit) ?? 0) + 1) },
  }
  return <>
    <nav>
      <strong>Field notes</strong>
      <select aria-label="Format" value={format} onChange={e => {
        setFormat(e.target.value as typeof format); setTarget(undefined); setRegion(false); probe.selection = null
        setStatus('Select text or drag an area.')
        if (preview) URL.revokeObjectURL(preview)
        setPreview(undefined)
      }}><option value="pdf">PDF</option><option value="markdown">Markdown</option><option value="text">Text</option></select>
      <form onSubmit={e => { e.preventDefault(); go() }}>
        <input size={5} aria-label="Jump" placeholder={String(page)} ref={jump} /> / {flow?.book.length ?? 1000} <button>Go</button>
      </form>
      {!flow && <>
        <button onClick={() => setZoom(Math.max(0.25, (typeof zoom === 'number' ? zoom : 1) - 0.25))}>−</button>
        <button onClick={() => setZoom(zoom === 'fit' ? 1 : 'fit')}>{zoom === 'fit' ? '100%' : 'Fit'}</button>
        <button onClick={() => setZoom(Math.min(5, (typeof zoom === 'number' ? zoom : 1) + 0.25))}>+</button>
        <button onClick={() => setRotation((rotation + 90) % 360 as typeof rotation)}>Rotate</button>
        <button aria-pressed={region} onClick={() => setRegion(!region)}>Area</button>
        <button onClick={() => setActive(!active)}>{active ? 'Close' : 'Reopen'}</button>
      </>}
    </nav>
    <main>{flow ? <FlowViewer key={format} {...flow} {...callbacks} renderMath={math} /> :
      <PdfViewer {...callbacks} edition={pdf} source={{ ...source }} zoom={zoom} rotation={rotation} assets={assets} active={active} region={region} onRenderer={onRenderer}
        onTextError={page => probe.errors.push(`Text layer ${page} failed`)}
        onInfo={info => { probe.info = info }} onPaint={page => {
          if (!probe.first) { probe.first = performance.now() - start; probe.initialBytes = probe.bytes }
          probe.paints.push({ page, time: performance.now() })
        }} onCrop={crop => {
          probe.crop = crop
          if (preview) URL.revokeObjectURL(preview)
          setPreview(URL.createObjectURL(crop.blob))
        }} />}</main>
    <footer><button onClick={() => { if (probe.selection) setTarget({ revision: ++rev.current, anchor: probe.selection }) }}>Show source</button>
      <output>{status}</output>{preview && <img src={preview} alt="Crop" />}</footer>
  </>
}
createRoot(document.getElementById('demo')!).render(<Demo />)
