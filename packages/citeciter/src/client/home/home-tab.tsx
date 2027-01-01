/** A source's Citer workspace: either the catalog or a single retained Topic. */
import { useEffect, useState, type ComponentType } from 'react'
import type { ObservableSnapshot, PropsStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { TopicPanel, type TopicTabInjected } from '../topic/topic-tab.tsx'
import type { TopicWords } from '../topic/locale.ts'
import type { workspaceStore } from '../tabs.tsx'
import type { Context } from '@deepseek-ai/cordis'
import { TopicContext } from '../topic/follow-ups.tsx'
import type { CiteciterRemoteNamespace } from '../remote.ts'
import { registerReasoning } from '../topic/reasoning.ts'
import { registerReadAloud } from '../topic/read-aloud.ts'
import HomePage from './home-page.tsx'

export { TopicTab, TopicConversation } from '../topic/topic-tab.tsx'
export { FollowUps, registerDock } from '../topic/follow-ups.tsx'
/**
 * Shadow DSH's reasoning translation and read-aloud inside Topics; see `../topic/reasoning.ts` and `../topic/read-aloud.ts`.
 * @param slots - the Client plugin's slots service.
 * @param remote - Citer's Remote namespace.
 */
export function registerShadows(slots: Context['slots'], remote: CiteciterRemoteNamespace): void {
  registerReasoning(slots, async (topicId, { text, provider, targetLanguage, sourceLanguage }, signal) => {
    const result = await remote.translateReasoning({ topicId, text, targetLanguage,
      ...provider === undefined ? {} : { provider }, ...sourceLanguage === undefined ? {} : { sourceLanguage } }, signal)
    if (!result.ok) throw result.error
    return result.value.text
  }, TopicContext)
  registerReadAloud(slots, {
    plan: async (target, signal) => {
      const result = await remote.readAloudPlan(target, signal)
      if (!result.ok) throw result.error
      return result.value
    },
    synthesize: (request, signal) => remote.readAloudSynthesize(request, signal),
  }, TopicContext)
}
export { TopicDialogBody } from './topic-dialog.tsx'
export { dictionaries } from '../topic/locale.ts'
export { optionActions } from '../topic/options.ts'
export { citerCallWatch } from '../new-calls.ts'

/** A request, from a row menu, to rename one Topic inline; `seq` repeats a request for the same Topic. */
export interface RenameRequest {
  readonly topicId: string
  readonly seq: number
}

/** Business face the home tab registration injects for one source conversation. */
export interface HomeTabInjected extends TopicTabInjected {
  readonly hooks: TopicTabInjected['hooks'] & {
    readonly selection: ObservableSnapshot<string | undefined>
    readonly renameRequest: ObservableSnapshot<RenameRequest | null>
  }
  retryDeletion(topicId: string): Promise<boolean>
  restoreTopic(topicId: string): void
  rename(topicId: string, title: string): Promise<boolean>
  readonly HomeCard?: ComponentType<{ readonly sourceId: string }> | undefined
  readonly MigrationLifetime: ComponentType<{ sourceId: string; signal: AbortSignal }>
}

export type HomeTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderFactories & PropsRenderSlots<'citeciter.workspace.conversation'> & PropsStore<typeof workspaceStore>
  & InjectFace<HomeTabInjected> & PropsLocale<'citeciter'>
/** What the chunk renders with: the slot's props, translated with the Topic dictionary as well. */
export type HomeProps = Omit<HomeTabProps, 't'> & { t: TopicWords }

/** Keep filters in the tab, not the list, so Back restores the previous search. */
export function HomeTab(props: HomeProps) {
  const topicId = props.useSelection(value => value)
  const { tab } = props.useTabInfo()
  const saved = props.useStore(state => state.tab === tab.id && typeof state.topic === 'string' ? state.topic : null)
  const { topics: catalog, failure } = props.useTopics(snapshot => snapshot)
  const [resuming, setResuming] = useState(topicId === undefined && saved !== null)
  const { actions, restoreTopic } = props
  useEffect(() => {
    if (resuming) {
      if (!catalog.loaded && failure === undefined && topicId === undefined) return
      setResuming(false)
      if (topicId === undefined && saved !== null && catalog.topics.some(row => row.topicId === saved && !row.deletionPending)) {
        restoreTopic(saved)
        return
      }
    }
    if ((topicId ?? null) !== saved) actions.remember(tab.id, topicId ?? null)
  }, [actions, catalog, failure, resuming, saved, restoreTopic, tab.id, topicId])
  const [query, setQuery] = useState('')
  const [archived, setArchived] = useState(false)
  return <>
    <props.MigrationLifetime sourceId={props.sessionId} signal={tab.signal} />
    {topicId !== undefined ? <TopicPanel key={topicId} {...props} topicId={topicId} separate={false}>
      {props.renderSlot('citeciter.workspace.conversation', {})}
    </TopicPanel> : resuming ? <div aria-busy="true" style={{ height: 40 }} />
      : <HomePage {...props} query={query} setQuery={setQuery} archived={archived} setArchived={setArchived} />}
  </>
}
