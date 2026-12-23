import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useSyncExternalStore } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { Anchor } from '@citeciter/reader'
import { readerFormat } from '../../shared/reader.ts'
import { DOC_TAB_KIND, RESOURCE_PROTOCOL } from '../../shared/addresses.ts'
import { resourceFailure } from '../resources.ts'
import type { CiterClientHost } from '../host-seams.ts'
import { LOCALE_NAMESPACE } from '../i18n.ts'
import type { ReaderClient } from './client.ts'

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
  openDocument(sourceId: string, documentId: string, revision: string, anchor?: Anchor, title?: string): void
}

declare module '../resources.ts' {
  interface CiteciterResourceMap { doc: { address: string } }
}

/** A resource address contains no workspace path or quoted text. Keep ephemeral navigation hints local to this window. */
export function registerReader(ctx: Context, host: CiterClientHost): ReaderEntry {
  const t = ctx.locale.bind(LOCALE_NAMESPACE)
  const workspaces = new Map<string, { sourceId: string; path: string }>()
  const anchors = new Map<string, Anchor>()
  const names = new Map<string, string>()
  const listeners = new Set<() => void>()
  const titles: Titles = {
    getTitle: address => names.get(address),
    setTitle(address, title) {
      if (names.get(address) === title) return
      names.set(address, title)
      for (const listener of listeners) listener()
    },
    subscribeTitle(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
  const open = (sourceId: string, address: string) => {
    ctx.sidebarRight.openResourceIn(sourceId as SessionId, address, { kind: DOC_TAB_KIND })
  }
  const entry: ReaderEntry = {
    canRead: path => readerFormat(path) !== undefined,
    openWorkspace(sourceId, path) {
      if (!entry.canRead(path)) return
      const address = prefix + 'workspace/' + crypto.randomUUID()
      workspaces.set(address, { sourceId, path })
      titles.setTitle(address, path.split(/[\\/]/u).at(-1)!)
      open(sourceId, address)
    },
    openLibrary(sourceId) { open(sourceId, prefix + 'library') },
    openDocument(sourceId, documentId, revision, anchor, title) {
      const address = `${prefix}${documentId}/${revision}`
      if (title) titles.setTitle(address, title)
      if (anchor) anchors.set(address, anchor)
      else anchors.delete(address)
      open(sourceId, address)
    },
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
  const injected: Omit<Injected, 'client'> = {
    entry, isTopic: host.isTopicSession, setTitle: titles.setTitle, modelGroups: host.modelGroups, openFile: host.openFile,
    route(sourceId, address) {
      const workspace = workspaces.get(address)
      if (workspace?.sourceId === sourceId) return { sourceId, path: workspace.path }
      const [documentId, revision] = address.slice(prefix.length).split('/')
      if (!documentId || !revision || documentId === 'workspace') return undefined
      return { sourceId, documentId, revision }
    },
    destination: address => anchors.get(address),
    forget(address) { names.delete(address); anchors.delete(address); workspaces.delete(address) },
  }
  // Keep document UI, RPC helpers and reader-only strings off the initial Chat path. Each plugin lifetime owns
  // its own dictionary registration; a chunk arriving after disposal must not register against a dead scope.
  let disposed = false
  ctx.effect(() => () => { disposed = true }, 'citeciter: reader lifetime')
  const load = async () => {
    const surface = await import('./surface.tsx')
    if (disposed) throw new Error('Reader was unloaded')
    ctx.effect(() => ctx.locale.register('citeciterReader', surface.dictionaries), 'citeciter: reader dictionary')
    return { surface, client: surface.makeClient(ctx, host), t: ctx.locale.bind('citeciterReader') }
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
  destination(address: string): Anchor | undefined
  forget(address: string): void
  isTopic: CiterClientHost['isTopicSession']
  setTitle: Titles['setTitle']
  /** Model names of a source conversation; only for a source the reader tab is bound to. */
  modelGroups: CiterClientHost['modelGroups']
  openFile: CiterClientHost['openFile']
}

type TabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsLocale<'citeciter'> & Omit<Injected, 'client'>
type CitationProps = PropsRuntime<'conversation.chat.assistant-actions'> & PropsLocale<'citeciter'> & Omit<Injected, 'client'>
