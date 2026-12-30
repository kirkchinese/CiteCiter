/** Eager slots stay small; the list and both native conversation seats share one on-demand chunk. */
import { createElement, lazy, Suspense, type ComponentType } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { defineStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { MenuAction } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import { parseTopicAddress } from '../shared/addresses.ts'
import type { HomeTabProps } from './home/home-tab.tsx'
import type { DialogHostProps, TopicDialog } from './menus.tsx'
import type { TopicConversationProps, TopicTabProps } from './topic/topic-tab.tsx'
import type { FenceProps } from './topic/follow-ups.tsx'
import type { TopicWords } from './topic/locale.ts'
import type { TranslateReasoning } from './topic/reasoning.ts'
import type { TopicFeed } from './topic-feed.ts'
import { topicTitle } from './topic/title.ts'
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
// Set by every plugin start before any slot renders.
let words!: (value: Workspace['dictionaries']) => TopicWords
let slots!: Context['slots']
let reasoning!: TranslateReasoning

/** Each plugin start hands over its loader and slots; a chunk loaded by an earlier start registers again at once, never during a render. */
export function setTopicWords(value: (dictionaries: Workspace['dictionaries']) => TopicWords, own: Context['slots'], translate: TranslateReasoning): void {
  words = value
  slots = own
  reasoning = translate
  if (ready !== undefined) start(ready)
}

/** Registers the chunk's dictionary on first use, so it is in place before any of its components renders. */
const translate = (module: Workspace): TopicWords => words(module.dictionaries)
const start = (module: Workspace): void => { translate(module); module.registerDock(slots); module.registerReasoning(slots, reasoning) }

const load = (): Promise<Workspace> => preparing ??= import('./home/home-tab.tsx').then(module => {
  start(module)
  return (ready = module)
}).catch((error: unknown) => {
  // The next use tries again.
  preparing = undefined
  throw error
})

/** The options of a Topic's menu; that menu only shows on a Topic, whose chunk is already loaded. */
export const topicOptions = (form: ConfigForm<unknown>): Promise<MenuAction[]> => load().then(module => module.optionActions(form, translate(module)))

/** Load the Topic chunk for the page, which renders its seats itself; resolves the Topic words. */
export const topicWords = (): Promise<TopicWords> => load().then(translate)

/** The watcher of new calls comes with the Topic chunk, which every Topic lease needs anyway. */
export const callWatch = (): Promise<Workspace['citerCallWatch']> => load().then(module => module.citerCallWatch)

/** Hover and keyboard focus warm the same promise. */
export function preloadWorkspace(): void {
  void load().catch((_unloaded: unknown) => undefined)
}

interface Seats { HomeTab: HomeTabProps; TopicTab: TopicTabProps; TopicDialogBody: DialogHostProps & { dialog: NonNullable<TopicDialog> } }

/** A seat of the chunk, rendered with the Topic dictionary in place of the slot's translator. */
function seat<K extends keyof Seats>(name: K) {
  // TypeScript cannot correlate `module[name]` with `Seats[K]`; each export takes its slot's props with the wider `t`.
  return lazy(() => load().then(module => ({ default: (props: Seats[K]) => createElement(module[name] as ComponentType<Seats[K]>, { ...props, t: translate(module) }) })))
}

const Page = seat('HomeTab')
const Separate = seat('TopicTab')
export const TopicDialogBody = seat('TopicDialogBody')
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

/** Live standalone tab title. */
export function TopicTitle({ useTabInfo, useTopics, t }: TopicTitleProps) {
  const topicId = parseTopicAddress(useTabInfo().tab.contentId)
  const row = useTopics(snapshot => snapshot.topics.topics.find(topic => topic.topicId === topicId))
  return <>{topicTitle(row, t('topic.untitled'))}</>
}
