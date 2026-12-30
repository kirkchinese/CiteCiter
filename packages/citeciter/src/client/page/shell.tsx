/**
 * The page frame: header, 返回对话, the remembered view, and every way into a Topic or a document from inside the page.
 * Loads the first time the page is shown; the views load on first use.
 */
import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { readerFormat } from '../../shared/reader.ts'
import type { BoardEntry } from '../board/index.tsx'
import type { CiterController } from '../controller.ts'
import type { CiterClientHost } from '../host-seams.ts'
import { lazyLocale } from '../locale-loader.ts'
import type { TopicMenuTarget } from '../menus.tsx'
import type { ProfileClient } from '../profile/index.tsx'
import type { ReaderEntry } from '../reader/index.tsx'
import type { WorkspaceFeed } from '../session-open.ts'
import { carrierLost, failureReason } from '../streams.ts'
import type { TopicFeeds } from '../topic-feed.ts'
import { BackIcon } from '../topic/icons.tsx'
import type { TopicWords } from '../topic/locale.ts'
import type { TopicTabInjected } from '../topic/topic-tab.tsx'
import { Button } from '../ui/buttons.tsx'
import type { PageConversation, PageServices, PageStream, PageView, PageViewModule, PageViewProps } from './contract.ts'
import type { Layout, PageProps, PageWant } from './index.ts'
import { dictionaries } from './locale.ts'
import { conversationsOf } from './places.ts'
import { createPageStore, wantedView, type PageStore } from './store.ts'
import { topicView } from './topic.tsx'
import css from './page.module.css'
import { newId } from '../new-id.ts'

/** What the composition root hands the shell. */
export interface ShellDeps {
  readonly ctx: Context
  readonly layout: Layout
  /** What the rest of Citer wants on the page; the shell applies each once. */
  readonly wants: ObservableSnapshot<PageWant | undefined>
  /** The conversation on screen before the page. */
  origin(): string | undefined
  /** Load the Topic chunk; resolves its words. */
  topicWords(): Promise<TopicWords>
  /** Inject of the native Topic conversation seat, as in the side tab. */
  conversation(id: SessionId): { hooks: { tokenUsage: ObservableSnapshot<unknown> } }
  /** The native Topic conversation seat of the side tab (`tabs.tsx`), passed in so this chunk does not split the entry. */
  readonly Conversation: typeof import('../tabs.tsx').TopicConversation
  readonly feeds: TopicFeeds
  readonly controller: CiterController
  /** The face a Topic seat gets in the side tab, for one source. */
  topic(sourceId: SessionId): TopicTabInjected
  readonly reader: ReaderEntry
  readonly board: BoardEntry
  readonly profile: ProfileClient
  readonly host: CiterClientHost
}

/** The shell's parts: the composition root's, plus the place store the shell owns. */
export type ShellParts = ShellDeps & { readonly store: PageStore }

/** The page's words, then Citer's. */
export type PageT = TranslateNS<'citeciterPage' | 'citeciter'>

/** Every way to move inside the page; the same object for the page's lifetime. */
export type PageNav = Pick<PageViewProps, 'navigate' | 'openTopic' | 'openDocument' | 'importDocument' | 'prepareDraft' | 'ask' | 'openConversation' | 'back'>

/** Base64 of an upload chunk, in slices small enough for one argument list. */
async function base64(blob: Blob): Promise<string> {
  const data = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(binary)
}

const NONE: readonly string[] = []

function services(deps: ShellParts): PageServices & { unused(): string | undefined } {
  const { ctx } = deps
  let lastList: unknown
  let lastArchived: unknown
  let lastOrigin: string | undefined
  let rows: ReturnType<typeof conversationsOf> = { used: [], unused: undefined }
  const workspaces = () => (ctx.get('workspaces') as WorkspaceFeed | undefined)?.list.getSnapshot()
  const read = () => {
    const list = ctx.sessions.list.getSnapshot(), archived = workspaces()?.archivedSessionIds ?? NONE, origin = deps.origin()
    if (list !== lastList || archived !== lastArchived || origin !== lastOrigin) {
      lastList = list
      lastArchived = archived
      lastOrigin = origin
      rows = conversationsOf(list, archived, origin)
    }
    return rows
  }
  const conversations: ObservableSnapshot<readonly PageConversation[]> = {
    getSnapshot: () => read().used,
    subscribe: listener => ctx.sessions.list.subscribe(listener),
  }
  return {
    remote: ctx.remote.citeciter,
    stream: <T,>(name: string, open: Parameters<PageServices['stream']>[1]) => ctx.remote.$stream<T>({
      name, open: open as never, ended: () => carrierLost(`${name} stream ended`),
    }) as unknown as PageStream<T>,
    profile: deps.profile,
    conversations,
    unused: () => read().unused,
    topicMenu: (target: TopicMenuTarget, point) => { ctx.contextMenus.open({ kind: 'citeciterTopic', value: target }, point) },
    notify: (text, success) => { deps.controller.notify(text, success) },
  }
}

