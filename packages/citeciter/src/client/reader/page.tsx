import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type SetStateAction,
  type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { FenceMathBlock } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { anchor, buildFlow, decodeFlow, PDF_ASSET_VERSION, resolvePage, type Anchor, type Box, type FlowBook, type ReadingPlace,
  type Unit } from '@citeciter/reader'
import { FlowViewer, PdfViewer, type BrowserPdfAssets, type Crop, type PageLayer, type PdfRenderer, type ReaderTarget } from '@citeciter/reader/react'
import '@citeciter/reader/reader.css'
import type { PaperNote, PaperPair, PaperSet } from '../../shared/paper.ts'
import { BYTE_WINDOW, READER_HANDLE_GONE, readerFormat, type ReaderEntryInfo, type ReaderInput, type ReaderResult, type ReaderRow } from '../../shared/reader.ts'
import { Button, IconButton, type Portal } from '../ui/controls.tsx'
import { BookIcon, PlusIcon } from '../ui/icons.tsx'
import { SearchIcon } from '../topic/icons.tsx'
import { CloseIcon, DeleteIcon, DocumentIcon, HighlightIcon, ReaderHeader, ReaderStatus, SelectionActions, StageHeader, type MenuItem, type Rail } from './chrome.tsx'
import type { ReaderClient } from './client.ts'
import type { ReaderEntry, ReaderHint } from './index.tsx'
import type { TopicFeeds } from '../topic-feed.ts'
import { topicTitle } from '../topic/title.ts'
import { linkedTopic, topicChoices } from './topic-choice.ts'
import { fresh, takeHint } from './hint.ts'
import { modelLabel, type ModelDirectorySnapshot } from '../model.ts'
import type { ReaderT } from './locale.ts'
import { lastRead, pdfLimit, selectionLabel, snippetParts, unitLabel, type PdfLimit } from './presentation.ts'
import { PaperBar, RunPanel, RunStatus, runInHeader, type RunWhere } from './paper/bar.tsx'
import { tokenCount } from './paper/words.ts'
import { CardText } from './paper/card-text.tsx'
import { Contents } from './paper/contents.tsx'
import { notePage, numbering, outlineDots, outlineRows, pairOrder, rowAt, stepMark, toneOf } from './paper/layout.ts'
import { CodeEmpty, CodePage, PairBody, verdictTone, type CodeContext } from './paper/code-view.tsx'
import { CodeStart, type Picked } from './paper/code-start.tsx'
import { Groups } from './paper/groups.tsx'
import { Outcome } from './paper/outcome.tsx'
import paperCss from './paper/paper.module.css'
import { usePaper } from './paper/use-paper.ts'
import { ALL, visible as shownBy } from './paper/visible.ts'
import { samePlace, unmarkedFrom, type ReadingFacts } from '../page/places.ts'
import { CardBody, markAt, PaperPage, reveal, Sheet, type CardContext } from './paper/view.tsx'
import css from './page.module.css'
import { newId } from '../new-id.ts'
import { unreachable } from '../streams.ts'

/** The Host closed this handle; the page opens the same input again. */
const handleGone = (failure: unknown): boolean => failure instanceof Error && failure.message.includes(READER_HANDLE_GONE)
/** The Host's words for a failure, so a refused action never shows only the general line. */
const reasonOf = (t: ReaderT, failure: unknown): string => {
  if (unreachable(failure)) return ` (${t('unreachable')})`
  const message = failure instanceof Error ? failure.message.trim() : ''
  return message === '' || message === 'Draft unavailable' ? '' : ` (${message.slice(0, 160)})`
}

