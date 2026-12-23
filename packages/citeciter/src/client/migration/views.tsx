import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { MigrationDetails, MigrationIssue } from '../../shared/migration.ts'
import type { CiterClientHost } from '../host-seams.ts'
import type { ReaderEntry } from '../reader/index.tsx'
import type { CiteciterRemoteNamespace } from '../remote.ts'
import { Button, IconButton } from '../ui/controls.tsx'
import settings from '../settings/settings.module.css'
import css from './views.module.css'
import type { Conversion } from './run.ts'

export { dictionaries } from './locale.ts'

type T = TranslateNS<'citeciterMigration' | 'citeciter'>
type API = CiteciterRemoteNamespace
interface Props {
  t: T
  client: {
    status(signal: AbortSignal): ReturnType<API['migrationStatus']>
    issues(signal: AbortSignal): ReturnType<API['migrationIssues']>
    run: Conversion
    dismiss(): ReturnType<API['migrationDismiss']>
    subscribe(listener: () => void): () => void
    changed(): void
  }
}

function useProgress(run: Conversion, t: T) {
  const state = useSyncExternalStore(run.subscribe, run.snapshot)
  switch (state?.type) {
    case 'discovering': return { action: 'stop', text: t('migration.search') } as const
    case 'item': return { action: 'stop', text: t('migration.progress', { index: state.index, total: state.total }) } as const
    case 'paused': return { action: 'retry', text: t('migration.paused') } as const
    case 'failed': return { action: 'retry', text: t('migration.failed') } as const
    case 'done': return { action: 'done', text: t('migration.done', { copied: state.copied, already: state.already, skipped: state.quarantined }) } as const
    default: return undefined
  }
}

/** Home only checks the offer flag. A finished or dismissed conversion stays accessible through Settings. */
export function Card({ t, client, sourceId }: Props & { sourceId: string }) {
  const state = useProgress(client.run, t)
  const [visible, show] = useState(false)
  const [paused, pause] = useState(false)
  const [failed, fail] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    void client.status(request.signal).then(reply => {
      if (!request.signal.aborted && reply.ok) {
        show(!reply.value.complete && !reply.value.dismissed && !reply.value.empty)
        pause(!!reply.value.interrupted)
      }
    }).catch((_disconnected: unknown) => undefined)
    const unsubscribe = client.subscribe(() => { request.abort(); show(false) })
    return () => { request.abort(); unsubscribe() }
  }, [client])
  if (!visible || state?.action === 'done') return null
  const dismiss = async () => {
    try {
      if ((await client.dismiss()).ok) client.changed()
      else fail(true)
    } catch (_disconnected) { fail(true) }
  }
  const action = state?.action ?? (paused ? 'retry' : 'start')
  return <div className={css.banner} data-citeciter-migration={action}>
    <span role="status">{state?.text ?? t(failed ? 'migration.dismissFailed' : paused ? 'migration.paused' : 'migration.offer')}</span>
    <Button size="sm" variant="outline" onClick={() => { if (action === 'stop') client.run.stop(); else void client.run.start(sourceId) }}>{t(`migration.${action}`)}</Button>
    {action !== 'stop' && <IconButton label={t('migration.dismiss')} title={t('migration.dismiss')} look="row"
      onClick={() => { void dismiss() }} icon={<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>} />}
  </div>
}

/** Diagnostic text is shown as text only, never interpreted as markup or used to choose a filesystem path. */
function reason(issue: MigrationIssue, t: T) {
  if ('title' in issue) return t(`migration.warning.${issue.reason}`)
  switch (issue.reason) {
    case 'Invalid Topic metadata, owner or session layout': return t('migration.invalidTopic')
    case 'Invalid document metadata or content size': return t('migration.invalidDocument')
    case 'Unreadable migration report': return t('migration.invalidReport')
    default: return issue.reason
  }
}

export function Report({ t, client }: Props) {
  const state = useProgress(client.run, t)
  const lifetime = useRef<AbortController | undefined>(undefined)
  const [report, set] = useState<{ issues: MigrationIssue[]; complete: boolean; interrupted: boolean; empty: boolean }>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    lifetime.current = new AbortController()
    let controller: AbortController | undefined
    const load = () => {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      void Promise.all([client.status(signal), client.issues(signal)]).then(([status, result]) => {
        if (signal.aborted) return
        if (result.ok && status.ok) {
          set({ ...result.value, complete: status.value.complete, interrupted: !!status.value.interrupted, empty: !!status.value.empty })
          fail(false)
        }
        else fail(true)
      }).catch((_disconnected: unknown) => { if (!signal.aborted) fail(true) })
    }
    load()
    const unsubscribe = client.subscribe(load)
    return () => { unsubscribe(); controller?.abort(); lifetime.current?.abort() }
  }, [client])
  const issues = report?.issues ?? []
  const unresolved = issues.filter(issue => !('title' in issue)).length
  const click = () => {
    if (state?.action === 'stop') client.run.stop()
    else if (lifetime.current) void client.run.start(lifetime.current.signal)
  }
  const label = report?.interrupted ? t('migration.paused') : unresolved ? t('migration.unconverted', { count: unresolved })
    : t(report?.complete ? 'migration.complete' : 'migration.offer')
  const quiet = !failed && !state && (!report || report.empty)
  if (quiet) return <div className={settings.row} data-citeciter-migration-settings="">
    <h3 className={settings.groupTitle}>{t('migration.title')}</h3>
    <Button variant="outline" size="sm" onClick={click} disabled={!report}>{t('migration.again')}</Button>
  </div>
  return <div className={settings.group} data-citeciter-migration-settings="">
    <h3 className={settings.groupTitle}>{t('migration.title')}</h3>
    <div className={settings.card}>
      <div className={settings.row}>
        <div className={settings.text}>
          <span role="status" className={settings.label}>{failed ? t('migration.reportFailed') : state?.text ?? label}</span>
          <span className={settings.hint}>{t('migration.hint')}</span>
        </div>
        <Button variant="outline" size="sm" onClick={click} disabled={!report && !failed}>
          {t(state?.action === 'stop' ? 'migration.stop' : report?.interrupted ? 'migration.retry' : unresolved ? 'migration.retryIssues' : report?.complete ? 'migration.again' : 'migration.start')}
        </Button>
      </div>
      {issues.map(issue => <div className={settings.row} key={`${issue.kind}:${issue.path}:${issue.reason}`}>
        <div className={settings.text}>
          <span className={css.reason}>{'title' in issue ? issue.title || t('topic.untitled') : reason(issue, t)}</span>
          <span className={`${settings.hint} ${css.path}`}>{'title' in issue ? reason(issue, t) : issue.path}</span>
        </div>
      </div>)}
    </div>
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
