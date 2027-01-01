/** The home view of the page: an ask field, the library with covers, and the Topics of every conversation. */
import { type ComponentType, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicsFrame, TopicSummary } from '../../../shared/protocol.ts'
import type { ReaderResult, ReaderRow } from '../../../shared/reader.ts'
import { failureText } from '../../streams.ts'
import { SearchIcon } from '../../topic/icons.tsx'
import { BoardIcon, ChevronDownIcon, Glyph } from '../../ui/icons.tsx'
import { ALONE, type PageConversation, type PageServices, type PageViewProps } from '../contract.ts'
import { useFeed } from './feed.ts'
import { compactNumber, documentOrder, foldTopics, listedTopics, moment, NO_TOPICS, readerOf, topicParts, type AllTopics, type TopicPart } from './rows.ts'
import css from './home.module.css'

export { dictionaries } from './locale.ts'
export const namespace = 'citeciterHome'

type T = TranslateNS<'citeciterHome' | 'citeciter'>
type Props = PageViewProps<'citeciterHome'>
type LibraryFrame = ReaderResult<'library'>
type Library = ReadonlyMap<string, ReaderRow>

/** Topics shown before the list grows on scroll. */
const PAGE = 50
const DOC_MIN = 212
const DOC_GAP = 16
const DOC_MIN_NARROW = 150
const DOC_GAP_NARROW = 12
/** Width of the document grid below which the view's 560 px container query applies (560 minus 2 × 12 padding). */
const NARROW = 536

function foldLibrary(state: Library, frame: LibraryFrame): Library {
  if (frame.type === 'baseline') return new Map(frame.documents.map(row => [row.edition.documentId, row]))
  const next = new Map(state)
  if (frame.type === 'upsert') next.set(frame.document.edition.documentId, frame.document)
  else next.delete(frame.documentId)
  return next
}

function FileIcon() {
  return <Glyph><path d="M4 1.8h5l3 3v9.4H4z" /><path d="M9 1.8v3h3M6 8.4h4M6 10.8h4" /></Glyph>
}

function CodeIcon() {
  return <Glyph><path d="m5.6 4.6-3.4 3.4 3.4 3.4M10.4 4.6l3.4 3.4-3.4 3.4" /></Glyph>
}

function SendIcon() {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M8 13V3M3.8 7.2 8 3l4.2 4.2" /></svg>
}

const PART_ICON: Record<TopicPart, ComponentType> = { document: FileIcon, board: BoardIcon, changes: CodeIcon }

function conversationTitle(conversation: PageConversation | undefined, t: T): string {
  return conversation === undefined ? '' : conversation.title.trim() || t('home.untitledConversation')
}

function isFileDrag(event: DragEvent): boolean {
  return [...event.dataTransfer.types].includes('Files')
}

/**
 * The question being asked and the conversation he picked for it, kept outside the field: asking shows the new Topic at
 * once, which unmounts the home, and both must come back if the draft never reached a composer, with the reason in
 * `failure`. Cleared once it did.
 */
const asking = createSnapshotStore<{ readonly text: string; readonly busy: boolean; readonly chosen?: string; readonly failure?: string }>({ text: '', busy: false })