/**
 * Navigation inside the page. A Topic shown here is also the selection the controller pins, so a draft waits for the
 * same live Session the page renders.
 */
export function navigation(deps: ShellParts, t: PageT, origin: () => string | undefined, seat: () => string | undefined): PageNav {
  const { ctx, store, controller } = deps
  const remote = ctx.remote.citeciter
  const failed = (error: unknown): void => { controller.notify(t('notice.actionFailed', { message: failureReason(t, error) })) }
  /** The conversation a new Topic goes beside: the one named, else the one he came from; without one the Topic stands alone in `seat`. */
  const beside = (sourceId?: string): { readonly sourceId: string; readonly standalone?: true } | undefined => {
    const named = sourceId ?? origin()
    if (named) return { sourceId: named }
    const id = seat()
    if (id === undefined) controller.notify(t('page.noConversation'))
    return id === undefined ? undefined : { sourceId: id, standalone: true }
  }
  const prepared = async (input: Parameters<typeof remote.prepare>[0]): Promise<string | undefined> => {
    try {
      const result = await remote.prepare(input)
      if (result.ok) return result.value.topicId
      failed(result.error)
    } catch (error: unknown) { failed(error) }
    return undefined
  }
  const show = (sourceId: string, topicId: string, extra?: Pick<Extract<PageView, { kind: 'topic' }>, 'stage' | 'document'>): void => {
    store.go({ kind: 'topic', sourceId, topicId, ...extra })
    controller.openTopic(sourceId, topicId)
  }
  /**
   * Fill the composer of a new Topic through the controller, the side tab's path: it reuses an unused blank one and
   * waits for the source's previous handoff. The page follows the Topic while it binds. If the draft never reaches the
   * composer, the controller has said why and the page goes back to where the text still is, unless he moved on
   * himself. The same request twice at once (a double click) is one request.
   */
  const pending = new Map<string, Promise<string | undefined>>()
  const compose = (request: Parameters<CiterController['compose']>[0]): Promise<string | undefined> => {
    const { sourceId } = request
    const key = JSON.stringify([sourceId, request.standalone, request.prompt, request.quote])
    const running = pending.get(key)
    if (running !== undefined) return running
    const { view: before } = store.getSnapshot()
    const run = controller.compose(request).then((topicId) => {
      const { view } = store.getSnapshot()
      if (topicId === undefined && view !== before && view.kind === 'topic' && view.sourceId === sourceId) store.go(before)
      return topicId
    }).finally(() => { pending.delete(key) })
    pending.set(key, run)
    return run
  }
  const nav: PageNav = {
    navigate: view => { store.go(view) },
    openTopic: (sourceId, topicId, stage) => { show(sourceId, topicId, { stage }) },
    async openDocument(sourceId, document, options) {
      const place = options.topicId === undefined ? beside(sourceId) : { sourceId }
      const topicId = options.topicId ?? (place && await prepared({ ...place, target: 'active', document: { ...document, title: options.title } }))
      if (place === undefined || topicId === undefined) return
      show(place.sourceId, topicId, { stage: 'document', document })
      if (options.page !== undefined) store.ask({ sourceId: place.sourceId, topicId, stage: 'document', document, hint: { page: options.page } })
    },
    async importDocument(sourceId, file) {
      const format = readerFormat(file.name)
      if (!format) {
        controller.notify(t('page.importFailed', { message: file.name }))
        return false
      }
      let uploadId: string | undefined
      try {
        const call = async <V,>(result: Promise<{ ok: true; value: V } | { ok: false; error: unknown }>): Promise<V> => {
          const settled = await result
          if (!settled.ok) throw settled.error
          return settled.value
        }
        let state = await call(remote.importBegin({ requestId: newId(), format, name: file.name, size: file.size }))
        uploadId = state.uploadId
        while (state.nextByte < file.size) {
          const offset = state.nextByte
          state = await call(remote.importPut({ uploadId, offset, base64: await base64(file.slice(offset, offset + state.maxChunk)) }))
          if (state.nextByte <= offset || state.nextByte > file.size) throw new Error('Invalid upload acknowledgement')
        }
        const edition = await call(remote.importFinish({ uploadId }))
        uploadId = undefined
        await nav.openDocument(sourceId, { documentId: edition.documentId, revision: edition.revision }, { title: edition.title })
        return true
      } catch (error: unknown) {
        if (uploadId !== undefined) await remote.importCancel({ uploadId }).catch((_disconnected: unknown) => undefined)
        controller.notify(t('page.importFailed', { message: failureReason(t, error) }))
        return false
      }
    },
    async prepareDraft(request) {
      const place = beside(request.sourceId)
      if (place === undefined) return false
      const title = request.title?.trim().slice(0, 200)
      return (await compose({ ...place, title: title || undefined, prompt: request.prompt, quote: request.quote })) !== undefined
    },
    async ask(sourceId, text) {
      const place = beside(sourceId)
      const topicId = place && await compose({ ...place, prompt: text })
      if (topicId === undefined) return false
      // Without a model DSH would send to a provider without a key and answer with its error; the text waits in the composer.
      if (deps.feeds.get(place!.sourceId).getSnapshot().topics.topics.find(topic => topic.topicId === topicId)?.modelSelectionRequired) {
        controller.notify(t('page.chooseModel'))
        return true
      }
      // The text is in the composer now; if DSH cannot submit it, it stays there for him to send.
      const binding = ctx.sessions.binding(topicId as SessionId)
      if (binding !== undefined) ctx.conversation.input.for(binding.ctx).submit()
      return true
    },
    openConversation(sourceId) {
      deps.layout.selectPanel(null)
      ;(ctx.get('uiWorkspace') as { openSession(id: SessionId): void } | undefined)?.openSession(sourceId as SessionId)
    },
    back() { deps.layout.selectPanel(null) },
  }
  return nav
}

