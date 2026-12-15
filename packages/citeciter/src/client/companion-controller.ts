import { t } from './i18n.ts'
import type { NativeComposer, DeliveryMode } from './native-composer.ts'
import type { DraftAttachmentId } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SettingsForm } from './host-ui-adapter.ts'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ChatSnapshot } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import {
  DEFAULT_CITECITER_SETTINGS,
  type CiteCiterRequest,
  type CiteCiterResponse,
  type CiteCiterSettings,
  type ProviderOption,
  type QuestionAnswer,
  type TopicSnapshot,
  type TopicSummary,
} from '../topic.ts'
import { readAssistantAnswer } from './answer.ts'
import { sourceSetupHint } from './topic-presentation.ts'
import { normalizeDraftQuestion } from './prompt.ts'
import {
  claimCreateFreeTopicIntent,
  claimCreateDocumentIntent,
  claimCreateTopicIntent,
  completeRequestIntent,
  UncertainSubmissionError,
  type DocumentClaimIntent,
  type RequestIntent,
} from './request-guard.ts'
import { isCurrentTopicResponse, sameWireValue, shouldReopenLastTopic } from './response-guard.ts'
import type { ActionDelivery, ActionModel } from '../actions.ts'
import { MODEL_SELECTION_REQUIRED } from '../model-admission.ts'
import type { CiteSelection } from './types.ts'
import { serializeDraftReferences, topicDraftReferences, type DraftReference } from './draft-references.ts'
import { withLearningRoute } from './learning-route.ts'

export type CompanionPhase = 'idle' | 'creating' | 'ready' | 'running' | 'stopping' | 'stopped' | 'error'
export type TopicsStatus = 'idle' | 'loading' | 'ready' | 'error'
export type SettingsSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface ComposeSeed {
  readonly sessionId: string
  readonly question: string
  readonly id: string
  readonly references: readonly DraftReference[]
}

export interface CompanionSnapshot {
  composeSeeds: readonly ComposeSeed[]
  sourceSessionId: SessionId | null
  phase: CompanionPhase
  draftQuote: string | null
  sourceAnchorKey: string | null
  active: TopicSnapshot | null
  topics: readonly TopicSummary[]
  topicsStatus: TopicsStatus
  topicsError: string | null
  providers: readonly ProviderOption[]
  settings: CiteCiterSettings
  settingsSaveStatus: SettingsSaveStatus
  settingsSaveMessage: string | null
  modelRouteSaving: boolean
  reasoningEffortSaving: boolean
  renaming: boolean
  archiving: boolean
  deleting: boolean
  notice: string | null
  includeArchived: boolean
  error: string | null
}

type RemoteRequest = (
  request: CiteCiterRequest,
  signal: AbortSignal,
) => Promise<RemoteResult<CiteCiterResponse>>

export interface CompanionFace {
  getSnapshot(): CompanionSnapshot
  subscribe(listener: () => void): () => void
  setSource(sessionId: SessionId | null): void
  retainVisible(): () => void
  /** Load provider choices for settings without opening or polling a Topic. */
  loadModels(): Promise<void>
  /** Resolve once the Topic list refresh in progress, including reopening the last Topic, has finished. */
  settle(): Promise<void>
  /**
   * Create a Topic from a conversation selection.
   * @param delivery - `draft` fills the new Topic's composer; `send` sends the question with its references at once.
   */
  create(selection: CiteSelection, question: string, modelRoute?: ActionModel, delivery?: ActionDelivery): Promise<void>
  /**
   * Create a Topic that cites nothing.
   * @param sourceSessionId - the source conversation; defaults to the one on screen.
   * @param delivery - `draft` fills the new Topic's composer; `send` sends the question at once.
   */
  createFree(question: string, sourceSessionId?: SessionId, delivery?: ActionDelivery): Promise<boolean>
  /** Create a Reading Topic; rejects on failure so the Reader retains the unsent question. */
  createFromDocument(claim: DocumentClaimIntent, question: string, sourceSessionId?: SessionId, modelRoute?: ActionModel, delivery?: ActionDelivery): Promise<void>
  openTopic(sessionId: string): Promise<void>
  /** Resolve only the explicitly selected, unarchived Topic; null means create a new one. */
  resolveDraftTopic(sourceSessionId: SessionId): Promise<string | null>
  /**
   * Append to the exact still-selected Topic; never change its route, permissions, existing draft or running turn.
   * @param delivery - `draft` adds the question and references to the composer; `send` queues them as their own message.
   */
  appendSelection(sourceSessionId: SessionId, topicSessionId: string, question: string, references: readonly DraftReference[], delivery?: ActionDelivery): Promise<void>
  /** Acknowledge a draft event only after its UI consumer accepted it. */
  consumeComposeSeed(id: string): void
  ask(question: string, attachments?: readonly DraftAttachmentId[], mode?: DeliveryMode, requestId?: string, expectedSessionId?: string): Promise<boolean>
  setPermission(mode: NonNullable<CiteCiterSettings['defaultPermission']>): Promise<void>
  answerQuestion(key: string, answer: QuestionAnswer): Promise<void>
  cancelQuestion(key: string): Promise<void>
  stop(): Promise<void>
  rename(title: string): Promise<boolean>
  archive(archived: boolean): Promise<boolean>
  deleteTopic(confirmSessionId: string): Promise<'complete' | 'pending' | false>
  dismissError(): void
  setIncludeArchived(include: boolean): void
  setModelRoute(provider: string, model: string): Promise<void>
  setReasoningEffort(reasoningEffort: string | null): Promise<void>
  setSetting<Key extends keyof CiteCiterSettings>(key: Key, value: CiteCiterSettings[Key]): Promise<void>
  dispose(): Promise<void>
}

/** Initial browser snapshot for the root-scoped CiteCiter controller. */
export const INITIAL_COMPANION_SNAPSHOT: CompanionSnapshot = {
  composeSeeds: [],
  sourceSessionId: null,
  phase: 'idle',
  draftQuote: null,
  sourceAnchorKey: null,
  active: null,
  topics: [],
  topicsStatus: 'idle',
  topicsError: null,
  providers: [],
  settings: DEFAULT_CITECITER_SETTINGS,
  settingsSaveStatus: 'idle',
  settingsSaveMessage: null,
  modelRouteSaving: false,
  reasoningEffortSaving: false,
  renaming: false,
  archiving: false,
  deleting: false,
  notice: null,
  includeArchived: false,
  error: null,
}

