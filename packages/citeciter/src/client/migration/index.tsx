import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useEffect } from 'react'
import type { CiterClientHost } from '../host-seams.ts'
import { LOCALE_NAMESPACE } from '../i18n.ts'
import type { ReaderEntry } from '../reader/index.tsx'
import type {} from '../remote.ts'
import { Conversion } from './run.ts'

const Card = lazy(() => import('./views.tsx').then(module => ({ default: module.Card })))
const Report = lazy(() => import('./views.tsx').then(module => ({ default: module.Report })))
const Notice = lazy(() => import('./views.tsx').then(module => ({ default: module.Notice })))

/** Direct, one-shot RPCs only. A reconnect must never retry a copy on the user's behalf. */
export function registerMigration(ctx: Context, host: CiterClientHost, reader: ReaderEntry) {
  const t = ctx.locale.bind(LOCALE_NAMESPACE)
  const service = ctx.remote.citeciter
  const listeners = new Set<() => void>()
  const changed = () => { for (const listener of listeners) listener() }
  const run = new Conversion(signal => service.migration({ action: 'copy' }, signal), changed)
  ctx.effect(() => () => { run.stop() }, 'citeciter: migration progress')
  const client = {
    run, changed,
    status: (signal: AbortSignal) => service.migrationStatus({}, signal),
    issues: (signal: AbortSignal) => service.migrationIssues({}, signal),
    dismiss: () => service.migrationDismiss({}),
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
  const details = (topicId: string, signal: AbortSignal) => service.migrationDetails({ topicId }, signal)
  return {
    Lifetime({ sourceId, signal }: { sourceId: string; signal: AbortSignal }) {
      useEffect(() => run.bindTab(sourceId, signal), [sourceId, signal])
      return null
    },
    HomeCard: ({ sourceId }: { sourceId: string }) => <Suspense fallback={null}><Card sourceId={sourceId} t={t} client={client} /></Suspense>,
    Settings: () => <Suspense fallback={null}><Report t={t} client={client} /></Suspense>,
    TopicNotice: ({ sourceId, topicId }: { sourceId: string; topicId: string }) => !topicId.startsWith('citeciter-') ? null : (
      <Suspense fallback={null}><Notice key={topicId} t={t} topicId={topicId} sourceId={sourceId} details={details}
        open={reader.openDocument} draft={host.draft} /></Suspense>
    ),
  }
}