interface Props {
  sourceId: string
  client: ReaderClient
  entry: ReaderEntry
  input: ReaderInput<'readerOpen'> | undefined
  /** A restored preview whose file this browser no longer knows: opened by a version that kept no path, or too long ago. */
  lost?: boolean
  destination: ReaderHint | undefined
  revision: number
  t: ReaderT
  portal: Portal
  title(name: string): void
  /** Model directory of the source conversation, for readable model names. */
  groups?: ModelDirectorySnapshot['groups'] | undefined
  /** Open a workspace file of the source conversation at a line. */
  openFile?: ((sourceId: string, path: string, line: number) => void) | undefined
  /** Open a Topic of the source conversation, such as the one a paper run writes into. */
  openTopic(sourceId: string, topicId: string): void
  /** Topic rows by source, for the reader's Topic button and menu. */
  feeds: TopicFeeds
  /** Drawn at the start of the paper controls: the page's stage switch. */
  leading?: ReactNode | undefined
  /** On the page's stage: one bar without library, file name or Topic chooser, and start panels beside the page. */
  stage?: boolean | undefined
  /** The page shown and what the conversation can offer next about it; told whenever it changes. */
  onReading?: ((facts: ReadingFacts) => void) | undefined
  /** A place lit from outside, such as a link in the answer under the pointer: its mark and card light up. */
  highlight?: Anchor | undefined
  /** The place of the mark or card under the pointer, in focus or open; `opened` when a click just opened it. */
  onPlace?: ((anchor: Anchor | undefined, opened: boolean) => void) | undefined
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
      let state = await client.call('importBegin', { requestId: newId(), format, name: file.name, size: file.size }, signal)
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
    {matches?.map(({ edition, progress, folder, readAt, indexing }) => {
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
            {progress.pending > 0 && (indexing ? <><small>{t('indexing')} {progress.indexed}/{progress.total}</small>
              <progress aria-label={t('indexing')} value={progress.indexed} max={progress.total} /></>
              : <small>{t('indexPart', { n: progress.indexed, total: progress.total })}</small>)}</span>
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

/** Where a hint turns the reader: to a passage, else to a page. */
function destinationTarget(hint: ReaderHint | undefined, revision: number): ReaderTarget | undefined {
  if (hint?.anchor) return { revision, anchor: hint.anchor }
  if (hint?.page) return { revision, unit: hint.page }
  return undefined
}
/** Reader widths where the layout changes: cards need a margin, the contents need room beside the page. */
const NARROW = 660, WIDE = 1200, CONTENTS = 208, SIDE = 300
/** Below this width the document's title needs the header's room, so the Topic button keeps only its icon; floats are at most 860. */
const TOPIC_ICON = 900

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

function Reader(props: Props & { document: ReaderEntryInfo; update(value: ReaderEntryInfo): void; reopen(): Promise<ReaderEntryInfo>
  /** The handle in use, current before the next render. */
  held: { readonly current: string | undefined } }) {
  const { client, document: info, t, entry, sourceId, update, portal } = props
  const { edition, handle } = info
  // The Host closes a peer's handles when its connection drops, and the reconnected page is a new peer. A call that
  // finds its handle gone waits for the page to open the same input again and runs once more with the new handle.
  const { reopen, held } = props
  const withHandle = useCallback(async <T,>(run: (handle: string) => Promise<T>): Promise<T> => {
    const used = held.current ?? handle
    try {
      return await run(used)
    } catch (failure: unknown) {
      if (!handleGone(failure)) throw failure
      return run(held.current !== undefined && held.current !== used ? held.current : (await reopen()).handle)
    }
  }, [reopen, held, handle])
  const call = useMemo((): ReaderClient['call'] => (method, input, signal) =>
    withHandle(current => client.call(method, ('handle' in input ? { ...input, handle: current } : input) as typeof input, signal)), [client, withHandle])
  /** Actions outlive a handle swap; only closing the reader cancels them. */
  const life = useRef<AbortController | undefined>(undefined)
  useEffect(() => {
    const controller = new AbortController()
    life.current = controller
    return () => controller.abort()
  }, [])
  const fixed = edition.layout === 'fixed'
  const [rail, setRail] = useState<Rail>()
  const [outline, setOutline] = useState<ReaderResult<'readerOutline'>>()
  const [flow, setFlow] = useState<FlowBook>()
  const [selection, setSelection] = useState<Anchor>()
  const [crop, setCrop] = useState<Crop>()
  const [region, setRegion] = useState(false)
  const [error, setError] = useState<string>()
  const [working, setWorking] = useState(false)
  const [searching, setSearching] = useState(false)
  const [rendered, setRendered] = useState(false)
  const [visible, setVisible] = useState<Unit>(1)
  const [zoom, setZoom] = useState<ReadingPlace['zoom']>(info.place?.zoom ?? 'fit')
  /** A zoom chosen here; until then the stage fits the page beside its cards. */
  const [zoomed, setZoomed] = useState(false)
  const [pageWide, setPageWide] = useState(0)
  const [rotation, setRotation] = useState<ReadingPlace['rotation']>(info.place?.rotation ?? 0)
  const [target, setTarget] = useState<ReaderTarget | undefined>(() => destinationTarget(fresh(props.destination), 1)
    ?? (info.place ? { revision: 1, place: info.place } : undefined))
  const [results, setResults] = useState<ReaderResult<'readerFind'>>()
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  const nav = useRef(1), seq = useRef(0), last = useRef<ReadingPlace | undefined>(info.place)
  const history = useRef<ReadingPlace[]>([])
  const [hasBack, setBack] = useState(false)
  const teaching = useSyncExternalStore(client.teaching.subscribe, client.teaching.getSnapshot)
  const [frameWidth, frameRef] = useWidth()
  const linked = useSyncExternalStore(client.links.subscribe, () => client.links.get(sourceId, edition.documentId))
  const deleted = useSyncExternalStore(client.links.subscribe, () => client.links.lost(sourceId, edition.documentId))
  const feed = props.feeds.get(sourceId)
  const topicList = useSyncExternalStore(feed.subscribe, () => feed.getSnapshot().topics)
  const topicRows = topicList.topics
  /** A deleted or archived Topic gives way to the Host's choice at once, and one quiet line says so. */
  const usable = useMemo(() => linkedTopic(topicRows, topicList.loaded, linked, deleted !== undefined), [topicRows, topicList.loaded, linked, deleted])
  const paper = usePaper(client, handle, sourceId, fixed, edition, usable.link, withHandle)
  const link = useCallback((topicId: string) => client.links.set(sourceId, edition.documentId, topicId), [client, sourceId, edition.documentId])
  const lossKey = usable.loss && `${usable.loss} ${linked ?? deleted}`
  const [quiet, setQuiet] = useState<string>()
  const topicRow = paper.topicId === undefined ? undefined : topicRows.find(row => row.topicId === paper.topicId)
  const topicName = paper.topicId === undefined ? undefined
    : topicTitle(topicRow ?? (paper.topic?.topicId === paper.topicId ? paper.topic : undefined), t('untitledTopic'))
  const where: RunWhere = { title: topicName, busy: topicRow?.running === true, useNew: paper.topicId === undefined ? undefined : () => link('new') }
  /** Where a draft goes: where the header says, so 问 Citer, 引用 and runs share one conversation; else a new Topic. */
  const draftTarget = (): true | { topicId: string } => paper.topicId ? { topicId: paper.topicId } : true
  const topicLink = { title: topicName ?? t('fresh'), topicId: paper.topicId, go: () => { if (paper.topicId) openTopic(paper.topicId) },
    choices: topicChoices(topicRows, paper.topicId, t('untitledTopic')), choose: link }
  const openTopic = (topicId: string) => props.openTopic(sourceId, topicId)
  /** A run's Topic lives in the conversation the run came from, which may not be this reader's. */
  const openRun = (set: PaperSet) => props.openTopic(set.origin?.sourceId ?? sourceId, set.topicId)
  const [active, setActive] = useState<string>()
  const [hovered, setHovered] = useState<string>()
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const [contentsOpen, setContentsOpen] = useState(true)
  const [mode, setMode] = useState<'read' | 'code'>(fresh(props.destination)?.code ? 'code' : 'read')
  // One margin crop per document, chosen from the first page with text and never changed, so pages do not jump.
  const [trim, setTrim] = useState<{ left: number; right: number } | null>()
  const onText = useCallback((text: Box, width: number) => setTrim(old => {
    if (old !== undefined) return old
    const pad = 24 / width, left = Math.max(0, text[0] - pad), right = Math.min(1, text[2] + pad)
    return right - left < 0.92 ? { left, right } : null
  }), [])
  const [picked, setPicked] = useState<Picked[]>([])
  const onStage = props.stage === true
  /** The start panel open beside the page on the stage. */
  const [side, setSideState] = useState<'notes' | 'code'>()
  /** The run that ended while this reader was open; the next choice lets it go. Older endings live in the run list. */
  const [endedHere, setEndedHere] = useState<string>()
  const writingHere = useRef(new Set<string>())
  const setSide = (value: SetStateAction<'notes' | 'code' | undefined>) => { setEndedHere(undefined); setSideState(value) }
  const codePanel = useId()
  const viewer = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null), searchField = useRef<HTMLInputElement>(null)
  const search = useRef<AbortController | undefined>(undefined)
  const runPanel = useRef<HTMLDivElement>(null)
  const current = useRef<AbortController | undefined>(undefined)
  const renderer = useRef<PdfRenderer | undefined>(undefined)
  const onRenderer = useCallback((render: PdfRenderer | undefined) => { renderer.current = render }, [])
  const bytes = useCallback((offset: number, length: number, signal: AbortSignal) => call('readerBytes', { handle, offset, length }, signal), [call, handle])
  const assets: BrowserPdfAssets = { version: PDF_ASSET_VERSION,
    workerSource: async signal => cachedWorker ??= new TextDecoder().decode(await call('readerAsset', { kind: 'worker', filename: 'pdf.worker.min.mjs' }, signal)),
    fetchBinary: (kind, filename, signal) => call('readerAsset', { kind, filename }, signal) }
  const remember = () => {
    if (last.current) { history.current = [...history.current.slice(-15), last.current]; setBack(true) }
  }
  const navigate = (unit: Unit) => { remember(); setTarget({ revision: ++nav.current, unit }); setRail(undefined) }
  const show = (anchor: Anchor) => { remember(); setTarget({ revision: ++nav.current, anchor }); setRail(undefined) }
  useEffect(() => {
    // Once: shown again after being hidden, the reader keeps its place and the Topic the user chose.
    const hint = takeHint(props.destination)
    if (!hint) return
    const next = destinationTarget(hint, ++nav.current)
    if (next) setTarget(next)
    if (hint.code) setMode('code')
    if (hint.topicId) link(hint.topicId)
  }, [props.revision])
  useEffect(() => {
    // Per edition: the calls find the newest handle themselves, so a handle swap keeps the outline and the text.
    const controller = new AbortController(), { signal } = controller
    current.current = controller
    function unavailable(failure: unknown) { if (!signal.aborted) setError(t('failed') + reasonOf(t, failure)) }
    call('readerOutline', { handle }, signal).then(setOutline).catch(unavailable)
    if (!fixed) {
      void (async () => {
        const data = new Uint8Array(edition.bytes)
        for (let i = 0; i < data.length; i += BYTE_WINDOW) data.set(await bytes(i, Math.min(BYTE_WINDOW, data.length - i), signal), i)
        signal.throwIfAborted()
        setFlow(buildFlow(decodeFlow(data), edition.format === 'text' ? 'text' : 'markdown'))
      })().catch(unavailable)
    }
    return () => { controller.abort(); search.current?.abort() }
  }, [call, fixed, edition.documentId, edition.revision])
  useEffect(() => {
    // Per handle: the follow ends with the handle; a handle lost with the connection is opened again, and this restarts.
    const controller = new AbortController(), { signal } = controller
    client.follow('readerFollow', { handle }, signal, job => {
      if (job.type === 'deleted') { setError(t('unavailable')); controller.abort(); return }
      if (job.type !== 'crop') return
      const render = renderer.current
      const png = render ? render(job.page, job.box, job.detail, signal).then(value => base64(value.blob)).catch((_failure: unknown) => null) : Promise.resolve(null)
      void png.then(value => call('readerCrop', { handle, jobId: job.jobId, png: value }, signal)).catch((_expired: unknown) => undefined)
    }).catch((failure: unknown) => {
      if (signal.aborted) return
      if (handleGone(failure)) void reopen().catch((_shownByPage: unknown) => undefined)
      else setError(t('failed') + reasonOf(t, failure))
    })
    return () => controller.abort()
  }, [client, handle, reopen])
  useEffect(() => {
    // Once per saved PDF without a cover: its first page, 240 px wide, for the home view's document card.
    if (!rendered || !fixed || info.transient || info.cover) return
    const controller = new AbortController(), { signal } = controller
    void (async () => {
      const render = renderer.current
      if (!render) return
      const bitmap = await createImageBitmap((await render(1, [0, 0, 1, 1], 'overview', signal)).blob)
      const canvas = document.createElement('canvas')
      canvas.width = 240; canvas.height = Math.max(1, Math.min(960, Math.round(bitmap.height * 240 / bitmap.width)))
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!png || signal.aborted) return
      await call('readerCoverPut', { documentId: edition.documentId, revision: edition.revision, base64: await base64(png) }, signal)
    })().catch((_noCover: unknown) => undefined /* A missing cover shows an icon; reading goes on. */)
    return () => controller.abort()
  }, [rendered, fixed, info.transient, info.cover, edition.documentId, edition.revision])
  function place(seen: ReadingPlace) {
    // The stage may fit the page beside its cards; what is kept is the zoom he chose.
    const place = { ...seen, zoom }
    last.current = place
    if (!info.transient) void call('readerPlace', { handle, place, seq: ++seq.current }).catch((_closed: unknown) => undefined)
  }
  const drawn = rendered || flow !== undefined
  useEffect(() => {
    // Opening counts as reading, also when he never scrolls: the library names and orders documents by it.
    if (!drawn) return
    const { documentId, revision, rendition } = edition
    place({ ...last.current ?? { documentId, revision, rendition, unit: flow?.unit(0) ?? 1, yFraction: 0, zoom, rotation }, updatedAt: Date.now() })
  }, [drawn])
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
    call('readerFind', { handle, query: { query: query.trim(), limit: 10 }, cursor: next }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setResults(result) })
      .catch((_failure: unknown) => { if (!controller.signal.aborted) setError(t('failedAction')) })
      .finally(() => { if (search.current === controller) setSearching(false) })
  }
  const selectedUnits = selection ? selectionLabel(t, flow, selection) : ''
  const preview = crop?.anchor === selection ? crop : undefined
  const regionSelected = !!selection && !selection.parts[0]?.quote
  async function act(intent: 'ask' | 'teach' | 'quote' | 'highlight' | 'save') {
    const signal = life.current?.signal
    if (!signal || working) return
    setWorking(true); setError(undefined)
    try {
      const saved = info.transient ? await call('readerSave', { handle }, signal) : info
      if (saved !== info) update(saved)
      if (!selection || intent === 'save') return
      const selected = anchor(saved.edition, selection.parts)
      if (intent === 'highlight') {
        const id = newId()
        const { notes } = await call('readerNote', { handle, id, expectedRev: 0,
          note: { id, anchor: selected, kind: note.trim() ? 'note' : 'highlight', body: note.trim(), rev: 0, updatedAt: Date.now() } }, signal)
        update({ ...saved, notes }); setTarget({ revision: ++nav.current, anchor: selected }); setNote(''); setRail('notes')
      } else {
        const png = preview ? await base64(preview.blob) : undefined
        const valid = await call('readerValidate', { handle, anchor: selected, png }, signal)
        if (intent === 'teach') {
          const request = await client.prepare(sourceId, valid, 'ask', draftTarget(), signal, selectedUnits)
          link(request.topicId)
          // The notice said why; the selection stays for another try.
          if (!await client.teach(request)) return
        } else link(await client.draft(sourceId, valid, intent, draftTarget(), signal, selectedUnits))
      }
      setSelection(undefined); setCrop(undefined); setRegion(false)
    } catch (failure) { if (!signal.aborted) setError((intent === 'ask' || intent === 'quote' ? t('issue') : t(intent === 'teach' ? 'teachIssue' : 'failedAction')) + reasonOf(t, failure)) }
    finally { setWorking(false) }
  }
  const openFind = () => { setRail('find'); searchField.current?.focus() }
  const page = typeof visible === 'number' ? visible : (flow?.index(visible) ?? 0) + 1
  const rows = useMemo(() => outlineRows(outline?.outline ?? []), [outline])
  const marks = paper.marks, code = paper.code
  // A writing comparison is followed even while put away, so it can be stopped.
  const codeLive = paper.groups.code.find(item => item.state === 'writing')
  const wide = frameWidth >= WIDE
  // 对照代码 is offered when the source has a working folder, or a comparison already exists.
  const canCode = fixed && (paper.groups.code.length > 0 || paper.folders.code || paper.folders.document?.code === true)
  const coding = canCode && mode === 'code'
  const marking = fixed && marks.sets.length > 0 && !coding
  const contents = fixed && wide && contentsOpen && !rail && rows.length > 0 && !coding
  const sideOpen = onStage && side !== undefined
  const room = frameWidth - (contents ? CONTENTS : 0) - (rail ? Math.min(frameWidth * 0.34, 260) : 0) - (sideOpen ? Math.min(SIDE, frameWidth * 0.46) : 0)
  const shownZoom = onStage && (marking || coding) && !zoomed ? 'fit' : zoom
  // At 700 px the page keeps about 400 px beside cards of 240 px, or about 340 px beside code cards of 280 px.
  const cards = coding ? Math.round(Math.min(680, Math.max(320, room * 0.46))) : marking ? (wide ? 360 : Math.round(Math.min(360, Math.max(260, room * 0.4)))) : 0
  // Below 660 px of room, or beside a page zoomed too wide for its cards, the page stands alone and the open card is a sheet.
  const compact = frameWidth > 0 && (room < NARROW || (shownZoom !== 'fit' && pageWide > 0 && pageWide + 24 + cards > room))
  const gutter = compact ? 0 : cards
  const dots = useMemo(() => outlineDots(rows, marks.notes), [rows, marks.notes])
  // Numbers run through the marks on screen in reading order, whichever run each page shows.
  const numbers = useMemo(() => numbering(marks.notes), [marks.notes])
  /** Pages some run of marks has read, whatever is shown. */
  const readPages = useMemo(() => new Set(shownBy(paper.groups.notes, 'notes', ALL).owner.keys()), [paper.groups.notes])
  // 重点 n counts what 重点 would show, also while the original page is on screen.
  const markCount = useMemo(() => {
    const back = shownBy(paper.groups.notes, 'notes', { ...paper.choice.notes, off: false })
    return (back.notes.length ? back : shownBy(paper.groups.notes, 'notes', ALL)).notes.length
  }, [paper.groups.notes, paper.choice.notes])
  const pairNumbers = useMemo(() => new Map(pairOrder(code.pairs).map((pair, i) => [pair.id, i + 1])), [code.pairs])
  async function paperDraft(note: PaperNote, explain: boolean) {
    const signal = life.current?.signal
    if (!signal || working || !marks.sets.length) return
    setWorking(true); setError(undefined)
    try {
      const valid = await call('readerValidate', { handle, anchor: note.place.anchor }, signal)
      const where = selectionLabel(t, flow, note.place.anchor)
      const prompt = explain ? t('explainPrompt', { title: note.title }) : undefined
      link(await client.draft(sourceId, valid, 'quote', draftTarget(), signal, where, prompt))
    } catch (failure) { if (!signal.aborted) setError(t('issue') + reasonOf(t, failure)) }
    finally { setWorking(false) }
  }
  async function keep(note: PaperNote) {
    const signal = life.current?.signal
    if (!signal || working) return
    setWorking(true); setError(undefined)
    try {
      const saved = info.transient ? await call('readerSave', { handle }, signal) : info
      const id = newId()
      const { notes } = await call('readerNote', { handle, id, expectedRev: 0, note: { id, anchor: anchor(saved.edition, note.place.anchor.parts),
        kind: 'note', body: `${note.title}\n${note.text}`, rev: 0, updatedAt: Date.now() } }, signal)
      update({ ...saved, notes })
      setKept(old => new Set(old).add(note.id))
    } catch (failure) { if (!signal.aborted) setError(t('failedAction') + reasonOf(t, failure)) }
    finally { setWorking(false) }
  }
  async function askPair(pair: PaperPair) {
    const signal = life.current?.signal
    if (!signal || working || !pair.place) return
    setWorking(true); setError(undefined)
    try {
      const valid = await call('readerValidate', { handle, anchor: pair.place.anchor }, signal)
      link(await client.draft(sourceId, valid, 'quote', draftTarget(), signal, selectionLabel(t, flow, pair.place.anchor)))
    } catch (failure) { if (!signal.aborted) setError(t('issue') + reasonOf(t, failure)) }
    finally { setWorking(false) }
  }
  async function pick() {
    const signal = life.current?.signal
    if (!signal || working || !selection || picked.length >= 12) return
    setWorking(true); setError(undefined)
    try {
      const saved = info.transient ? await call('readerSave', { handle }, signal) : info
      if (saved !== info) update(saved)
      const png = preview ? await base64(preview.blob) : undefined
      const valid = await call('readerValidate', { handle: saved.handle, anchor: anchor(saved.edition, selection.parts), png }, signal)
      const first = selection.parts[0]
      setPicked(old => [...old, { selectionId: valid.selectionId, label: selectedUnits, page: first?.kind === 'page' ? first.page : 1 }])
      setSelection(undefined); setCrop(undefined); setRegion(false); setMode('code')
      if (onStage) setSide('code')
      else requestAnimationFrame(() => document.getElementById(codePanel)?.showPopover())
    } catch (failure) { if (!signal.aborted) setError(t('failedAction') + reasonOf(t, failure)) }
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
  const placeOf = (id: string | undefined) => id === undefined ? undefined
    : coding ? code.pairs.find(pair => pair.id === id)?.place?.anchor : marking ? marks.notes.find(note => note.id === id)?.place.anchor : undefined
  // A link in the answer under the pointer lights the first mark on the same passage, as the pointer would.
  const { highlight, onPlace } = props
  const linkLit = useMemo(() => highlight === undefined ? undefined : coding ? code.pairs.find(pair => pair.place && samePlace(pair.place.anchor, highlight))?.id
    : marking ? marks.notes.find(note => samePlace(note.place.anchor, highlight))?.id : undefined, [highlight, coding, marking, code.pairs, marks.notes])
  const lit = hovered ?? linkLit
  const lastActive = useRef(active)
  useEffect(() => {
    const opened = active !== undefined && active !== lastActive.current
    lastActive.current = active
    onPlace?.(placeOf(hovered ?? active), opened)
  }, [hovered, active, coding, marking, onPlace])
  const renderPage = useCallback((layer: PageLayer) => {
    if (coding) return <CodePage {...layer} pairs={code.pairPages.get(layer.number)} numbers={pairNumbers} onText={onText} active={active} hovered={lit}
      gutter={gutter} context={codeContext} more={more} />
    if (!marking) return null
    return <PaperPage {...layer} notes={marks.pages.get(layer.number)} numbers={numbers} onText={onText} pending={marks.pending.get(layer.number)}
      active={active} hovered={lit} gutter={gutter} context={context} more={more} />
  }, [onText, coding, marking, marks, code, numbers, pairNumbers, active, lit, gutter, context, codeContext, more])
  const activeNote = active && marking ? marks.notes.find(note => note.id === active) : undefined
  const activePair = active && coding ? code.pairs.find(pair => pair.id === active) : undefined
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
      const order = pairOrder(code.pairs), at = order.findIndex(pair => pair.id === active)
      const pair = at >= 0 ? order[at + direction] : direction > 0 ? order.find(item => item.page >= page) : order.findLast(item => item.page <= page)
      if (!pair) return
      setActive(pair.id)
      const mark = viewer.current?.querySelector(`[data-mark="${CSS.escape(pair.id)}"]`)
      if (mark) reveal(mark, pair.id)
      else setTarget({ revision: ++nav.current, unit: pair.page, yFraction: 0 })
      return
    }
    const next = stepMark(marks.notes, active, page, direction)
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
  const again = fixed && paper.available && !coding && !paper.groups.notes.some(item => item.state === 'writing') && !runInHeader(paper.groups.notes)
  const contentsList = <Contents rows={rows} dots={dots} current={rowAt(rows, page, 2)} label={t('outline')}
    go={row => { go(row.first); if (!wide) setRail(undefined) }} />
  const common = { edition, ...(target && { target }), onVisible: setVisible, onPlace: place, onFind: openFind,
    onSelection(value: Anchor) { setSelection(value); setCrop(undefined); setError(undefined) },
    onError() { setError(t('failedAction')) } }
  const startNotes = () => { if (onStage) setSide('notes'); else runPanel.current?.showPopover() }
  const startCode = () => { if (onStage) setSide('code'); else document.getElementById(codePanel)?.showPopover() }
  const runProps = { t, view: marks, choice: paper.choice.notes, page, pageCount: edition.pageCount ?? 1, rows, plan: paper.plan, stop: paper.stop, open: openRun,
    start: async (pages: [number, number]) => {
      const saved = info.transient ? await call('readerSave', { handle }) : info
      if (saved !== info) update(saved)
      return paper.start(pages, t('language') === 'en' ? 'en' : 'zh', saved.edition)
    },
    groups: paper.groups.notes, toggle: (id: string, show: boolean) => paper.toggle('notes', id, show), solo: (id: string | undefined) => paper.solo('notes', id),
    remove: paper.remove, modelName: (model: { provider: string; model: string }) => modelLabel(model, props.groups), where }
  const tools = { t, portal, fixed, region, area: () => { setRegion(!region); setSelection(undefined); setCrop(undefined) }, zoom: shownZoom,
    setZoom: (value: ReadingPlace['zoom']) => { setZoomed(true); setZoom(value) },
    page, total: edition.pageCount ?? flow?.length, field, jump, rail: rail ?? (contents ? 'outline' as const : undefined),
    setRail: (value: Rail | undefined) => { if (value === undefined && contents) setContentsOpen(false); else if (value === 'outline' && wide && rows.length) { setRail(undefined); setContentsOpen(true) } else setRail(value) },
    previous: hasBack ? () => { const place = history.current.pop()!; setBack(!!history.current.length); setTarget({ revision: ++nav.current, place }) } : undefined,
    rotate: () => setRotation((rotation + 90) % 360 as typeof rotation) }
  const notesLive = paper.groups.notes.find(item => item.state === 'writing')
  /** On the stage the run's Topic is the conversation beside it; only a run of another Topic offers the way there. */
  const elsewhere = (set: PaperSet) => set.topicId === paper.topicId ? undefined : openRun
  /** After a stop or an error of a run seen writing here, the bar says how far it got and what it cost, until the next choice. */
  const ended = (set: PaperSet | undefined) => set && set.id === endedHere && (set.state === 'stopped' || set.state === 'failed') && <span className={paperCss.status} role="status">
    {[t(set.state === 'stopped' ? 'stopped' : 'runFailed', { done: set.done.length, total: set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1 }),
      ...set.tokens ? [t('runTokens', { n: tokenCount(t, set.tokens) })] : []].join(' · ')}
  </span>
  const unmarked = fixed && paper.available ? unmarkedFrom(page, edition.pageCount ?? 0, readPages) : undefined
  const stageExtra: MenuItem[] = []
  if (fixed && paper.available && !coding && paper.groups.notes.length > 0 && !notesLive) stageExtra.push({ label: t('paperAgain'), icon: <HighlightIcon />, action: startNotes })
  if (coding && paper.groups.code.length > 0 && !codeLive) stageExtra.push({ label: t('codeAgain'), icon: <HighlightIcon />, action: startCode })
  const codeStart = (close: (() => void) | undefined) => <CodeStart t={t} id={codePanel} side={close} page={page} pageCount={edition.pageCount ?? 1} rows={rows} folders={paper.folders} picked={picked}
        running={!!codeLive} where={where}
        clearPicked={() => setPicked([])} plan={paper.planCode} modelName={model => modelLabel(model, props.groups)}
        anchor={() => {
          // The button that opened the panel has focus after its click; the header is the fallback for a picked passage.
          const invoker = document.activeElement?.closest('[data-code-start]')
          if (invoker) return invoker
          const bar = viewer.current?.closest('[data-citer-reader]')?.querySelector('[data-citer-reader-bar]')
          return bar?.querySelector('[data-code-start]') ?? bar ?? null
        }}
        start={async request => {
          const saved = info.transient ? await call('readerSave', { handle }) : info
          if (saved !== info) update(saved)
          return paper.start(request.pages, t('language') === 'en' ? 'en' : 'zh', saved.edition, request)
        }}>
        <Groups t={t} sets={paper.groups.code} choice={paper.choice.code} view={code} toggle={(id, show) => paper.toggle('code', id, show)}
          solo={id => paper.solo('code', id)} remove={paper.remove} open={openRun} />
      </CodeStart>
  // A page zoomed past fit keeps its own width; measured once drawn, so cards that would not fit beside it become a sheet.
  useLayoutEffect(() => {
    setPageWide(shownZoom === 'fit' || !rendered ? 0 : Math.round(viewer.current?.querySelector('[data-page]')?.getBoundingClientRect().width ?? 0))
  }, [shownZoom, rendered, frameWidth, rotation])
  useEffect(() => {
    for (const set of [...paper.groups.notes, ...paper.groups.code]) {
      if (set.state === 'writing') writingHere.current.add(set.id)
      else if (writingHere.current.delete(set.id)) setEndedHere(set.id)
    }
  }, [paper.groups])
  const { onReading } = props
  useEffect(() => {
    onReading?.({ page, pageCount: fixed ? edition.pageCount ?? 0 : 0, unmarked, code: canCode })
  }, [onReading, page, fixed, edition.pageCount, unmarked?.[0], unmarked?.[1], canCode])
  // The newest run explains why it shows nothing or stopped early. An older ending is worth the room only while there is nothing else to see.
  const newest = coding ? code.newest : marking ? marks.newest : undefined, beside = coding ? code.pairs.length : marks.notes.length
  /** What the stage's bar says about a run: what it does while it writes, how it ended when it ended here. */
  const endedCode = ended(code.newest)
  const runLine = !fixed || !paper.available ? undefined
    : coding ? codeLive ? <RunStatus t={t} set={codeLive} stop={paper.stop} open={elsewhere(codeLive)} />
      : (endedCode || picked.length > 0) && <>{endedCode}{picked.length > 0 && <span className={paperCss.status}>{t('picked', { n: picked.length })}</span>}</>
    : notesLive ? <RunStatus t={t} set={notesLive} stop={paper.stop} open={elsewhere(notesLive)} /> : ended(marks.newest)
  return <div ref={frameRef} className={css.frame} data-citer-reader="">
    {onStage ? <StageHeader {...tools} leading={props.leading} extra={stageExtra} modes={fixed && paper.available && <>
      <div className={paperCss.segment} role="group" aria-label={t('stageMode')} data-citer-modes="">
        <button type="button" aria-pressed={!coding && !marking && side !== 'notes'} onClick={() => {
          setMode('read'); setActive(undefined); paper.original('notes', true); setSide(undefined)
        }}>{t('paperOriginal')}</button>
        <button type="button" aria-pressed={!coding && (marking || side === 'notes')} onClick={() => {
          setMode('read'); setActive(undefined)
          if (paper.groups.notes.length) { paper.original('notes', false); setSide(old => old === 'code' ? undefined : old) } else setSide('notes')
        }}>{t('paperMarks')}{markCount > 0 && <b>{markCount}</b>}</button>
        {canCode && <button type="button" aria-pressed={coding} onClick={() => {
          setMode('code'); setActive(undefined); setSide(paper.groups.code.length ? undefined : 'code')
        }}>{t('stageCode')}{code.pairs.length > 0 && <b>{code.pairs.length}</b>}</button>}
      </div>
    </>} status={runLine} />
    : <ReaderHeader {...tools} title={edition.title.split(/[\\/]/u).at(-1) || edition.title} library={() => entry.openLibrary(sourceId)}
      topic={topicLink} narrow={frameWidth > 0 && frameWidth < TOPIC_ICON}
      extra={again ? [{ label: t('paperAgain'), icon: <HighlightIcon />, action: startNotes }] : undefined}
      paper={(props.leading || (fixed && paper.available)) && <>{props.leading}{fixed && paper.available && <>{canCode && <div className={paperCss.segment} role="group">
        <button type="button" aria-pressed={!coding} onClick={() => { setMode('read'); setActive(undefined) }}>{t('modeRead')}</button>
        <button type="button" aria-pressed={coding} onClick={() => { setMode('code'); setActive(undefined) }}>{t('modeCode')}</button>
      </div>}{coding ? <div className={paperCss.bar}>
        {codeLive ? <RunStatus t={t} set={codeLive} stop={paper.stop} open={openRun} />
          : code.newest && <span className={paperCss.status} data-citer-status="">{codeSummary(code.pairs, t)}</span>}
        {picked.length > 0 && <span className={paperCss.status} data-citer-status="">{t('picked', { n: picked.length })}</span>}
        {(paper.groups.code.length > 0 || picked.length > 0) && !codeLive && <Button size="sm" popoverTarget={codePanel} data-code-start="">{t('codeStart')}</Button>}
      </div> : <PaperBar {...runProps} original={off => paper.original('notes', off)} panelRef={runPanel} />}</>}</>} />}
    {info.transient && <div className={css.row}><small>{t('transient')}</small><Button size="sm" disabled={working} onClick={() => void act('save')}>{t('save')}</Button></div>}
    {error && <div role="alert" className={css.error}>{error}<IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={() => setError(undefined)} /></div>}
    {paper.lost && <div role="alert" className={css.error}>{t('startLost')}
      <Button size="sm" onClick={() => openTopic(paper.lost!)}>{t('openTopic')}</Button>
      <IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={paper.dismissLost} /></div>}
    {lossKey && quiet !== lossKey && <div className={css.row} role="status"><small>{t(usable.loss === 'deleted' ? 'linkDeleted' : 'linkArchived',
      { next: topicName === undefined ? t('linkNextNew') : t('linkNext', { title: topicName }) })}</small>
      <IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={() => setQuiet(lossKey)} /></div>}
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
            void call('readerNote', { handle, id: item.id, note: null, expectedRev: item.rev }).then(result => update({ ...info, ...result }))
              .catch((_failure: unknown) => setError(t('failedAction')))
          }} />
        </div>) : <p className={css.muted}>{t('noNotes')}</p>)}
      </aside>}
      <div ref={viewer} className={css.viewer} data-over={hovered !== undefined && (marking || coding) ? '' : undefined} onScrollCapture={checkAway}
        onKeyDown={keys} onPointerMove={point} onPointerLeave={() => setHovered(undefined)} onClick={click}
        onFocusCapture={event => { const id = (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card; if (id) setHovered(id) }}
        onBlurCapture={event => { if (!(event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-card]'))) setHovered(undefined) }}>
        {fixed ? <PdfViewer {...common} source={{ length: edition.bytes, rendition: edition.rendition, read: bytes }} assets={assets}
          zoom={shownZoom} rotation={rotation} region={region} onPaint={() => setRendered(true)} onCrop={setCrop} onRenderer={onRenderer} onTextError={() => setError(t('noText'))}
          gutter={gutter} renderPage={renderPage} {...(trim && (marking || coding) && shownZoom === 'fit' && { trim })} />
          : flow ? <FlowViewer {...common} book={flow} renderMath={renderMath} /> : <ReaderStatus t={t} />}
        {fixed && !rendered && !error && <div className={css.loading}><ReaderStatus t={t} /></div>}
        {region && !selection && <div className={css.hint} role="status">{t('regionHint')}</div>}
        {coding && !paper.groups.code.length && rendered && side !== 'code' && <CodeEmpty t={t} panel={codePanel} width={compact ? undefined : gutter - 40}
          start={onStage ? () => setSide('code') : undefined} />}
        {rendered && newest && (beside === 0 || newest.id === endedHere) && <Outcome t={t} set={newest}
          width={compact || gutter < 260 || beside > 0 ? undefined : gutter - 40}
          again={() => coding ? startCode() : startNotes()} />}
      </div>
      {onStage && side === 'notes' && fixed && paper.available && <RunPanel {...runProps} side={() => setSide(undefined)} />}
      {onStage && side === 'code' && canCode && codeStart(() => setSide(undefined))}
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
    {canCode && !onStage && codeStart(undefined)}
    {selection && <div className={css.selection} data-citer-selection="">
      <div className={css.quote}>
        {preview && <Preview crop={preview} />}
        <div className={css.excerpt}>{regionSelected ? t(preview ? 'region' : 'regionPreparing') : selection.parts.map(p => p.quote?.exact).join('\n')}</div>
        <IconButton portal={portal} label={t('clear')} icon={<CloseIcon />} onClick={() => { setSelection(undefined); setCrop(undefined); setNote('') }} />
      </div>
      <small>{t(regionSelected ? 'areaSends' : 'selectionSends')}</small>
      <SelectionActions t={t} portal={portal} topic={topicLink} working={working} pending={regionSelected && !preview} note={note} setNote={setNote} act={act}
        teach={teaching} code={canCode ? () => void pick() : undefined} />
    </div>}
  </div>
}

/** A hidden or closed reader releases its handle and renderer; a citation navigation takes precedence over saved progress. */
export default function ReaderPage(props: Props) {
  const { input, client, t } = props
  const [document, setDocument] = useState<ReaderEntryInfo>()
  const [failed, setFailed] = useState<PdfLimit | boolean>(false)
  const [because, setBecause] = useState('')
  const [retry, setRetry] = useState(0)
  /** The handle open now, closed when the reader goes; a reopen replaces it. */
  const held = useRef<string | undefined>(undefined)
  const gone = useRef(false)
  const close = (handle: string) => { void client.call('readerClose', { handle }).catch((_disconnected: unknown) => undefined) }
  const latestInput = useRef(input)
  latestInput.current = input
  const reopening = useRef<Promise<ReaderEntryInfo> | undefined>(undefined)
  /**
   * Open the same input again after the Host lost the handle: the reader keeps its page, zoom, selection and cards and
   * only takes the new handle. A file that changed or went meanwhile ends in the failure view, which says so.
   */
  const reopen = useCallback((): Promise<ReaderEntryInfo> => reopening.current ??= (async () => {
    const current = latestInput.current
    if (!current) throw new Error('No document to open again')
    try {
      const value = await client.call('readerOpen', current)
      if (gone.current) { close(value.handle); return value }
      held.current = value.handle
      setDocument(old => old && old.edition.documentId === value.edition.documentId ? { ...value, place: old.place } : value)
      return value
    } catch (failure: unknown) {
      setBecause(reasonOf(t, failure))
      setFailed(pdfLimit(failure) ?? true)
      throw failure
    } finally {
      reopening.current = undefined
    }
  })(), [client])
  useEffect(() => {
    if (!input) return
    const controller = new AbortController()
    gone.current = false
    client.call('readerOpen', input, controller.signal).then(value => {
      if (controller.signal.aborted) close(value.handle)
      else { held.current = value.handle; props.title(value.edition.title.split(/[\\/]/u).at(-1) || value.edition.title); setDocument(value) }
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return
      setBecause(reasonOf(t, failure))
      setFailed(pdfLimit(failure) ?? true)
    })
    return () => { gone.current = true; controller.abort(); if (held.current) close(held.current); held.current = undefined }
  }, [client, retry])
  if (props.lost) return <ReaderStatus t={t} error reason={t('previewLost')}>
    <Button size="sm" variant="outline" onClick={() => props.entry.openLibrary(props.sourceId)}>{t('openLibrary')}</Button>
  </ReaderStatus>
  if (!input) return <Library {...props} />
  if (failed) return <ReaderStatus t={t} error reason={failed === true ? t('failed') + because : t(failed)}
    retry={failed === true ? () => { setFailed(false); setBecause(''); setRetry(v => v + 1) } : undefined} />
  return document ? <Reader {...props} document={document} update={setDocument} reopen={reopen} held={held} /> : <ReaderStatus t={t} />
}