/** Whether the browser shows this document; a hidden page draws and streams nothing. */
function useVisible(): boolean {
  return useSyncExternalStore(listener => {
    document.addEventListener('visibilitychange', listener)
    return () => { document.removeEventListener('visibilitychange', listener) }
  }, () => document.visibilityState !== 'hidden')
}

/** The page's header: where he is on the left, actions and 返回对话 on the right. */
export function Header({ t, crumbs, children, back, backTitle }: {
  t: PageT; crumbs: ReactNode; children?: ReactNode; back(): void; backTitle?: string | undefined
}) {
  return <header className={css.top}>
    <nav className={css.crumbs} aria-label={t('page.crumbs')}>{crumbs}</nav>
    <span className={css.grow} />
    {children}
    <Button variant="outline" icon={<BackIcon />} onClick={back} title={backTitle}>{t('page.back')}</Button>
  </header>
}

/** One crumb: a button to go there, or the current place. */
export function Crumb({ children, go }: { children: ReactNode; go?: (() => void) | undefined }) {
  return go ? <><button type="button" className={css.crumb} onClick={go}>{children}</button><span className={css.sep} aria-hidden="true">/</span></>
    : <strong className={css.here} aria-current="page">{children}</strong>
}

function ProfileGlyph() {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
    <circle cx="8" cy="5.4" r="2.6" /><path d="M3 13.6c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" />
  </svg>
}

/**
 * Build the page for one plugin lifetime.
 * @param deps - the composition root's parts.
 * @returns the `main` seat's component.
 */
