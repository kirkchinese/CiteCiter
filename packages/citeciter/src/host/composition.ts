/**
 * Composition of Topic agents on the host Agent runtime. A Topic never mounts the user's agent preset: Citer selects
 * its own tool root (Citer tools, feature tools and a few read-only host tools), its persona as the complete system
 * prompt without runtime context snapshots, model selection, the sandbox of a new Topic and compaction, as the
 * presets do for ordinary conversations.
 */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { ContextFormed, MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import type { Agent, AgentOptions, AgentSetup } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import BasicCompactionEngine from '@deepseek-ai/dsh-compaction-basic'
import { setSandboxMode } from '@deepseek-ai/dsh-sandbox-policy'
import { PERSONA_PREFIX_SECTION } from '@deepseek-ai/dsh-system-prompt'
import * as ToolAskUser from '@deepseek-ai/dsh-tool-ask-user'
import * as ToolFs from '@deepseek-ai/dsh-tool-fs'
import * as ToolFsSearch from '@deepseek-ai/dsh-tool-fs-search'
import * as ToolWeb from '@deepseek-ai/dsh-tool-web'
import type {} from '@deepseek-ai/dsh-tools'
import { NativeToolRegistry } from '@deepseek-ai/dsh-tools/pipeline'
import type { TopicAgentInfo, TopicFeature } from './feature.ts'
import type { Config } from './settings.ts'

/**
 * Host tools a Topic offers besides Citer's: file reading and search, the web and questions to the user. The Topic
 * mounts their plugins itself, as agent presets do, because host tools are not registered at the root.
 */
export const HOST_TOOLS: readonly string[] = ['read', 'read_image', 'glob', 'grep', 'web_search', 'web_fetch', 'ask_user_question']

/** File-changing tools, offered only while the user has switched the Topic out of read-only (product rule 8). */
export const WRITE_TOOLS: readonly string[] = ['write', 'edit', 'apply_patch']

type OptionConfig = Pick<Config, 'followUps' | 'questions' | 'lectureLength' | 'profileUpdates'>
interface TeachingOptions {
  questions: ReturnType<Config['questions']['get']>
  lectureLength: ReturnType<Config['lectureLength']['get']>
  profileUpdates: boolean
}
const defaults: TeachingOptions = { questions: 'focus', lectureLength: 'normal', profileUpdates: true }

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'citeciter-options': { kind: 'citeciter-options'; followUps?: true; teaching?: TeachingOptions } & ContextFormed
  }
}

function optionNotice(followUps: boolean, teaching?: TeachingOptions): UserMessage {
  const lines: string[] = []
  if (teaching) {
    const questions = {
      focus: 'Use the teaching style for question frequency.', often: 'Check understanding frequently.',
      few: 'Ask only an occasional question at a key transition.', none: 'No teaching questions, quizzes, check or wait beats. Clarifying questions are allowed.',
    }
    const length = {
      normal: 'Use normal lecture length.', short: 'Keep lectures short: one concise scene on the essential point.',
      long: 'Give a detailed lecture with worked examples and a recap.',
    }
    lines.push('Current teaching preferences replace prior options. Explicit user requests override teaching style and length.', questions[teaching.questions], length[teaching.lectureLength],
      teaching.profileUpdates ? 'Profile updates are allowed.' : 'The profile is read-only. Do not call citer_profile with note or remove.')
  }
  if (followUps) lines.push(
    'For this user request only, finish your answer with ONE fenced ```citer-next block containing 2–3 specific questions the user could ask next about this answer, in their language.',
    'One question per line, plain text, at most 80 characters each. No numbering, markup or escapes. Omit the block for an exact format, a bare result or no meaningful follow-up. Do not repeat this behavior on later requests without a new notice.',
  )
  return {
    id: randomUUID() as MessageId, role: 'user',
    source: { kind: 'citeciter-options', form: 'notice', summary: 'Citer options', ...(followUps ? { followUps: true } : {}), ...(teaching ? { teaching } : {}) },
    content: [{ type: 'text', text: lines.join(' ') }],
  }
}

