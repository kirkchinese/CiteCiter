/** The workspace and standalone tab share one native Conversation with a session-scoped child slot per owner. */
import { createContext, useContext, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import type { ConversationViewsProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { parseTopicAddress, topicAddress } from '../../shared/addresses.ts'
import type { TopicFeed } from '../topic-feed.ts'
import type { BoardAnchor } from '../board/board-placement.ts'
import type { SourceLinks } from '../entry/source-links.ts'
import { draftMarker, type DraftIndex, type DraftMarker } from '../drafts.ts'
import type { ProfileClient } from '../profile/index.tsx'
import { WorkspaceFocus } from '../home/focus.tsx'
import type {} from '../resources.ts'
import { TopicBar, Starters, type TopicView } from './topic-bar.tsx'
import { TopicContext as View } from './follow-ups.tsx'
import { Button } from '../ui/controls.tsx'
import { totalTokens } from './presentation.ts'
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
  observeDraft(topicId: string, marker: DraftMarker | undefined, edited: boolean): void
  readonly jump: SourceLinks['jump']
  openTopic(topicId: string): void
  openLibrary(): void
  openBoard(topicId: string, anchor?: BoardAnchor): void
  starter(topicId: string, prompt: string): void
  newTopic(): void
  back(): void
}

type PanelProps = PropsRuntime<'sidebar.right.pane.tab'> & InjectFace<TopicTabInjected> & PropsLocale<'citeciter'> & PropsRenderFactories
export type TopicTabProps = PanelProps & PropsRenderSlots<'citeciter.topic.conversation'>

const Blank = createContext(false)

/** Resource-backed tabs remain available for side-by-side reading and restored layouts. */
export function TopicTab(props: TopicTabProps) {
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
  const { sessionId, topicId, SessionProvider, TopicNotice, t, children, profile } = props
  const resource = props.useResource<'citeciter'>(topicAddress(topicId))
  const source = props.useSessions(state => state.byId[sessionId]?.title)?.trim() || t('topic.main')
  const nodes = props.useChat(snapshot => snapshot.nodes)
  const hasAnswer = props.useChat(snapshot => snapshot.navigation.items().some(turn => turn.response.trim() !== ''))
  const catalog = props.useTopics(snapshot => snapshot)
  const followUps = props.useFollowUps(enabled => enabled)
  const available = props.useContextView(enabled => enabled)
  const { contextTopics } = props
  const [requested, setRequested] = useState(() => contextTopics.has(topicId))
  const row = catalog.topics.topics.find(topic => topic.topicId === topicId)
  const canShow = available && (row?.turns ?? 0) > 0
  const context = requested && canShow
  const toggleContext = canShow ? () => {
    if (context) contextTopics.delete(topicId)
    else contextTopics.add(topicId)
    setRequested(!context)
  } : undefined
  const sessionTitle = props.useSessions(state => state.byId[topicId as SessionId]?.title)
  const title = row?.title.trim() || sessionTitle?.trim() || t('topic.untitled')
  const { tab } = props.useTabInfo()
  const portal = props.useDocumentPortal()
  const value = resource.value
  // A failed DSH resource retains its last value, but the lease has already released that reference.
  if (resource.status !== 'live' || value?.kind !== 'topic' || value.value.sessionId !== topicId) {
    const failed = resource.status === 'failed'
    return <div className={css.status} role={failed ? 'alert' : 'status'}>
      <Button size="sm" onClick={props.back}>{t('topic.back')}</Button>
      <p>{failed ? t('topic.failed', { message: resource.failure?.message ?? '' }) : t('topic.loading')}</p>
    </div>
  }
  const quote = row?.quote
  const view: TopicView = {
    source, title, topicId, row, catalog, t, portal, followUps, context, toggleContext, hasAnswer, openLibrary: props.openLibrary,
    drafts: props.drafts, visible: tab.visible, openTopic: props.openTopic, back: props.back,
    observeDraft: props.observeDraft,
    newTopic: props.newTopic, starter: prompt => { props.starter(topicId, prompt) },
    board: anchor => { props.openBoard(topicId, anchor) },
    jump: quote?.messageId === undefined && quote?.seq === undefined ? undefined : () => { void props.jump(sessionId, quote, nodes) },
    menu: props.renderFactorySlot('contextMenu.button', {
      target: { kind: 'citeciterTopic', value: { topicId, sourceId: sessionId, title, archived: row?.archived ?? false,
        surface: props.separate ? 'separate' : 'workspace', context, toggleContext } },
      label: t('home.more', { title }), size: 'row',
    }),
    notices: <div className={css.notices}>
      <WorkspaceFocus profile={profile} t={t} visible={tab.visible} landing="topic" />
      {TopicNotice !== undefined && <TopicNotice sourceId={sessionId} topicId={topicId} />}
    </div>,
  }
  return (
    <div className={css.root} data-citeciter-topic={topicId}>
      <View.Provider value={view}>
        <SessionProvider session={value.value}>{children}</SessionProvider>
      </View.Provider>
    </div>
  )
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
  const running = useSession(session => session.running || session.awaitingFirstTurn || session.pendingSubmissions.length > 0)
  const loading = useSession(session => session.openState === 'loading')
  const listedBlank = useSessions(state => state.byId[sessionId]?.blank === true)
  const total = useTokenUsage(totalTokens)
  const settling = !engaged && !started && !running && loading && !listedBlank
  const blank = !started && !running && !settling
  return <>
    {view !== null && !settling && <DraftObserver view={view} useInput={useInput} blank={blank} />}
    {view !== null && <TopicBar view={view} tokens={total} blank={blank} />}
    {view?.notices}
    <Blank.Provider value={blank}>
      {renderFactorySlot('conversation.content', {
        variant: 'embedded', phase: settling ? 'settling' : 'active', hero: false, onWorkspaceSelected: noWorkspace,
      }, { slots: { views: TopicViews } })}
    </Blank.Provider>
  </>
}
