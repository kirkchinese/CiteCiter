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
import { TOPIC_TAB_KIND, topicAddress } from '../shared/addresses.ts'
import type { PrepareResult, TopicSummary } from '../shared/protocol.ts'
import type { TopicDraftRequest, TopicDraftResult } from './host-seams.ts'
import { withoutFollowUps } from './follow-ups.ts'
import { createDraftIndex, draftMarker, reusableTopic, type DraftIndex, type DraftMarker } from './drafts.ts'
import { askRoute, attributedQuote, readPresets, type CiterPreset } from './model.ts'
import { createWorkspaces } from './workspace.ts'
import type { TopicFeeds } from './topic-feed.ts'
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
  readonly workspace: ReturnType<typeof createWorkspaces>
  readonly drafts: DraftIndex
  observeDraft(sourceId: string, topicId: string, marker: DraftMarker | undefined, edited?: boolean): void
  openHome(sourceId: string): void
  openTopic(sourceId: string, topicId: string): void
  openSeparate(sourceId: string, topicId: string): void
  starter(topicId: string, prompt: string): void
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
 * @param signal - the workspace selection's lifetime. A stale draft cannot keep a Topic resident.
 * @returns whether the resource went live.
 */
function resourceLive(ctx: Context, address: string, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  const source = ctx.resources.source(address)
  return new Promise((resolve) => {
    let unsubscribe: (() => void) | undefined
    let settled = false
    const check = (): void => {
      const { status } = source.getSnapshot()
      if (settled || (!signal.aborted && status === 'loading')) return
      settled = true
      signal.removeEventListener('abort', check)
      unsubscribe?.()
      resolve(!signal.aborted && status === 'live')
    }
    signal.addEventListener('abort', check, { once: true })
    unsubscribe = source.subscribe(check)
    if (settled) unsubscribe()
    else check()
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
 * @param catalog - all Topics, including the selected archived Topic, for quote provenance.
 * @param drafts - browser-owned draft flags and window-local previews.
 * @returns the controller.
 */
export function createController(ctx: Context, t: TranslateNS<'citeciter'>, config: SyncedFields, catalog: TopicFeeds,
  drafts: DraftIndex = createDraftIndex()): CiterController {
  const notify = (text: string, success = false): void => { ctx.contextMenus.notify(text, success) }
  const failed = (error: unknown): void => { notify(t('notice.actionFailed', { message: failureText(error) })) }

  const workspace = createWorkspaces(ctx)
  // Serialise the entire handoff per source. In particular the next pin must not abort a pending insert.
  const handoffs = new Map<string, Promise<void>>()
  const enqueue = (sourceId: string, action: () => Promise<void>): Promise<void> => {
    const pending = (handoffs.get(sourceId) ?? Promise.resolve()).then(action).catch(failed)
    handoffs.set(sourceId, pending)
    return pending.finally(() => { if (handoffs.get(sourceId) === pending) handoffs.delete(sourceId) })
  }
  const rowOf = (sourceId: string, topicId: string): TopicSummary | undefined =>
    catalog.get(sourceId).getSnapshot().topics.topics.find(row => row.topicId === topicId)
  const observeDraft: CiterController['observeDraft'] = (sourceId, topicId, marker, edited) => {
    const row = rowOf(sourceId, topicId)
    // A delayed render of a removed Topic cannot recreate its hint.
    if (row === undefined) return
    drafts.note(topicId, row.turns === 0 && !row.archived && !row.running ? marker : undefined)
    if (edited) activate(sourceId, topicId)
  }

  /** Open the Topic tab and wait for its Session binding. */
  const bindTopic = async (sourceId: string, topicId: string): Promise<SessionBinding | undefined> => {
    workspace.show(sourceId, topicId)
    const signal = workspace.get(sourceId).signal(topicId)
    if (signal === undefined || !(await resourceLive(ctx, topicAddress(topicId), signal)) || signal.aborted) return undefined
    return ctx.sessions.binding(topicId as SessionId)
  }

  const appendPrompt = (binding: SessionBinding, prompt: string): boolean => {
    try {
      return ctx.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' }) === 'applied'
    } catch (_staleGeneration: unknown) {
      // The binding changed generation meanwhile; the next attempt binds the new generation.
      return false
    }
  }

  const draft: CiterController['draft'] = async (request) => {
    // Feature-owned drafts, especially reader receipts, must remain byte-for-byte identical. Generated answer
    // fences are removed at the Ask, Explain and Send-back boundaries before reaching this generic insertion.
    const quote = request.quote
    const quoted = quote.trim() !== ''
    const prompt = request.prompt?.trim() ?? ''
    if (!quoted && prompt === '') return { ok: false, reason: 'refused' }
    const binding = await bindTopic(request.sourceId, request.topicId)
    if (binding === undefined) return { ok: false, reason: 'unavailable' }
    const input = ctx.conversation.input.for(binding.ctx)
    if (quoted && !input.insertQuote(quote, request.summary)) return { ok: false, reason: 'refused' }
    if (request.references !== undefined && request.references.length > 0) {
      input.addReferences(request.references.map(({ appearance, ...rest }) => appearance === undefined ? rest : { ...rest, appearance }))
    }
    // Without a quote the prompt is the whole draft, so a refused prompt is a refused draft.
    if (prompt !== '' && !appendPrompt(binding, prompt) && !quoted) return { ok: false, reason: 'refused' }
    input.focus()
    return { ok: true }
  }

  const prepare = async (input: Parameters<Context['remote']['citeciter']['prepare']>[0]): Promise<PrepareResult | undefined> => {
    try {
      const reuse = input.target === 'new' && input.evidence === undefined
        ? reusableTopic(catalog.get(input.sourceId).getSnapshot().topics.topics, drafts.state.getSnapshot()) : undefined
      let blankCandidate: string | undefined
      if (reuse !== undefined) {
        // Shared hints cannot authorize a write. Check the actual, retained native editor before using the row.
        const binding = await bindTopic(input.sourceId, reuse)
        if (binding === undefined) return undefined
        const marker = draftMarker(ctx.conversation.input.for(binding.ctx).state.getSnapshot())
        const row = rowOf(input.sourceId, reuse)
        if (marker !== null) observeDraft(input.sourceId, reuse, marker)
        else if (row && reusableTopic([row], drafts.state.getSnapshot()) === reuse) blankCandidate = reuse
      }
      const result = await ctx.remote.citeciter.prepare(blankCandidate ? { ...input, blankCandidate } : input)
      if (result.ok) return result.value
      notify(t('notice.prepareFailed', { message: result.error.message }))
    } catch (error: unknown) {
      notify(t('notice.prepareFailed', { message: failureText(error) }))
    }
    return undefined
  }

  const activate = (sourceId: string, topicId: string): void => {
    const state = catalog.get(sourceId).getSnapshot().topics
    if (state.activeTopicId !== topicId && !rowOf(sourceId, topicId)?.archived) void prepare({ sourceId, target: { topicId } })
  }

  const defaults = (): readonly CiterPreset[] => [
    { id: 'explain', label: t('preset.explain'), prompt: t('preset.explainPrompt'), delivery: 'draft' },
    { id: 'example', label: t('preset.example'), prompt: t('preset.examplePrompt'), delivery: 'draft' },
    { id: 'check', label: t('preset.check'), prompt: t('preset.checkPrompt'), delivery: 'draft' },
  ]

  return {
    notify,
    workspace,
    drafts,
    observeDraft,
    openTopic(sourceId, topicId) {
      activate(sourceId, topicId)
      workspace.show(sourceId, topicId)
    },
    openHome(sourceId) {
      workspace.show(sourceId)
    },
    openSeparate(sourceId, topicId) {
      activate(sourceId, topicId)
      ctx.sidebarRight.openResourceIn(sourceId as SessionId, topicAddress(topicId), { kind: TOPIC_TAB_KIND, preferNewPane: true })
      workspace.get(sourceId).clear(topicId)
    },
    starter(topicId, prompt) {
      const binding = ctx.sessions.binding(topicId as SessionId)
      if (binding === undefined) return notify(t('notice.unavailable'))
      if (!appendPrompt(binding, prompt)) return notify(t('notice.refused'))
      ctx.conversation.input.for(binding.ctx).focus()
    },
    draft,
    async ask(request) {
      const text = withoutFollowUps(request.text)
      if (!text.trim()) return notify(t('notice.noReply'))
      const route = askRoute(request.origin, request.fresh === true || (!request.origin.topic && config.askTarget?.get() === 'new'))
      if (route === undefined) {
        notify(t('notice.noSource'))
        return
      }
      return enqueue(route.sourceId, async () => {
      const prepared = await prepare({
        sourceId: route.sourceId,
        target: route.target,
        evidence: { kind: 'chat', text, ...request.messageId === undefined ? {} : { messageId: request.messageId } },
      })
      if (prepared === undefined) return
      const { topicId } = prepared
      const preset = request.preset
      if (preset?.delivery === 'send') {
        workspace.show(route.sourceId, topicId)
        try {
          const result = await ctx.remote.citeciter.deliver({ topicId, preset: preset.id, text })
          if (!result.ok) failed(result.error)
          else if (!result.value.accepted) notify(t('notice.deliverRefused'))
        } catch (error: unknown) {
          failed(error)
        }
        return
      }
      // The Host may return the quote it resolved in the source; the chat quote stays the exact selection otherwise.
      const outcome = await draft({ sourceId: route.sourceId, topicId, quote: prepared.draft?.quote ?? text, prompt: preset?.prompt })
      if (!outcome.ok) notify(t(outcome.reason === 'refused' ? 'notice.refused' : 'notice.unavailable'))
      })
    },
    async openActive(sourceId, fresh) {
      return enqueue(sourceId, async () => {
      const prepared = await prepare({ sourceId, target: fresh || config.askTarget?.get() === 'new' ? 'new' : 'active' })
      if (prepared === undefined) return
      const binding = await bindTopic(sourceId, prepared.topicId)
      if (binding === undefined) notify(t('notice.unavailable'))
      else ctx.conversation.input.for(binding.ctx).focus()
      })
    },
    async sendBack(topicId, text) {
      const clean = withoutFollowUps(text)
      if (!clean.trim()) return notify(t('notice.noReply'))
      const session = ctx.sessions.list.getSnapshot().byId[topicId as SessionId]
      const sourceId = session?.parentId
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
      const row = rowOf(sourceId, topicId)
      const title = row?.title.trim() || session?.title?.trim() || t('topic.untitled')
      const ok = input.insertQuote(attributedQuote(title, clean, new Date()))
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
        if (archived) drafts.note(topic.topicId, undefined)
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
      // Eviction ends the lease before the delete RPC resolves. Unmount its native provider first.
      const selection = workspace.get(topic.sourceId)
      const selected = selection.getSnapshot() === topic.topicId
      selection.clear(topic.topicId)
      let pending = false
      try {
        const result = await ctx.remote.citeciter.delete({ topicId: topic.topicId, confirm: topic.topicId })
        if (!result.ok) {
          failed(result.error)
          return false
        }
        if (!result.value.deleted) {
          if (result.value.state === 'intact') {
            if (selected && selection.getSnapshot() === undefined && workspace.isOpen(topic.sourceId)) {
              workspace.select(topic.sourceId, topic.topicId)
            }
            notify(t('notice.deleteIntact'))
            return false
          }
          pending = true
        }
      } catch (error: unknown) {
        failed(error)
        return false
      }
      const address = topicAddress(topic.topicId)
      drafts.note(topic.topicId, undefined)
      for (const tab of ctx.sidebarRight.tabsIn(topic.sourceId as SessionId)) {
        if (tab.contentId === address) ctx.sidebarRight.closeIn(topic.sourceId as SessionId, tab.id)
      }
      notify(t(pending ? 'notice.deletePending' : 'notice.deleted'), !pending)
      return true
    },
    presets() {
      return readPresets(config.presets?.get()) ?? defaults()
    },
  }
}
