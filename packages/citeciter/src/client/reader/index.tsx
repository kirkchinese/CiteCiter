import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useSyncExternalStore } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { Anchor } from '@citeciter/reader'
import { readerFormat, type ReaderOpenMeta } from '../../shared/reader.ts'
import { DOC_TAB_KIND, RESOURCE_PROTOCOL } from '../../shared/addresses.ts'
import { resourceFailure } from '../resources.ts'
import type { CiterClientHost } from '../host-seams.ts'
import type { SyncedFields } from '../controller.ts'
import type { TopicFeeds } from '../topic-feed.ts'
import type { Floats } from '../floats.ts'
import { LOCALE_NAMESPACE } from '../i18n.ts'
import type { ReaderClient } from './client.ts'
import { storage, storedNames, storeName } from './names.ts'
import { newId } from '../new-id.ts'

const prefix = `dsh-resource://${RESOURCE_PROTOCOL}/doc/`
const id = '@kirkchinese/dsh-citeciter/reader'

function readerTitleKey(address: string) {
  return address === prefix + 'library' ? 'home.library' : 'reader.title'
}

interface Titles {
  getTitle(address: string): string | undefined
  setTitle(address: string, title: string): void
  subscribeTitle(listener: () => void): () => void
}

/** Resolve names from the same opened edition as the viewer, without a second metadata request. */
function ReaderTitle({ useTabInfo, t, subscribeTitle, getTitle }: PropsRuntime<'sidebar.right.pane.tab.title'> &
  PropsLocale<'citeciter'> & InjectFace<Titles>) {
  const { tab } = useTabInfo()
  const value = useSyncExternalStore(subscribeTitle, () => getTitle(tab.contentId)) ?? t(readerTitleKey(tab.contentId))
  return <span title={value} data-citer-doc-title="" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
}

/** Entry points used by the file menu, document-preview header, Citer home and citation actions. */
export interface ReaderEntry {
  canRead(path: string): boolean
  openWorkspace(sourceId: string, path: string): void
  openLibrary(sourceId: string): void
  openDocument(sourceId: string, documentId: string, revision: string, anchor?: Anchor, title?: string, hint?: Omit<ReaderHint, 'anchor'>): void
  /**
   * Open a document a model opened in a Topic beside that Topic, and link the reader to it. `anchor` is the box of the
   * Topic's row, `null` for a Topic on screen whose box is unknown; without `explicit` this is the automatic open, which
   * follows `boardAutoOpen`, needs the Topic on screen and reopens a closed reader at most once per document and Topic
   * in ten minutes.
   */
  openBeside(sourceId: string, topicId: string, meta: ReaderOpenMeta, anchor?: { left: number; width: number } | null, explicit?: boolean): void
  /** Open a `https://cite.invalid/<id>` link of a Topic's answer at its place; `anchor` is the Topic's box. */
  openCitation(sourceId: string, topicId: string, citationId: string, anchor?: { left: number; width: number }): void
  /** A Topic was deleted: readers linked to it fall back to the Host's choice and say so. */
  forgetTopic(topicId: string): void
  /** Load the reader for the page's stage: the same chunk, client, words and tab face as the side tab. */
  stage(): Promise<ReaderStageParts>
}

/** What the page's stage draws the reader with; see `surface.ReaderStage`. */
export interface ReaderStageParts {
  readonly surface: typeof import('./surface.tsx')
  readonly client: ReaderClient
  readonly t: import('./locale.ts').ReaderT
  readonly injected: Omit<Injected, 'client'>
}

/** Where a reader opens: a passage or page, the 对照代码 view, and for one opened beside a Topic, that Topic's box. */
export interface ReaderHint {
  anchor?: Anchor | undefined
  page?: number | undefined
  code?: boolean | undefined
  /** The Topic the reader belongs to from now on. */
  topicId?: string | undefined
  /** Consumed once by the tab: float when docked too narrow; `null` when the Topic's box is unknown. */
  beside?: { left: number; width: number } | null | undefined
  /**
   * Set by the tab once it applied the hint. A hidden reader unmounts, and the hint stays until the tab closes; shown
   * again, the reader keeps the reader's place and Topic instead of jumping back.
   */
  used?: true | undefined
}

declare module '../resources.ts' {
  interface CiteciterResourceMap { doc: { address: string } }
}

/**
 * A resource address contains no workspace path or quoted text. Navigation hints stay in this window's memory; document
 * titles (`names.ts`) and workspace preview paths (`workspaces.ts`) are kept in this browser's storage, shared by its windows.
 */
