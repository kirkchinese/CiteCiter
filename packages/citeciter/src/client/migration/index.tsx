import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense } from 'react'
import type { CiterClientHost } from '../host-seams.ts'
import { LOCALE_NAMESPACE } from '../i18n.ts'
import type { ReaderEntry } from '../reader/index.tsx'
import type {} from '../remote.ts'

const Card = lazy(() => import('./views.tsx').then(module => ({ default: module.Card })))
const Notice = lazy(() => import('./views.tsx').then(module => ({ default: module.Notice })))

/** Direct, one-shot RPCs only. A reconnect must never retry a copy on the user's behalf. */
export function registerMigration(ctx: Context, host: CiterClientHost, reader: ReaderEntry) {
  const t = ctx.locale.bind(LOCALE_NAMESPACE)
  const service = ctx.remote.citeciter
  const status = (signal: AbortSignal) => service.migrationStatus({}, signal)
  const start = (signal: AbortSignal) => service.migration({ action: 'copy' }, signal)
  const details = (topicId: string, signal: AbortSignal) => service.migrationDetails({ topicId }, signal)
  return {
    HomeCard: () => <Suspense fallback={null}><Card t={t} status={status} start={start} /></Suspense>,
    TopicNotice: ({ sourceId, topicId }: { sourceId: string; topicId: string }) => !topicId.startsWith('citeciter-') ? null : (
      <Suspense fallback={null}><Notice key={topicId} t={t} topicId={topicId} sourceId={sourceId} details={details}
        open={reader.openDocument} draft={host.draft} /></Suspense>
    ),
  }
}