function remoteValue(result: RemoteResult<CiteCiterResponse>): CiteCiterResponse {
  if (!result.ok) throw new Error(result.error.message)
  return result.value
}

/** How long a panel notice stays before it fades. */
const NOTICE_MS = 8000

function lastTopicKey(sourceSessionId: string): string {
  return 'citeciter:last-topic:' + sourceSessionId
}

function readLastTopic(sourceSessionId: string): string | null {
  try {
    return localStorage.getItem(lastTopicKey(sourceSessionId))
  } catch {
    // Browsers that deny localStorage simply skip the convenience pointer.
    return null
  }
}

function writeLastTopic(sourceSessionId: string, topicSessionId: string): void {
  try {
    localStorage.setItem(lastTopicKey(sourceSessionId), topicSessionId)
  } catch {
    // Topic durability is Host-owned; a blocked convenience pointer loses no data.
  }
}

function clearLastTopic(sourceSessionId: string, topicSessionId: string): void {
  try {
    if (localStorage.getItem(lastTopicKey(sourceSessionId)) === topicSessionId) {
      localStorage.removeItem(lastTopicKey(sourceSessionId))
    }
  } catch {
    // The Host deletion is authoritative; local storage only remembers navigation.
  }
}

function citationAnchorKey(sourceSessionId: string, anchorSeq: number): string {
  return `citeciter:source-anchor:${sourceSessionId}:${anchorSeq}`
}

function readCitationAnchor(sourceSessionId: string, anchorSeq: number): string | null {
  try {
    return localStorage.getItem(citationAnchorKey(sourceSessionId, anchorSeq))
  } catch {
    return null
  }
}

function writeCitationAnchor(sourceSessionId: string, anchorSeq: number, anchorKey: string): void {
  try {
    localStorage.setItem(citationAnchorKey(sourceSessionId, anchorSeq), anchorKey)
  } catch {
    // This hover-only visual hint never owns Citation durability.
  }
}

