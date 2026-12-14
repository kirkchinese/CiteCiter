/** Host entry: native Topics, their settings and the browser Remote API. */
import type { Context } from '@deepseek-ai/cordis'
import { bindHostSettings, settingsConfig, type SettingsReader } from './host-settings-adapter.ts'
import type {} from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-settings'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import z from '@deepseek-ai/schemastery'
import { TopicRuntime } from './topic-runtime.ts'
import type { CiteCiterService } from './service.ts'
import { UpdateChecker, type UpdateCheckResponse } from './update.ts'
import { DEFAULT_WHEEL_SLOTS } from './actions.ts'
import {
  CITECITER_SETTINGS_NAMESPACE,
  DEFAULT_CITECITER_SETTINGS,
  citeCiterRequestSchema,
  type CiteCiterRequest,
  type CiteCiterResponse,
  type TopicSnapshot,
} from './topic.ts'

/** Cordis/Typert package identity. */
export const name = '@kirkchinese/dsh-citeciter'
/** Host services used to compose native Topic sessions. */
export const inject = ['llm', 'sessionQuery', 'agents', 'agentPresets', 'sessionController', 'systemPrompt', 'tools', 'sandboxPolicy', 'sessions', 'sessionData', 'sessionPersistence', 'sessionTitle', 'attachments'] as const

/** Host settings identity shared with the browser settings scope. */
export const CITECITER_SETTINGS_NS = CITECITER_SETTINGS_NAMESPACE

/** Native settings schema for new Topics and the companion panel. */
export const CITECITER_SETTINGS_SCHEMA: z<object> = z.object({
  includeSourceReasoning: z.boolean().default(DEFAULT_CITECITER_SETTINGS.includeSourceReasoning),
  panelWidthPercent: z.number().step(1).min(28).max(55).default(DEFAULT_CITECITER_SETTINGS.panelWidthPercent),
  standalonePanel: z.boolean().default(DEFAULT_CITECITER_SETTINGS.standalonePanel ?? false),
  showPet: z.boolean().default(DEFAULT_CITECITER_SETTINGS.showPet ?? true),
  reopenLastTopic: z.boolean().default(DEFAULT_CITECITER_SETTINGS.reopenLastTopic),
  tutorPrompt: z.string().max(4000).default(''),
  followupQuestions: z.boolean().default(DEFAULT_CITECITER_SETTINGS.followupQuestions ?? true),
  shortcutOpenPanel: z.string().max(40).default(''),
  boardAnimations: z.boolean().default(DEFAULT_CITECITER_SETTINGS.boardAnimations ?? true),
  activeRecall: z.boolean().default(DEFAULT_CITECITER_SETTINGS.activeRecall ?? false),
  defaultPermission: z.union(['read-only', 'workspace-write', 'danger-full-access']).default('read-only'),
  learningRoute: z.boolean().default(false),
  autoReadSource: z.boolean().default(DEFAULT_CITECITER_SETTINGS.autoReadSource ?? false),
  workspaceChanges: z.union(['off', 'summary', 'diff']).default(DEFAULT_CITECITER_SETTINGS.workspaceChanges ?? 'summary'),
  updateNotifications: z.boolean().default(DEFAULT_CITECITER_SETTINGS.updateNotifications ?? true),
  selectionToolbar: z.boolean().default(DEFAULT_CITECITER_SETTINGS.selectionToolbar ?? true),
  actionDelivery: z.union(['send', 'draft']).default(DEFAULT_CITECITER_SETTINGS.actionDelivery ?? 'send'),
  wheelEnabled: z.boolean().default(DEFAULT_CITECITER_SETTINGS.wheelEnabled ?? false),
  wheelTrigger: z.union(['right-button', 'Alt', 'Control', 'Shift', 'Meta']).default('right-button'),
  defaultCiterModel: z.union([z.const(null), z.object({ provider: z.string().min(1).max(200), model: z.string().min(1).max(200) })]).default(null),
  teacherMode: z.boolean().default(DEFAULT_CITECITER_SETTINGS.teacherMode ?? false),
  teacherModel: z.union([z.const(null), z.object({ provider: z.string().min(1).max(200), model: z.string().min(1).max(200) })]).default(null),
  wheelSlots: z.array(z.union([z.const(null), z.object({
    label: z.string().min(1).max(20),
    prompt: z.string().max(4000),
    ask: z.boolean(),
    presentation: z.union(['side', 'floating']),
    // Kept so slots saved by earlier versions still validate; actions no longer choose their Topic.
    target: z.union(['current', 'new']),
  })])).min(8).max(8).default(DEFAULT_WHEEL_SLOTS.map(slot => slot === null ? null : { ...slot, target: 'current' as const })),
})

