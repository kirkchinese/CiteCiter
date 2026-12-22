/**
 * Citer's browser actions over documented host services: open tabs, prepare Topics, seed drafts, send a passage back to
 * the main conversation, and the Topic catalog verbs. Nothing here calls a model except `deliver` for a preset the user
 * configured to send (product rule 1); nothing runs on a timer.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionBinding, SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SyncedConfigRef } from '@deepseek-ai/dsh-client-config/types'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { HOME_TAB_KIND, TOPIC_TAB_KIND, topicAddress } from '../shared/addresses.ts'
import type { PrepareResult, TopicSummary } from '../shared/protocol.ts'
import type { TopicDraftRequest, TopicDraftResult } from './host-seams.ts'
import { askRoute, readPresets, type CiterPreset } from './model.ts'
import { failureText } from './streams.ts'

/** Synced Host Config fields (`.volatile()` fields of the Citer row) by name; any field may be absent or `undefined`. */
export type SyncedFields = Readonly<Partial<Record<string, SyncedConfigRef<unknown>>>>

/** The Session a selection or reply belongs to. */
export interface AskOrigin {
  readonly sessionId: string
  /** Whether the Session is a Citer Topic. */
  readonly topic: boolean
  /** The Topic's source conversation (`SessionSummary.parentId`). */
  readonly parentId: string | undefined
}

/** One explicit Ask. */
export interface AskRequest {
  readonly origin: AskOrigin
  readonly text: string
  readonly messageId?: string | undefined
  /** "Ask in new Topic". */
  readonly fresh?: boolean | undefined
  readonly preset?: CiterPreset | undefined
}

/** What the Citer surfaces call. */
export interface CiterController {
  openHome(sourceId: string): void
  openTopic(sourceId: string, topicId: string): void
  ask(request: AskRequest): Promise<void>
  draft(request: TopicDraftRequest): Promise<TopicDraftResult>
  /** Open the source's active Topic, creating a blank one when none exists, and focus its composer. */
  openActive(sourceId: string, fresh: boolean): Promise<void>
  sendBack(topicId: string, text: string): Promise<void>
  rename(topicId: string, title: string): Promise<boolean>
  setArchived(topic: Pick<TopicSummary, 'topicId'>, archived: boolean): Promise<void>
  remove(topic: Pick<TopicSummary, 'topicId' | 'sourceId'>): Promise<boolean>
  /** Presets of the Ask menu: the stored list, or the localized defaults. */
  presets(): readonly CiterPreset[]
  notify(text: string, success?: boolean): void
}

/**
 * Wait until a resource has a value or a failure.
 * @param ctx - Client context injecting `resources`.
 * @param address - resource address.
 * @returns whether the resource went live.
 */
function resourceLive(ctx: Context, address: string): Promise<boolean> {
  const source = ctx.resources.source(address)
  return new Promise((resolve) => {
    let unsubscribe: (() => void) | undefined
    let settled = false
    const check = (): void => {
      const { status } = source.getSnapshot()
      if (status === 'loading' || settled) return
      settled = true
      unsubscribe?.()
      resolve(status === 'live')
    }
    // Subscribing holds the resource until the tab's own pin takes over.
    unsubscribe = source.subscribe(check)
    check()
  })
}

/**
 * Release a reference once some other owner retains the same Session, so a quote put in a background conversation's
 * composer survives until that conversation is shown.
 * @param ctx - Client context injecting `sessions`.
 * @param reference - the held reference.
 */
function releaseWhenShared(ctx: Context, reference: SessionReference): void {
  const info = ctx.sessions.retainInfo(reference.sessionId)
  const check = (): boolean => {
    if (info.getSnapshot().referenceCount < 2) return false
    unsubscribe()
    reference.release()
    return true
  }
  const unsubscribe = info.subscribe(() => { check() })
  check()
}

/**
 * Create the controller.
 * @param ctx - Client context injecting remote, sessions, resources, sidebarRight, conversation and contextMenus.
 * @param t - Citer translator.
 * @param config - synced Host Config fields.
 * @returns the controller.
 */