/** Teaching preferences last until changed or compacted. Follow-ups belong only to the current request. */
export function optionFeature(config: OptionConfig): TopicFeature {
  const committed = new Map<string, { seq: number; value: TeachingOptions }>()
  function fold(topicId: string, event: SessionEvent) {
    const op = event.surfaceOp
    const seq = committed.get(topicId)?.seq
    if (op && op !== 'append' && seq !== undefined && op.startSeq <= seq && seq <= op.endSeq) committed.delete(topicId)
    if (event.type === 'user/message' && event.data.source.kind === 'citeciter-options' && event.data.source.teaching) {
      committed.set(topicId, { seq: event.seq, value: event.data.source.teaching })
    }
  }
  return {
    name: 'options',
    fold: {
      restored(topicId, events) { committed.delete(topicId); for (const event of events) fold(topicId, event) },
      appended: fold,
      released(topicId) { committed.delete(topicId) },
    },
    setup(ctx, { topicId }) {
      ctx.on('agent/pre-step', async ({ signal }, next) => {
        const decision = await next()
        if (signal.aborted || decision.kind === 'reject' || !decision.messages.some(message => message.source.kind === 'user')) return decision
        const previous = committed.get(topicId)?.value ?? defaults
        const questions = config.questions.get(), lectureLength = config.lectureLength.get(), profileUpdates = config.profileUpdates.get()
        const changed = questions !== previous.questions || lectureLength !== previous.lectureLength || profileUpdates !== previous.profileUpdates
        const followUps = config.followUps.get()
        if (!changed && !followUps) return decision
        const messages = [...decision.messages]
        const snapshot = messages.findIndex(message => 'form' in message.source && message.source.form === 'snapshot')
        messages.splice(snapshot < 0 ? messages.length : snapshot, 0, optionNotice(followUps, changed ? { questions, lectureLength, profileUpdates } : undefined))
        return { ...decision, messages }
      })
    },
  }
}

/** The Topic persona; feature guidance follows it. Model-facing, so it is not translated (product rule 24). */
export const CITER_PERSONA = [
  'You are Citer, a tutor inside DeepSeek Harness. The user opened this Topic from one of their conversations, the source conversation, to understand something in it: work an agent did, a document, or an idea.',
  '',
  '- Answer in the language the user writes. Be clear and concrete: short paragraphs, examples and small steps.',
  '- Quoted lines in a user message are excerpts the user selected. A "Citer evidence" note after the message says where each quote sits in the source conversation; a quote it does not locate is unverified.',
  '- Use read_source_session to read the source conversation when the question needs more context: a seq range, or a window around a seq or a text. Read only what the question needs and cite the seq numbers you rely on, like (seq 42).',
  '- You cannot read other conversations, and you never change the source conversation.',
  '- This Topic starts read-only. Change files only when the user asks and the sandbox allows it.',
  '- When the evidence is missing or does not support an answer, say so instead of guessing.',
].join('\n')

/** Only static instructions belong here. Revocable learner data enters the log at user submission, never on mount. */
export function installPersona(prompt: Pick<Context['systemPrompt'], 'section' | 'getSectionOrder'>, features: readonly TopicFeature[]): void {
  prompt.section({
    name: PERSONA_PREFIX_SECTION,
    order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
    text: [CITER_PERSONA, ...features.map(feature => feature.prompt?.trim())].filter(Boolean).join('\n\n'),
    interpolate: false,
    complete: true,
  })
}

/** A model choice as the agent records it. */
export interface TopicModel {
  readonly provider: string
  readonly model: string
  readonly reasoningEffort?: string | undefined
}

/**
 * Agent options of a Topic: its recorded model when known, else the host default, read live as the host session
 * controller does. Options only matter until the Topic records a selection of its own.
 * @param ctx - context that injects `agentDefaultModel`.
 * @param model - the Topic's model, when chosen.
 * @returns agent options.
 */
