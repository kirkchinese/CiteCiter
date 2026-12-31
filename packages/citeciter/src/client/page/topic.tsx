/**
 * The Topic view of the page: the stage (document, board or code) beside the native conversation. The conversation is
 * the same seat as in the side tab; the page only draws the header, the stage and the column around it.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReaderHint } from '../reader/index.tsx'
import type { ReaderStageProps } from '../reader/surface.tsx'
import { Switcher, type TopicView as TopicFace } from '../topic/topic-bar.tsx'
import { TopicSeat, type CitationCapture, type TopicSeatProps } from '../topic/topic-tab.tsx'
import type { TopicWords } from '../topic/locale.ts'
import { IconButton } from '../ui/buttons.tsx'
import { BoardIcon, Glyph } from '../ui/icons.tsx'
import type { PageView, StageKind } from './contract.ts'
import { boardStage } from './board.tsx'
import type { PageProps } from './index.ts'
import { chipsOf, documentOf, stageOf, stagesOf, type ReadingFacts } from './places.ts'
import { LitLinks, placeLinks, type PlaceLinks } from './place-links.tsx'
import type { PageNav } from './navigation.ts'
import { Crumb, Header, type PageT, type ShellParts } from './shell.tsx'
import type { StageRequest } from './store.ts'
import css from './page.module.css'

type TopicPlace = Extract<PageView, { kind: 'topic' }>

export type TopicViewProps = PageProps & {
  t: PageT
  back(): void
  backTitle: string | undefined
  view: TopicPlace
  request: StageRequest | undefined
  /** See the store's `talk`. */
  talk: number
  visible: boolean
}


function DocumentGlyph() { return <Glyph><path d="M9.3 1.6H4A1.4 1.4 0 0 0 2.6 3v10A1.4 1.4 0 0 0 4 14.4h8a1.4 1.4 0 0 0 1.4-1.4V5.7zM9 2v4h4M5.5 8.5h5m-5 2.7h3.3" /></Glyph> }
function CodeGlyph() { return <Glyph><path d="m5.6 4.6-3.4 3.4 3.4 3.4M10.4 4.6l3.4 3.4-3.4 3.4" /></Glyph> }
function FoldGlyph() { return <Glyph><rect x="2" y="2.6" width="12" height="10.8" rx="1.6" /><path d="M10 2.6v10.8" /></Glyph> }

const GLYPHS: Record<StageKind, () => ReactNode> = { document: DocumentGlyph, board: BoardIcon, code: CodeGlyph }

/** A hook over one observable, shaped like the slot hooks a Topic seat reads. */
function hookOf<S>(store: ObservableSnapshot<S>) {
  return <R,>(select: (snapshot: S) => R): R => select(useSyncExternalStore(store.subscribe, store.getSnapshot))
}

/**
 * Build the Topic view for one plugin lifetime.
 * @param deps - the composition root's parts.
 * @param nav - navigation inside the page.
 * @param t - the page's words.
 * @returns the view's component.
 */
