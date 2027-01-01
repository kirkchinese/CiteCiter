/** The workspace and standalone tab share one native Conversation with a session-scoped child slot per owner. */
import { useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentType, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { ConversationViewsProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { parseTopicAddress, topicAddress } from '../../shared/addresses.ts'
import type { TopicFeed } from '../topic-feed.ts'
import type { BoardAnchor } from '../board/board-placement.ts'
import type { SourceLinks } from '../entry/source-links.ts'
import { draftMarker, type DraftIndex, type DraftMarker } from '../drafts.ts'
import type { ProfileClient } from '../profile/index.tsx'
import type { ReaderEntry } from '../reader/index.tsx'
import { WorkspaceFocus } from '../home/focus.tsx'
import type {} from '../resources.ts'
import { TopicBar, Starters, type TopicChips, type TopicView } from './topic-bar.tsx'
import { Blank, TopicContext as View } from './follow-ups.tsx'
import type { TopicWords } from './locale.ts'
import { Button } from '../ui/controls.tsx'
import { totalTokens } from './presentation.ts'
import { topicTitle } from './title.ts'
import { clampToAnswer } from './answer-clamp.ts'
import { hasUnsettledInput } from './unsettled.ts'
import { TopicSeats } from './seats.ts'
import { DropZone } from './drop-zone.tsx'
import type { DropRoute } from './drop-route.ts'
import css from './topic.module.css'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    'citeciter.topic.conversation': { kind: 'single'; scope: 'session' }
    'citeciter.workspace.conversation': { kind: 'single'; scope: 'session' }
  }
}

export interface TopicTabInjected {
  readonly hooks: { readonly topics: TopicFeed; readonly followUps: ObservableSnapshot<boolean>; readonly contextView: ObservableSnapshot<boolean> }
  readonly contextTopics: Set<string>
  readonly TopicNotice?: ComponentType<{ readonly sourceId: string; readonly topicId: string }> | undefined
  readonly profile: ProfileClient
  readonly drafts: DraftIndex
  /** Shared by every seat of the page and filled by the first; only the seat it names renders a Topic's native conversation. */
  readonly seats: { current?: TopicSeats }
  /** DSH's composer blocks, so that a dropped file reaches one composer only. */
  readonly blocks: DropRoute['blocks']
  observeDraft(topicId: string, marker: DraftMarker | undefined, edited: boolean): void
  readonly jump: SourceLinks['jump']
  openTopic(topicId: string): void
  openLibrary(): void
  readonly reader: Pick<ReaderEntry, 'openDocument' | 'openCitation'>
  openBoard(topicId: string, anchor?: BoardAnchor): void
  starter(topicId: string, prompt: string): void
  newTopic(): void
  back(): void
}

type PanelProps = PropsRuntime<'sidebar.right.pane.tab'> & InjectFace<TopicTabInjected> & { t: TopicWords } & PropsRenderFactories
/** The slot's props; the chunk swaps `t` for one that also reads the Topic dictionary. */
export type TopicTabProps = Omit<PanelProps, 't'> & PropsLocale<'citeciter'> & PropsRenderSlots<'citeciter.topic.conversation'>

