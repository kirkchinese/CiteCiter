/**
 * Topics and their subagents stay out of the host's session-log upload and session telemetry (product rule 6). Both
 * integrations are optional host services, so their contracts are declared here structurally instead of importing
 * their packages (`@deepseek-ai/dsh-session-log-deepseek` would pull the OpenTelemetry SDK into the build graph).
 *
 * Session tools (`session_search`, `session_event_*`, `session_trace`) can still list a Topic while its tab keeps it
 * resident; their results are not filtered, because their model-facing text has no stable structure to filter
 * safely, and the owner accepted this runtime visibility.
 */
import type { Context } from '@deepseek-ai/cordis'

/** Request identity the DeepSeek session-log upload checks (`SessionLogUploadRequest`, 0.3.0-rc.4). */
interface SessionLogUploadRequest {
  readonly sessionId: string
  readonly purpose?: string
}

/** The part of the `sessionLogDeepSeek` service Citer uses. */
interface SessionLogUploadExclusions {
  registerExclusion(exclude: (request: SessionLogUploadRequest) => boolean): () => Promise<void>
}

/** The fields of a telemetry record Citer reads (`SessionTelemetryRecord`, 0.3.0-rc.4). */
interface SessionTelemetryRecord {
  readonly sourceEvent?: { readonly sessionId: string }
  readonly attributes: Readonly<Record<string, string | number>>
}

declare module '@deepseek-ai/cordis' {
  interface Events {
    /** Redaction waterfall of `@deepseek-ai/dsh-session-telemetry`; a throwing listener withholds the record. */
    'session-telemetry/record'(record: SessionTelemetryRecord, next: () => SessionTelemetryRecord): SessionTelemetryRecord
  }
}

/** Error thrown inside the telemetry waterfall to withhold one Topic record. */
export class TopicTelemetryWithheld extends Error {
  override readonly name = 'TopicTelemetryWithheld'
}

/**
 * Register both exclusions for the life of `ctx`.
 * @param ctx - the Remote service context.
 * @param isTopic - whether a Session id is a Topic or a subagent of one.
 */
export function excludeTopics(ctx: Context, isTopic: (sessionId: string) => boolean): void {
  ctx.inject(['sessionLogDeepSeek'], (scope) => {
    const service = (scope as unknown as { sessionLogDeepSeek: SessionLogUploadExclusions }).sessionLogDeepSeek
    service.registerExclusion(request => isTopic(request.sessionId))
  })
  // Telemetry capture runs only after explicit user feedback. The documented way to withhold a record is to throw
  // in this waterfall; the coordinator then logs one warning per withheld record.
  ctx.on('session-telemetry/record', (record, next) => {
    const sessionId = record.sourceEvent?.sessionId ?? record.attributes['session.id']
    if (typeof sessionId === 'string' && isTopic(sessionId)) throw new TopicTelemetryWithheld('Citer withholds Topic telemetry')
    return next()
  })
}