function Ask({ t, origin, ask, importDocument, conversations }: Props & { conversations: readonly PageConversation[] }) {
  const { text, busy, chosen, failure } = useSyncExternalStore(asking.subscribe, asking.getSnapshot)
  const [drop, setDrop] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const listed = (id: string | undefined): string | undefined => id !== undefined && conversations.some(c => c.id === id) ? id : undefined
  const source = chosen === ALONE ? ALONE : listed(chosen) ?? listed(origin) ?? ALONE
  const current = conversations.find(c => c.id === source)
  // The reason belongs to the text that was not sent; it goes with the first change to it.
  const write = (text: string): void => {
    const { failure: _told, ...rest } = asking.getSnapshot()
    asking.set({ ...rest, text })
  }
  const send = async (): Promise<void> => {
    const body = text.trim()
    if (asking.getSnapshot().busy || body === '') return
    asking.set({ text, busy: true, chosen: source })
    const failure = await ask(source, body).catch((error: unknown) => failureText(error))
    const now = asking.getSnapshot()
    asking.set(failure !== undefined ? { ...now, busy: false, failure } : now.text === text ? { text: '', busy: false } : { ...now, busy: false })
  }
  const open = async (file: File | undefined): Promise<void> => {
    if (file !== undefined) await importDocument(source, file)
  }
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void send()
  }
  return <div className={css.ask} data-drop={drop || undefined} data-citeciter-home-ask=""
    onDragOver={event => { if (!isFileDrag(event)) return; event.preventDefault(); setDrop(true) }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(false) }}
    onDrop={event => {
      if (!isFileDrag(event)) return
      event.preventDefault()
      setDrop(false)
      void open(event.dataTransfer.files[0])
    }}>
    <textarea value={text} rows={1} aria-label={t('home.askLabel')} placeholder={t('home.askPlaceholder')} maxLength={20_000}
      onChange={event => { write(event.target.value) }} onKeyDown={keys} />
    {failure !== undefined && <p className={css.unsent} role="alert" data-citeciter-unsent="">{t('home.unsent', { reason: failure })}</p>}
    <div className={css.askBar}>
      <button type="button" className={css.chip} onClick={() => { picker.current?.click() }}><FileIcon />{t('home.openDocument')}</button>
      <input ref={picker} type="file" hidden accept=".pdf,.md,.markdown,.txt" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        void open(file)
      }} />
      <span className={css.grow} />
      {conversations.length > 0 && <label className={css.target}>
        <span>{current === undefined ? t('home.alone') : t('home.askIn', { title: conversationTitle(current, t) })}</span>
        <ChevronDownIcon />
        <select aria-label={t('home.askTarget')} value={source} onChange={event => { asking.set({ ...asking.getSnapshot(), chosen: event.target.value }) }}>
          <option value={ALONE}>{t('home.alone')}</option>
          {conversations.map(c => <option key={c.id} value={c.id}>{conversationTitle(c, t)}</option>)}
        </select>
      </label>}
      <button type="button" className={css.send} aria-label={t('home.send')} disabled={busy || text.trim() === ''}
        onClick={() => { void send() }}><SendIcon /></button>
    </div>
  </div>
}

function readLine(row: ReaderRow, now: number, locale: string, t: T): string {
  if (row.readAt === undefined) return t('home.notRead')
  const at = moment(now, row.readAt, locale)
  if (at.kind === 'now') return t('home.readNow')
  if (at.kind === 'yesterday') return t('home.readYesterday')
  return at.kind === 'time' ? t('home.readAtTime', { time: at.text }) : t('home.readOn', { date: at.text })
}

/**
 * Covers already fetched, by document edition, so the page reopens without asking the Host again (each at most 256 KB).
 * Only the bytes are kept here; every card makes its own object URL and revokes it when it goes or changes.
 */
const covers = new Map<string, Promise<Blob | undefined>>()

function coverBlob(services: PageServices, documentId: string, revision: string): Promise<Blob | undefined> {
  const key = `${documentId}:${revision}`
  let blob = covers.get(key)
  if (blob === undefined) {
    // DSH 0.4.1 gives the cover as a Blob, earlier hosts as a Uint8Array.
    blob = services.remote.readerCover({ documentId, revision }).then((result) => {
      const cover: Uint8Array | Blob | undefined = result.ok ? result.value : undefined
      const size = cover instanceof Blob ? cover.size : cover?.byteLength ?? 0
      return cover && size > 0 ? new Blob([cover as Blob | Uint8Array<ArrayBuffer>], { type: 'image/png' }) : undefined
    })
    // A failed fetch is asked again by the next card that shows this edition.
    blob.then(found => { if (found === undefined) covers.delete(key) }, (_unavailable: unknown) => { covers.delete(key) })
    covers.set(key, blob)
  }
  return blob
}

function Cover({ services, row }: { services: PageServices; row: ReaderRow }) {
  const { documentId, revision } = row.edition
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (row.cover !== true) return undefined
    let active = true, made: string | undefined
    void coverBlob(services, documentId, revision).then(found => {
      if (!active || found === undefined) return
      made = URL.createObjectURL(found)
      setUrl(made)
    }, (_unavailable: unknown) => undefined)
    return () => {
      active = false
      if (made !== undefined) URL.revokeObjectURL(made)
      setUrl(undefined)
    }
  }, [services, documentId, revision, row.cover])
  return <div className={css.thumb} aria-hidden="true">{url === undefined ? <FileIcon /> : <img src={url} alt="" draggable={false} />}</div>
}

function DocumentCard({ row, t, now, locale, open, services }: {
  row: ReaderRow; t: T; now: number; locale: string; open(row: ReaderRow): void; services: PageServices
}) {
  const { edition } = row
  const titleId = useId()
  const total = edition.pageCount
  const first = total === undefined
    ? row.folder ?? t(edition.format === 'markdown' ? 'home.format.markdown' : 'home.format.text')
    : row.page !== undefined ? t('home.readTo', { page: row.page, total }) : total === 1 ? t('home.onePage') : t('home.pages', { total })
  return <button type="button" className={css.doc} data-citeciter-home-document={edition.documentId} aria-labelledby={titleId}
    aria-describedby={`${titleId}-facts`} onClick={() => { open(row) }}>
    <Cover services={services} row={row} />
    <strong id={titleId} className={css.docTitle}>{edition.title}</strong>
    <span id={`${titleId}-facts`}>
      <small>{first}</small>
      <small>{readLine(row, now, locale, t)}</small>
    </span>
  </button>
}

