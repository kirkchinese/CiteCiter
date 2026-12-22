import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useEffect, useRef, useState } from 'react'
import type { MigrationDetails } from '../../shared/migration.ts'
import type { CiterClientHost } from '../host-seams.ts'
import type { ReaderEntry } from '../reader/index.tsx'
import type { CiteciterRemoteNamespace } from '../remote.ts'
import { Button } from '../ui/controls.tsx'
import css from './views.module.css'

type T = TranslateNS<'citeciter'>
type API = CiteciterRemoteNamespace

/** Closing the tab cancels discovery or copying. A later click resumes from durable receipts. */
export function Card({ t, status, start }: { t: T; status: (signal: AbortSignal) => ReturnType<API['migrationStatus']>;
  start: (signal: AbortSignal) => ReturnType<API['migration']> }) {
  const run = useRef<AbortController | undefined>(undefined)
  const [state, set] = useState<{ text: string; action: 'start' | 'retry' | 'stop' | 'done' }>()
  useEffect(() => {
    const request = new AbortController()
    void status(request.signal).then(reply => {
      if (!request.signal.aborted && reply.ok && !reply.value.complete) set({ text: t('migration.offer'), action: 'start' })
    }).catch((_disconnected: unknown) => undefined)
    return () => { request.abort(); run.current?.abort() }
  }, [status, t])
  if (!state) return null
  const click = async () => {
    if (run.current) {
      run.current.abort()
      set({ text: t('migration.paused'), action: 'retry' })
      return
    }
    const controller = new AbortController()
    run.current = controller
    set({ text: t('migration.search'), action: 'stop' })
    let warning = false, done = false
    try {
      for await (const frame of start(controller.signal)) {
        if (controller.signal.aborted) break
        if (frame.type === 'item') {
          warning ||= !!frame.warning
          set({ text: t('migration.progress', { index: frame.index, total: frame.total }), action: 'stop' })
        } else if (frame.type === 'done') {
          done = true
          const text = t('migration.done', { copied: frame.copied, already: frame.already, skipped: frame.quarantined })
          set({ text: warning ? `${text} ${t('migration.warning')}` : text, action: frame.quarantined ? 'retry' : 'done' })
        }
      }
    } catch (_streamLost) { /* Never reconnect or replay a lost conversion request. */ }
    finally {
      run.current = undefined
      if (!done && !controller.signal.aborted) set({ text: t('migration.failed'), action: 'retry' })
    }
  }
  return <div className={css.row} data-citeciter-migration={state.action}>
    <span role="status">{state.text}</span>
    {state.action !== 'done' && <Button size="sm" variant="outline" onClick={() => { void click() }}>{t(`migration.${state.action}`)}</Button>}
  </div>
}

/** Only migrated Topics have legacy navigation and recovery data. Neither action sends a message. */
export function Notice({ topicId, sourceId, details, open, draft, t }: {
  topicId: string; sourceId: string; t: T; open: ReaderEntry['openDocument']; draft: CiterClientHost['draft']
  details: (topicId: string, signal: AbortSignal) => ReturnType<API['migrationDetails']>
}) {
  const [data, set] = useState<MigrationDetails>()
  const [failed, fail] = useState(false)
  const [busy, pending] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    void details(topicId, request.signal).then(reply => {
      if (!request.signal.aborted && reply.ok) set(reply.value)
    }).catch((_disconnected: unknown) => undefined)
    return () => request.abort()
  }, [topicId, details])
  if (!data?.draft && !data?.document) return null
  const book = data.document
  const restore = async () => {
    if (busy || !data.draft) return
    pending(true)
    try {
      const result = await draft({ sourceId, topicId, quote: '', prompt: data.draft })
      fail(!result.ok)
      if (result.ok) set({ document: book })
    } catch (_unavailableComposer) { fail(true) } finally { pending(false) }
  }
  return <div className={css.row}>
    {book && <Button size="sm" title={book.title} onClick={() => open(sourceId, book.documentId, book.revision, book.anchor)}>{t('migration.open')}</Button>}
    {data.draft && <Button size="sm" disabled={busy} onClick={() => { void restore() }}>{t('migration.draft')}</Button>}
    {failed && <span role="alert">{t('migration.draftFailed')}</span>}
  </div>
}