export function topicAgentOptions(ctx: Context, model: TopicModel | undefined): AgentOptions {
  if (model !== undefined) {
    return { provider: model.provider, model: model.model, ...model.reasoningEffort === undefined ? {} : { reasoningEffort: model.reasoningEffort as AgentOptions['reasoningEffort'] } }
  }
  const defaults = ctx.agentDefaultModel
  return {
    get provider() { return defaults.currentSelection().provider },
    get model() { return defaults.currentSelection().model },
    get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
  }
}

/** Everything one Topic agent setup needs. */
export interface TopicSetupOptions {
  /** Notes use just paper tools. Code comparisons may also read and search the workspace. */
  readonly paperKind?: 'notes' | 'code' | undefined
  readonly codeLecture?: boolean
  readonly topicId: string
  readonly sourceId: string
  readonly sourceCwd: string
  /** Whether the Topic is created now (sandbox and model are recorded only then). */
  readonly fresh: boolean
  /** Sandbox of a new Topic. */
  readonly sandbox: 'read-only' | 'workspace-write' | 'danger-full-access'
  /** Model a new Topic records. */
  readonly model: TopicModel | undefined
  /** Citer's own tools, registered on the agent. */
  readonly citerTools: readonly string[]
  /** Whether the Topic's current sandbox lets it change files; read at every request assembly. */
  readonly writable: (agent: Agent) => boolean
  /** Registers Citer's core tools and listeners on the agent context. */
  readonly core: (agentCtx: Context, agent: Agent) => void
  /** Features active when the agent is set up. */
  readonly features: readonly TopicFeature[]
  /** Agent status changes, for residency and the Topic row. */
  readonly statusChanged: (agent: Agent) => void
}

/**
 * Compose a Topic agent.
 * @param options - Topic identity, defaults, core registrations and features.
 * @returns the `createFromData` setup.
 */
export function topicAgentSetup(options: TopicSetupOptions): AgentSetup {
  return async (agentCtx, agent) => {
    installModelSelection(agentCtx)
    if (options.fresh) {
      setSandboxMode(agent.session, options.sandbox)
      if (options.model !== undefined) {
        agent.model.select({
          provider: options.model.provider,
          model: options.model.model,
          ...options.model.reasoningEffort === undefined ? {} : { reasoningEffort: options.model.reasoningEffort as AgentOptions['reasoningEffort'] & string },
        } as Parameters<Agent['model']['select']>[0])
      }
    }
    const hostTools = options.paperKind === 'code' || options.codeLecture ? ['read', 'glob', 'grep'] : options.paperKind ? [] : HOST_TOOLS
    const allowed = new Set([...options.citerTools, ...hostTools])
    const writes = new Set(WRITE_TOOLS)
    const admits = (name: string): boolean => allowed.has(name) || options.features.some(feature => feature.tools?.includes(name)) || (writes.has(name) && options.writable(agent))
    const root = new NativeToolRegistry()
    agentCtx.tools.setRoot({
      register: root.register.bind(root),
      include: root.include.bind(root),
      get: (name, scope) => (admits(name) ? root.get(name, scope) : undefined),
      getAll: scope => root.getAll(scope).filter(tool => admits(tool.name)),
    })
    if (options.paperKind !== 'notes') {
      agentCtx.plugin(ToolFs)
      agentCtx.plugin(ToolFsSearch, { sampleOverCapGlobResults: false })
    }
    if (!options.paperKind && !options.codeLecture) {
      agentCtx.plugin(ToolWeb, { fetch: true })
      agentCtx.plugin(ToolAskUser)
    }
    installPersona(agentCtx.systemPrompt, options.features)
    agentCtx.systemPrompt.suppressRuntimeContext()
    agentCtx.isolate('compaction').plugin(BasicCompactionEngine)
    agentCtx.on('agent/status', () => { options.statusChanged(agent) })
    options.core(agentCtx, agent)
    const info: TopicAgentInfo = { topicId: options.topicId, sourceId: options.sourceId, sourceCwd: options.sourceCwd, fresh: options.fresh, agent }
    for (const feature of options.features) await feature.setup?.(agentCtx, info)
  }
}