export function registerReader(ctx: Context, host: CiterClientHost, config: SyncedFields, feeds: TopicFeeds, floats: Floats): ReaderEntry {
  const t = ctx.locale.bind(LOCALE_NAMESPACE)
  const workspaces = new Map<string, { sourceId: string; path: string }>()
  const hints = new Map<string, ReaderHint>()
  const names = storedNames(storage())
  const listeners = new Set<() => void>()
  const titles: Titles = {
    getTitle: address => names.get(address),
    setTitle(address, title) {
      if (names.get(address) === title) return
      names.set(address, title)
      storeName(storage(), address, title)
      for (const listener of listeners) listener()
    },
    subscribeTitle(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
  const open = (sourceId: string, address: string, beside?: unknown) => {
    ctx.sidebarRight.openResourceIn(sourceId as SessionId, address, { kind: DOC_TAB_KIND, ...beside !== undefined && { preferNewPane: true } })
  }
  const entry: ReaderEntry = {
    canRead: path => readerFormat(path) !== undefined,
    openWorkspace(sourceId, path) {
      if (!entry.canRead(path)) return
      const address = prefix + 'workspace/' + newId()
      workspaces.set(address, { sourceId, path })
      titles.setTitle(address, path.split(/[\\/]/u).at(-1)!)
      open(sourceId, address)
    },
    openLibrary(sourceId) { open(sourceId, prefix + 'library') },
    openDocument(sourceId, documentId, revision, anchor, title, hint) {
      const address = `${prefix}${documentId}/${revision}`
      if (title) titles.setTitle(address, title)
      // While the page "Citer" is on screen DSH has no right sidebar: the page's stage shows the document instead.
      if (host.stage?.({ sourceId, ...(hint?.topicId && { topicId: hint.topicId }), stage: 'document', document: { documentId, revision },
        title: title ?? titles.getTitle(address), hint: { anchor, ...hint } })) return
      hints.set(address, { anchor, ...hint })
      open(sourceId, address, hint?.beside)
    },
    openBeside(...args) { void reader().then(loaded => loaded.client.beside(entry, ...args)).catch((_unloaded: unknown) => undefined) },
    openCitation(...args) { void reader().then(loaded => loaded.client.citation(entry, ...args)).catch((_unloaded: unknown) => undefined) },
    // Never loads the reader: a window that never opened one has no links.
    forgetTopic(topicId) { void loaded?.then(value => value.client.links.forget(topicId)).catch((_unloaded: unknown) => undefined) },
    stage: () => reader().then(value => ({ ...value, injected })),
  }
  ctx.effect(() => host.routeResources('doc', async function* (address) {
    if (!address.startsWith(prefix)) yield resourceFailure('Invalid reader address')
    else yield { ok: true, value: { address } }
  }), 'citeciter: document resources')
  ctx.effect(() => ctx.sidebarRightTabs.register({ id, kind: DOC_TAB_KIND, patterns: [`${prefix}**`],
    title: address => titles.getTitle(address) ?? t(readerTitleKey(address)),
  }), 'citeciter: reader tab type')
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title', key: id, locale: LOCALE_NAMESPACE, inject: () => titles,
  }, ReaderTitle))
  const injected: Omit<Injected, 'client'> = { feeds, floats,
    entry, isTopic: host.isTopicSession, setTitle: titles.setTitle, modelGroups: host.modelGroups, openFile: host.openFile, openTopic: host.openTopic,
    route(sourceId, address) {
      const workspace = workspaces.get(address)
      if (workspace?.sourceId === sourceId) return { sourceId, path: workspace.path }
      const [documentId, revision] = address.slice(prefix.length).split('/')
      if (!documentId || !revision || documentId === 'workspace') return undefined
      return { sourceId, documentId, revision }
    },
    destination: address => hints.get(address),
    forget(address) { names.delete(address); storeName(storage(), address); hints.delete(address); workspaces.delete(address) },
  }
  // Keep document UI, RPC helpers and reader-only strings off the initial Chat path. Each plugin lifetime owns
  // its own dictionary registration; a chunk arriving after disposal must not register against a dead scope.
  let disposed = false
  ctx.effect(() => () => { disposed = true }, 'citeciter: reader lifetime')
  const load = async () => {
    const surface = await import('./surface.tsx')
    if (disposed) throw new Error('Reader was unloaded')
    ctx.effect(() => ctx.locale.register('citeciterReader', surface.dictionaries), 'citeciter: reader dictionary')
    return { surface, client: surface.makeClient(ctx, host, config), t: ctx.locale.bind('citeciterReader') }
  }
  let loaded: ReturnType<typeof load> | undefined
  const reader = () => loaded ??= load()
  const Tab = lazy(async () => {
    const { surface, client, t } = await reader()
    return { default: (props: TabProps) => <surface.ReaderTab {...props} client={client} t={t} /> }
  })
  const Links = lazy(async () => {
    const { surface, client, t } = await reader()
    return { default: (props: CitationProps) => <surface.Citations {...props} client={client} t={t} /> }
  })
  function ReaderTab(props: TabProps) {
    return <Suspense fallback={null}><Tab {...props} /></Suspense>
  }
  function Citations(props: CitationProps) {
    const topic = props.useSessions(state => props.isTopic(state.byId[props.sessionId]))
    return topic ? <Suspense fallback={null}><Links {...props} /></Suspense> : null
  }
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: id, locale: LOCALE_NAMESPACE, inject: () => injected,
  }, ReaderTab))
  ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({
    name: 'conversation.chat.assistant-actions', id: 'citeciter.citations', order: 32, locale: LOCALE_NAMESPACE, inject: () => injected,
  }, Citations))
  return entry
}

export interface Injected {
  client: ReaderClient
  entry: ReaderEntry
  route(sourceId: string, address: string): import('../../shared/reader.ts').ReaderInput<'readerOpen'> | undefined
  destination(address: string): ReaderHint | undefined
  forget(address: string): void
  /** Topic rows by source: titles, running state and the reader's Topic menu. */
  feeds: TopicFeeds
  /** Where Citer's floating panels are; the reader tab reports its own and floats clear of the others' title bars. */
  floats: Floats
  isTopic: CiterClientHost['isTopicSession']
  setTitle: Titles['setTitle']
  /** Model names of a source conversation; only for a source the reader tab is bound to. */
  modelGroups: CiterClientHost['modelGroups']
  openFile: CiterClientHost['openFile']
  openTopic: CiterClientHost['openTopic']
}

type TabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsLocale<'citeciter'> & Omit<Injected, 'client'>
type CitationProps = PropsRuntime<'conversation.chat.assistant-actions'> & PropsLocale<'citeciter'> & Omit<Injected, 'client'>