export function topicView(deps: ShellParts, nav: PageNav, t: PageT): ComponentType<TopicViewProps> {
  const { store, feeds } = deps
  /** Folded conversation and the stages already shown, kept while the page is away. */
  const memory: { folded: boolean; shown: Map<string, Set<StageKind>>; handled: number; talk: number; destination?: ReaderHint & { seq: number } | undefined } =
    { folded: false, shown: new Map(), handled: 0, talk: 0 }
  const loading = <p className={css.loading} role="status">{t('page.loading')}</p>
  const BoardStage = boardStage(deps.ctx, deps.board.parts, deps.host, loading)
  const ReaderBody = lazy(() => deps.reader.stage().then(({ surface, client, t: words, injected: { entry, setTitle, modelGroups, openFile, openTopic, feeds: topics } }) => ({
    default: (props: ReaderStageProps) => <surface.ReaderStage {...props} client={client} t={words} entry={entry} setTitle={setTitle} modelGroups={modelGroups}
      openFile={openFile} openTopic={openTopic} feeds={topics} />,
  })))
  const ReaderStage = (props: ReaderStageProps) => <Suspense fallback={loading}><ReaderBody {...props} /></Suspense>
  /** The reader with the Topic's lit place: a link under the pointer lights its mark, a mark lights its links. */
  function LitReader({ places, ...props }: ReaderStageProps & { places: PlaceLinks }) {
    const hot = useSyncExternalStore(places.hot.subscribe, places.hot.getSnapshot)
    return <ReaderStage {...props} highlight={hot?.from === 'link' ? hot.anchor : undefined} onPlace={places.report} />
  }
  const goStage = (view: TopicPlace, stage: StageKind): void => { store.go({ ...view, stage }) }

  function Body(props: TopicViewProps & { words: TopicWords }) {
    const { view, words } = props
    const { sourceId, topicId } = view
    const feed = feeds.get(sourceId)
    const row = useSyncExternalStore(feed.subscribe, () => feed.getSnapshot().topics.topics.find(topic => topic.topicId === topicId))
    const loaded = useSyncExternalStore(feed.subscribe, () => feed.getSnapshot().topics.loaded)
    const [folded, setFolded] = useState(memory.folded)
    const [pane, setPane] = useState<'stage' | 'chat'>('stage')
    const [reading, setReading] = useState<ReadingFacts>()
    /** The transcript and composer, without the page's own pieces around them. */
    const chat = useRef<HTMLDivElement>(null)
    const places = useMemo(() => placeLinks(async ids => {
      const { client } = await deps.reader.stage()
      return (await client.call('readerCitations', { topicId, citationIds: ids })).citations
    }), [topicId])
    const seenAt = useRef(row?.updatedAt ?? 0)
    const fold = (value: boolean): void => {
      memory.folded = value
      seenAt.current = row?.updatedAt ?? 0
      setFolded(value)
    }
    const document = documentOf(row, view.document)
    // Going on needs a page he was told about: the one on screen when an answer ended, not one he turned to himself.
    const here = document && reading && `${document.documentId} ${reading.page}`
    const running = row?.running === true
    const answering = useRef(running)
    const [told, setTold] = useState<string>()
    useEffect(() => {
      if (answering.current && !running) setTold(here)
      answering.current = running
    }, [running])
    const stages = stagesOf(row, view.document)
    const stage = stageOf(stages, view.stage)
    let shown = memory.shown.get(topicId)
    if (shown === undefined) memory.shown.set(topicId, shown = new Set())
    if (stage !== undefined) shown.add(stage)
    // A request from the reader, a lecture card or a citation: show that stage, once per request.
    const { request } = props
    useEffect(() => {
      if (request === undefined || request.seq <= memory.handled) return
      memory.handled = request.seq
      const target = request.topicId ?? topicId
      store.go({ kind: 'topic', sourceId: request.sourceId, topicId: target, stage: request.stage, document: request.document ?? (target === topicId ? view.document : undefined) })
      setPane('stage')
    }, [request, topicId, view.document])
    /** The conversation on screen, also on a narrow page and after it was folded away. */
    const showChat = (): void => {
      setPane('chat')
      if (folded) fold(false)
    }
    // A draft went into this Topic's composer; hidden, it would look as if nothing had happened.
    useEffect(() => {
      if (props.talk <= memory.talk) return
      memory.talk = props.talk
      showChat()
    }, [props.talk])
    const asked = request !== undefined && request.stage === 'document' && (request.topicId ?? topicId) === topicId && request.hint !== undefined
    // One object per request, kept while the page is away: the reader marks it used, so coming back opens the saved place.
    if (asked && memory.destination?.seq !== request.seq) memory.destination = { seq: request.seq, topicId, ...request.hint as Pick<ReaderHint, 'page' | 'anchor' | 'code'> }
    const destination = asked ? memory.destination : undefined
    const face = useMemo(() => deps.topic(sourceId as SessionId), [sourceId])
    // The source's transcript is not in this seat's scope and may not be open at all after a fresh start; its list row
    // says whether it has turns, and a source not listed has none to talk about.
    const hasAnswer = useSyncExternalStore(deps.ctx.sessions.list.subscribe, () => deps.ctx.sessions.list.getSnapshot().byId[sourceId as SessionId]?.blank === false) && !row?.standalone
    const seat: TopicSeatProps = {
      ...face,
      useTopics: hookOf(face.hooks.topics), useFollowUps: hookOf(face.hooks.followUps), useContextView: hookOf(face.hooks.contextView),
      sessionId: sourceId as SessionId, topicId, surface: 'page', visible: props.visible, hasAnswer, t: words,
      useResource: props.useResource, useSessions: props.useSessions, useDocumentPortal: props.useDocumentPortal,
      renderFactorySlot: props.renderFactorySlot, SessionProvider: props.SessionProvider,
      openTopic: id => { nav.openTopic(sourceId, id) },
      openLibrary: () => { nav.navigate({ kind: 'home' }) },
      openBoard: () => { goStage(view, row?.code ? 'code' : 'board') },
      back: () => { nav.navigate({ kind: 'home' }) },
      jump: (...args) => { deps.layout.selectPanel(null); return face.jump(...args) },
      reader: {
        openDocument: (_source, documentId, revision, anchor, _title, hint) => {
          store.go({ ...view, stage: 'document', document: { documentId, revision } })
          store.ask({ sourceId, topicId, stage: 'document', document: { documentId, revision }, hint: { ...hint, anchor } })
        },
        openCitation: face.reader.openCitation,
      },
      children: props.renderSlot('citeciter.page.conversation', {}),
      chips: stage === 'document' && reading !== undefined && reading.pageCount > 0
        ? { label: t('page.chips'), items: chipsOf(reading, t, told !== undefined && told === here && !row?.attention) } : undefined,
      frame: (topic, body, capture) => frame(topic, body, capture),
    }
    const unread = folded && (row?.updatedAt ?? 0) > seenAt.current && row?.running !== true
    const portal = props.useDocumentPortal()
    const switcher = stages.length > 1 && <div className={css.seg} role="group" aria-label={t('page.stage')}>
      {stages.map(kind => {
        const Icon = GLYPHS[kind]
        return <button key={kind} type="button" aria-pressed={kind === stage} aria-label={t(`page.${kind}`)} onClick={() => { goStage(view, kind) }}><Icon /><span>{t(`page.${kind}`)}</span></button>
      })}
    </div>

    function frame(topic: TopicFace, body: ReactNode, capture: CitationCapture) {
      const source = topic.source
      return <>
        <Header t={t} back={props.back} backTitle={props.backTitle} crumbs={<>
          <Crumb go={() => { nav.navigate({ kind: 'home' }) }}>Citer</Crumb>
          <span className={css.title}><Switcher view={topic} /></span>
          {!row?.standalone && <button type="button" className={css.from} title={t('page.fromTitle', { title: source })} onClick={() => { nav.openConversation(sourceId) }}>
            {t('page.from', { title: source })}
          </button>}
        </>}>
          <span className={css.menu}>{topic.menu}</span>
        </Header>
        {stage !== undefined && <div className={css.panes} role="group" aria-label={t('page.stage')}>
          <button type="button" aria-pressed={pane === 'stage'} onClick={() => { setPane('stage') }}>{t(`page.${stage}`)}</button>
          <button type="button" aria-pressed={pane === 'chat'} onClick={showChat}>{t('page.conversation')}</button>
        </div>}
        <div className={css.body} data-stage={stage ?? 'none'} data-folded={folded} data-pane={stage === undefined ? 'chat' : pane}>
          {stage !== undefined && <section className={css.stage} aria-label={t(`page.${stage}`)}>
            {shown!.has('document') && document !== undefined && <div className={css.slot} hidden={stage !== 'document'}>
              <LitReader sourceId={sourceId} topicId={topicId} document={document} destination={destination} places={places}
                visible={props.visible && stage === 'document'} portal={portal} leading={switcher} onReading={setReading} />
            </div>}
            {(shown!.has('board') || shown!.has('code')) && <div className={css.slot} hidden={stage === 'document'}>
              {stages.length > 1 && <div className={css.bar}>{switcher}</div>}
              <div className={css.fill}>
                <BoardStage sourceId={sourceId} topicId={topicId} visible={props.visible && stage !== 'document'} portal={portal}
                  classMode={{ active: folded, toggle: () => { fold(!folded) } }} />
              </div>
            </div>}
          </section>}
          {folded && stage !== undefined ? <div className={css.strip}>
            <IconButton portal={portal} label={t('page.unfold')} icon={<FoldGlyph />} onClick={() => { fold(false) }} tooltipSide="bottom" />
            {unread && <span className={css.dot} role="status" aria-label={t('page.unread')} />}
          </div> : <section className={css.chat} aria-label={t('page.conversation')} data-citeciter-page-chat="" {...capture} {...places.events}>
            <LitLinks places={places} root={chat} />
            {stage !== undefined && <div className={css.bar}>
              <strong>{t('page.conversation')}</strong>
              <IconButton portal={portal} label={t('page.fold')} icon={<FoldGlyph />} onClick={() => { fold(true) }} />
            </div>}
            {stage === undefined && loaded && <div className={css.empty}>
              <p>{t('page.emptyStage')}</p>
              <button type="button" className={css.link} onClick={() => { nav.navigate({ kind: 'home' }) }}>{t('page.openDocument')}</button>
            </div>}
            <div ref={chat} className={css.talk}>{body}</div>
          </section>}
        </div>
      </>
    }
    return <TopicSeat key={topicId} {...seat} />
  }

  const Loaded = lazy(() => deps.topicWords().then(words => ({ default: (props: TopicViewProps) => <Body key={props.view.topicId} {...props} words={words} /> })))
  return function TopicView(props: TopicViewProps) {
    return <Suspense fallback={<p className={css.loading} role="status">{t('page.loading')}</p>}><Loaded {...props} /></Suspense>
  }
}