/** One grid row of cards: as many as fit at the minimum card width. One observer per mounted element. */
function useColumns(): [(node: HTMLElement | null) => void, number] {
  const [columns, setColumns] = useState(4)
  const observer = useRef<ResizeObserver | undefined>(undefined)
  const ref = useCallback((node: HTMLElement | null): void => {
    observer.current?.disconnect()
    observer.current = undefined
    if (node === null) return
    // The same widths as the grid in `home.module.css`, which narrows its cards in a narrow view.
    const measure = (width: number): void => {
      const [min, gap] = width < NARROW ? [DOC_MIN_NARROW, DOC_GAP_NARROW] : [DOC_MIN, DOC_GAP]
      setColumns(Math.max(1, Math.floor((width + gap) / (min + gap))))
    }
    measure(node.clientWidth)
    observer.current = new ResizeObserver(([entry]) => { if (entry !== undefined) measure(entry.contentRect.width) })
    observer.current.observe(node)
  }, [])
  return [ref, columns]
}

function Documents({ t, library, failure, topics, source, openDocument, now, services }: {
  t: T; library: Library | undefined; failure: string | undefined; topics: readonly TopicSummary[]; source: string; now: number
  openDocument: Props['openDocument']; services: PageServices
}) {
  const [expanded, expand] = useState(false)
  const [measure, columns] = useColumns()
  const rows = useMemo(() => documentOrder(library?.values() ?? []), [library])
  const locale = t('home.locale')
  const open = (row: ReaderRow): void => {
    const reader = readerOf(topics, row.edition.documentId, row.edition.revision)
    openDocument(reader?.sourceId ?? source, { documentId: row.edition.documentId, revision: row.edition.revision }, { title: row.edition.title, topicId: reader?.topicId })
  }
  const shown = expanded ? rows : rows.slice(0, columns)
  return <section aria-labelledby="citeciter-home-documents">
    <div className={css.heading}>
      <h2 id="citeciter-home-documents">{t('home.documents')}</h2>
      {rows.length > 0 && <small>{t('home.documentCount', { count: rows.length })}</small>}
      <span className={css.grow} />
      {rows.length > columns && <button type="button" className={css.plain} aria-expanded={expanded} onClick={() => { expand(!expanded) }}>
        {t(expanded ? 'home.less' : 'home.all')}
      </button>}
    </div>
    <div ref={measure}>
      {failure !== undefined ? <p className={css.status} role="alert">{t('home.failed', { message: failure })}</p>
        : library === undefined ? <p className={css.status}>{t('home.loading')}</p>
        : rows.length === 0 ? <p className={css.empty}>{t('home.noDocuments')}</p>
        : <ul className={css.docs}>{shown.map(row => <li key={row.edition.documentId}>
          <DocumentCard row={row} t={t} now={now} locale={locale} open={open} services={services} />
        </li>)}</ul>}
    </div>
  </section>
}

function timeText(now: number, then: number, locale: string, t: T): string {
  const at = moment(now, then, locale)
  return at.kind === 'now' ? t('home.now') : at.kind === 'yesterday' ? t('home.yesterday') : at.text
}

function TopicRow({ topic, t, now, locale, from, services, openTopic }: {
  topic: TopicSummary; t: T; now: number; locale: string; from: string; services: PageServices; openTopic: Props['openTopic']
}) {
  const title = topic.title.trim() || t('home.untitled')
  const menu = (element: HTMLElement, point: { x: number; y: number }): void => {
    services.topicMenu({ topicId: topic.topicId, sourceId: topic.sourceId, title: topic.title, archived: topic.archived, surface: 'tab' }, point, element)
  }
  const context = (event: MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    menu(event.currentTarget, { x: event.clientX, y: event.clientY })
  }
  const keys = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    menu(event.currentTarget, { x: rect.left + 16, y: rect.bottom })
  }
  const state = topic.running ? t('home.running') : topic.attention ? t('home.attention') : undefined
  return <li>
    <button type="button" className={css.row} data-citeciter-home-topic={topic.topicId} onClick={() => { openTopic(topic.sourceId, topic.topicId) }}
      onContextMenu={context} onKeyDown={keys}>
      <span className={css.title}>
        {state !== undefined && <i className={css.dot} data-attention={!topic.running || undefined} role="img" aria-label={state} title={state} />}
        <span>{title}</span>
      </span>
      <span className={css.parts}>{topicParts(topic).map(part => {
        const Icon = PART_ICON[part]
        return <span key={part}><Icon />{t(`home.part.${part}`)}</span>
      })}</span>
      <small className={css.from}>{from}</small>
      <small className={css.tokens} title={topic.tokens === undefined ? undefined : t('home.tokens', { count: topic.tokens.toLocaleString(locale) })}>
        {topic.tokens === undefined ? '' : compactNumber(topic.tokens, locale)}
      </small>
      <small className={css.time}>{timeText(now, topic.updatedAt, locale, t)}</small>
    </button>
  </li>
}

