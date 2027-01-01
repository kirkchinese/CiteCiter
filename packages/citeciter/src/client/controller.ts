/**
 * Citer's browser actions over documented host services: open tabs, prepare Topics, seed drafts, send a passage back to
 * the main conversation, and the Topic catalog verbs. Nothing here calls a model except `deliver` for a preset the user
 * configured to send and for 上黑板讲 (product rule 1); nothing runs on a timer.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionBinding } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SyncedConfigRef } from '@deepseek-ai/dsh-client-config/types'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { TOPIC_TAB_KIND, topicAddress } from '../shared/addresses.ts'
import type { PrepareResult, TopicSummary } from '../shared/protocol.ts'
import type { TopicDraftRequest, TopicDraftResult } from './host-seams.ts'
import { withoutFollowUps } from './follow-ups.ts'
import { createDraftIndex, draftMarker, reusableTopic, type DraftIndex, type DraftMarker } from './drafts.ts'
import { askRoute, readPresets, type CiterPreset } from './model.ts'
import { createWorkspaces } from './workspace.ts'
import type { TopicFeeds } from './topic-feed.ts'
import { lazyLocale } from './locale-loader.ts'
import { failureReason } from './streams.ts'
import { busySince, placeOf, restorePlace, type PlaceDocument, type UserPlace } from './user-place.ts'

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
  /** 上黑板讲: send at once. */
  readonly teach?: true | undefined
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
  /** See `CiterClientHost.teach`. */
  teach(request: TopicDraftRequest): Promise<boolean>
  /** Put a prepared question into a new Topic of `sourceId` (an unused blank one is reused), one at a time per source. Never sends. Resolves the Topic once the composer holds it; otherwise `say` gets the reason, by default as a notice. */
  compose(request: { readonly sourceId: string; readonly standalone?: true | undefined; readonly prompt: string; readonly title?: string | undefined; readonly quote?: string | undefined }, say?: (text: string) => void): Promise<string | undefined>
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
 * Create the controller.
 * @param ctx - Client context injecting remote, sessions, resources, sidebarRight, conversation and contextMenus.
 * @param t - Citer translator.
 * @param config - synced Host Config fields.
 * @param catalog - all Topics, including the selected archived Topic, for quote provenance.
 * @param drafts - browser-owned draft flags and window-local previews.
 * @param doc - the page document, read only for the user's selection and focus when a late draft lands.
 * @returns the controller.
 */