/**
 * Root-scoped Remote service owning Topic metadata and native Topic contributions. It has no init step: DSH waits
 * for every plugin's init before it shows its window, and the Topic runtime reads the Session store as it starts.
 * Each request waits for the runtime instead, so an early browser call only waits longer.
 */
export class CiteCiterHost extends TypertRemoteService {
  static inject = inject
  static Config = settingsConfig(CITECITER_SETTINGS_SCHEMA)

  private readonly topics: TopicRuntime
  private readonly updates = new UpdateChecker()
  private readonly service: CiteCiterService
  private releaseService: (() => void) | undefined

  constructor(ctx: Context, config: SettingsReader) {
    super(ctx, 'citeciter')
    this.topics = new TopicRuntime(ctx, bindHostSettings(ctx, config))
    this.service = {
      create: async (request, signal) => this.topicSnapshot(request, signal),
      ask: async (request, signal) => this.topicSnapshot(request, signal),
      get: async (topicSessionId, signal) => {
        const response = await this.topics.request({ action: 'get', topicSessionId }, signal ?? new AbortController().signal)
        if (response.kind !== 'topic') throw new Error('CiteCiter returned a non-Topic response')
        return response.topic
      },
      list: async (sourceSessionId, includeArchived, signal) => {
        const response = await this.topics.request(
          { action: 'list', sourceSessionId, includeArchived: includeArchived ?? false },
          signal ?? new AbortController().signal,
        )
        if (response.kind !== 'topics') throw new Error('CiteCiter returned a non-Topic-list response')
        return response.topics
      },
      delete: async (request, signal) => {
        const response = await this.topics.request(request, signal ?? new AbortController().signal)
        if (response.kind !== 'deleted') throw new Error('CiteCiter returned a non-deletion response')
        return response
      },
    }
    this.releaseService = ctx.provide('citeciterRuntime', this.service)
    ctx.effect(() => async () => {
      const release = this.releaseService
      this.releaseService = undefined
      await release?.()
    }, 'citeciter: public Topic runtime service')
    ctx.effect(() => this.topics.onTopicChange((name, payload) => {
      if (name === 'deleted') {
        ctx.emit('citeciter/topic-deleted', payload as Omit<Extract<CiteCiterResponse, { kind: 'deleted' }>, 'kind'>)
      } else {
        ctx.emit(name === 'created' ? 'citeciter/topic-created' : 'citeciter/topic-updated', payload as { topic: TopicSnapshot['topic'] })
      }
    }), 'citeciter: topic change events')
    ctx.effect(() => async () => this.topics.dispose(), 'citeciter: private Topic runtime')
  }


  /** Resolve one create/ask command into a committed Topic snapshot. */
  private async topicSnapshot(
    request: Extract<CiteCiterRequest, { action: 'create' | 'ask' }>,
    signal?: AbortSignal,
  ): Promise<TopicSnapshot> {
    const response = await this.topics.request(request, signal ?? new AbortController().signal)
    if (response.kind !== 'topic') throw new Error('CiteCiter returned a non-Topic response')
    return response.topic
  }

  /** Validate and execute one strict Topic command. */
  @Remote('request')
  async request(rawRequest: CiteCiterRequest, signal: AbortSignal): Promise<CiteCiterResponse> {
    return this.topics.request(citeCiterRequestSchema.parse(rawRequest) as CiteCiterRequest, signal)
  }

  /** Check npm for an installable stable version without changing this installation. */
  @Remote('checkUpdate')
  async checkUpdate(signal: AbortSignal): Promise<UpdateCheckResponse> {
    const result = await this.updates.check(signal)
    // Official Web and Desktop launchers expose the active profile through app-boot.
    const profile = this.ctx.get('profileContext') as { readonly name: string } | undefined
    return result.kind === 'success' && profile !== undefined
      ? { ...result, profile: profile.name }
      : result
  }
}

/** Register optional settings and mount the Host Remote service. */
export async function apply(ctx: Context): Promise<void> {
  await ctx.plugin(CiteCiterHost)
}

export type { CiteCiterService } from './service.ts'
export { updateCheckErrorCodeSchema, updateCheckResponseSchema } from './update.ts'
export type { UpdateCheckErrorCode, UpdateCheckResponse } from './update.ts'

export type {
  CiteCiterRequest,
  CiteCiterResponse,
  CiteCiterSettings,
  CitationSelectionClaim,
  CitationEntry,
  CitationEvidence,
  CitationRecord,
  DocumentContent,
  DocumentEvidenceClaim,
  DocumentFormat,
  DocumentSummary,
  ToolEvidenceClaim,
  TopicSnapshot,
  TopicSummary,
} from './topic.ts'

export default CiteCiterHost