function Topics({ t, feed, conversations, services, openTopic, now }: {
  t: T; feed: { state: AllTopics; failure: string | undefined }; conversations: readonly PageConversation[]
  services: PageServices; openTopic: Props['openTopic']; now: number
}) {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [archived, setArchived] = useState(false)
  const sentinel = useRef<HTMLDivElement>(null)
  const all = useMemo(() => listedTopics(feed.state.topics, '', archived), [feed.state.topics, archived])
  const rows = useMemo(() => query.trim() === '' ? all : listedTopics(all, query, archived), [all, query, archived])
  const hasArchived = useMemo(() => feed.state.topics.some(row => row.archived && row.deletionPending !== true), [feed.state.topics])
  const names = useMemo(() => new Map(conversations.map(c => [c.id, conversationTitle(c, t)])), [conversations, t])
  const locale = t('home.locale')
  const more = rows.length > limit
  useEffect(() => { setLimit(PAGE) }, [query, archived])
  useLayoutEffect(() => {
    const node = sentinel.current
    if (!more || node === null) return undefined
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting === true) setLimit(n => n + PAGE) }, { rootMargin: '400px' })
    observer.observe(node)
    return () => { observer.disconnect() }
  }, [more, limit])
  const body = () => {
    if (feed.failure !== undefined) return <p className={css.status} role="alert">{t('home.failed', { message: feed.failure })}</p>
    if (!feed.state.loaded) return <p className={css.status}>{t('home.loading')}</p>
    if (all.length === 0) return <p className={css.empty}>{t(archived ? 'home.noArchived' : 'home.noTopics')}</p>
    if (rows.length === 0) return <p className={css.empty}>{t('home.noMatch')}</p>
    return <>
      <ul className={css.rows}>{rows.slice(0, limit).map(topic => <TopicRow key={topic.topicId} topic={topic} t={t} now={now} locale={locale}
        from={topic.standalone ? '' : names.get(topic.sourceId) ?? ''} services={services} openTopic={openTopic} />)}</ul>
      {more && <div ref={sentinel} className={css.sentinel} />}
    </>
  }
  return <section aria-labelledby="citeciter-home-topics">
    <div className={css.heading}>
      <h2 id="citeciter-home-topics">{t('home.topics')}</h2>
      {feed.state.loaded && all.length > 0 && <small>{t('home.topicCount', { count: all.length })}</small>}
      <span className={css.grow} />
      {(hasArchived || archived) && <button type="button" className={css.plain} aria-pressed={archived} data-citeciter-home-archived=""
        onClick={() => { setArchived(!archived) }}>{t('home.archived')}</button>}
      {all.length > 0 && <label className={css.search}>
        <SearchIcon />
        <input type="search" value={query} placeholder={t('home.search')} aria-label={t('home.search')} onChange={event => { setQuery(event.target.value) }} />
      </label>}
    </div>
    {body()}
  </section>
}

export default function HomeView(props: Props) {
  const { t, services, visible, origin } = props
  const conversations = useSyncExternalStore(services.conversations.subscribe, services.conversations.getSnapshot)
  const topics = useFeed<TopicsFrame, AllTopics>(services, 'citeciter page topics',
    signal => services.remote.topics({ includeArchived: true }, signal), NO_TOPICS, foldTopics, visible)
  const library = useFeed<LibraryFrame, Library | undefined>(services, 'citeciter page library',
    signal => services.remote.library({}, signal), undefined, (state, frame) => foldLibrary(state ?? new Map(), frame), visible)
  const now = Date.now()
  // The same checked origin as the ask field: an unused or archived conversation is not listed.
  const source = origin !== undefined && conversations.some(c => c.id === origin) ? origin : ALONE
  return <div className={css.view} data-citeciter-page-home="">
    <div className={css.wrap}>
      <Ask {...props} conversations={conversations} />
      <Documents t={t} library={library.state} failure={library.failure} topics={topics.state.topics} source={source} openDocument={props.openDocument} now={now} services={services} />
      <Topics t={t} feed={topics} conversations={conversations} services={services} openTopic={props.openTopic} now={now} />
    </div>
  </div>
}
