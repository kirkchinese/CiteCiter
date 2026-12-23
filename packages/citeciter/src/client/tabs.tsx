/** Eager slots stay small; the list and both native conversation seats share one on-demand chunk. */
import { lazy, Suspense } from 'react'
import { defineStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { parseTopicAddress } from '../shared/addresses.ts'
import type { HomeTabProps } from './home/home-tab.tsx'
import type { TopicConversationProps, TopicTabProps } from './topic/topic-tab.tsx'
import type { FenceProps } from './topic/follow-ups.tsx'
import type { TopicFeed } from './topic-feed.ts'
import { CiterIcon } from './ui/icons.tsx'

/** Persist a navigation pointer only. Never copy a title, quote, draft, or source text into the layout. */
export const workspaceStore = defineStore({
  persist: 'citeciter.workspace',
  init: (): { tab: string; topic: string | null } => ({ tab: '', topic: null }),
  actions: {
    remember(state, tab: string, topic: string | null) { state.tab = tab; state.topic = topic },
  },
})

type Workspace = typeof import('./home/home-tab.tsx')
let preparing: Promise<Workspace> | undefined
let ready: Workspace | undefined
const load = (): Promise<Workspace> => preparing ??= import('./home/home-tab.tsx').then(module => (ready = module))

/** Hover and keyboard focus warm the same promise; a failed speculative fetch can be retried by opening. */
export function preloadWorkspace(): void {
  if (preparing === undefined) void load().catch(() => { preparing = undefined })
}

const Page = lazy(() => load().then(module => ({ default: module.HomeTab })))
const Separate = lazy(() => load().then(module => ({ default: module.TopicTab })))
export const TopicDialogBody = lazy(() => load().then(module => ({ default: module.TopicDialogBody })))
const loading = <div aria-busy="true" style={{ height: 40 }} />

export function HomeTab(props: HomeTabProps) {
  return <Suspense fallback={loading}><Page {...props} /></Suspense>
}

export function TopicTab(props: TopicTabProps) {
  return <Suspense fallback={loading}><Separate {...props} /></Suspense>
}

/** Only the loaded bodies can render this child, so there is no second suspension or composer remount. */
export function TopicConversation(props: TopicConversationProps) {
  return ready === undefined ? loading : <ready.TopicConversation {...props} />
}

/** A Topic cannot render until this chunk is loaded. Never claim another conversation's code block. */
export function FollowUps(props: FenceProps) {
  return ready === undefined ? <>{props.children}</> : <ready.FollowUps {...props} />
}

export function HomeTitle() {
  return <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><CiterIcon />Citer</span>
}

export interface TopicTitleInjected {
  readonly hooks: { readonly topics: TopicFeed }
}

type TopicTitleProps = PropsRuntime<'sidebar.right.pane.tab.title'> & InjectFace<TopicTitleInjected> & PropsLocale<'citeciter'>

/** Live standalone tab title, with the Session title as a fallback while the catalog loads. */
export function TopicTitle({ useTabInfo, useTopics, useSessions, t }: TopicTitleProps) {
  const topicId = parseTopicAddress(useTabInfo().tab.contentId)
  const catalog = useTopics(snapshot => snapshot.topics.topics.find(topic => topic.topicId === topicId)?.title)
  const session = useSessions(state => topicId === undefined ? undefined : state.byId[topicId as SessionId]?.title)
  return <>{catalog?.trim() || session?.trim() || t('topic.untitled')}</>
}
