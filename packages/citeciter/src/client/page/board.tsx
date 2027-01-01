/** The board on the page's stage: the same board page and pieces as the side tab, without its placement and class mode. */
import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import type { BoardPageProps } from '../board/board-page.tsx'
import type { BoardParts } from '../board/index.tsx'
import type { CiterClientHost } from '../host-seams.ts'

/** What the stage gives a board; class mode on the page folds the conversation. */
export type BoardStageProps = Pick<BoardPageProps, 'sourceId' | 'topicId' | 'visible' | 'classMode' | 'portal'>

/**
 * Build the board stage for one plugin lifetime; the board page loads the first time a board is shown.
 * @param ctx - Client context, for the code words.
 * @param parts - the board's own pieces.
 * @param host - the composition root's seams; leaving for a file or the source leaves the page first.
 * @param loading - shown while the board page loads.
 * @returns the stage's component.
 */
export function boardStage(ctx: Context, parts: BoardParts, host: CiterClientHost, loading: ReactNode): ComponentType<BoardStageProps> {
  const Body = lazy(async () => {
    const page = await import('../board/board-page.tsx')
    const t = parts.register(page.dictionaries)
    host.registerCode(page.codeDictionaries)
    const tCode = ctx.locale.bind('citeciterCode')
    return { default: (props: BoardStageProps) => {
      const settings = useSyncExternalStore(parts.settings.subscribe, parts.settings.getSnapshot)
      const request = useSyncExternalStore(parts.playRequests.subscribe, () => parts.playRequests.getSnapshot()[props.topicId])
      return <page.default {...props} key={props.topicId} t={t} tCode={tCode} SaveNote={parts.SaveNote} topicTitle={parts.title(props.topicId)}
        settings={settings} playRequest={request} client={parts.tab.client} scene={parts.tab.scene} expand={undefined} ask={parts.tab.ask} {...parts.tab.host} />
    } }
  })
  return function BoardStage(props: BoardStageProps) {
    return <Suspense fallback={loading}><Body {...props} /></Suspense>
  }
}
