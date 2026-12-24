import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent,
  type PointerEvent } from 'react'
import { FenceMathBlock } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { anchor, buildFlow, decodeFlow, PDF_ASSET_VERSION, resolvePage, type Anchor, type Box, type FlowBook, type ReadingPlace,
  type Unit } from '@citeciter/reader'
import { FlowViewer, PdfViewer, type BrowserPdfAssets, type Crop, type PageLayer, type PdfRenderer, type ReaderTarget } from '@citeciter/reader/react'
import '@citeciter/reader/reader.css'
import type { PaperNote, PaperPair } from '../../shared/paper.ts'
import { BYTE_WINDOW, readerFormat, type ReaderEntryInfo, type ReaderInput, type ReaderResult, type ReaderRow } from '../../shared/reader.ts'
import { Button, IconButton, type Portal } from '../ui/controls.tsx'
import { BookIcon, PlusIcon } from '../ui/icons.tsx'
import { SearchIcon } from '../topic/icons.tsx'
import { CloseIcon, DeleteIcon, DocumentIcon, HighlightIcon, ReaderHeader, ReaderStatus, SelectionActions, type Rail } from './chrome.tsx'
import type { ReaderClient } from './client.ts'
import type { ReaderEntry } from './index.tsx'
import { modelLabel, type ModelDirectorySnapshot } from '../model.ts'
import type { ReaderT } from './locale.ts'
import { lastRead, pdfLimit, selectionLabel, snippetParts, unitLabel, type PdfLimit } from './presentation.ts'
import { PaperBar, runInHeader } from './paper/bar.tsx'
import { CardText } from './paper/card-text.tsx'
import { Contents } from './paper/contents.tsx'
import { notePage, numbering, outlineDots, outlineRows, pairOrder, rowAt, stepMark, toneOf } from './paper/layout.ts'
import { CodeEmpty, CodePage, PairBody, verdictTone, type CodeContext } from './paper/code-view.tsx'
import { CodeStart, type Picked } from './paper/code-start.tsx'
import { Groups } from './paper/groups.tsx'
import { Outcome } from './paper/outcome.tsx'
import paperCss from './paper/paper.module.css'
import { usePaper } from './paper/use-paper.ts'
import { CardBody, markAt, PaperPage, reveal, Sheet, type CardContext } from './paper/view.tsx'
import css from './page.module.css'

interface Props {
  sourceId: string
  client: ReaderClient
  entry: ReaderEntry
  input: ReaderInput<'readerOpen'> | undefined
  destination: Anchor | undefined
  revision: number
  t: ReaderT
  portal: Portal
  title(name: string): void
  /** Model directory of the source conversation, for readable model names. */
  groups?: ModelDirectorySnapshot['groups'] | undefined
  /** Open a workspace file of the source conversation at a line. */
  openFile?: ((sourceId: string, path: string, line: number) => void) | undefined
}

async function base64(blob: Blob) {
  const data = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(binary)
}