export function createController(ctx: Context, t: TranslateNS<'citeciter'>, config: SyncedFields, catalog: TopicFeeds,
  drafts: DraftIndex = createDraftIndex(), doc: PlaceDocument | undefined = globalThis.document): CiterController {
  const notify = (text: string, success = false): void => { ctx.contextMenus.notify(text, success) }
  const failed = (error: unknown): void => { notify(t('notice.actionFailed', { message: failureReason(t, error) })) }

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

  /** Open the Topic tab and wait for its Session binding; `talk` when its composer is about to be filled. */
  const bindTopic = async (sourceId: string, topicId: string, talk?: boolean): Promise<SessionBinding | undefined> => {
    workspace.show(sourceId, topicId, talk)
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

  /**
   * Put a draft into a bound Topic's composer. DSH's composer takes focus and the selection on every insert; when the
   * user started something else since `before` (a new selection, another field), both are given back.
   */
  const fill = (binding: SessionBinding, request: TopicDraftRequest, before: UserPlace | undefined): TopicDraftResult => {
    const quote = request.quote
    const quoted = quote.trim() !== ''
    const prompt = request.prompt?.trim() ?? ''
    const keep = before !== undefined && doc !== undefined ? busySince(before, placeOf(doc)) : undefined
    const input = ctx.conversation.input.for(binding.ctx)
    if (quoted && !input.insertQuote(quote, request.summary)) return { ok: false, reason: 'refused' }
    if (request.references !== undefined && request.references.length > 0) {
      input.addReferences(request.references.map(({ appearance, ...rest }) => appearance === undefined ? rest : { ...rest, appearance }))
    }
    // Without a quote the prompt is the whole draft, so a refused prompt is a refused draft.
    if (prompt !== '' && !appendPrompt(binding, prompt) && !quoted) return { ok: false, reason: 'refused' }
    if (keep === undefined || doc === undefined) input.focus()
    else {
      // The editor may apply its focus in a later microtask; give the place back after that too.
      restorePlace(doc, keep)
      queueMicrotask(() => { restorePlace(doc, keep) })
    }
    return { ok: true }
  }

  const land = async (request: TopicDraftRequest, before: UserPlace | undefined): Promise<TopicDraftResult> => {
    // Feature-owned drafts, especially reader receipts, must remain byte-for-byte identical. Generated answer
    // fences are removed at the Ask, Explain and Send-back boundaries before reaching this generic insertion.
    if (request.quote.trim() === '' && (request.prompt?.trim() ?? '') === '') return { ok: false, reason: 'refused' }
    const binding = await bindTopic(request.sourceId, request.topicId, true)
    if (binding === undefined) return { ok: false, reason: 'unavailable' }
    return fill(binding, request, before)
  }

  const draft: CiterController['draft'] = request => land(request, doc === undefined ? undefined : placeOf(doc))

  let words: ReturnType<typeof lazyLocale<'citeciterTeach'>> | undefined
  const teach: CiterController['teach'] = request => import('./teach.ts').then(module => module.teach({
    ctx, config, notify, draft, t: (words ??= lazyLocale(ctx, 'citeciterTeach'))(module.dictionaries),
    open: async (sourceId, topicId) => await bindTopic(sourceId, topicId, true) !== undefined,
  }, request)).catch((error: unknown) => { failed(error); return false })

  const prepare = async (input: Parameters<Context['remote']['citeciter']['prepare']>[0], say: (text: string) => void = notify): Promise<PrepareResult | undefined> => {
    try {
      const reuse = input.target === 'new' && input.evidence === undefined
        ? reusableTopic(catalog.get(input.sourceId).getSnapshot().topics.topics.filter(row => row.standalone === input.standalone), drafts.state.getSnapshot()) : undefined
      let blankCandidate: string | undefined
      if (reuse !== undefined) {
        // Shared hints cannot authorize a write. Check the actual, retained native editor before using the row.
        const binding = await bindTopic(input.sourceId, reuse)
        if (binding === undefined) {
          say(t('notice.unavailable'))
          return undefined
        }
        const marker = draftMarker(ctx.conversation.input.for(binding.ctx).state.getSnapshot())
        const row = rowOf(input.sourceId, reuse)
        if (marker !== null) observeDraft(input.sourceId, reuse, marker)
        else if (row && reusableTopic([row], drafts.state.getSnapshot()) === reuse) blankCandidate = reuse
      }
      const result = await ctx.remote.citeciter.prepare(blankCandidate ? { ...input, blankCandidate } : input)
      if (result.ok) return result.value
      say(t('notice.prepareFailed', { message: failureReason(t, result.error) }))
    } catch (error: unknown) {
      say(t('notice.prepareFailed', { message: failureReason(t, error) }))
    }
    return undefined
  }

  /** Topics on their way to be the active one of their source; until the Host has said so, a quote follows this. */
  const activating = new Map<string, string>()
  /**
   * Make a Topic the one its source's next quote goes to. Opening it or typing in it is no request for this, and the
   * next visit or keystroke does it again, so a failure (a lost connection) stays quiet.
   */
  const activate = (sourceId: string, topicId: string): void => {
    const state = catalog.get(sourceId).getSnapshot().topics
    if (state.activeTopicId === topicId || rowOf(sourceId, topicId)?.archived) return
    activating.set(sourceId, topicId)
    void ctx.remote.citeciter.prepare({ sourceId, target: { topicId } }).catch((_withdrawn: unknown) => undefined)
      .finally(() => { if (activating.get(sourceId) === topicId) activating.delete(sourceId) })
  }

  const defaults = (): readonly CiterPreset[] => [
    { id: 'explain', label: t('preset.explain'), prompt: t('preset.explainPrompt'), delivery: 'draft' },
    { id: 'example', label: t('preset.example'), prompt: t('preset.examplePrompt'), delivery: 'draft' },
    { id: 'check', label: t('preset.check'), prompt: t('preset.checkPrompt'), delivery: 'draft' },
  ]

  const lent = { ctx, t, drafts, workspace, notify, failed, rowOf }
  const actions = () => import('./topic-actions.ts')
  /** A chunk that does not load is a failed action the user hears about, never a dialog that waits forever. */
  const unloaded = (error: unknown): false => { failed(error); return false }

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
      if (workspace.claims(sourceId, topicId)) return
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
    teach,
    async compose({ sourceId, standalone, prompt, title, quote = '' }, say = notify) {
      let done: string | undefined
      await enqueue(sourceId, async () => {
        const prepared = await prepare({ sourceId, target: 'new', ...title && { title }, ...standalone && { standalone } }, say)
        if (prepared === undefined) return
        const outcome = await draft({ sourceId, topicId: prepared.topicId, quote, prompt })
        if (outcome.ok) done = prepared.topicId
        else say(t(outcome.reason === 'refused' ? 'notice.refused' : 'notice.unavailable'))
      })
      return done
    },
    async ask(request) {
      const text = withoutFollowUps(request.text)
      if (!text.trim()) return notify(t('notice.noReply'))
      const route = askRoute(request.origin, request.fresh === true || (!request.origin.topic && config.askTarget?.get() === 'new'))
      if (route === undefined) {
        notify(t('notice.noSource'))
        return
      }
      const before = doc === undefined ? undefined : placeOf(doc)
      const preset = request.preset
      // A quote of the Topic's own answer: the Host looks for it in the Topic, not in the main conversation.
      const own = request.origin.topic && typeof route.target === 'object' && route.target.topicId === request.origin.sessionId
      const evidence = { kind: 'chat' as const, text, ...request.messageId === undefined ? {} : { messageId: request.messageId }, ...own && { own: true as const } }
      // A Topic that is open and bound here takes the quote at once, as DSH's own 引用 does: waiting for the Host first
      // left the selection the user made meanwhile to the composer's late focus. Quotes still on their way keep their
      // order, so only a source without one takes this path; the Host records the evidence afterwards, off the queue.
      const known = typeof route.target === 'object' ? route.target.topicId
        : route.target === 'active' ? activating.get(route.sourceId) ?? catalog.get(route.sourceId).getSnapshot().topics.activeTopicId ?? undefined : undefined
      const bound = known === undefined ? undefined : ctx.sessions.binding(known as SessionId)
      if (known !== undefined && bound !== undefined && preset?.delivery !== 'send' && !request.teach && !handoffs.has(route.sourceId)
        && !rowOf(route.sourceId, known)?.archived) {
        const topicId = known
        // After the pill cleared its selection, in the same task as the click.
        await Promise.resolve()
        workspace.show(route.sourceId, topicId, true)
        const outcome = fill(bound, { sourceId: route.sourceId, topicId, quote: text, prompt: preset?.prompt }, undefined)
        if (!outcome.ok) return notify(t(outcome.reason === 'refused' ? 'notice.refused' : 'notice.unavailable'))
        await prepare({ sourceId: route.sourceId, target: { topicId }, evidence })
        return
      }
      return enqueue(route.sourceId, async () => {
      const prepared = await prepare({
        sourceId: route.sourceId,
        target: route.target,
        evidence,
      })
      if (prepared === undefined) return
      const { topicId } = prepared
      if (request.teach) {
        await teach({ sourceId: route.sourceId, topicId, quote: text })
        return
      }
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
      const outcome = await land({ sourceId: route.sourceId, topicId, quote: prepared.draft?.quote ?? text, prompt: preset?.prompt }, before)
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
    // Verbs that run only after a click load with their first use, outside the entry script.
    sendBack: (...args) => actions().then(module => module.sendBack(lent, ...args)).catch(failed),
    rename: (...args) => actions().then(module => module.rename(lent, ...args)).catch(unloaded),
    setArchived: (...args) => actions().then(module => module.setArchived(lent, ...args)).catch(failed),
    remove: (...args) => actions().then(module => module.remove(lent, ...args)).catch(unloaded),
    presets() {
      return readPresets(config.presets?.get()) ?? defaults()
    },
  }
}