export function createController(ctx: Context, t: TranslateNS<'citeciter'>, config: SyncedFields): CiterController {
  const notify = (text: string, success = false): void => { ctx.contextMenus.notify(text, success) }
  const failed = (error: unknown): void => { notify(t('notice.actionFailed', { message: failureText(error) })) }

  const openTopic = (sourceId: string, topicId: string): void => {
    ctx.sidebarRight.openResourceIn(sourceId as SessionId, topicAddress(topicId), { kind: TOPIC_TAB_KIND })
  }

  /** Open the Topic tab and wait for its Session binding. */
  const bindTopic = async (sourceId: string, topicId: string): Promise<SessionBinding | undefined> => {
    openTopic(sourceId, topicId)
    if (!(await resourceLive(ctx, topicAddress(topicId)))) return undefined
    return ctx.sessions.binding(topicId as SessionId)
  }

  const draft: CiterController['draft'] = async (request) => {
    const quoted = request.quote.trim() !== ''
    const prompt = request.prompt?.trim() ?? ''
    if (!quoted && prompt === '') return { ok: false, reason: 'refused' }
    const binding = await bindTopic(request.sourceId, request.topicId)
    if (binding === undefined) return { ok: false, reason: 'unavailable' }
    const input = ctx.conversation.input.for(binding.ctx)
    if (quoted && !input.insertQuote(request.quote, request.summary)) return { ok: false, reason: 'refused' }
    if (request.references !== undefined && request.references.length > 0) {
      input.addReferences(request.references.map(({ appearance, ...rest }) => appearance === undefined ? rest : { ...rest, appearance }))
    }
    if (prompt !== '') {
      let outcome: string
      try {
        outcome = ctx.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' })
      } catch (_staleGeneration: unknown) {
        // The binding changed generation meanwhile; the next attempt binds the new generation.
        outcome = 'blocked'
      }
      // Without a quote the prompt is the whole draft, so a refused prompt is a refused draft.
      if (!quoted && outcome === 'blocked') return { ok: false, reason: 'refused' }
    }
    input.focus()
    return { ok: true }
  }

  const prepare = async (input: Parameters<Context['remote']['citeciter']['prepare']>[0]): Promise<PrepareResult | undefined> => {
    try {
      const result = await ctx.remote.citeciter.prepare(input)
      if (result.ok) return result.value
      notify(t('notice.prepareFailed', { message: result.error.message }))
    } catch (error: unknown) {
      notify(t('notice.prepareFailed', { message: failureText(error) }))
    }
    return undefined
  }

  const defaults = (): readonly CiterPreset[] => [
    { id: 'explain', label: t('preset.explain'), prompt: t('preset.explainPrompt'), delivery: 'draft' },
    { id: 'example', label: t('preset.example'), prompt: t('preset.examplePrompt'), delivery: 'draft' },
    { id: 'check', label: t('preset.check'), prompt: t('preset.checkPrompt'), delivery: 'draft' },
  ]

  return {
    notify,
    openTopic,
    openHome(sourceId) {
      ctx.sidebarRight.openTabIn(sourceId as SessionId, HOME_TAB_KIND)
    },
    draft,
    async ask(request) {
      const route = askRoute(request.origin, request.fresh === true)
      if (route === undefined) {
        notify(t('notice.noSource'))
        return
      }
      const prepared = await prepare({
        sourceId: route.sourceId,
        target: route.target,
        evidence: { kind: 'chat', text: request.text, ...request.messageId === undefined ? {} : { messageId: request.messageId } },
      })
      if (prepared === undefined) return
      const { topicId } = prepared
      const preset = request.preset
      if (preset?.delivery === 'send') {
        openTopic(route.sourceId, topicId)
        try {
          const result = await ctx.remote.citeciter.deliver({ topicId, preset: preset.id, text: request.text })
          if (!result.ok) failed(result.error)
          else if (!result.value.accepted) notify(t('notice.deliverRefused'))
        } catch (error: unknown) {
          failed(error)
        }
        return
      }
      // The Host may return the quote it resolved in the source; the chat quote stays the exact selection otherwise.
      const outcome = await draft({ sourceId: route.sourceId, topicId, quote: prepared.draft?.quote ?? request.text, prompt: preset?.prompt })
      if (!outcome.ok) notify(t(outcome.reason === 'refused' ? 'notice.refused' : 'notice.unavailable'))
    },
    async openActive(sourceId, fresh) {
      const prepared = await prepare({ sourceId, target: fresh ? 'new' : 'active' })
      if (prepared === undefined) return
      const binding = await bindTopic(sourceId, prepared.topicId)
      if (binding === undefined) notify(t('notice.unavailable'))
      else ctx.conversation.input.for(binding.ctx).focus()
    },
    async sendBack(topicId, text) {
      const sourceId = ctx.sessions.list.getSnapshot().byId[topicId as SessionId]?.parentId
      if (sourceId === undefined) {
        notify(t('notice.noSource'))
        return
      }
      let binding = ctx.sessions.binding(sourceId)
      let held: SessionReference | undefined
      if (binding === undefined) {
        held = ctx.sessions.retain(sourceId, { source: 'citeciterSource', connection: false })
        binding = held.binding
      }
      const input = ctx.conversation.input.for(binding.ctx)
      const ok = input.insertQuote(text)
      if (held !== undefined) {
        if (ok) releaseWhenShared(ctx, held)
        else held.release()
      }
      if (!ok) {
        notify(t('notice.sendBackFailed'))
        return
      }
      if (held === undefined) input.focus()
      notify(t('notice.sentBack'), true)
    },
    async rename(topicId, title) {
      try {
        const result = await ctx.remote.citeciter.rename({ topicId, title })
        if (result.ok) return true
        failed(result.error)
      } catch (error: unknown) {
        failed(error)
      }
      return false
    },
    async setArchived(topic, archived) {
      try {
        const result = await ctx.remote.citeciter.archive({ topicId: topic.topicId, archived })
        if (!result.ok) {
          failed(result.error)
          return
        }
        ctx.contextMenus.notify(t(archived ? 'notice.archived' : 'notice.restored'), true, archived
          ? {
              label: t('notice.undo'),
              failureLabel: t('notice.actionFailed', { message: '' }),
              run: async () => {
                const undo = await ctx.remote.citeciter.archive({ topicId: topic.topicId, archived: false })
                if (!undo.ok) throw undo.error
              },
            }
          : undefined)
      } catch (error: unknown) {
        failed(error)
      }
    },
    async remove(topic) {
      try {
        const result = await ctx.remote.citeciter.delete({ topicId: topic.topicId, confirm: topic.topicId })
        if (!result.ok) {
          failed(result.error)
          return false
        }
      } catch (error: unknown) {
        failed(error)
        return false
      }
      const address = topicAddress(topic.topicId)
      for (const tab of ctx.sidebarRight.tabsIn(topic.sourceId as SessionId)) {
        if (tab.contentId === address) ctx.sidebarRight.closeIn(topic.sourceId as SessionId, tab.id)
      }
      notify(t('notice.deleted'), true)
      return true
    },
    presets() {
      return readPresets(config.presets?.get()) ?? defaults()
    },
  }
}