function Library({ client, sourceId, entry, t, portal }: Props) {
  const [rows, setRows] = useState<ReaderRow[]>()
  const [removing, setRemoving] = useState<string>()
  const [failed, setFailed] = useState<PdfLimit | boolean>(false)
  const [progress, setProgress] = useState<number>()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const upload = useRef<AbortController | undefined>(undefined)
  useEffect(() => {
    const controller = new AbortController()
    client.follow('library', {}, controller.signal, frame => {
      if (frame.type === 'baseline') setRows(frame.documents)
      else if (frame.type === 'remove') setRows(current => current?.filter(row => row.edition.documentId !== frame.documentId))
      else setRows(current => [frame.document, ...current?.filter(row => row.edition.documentId !== frame.document.edition.documentId) ?? []])
    }).catch((_streamFailure: unknown) => { if (!controller.signal.aborted) setFailed(true) })
    return () => { controller.abort(); upload.current?.abort() }
  }, [client])
  async function add(file: File) {
    const format = readerFormat(file.name)
    if (!format || upload.current) { setFailed(true); return }
    const controller = upload.current = new AbortController(), { signal } = controller
    setProgress(0); setFailed(false)
    let uploadId: string | undefined
    try {
      let state = await client.call('importBegin', { requestId: crypto.randomUUID(), format, name: file.name, size: file.size }, signal)
      uploadId = state.uploadId
      while (state.nextByte < file.size) {
        const offset = state.nextByte
        const bytes = await base64(file.slice(offset, offset + state.maxChunk))
        state = await client.call('importPut', { uploadId, offset, base64: bytes }, signal)
        if (state.nextByte <= offset || state.nextByte > file.size) throw new Error('Invalid upload acknowledgement')
        setProgress(Math.round(100 * state.nextByte / file.size))
      }
      const edition = await client.call('importFinish', { uploadId }, signal)
      uploadId = undefined
      if (!signal.aborted) entry.openDocument(sourceId, edition.documentId, edition.revision)
    } catch (failure) {
      if (uploadId) await client.call('importCancel', { uploadId }).catch((_disconnected: unknown) => undefined)
      if (!signal.aborted) setFailed(pdfLimit(failure) ?? true)
    } finally { upload.current = undefined; setProgress(undefined) }
  }
  const matches = rows?.filter(row => row.edition.title.toLowerCase().includes(query.toLowerCase()))
  return <div className={css.library} data-citer-library=""><div className={css.column}>
    <div className={css.libraryBar}><BookIcon /><strong>{t('library')}</strong>
      <input ref={input} type="file" accept=".pdf,.txt,.md,.markdown" hidden onChange={event => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void add(file)
      }} />
      {progress === undefined ? <Button variant="primary" size="sm" icon={<PlusIcon />} onClick={() => input.current?.click()}>{t('importFile')}</Button>
        : <Button size="sm" onClick={() => upload.current?.abort()}>{t('cancel')}</Button>}
    </div>
    {progress !== undefined && <div className={css.upload} role="status">
      <span>{t('uploading')} · {progress}%</span><progress max={100} value={progress} />
    </div>}
    {failed && <p role="alert" className={css.error}>{t(failed === true ? 'failedAction' : failed)}</p>}
    {rows?.length ? <>
      <label className={css.search}><SearchIcon /><input aria-label={t('searchBooks')} placeholder={t('searchBooks')} value={query} onChange={event => setQuery(event.target.value)} /></label>
      {!matches?.length && <p className={css.muted}>{t('none')}</p>}
    </> : !failed && (rows ? <div className={css.status}>
      <div className={css.symbol}><BookIcon /></div><strong>{t('emptyTitle')}</strong><p>{t('empty')}</p>
    </div> : <ReaderStatus t={t} message={t('loading')} />)}
    {matches?.map(({ edition, progress, folder, readAt }) => {
      // Older workspace imports may have a relative path as the title instead of a folder hint.
      const segments = edition.title.split(/[\\/]/u)
      const name = segments.at(-1) || edition.title
      const parent = folder ?? segments.at(-2)
      const format = edition.format === 'text' ? t('text') : edition.format === 'markdown' ? 'Markdown' : 'PDF'
      return <div key={edition.documentId} className={css.book}>
        {removing === edition.documentId ? <>
          <span>{t('confirm')}</span><Button size="sm" onClick={() => setRemoving(undefined)}>{t('cancel')}</Button>
          <Button variant="danger" size="sm" onClick={() => {
            void client.call('readerDelete', { documentId: edition.documentId, revision: edition.revision, confirm: edition.documentId })
              .catch((_failed: unknown) => setFailed(true)).finally(() => setRemoving(undefined))
          }}>{t('remove')}</Button>
        </> : <>
          <button type="button" className={css.bookOpen} onClick={() => entry.openDocument(sourceId, edition.documentId, edition.revision, undefined, name)}>
            <DocumentIcon /><span><strong title={name}>{name}</strong>
            <small>{[format, edition.pageCount && t(edition.pageCount === 1 ? 'onePage' : 'pageCount', { n: edition.pageCount }),
              parent, readAt && lastRead(t, readAt, Date.now())].filter(Boolean).join(' · ')}</small>
            {progress.pending > 0 && <><small>{t('indexing')} {progress.indexed}/{progress.total}</small>
              <progress aria-label={t('indexing')} value={progress.indexed} max={progress.total} /></>}</span>
          </button>
          <IconButton icon={<DeleteIcon />} portal={portal} label={t('remove')} onClick={() => setRemoving(edition.documentId)} />
        </>}
      </div>
    })}
    <p className={css.muted}>{t('disclosure')}</p>
  </div></div>
}

let cachedWorker: string | undefined

/** "3 处对应 · 1 处论文没写": lines of code the paper does not mention count once per pair. */
function codeSummary(pairs: readonly PaperPair[], t: ReaderT) {
  const matched = pairs.filter(pair => pair.verdict !== 'missing' && pair.verdict !== 'extra').length
  const extra = pairs.filter(pair => pair.verdict === 'extra' || pair.code.some(block => block.marks.some(mark => mark.part === undefined))).length
  return extra ? t('codeSummaryExtra', { n: matched, m: extra }) : t('codeSummary', { n: matched })
}
const renderMath = (tex: string) => <FenceMathBlock code={tex} />
/** Reader widths where the layout changes: cards need a margin, the contents need room beside the page. */
const NARROW = 760, WIDE = 1200, CONTENTS = 208

function useWidth() {
  const [width, setWidth] = useState(0)
  const observer = useRef<ResizeObserver | undefined>(undefined)
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect()
    if (!node) return
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)))
    observer.current.observe(node)
  }, [])
  return [width, ref] as const
}

function Preview({ crop }: { crop: Crop }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(crop.blob)
    setUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [crop])
  return <img className={css.preview} src={url} alt="" />
}

