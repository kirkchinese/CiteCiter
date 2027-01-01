/** Reader-only UI, wire client and dictionary load on demand, not with the shell. */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { Anchor } from '@citeciter/reader'
import type { ReaderLink } from '../../shared/reader.ts'
import type { ReadingFacts } from '../page/places.ts'
import { Button, type Portal } from '../ui/buttons.tsx'
import type { Injected, ReaderHint } from './index.tsx'
import type { ReaderT } from './locale.ts'
import { RESOURCE_PROTOCOL } from '../../shared/addresses.ts'
import { readerFloatRect, shouldFloat } from './placement.ts'
import { belowTitles, panelOf } from '../float-place.ts'
import { rememberWorkspace, restoreWorkspace } from './workspaces.ts'
export { makeClient } from './client.ts'
export { dictionaries } from './locale.ts'
const prefix = `dsh-resource://${RESOURCE_PROTOCOL}/doc/`
const Page = lazy(() => import('./page.tsx'))

/** The window's storage, or none where the browser refuses it. */
function storage(): Storage | undefined {
  try { return window.localStorage } catch (_blocked: unknown) { return undefined }
}

export function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, modelGroups, openFile, openTopic, feeds, floats, t }: PropsRuntime<'sidebar.right.pane.tab'> &
  { t: ReaderT } & InjectFace<Injected>) {
  const { tab, panel, sidebar } = useTabInfo()
  const portal = useDocumentPortal()
  const address = tab.contentId
  const root = useRef<HTMLDivElement>(null)
  const models = useMemo(() => modelGroups(sessionId), [modelGroups, sessionId])
  const groups = useSyncExternalStore(models.subscribe, models.getSnapshot)?.groups
  useEffect(() => {
    const close = () => forget(address)
    tab.signal.addEventListener('abort', close, { once: true })
    return () => tab.signal.removeEventListener('abort', close)
  }, [address, tab.signal, forget])
  useLayoutEffect(() => {
    floats.report(sessionId, tab.id, panel.isFloating ? () => { const box = root.current?.getBoundingClientRect(); return box && panelOf(box) } : undefined)
    return () => floats.report(sessionId, tab.id, undefined)
  }, [floats, sessionId, tab.id, panel.id, panel.isFloating])
  // A reader Citer opened beside a Topic in a pane too narrow to read floats upright left of the Topic instead.
  useLayoutEffect(() => {
    const hint = destination(address), element = root.current
    if (hint?.beside === undefined || element === null) return
    const anchor = hint.beside
    delete hint.beside
    const own = element.getBoundingClientRect(), view = element.ownerDocument.defaultView
    if (!view || !shouldFloat(own.width, panel.isFloating, sidebar.fullscreen)) return
    // Left of the Topic, or of this pane's neighbor when the Topic's box is unknown.
    const columnLeft = Math.min(own.left, anchor === null ? own.left - own.width : anchor.left)
    // Below the title bar of a board or reader that already floats there, so both stay reachable.
    client.float(tab.id, belowTitles(readerFloatRect({ width: view.innerWidth, height: view.innerHeight }, Math.max(0, columnLeft)),
      floats.taken(sessionId), view.innerHeight))
  }, [address, tab.navigation.revision, tab.visible])
  const input = useMemo(() => {
    const routed = route(sessionId, address)
    // A workspace preview's path lives in page memory; a small store brings it back after a reload.
    if (routed && 'path' in routed) rememberWorkspace(storage(), address, routed)
    return routed ?? restoreWorkspace(storage(), address, sessionId)
  }, [route, sessionId, address])
  if (!tab.visible) return null
  return <div ref={root} style={{ minWidth: 0, minHeight: 0, height: '100%' }}>
    <Suspense fallback={<p>{t('loading')}</p>}>
      <Page key={address} sourceId={sessionId} client={client} entry={entry} input={input} lost={!input && address !== prefix + 'library'}
        portal={portal} title={name => setTitle(address, name)}
        destination={destination(address)} revision={tab.navigation.revision} t={t} groups={groups} openFile={openFile} openTopic={openTopic} feeds={feeds} />
    </Suspense>
  </div>
}