export function shell(root: ShellDeps): ComponentType<PageProps> {
  const { ctx } = root
  const store = createPageStore(window.localStorage)
  const deps: ShellParts = { ...root, store }
  const t: PageT = lazyLocale(ctx, 'citeciterPage')(dictionaries)
  const face = services(deps)
  // Views, cards and drafts use one origin: the conversation he came from, if the page lists it (used and not archived).
  const listedOrigin = (): string | undefined => {
    const id = deps.origin()
    return id !== undefined && face.conversations.getSnapshot().some(c => c.id === id) ? id : undefined
  }
  const nav = navigation(deps, t, listedOrigin, () => face.unused() ?? face.conversations.getSnapshot()[0]?.id)
  // Wants from the reader, a lecture card, a Topic menu or the controller, made while the page is on screen.
  let handled = 0
  const apply = (): void => {
    const want = deps.wants.getSnapshot()
    if (want === undefined || want.seq <= handled) return
    handled = want.seq
    const { view: before } = store.getSnapshot()
    const next = wantedView(before, want)
    if (next !== undefined) store.go(next)
    else if (want.stage === 'document' && want.document !== undefined && !(before.kind === 'topic' && before.sourceId === want.sourceId)) {
      void nav.openDocument(want.sourceId, want.document, { title: want.title ?? t('page.document') })
      return
    }
    if (want.talk) store.talk()
    const now = store.getSnapshot().view
    if (want.stage === 'document' && want.document !== undefined && want.hint !== undefined && now.kind === 'topic') {
      store.ask({ sourceId: now.sourceId, topicId: now.topicId, stage: 'document', document: want.document, hint: want.hint })
    }
  }
  apply()
  ctx.effect(() => deps.wants.subscribe(apply), 'citeciter: page wants')
  // Registered with the shell: only the shell renders this seat, and the entry script stays small.
  ctx.slots.inject('citeciter.page.conversation', () => ctx.slots.register({ name: 'citeciter.page.conversation', inject: deps.conversation }, deps.Conversation))
  const register = (module: PageViewModule<never>): ComponentType<PageViewProps<never>> => {
    if (module.namespace === undefined || module.dictionaries === undefined) return module.default
    // A view declares its own namespace; the loader is generic over it.
    const words = lazyLocale(ctx, module.namespace as 'citeciterPage')(module.dictionaries as typeof dictionaries) as PageViewProps<never>['t']
    return props => <module.default {...props} t={words} />
  }
  const views = {
    home: lazy(() => import('./home/index.tsx').then(module => ({ default: register(module as unknown as PageViewModule<never>) }))),
    profile: lazy(() => import('./profile/index.tsx').then(module => ({ default: register(module as unknown as PageViewModule<never>) }))),
  }
  const Topic = topicView(deps, nav, t)
  const loading = <p className={css.loading} role="status">{t('page.loading')}</p>

  return function Shell(props: PageProps) {
    const place = useSyncExternalStore(store.subscribe, store.getSnapshot)
    const visible = useVisible()
    const origin = deps.origin()
    const conversations = useSyncExternalStore(face.conversations.subscribe, face.conversations.getSnapshot)
    const viewOrigin = origin !== undefined && conversations.some(c => c.id === origin) ? origin : undefined
    const backTitle = useSyncExternalStore(ctx.sessions.list.subscribe, () => origin === undefined ? undefined
      : ctx.sessions.list.getSnapshot().byId[origin as SessionId]?.displayTitle)
    const header = { t, back: nav.back, backTitle: backTitle && t('page.backTitle', { title: backTitle }) }
    const { view } = place
    const shownSource = view.kind === 'topic' ? view.sourceId : undefined, shownTopic = view.kind === 'topic' ? view.topicId : undefined
    // The page pins the Topic it shows (the controller's selection) and releases it when it shows something else or closes.
    // An open Citer tab beside the conversation keeps it: the person goes back to the same Topic, not to the list.
    useEffect(() => {
      if (shownSource === undefined || shownTopic === undefined) return undefined
      return () => { if (!deps.controller.workspace.isOpen(shownSource)) deps.controller.workspace.get(shownSource).clear(shownTopic) }
    }, [shownSource, shownTopic])
    if (view.kind === 'topic') {
      return <div className={css.page} data-citeciter-page="topic">
        <Topic {...props} {...header} view={view} request={place.request} talk={place.talk} visible={visible} />
      </div>
    }
    const View = views[view.kind]
    const home = () => { nav.navigate({ kind: 'home' }) }
    return <div className={css.page} data-citeciter-page={view.kind}>
      <Header {...header} crumbs={view.kind === 'home' ? <Crumb>Citer</Crumb> : <>
        <Crumb go={home}>Citer</Crumb><Crumb>{t('page.profile')}</Crumb><span className={css.note}>{t('page.profileNote')}</span>
      </>}>
        {view.kind === 'home' && <Button icon={<ProfileGlyph />} onClick={() => { nav.navigate({ kind: 'profile' }) }}>{t('page.profile')}</Button>}
      </Header>
      <div className={css.view}>
        <Suspense fallback={loading}>
          <View t={t as never} visible={visible} origin={viewOrigin} services={face} {...nav} />
        </Suspense>
      </div>
    </div>
  }
}