/** Bind private Topic Remote calls to one browser snapshot and polling lifecycle. */
export function createCompanionController(
  readChat: (sessionId: SessionId) => ChatSnapshot | undefined,
  configForms: SettingsForm<CiteCiterSettings>,
  request: RemoteRequest,
  store: SnapshotStore<CompanionSnapshot>,
  nativeComposer: NativeComposer,
): CompanionFace {
  let disposed = false
  const lifecycle = new AbortController()
  const operations = new Set<Promise<unknown>>()
  const remoteOperations = new Set<Promise<unknown>>()
  let visible = false
  let visibleConsumers = 0
  let sourceGeneration = 0
  let activeGeneration = 0
  let pollTimer: ReturnType<typeof setTimeout> | null = null
  let polling = false
  let pollCount = 0
  let topicsRefresh: Promise<void> | null = null
  let topicsRefreshAgain = false
  let topicsShowLoading = false
  let reopenAttemptedGeneration = -1
  let reopenSuppressedGeneration = -1
  let restoringGeneration: number | undefined
  let settingOperation = 0
  let settingsReady = false
  const pendingSettings = new Map<keyof CiteCiterSettings, { readonly operation: number, readonly value: CiteCiterSettings[keyof CiteCiterSettings] }>()
  let routeOperation = 0
  let effortOperation = 0
  let pendingRoute: { readonly operation: number, readonly sessionId: string, readonly provider: string, readonly model: string } | null = null
  let pendingEffort: { readonly operation: number, readonly sessionId: string, readonly reasoningEffort: string | null } | null = null
  const pendingCreates = new Map<string, Promise<void>>()
  const pendingFreeCreates = new Map<string, Promise<boolean>>()
  const pendingAsks = new Map<string, Promise<boolean>>()
  let actionFailure: { generation: number, message: string } | null = null

  const track = <Value>(pending: Set<Promise<unknown>>, operation: Promise<Value>): Promise<Value> => {
    let tracked: Promise<Value>
    tracked = operation.finally(() => pending.delete(tracked))
    pending.add(tracked)
    return tracked
  }
  const admit = <Value>(fallback: Value, operation: () => Promise<Value>): Promise<Value> => {
    if (disposed) return Promise.resolve(fallback)
    return track(operations, Promise.resolve().then(() => disposed ? fallback : operation()))
  }

  let noticeTimer: ReturnType<typeof setTimeout> | undefined
  const update = (mutator: (draft: CompanionSnapshot) => void) => {
    if (disposed) return
    const before = store.getSnapshot().notice
    store.update(mutator)
    const notice = store.getSnapshot().notice
    if (notice === before) return
    // A notice reports what just happened (stop requested, Topic deleted); it fades instead of lingering
    // over later work. Errors stay until they are dismissed.
    clearTimeout(noticeTimer)
    if (notice !== null) noticeTimer = setTimeout(() => update(draft => { if (draft.notice === notice) draft.notice = null }), NOTICE_MS)
  }
  const fail = (error: unknown, operationGeneration = activeGeneration, sticky = true) => {
    if (disposed || operationGeneration !== activeGeneration) return
    const message = error instanceof Error ? error.message : String(error)
    if (sticky) actionFailure = { generation: operationGeneration, message }
    update((draft) => {
      draft.phase = 'error'
      draft.error = message
    })
  }
  // The action retry prompt owns a captured selection. Do not also leave a failed, empty Topic
  // behind it when the source has not yet acquired a model. A plain New Topic uses a notice instead.
  const recoverSourceSetup = (error: unknown, generation: number, owner: 'selection' | 'panel') => {
    const hint = sourceSetupHint(error instanceof Error ? error.message : String(error))
    const current = store.getSnapshot()
    if (hint === undefined || generation !== activeGeneration || current.active !== null || current.phase !== 'creating') return undefined
    const message = t(hint)
    update(draft => {
      draft.phase = 'idle'
      draft.draftQuote = null
      draft.sourceAnchorKey = null
      draft.notice = owner === 'panel' ? message : null
    })
    return new Error(message, { cause: error })
  }
  const withPendingModelConfig = (topic: TopicSnapshot): TopicSnapshot => {
    if (pendingRoute?.sessionId !== topic.topic.sessionId && pendingEffort?.sessionId !== topic.topic.sessionId) return topic
    const modelConfig = { ...topic.topic.modelConfig }
    if (pendingRoute?.sessionId === topic.topic.sessionId) {
      modelConfig.provider = pendingRoute.provider
      modelConfig.model = pendingRoute.model
      delete modelConfig.reasoningEffort
    }
    if (pendingEffort?.sessionId === topic.topic.sessionId) {
      if (pendingEffort.reasoningEffort === null) delete modelConfig.reasoningEffort
      else modelConfig.reasoningEffort = pendingEffort.reasoningEffort
    }
    return { ...topic, topic: { ...topic.topic, modelConfig } }
  }
  const clearRecoveredError = (topic: TopicSnapshot): TopicSnapshot => {
    if (topic.error === null) return topic
    const lastFailure = topic.messages.findLast((message) => message.role === 'error' && message.status === 'failed')
    if (lastFailure === undefined) return topic
    const recovered = topic.messages.some((message) =>
      message.role === 'assistant'
      && message.seq > lastFailure.seq
      && !message.streaming
      && message.text.trim() !== '')
    return recovered ? { ...topic, error: null } : topic
  }
  const upsertTopic = (draft: CompanionSnapshot, topic: TopicSummary) => {
    const belongs = topic.archived === draft.includeArchived
    const topics = draft.topics.filter((candidate) => candidate.sessionId !== topic.sessionId)
    draft.topics = belongs ? [...topics, topic].sort((left, right) => right.updatedAt - left.updatedAt) : topics
  }
  const acceptTopic = (rawTopic: TopicSnapshot, operationGeneration: number, expectedSessionId?: string, polling = false) => {
    const incoming = clearRecoveredError(withPendingModelConfig(rawTopic))
    const current = store.getSnapshot()
    // A poll may finish after navigation has accepted a different Topic.
    if (polling && current.active?.topic.sessionId !== incoming.topic.sessionId) return
    if (disposed || !isCurrentTopicResponse(
      operationGeneration,
      activeGeneration,
      current.sourceSessionId,
      incoming.topic.sourceSessionId,
      incoming.topic.sessionId,
      expectedSessionId,
    )) return
    // A streaming transcript must not recompile an unchanged board or restart its frame loop.
    const board = current.active?.board
    const topic = polling && board !== undefined && sameWireValue(board, incoming.board)
      ? { ...incoming, board } : incoming
    if (!polling) actionFailure = null
    const failure = actionFailure?.generation === operationGeneration ? actionFailure.message : null
    const restored = current.active?.topic.sessionId === topic.topic.sessionId
      && current.active.topic.archived && !topic.topic.archived && current.includeArchived
    const unchanged = polling && sameWireValue(current.active, topic)
    const summaryChanged = restored || !polling || !sameWireValue(
      current.topics.find(row => row.sessionId === topic.topic.sessionId),
      topic.topic.archived === current.includeArchived ? topic.topic : undefined,
    )
    update((draft) => {
      if (restored) {
        draft.includeArchived = false
        draft.topics = []
      }
      const lastMessage = topic.messages.at(-1)
      if (!unchanged) draft.active = topic
      draft.draftQuote = null
      draft.sourceAnchorKey = topic.topic.citation === null
        ? null
        : readCitationAnchor(topic.topic.sourceSessionId, topic.topic.citation.anchorSeq)
      const stopped = lastMessage?.role === 'error' && lastMessage.status === 'stopped'
      draft.phase = failure !== null ? 'error' : topic.topic.running ? 'running' : stopped ? 'stopped' : topic.error === null ? 'ready' : 'error'
      draft.error = failure ?? topic.error
      if (summaryChanged) upsertTopic(draft, topic.topic)
    })
    // Background snapshots in another window must not replace the user's latest navigation.
    if (!polling) writeLastTopic(topic.topic.sourceSessionId, topic.topic.sessionId)
    if (restored) void refreshTopics()
  }

  const call = (command: CiteCiterRequest): Promise<CiteCiterResponse> => track(remoteOperations, (async () => {
    lifecycle.signal.throwIfAborted()
    const result = await request(command, lifecycle.signal)
    lifecycle.signal.throwIfAborted()
    return remoteValue(result)
  })())

  const openTopic = async (sessionId: string, operationGeneration = activeGeneration): Promise<void> => {
    if (disposed) return
    update((draft) => {
      draft.phase = 'creating'
      draft.deleting = false
      draft.notice = null
      draft.error = null
    })
    try {
      const response = await call({ action: 'get', topicSessionId: sessionId })
      if (response.kind === 'deleted') {
        if (response.sessionId !== sessionId) throw new Error(t('panel.response.deletedMismatch'))
        nativeComposer.retire(sessionId)
        if (!disposed && operationGeneration === activeGeneration) update((draft) => {
          draft.phase = 'ready'
          draft.notice = t('panel.notice.deletedElsewhere')
        })
        return
      }
      if (response.kind !== 'topic') throw new Error(t('panel.response.topicMismatch'))
      acceptTopic(response.topic, operationGeneration, sessionId)
    } catch (error) {
      fail(error, operationGeneration)
    }
  }

  const refreshTopicsOnce = async (showLoading: boolean): Promise<void> => {
    if (disposed) return
    const snapshot = store.getSnapshot()
    if (snapshot.sourceSessionId === null) return
    const generation = sourceGeneration
    const sourceSessionId = snapshot.sourceSessionId
    const includeArchived = snapshot.includeArchived
    if (showLoading && snapshot.topics.length === 0) update((draft) => {
      draft.topicsStatus = 'loading'
      draft.topicsError = null
    })
    let response: CiteCiterResponse
    try {
      response = await call({
        action: 'list',
        sourceSessionId,
        includeArchived,
      })
    } catch (error) {
      const current = store.getSnapshot()
      if (
        generation === sourceGeneration
        && current.sourceSessionId === sourceSessionId
        && current.includeArchived === includeArchived
        && !disposed
      ) update((draft) => {
        draft.topicsStatus = 'error'
        draft.topicsError = error instanceof Error ? error.message : String(error)
      })
      return
    }
    const current = store.getSnapshot()
    if (
      response.kind !== 'topics'
      || generation !== sourceGeneration
      || current.sourceSessionId !== sourceSessionId
      || current.includeArchived !== includeArchived
      || disposed
    ) return
    const unchanged = sameWireValue(current.topics, response.topics)
    update((draft) => {
      if (!unchanged) draft.topics = response.topics
      draft.topicsStatus = 'ready'
      draft.topicsError = null
    })
    const accepted = store.getSnapshot()
    // Restore content only inside an already open surface. A list response never opens UI.
    if (!visible || !settingsReady || !shouldReopenLastTopic(
      accepted.active !== null,
      accepted.phase === 'idle',
      accepted.settings.reopenLastTopic,
      includeArchived,
      reopenAttemptedGeneration === generation,
      reopenSuppressedGeneration === generation,
    )) return
    reopenAttemptedGeneration = generation
    const remembered = readLastTopic(sourceSessionId)
    const target = response.topics.find((topic) => topic.sessionId === remembered) ?? response.topics[0]
    if (target !== undefined) {
      restoringGeneration = ++activeGeneration
      try { await openTopic(target.sessionId, restoringGeneration) }
      finally { restoringGeneration = undefined }
    }
  }

  const refreshTopics = (showLoading = false): Promise<void> => {
    topicsRefreshAgain = true
    topicsShowLoading ||= showLoading
    if (topicsRefresh !== null) return topicsRefresh
    const refresh = (async () => {
      while (topicsRefreshAgain && !disposed) {
        topicsRefreshAgain = false
        const loading = topicsShowLoading
        topicsShowLoading = false
        await refreshTopicsOnce(loading)
      }
    })().finally(() => {
      if (topicsRefresh === refresh) topicsRefresh = null
    })
    topicsRefresh = refresh
    return refresh
  }

  const releaseRetired = nativeComposer.onRetired(sessionId => {
    if (disposed) return
    const current = store.getSnapshot()
    // The local delete operation already owns its identity check and UI settlement.
    if (current.active?.topic.sessionId === sessionId && current.deleting) return
    if (current.active?.topic.sessionId === sessionId) {
      clearLastTopic(current.active.topic.sourceSessionId, sessionId)
      activeGeneration++
      reopenSuppressedGeneration = sourceGeneration
    }
    update(draft => {
      draft.topics = draft.topics.filter(topic => topic.sessionId !== sessionId)
      if (draft.active?.topic.sessionId !== sessionId) return
      draft.active = null
      draft.phase = 'idle'
      draft.sourceAnchorKey = null
      draft.archiving = false
      draft.error = null
      draft.notice = t('panel.notice.deleted')
    })
  })

  const refreshActive = async (operationGeneration = activeGeneration): Promise<void> => {
    if (disposed) return
    const active = store.getSnapshot().active
    if (active === null) return
    const response = await call({ action: 'get', topicSessionId: active.topic.sessionId })
    if (response.kind === 'deleted') {
      if (response.sessionId !== active.topic.sessionId || response.sourceSessionId !== active.topic.sourceSessionId || response.topicId !== active.topic.topicId) throw new Error(t('panel.response.deleteReceiptMismatch'))
      nativeComposer.retire(response.sessionId)
      return
    }
    if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, active.topic.sessionId, true)
  }

  const resolveDraftTopic = async (sourceSessionId: SessionId): Promise<string | null> => {
    if (disposed || store.getSnapshot().sourceSessionId !== sourceSessionId) throw new Error(t('panel.error.sourceChanged'))
    const current = store.getSnapshot()
    if (current.deleting || current.archiving || current.phase === 'creating') throw new Error(t('panel.error.topicChanging'))
    if (current.active !== null && !current.active.topic.archived) return current.active.topic.sessionId
    return null
  }

  const poll = async () => {
    if (!visible || disposed || polling) return
    if (pendingFreeCreates.size > 0) return
    const current = store.getSnapshot()
    if (current.phase === 'creating') return
    const active = current.active
    if (active !== null && pendingAsks.has(active.topic.sessionId)) return
    polling = true
    const operationGeneration = activeGeneration
    try {
      await refreshActive(operationGeneration)
      if (visible && !disposed && operationGeneration === activeGeneration && pollCount++ % 6 === 0) await refreshTopics()
    } catch (error) {
      fail(error, operationGeneration, false)
    } finally {
      polling = false
    }
  }

  const loadModels = async () => {
    if (disposed || store.getSnapshot().providers.length > 0) return
    const generation = sourceGeneration
    try {
      const response = await call({ action: 'models' })
      if (response.kind === 'models' && generation === sourceGeneration) update((draft) => {
        draft.providers = response.providers
      })
    } catch (error) {
      if (generation === sourceGeneration) fail(error)
    }
  }

  const settingsSnapshot = configForms.getSnapshot()
  settingsReady = settingsSnapshot.status !== 'loading'
  const initialSettings = settingsSnapshot.value ?? DEFAULT_CITECITER_SETTINGS
  update((draft) => {
    draft.settings = initialSettings
  })
  const settingsWithPending = (value: CiteCiterSettings): CiteCiterSettings => {
    const merged = { ...value }
    for (const [key, pending] of pendingSettings) {
      Object.assign(merged, { [key]: pending.value })
    }
    return merged
  }
  const unsubscribeSettings = configForms.subscribe(() => {
    const scopeSnapshot = configForms.getSnapshot()
    const becameReady = !settingsReady && scopeSnapshot.status !== 'loading'
    settingsReady = scopeSnapshot.status !== 'loading'
    const value = scopeSnapshot.value
    if (value !== undefined) update((draft) => {
      draft.settings = settingsWithPending(value)
    })
    if (visible && becameReady) void refreshTopics()
  })

  const setSource = (sessionId: SessionId | null) => {
    if (disposed || store.getSnapshot().sourceSessionId === sessionId) return
    sourceGeneration++
    activeGeneration++
    routeOperation++
    effortOperation++
    pendingRoute = null
    pendingEffort = null
    reopenAttemptedGeneration = -1
    reopenSuppressedGeneration = -1
    update((draft) => {
      draft.sourceSessionId = sessionId
      draft.phase = 'idle'
      draft.draftQuote = null
      draft.sourceAnchorKey = null
      draft.active = null
      draft.topics = []
      draft.topicsStatus = 'idle'
      draft.topicsError = null
      draft.modelRouteSaving = false
      draft.reasoningEffortSaving = false
      draft.renaming = false
      draft.archiving = false
      draft.deleting = false
      draft.notice = null
      draft.error = null
    })
    if (visible && sessionId !== null) void refreshTopics(true)
  }

  // The panel, launcher and sidebar can hand off visibility during a request. Either
  // one timer or one in-flight poll owns the next tick, never both.
  const schedulePoll = () => {
    if (!visible || disposed || polling || pollTimer !== null) return
    const interval = store.getSnapshot().active?.topic.running ? 250 : 700
    pollTimer = setTimeout(() => {
      pollTimer = null
      void poll().finally(schedulePoll)
    }, interval)
  }

  const setVisible = (next: boolean) => {
    if (disposed || visible === next) return
    visible = next
    if (!visible) {
      if (pollTimer !== null) clearTimeout(pollTimer)
      pollTimer = null
      // Ignore a late restore, not a user's explicit navigation or a submitted turn.
      if (restoringGeneration === activeGeneration && store.getSnapshot().phase === 'creating') {
        activeGeneration++
        reopenAttemptedGeneration = -1
        update(draft => { draft.phase = 'idle' })
      }
      return
    }
    void refreshTopics(true)
    void loadModels()
    schedulePoll()
  }

  const dismissError = () => {
    update((draft) => {
      if (draft.phase !== 'error') return
      const active = draft.active
      const lastMessage = active?.messages.at(-1)
      const stopped = lastMessage?.role === 'error' && lastMessage.status === 'stopped'
      draft.phase = active === null ? 'idle'
        : active.topic.running ? 'running'
          : stopped ? 'stopped'
            : active.error === null ? 'ready' : 'error'
      draft.error = active?.error ?? null
    })
  }

  const retainVisible = (): (() => void) => {
    if (disposed) return () => {}
    visibleConsumers++
    if (visibleConsumers === 1) setVisible(true)
    let released = false
    return () => {
      if (released || disposed) return
      released = true
      visibleConsumers--
      if (visibleConsumers === 0) setVisible(false)
    }
  }

  /**
   * Send a preset action as its own Topic message without touching the composer's draft.
   * A definite refusal, such as an unavailable model, moves the request into the composer
   * so nothing is lost; an uncertain transport result only asks the user to check.
   */
  const deliver = async (sessionId: string, question: string, references: readonly DraftReference[], generation: number): Promise<void> => {
    const text = withLearningRoute(serializeDraftReferences(question, references), store.getSnapshot().settings.learningRoute ?? false)
    // A manual send already in flight keeps its place in the Host queue.
    await pendingAsks.get(sessionId)?.catch(() => false)
    const operation = (async (): Promise<boolean> => {
      try {
        await nativeComposer.send(sessionId, text, [], 'queue')
      } catch (error) {
        if (error instanceof UncertainSubmissionError) {
          fail(new Error(t('panel.error.actionUnconfirmed')), generation)
          return false
        }
        update(draft => { draft.composeSeeds = [...draft.composeSeeds, { sessionId, question, references, id: crypto.randomUUID() }] })
        const reason = error instanceof Error ? error.message : String(error)
        fail(new Error(reason === MODEL_SELECTION_REQUIRED ? t('panel.action.undeliveredModel') : t('panel.action.undelivered', { reason: reason.replace(/[。；;.\s]+$/u, '') })), generation)
        return false
      }
      if (generation === activeGeneration) {
        actionFailure = null
        update(draft => { draft.notice = null })
      }
      try {
        const response = await call({ action: 'get', topicSessionId: sessionId })
        if (response.kind === 'topic') acceptTopic(response.topic, generation, sessionId)
      } catch (error) { fail(error, generation, false) }
      return true
    })().finally(() => { if (pendingAsks.get(sessionId) === operation) pendingAsks.delete(sessionId) })
    pendingAsks.set(sessionId, operation)
    await operation
  }

  /** Hand a new Topic's first question to the composer, or send it with its references. */
  const startTopic = async (topic: TopicSnapshot, question: string, requestId: string, delivery: ActionDelivery, generation: number): Promise<void> => {
    if (generation !== activeGeneration) return
    const references = topicDraftReferences(topic.topic, topic.documentTitle)
    if (delivery === 'send') await deliver(topic.topic.sessionId, question, references, generation)
    else update(draft => { draft.composeSeeds = [...draft.composeSeeds, { sessionId: topic.topic.sessionId, question, id: requestId, references }] })
  }

  async function runCreate(
    selection: CiteSelection,
    question: string,
    intent: RequestIntent,
    modelRoute?: ActionModel,
    delivery: ActionDelivery = 'draft',
  ): Promise<void> {
    if (disposed) return
    const operationGeneration = ++activeGeneration
    update((draft) => {
      draft.sourceSessionId = selection.sourceSessionId
      draft.phase = 'creating'
      draft.draftQuote = selection.displayText
      draft.sourceAnchorKey = selection.anchorKey
      draft.active = null
      draft.notice = null
      draft.error = null
    })
    try {
      let response: CiteCiterResponse
      if (selection.kind === 'assistant-step') {
        const node = readChat(selection.sourceSessionId)?.nodes.get(selection.anchorKey)
        if (node === undefined || node.kind !== 'assistant-step') throw new Error(t('panel.error.answerUnavailable'))
        const answer = readAssistantAnswer(node.data)
        if (answer === null || answer.status !== 'settled') {
          throw new Error(t('panel.error.waitForAnswer'))
        }
        response = await call({
          action: 'create',
          requestId: intent.requestId,
          selectionClaim: {
            sourceSessionId: selection.sourceSessionId,
            anchorSeq: node.anchorSeq,
            displayText: selection.displayText,
            ...(selection.sourceHintText === undefined ? {} : { sourceHintText: selection.sourceHintText }),
            prefixText: selection.prefixText,
            suffixText: selection.suffixText,
          },
          question,
          modelRoute,
        })
      } else {
        response = await call({
          action: 'create',
          requestId: intent.requestId,
          toolClaim: {
            sourceSessionId: selection.sourceSessionId,
            callId: selection.callId,
            displayText: selection.displayText,
            projection: selection.projection,
          },
          question,
          modelRoute,
        })
      }
      if (response.kind !== 'topic') throw new Error(t('panel.response.createMismatch'))
      completeRequestIntent(intent)
      if (response.topic.topic.citation !== null) {
        writeCitationAnchor(selection.sourceSessionId, response.topic.topic.citation.anchorSeq, selection.anchorKey)
      }
      acceptTopic(response.topic, operationGeneration)
      await startTopic(response.topic, question, intent.requestId, delivery, operationGeneration)
      await refreshTopics()
    } catch (error) {
      const setup = recoverSourceSetup(error, operationGeneration, 'selection')
      if (setup !== undefined) throw setup
      fail(error, operationGeneration)
    }
  }

  const create = async (selection: CiteSelection, rawQuestion: string, modelRoute?: ActionModel, delivery: ActionDelivery = 'draft'): Promise<void> => {
    if (disposed) return
    const question = normalizeDraftQuestion(rawQuestion)
    const intent = await claimCreateTopicIntent(selection, question, modelRoute)
    if (disposed) return
    if (selection.sourceSessionId !== store.getSnapshot().sourceSessionId) throw new Error(t('panel.error.selectionChanged'))
    const pending = pendingCreates.get(intent.requestId)
    if (pending !== undefined) return pending
    const operation = runCreate(selection, question, intent, modelRoute, delivery).finally(() => {
      if (pendingCreates.get(intent.requestId) === operation) pendingCreates.delete(intent.requestId)
    })
    pendingCreates.set(intent.requestId, operation)
    return operation
  }

  const createFree = async (rawQuestion: string, sourceOverride?: SessionId, delivery: ActionDelivery = 'draft'): Promise<boolean> => {
    if (disposed) return false
    const sourceSessionId = sourceOverride ?? store.getSnapshot().sourceSessionId
    if (sourceSessionId === null) return false
    const question = rawQuestion.trim()
    // Settings → 新 Topic 的模型 applies to every new Topic, not only to those an action creates.
    const modelRoute = store.getSnapshot().settings.defaultCiterModel ?? undefined
    const intent = await claimCreateFreeTopicIntent(sourceSessionId, question, modelRoute)
    if (disposed) return false
    const pending = pendingFreeCreates.get(intent.requestId)
    if (pending !== undefined) return pending
    const operationGeneration = ++activeGeneration
    update((draft) => {
      draft.phase = 'creating'
      draft.notice = null
      draft.error = null
    })
    const operation = (async (): Promise<boolean> => {
      try {
        const response = await call({
          action: 'create',
          requestId: intent.requestId,
          sourceSessionId,
          question,
          ...(modelRoute === undefined ? {} : { modelRoute }),
        })
        if (response.kind !== 'topic') throw new Error(t('panel.response.createMismatch'))
        completeRequestIntent(intent)
        acceptTopic(response.topic, operationGeneration)
        await startTopic(response.topic, question, intent.requestId, delivery, operationGeneration)
        await refreshTopics()
        return operationGeneration === activeGeneration
      } catch (error) {
        if (recoverSourceSetup(error, operationGeneration, 'panel') === undefined) fail(error, operationGeneration)
        return false
      }
    })()
    pendingFreeCreates.set(intent.requestId, operation)
    try {
      return await operation
    } finally {
      if (pendingFreeCreates.get(intent.requestId) === operation) pendingFreeCreates.delete(intent.requestId)
    }
  }

  const createFromDocument = async (claim: DocumentClaimIntent, rawQuestion: string, capturedSource?: SessionId, modelRoute?: ActionModel, delivery: ActionDelivery = 'draft'): Promise<void> => {
    if (disposed) return
    const sourceSessionId = capturedSource ?? store.getSnapshot().sourceSessionId
    if (sourceSessionId !== store.getSnapshot().sourceSessionId) throw new Error(t('panel.error.selectionChanged'))
    if (sourceSessionId === null) throw new Error(t('panel.error.openForDocument'))
    const question = normalizeDraftQuestion(rawQuestion)
    const intent = await claimCreateDocumentIntent(claim, question, sourceSessionId, modelRoute)
    if (disposed) return
    if (sourceSessionId !== store.getSnapshot().sourceSessionId) throw new Error(t('panel.error.selectionChanged'))
    const operationGeneration = ++activeGeneration
    update((draft) => {
      draft.sourceSessionId = sourceSessionId
      draft.phase = 'creating'
      draft.draftQuote = claim.displayText
      draft.sourceAnchorKey = null
      draft.active = null
      draft.notice = null
      draft.error = null
    })
    try {
      const response = await call({
        action: 'create',
        requestId: intent.requestId,
        documentClaim: {
          sourceSessionId,
          documentId: claim.documentId,
          displayText: claim.displayText,
          prefixText: claim.prefixText,
          suffixText: claim.suffixText,
          ...(claim.sourceRange === undefined ? {} : { sourceRange: { start: claim.sourceRange.start, end: claim.sourceRange.end } }),
        },
        question,
        modelRoute,
      })
      if (response.kind !== 'topic') throw new Error(t('panel.response.documentTopicMismatch'))
      completeRequestIntent(intent)
      acceptTopic(response.topic, operationGeneration)
      await startTopic(response.topic, question, intent.requestId, delivery, operationGeneration)
      await refreshTopics()
    } catch (error) {
      const setup = recoverSourceSetup(error, operationGeneration, 'selection')
      if (setup !== undefined) throw setup
      fail(error, operationGeneration)
      throw error
    }
  }

  const ask = async (rawQuestion: string, attachments: readonly DraftAttachmentId[] = [], mode: DeliveryMode = 'queue', requestId?: string, expectedSessionId?: string): Promise<boolean> => {
    if (disposed) return false
    const snapshot = store.getSnapshot()
    const active = snapshot.active
    if (active === null || !['ready', 'stopped', 'error', 'running'].includes(snapshot.phase)) return false
    const sessionId = active.topic.sessionId
    if (expectedSessionId !== undefined && expectedSessionId !== sessionId) return false
    if (pendingAsks.has(sessionId)) return false
    const generation = activeGeneration
    const operation = (async () => {
      try {
        await nativeComposer.send(sessionId, rawQuestion, attachments, mode, requestId)
      } catch (error) {
        fail(error, generation)
        if (error instanceof UncertainSubmissionError) throw error
        return false
      }
      // Host admission is authoritative. A later read failure must not keep an
      // already accepted draft available for accidental duplicate submission.
      if (generation === activeGeneration) {
        actionFailure = null
        update(draft => { draft.notice = null })
      }
      try {
        const response = await call({ action: 'get', topicSessionId: sessionId })
        if (response.kind === 'topic') acceptTopic(response.topic, generation, sessionId)
      } catch (error) { fail(error, generation, false) }
      return true
    })().finally(() => pendingAsks.delete(sessionId))
    pendingAsks.set(sessionId, operation)
    return operation
  }

  const stop = async (): Promise<void> => {
    if (disposed) return
    const active = store.getSnapshot().active
    if (active === null) return
    const operationGeneration = ++activeGeneration
    update((draft) => {
      draft.phase = 'stopping'
      draft.error = null
    })
    try {
      const response = await call({ action: 'stop', topicSessionId: active.topic.sessionId })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, active.topic.sessionId)
      if (operationGeneration === activeGeneration) update(draft => { draft.notice = t('panel.notice.stopRequested') })
    } catch (error) {
      fail(error, operationGeneration)
    }
  }

  const answerQuestion = async (key: string, answer: QuestionAnswer): Promise<void> => {
    if (disposed) return
    const active = store.getSnapshot().active
    if (active === null) return
    const operationGeneration = ++activeGeneration
    try {
      const response = await call({
        action: 'answer-question',
        topicSessionId: active.topic.sessionId,
        key,
        answer,
      })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, active.topic.sessionId)
    } catch (error) {
      fail(error, operationGeneration)
    }
  }

  const cancelQuestion = async (key: string): Promise<void> => {
    if (disposed) return
    const active = store.getSnapshot().active
    if (active === null) return
    const operationGeneration = ++activeGeneration
    try {
      const response = await call({
        action: 'cancel-question',
        topicSessionId: active.topic.sessionId,
        key,
      })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, active.topic.sessionId)
    } catch (error) {
      fail(error, operationGeneration)
    }
  }

  const rename = async (rawTitle: string): Promise<boolean> => {
    if (disposed) return false
    const active = store.getSnapshot().active
    const title = rawTitle.trim()
    if (active === null || title === '') return false
    const operationGeneration = ++activeGeneration
    update((draft) => {
      draft.renaming = true
      draft.error = null
    })
    try {
      const response = await call({ action: 'rename', topicSessionId: active.topic.sessionId, title })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, active.topic.sessionId)
      await refreshTopics()
      if (operationGeneration === activeGeneration) update((draft) => {
        draft.renaming = false
      })
      return response.kind === 'topic' && operationGeneration === activeGeneration
    } catch (error) {
      if (operationGeneration === activeGeneration) update((draft) => {
        draft.renaming = false
      })
      fail(error, operationGeneration)
      return false
    }
  }

  const archive = async (archived: boolean): Promise<boolean> => {
    if (disposed) return false
    const active = store.getSnapshot().active
    if (active === null) return false
    const operationGeneration = ++activeGeneration
    update((draft) => {
      draft.archiving = true
      draft.error = null
    })
    try {
      const response = await call({ action: 'archive', topicSessionId: active.topic.sessionId, archived })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, active.topic.sessionId)
      if (archived !== store.getSnapshot().includeArchived) update((draft) => {
        if (archived) {
          draft.active = null
          draft.phase = 'idle'
        } else {
          draft.includeArchived = false
        }
      })
      await refreshTopics()
      if (operationGeneration === activeGeneration) update((draft) => {
        draft.archiving = false
      })
      return response.kind === 'topic' && operationGeneration === activeGeneration
    } catch (error) {
      if (operationGeneration === activeGeneration) update((draft) => {
        draft.archiving = false
      })
      fail(error, operationGeneration)
      return false
    }
  }

  const deleteTopic = async (
    confirmSessionId: string,
  ): Promise<'complete' | 'pending' | false> => {
    if (disposed) return false
    const active = store.getSnapshot().active
    if (active === null || confirmSessionId !== active.topic.sessionId) return false
    const operationGeneration = ++activeGeneration
    const sessionId = active.topic.sessionId
    const sourceSessionId = active.topic.sourceSessionId
    const topicId = active.topic.topicId
    update((draft) => {
      draft.deleting = true
      draft.notice = null
      draft.error = null
    })
    try {
      const response = await call({
        action: 'delete',
        topicSessionId: sessionId,
        confirmSessionId,
      })
      if (response.kind !== 'deleted') throw new Error(t('panel.response.deleteMismatch'))
      if (
        response.sessionId !== sessionId
        || response.sourceSessionId !== sourceSessionId
        || response.topicId !== topicId
      ) throw new Error(t('panel.response.deletedTopicMismatch'))
      nativeComposer.retire(sessionId)
      clearLastTopic(sourceSessionId, sessionId)
      const current = store.getSnapshot()
      update((draft) => {
        if (draft.sourceSessionId === sourceSessionId) {
          draft.topics = draft.topics.filter((topic) => topic.sessionId !== sessionId)
        }
      })
      const isCurrent = !disposed
        && operationGeneration === activeGeneration
        && current.active?.topic.sessionId === sessionId
      if (isCurrent) {
        reopenSuppressedGeneration = sourceGeneration
        update((draft) => {
          draft.phase = 'idle'
          draft.active = null
          draft.sourceAnchorKey = null
          draft.deleting = false
          draft.notice = response.cleanup === 'complete'
            ? t('panel.notice.deleted')
            : t('panel.notice.cleanup')
          draft.error = null
        })
      }
      if (store.getSnapshot().sourceSessionId === sourceSessionId) await refreshTopics()
      return isCurrent ? response.cleanup : false
    } catch (error) {
      if (operationGeneration === activeGeneration) update((draft) => {
        draft.deleting = false
      })
      fail(error, operationGeneration)
      return false
    }
  }

  const updateModelConfig = (
    sessionId: string,
    mutate: (modelConfig: TopicSummary['modelConfig']) => void,
  ) => {
    update((draft) => {
      if (draft.active?.topic.sessionId === sessionId) mutate(draft.active.topic.modelConfig)
      const summary = draft.topics.find((topic) => topic.sessionId === sessionId)
      if (summary !== undefined) mutate(summary.modelConfig)
    })
  }

  const setModelRoute = async (provider: string, model: string): Promise<void> => {
    if (disposed) return
    const active = store.getSnapshot().active
    if (active === null) return
    const operation = ++routeOperation
    const operationGeneration = activeGeneration
    const sessionId = active.topic.sessionId
    effortOperation++
    pendingEffort = null
    pendingRoute = { operation, sessionId, provider, model }
    update((draft) => {
      draft.modelRouteSaving = true
      draft.reasoningEffortSaving = false
    })
    updateModelConfig(sessionId, (modelConfig) => {
      modelConfig.provider = provider
      modelConfig.model = model
      delete modelConfig.reasoningEffort
    })
    try {
      const response = await call({
        action: 'set-model-route',
        topicSessionId: sessionId,
        provider,
        model,
      })
      if (pendingRoute?.operation !== operation || pendingRoute.sessionId !== sessionId) return
      pendingRoute = null
      update((draft) => {
        draft.modelRouteSaving = false
      })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, sessionId)
    } catch (error) {
      if (pendingRoute?.operation !== operation || pendingRoute.sessionId !== sessionId) return
      pendingRoute = null
      update((draft) => {
        draft.modelRouteSaving = false
      })
      fail(error, operationGeneration)
      if (!disposed) await refreshActive(activeGeneration)
    }
  }

  const setReasoningEffort = async (reasoningEffort: string | null): Promise<void> => {
    if (disposed) return
    const active = store.getSnapshot().active
    if (active === null) return
    const operation = ++effortOperation
    const operationGeneration = activeGeneration
    const sessionId = active.topic.sessionId
    pendingEffort = { operation, sessionId, reasoningEffort }
    update((draft) => {
      draft.reasoningEffortSaving = true
    })
    updateModelConfig(sessionId, (modelConfig) => {
      if (reasoningEffort === null) delete modelConfig.reasoningEffort
      else modelConfig.reasoningEffort = reasoningEffort
    })
    try {
      const response = await call({
        action: 'set-reasoning-effort',
        topicSessionId: sessionId,
        reasoningEffort,
      })
      if (pendingEffort?.operation !== operation || pendingEffort.sessionId !== sessionId) return
      pendingEffort = null
      update((draft) => {
        draft.reasoningEffortSaving = false
      })
      if (response.kind === 'topic') acceptTopic(response.topic, operationGeneration, sessionId)
    } catch (error) {
      if (pendingEffort?.operation !== operation || pendingEffort.sessionId !== sessionId) return
      pendingEffort = null
      update((draft) => {
        draft.reasoningEffortSaving = false
      })
      fail(error, operationGeneration)
      if (!disposed) await refreshActive(activeGeneration)
    }
  }

  const setSetting = async <Key extends keyof CiteCiterSettings>(
    key: Key,
    value: CiteCiterSettings[Key],
  ): Promise<void> => {
    if (disposed) return
    const operation = ++settingOperation
    pendingSettings.set(key, { operation, value })
    update((draft) => {
      draft.settings = { ...draft.settings, [key]: value }
      draft.settingsSaveStatus = 'saving'
      draft.settingsSaveMessage = t('panel.settings.saving')
    })
    try {
      if (value === undefined) await track(remoteOperations, configForms.unset(key))
      else await track(remoteOperations, configForms.set(key, value))
      if (pendingSettings.get(key)?.operation !== operation || disposed) return
      pendingSettings.delete(key)
      const authoritative = configForms.getSnapshot().value ?? DEFAULT_CITECITER_SETTINGS
      update((draft) => {
        draft.settings = settingsWithPending(authoritative)
        draft.settingsSaveStatus = pendingSettings.size === 0 ? 'saved' : 'saving'
        draft.settingsSaveMessage = pendingSettings.size === 0 ? t('panel.settings.saved') : t('panel.settings.saving')
      })
    } catch (error) {
      if (pendingSettings.get(key)?.operation !== operation || disposed) return
      pendingSettings.delete(key)
      const restored = configForms.getSnapshot().value ?? DEFAULT_CITECITER_SETTINGS
      update((draft) => {
        draft.settings = settingsWithPending(restored)
        draft.settingsSaveStatus = 'error'
        draft.settingsSaveMessage = t('panel.settings.saveFailed', { error: error instanceof Error ? error.message : String(error) })
      })
    }
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    setSource,
    retainVisible,
    loadModels,
    settle: async () => {
      // A refresh may queue another pass; wait until none is running.
      while (topicsRefresh !== null && !disposed) await topicsRefresh.catch(() => undefined)
    },
    create: (...args) => admit(undefined, () => create(...args)),
    createFree: (question, sourceSessionId, delivery) => admit(false, () => createFree(question, sourceSessionId, delivery)),
    createFromDocument: (...args) => admit(undefined, () => createFromDocument(...args)),
    openTopic: (sessionId) => admit(undefined, () => openTopic(sessionId, ++activeGeneration)),
    resolveDraftTopic: sourceSessionId => admit(null, () => resolveDraftTopic(sourceSessionId)),
    appendSelection: async (sourceSessionId, topicSessionId, question, references, delivery = 'draft') => {
      const snapshot = store.getSnapshot()
      if (disposed || snapshot.sourceSessionId !== sourceSessionId || snapshot.active?.topic.sessionId !== topicSessionId || snapshot.active.topic.archived || snapshot.deleting || snapshot.archiving || snapshot.phase === 'creating') throw new Error(t('panel.error.topicChanged'))
      if (delivery === 'draft') {
        update(draft => { draft.composeSeeds = [...draft.composeSeeds, { sessionId: topicSessionId, question, references, id: crypto.randomUUID() }] })
        return
      }
      const generation = activeGeneration
      await admit(undefined, () => deliver(topicSessionId, question, references, generation))
    },
    consumeComposeSeed: id => update(draft => { draft.composeSeeds = draft.composeSeeds.filter(seed => seed.id !== id) }),
    ask: (...args) => admit(false, () => ask(...args)),
    setPermission: mode => admit(undefined, async () => {
      const active = store.getSnapshot().active
      if (active === null) return
      const generation = activeGeneration
      try {
        const response = await call({ action: 'set-permission', topicSessionId: active.topic.sessionId, mode })
        if (response.kind === 'topic') acceptTopic(response.topic, generation, active.topic.sessionId)
      } catch (error) { fail(error, generation) }
    }),
    answerQuestion: (key, answer) => admit(undefined, () => answerQuestion(key, answer)),
    cancelQuestion: (key) => admit(undefined, () => cancelQuestion(key)),
    stop: () => admit(undefined, stop),
    rename: (title) => admit(false, () => rename(title)),
    archive: (archived) => admit(false, () => archive(archived)),
    deleteTopic: (confirmSessionId) => admit(false, () => deleteTopic(confirmSessionId)),
    dismissError,
    setIncludeArchived: (include) => {
      if (disposed) return
      activeGeneration++
      update((draft) => {
        draft.includeArchived = include
        draft.active = null
        draft.topics = []
        draft.topicsStatus = 'loading'
        draft.topicsError = null
        draft.phase = 'idle'
        draft.deleting = false
        draft.notice = null
      })
      void refreshTopics(true)
    },
    setModelRoute: (provider, model) => admit(undefined, () => setModelRoute(provider, model)),
    setReasoningEffort: (effort) => admit(undefined, () => setReasoningEffort(effort)),
    setSetting: (key, value) => admit(undefined, () => setSetting(key, value)),
    dispose: async () => {
      if (disposed) return
      disposed = true
      visibleConsumers = 0
      visible = false
      sourceGeneration++
      activeGeneration++
      topicsRefreshAgain = false
      if (pollTimer !== null) clearTimeout(pollTimer)
      pollTimer = null
      unsubscribeSettings()
      clearTimeout(noticeTimer)
      releaseRetired()
      lifecycle.abort(new DOMException('CiteCiter is shutting down', 'AbortError'))
      while (operations.size > 0 || remoteOperations.size > 0 || topicsRefresh !== null) {
        await Promise.allSettled([
          ...operations,
          ...remoteOperations,
          ...(topicsRefresh === null ? [] : [topicsRefresh]),
        ])
      }
    },
  }
}