export function Citations({ sessionId, messageId, useSessions, isTopic, client, entry, t }: PropsRuntime<'conversation.chat.assistant-actions'> & InjectFace<Injected> & { t: ReaderT }) {
  const topic = useSessions(state => isTopic(state.byId[sessionId]))
  const parent = useSessions(state => state.byId[sessionId]?.parentId)
  const [rows, setRows] = useState<ReaderLink[]>([])
  useEffect(() => {
    if (!topic || !parent) return
    const controller = new AbortController()
    client.call('readerCitations', { topicId: sessionId, messageId }, controller.signal).then(result => {
      if (!controller.signal.aborted) setRows(result.citations)
    }).catch((_unavailableTopic: unknown) => undefined)
    return () => controller.abort()
  }, [client, topic, parent, sessionId, messageId])
  if (!topic || !parent) return null
  // A place the answer already links to in its text needs no second button.
  return <>{rows.filter(row => !row.linked).map(({ citationId, title, anchor }) => {
    const part = anchor.parts[0]!
    const name = title.split(/[\\/]/u).at(-1) || title
    return <Button size="sm" key={citationId} title={name} data-citer-citation={citationId}
      onClick={() => entry.openDocument(parent, anchor.documentId, anchor.revision, anchor, name)}>
      {name.slice(0, 24)} · {part.kind === 'page' ? t('pageNumber', { n: part.page }) : t('lineNumber', { n: part.line ?? 1 })}
    </Button>
  })}</>
}

/** What the page's stage gives the reader. */
export interface ReaderStageProps {
  sourceId: string
  /** The Topic the reader belongs to on the page. */
  topicId: string
  document: { documentId: string; revision: string }
  /**
   * A one-shot jump; a new `seq` jumps again. The reader marks the object used, so the page keeps one object per `seq`
   * and a reader mounted again later does not jump a second time.
   */
  destination?: ReaderHint & { seq: number } | undefined
  /** False while another stage shows: the reader stays mounted, so its place and scroll survive the switch. */
  visible: boolean
  portal: Portal
  /** Drawn at the start of the reader's bar: the page's stage switch. */
  leading?: ReactNode
  /** See the reader's `onReading`: the page shown, for the chips above the composer. */
  onReading?: ((facts: ReadingFacts) => void) | undefined
  /** See the reader's `highlight` and `onPlace`: one place lit in the answer, the mark and the card. */
  highlight?: Anchor | undefined
  onPlace?: ((anchor: Anchor | undefined, opened: boolean) => void) | undefined
}

/** The reader on the page's stage, with the side tab's client, words and face; no sidebar placement. */
export function ReaderStage({ sourceId, topicId, document, destination, portal, leading, onReading, highlight, onPlace, client, t, entry, setTitle, modelGroups, openFile, openTopic, feeds }:
  ReaderStageProps & Pick<Injected, 'client' | 'entry' | 'setTitle' | 'modelGroups' | 'openFile' | 'openTopic' | 'feeds'> & { t: ReaderT }) {
  // The Topic is the conversation open beside the document; its source may not be open in this window.
  const models = useMemo(() => modelGroups(topicId), [modelGroups, topicId])
  const groups = useSyncExternalStore(models.subscribe, models.getSnapshot)?.groups
  const input = useMemo(() => ({ sourceId, documentId: document.documentId, revision: document.revision }), [sourceId, document.documentId, document.revision])
  const address = `${prefix}${document.documentId}/${document.revision}`
  // A jump applies once and is marked used on the page's own object. Without a new one the reader is still told its
  // Topic at every mount: another Topic or the side tab may have taken the document meanwhile.
  const hint = useMemo<ReaderHint>(() => destination !== undefined && !destination.used ? destination : { topicId }, [topicId, destination])
  return <div style={{ minWidth: 0, minHeight: 0, height: '100%' }}>
    <Suspense fallback={<p>{t('loading')}</p>}>
      <Page key={address} sourceId={sourceId} client={client} entry={entry} input={input} portal={portal} title={name => setTitle(address, name)}
        destination={hint} revision={destination?.seq ?? 0} t={t} groups={groups} openFile={openFile} openTopic={openTopic} feeds={feeds} leading={leading} stage onReading={onReading} highlight={highlight} onPlace={onPlace} />
    </Suspense>
  </div>
}
