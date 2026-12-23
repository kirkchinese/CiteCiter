/** Reader-only UI, wire client and dictionary load on demand, not with the shell. */
import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ReaderCitation } from '../../shared/reader.ts'
import { Button } from '../ui/buttons.tsx'
import type { Injected } from './index.tsx'
import type { ReaderT } from './locale.ts'
import { RESOURCE_PROTOCOL } from '../../shared/addresses.ts'
export { makeClient } from './client.ts'
export { dictionaries } from './locale.ts'
const prefix = `dsh-resource://${RESOURCE_PROTOCOL}/doc/`
const Page = lazy(() => import('./page.tsx'))

export function ReaderTab({ useTabInfo, useDocumentPortal, sessionId, client, entry, route, destination, forget, setTitle, modelGroups, openFile, t }: PropsRuntime<'sidebar.right.pane.tab'> &
  { t: ReaderT } & InjectFace<Injected>) {
  const { tab } = useTabInfo()
  const portal = useDocumentPortal()
  const address = tab.contentId
  const models = useMemo(() => modelGroups(sessionId), [modelGroups, sessionId])
  const groups = useSyncExternalStore(models.subscribe, models.getSnapshot)?.groups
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
      destination={destination(address)} revision={tab.navigation.revision} t={t} groups={groups} openFile={openFile} />
  </Suspense>
}

export function Citations({ sessionId, messageId, useSessions, isTopic, client, entry, t }: PropsRuntime<'conversation.chat.assistant-actions'> & InjectFace<Injected> & { t: ReaderT }) {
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
