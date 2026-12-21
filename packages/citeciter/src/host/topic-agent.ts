/** Composition of Topic agents on the host Agent runtime. */
import type { Context } from '@deepseek-ai/cordis'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import type { AgentOptions, AgentSetup } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import { setSandboxMode } from '@deepseek-ai/dsh-sandbox-policy'

/**
 * Follow the host default model until the Topic records its own selection, as the host session controller does.
 * @param ctx - context that injects `agentDefaultModel`.
 * @returns live agent options.
 */
export function topicAgentOptions(ctx: Context): AgentOptions {
  const defaults = ctx.agentDefaultModel
  return {
    get provider() { return defaults.currentSelection().provider },
    get model() { return defaults.currentSelection().model },
    get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
  }
}

/** What a Topic agent setup needs besides the host services. */
export interface TopicAgentSetupOptions {
  /** A new Topic starts read-only; a restored one keeps the mode its log records. */
  readonly fresh: boolean
  /** Called on every agent status change, so residency can follow running turns. */
  readonly statusChanged: () => void
}

/**
 * Compose a Topic agent: model selection, the agent preset its header records, the read-only default and status
 * reporting. Citer tools and prompt sections are added here by the Topic runtime.
 * @param ctx - context that injects `agentPresets`.
 * @param options - fresh flag and status callback.
 * @returns the `createFromData` setup.
 */
export function topicAgentSetup(ctx: Context, options: TopicAgentSetupOptions): AgentSetup {
  return async (agentCtx, agent) => {
    installModelSelection(agentCtx)
    const preset = agent.session.header.agentPreset
    if (preset !== undefined) await ctx.agentPresets.mount(agentCtx, preset)
    if (options.fresh) setSandboxMode(agent.session, 'read-only')
    agentCtx.on('agent/status', () => { options.statusChanged() })
  }
}
