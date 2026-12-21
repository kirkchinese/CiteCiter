/** Browser face of Citer: the `citeciter` Remote namespace, the Topic resource lease and the home tab. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-gateway/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { HOME_TAB_KIND } from '../shared/addresses.ts'
import type { TopicsFrame } from '../shared/protocol.ts'
import { HomeTab, type HomeTabInjected } from './home/home-tab.tsx'
import { DICTIONARIES, LOCALE_NAMESPACE } from './i18n.ts'
import { TYPERT_REMOTE } from './remote.ts'
import { carrierLost } from './streams.ts'
import { createTopicFeeds } from './topic-feed.ts'
import { topicResourceProvider } from './topic-lease.ts'

/** Tab implementation identity: the key of the home body in `sidebar.right.pane.tab`. */
const HOME_TAB_ID = '@kirkchinese/dsh-citeciter/home'

/** Client services Citer registers into. */
export const inject = ['remote', 'sessions', 'resources', 'sidebarRightTabs', 'slots', 'locale']

/**
 * Mount the Remote namespace, then register everything that calls it.
 * @param root - Client plugin context.
 */
export async function apply(root: Context): Promise<void> {
  await root.remote.$mount(TYPERT_REMOTE)
  // The mounted namespace is the child service `remote.citeciter`; Cordis requires it to be injected before use.
  root.inject(['remote.citeciter'], (ctx) => { register(ctx) })
}

function register(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), 'citeciter: dictionary')
  const t = ctx.locale.bind(LOCALE_NAMESPACE)

  const feeds = createTopicFeeds(sourceId => ctx.remote.$stream<TopicsFrame>({
    name: `citeciter topics ${sourceId}`,
    open: signal => ctx.remote.citeciter.topics({ sourceId, includeArchived: false }, signal),
    ended: () => carrierLost('citeciter topics stream ended'),
  }))
  ctx.effect(() => () => feeds.dispose(), 'citeciter: Topic feeds')

  ctx.effect(() => ctx.resources.register(topicResourceProvider(ctx)), 'citeciter: Topic resources')

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: HOME_TAB_ID,
    kind: HOME_TAB_KIND,
    title: () => t('home.title'),
    guide: [{ id: 'citeciter.home', order: 500, title: () => t('home.title'), description: () => t('home.guide') }],
  }), 'citeciter: home tab type')

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: HOME_TAB_ID,
    locale: LOCALE_NAMESPACE,
    inject: (sessionId: string): HomeTabInjected => ({ hooks: { topics: feeds.get(sessionId) } }),
  }, HomeTab))
}
