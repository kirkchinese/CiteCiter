/** Body of the Citer home tab: hands the injected hooks and verbs to the lazy home page. */
import { lazy, Suspense, type ComponentType } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicFeed } from '../topic-feed.ts'

/** A request, from a row menu, to rename one Topic inline; `seq` repeats a request for the same Topic. */
export interface RenameRequest {
  readonly topicId: string
  readonly seq: number
}

/** Business face the home tab registration injects for one source conversation. */
export interface HomeTabInjected {
  readonly hooks: {
    readonly topics: TopicFeed
    readonly archived: TopicFeed
    readonly renameRequest: ObservableSnapshot<RenameRequest | null>
  }
  openTopic(topicId: string): void
  newTopic(): void
  openLibrary(): void
  rename(topicId: string, title: string): Promise<boolean>
  /** Optional card above the Topic list, such as the old-data import; renders nothing when it has nothing to say. */
  readonly HomeCard?: ComponentType<{ readonly sourceId: string }> | undefined
}

/** Props the slot renderer composes for the home tab. */
export type HomeTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderFactories & InjectFace<HomeTabInjected> & PropsLocale<'citeciter'>

/** The page arrives in its own chunk the first time a home tab renders. */
const HomePage = lazy(() => import('./home-page.tsx'))

/**
 * Home tab body.
 * @param props - the source's Topic lists, menus and verbs.
 * @returns the page.
 */
export function HomeTab(props: HomeTabProps) {
  return (
    <Suspense fallback={null}>
      <HomePage
        sourceId={props.sessionId}
        useTopics={props.useTopics}
        useArchived={props.useArchived}
        useRenameRequest={props.useRenameRequest}
        useContextMenu={props.useContextMenu}
        renderFactorySlot={props.renderFactorySlot}
        openTopic={props.openTopic}
        newTopic={props.newTopic}
        openLibrary={props.openLibrary}
        rename={props.rename}
        HomeCard={props.HomeCard}
        t={props.t}
      />
    </Suspense>
  )
}
