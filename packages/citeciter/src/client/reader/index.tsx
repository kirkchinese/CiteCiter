import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { Anchor } from '@citeciter/reader'
import { readerFormat, type ReaderCitation } from '../../shared/reader.ts'
import { DOC_TAB_KIND, RESOURCE_PROTOCOL } from '../../shared/addresses.ts'
import { resourceFailure } from '../resources.ts'
import type { CiterClientHost } from '../host-seams.ts'
import { Button } from '../ui/controls.tsx'
import { dictionaries } from './locale.ts'
import { makeClient, type ReaderClient } from './client.ts'

const prefix = `dsh-resource://${RESOURCE_PROTOCOL}/doc/`
const id = '@kirkchinese/dsh-citeciter/reader'
const Page = lazy(() => import('./page.tsx'))

function readerTitleKey(address: string) {
  return address === prefix + 'library' ? 'library' : 'title'
}

interface Titles {
  getTitle(address: string): string | undefined
  setTitle(address: string, title: string): void
  subscribeTitle(listener: () => void): () => void
}

/** Resolve names from the same opened edition as the viewer, without a second metadata request. */
function ReaderTitle({ useTabInfo, t, subscribeTitle, getTitle }: PropsRuntime<'sidebar.right.pane.tab.title'> &
  PropsLocale<'citeciterReader'> & InjectFace<Titles>) {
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
  ctx.effect(() => ctx.locale.register('citeciterReader', dictionaries), 'citeciter: reader dictionary')
  const t = ctx.locale.bind('citeciterReader')
  const client = makeClient(ctx, host)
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
    name: 'sidebar.right.pane.tab.title', key: id, locale: 'citeciterReader', inject: () => titles,
  }, ReaderTitle))
  const injected: Injected = {
    client, entry, isTopic: host.isTopicSession, setTitle: titles.setTitle,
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
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: id, locale: 'citeciterReader', inject: () => injected,
  }, ReaderTab))
  ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({
    name: 'conversation.chat.assistant-actions', id: 'citeciter.citations', order: 32, locale: 'citeciterReader', inject: () => injected,
  }, Citations))
  return entry
}

interface Injected {
  client: ReaderClient
  entry: ReaderEntry
  route(sourceId: string, address: string): import('../../shared/reader.ts').ReaderInput<'readerOpen'> | undefined
  destination(address: string): Anchor | undefined
  forget(address: string): void
  isTopic: CiterClientHost['isTopicSession']
  setTitle: Titles['setTitle']
}
function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, t }: PropsRuntime<'sidebar.right.pane.tab'> &
  PropsLocale<'citeciterReader'> & InjectFace<Injected>) {
  const { tab } = useTabInfo()
  const portal = useDocumentPortal()
  const address = tab.contentId
  useEffect(() => {
    const close = () => forget(address)
    tab.signal.addEventListener('abort', close, { once: true })
    return () => tab.signal.removeEventListener('abort', close)
  }, [address, tab.signal, forget])
  if (!tab.visible) return null
  const isLibrary = address === prefix + 'library'
  const input = route(sessionId, address)
  if (!isLibrary && !input) return <p role="alert">{t('failed')}</p>
  return <Suspense fallback={<p>{t('loading')}</p>}>
    <Page key={address} sourceId={sessionId} client={client} entry={entry} input={input} portal={portal} title={name => setTitle(address, name)}
      destination={destination(address)} revision={tab.navigation.revision} t={t} />
  </Suspense>
}

function Citations({ sessionId, messageId, useSessions, isTopic, client, entry, t }: PropsRuntime<'conversation.chat.assistant-actions'> & InjectFace<Injected> & PropsLocale<'citeciterReader'>) {
  const topic = useSessions(state => isTopic(state.byId[sessionId]))
  const parent = useSessions(state => state.byId[sessionId]?.parentId)
  const [rows, setRows] = useState<ReaderCitation[]>([])
  useEffect(() => {
    if (!topic || !parent) return
    const controller = new AbortController()
    client.call('readerCitations', { topicId: sessionId, messageId }, controller.signal).then(result => {
      if (!controller.signal.aborted) setRows(result.citations)
    }).catch((_unavailableTopic: unknown) => undefined)
    return () => controller.abort()
  }, [client, topic, parent, sessionId, messageId])
  if (!topic || !parent) return null
  return <>{rows.map(({ citationId, title, anchor }) => {
    const part = anchor.parts[0]!
    const name = title.split(/[\\/]/u).at(-1) || title
    return <Button size="sm" key={citationId} title={name} data-citer-citation={citationId}
      onClick={() => entry.openDocument(parent, anchor.documentId, anchor.revision, anchor, name)}>
      {name.slice(0, 24)} · {part.kind === 'page' ? t('pageNumber', { n: part.page }) : t('lineNumber', { n: part.line ?? 1 })}
    </Button>
  })}</>
}
