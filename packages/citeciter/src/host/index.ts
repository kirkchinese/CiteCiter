/** Host entry of Citer: the private Topic persistence and the `citeciter` Remote service inside it. */
import type { Context } from '@deepseek-ai/cordis'
import { mountTopicPersistence } from './persistence.ts'
import { CiteciterRemote } from './remote.ts'
import { Config, topicsRoot } from './settings.ts'

/** Plugin label. */
export const name = 'citeciter'

export { Config }

/**
 * Mount the private Topic backend, then the Remote service inside its domain.
 * @param ctx - plugin context.
 * @param config - validated row configuration.
 */
export function apply(ctx: Context, config: Config): void {
  mountTopicPersistence(ctx, topicsRoot(config.root), (scope, hostSessionData) => {
    scope.plugin(CiteciterRemote, { ...config, hostSessionData })
  })
}