function Reader(props: Props & { document: ReaderEntryInfo; update(value: ReaderEntryInfo): void }) {
  const { client, document: info, t, entry, sourceId, update, portal } = props
  const { edition, handle } = info
  const fixed = edition.layout === 'fixed'
  const [rail, setRail] = useState<Rail>()
  const [outline, setOutline] = useState<ReaderResult<'readerOutline'>>()
  const [flow, setFlow] = useState<FlowBook>()
  const [selection, setSelection] = useState<Anchor>()
  const [crop, setCrop] = useState<Crop>()
  const [fresh, setFresh] = useState(false)
  const [region, setRegion] = useState(false)
  const [error, setError] = useState<string>()
  const [working, setWorking] = useState(false)
  const [searching, setSearching] = useState(false)
  const [rendered, setRendered] = useState(false)
  const [visible, setVisible] = useState<Unit>(1)
  const [zoom, setZoom] = useState<ReadingPlace['zoom']>(info.place?.zoom ?? 'fit')
  const [rotation, setRotation] = useState<ReadingPlace['rotation']>(info.place?.rotation ?? 0)
  const [target, setTarget] = useState<ReaderTarget | undefined>(() => props.destination ? { revision: 1, anchor: props.destination }
    : info.place ? { revision: 1, place: info.place } : undefined)
  const [results, setResults] = useState<ReaderResult<'readerFind'>>()
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  const nav = useRef(1), seq = useRef(0), last = useRef<ReadingPlace | undefined>(info.place)
  const history = useRef<ReadingPlace[]>([])
  const [hasBack, setBack] = useState(false)
  const [frameWidth, frameRef] = useWidth()
  const paper = usePaper(client, handle, sourceId, fixed)
  const [showing, setShowing] = useState(true)
  const [active, setActive] = useState<string>()
  const [hovered, setHovered] = useState<string>()
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const [contentsOpen, setContentsOpen] = useState(true)
  const [mode, setMode] = useState<'read' | 'code'>('read')
  // One margin crop per document, chosen from the first page with text and never changed, so pages do not jump.
  const [trim, setTrim] = useState<{ left: number; right: number } | null>()
  const onText = useCallback((text: Box, width: number) => setTrim(old => {
    if (old !== undefined) return old
    const pad = 24 / width, left = Math.max(0, text[0] - pad), right = Math.min(1, text[2] + pad)
    return right - left < 0.92 ? { left, right } : null
  }), [])
  const [picked, setPicked] = useState<Picked[]>([])
  const codePanel = useId()
  const viewer = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null), searchField = useRef<HTMLInputElement>(null)
  const search = useRef<AbortController | undefined>(undefined)
  const runPanel = useRef<HTMLDivElement>(null)
  const current = useRef<AbortController | undefined>(undefined)
  const renderer = useRef<PdfRenderer | undefined>(undefined)
  const onRenderer = useCallback((render: PdfRenderer | undefined) => { renderer.current = render }, [])
  const bytes = useCallback((offset: number, length: number, signal: AbortSignal) => client.call('readerBytes', { handle, offset, length }, signal), [client, handle])
  const assets: BrowserPdfAssets = { version: PDF_ASSET_VERSION,
    workerSource: async signal => cachedWorker ??= new TextDecoder().decode(await client.call('readerAsset', { kind: 'worker', filename: 'pdf.worker.min.mjs' }, signal)),
    fetchBinary: (kind, filename, signal) => client.call('readerAsset', { kind, filename }, signal) }
  const remember = () => {
    if (last.current) { history.current = [...history.current.slice(-15), last.current]; setBack(true) }
  }
  const navigate = (unit: Unit) => { remember(); setTarget({ revision: ++nav.current, unit }); setRail(undefined) }
  const show = (anchor: Anchor) => { remember(); setTarget({ revision: ++nav.current, anchor }); setRail(undefined) }
  useEffect(() => {
    if (props.destination) setTarget({ revision: ++nav.current, anchor: props.destination })
  }, [props.revision])
  useEffect(() => {
    const controller = new AbortController(), { signal } = controller
    current.current = controller
    function unavailable() { if (!signal.aborted) setError(t('failed')) }
    client.call('readerOutline', { handle }, signal).then(setOutline).catch(unavailable)
    client.follow('readerFollow', { handle }, signal, job => {
      if (job.type === 'deleted') { setError(t('unavailable')); controller.abort(); return }
      if (job.type !== 'crop') return
      const render = renderer.current
      const png = render ? render(job.page, job.box, job.detail, signal).then(value => base64(value.blob)).catch((_failure: unknown) => null) : Promise.resolve(null)
      void png.then(value => client.call('readerCrop', { handle, jobId: job.jobId, png: value }, signal)).catch((_expired: unknown) => undefined)
    }).catch(unavailable)
    if (!fixed) {
      void (async () => {
        const data = new Uint8Array(edition.bytes)
        for (let i = 0; i < data.length; i += BYTE_WINDOW) data.set(await bytes(i, Math.min(BYTE_WINDOW, data.length - i), signal), i)
        signal.throwIfAborted()
        setFlow(buildFlow(decodeFlow(data), edition.format === 'text' ? 'text' : 'markdown'))
      })().catch(unavailable)
    }
    return () => { controller.abort(); search.current?.abort() }
  }, [client, handle, fixed, bytes])
  function place(place: ReadingPlace) {
    last.current = place
    if (!info.transient) void client.call('readerPlace', { handle, place, seq: ++seq.current }).catch((_closed: unknown) => undefined)
  }
  function jump(event: FormEvent) {
    event.preventDefault()
    const raw = field.current!.value.trim()
    const unit = fixed ? resolvePage(raw.replace(/^:/u, ''), edition.pageCount!, outline?.labels, raw.startsWith(':'))
      : flow && Number.isInteger(+raw) && +raw > 0 && +raw <= flow.length ? flow.unit(+raw - 1) : undefined
    if (unit !== undefined) { navigate(unit); field.current!.value = ''; setError(undefined) }
    else setError(t('failedAction'))
  }
  function find(next?: string) {
    if (!query.trim()) return
    search.current?.abort()
    const controller = search.current = new AbortController()
    setSearching(true)
    client.call('readerFind', { handle, query: { query: query.trim(), limit: 10 }, cursor: next }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setResults(result) })
      .catch((_failure: unknown) => { if (!controller.signal.aborted) setError(t('failedAction')) })
      .finally(() => { if (search.current === controller) setSearching(false) })
  }
  const selectedUnits = selection ? selectionLabel(t, flow, selection) : ''
  const preview = crop?.anchor === selection ? crop : undefined
  const regionSelected = !!selection && !selection.parts[0]?.quote
  async function act(intent: 'ask' | 'quote' | 'highlight' | 'save') {
    const signal = current.current?.signal
    if (!signal || working) return
    setWorking(true); setError(undefined)
    try {
      const saved = info.transient ? await client.call('readerSave', { handle }, signal) : info
      if (saved !== info) update(saved)
      if (!selection || intent === 'save') return
      const selected = anchor(saved.edition, selection.parts)
      if (intent === 'highlight') {
        const id = crypto.randomUUID()
        const { notes } = await client.call('readerNote', { handle, id, expectedRev: 0,
          note: { id, anchor: selected, kind: note.trim() ? 'note' : 'highlight', body: note.trim(), rev: 0, updatedAt: Date.now() } }, signal)
        update({ ...saved, notes }); setTarget({ revision: ++nav.current, anchor: selected }); setNote(''); setRail('notes')
      } else {
        const png = preview ? await base64(preview.blob) : undefined
        const valid = await client.call('readerValidate', { handle, anchor: selected, png }, signal)
        await client.draft(sourceId, valid, intent, fresh, signal, selectedUnits)
      }
      setSelection(undefined); setCrop(undefined); setRegion(false)
    } catch (failure) { if (!signal.aborted) setError(intent === 'ask' || intent === 'quote' ? t('issue') : t('failedAction')) }
    finally { setWorking(false) }
  }
  const openFind = () => { setRail('find'); searchField.current?.focus() }
  const page = typeof visible === 'number' ? visible : (flow?.index(visible) ?? 0) + 1
  const rows = useMemo(() => outlineRows(outline?.outline ?? []), [outline])
  const set = paper.current
  const wide = frameWidth >= WIDE, compact = frameWidth > 0 && frameWidth < NARROW
  // 对照代码 is offered when the source has a working folder, or a comparison already exists.
  const canCode = fixed && (paper.groups.code.length > 0 || paper.folders.root !== null)
  const coding = canCode && mode === 'code'
  const marking = fixed && showing && !!set && !coding
  const contents = fixed && wide && contentsOpen && !rail && rows.length > 0 && !coding
  const room = frameWidth - (contents ? CONTENTS : 0) - (rail ? Math.min(frameWidth * 0.34, 260) : 0)
  // Cards are 320 px wide from 1,200 px on, narrower below; the page takes the rest.
  const gutter = coding && compact ? 0 : coding ? Math.round(Math.min(680, Math.max(400, room * 0.46)))
    : marking && !compact ? (wide ? 360 : Math.round(Math.min(360, Math.max(260, room * 0.3)))) : 0
  const dots = useMemo(() => outlineDots(rows, set && showing ? set.notes : []), [rows, set, showing])
  const numbers = useMemo(() => numbering(set?.notes ?? []), [set?.notes])
  const pairNumbers = useMemo(() => new Map(pairOrder(paper.code?.pairs ?? []).map((pair, i) => [pair.id, i + 1])), [paper.code?.pairs])
  async function paperDraft(note: PaperNote, explain: boolean) {
    const signal = current.current?.signal
    if (!signal || working || !set) return
    setWorking(true); setError(undefined)
    try {
      const valid = await client.call('readerValidate', { handle, anchor: note.place.anchor }, signal)
      const where = selectionLabel(t, flow, note.place.anchor)
      if (explain) await client.draft(sourceId, valid, 'quote', fresh, signal, where, t('explainPrompt', { title: note.title }))
      else await client.draft(sourceId, valid, 'quote', { topicId: set.topicId }, signal, where)
    } catch (failure) { if (!signal.aborted) setError(t('issue')) }
    finally { setWorking(false) }
  }
  async function keep(note: PaperNote) {
    const signal = current.current?.signal
    if (!signal || working) return
    setWorking(true); setError(undefined)
    try {
      const saved = info.transient ? await client.call('readerSave', { handle }, signal) : info
      const id = crypto.randomUUID()
      const { notes } = await client.call('readerNote', { handle, id, expectedRev: 0, note: { id, anchor: anchor(saved.edition, note.place.anchor.parts),
        kind: 'note', body: `${note.title}\n${note.text}`, rev: 0, updatedAt: Date.now() } }, signal)
      update({ ...saved, notes })
      setKept(old => new Set(old).add(note.id))
    } catch (failure) { if (!signal.aborted) setError(t('failedAction')) }
    finally { setWorking(false) }
  }
  async function askPair(pair: PaperPair) {
    const signal = current.current?.signal, code = paper.code
    if (!signal || working || !code || !pair.place) return
    setWorking(true); setError(undefined)
    try {
      const valid = await client.call('readerValidate', { handle, anchor: pair.place.anchor }, signal)
      await client.draft(sourceId, valid, 'quote', { topicId: code.topicId }, signal, selectionLabel(t, flow, pair.place.anchor))
    } catch (failure) { if (!signal.aborted) setError(t('issue')) }
    finally { setWorking(false) }
  }
  async function pick() {
    const signal = current.current?.signal
    if (!signal || working || !selection || picked.length >= 12) return
    setWorking(true); setError(undefined)
    try {
      const saved = info.transient ? await client.call('readerSave', { handle }, signal) : info
      if (saved !== info) update(saved)
      const png = preview ? await base64(preview.blob) : undefined
      const valid = await client.call('readerValidate', { handle: saved.handle, anchor: anchor(saved.edition, selection.parts), png }, signal)
      const first = selection.parts[0]
      setPicked(old => [...old, { selectionId: valid.selectionId, label: selectedUnits, page: first?.kind === 'page' ? first.page : 1 }])
      setSelection(undefined); setCrop(undefined); setRegion(false); setMode('code')
      requestAnimationFrame(() => document.getElementById(codePanel)?.showPopover())
    } catch (failure) { if (!signal.aborted) setError(t('failedAction')) }
    finally { setWorking(false) }
  }
  const latest = useRef({ paperDraft, keep, askPair }); latest.current = { paperDraft, keep, askPair }
  const labels = useMemo(() => ({ code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('footnotes') }), [t])
  const context = useMemo<CardContext>(() => ({ t, kept, busy: working,
    render: text => <CardText text={text} labels={labels} />,
    actions: {
      activate: setActive,
      ask: note => void latest.current.paperDraft(note, false),
      keep: note => void latest.current.keep(note),
      explain: note => void latest.current.paperDraft(note, true),
    } }), [t, kept, working, labels])
  const codeContext = useMemo<CodeContext>(() => ({ t, busy: working, activate: setActive,
    render: text => <CardText text={text} labels={labels} />,
    open: (path, line) => props.openFile?.(sourceId, path, line),
    ask: pair => void latest.current.askPair(pair) }), [t, working, labels, props.openFile, sourceId])
  const more = useCallback((ids: string[]) => setActive(ids[0]), [])
  const done = useMemo(() => new Set(set?.done), [set?.done])
  const renderPage = useCallback((layer: PageLayer) => {
    if (coding) return <CodePage {...layer} pairs={paper.pairPages.get(layer.number)} numbers={pairNumbers} onText={onText} active={active} hovered={hovered}
      gutter={gutter} context={codeContext} more={more} />
    if (!marking || !set) return null
    const pending = layer.number < set.pages[0] || layer.number > set.pages[1] || done.has(layer.number) ? undefined
      : set.state === 'writing' ? 'waiting' : 'skipped'
    return <PaperPage {...layer} notes={paper.pages.get(layer.number)} numbers={numbers} onText={onText} pending={pending}
      active={active} hovered={hovered} gutter={gutter} context={context} more={more} />
  }, [onText, coding, marking, set, done, paper.pages, paper.pairPages, numbers, pairNumbers, active, hovered, gutter, context, codeContext, more])
  const activeNote = active && !coding ? set?.notes.find(note => note.id === active) : undefined
  const activePair = active && coding ? paper.code?.pairs.find(pair => pair.id === active) : undefined
  useLayoutEffect(() => { if (active && !activeNote && !activePair) setActive(undefined) }, [active, activeNote, activePair])
  // Narrow readers show the open card in a sheet; when its mark leaves the screen, the sheet names its page.
  const [away, setAway] = useState(false)
  const checkAway = useCallback(() => {
    if (!compact || !active || !viewer.current) return
    const mark = viewer.current.querySelector(`[data-mark="${CSS.escape(active)}"]`)
    const box = viewer.current.getBoundingClientRect(), r = mark?.getBoundingClientRect()
    setAway(!r || r.bottom < box.top || r.top > box.bottom)
  }, [compact, active])
  useLayoutEffect(checkAway, [checkAway])
  function step(direction: 1 | -1) {
    if (coding) {
      const order = pairOrder(paper.code!.pairs), at = order.findIndex(pair => pair.id === active)
      const pair = at >= 0 ? order[at + direction] : direction > 0 ? order.find(item => item.page >= page) : order.findLast(item => item.page <= page)
      if (!pair) return
      setActive(pair.id)
      const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(pair.id)}"]`)
      if (mark) reveal(mark, pair.id)
      else setTarget({ revision: ++nav.current, unit: pair.page, yFraction: 0 })
      return
    }
    const next = set && stepMark(set.notes, active, page, direction)
    if (!next) return
    setActive(next.id)
    const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(next.id)}"]`)
    if (mark) { reveal(mark, next.id); return }
    const part = next.place.anchor.parts[0]
    if (part?.kind === 'page') setTarget({ revision: ++nav.current, unit: part.page, yFraction: Math.max(0, (part.boxes[0]?.[1] ?? 0) - 0.15) })
  }
  function keys(event: KeyboardEvent) {
    if (!(marking || coding) || event.ctrlKey || event.metaKey || event.altKey) return
    if ((event.target as Element).closest('input, textarea, select, [contenteditable=true], [role=dialog]')) return
    const key = event.key.toLowerCase()
    if (key === 'j' || key === 'k') { event.preventDefault(); step(key === 'j' ? 1 : -1) }
    else if (event.key === 'Escape' && active) setActive(undefined)
  }
  function point(event: PointerEvent) {
    if (!(marking || coding) || event.pointerType === 'touch') return
    const card = (event.target as Element).closest<HTMLElement>('[data-card]')
    const id = card ? card.dataset.card : markAt(event.target, event.clientX, event.clientY, hovered)
    if (id !== hovered) setHovered(id)
  }
  function click(event: MouseEvent) {
    if (!(marking || coding) || !window.getSelection()?.isCollapsed) return
    const id = markAt(event.target, event.clientX, event.clientY, active, true)
    if (id) setActive(id)
  }
  const go = (unit: Unit) => { remember(); setTarget({ revision: ++nav.current, unit }) }
  // With marks the header drops 看重点; the same panel opens from ⋯ under a name that says what it does.
  const again = fixed && paper.available && !coding && set?.state !== 'writing' && !runInHeader(set ?? paper.hiddenSet)
  const contentsList = <Contents rows={rows} dots={dots} current={rowAt(rows, page, 2)} label={t('outline')}
    go={row => { go(row.first); if (!wide) setRail(undefined) }} />
  const common = { edition, ...(target && { target }), onVisible: setVisible, onPlace: place, onFind: openFind,
    onSelection(value: Anchor) { setSelection(value); setCrop(undefined); setError(undefined) },
    onError() { setError(t('failedAction')) } }
  return <div ref={frameRef} className={css.frame} data-citer-reader="">
    <ReaderHeader t={t} portal={portal} title={edition.title.split(/[\\/]/u).at(-1) || edition.title} library={() => entry.openLibrary(sourceId)} fixed={fixed}
      extra={again ? [{ label: t('paperAgain'), icon: <HighlightIcon />, action: () => runPanel.current?.showPopover() }] : undefined}
      rail={rail ?? (contents ? 'outline' : undefined)}
      setRail={value => { if (value === undefined && contents) setContentsOpen(false); else if (value === 'outline' && wide && rows.length) { setRail(undefined); setContentsOpen(true) } else setRail(value) }}
      paper={fixed && paper.available && <>{canCode && <div className={paperCss.segment} role="group">
        <button type="button" aria-pressed={!coding} onClick={() => { setMode('read'); setActive(undefined) }}>{t('modeRead')}</button>
        <button type="button" aria-pressed={coding} onClick={() => { setMode('code'); setActive(undefined) }}>{t('modeCode')}</button>
      </div>}{coding ? <div className={paperCss.bar}>
        {paper.code && <span className={paperCss.status} data-citer-status="">{codeSummary(paper.code.pairs, t)}</span>}
        {picked.length > 0 && <span className={paperCss.status} data-citer-status="">{t('picked', { n: picked.length })}</span>}
        {(paper.code || picked.length > 0) && <Button size="sm" popoverTarget={codePanel} data-code-start="">{t('codeStart')}</Button>}
      </div> : <PaperBar t={t} set={set} hiddenSet={paper.hiddenSet} showing={showing} setShowing={setShowing} panelRef={runPanel}
        page={page} pageCount={edition.pageCount ?? 1} rows={rows} estimate={paper.estimate} stop={paper.stop}
        start={async pages => {
          const saved = info.transient ? await client.call('readerSave', { handle }) : info
          if (saved !== info) update(saved)
          return paper.start(pages, t('language') === 'en' ? 'en' : 'zh', saved.handle)
        }}
        groups={paper.groups.notes} view={topicId => paper.view('notes', topicId)}
        remove={paper.remove} modelName={model => modelLabel(model, props.groups)} />}</>}
      region={region} area={() => { setRegion(!region); setSelection(undefined); setCrop(undefined) }} zoom={zoom} setZoom={setZoom}
      page={page} total={edition.pageCount ?? flow?.length} field={field} jump={jump}
      previous={hasBack ? () => { const place = history.current.pop()!; setBack(!!history.current.length); setTarget({ revision: ++nav.current, place }) } : undefined}
      rotate={() => setRotation((rotation + 90) % 360 as typeof rotation)} />
    {info.transient && <div className={css.row}><small>{t('transient')}</small><Button size="sm" disabled={working} onClick={() => void act('save')}>{t('save')}</Button></div>}
    {error && <div role="alert" className={css.error}>{error}<IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={() => setError(undefined)} /></div>}
    <div className={css.body}>
      {contents && <aside className={css.contents}>{contentsList}</aside>}
      {rail && <aside className={css.rail}>
        <div className={css.row}><strong>{t(rail)}</strong><IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={() => setRail(undefined)} /></div>
        {rail === 'outline' && (rows.length ? contentsList : outline?.outline.length ? outline.outline.map(row =>
          <button key={row.id} className={css.link} data-child={!!row.parent} onClick={() => navigate(row.first)}>{row.title}</button>) : <p className={css.muted}>{t(outline ? 'noOutline' : 'loading')}</p>)}
        {rail === 'find' && <>
          <form className={css.row} onSubmit={e => { e.preventDefault(); find() }}>
            <input autoFocus maxLength={160} ref={searchField} className={css.field} value={query} placeholder={t('searchText')} aria-label={t('searchText')}
              onChange={e => { setQuery(e.target.value); setResults(undefined); search.current?.abort() }} />
            <IconButton portal={portal} type="submit" icon={<SearchIcon />} label={t('find')} disabled={!query.trim() || searching} />
          </form>
          {searching && <p className={css.muted} role="status">{t('loading')}</p>}
          {results && <>
            {results.coverage.pending > 0 ? <p className={css.muted}>{t('indexing')} {results.coverage.indexed}/{results.coverage.total}</p>
              : results.coverage.noText > 0 && <p className={css.muted}>{t(results.coverage.noText === 1 ? 'oneScan' : 'scan', { n: results.coverage.noText })}</p>}
            {!results.items.length && <p className={css.muted}>{t('none')}</p>}
            {results.items.map(hit => {
              const snippet = snippetParts(hit)
              return <button className={css.link} key={`${hit.unit}:${hit.match.start}`} onClick={() => hit.anchor ? show(hit.anchor) : navigate(hit.unit)}>
                <strong>{unitLabel(t, flow, hit.unit)}</strong>…{snippet.before}<mark>{snippet.match}</mark>{snippet.after}…
              </button>
            })}
            {results.next && <Button size="sm" onClick={() => find(results.next)}>{t('next')}</Button>}</>}
        </>}
        {rail === 'notes' && (info.notes.length ? info.notes.map(item => <div className={css.row} key={item.id}>
          <button className={css.link} onClick={() => show(item.anchor)}><strong>{selectionLabel(t, flow, item.anchor)}</strong>
            {item.body || item.anchor.parts[0]?.quote?.exact || t('region')}</button>
          <IconButton portal={portal} icon={<DeleteIcon />} label={t('remove')} onClick={() => {
            void client.call('readerNote', { handle, id: item.id, note: null, expectedRev: item.rev }).then(result => update({ ...info, ...result }))
              .catch((_failure: unknown) => setError(t('failedAction')))
          }} />
        </div>) : <p className={css.muted}>{t('noNotes')}</p>)}
      </aside>}
      <div ref={viewer} className={css.viewer} data-over={hovered !== undefined && (marking || coding) ? '' : undefined} onScrollCapture={checkAway}
        onKeyDown={keys} onPointerMove={point} onPointerLeave={() => setHovered(undefined)} onClick={click}>
        {fixed ? <PdfViewer {...common} source={{ length: edition.bytes, rendition: edition.rendition, read: bytes }} assets={assets}
          zoom={zoom} rotation={rotation} region={region} onPaint={() => setRendered(true)} onCrop={setCrop} onRenderer={onRenderer} onTextError={() => setError(t('noText'))}
          gutter={gutter} renderPage={renderPage} {...(trim && (marking || coding) && zoom === 'fit' && { trim })} />
          : flow ? <FlowViewer {...common} book={flow} renderMath={renderMath} /> : <ReaderStatus t={t} />}
        {fixed && !rendered && !error && <div className={css.loading}><ReaderStatus t={t} /></div>}
        {region && !selection && <div className={css.hint} role="status">{t('regionHint')}</div>}
        {coding && !paper.code && rendered && <CodeEmpty t={t} panel={codePanel} width={compact ? undefined : gutter - 40} />}
        {rendered && (coding ? paper.code : marking && set) && <Outcome t={t} set={(coding ? paper.code : set)!}
          width={compact || gutter < 260 || (coding ? paper.code?.pairs.length : set?.notes.length) ? undefined : gutter - 40}
          again={() => coding ? document.getElementById(codePanel)?.showPopover() : runPanel.current?.showPopover()} />}
      </div>
    </div>
    {coding && compact && activePair && <Sheet tone={verdictTone(activePair)} title={activePair.title} t={t} closeLabel={t('close')} step={step} close={() => setActive(undefined)}
      label={<span className={paperCss.kind} data-tone={verdictTone(activePair)}>{t(`verdict_${activePair.verdict}`)}</span>}
      number={pairNumbers.get(activePair.id) ?? 1} away={away ? t('pageNumber', { n: activePair.page }) : undefined}
      back={() => setTarget({ revision: ++nav.current, unit: activePair.page, yFraction: 0 })}>
      <PairBody pair={activePair} context={codeContext} />
    </Sheet>}
    {marking && compact && activeNote && <Sheet tone={toneOf(activeNote.kind)} title={activeNote.title} t={t} closeLabel={t('close')} step={step} close={() => setActive(undefined)}
      label={<span className={paperCss.kind}>{t(`kind_${activeNote.kind}`)}</span>}
      number={numbers.get(activeNote.id) ?? 1} away={away ? t('pageNumber', { n: notePage(activeNote) }) : undefined}
      back={() => {
        const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(activeNote.id)}"]`)
        if (mark) reveal(mark, activeNote.id)
        else setTarget({ revision: ++nav.current, unit: notePage(activeNote), yFraction: 0 })
      }}><CardBody note={activeNote} context={context} /></Sheet>}
    {canCode && <CodeStart t={t} id={codePanel} page={page} pageCount={edition.pageCount ?? 1} rows={rows} folders={paper.folders} picked={picked}
      clearPicked={() => setPicked([])} estimate={paper.estimateCode} modelName={model => modelLabel(model, props.groups)}
      anchor={() => {
        // The button that opened the panel has focus after its click; the header is the fallback for a picked passage.
        const invoker = document.activeElement?.closest('[data-code-start]')
        if (invoker) return invoker
        const bar = viewer.current?.closest('[data-citer-reader]')?.querySelector('[data-citer-reader-bar]')
        return bar?.querySelector('[data-code-start]') ?? bar ?? null
      }}
      start={async request => {
        const saved = info.transient ? await client.call('readerSave', { handle }) : info
        if (saved !== info) update(saved)
        return paper.start(request.pages, t('language') === 'en' ? 'en' : 'zh', saved.handle, request)
      }}>
      <Groups t={t} sets={paper.groups.code} shown={paper.code?.topicId} view={topicId => paper.view('code', topicId)} remove={paper.remove} />
    </CodeStart>}
    {selection && <div className={css.selection} data-citer-selection="">
      <div className={css.quote}>
        {preview && <Preview crop={preview} />}
        <div className={css.excerpt}>{regionSelected ? t('region') : selection.parts.map(p => p.quote?.exact).join('\n')}</div>
        <IconButton portal={portal} label={t('clear')} icon={<CloseIcon />} onClick={() => { setSelection(undefined); setCrop(undefined); setNote('') }} />
      </div>
      <small>{t('access', { where: selectedUnits })} · {t(regionSelected ? 'areaExcerpt' : 'excerpt')}</small>
      <SelectionActions t={t} portal={portal} fresh={fresh} setFresh={setFresh} working={working} pending={regionSelected && !preview} note={note} setNote={setNote} act={act}
        code={canCode ? () => void pick() : undefined} />
    </div>}
  </div>
}

