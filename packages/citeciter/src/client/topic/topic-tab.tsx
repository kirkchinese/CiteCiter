/**
 * The Topic tab: the tab's resource holds the residency lease and the retained Session, the body binds that Session
 * around a session-scoped child slot, and the child renders the host's own Conversation (`conversation.content`,
 * embedded, Chat only). Citer draws no transcript, composer or tool card of its own.
 */
import type { ComponentType } from 'react'
import type { ConversationViewsProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { parseTopicAddress } from '../../shared/addresses.ts'
import type { TopicFeed } from '../topic-feed.ts'
import type {} from '../resources.ts'
import css from './topic.module.css'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /** Session-scoped Conversation occurrence hosted by one Citer Topic tab. */
    'citeciter.topic.conversation': { kind: 'single'; scope: 'session' }
  }
}

/** Optional notice above a Topic's conversation, such as a migrated Topic's old draft; renders nothing when idle. */
export interface TopicTabInjected {
  readonly TopicNotice?: ComponentType<{ readonly sourceId: string; readonly topicId: string }> | undefined
}

/** Full props of the Topic tab body. */
export type TopicTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderSlots<'citeciter.topic.conversation'>
  & InjectFace<TopicTabInjected> & PropsLocale<'citeciter'>

/**
 * Topic tab body.
 * @param props - tab hooks, the resource hook and the Session binding helpers.
 * @returns the native Conversation of the Topic, or its loading or failure line.
 */
export function TopicTab({ sessionId, useTabInfo, useResource, SessionProvider, renderSlot, TopicNotice, t }: TopicTabProps) {
  const { tab } = useTabInfo()
  const resource = useResource<'citeciter'>(tab.contentId)
  const value = resource.value
  if (value?.kind !== 'topic') {
    const message = resource.status === 'failed' ? t('topic.failed', { message: resource.failure?.message ?? '' }) : t('topic.loading')
    return <p className={css.status} role={resource.status === 'failed' ? 'alert' : undefined}>{message}</p>
  }
  return (
    <div className={css.root} data-citeciter-topic={value.value.sessionId}>
      {TopicNotice !== undefined && <TopicNotice sourceId={sessionId} topicId={value.value.sessionId} />}
      <SessionProvider session={value.value}>{renderSlot('citeciter.topic.conversation', {})}</SessionProvider>
    </div>
  )
}

/** The Topic's one View: the host Chat. */
function TopicViews(props: ConversationViewsProps) {
  return <>{props.renderSlot('conversation.session', { view: 'chat' })}</>
}

/** Workspace picks never happen in a Topic (no hero); the handler exists because the Factory requires it. */
const noWorkspace = (): Promise<void> => Promise.resolve()

/** Full props of the session-scoped Conversation child. */
export type TopicConversationProps = PropsRuntime<'citeciter.topic.conversation'> & PropsRenderFactories

/**
 * The host Conversation of the bound Topic, without the new-session hero (S0 §5.8).
 * @param props - Session and Conversation hooks and the Factory renderer.
 * @returns the embedded Conversation content.
 */
export function TopicConversation({ sessionId, useSession, useSessions, useConversation, renderFactorySlot }: TopicConversationProps) {
  const engaged = useConversation(conversation => conversation.activeTargets.size > 0)
  const started = useSession(session => !session.blank && !session.awaitingFirstTurn)
  const running = useSession(session => session.running)
  const loading = useSession(session => session.openState === 'loading')
  const listedBlank = useSessions(state => state.byId[sessionId]?.blank === true)
  const settling = !engaged && !started && !running && loading && !listedBlank
  return renderFactorySlot('conversation.content', {
    variant: 'embedded', phase: settling ? 'settling' : 'active', hero: false, onWorkspaceSelected: noWorkspace,
  }, { slots: { views: TopicViews } })
}

/** Topic list hook injected into the title. */
export interface TopicTitleInjected {
  readonly hooks: { readonly topics: TopicFeed }
}

/** Full props of the live tab title. */
export type TopicTitleProps = PropsRuntime<'sidebar.right.pane.tab.title'> & InjectFace<TopicTitleInjected> & PropsLocale<'citeciter'>

/**
 * Live title of a Topic tab: the catalog title of the sidebar's conversation, else the Session's title.
 * @param props - tab info, the source's Topic list and the Session list.
 * @returns the title text.
 */
export function TopicTitle({ useTabInfo, useTopics, useSessions, t }: TopicTitleProps) {
  const { tab } = useTabInfo()
  const topicId = parseTopicAddress(tab.contentId)
  const catalog = useTopics(snapshot => snapshot.topics.topics.find(topic => topic.topicId === topicId)?.title)
  const session = useSessions(state => topicId === undefined ? undefined : state.byId[topicId as SessionId]?.title)
  const title = [catalog, session].find(value => value !== undefined && value.trim() !== '')
  return <>{title ?? t('topic.untitled')}</>
}
