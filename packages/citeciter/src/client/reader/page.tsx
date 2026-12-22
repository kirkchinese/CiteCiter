import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { FenceMathBlock } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { anchor, buildFlow, decodeFlow, PDF_ASSET_VERSION, resolvePage, type Anchor, type FlowBook, type ReadingPlace,
  type Unit } from '@citeciter/reader'
import { FlowViewer, PdfViewer, type BrowserPdfAssets, type Crop, type PdfRenderer, type ReaderTarget } from '@citeciter/reader/react'
import '@citeciter/reader/reader.css'
import { BYTE_WINDOW, readerFormat, type ReaderEntryInfo, type ReaderInput, type ReaderResult, type ReaderRow } from '../../shared/reader.ts'
import { Button, IconButton, type Portal } from '../ui/controls.tsx'
import { BookIcon, PlusIcon } from '../ui/icons.tsx'
import { SearchIcon } from '../topic/icons.tsx'
import { CloseIcon, DeleteIcon, DocumentIcon, ReaderHeader, ReaderStatus, SelectionActions, type Rail } from './chrome.tsx'
import type { ReaderClient } from './client.ts'
import type { ReaderEntry } from './index.tsx'
import type { ReaderT } from './locale.ts'
import { lastRead, selectionLabel, snippetParts, unitLabel } from './presentation.ts'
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
  const [failed, setFailed] = useState(false)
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
      if (!signal.aborted) setFailed(true)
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
    {failed && <p role="alert" className={css.error}>{t('failedAction')}</p>}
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
const renderMath = (tex: string) => <FenceMathBlock code={tex} />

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
  const field = useRef<HTMLInputElement>(null), searchField = useRef<HTMLInputElement>(null)
  const search = useRef<AbortController | undefined>(undefined)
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
  const common = { edition, ...(target && { target }), onVisible: setVisible, onPlace: place, onFind: openFind,
    onSelection(value: Anchor) { setSelection(value); setCrop(undefined); setError(undefined) },
    onError() { setError(t('failedAction')) } }
  return <div className={css.frame} data-citer-reader="">
    <ReaderHeader t={t} portal={portal} title={edition.title.split(/[\\/]/u).at(-1) || edition.title} library={() => entry.openLibrary(sourceId)} fixed={fixed} rail={rail} setRail={setRail}
      region={region} area={() => { setRegion(!region); setSelection(undefined); setCrop(undefined) }} zoom={zoom} setZoom={setZoom}
      page={typeof visible === 'number' ? visible : (flow?.index(visible) ?? 0) + 1} total={edition.pageCount ?? flow?.length} field={field} jump={jump}
      previous={hasBack ? () => { const place = history.current.pop()!; setBack(!!history.current.length); setTarget({ revision: ++nav.current, place }) } : undefined}
      rotate={() => setRotation((rotation + 90) % 360 as typeof rotation)} />
    {info.transient && <div className={css.row}><small>{t('transient')}</small><Button size="sm" disabled={working} onClick={() => void act('save')}>{t('save')}</Button></div>}
    {error && <div role="alert" className={css.error}>{error}<IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={() => setError(undefined)} /></div>}
    <div className={css.body}>
      {rail && <aside className={css.rail}>
        <div className={css.row}><strong>{t(rail)}</strong><IconButton portal={portal} label={t('close')} icon={<CloseIcon />} onClick={() => setRail(undefined)} /></div>
        {rail === 'outline' && (outline?.outline.length ? outline.outline.map(row =>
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
      <div className={css.viewer}>
        {fixed ? <PdfViewer {...common} source={{ length: edition.bytes, rendition: edition.rendition, read: bytes }} assets={assets}
          zoom={zoom} rotation={rotation} region={region} onPaint={() => setRendered(true)} onCrop={setCrop} onRenderer={onRenderer} onTextError={() => setError(t('noText'))} />
          : flow ? <FlowViewer {...common} book={flow} renderMath={renderMath} /> : <ReaderStatus t={t} />}
        {fixed && !rendered && !error && <div className={css.loading}><ReaderStatus t={t} /></div>}
        {region && !selection && <div className={css.hint} role="status">{t('regionHint')}</div>}
      </div>
    </div>
    {selection && <div className={css.selection} data-citer-selection="">
      <div className={css.quote}>
        {preview && <Preview crop={preview} />}
        <div className={css.excerpt}>{regionSelected ? t('region') : selection.parts.map(p => p.quote?.exact).join('\n')}</div>
        <IconButton portal={portal} label={t('clear')} icon={<CloseIcon />} onClick={() => { setSelection(undefined); setCrop(undefined); setNote('') }} />
      </div>
      <small>{t('access', { where: selectedUnits })} · {t(regionSelected ? 'areaExcerpt' : 'excerpt')}</small>
      <SelectionActions t={t} portal={portal} fresh={fresh} setFresh={setFresh} working={working} pending={regionSelected && !preview} note={note} setNote={setNote} act={act} />
    </div>}
  </div>
}

/** A hidden or closed reader releases its handle and renderer; a citation navigation takes precedence over saved progress. */
export default function ReaderPage(props: Props) {
  const { input, client, t } = props
  const [document, setDocument] = useState<ReaderEntryInfo>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!input) return
    const controller = new AbortController()
    let handle: string | undefined
    const close = (handle: string) => { void client.call('readerClose', { handle }).catch((_disconnected: unknown) => undefined) }
    client.call('readerOpen', input, controller.signal).then(value => {
      if (controller.signal.aborted) close(value.handle)
      else { handle = value.handle; props.title(value.edition.title.split(/[\\/]/u).at(-1) || value.edition.title); setDocument(value) }
    }).catch((_failed: unknown) => { if (!controller.signal.aborted) setFailed(true) })
    return () => { controller.abort(); if (handle) close(handle) }
  }, [client, retry])
  if (!input) return <Library {...props} />
  if (failed) return <ReaderStatus t={t} error retry={() => { setFailed(false); setRetry(v => v + 1) }} />
  return document ? <Reader {...props} document={document} update={setDocument} /> : <ReaderStatus t={t} />
}