/** Citation links the model writes into answers; the address never resolves, so a click must never reach the browser. */
const CITATION = /^https?:\/\/cite\.invalid(?:\/([^?#]{0,80}))?/iu

/** Resource-backed tabs remain available for side-by-side reading and restored layouts. */
export function TopicTab(props: Omit<TopicTabProps, 't'> & { t: TopicWords }) {
  const { tab } = props.useTabInfo()
  const topicId = parseTopicAddress(tab.contentId)
  if (topicId === undefined) return <p role="alert">{props.t('notice.unavailable')}</p>
  return (
    <TopicPanel key={topicId} {...props} topicId={topicId} separate>
      {props.renderSlot('citeciter.topic.conversation', {})}
    </TopicPanel>
  )
}

/** This boundary reads the source hooks. Everything inside SessionProvider reads the Topic's hooks. */
export function TopicPanel(props: PanelProps & Pick<TopicTabProps, 'SessionProvider'> & {
  topicId: string; separate: boolean; children: ReturnType<TopicTabProps['renderSlot']>
}) {
  const { tab } = props.useTabInfo()
  const hasAnswer = props.useChat(snapshot => snapshot.navigation.items().some(turn => turn.response.trim() !== ''))
  return <TopicSeat {...props} surface={props.separate ? 'separate' : 'workspace'} visible={tab.visible} hasAnswer={hasAnswer} />
}

/**
 * Citer's own handlers on the conversation's container: a citation link opens the reader at its place, and a drag that
 * ends just outside one answer is pulled back into it, so DSH still offers its selection pill.
 */
export interface CitationCapture {
  onClickCapture(event: MouseEvent<HTMLDivElement>): void
  onAuxClickCapture(event: MouseEvent<HTMLDivElement>): void
  onPointerDownCapture(event: PointerEvent<HTMLDivElement>): void
}

/** A Topic seat outside the side tab: the page supplies visibility and the source's facts itself. */
export type TopicSeatProps = InjectFace<TopicTabInjected> & Pick<PanelProps, 'sessionId' | 'useResource' | 'useSessions' | 'useDocumentPortal' | 'renderFactorySlot' | 't'>
  & Pick<TopicTabProps, 'SessionProvider'> & {
    topicId: string
    /** Which seat shows the Topic; the page draws its own header, so the Topic bar stays out of its conversation. */
    surface: 'workspace' | 'separate' | 'page'
    visible: boolean
    /** Whether the source conversation has an answer, which picks the starters of a blank Topic. */
    hasAnswer: boolean
    children: ReturnType<TopicTabProps['renderSlot']>
    /** Arrange the seat: the page puts its header and stage around `body`; `capture` belongs on the conversation's box. */
    frame?: ((view: TopicView, body: ReactNode, capture: CitationCapture) => ReactNode) | undefined
    /** The page's chips for the document on its stage. */
    chips?: TopicChips | undefined
  }

export function TopicSeat(props: TopicSeatProps) {
  const { sessionId, topicId, SessionProvider, TopicNotice, t, children, profile, visible, hasAnswer } = props
  const resource = props.useResource<'citeciter'>(topicAddress(topicId))
  const source = props.useSessions(state => state.byId[sessionId]?.title)?.trim() || t('topic.main')
  const catalog = props.useTopics(snapshot => snapshot)
  const followUps = props.useFollowUps(enabled => enabled)
  const available = props.useContextView(enabled => enabled)
  const { contextTopics } = props
  const [requested, setRequested] = useState(() => contextTopics.has(topicId))
  const [filled, setFilled] = useState<string>()
  const row = catalog.topics.topics.find(topic => topic.topicId === topicId)
  const canShow = available && (row?.turns ?? 0) > 0
  const context = requested && canShow
  const toggleContext = canShow ? () => {
    if (context) contextTopics.delete(topicId)
    else contextTopics.add(topicId)
    setRequested(!context)
  } : undefined
  const title = topicTitle(row, t('topic.untitled'))
  const portal = props.useDocumentPortal()
  const root = useRef<HTMLDivElement>(null)
  const value = resource.value
  // A failed DSH resource retains its last value, but the lease has already released that reference.
  const live = resource.status === 'live' && value?.kind === 'topic' && value.value.sessionId === topicId ? value.value : undefined
  const failed = resource.status === 'failed'
  const seat = useSeat(props.seats, topicId, live !== undefined, visible)
  const status = live === undefined ? <div className={css.status} role={failed ? 'alert' : 'status'}>
    {props.surface !== 'page' && <Button size="sm" onClick={props.back}>{t('topic.back')}</Button>}
    <p>{failed ? t('topic.failed', { message: resource.failure?.message ?? '' }) : t('topic.loading')}</p>
  </div> : seat.place === 'elsewhere' && <div className={css.status} role="status">
    {props.surface !== 'page' && <Button size="sm" onClick={props.back}>{t('topic.back')}</Button>}
    <p>{t('topic.elsewhere')}</p>
    <Button size="sm" onClick={seat.bring}>{t('topic.here')}</Button>
  </div>
  const quote = row?.quote
  const document = row?.document
  // Captured before DSH's link handling, on Citer's own container only: a citation opens the reader at its place, with
  // a plain, Ctrl or middle click and with Enter, which browsers deliver as a click.
  const citation = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button > 1) return
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null
    const match = link && event.currentTarget.contains(link) ? CITATION.exec(link.getAttribute('href') ?? '') : null
    if (!match) return
    event.preventDefault(); event.stopPropagation()
    const box = event.currentTarget.getBoundingClientRect()
    props.reader.openCitation(sessionId, topicId, match[1] ?? '', { left: box.left, width: box.width })
  }
  // A gesture that starts here is followed to its end only: the release often lands on a hover card or tooltip in a
  // portal outside this container. The capturing window listener runs before DSH's pointerup listener on the document.
  const clamp = (event: PointerEvent<HTMLDivElement>) => {
    const root = event.currentTarget
    const view = root.ownerDocument.defaultView
    if (event.button !== 0 || view === null) return
    const end = (up: globalThis.PointerEvent): void => {
      view.removeEventListener('pointerup', end, true)
      view.removeEventListener('pointercancel', end, true)
      const selection = root.ownerDocument.getSelection()
      if (up.type === 'pointerup' && selection !== null && root.isConnected) clampToAnswer(selection, root)
    }
    view.addEventListener('pointerup', end, true)
    view.addEventListener('pointercancel', end, true)
  }
  const view: TopicView = {
    source, title, topicId, row, catalog, t, portal, followUps, context, toggleContext, hasAnswer, openLibrary: props.openLibrary,
    drafts: props.drafts, visible, openTopic: props.openTopic, back: props.back, bar: props.surface !== 'page', chips: props.chips,
    observeDraft: props.observeDraft,
    newTopic: props.newTopic, filled, starter: prompt => { props.starter(topicId, prompt); setFilled(prompt) },
    board: anchor => { props.openBoard(topicId, anchor) },
    openDocument: document?.revision === undefined ? undefined : anchor => {
      props.reader.openDocument(sessionId, document.documentId, document.revision!, undefined, document.title, { beside: anchor ?? null, topicId })
    },
    jump: quote?.messageId === undefined && quote?.seq === undefined ? undefined : () => { void props.jump(sessionId, quote) },
    menu: props.renderFactorySlot('contextMenu.button', {
      target: { kind: 'citeciterTopic', value: { topicId, sourceId: sessionId, title, archived: row?.archived ?? false,
        surface: props.surface === 'workspace' ? 'workspace' : 'separate', context, toggleContext } },
      label: t('home.more', { title }), size: 'row',
    }),
    notices: <div className={css.notices}>
      <WorkspaceFocus profile={profile} t={t} visible={visible} landing="topic" running={row?.running} />
      {TopicNotice !== undefined && <TopicNotice sourceId={sessionId} topicId={topicId} />}
    </div>,
  }
  if (status && !props.frame) return status
  // Only the seat that owns the Topic mounts DSH's conversation; another seat's composer would hold a dead editor.
  const body = status || (seat.place === 'here' ? <>
    <SessionProvider session={live!}><Hold hold={seat.hold} />{children}</SessionProvider>
    <DropZone box={props.surface === 'page' ? undefined : root} visible={visible} title={title} Portal={portal} t={t} topicId={topicId} sourceId={sessionId} blocks={props.blocks} />
  </> : null)
  return <View.Provider value={view}>
    {props.frame ? props.frame(view, body, { onClickCapture: citation, onAuxClickCapture: citation, onPointerDownCapture: clamp })
      : <div ref={root} className={css.root} data-citeciter-topic={topicId} onClickCapture={citation} onAuxClickCapture={citation} onPointerDownCapture={clamp}>{body}</div>}
  </View.Provider>
}

/** This seat's standing with its Topic's native conversation; see {@link TopicSeats}. */
function useSeat(box: { current?: TopicSeats }, topicId: string, ready: boolean, visible: boolean) {
  const seats = box.current ??= new TopicSeats()
  const [seat] = useState(() => ({}))
  const place = useSyncExternalStore(seats.subscribe, () => seats.place(topicId, seat))
  useLayoutEffect(() => {
    if (ready) seats.report(topicId, seat, visible)
    else seats.leave(topicId, seat)
  }, [seats, topicId, seat, ready, visible])
  useLayoutEffect(() => () => { seats.leave(topicId, seat) }, [seats, topicId, seat])
  const [actions] = useState(() => ({ hold: () => seats.hold(topicId, seat), bring: () => { seats.bring(topicId, seat) } }))
  return { place, ...actions }
}

/** Marks the seat whose native conversation is mounted until it unmounts, in the same commit as DSH's composer. */
function Hold({ hold }: { hold: () => () => void }) {
  useLayoutEffect(hold, [hold])
  return null
}

/** Even when blank, the native Chat seat binds draft persistence. It returns no visible content until the first turn. */
function TopicViews(props: ConversationViewsProps) {
  const view = useContext(View)
  const blank = useContext(Blank)
  return <>
    {blank && view !== null && <Starters view={view} />}
    {props.renderSlot('conversation.session', { view: !blank && view?.visible && view.context ? 'context' : 'chat' })}
  </>
}

const noWorkspace = (): Promise<void> => Promise.resolve()

export type TopicConversationProps = PropsRuntime<'citeciter.topic.conversation'> & PropsRenderFactories
  & InjectFace<{ hooks: { tokenUsage: ObservableSnapshot<unknown> } }>

/** Isolate edits from the surrounding conversation. Previews stay in memory; only an empty/draft flag persists. */
function DraftObserver({ view, useInput, blank }: Pick<TopicConversationProps, 'useInput'> & { view: TopicView; blank: boolean }) {
  const marker = useInput(input => blank ? draftMarker(input) : undefined)
  const { row, observeDraft, visible } = view
  const inactive = visible && view.catalog.topics.activeTopicId !== view.topicId
  const revision = useInput(input => inactive && input.draft !== '' ? input.draftRev : 0)
  const last = useRef({ inactive, revision })
  useLayoutEffect(() => {
    const edited = inactive && last.current.inactive && revision !== 0 && last.current.revision !== revision
    last.current = { inactive, revision }
    if (row !== undefined) observeDraft(row.topicId, marker, edited)
  }, [observeDraft, marker, row, inactive, revision])
  return null
}

/** Native Chat only; never build a second transcript, input, or approval surface. */
export function TopicConversation({ sessionId, useSession, useSessions, useConversation, useInput, useTokenUsage, renderFactorySlot }: TopicConversationProps) {
  const view = useContext(View)
  const engaged = useConversation(conversation => conversation.activeTargets.size > 0)
  const started = useSession(session => !session.blank && !session.awaitingFirstTurn)
  const running = useSession(session => session.running || session.awaitingFirstTurn || hasUnsettledInput(session))
  const loading = useSession(session => session.openState === 'loading')
  const listedBlank = useSessions(state => state.byId[sessionId]?.blank === true)
  const total = useTokenUsage(totalTokens)
  const settling = !engaged && !started && !running && loading && !listedBlank
  const blank = !started && !running && !settling
  return <>
    {view !== null && !settling && <DraftObserver view={view} useInput={useInput} blank={blank} />}
    {view?.bar === true && <TopicBar view={view} tokens={total} blank={blank} />}
    {view?.notices}
    <Blank.Provider value={blank}>
      {renderFactorySlot('conversation.content', {
        variant: 'embedded', phase: settling ? 'settling' : 'active', hero: false, onWorkspaceSelected: noWorkspace,
      }, { slots: { views: TopicViews } })}
    </Blank.Provider>
  </>
}
