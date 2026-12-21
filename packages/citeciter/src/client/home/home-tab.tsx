/** Body of the Citer home tab: reads the Topic list through its injected hook and renders the lazy home page. */
import { lazy, Suspense } from 'react'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicFeed } from '../topic-feed.ts'

/** Business face the home tab registration injects. */
export interface HomeTabInjected {
  readonly hooks: { readonly topics: TopicFeed }
}

/** Props the slot renderer composes for the home tab. */
export type HomeTabProps = InjectFace<HomeTabInjected> & PropsLocale<'citeciter'>

/** The page body arrives in its own chunk the first time a home tab renders. */
const HomePage = lazy(() => import('./home-page.tsx'))

/**
 * Home tab body.
 * @param props - the injected Topic list hook and translator.
 * @returns the tab content.
 */
export function HomeTab({ useTopics, t }: HomeTabProps) {
  const snapshot = useTopics(value => value)
  return (
    <Suspense fallback={null}>
      <HomePage snapshot={snapshot} t={t} />
    </Suspense>
  )
}
