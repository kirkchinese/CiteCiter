/**
 * Host adaptation: Citer's private session persistence. One JSONL backend is mounted in an isolated
 * `sessionPersistence` domain, so code inside that domain stores Topic bytes in Citer's root while every other
 * service it uses (agents, sessions, sessionData) is the host's. Verified in a real host by the S0 spike.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionDataService } from '@deepseek-ai/dsh-session-data'
import type {} from '@deepseek-ai/dsh-session-persistence'
import * as JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'

/**
 * The host `sessionData` service as code outside Citer's domain sees it: what it creates is stored in the host root.
 * Called from inside the domain, the same service would store through Citer's backend.
 */
export type HostSessionData = () => SessionDataService | undefined

/**
 * Mount the private backend and run `body` inside its domain once the backend is ready.
 * Topic logs stay uncompressed so they remain readable for migration and support.
 * @param ctx - plugin context; the domain and everything in it are released with it.
 * @param root - directory of the Topic logs.
 * @param body - registers the plugin parts that must store through the private backend; `hostSessionData` reaches the
 *   host root, for a branch of a Topic that becomes an ordinary conversation.
 */
export function mountTopicPersistence(ctx: Context, root: string, body: (scope: Context, hostSessionData: HostSessionData) => void): void {
  const domain = ctx.isolate('sessionPersistence')
  domain.plugin(JsonlSessionPersistence, { root, compression: 'none', listConcurrency: 3 })
  const hostSessionData: HostSessionData = () => ctx.get('sessionData')
  domain.inject(['sessionPersistence'], (scope) => { body(scope, hostSessionData) })
}