/** A hidden or closed reader releases its handle and renderer; a citation navigation takes precedence over saved progress. */
export default function ReaderPage(props: Props) {
  const { input, client, t } = props
  const [document, setDocument] = useState<ReaderEntryInfo>()
  const [failed, setFailed] = useState<PdfLimit | boolean>(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!input) return
    const controller = new AbortController()
    let handle: string | undefined
    const close = (handle: string) => { void client.call('readerClose', { handle }).catch((_disconnected: unknown) => undefined) }
    client.call('readerOpen', input, controller.signal).then(value => {
      if (controller.signal.aborted) close(value.handle)
      else { handle = value.handle; props.title(value.edition.title.split(/[\\/]/u).at(-1) || value.edition.title); setDocument(value) }
    }).catch((failure: unknown) => { if (!controller.signal.aborted) setFailed(pdfLimit(failure) ?? true) })
    return () => { controller.abort(); if (handle) close(handle) }
  }, [client, retry])
  if (!input) return <Library {...props} />
  if (failed) return <ReaderStatus t={t} error reason={failed === true ? undefined : t(failed)}
    retry={failed === true ? () => { setFailed(false); setRetry(v => v + 1) } : undefined} />
  return document ? <Reader {...props} document={document} update={setDocument} /> : <ReaderStatus t={t} />
}
