/**
 * The Topic runtime: the catalog, creation, residency, restore, delivery, rename, archive and deletion of Topics, the
 * evidence of quotes and the feature seam. A Topic is a hidden host Session (`origin: 'side'`, `parentSession` = its
 * source) whose log lives in Citer's root; it is resident only while a lease holds it or a turn runs.
 *
 * Cost rules: every request is O(1) or O(delta) after the catalog folder was listed once; the only log reads are the
 * Topic's own log on restore and bounded windows of the source conversation.
 */
import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent, AgentHandle } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type { MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId, SessionLogOffset, type Session, type SessionEvent } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-data'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-session-store'
import type {} from '@deepseek-ai/dsh-session-title'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type {
  ArchiveInput, DeleteInput, DeleteResult, DeliverInput, DeliverResult, EvidenceInput, PrepareInput, PrepareResult,
  RenameInput, TopicResult, TopicSummary,
} from '../shared/protocol.ts'
import { fileStem, TopicRows, TopicStore, type TopicRecord } from './catalog.ts'
import { FirstQuote, restoreCatalogFacts, sameTopicDefaults, withTokenUsage } from './catalog-facts.ts'
import { topicAgentOptions, topicAgentSetup, type TopicModel } from './composition.ts'
import {
  chatLocation, evidenceNotice, messageText, project, quotesOf, resolveChatEvidence, type ChatEvidence, type SourceLog,
} from './evidence.ts'
import type { EvidenceClaim, TopicDecoration, TopicFeature, TopicHost, TopicLease } from './feature.ts'
import { TopicResidency } from './residency.ts'
import { parseTopicModel, topicsRoot, type Config } from './settings.ts'
import { createTopicData, openTopicData, type TopicSessionData } from './topic-session-data.ts'
import { excerptTitle } from './topic-title.ts'
import { READ_SOURCE_TOOL, readSourceTool, type OpenedSource } from './tools/read-source.ts'

/** Error of a request naming a Topic that does not exist (or no longer exists). */
export class TopicNotFoundError extends Error {
  override readonly name = 'TopicNotFoundError'
}

/** Only a failure before the durable marker permits ordinary access again. */
export class TopicDeletionError extends Error {
  readonly state: 'intact' | 'pending'

  constructor(state: 'intact' | 'pending', cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.state = state
  }
}

/** Live state of a Topic row; never stored. */
interface LiveState {
  running: boolean
  attention: boolean
  modelSelectionRequired: boolean
}

/** Chat evidence prepared for a draft, matched again when the user sends the quote. */
interface PendingEvidence {
  readonly evidenceId: string
  readonly topicId: string
  /** The quote as prepared. */
  readonly text: string
  /** Projection of the quote, for matching the sent quote. */
  readonly key: string
  readonly evidence: ChatEvidence | undefined
}

/** Most prepared chat quotes remembered per Topic. */
const PENDING_PER_TOPIC = 32
/** Bound the number of warm quote buckets; evicted drafts still resolve by bounded source search on submission. */
const PENDING_TOPICS = 16

/** The Topic runtime of one Host instance. */
export class TopicRuntime implements TopicHost {
  readonly root: string
  /** Rows and `topics` streams. */
  readonly rows = new TopicRows()
  readonly #ctx: Context
  readonly #config: Config
  readonly #store: TopicStore
  readonly #records = new Map<string, TopicRecord>()
  readonly #firstQuote = new Map<string, FirstQuote>()
  readonly #live = new Map<string, LiveState>()
  readonly #decorations = new Map<string, TopicDecoration>()
  readonly #features = new Set<TopicFeature>()
  readonly #pending = new Map<string, Map<string, PendingEvidence>>()
  /** Topics whose agent is starting or resident, for the log folds. */
  readonly #resident = new Set<string>()
  readonly #deleting = new Set<string>()
  /** Once marked, a record is available only to a deletion retry, never to ordinary Topic operations. */
  readonly #pendingDeletion = new Map<string, TopicRecord>()
  /** Sandbox chosen at creation, applied by the first restore of a new Topic. */
  readonly #sandboxes = new Map<string, 'read-only' | 'workspace-write' | 'danger-full-access'>()
  readonly #residency: TopicResidency<AgentHandle>
  #loading: Promise<void> | undefined

  /**
   * @param ctx - the Remote service context inside Citer's persistence domain.
   * @param config - row configuration.
   */
  constructor(ctx: Context, config: Config) {
    this.#ctx = ctx
    this.#config = config
    this.root = config.root
    this.#store = new TopicStore(config.root)
    this.#residency = new TopicResidency<AgentHandle>({
      start: (topicId, signal) => this.#restore(topicId, signal),
      stop: (topicId, handle) => this.#dispose(topicId, handle),
      running: handle => handle.agent.status === 'running',
      schedule: (callback, delayMs) => {
        const timer = setTimeout(callback, delayMs)
        timer.unref()
        return () => { clearTimeout(timer) }
      },
      stopFailed: (topicId, error) => { ctx.logger.warn('disposing Topic %s failed: %s', topicId, error) },
    }, () => config.residencyGraceMs.get())
    ctx.on('session/event', (session, event) => { this.#appended(session, event) })
  }

  /** Load the catalog folder once; every request waits for it. */
  ready(): Promise<void> {
    return this.#loading ??= this.#load()
  }

  /**
   * Whether a Session id is a known Topic. Synchronous, for exclusion predicates.
   * @param sessionId - any Session id.
   * @returns `true` for Topics, including resident ones being deleted.
   */
  isTopic(sessionId: string): boolean {
    return this.#records.has(sessionId) || this.#resident.has(sessionId) || this.#pendingDeletion.has(sessionId)
  }

  /**
   * Add a feature to every Topic agent set up from now on.
   * @param feature - the contribution.
   * @returns its disposer.
   */
  register(feature: TopicFeature): () => void {
    this.#features.add(feature)
    return () => { this.#features.delete(feature) }
  }

  /** Dispose every resident Topic. */
  close(): Promise<void> {
    return this.#residency.close()
  }

  // ---- TopicHost ----

  assetsDir(topicId: string): string {
    return join(this.root, 'assets', fileStem(topicId))
  }

  topic(topicId: string): TopicSummary | undefined {
    return this.#pendingDeletion.has(topicId) ? undefined : this.rows.get(topicId)
  }

  async lease(topicId: string, signal: AbortSignal): Promise<TopicLease> {
    const lease = await this.acquire(topicId, signal)
    return { agent: lease.handle.agent, release: lease.release }
  }

  resident(topicId: string): Agent | undefined {
    return this.#residency.get(topicId)?.agent
  }

  decorate(topicId: string, decoration: TopicDecoration): void {
    const record = this.#records.get(topicId)
    if (record === undefined || this.#deleting.has(topicId)) return
    const next: Record<string, unknown> = { ...this.#decorations.get(topicId) }
    for (const [key, value] of Object.entries(decoration)) {
      if (value === undefined) delete next[key]
      else next[key] = value
    }
    this.#decorations.set(topicId, next as TopicDecoration)
    if ('lecture' in decoration && (record.lecture?.beats !== decoration.lecture?.beats || record.lecture?.scenes !== decoration.lecture?.scenes)) {
      this.#background(this.#write({ ...record, lecture: decoration.lecture }), topicId)
      return
    }
    this.#publish(topicId)
  }

  async importTopic(record: TopicRecord): Promise<void> {
    await this.ready()
    if (this.isTopic(record.topicId) || this.#deleting.has(record.topicId)) throw new Error(`Topic "${record.topicId}" already exists`)
    if (await this.#store.receipt(record.topicId) !== undefined) throw new Error(`Topic "${record.topicId}" was deleted and is not imported again`)
    if (this.isTopic(record.sourceId)) throw new Error('A Topic cannot be the source of another Topic')
    await this.#store.write(record)
    this.#records.set(record.topicId, record)
    this.#publish(record.topicId)
  }

  // ---- Remote operations ----

  /**
   * Hold a Topic resident for an `attach` stream.
   * @param topicId - the Topic.
   * @param signal - lease lifetime.
   * @returns the residency lease.
   */
  async acquire(topicId: string, signal: AbortSignal): ReturnType<TopicResidency<AgentHandle>['acquire']> {
    await this.ready()
    this.#require(topicId)
    return this.#residency.acquire(topicId, signal)
  }

  /**
   * Find or create the Topic a draft goes to, and prepare its quote. Never calls a model (product rule 1).
   * @param input - source, target, evidence and title.
   * @param peer - the calling peer, for evidence handles bound to it.
   * @param signal - cancellation.
   * @returns the Topic and the draft.
   */
  async prepare(input: PrepareInput, peer: PeerScope | undefined, signal: AbortSignal): Promise<PrepareResult> {
    await this.ready()
    if (this.isTopic(input.sourceId)) throw new Error('A Topic cannot be the source of another Topic')
    let topicId: string | undefined
    if (typeof input.target === 'object') {
      const record = this.#require(input.target.topicId)
      if (record.sourceId !== input.sourceId) throw new Error(`Topic "${record.topicId}" belongs to another source`)
      topicId = record.topicId
    } else if (input.target === 'active') {
      topicId = this.rows.active(input.sourceId)
    } else if (input.blankCandidate && input.evidence === undefined && input.title === undefined) {
      const source = await this.#source(input.sourceId, signal)
      const model = parseTopicModel(this.#config.topicModel.get()) ?? source.model ?? this.#hostModel()
      const candidate = this.#records.get(input.blankCandidate)
      const agent = this.resident(input.blankCandidate)
      if (candidate && agent && agent.status !== 'running' && !this.#deleting.has(candidate.topicId)
        && candidate.sourceId === input.sourceId && candidate.sourceCwd === source.cwd && candidate.archivedAt === null
        && !candidate.migratedFrom && !candidate.document && !candidate.lecture && !candidate.quote && candidate.turns === 0
        && candidate.title.source === 'excerpt' && !candidate.title.text.trim() && !this.rows.get(candidate.topicId)?.attention
        && sameTopicDefaults(model, source.sandbox, agent.model.current(), this.#sandboxMode(agent.session))) topicId = candidate.topicId
    }
    const created = topicId === undefined
    const id = topicId ?? `session-${randomUUID()}`
    const evidence = input.evidence === undefined ? undefined : await this.#prepareEvidence(id, input.sourceId, input.evidence, peer, signal)
    if (created) {
      const title = input.title ?? (evidence === undefined ? '' : excerptTitle(evidence.draft.quote))
      await this.#create(id, input.sourceId, title, signal)
    } else if (evidence !== undefined) await this.#touch(id)
    else if (this.rows.active(input.sourceId) !== id) {
      const record = this.#require(id)
      if (record.archivedAt === null) await this.#write({ ...record, usedAt: this.#nextUse(input.sourceId) })
    }
    return {
      topicId: id,
      created,
      ...evidence === undefined ? {} : { evidenceId: evidence.evidenceId, draft: evidence.draft },
    }
  }

  /**
   * Run a preset with direct-send delivery in a Topic, through the same agent prompt path as the composer. The send
   * is never retried (product rule 2). The quote is `text`, or the chat quote `prepare` returned for `evidenceId`.
   * @param input - Topic, preset and quote.
   * @param signal - cancellation before the send.
   * @returns the request id, or why it was refused.
   */
  async deliver(input: DeliverInput, signal: AbortSignal): Promise<DeliverResult> {
    await this.ready()
    this.#require(input.topicId)
    // Only a preset the user set to direct send may call the model (product rule 1).
    const preset = (this.#config.presets.get() ?? []).find(candidate => candidate.id === input.preset)
    if (preset?.delivery !== 'send') return { accepted: false, reason: 'unknown-preset' }
    const pending = input.evidenceId === undefined ? undefined : this.#pending.get(input.topicId)?.get(input.evidenceId)
    const quote = input.text ?? (pending?.topicId === input.topicId ? pending.text : undefined)
    const text = [quote === undefined ? '' : quote.replace(/\r\n?/gu, '\n').split('\n').map(line => `> ${line}`).join('\n'), preset.prompt]
      .filter(part => part.trim() !== '').join('\n\n')
    if (text === '') return { accepted: false, reason: 'unknown-preset' }
    const lease = await this.#residency.acquire(input.topicId, signal)
    try {
      const agent = lease.handle.agent
      if (agent.status === 'running') return { accepted: false, reason: 'running' }
      const current = agent.model.current()
      if (current === undefined || !await this.#modelAvailable(current)) return { accepted: false, reason: 'unavailable' }
      signal.throwIfAborted()
      const requestId = randomUUID()
      agent.followup({
        id: randomUUID() as MessageId,
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'user', rpcId: requestId } as UserMessage['source'],
      })
      return { accepted: true, requestId }
    } finally {
      lease.release()
    }
  }

  /**
   * Rename a Topic; the title is pinned from then on (product rule 11).
   * @param input - Topic and title.
   * @returns the updated row.
   */
  async rename(input: RenameInput): Promise<TopicResult> {
    await this.ready()
    const record = this.#require(input.topicId)
    const title = input.title.trim()
    await this.#write({ ...record, title: { text: title, source: 'user' } })
    const agent = this.resident(input.topicId)
    if (agent !== undefined) this.#pinTitle(agent.session, title)
    return { topic: this.#row(input.topicId) }
  }

  /**
   * Archive or restore a Topic (product rule 12: archiving is undoable).
   * @param input - Topic and state.
   * @returns the updated row.
   */
  async archive(input: ArchiveInput): Promise<TopicResult> {
    await this.ready()
    const record = this.#require(input.topicId)
    await this.#write({ ...record, archivedAt: input.archived ? Date.now() : null })
    return { topic: this.#row(input.topicId) }
  }

  /**
   * Delete a Topic: dispose its agent, remove its log, assets and record, and keep an identity-only receipt. Only
   * Citer's files of this Topic are touched (product rule 12).
   * @param input - Topic and its repeated id.
   * @returns confirmation; deleting a deleted Topic again also confirms.
   */
  async delete(input: DeleteInput): Promise<DeleteResult> {
    if (input.confirm !== input.topicId) throw new Error('delete requires confirm to repeat the exact Topic id')
    await this.ready()
    const record = this.#records.get(input.topicId) ?? this.#pendingDeletion.get(input.topicId)
    if (record === undefined) {
      if (await this.#store.receipt(input.topicId) !== undefined) return { deleted: true }
      throw new TopicNotFoundError(`Topic "${input.topicId}" does not exist`)
    }
    if (this.#deleting.has(input.topicId)) throw new Error(`Topic "${input.topicId}" is already being deleted`)
    this.#deleting.add(input.topicId)
    try {
      if (!this.#pendingDeletion.has(input.topicId)) await this.#store.markDeleting(record)
      this.#pendingDeletion.set(input.topicId, record)
      this.rows.remove(input.topicId)
      try {
        await this.#residency.evict(input.topicId)
      } finally {
        this.#forget(input.topicId)
      }
      await this.#purge(record)
      this.#pendingDeletion.delete(input.topicId)
      return { deleted: true }
    } catch (error: unknown) {
      const marked = this.#pendingDeletion.has(input.topicId)
      if (marked) this.#publishDeletion(record)
      this.#ctx.logger.warn('could not delete Topic %s: %s', input.topicId, error)
      throw new TopicDeletionError(marked ? 'pending' : 'intact', error)
    } finally {
      this.#deleting.delete(input.topicId)
    }
  }

  // ---- internals ----

  async #load(): Promise<void> {
    const loaded = await this.#store.load()
    for (const quarantined of loaded.quarantined) this.#ctx.logger.warn('quarantined unreadable Topic record %s: %s', quarantined.file, quarantined.reason)
    for (const file of loaded.newer) this.#ctx.logger.warn('skipped Topic record %s written by a newer Citer', file)
    for (const record of loaded.records) {
      this.#records.set(record.topicId, record)
      this.#publish(record.topicId)
    }
    for (const record of loaded.deleting) {
      try {
        await this.#purge(record)
      } catch (error: unknown) {
        this.#publishDeletion(record)
        this.#ctx.logger.warn('could not finish deleting Topic %s: %s', record.topicId, error)
      }
    }
  }

  /** A retry row remains discoverable without reviving the record or exposing partially deleted content. */
  #publishDeletion(record: TopicRecord): void {
    this.#pendingDeletion.set(record.topicId, record)
    this.rows.upsert({
      topicId: record.topicId, sourceId: record.sourceId, title: record.title.text, titleSource: record.title.source,
      archived: record.archivedAt !== null, createdAt: record.createdAt, updatedAt: record.updatedAt,
      running: false, attention: false, deletionPending: true,
    })
  }

  #require(topicId: string): TopicRecord {
    const record = this.#records.get(topicId)
    if (record === undefined || this.#deleting.has(topicId)) throw new TopicNotFoundError(`Topic "${topicId}" does not exist`)
    return record
  }

  #row(topicId: string): TopicSummary {
    const row = this.rows.get(topicId)
    if (row === undefined) throw new TopicNotFoundError(`Topic "${topicId}" does not exist`)
    return row
  }

  /** Build the row of a Topic from its record, live state and decorations, and publish it. */
  #publish(topicId: string): void {
    const record = this.#records.get(topicId)
    if (record === undefined || this.#deleting.has(topicId)) return
    const live = this.#live.get(topicId)
    const decoration = this.#decorations.get(topicId) ?? {}
    this.rows.upsert({
      topicId,
      sourceId: record.sourceId,
      title: record.title.text,
      titleSource: record.title.source,
      archived: record.archivedAt !== null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      ...record.usedAt === undefined ? {} : { usedAt: record.usedAt },
      ...record.turns === undefined ? {} : { turns: record.turns },
      ...record.tokens === undefined ? {} : { tokens: record.tokens },
      ...record.quote === undefined ? {} : { quote: record.quote },
      ...record.lecture === undefined ? {} : { lecture: record.lecture },
      running: live?.running ?? false,
      attention: live?.attention ?? false,
      ...live?.modelSelectionRequired === true ? { modelSelectionRequired: true } : {},
      ...record.document?.title === undefined ? {} : { document: { documentId: record.document.documentId, title: record.document.title } },
      ...decoration,
    })
  }

  #setLive(topicId: string, patch: Partial<LiveState>): void {
    const live = this.#live.get(topicId) ?? { running: false, attention: false, modelSelectionRequired: false }
    const next = { ...live, ...patch }
    if (next.running === live.running && next.attention === live.attention && next.modelSelectionRequired === live.modelSelectionRequired && this.#live.has(topicId)) return
    this.#live.set(topicId, next)
    this.#publish(topicId)
  }

  async #write(record: TopicRecord): Promise<void> {
    const previous = this.#require(record.topicId)
    // Reserve the next snapshot before yielding. A title, lecture and turn end can arrive in the same tick;
    // the store serializes writes but each later writer must also see the preceding fields.
    this.#records.set(record.topicId, record)
    try {
      await this.#store.write(record)
    } catch (error: unknown) {
      if (this.#records.get(record.topicId) === record) this.#records.set(record.topicId, previous)
      throw error
    }
    this.#publish(record.topicId)
  }

  /** Keep two explicit uses in the same clock tick ordered without touching the completion timestamp. */
  #nextUse(sourceId: string): number {
    const active = this.rows.active(sourceId)
    const previous = active === undefined ? undefined : this.#records.get(active)
    return Math.max(Date.now(), (previous?.usedAt ?? previous?.updatedAt ?? 0) + 1)
  }

  /** Mark a Topic as just used, which makes it the active Topic of its source (product rule 7). */
  async #touch(topicId: string, quote?: TopicRecord['quote']): Promise<void> {
    const record = this.#records.get(topicId)
    if (record === undefined) return
    await this.#write({ ...record, ...quote === undefined ? {} : { quote }, usedAt: this.#nextUse(record.sourceId), updatedAt: Math.max(Date.now(), record.updatedAt + 1) })
  }

  #forget(topicId: string): void {
    this.#records.delete(topicId)
    this.#live.delete(topicId)
    this.#decorations.delete(topicId)
    this.#pending.delete(topicId)
  }

  /** Create the Topic's record; its first lease creates the log and starts the agent. */
  async #create(topicId: string, sourceId: string, title: string, signal: AbortSignal): Promise<void> {
    const source = await this.#source(sourceId, signal)
    const model: TopicModel | undefined = parseTopicModel(this.#config.topicModel.get()) ?? source.model ?? this.#hostModel()
    const available = model !== undefined && await this.#modelAvailable(model)
    signal.throwIfAborted()
    const now = Date.now()
    const record: TopicRecord = {
      version: 1, topicId, sourceId, sourceCwd: source.cwd, createdAt: now, updatedAt: now, archivedAt: null,
      title: { text: title, source: 'excerpt' }, turns: 0, usedAt: this.#nextUse(sourceId),
      ...model === undefined ? {} : { model: { provider: model.provider, model: model.model, ...model.reasoningEffort === undefined ? {} : { reasoningEffort: model.reasoningEffort } } },
    }
    await this.#store.write(record)
    this.#records.set(topicId, record)
    this.#live.set(topicId, { running: false, attention: false, modelSelectionRequired: !available })
    this.#sandboxes.set(topicId, source.sandbox)
    this.#publish(topicId)
  }

  /** Working directory, current model and sandbox of a source conversation. */
  async #source(sourceId: string, signal: AbortSignal): Promise<{ cwd: string; model: TopicModel | undefined; sandbox: 'read-only' | 'workspace-write' | 'danger-full-access' }> {
    const id = SessionId(sourceId)
    const live = this.#ctx.sessions.get(id)
    let cwd = live?.header.cwd
    if (cwd === undefined) {
      using observation = await this.#ctx.sessionQuery.observeSession(id, { signal, projectionMode: 'none' })
      cwd = observation.header.cwd
    }
    if (cwd === undefined || cwd === '') throw new Error(`Source conversation "${sourceId}" has no working directory`)
    const selection = this.#ctx.agents.get(id)?.model.current() ?? live?.requestHeader()?.config
    const model = selection?.provider !== undefined && selection.model !== undefined
      ? { provider: selection.provider, model: selection.model, reasoningEffort: selection.reasoningEffort === undefined ? undefined : String(selection.reasoningEffort) }
      : undefined
    let sandbox: 'read-only' | 'workspace-write' | 'danger-full-access' = 'read-only'
    if (this.#config.topicPermission.get() === 'inherit' && live !== undefined) sandbox = this.#sandboxMode(live) ?? 'read-only'
    return { cwd, model, sandbox }
  }

  /** Effective sandbox mode of a live Session, from the host sandbox policy when it is mounted. */
  #sandboxMode(session: Session): 'read-only' | 'workspace-write' | 'danger-full-access' | undefined {
    const policy = this.#ctx.get('sandboxPolicy') as { resolve(request: { session: Session }): { mode: 'read-only' | 'workspace-write' | 'danger-full-access' } } | undefined
    try {
      return policy?.resolve({ session }).mode
    } catch (_unresolved: unknown) {
      // A Session the policy cannot resolve counts as read-only.
      return undefined
    }
  }

  /** Whether a Topic may be offered file-changing tools now: only after the user left read-only. */
  #writable(session: Session): boolean {
    const mode = this.#sandboxMode(session)
    return mode !== undefined && mode !== 'read-only'
  }

  #hostModel(): TopicModel | undefined {
    const selection = this.#ctx.agentDefaultModel.currentSelection()
    return selection.provider === undefined || selection.model === undefined ? undefined : {
      provider: selection.provider,
      model: selection.model,
      reasoningEffort: selection.reasoningEffort === undefined ? undefined : String(selection.reasoningEffort),
    }
  }

  async #modelAvailable(model: { readonly provider: string; readonly model: string }): Promise<boolean> {
    try {
      return await this.#ctx.llm.isModelInCatalog(model.provider, model.model)
    } catch (_catalogFailed: unknown) {
      // An unreadable catalog counts as unavailable: the user is asked to choose instead of a failed send.
      return false
    }
  }

  /** Start a Topic's agent: create the log of a Topic no agent has run yet, else restore it from Citer's root. */
  async #restore(topicId: string, signal: AbortSignal): Promise<AgentHandle> {
    const record = this.#require(topicId)
    const id = SessionId(topicId)
    const persistence = this.#ctx.sessionPersistence
    let data: TopicSessionData
    let events: readonly SessionEvent[] = []
    // The backend stores nothing until the first event, so a Topic `prepare` created has no log yet.
    if (await persistence.stat(id, { signal }) === undefined) {
      data = await createTopicData(persistence, this.#ctx.sessionData, id, { cwd: record.sourceCwd, parentSession: SessionId(record.sourceId), origin: 'side' })
    } else {
      ({ data, events } = await openTopicData(persistence, this.#ctx.sessionData, id, signal))
    }
    const fresh = events.length === 0
    const features = [...this.#features]
    this.#resident.add(topicId)
    try {
      if (record.quote === undefined) this.#firstQuote.set(topicId, new FirstQuote())
      for (const feature of features) feature.fold?.restored(topicId, events)
      // A Topic without events starts as a new Session.
      const handle = await this.#ctx.agents.createFromData(data, {
        mode: fresh ? 'create' : 'restore',
        agentOptions: topicAgentOptions(this.#ctx, record.model),
        signal,
        setup: topicAgentSetup({
          topicId,
          sourceId: record.sourceId,
          sourceCwd: record.sourceCwd,
          fresh,
          sandbox: this.#sandboxes.get(topicId) ?? 'read-only',
          model: record.model,
          citerTools: [READ_SOURCE_TOOL],
          writable: agent => this.#writable(agent.session),
          core: (agentCtx, agent) => { this.#core(agentCtx, agent, record) },
          features,
          statusChanged: (agent) => {
            this.#setLive(topicId, { running: agent.status === 'running' })
            this.#residency.statusChanged(topicId)
          },
        }),
      })
      this.#sandboxes.delete(topicId)
      const currentRecord = this.#records.get(topicId)
      if (currentRecord !== undefined && !this.#deleting.has(topicId)) {
        const facts = restoreCatalogFacts(currentRecord, events, this.#ctx.agents.turnBoundaryOf(handle.agent.session))
        const restored = this.#withUsage(facts, handle.agent.session, currentRecord.turns === facts.turns)
        if (restored.quote !== undefined) this.#firstQuote.delete(topicId)
        if (restored !== currentRecord) this.#background(this.#write(restored), topicId)
      }
      const current = handle.agent.model.current()
      this.#setLive(topicId, { running: handle.agent.status === 'running', modelSelectionRequired: current === undefined || !await this.#modelAvailable(current) })
      return handle
    } catch (error: unknown) {
      this.#resident.delete(topicId)
      this.#firstQuote.delete(topicId)
      for (const feature of features) feature.fold?.released?.(topicId)
      await data.close().catch((_closeFailed: unknown) => {
        // The restore failure stays primary when releasing the write handle fails too.
      })
      throw error
    }
  }

  async #dispose(topicId: string, handle: AgentHandle): Promise<void> {
    try {
      await handle.dispose()
    } finally {
      this.#resident.delete(topicId)
      this.#firstQuote.delete(topicId)
      for (const feature of this.#features) feature.fold?.released?.(topicId)
      this.#setLive(topicId, { running: false })
    }
  }

  /** Citer's own registrations on a Topic agent: the source tool, quote evidence and a pinned title. */
  #core(agentCtx: Context, agent: Agent, record: TopicRecord): void {
    agentCtx.tools.register(readSourceTool(signal => this.#openSource(record.sourceId, signal)))
    agentCtx.on('agent/pre-step', async ({ signal }, next) => {
      const decision = await next()
      if (decision.kind === 'reject' || signal.aborted) return decision
      const notices: UserMessage[] = []
      for (const message of decision.messages) {
        if (message.source.kind !== 'user') continue
        const quotes = quotesOf(messageText(message.content))
        if (quotes.length === 0) continue
        const claims = await this.#claim(record, message, quotes, signal)
        notices.push(evidenceNotice(message.id, quotes, claims))
      }
      if (notices.length === 0) return decision
      // Notices follow the user input and precede context snapshots, like the host's model-switch notice.
      const admitted = decision.messages
      const snapshot = admitted.findIndex(message => 'form' in message.source && message.source.form === 'snapshot')
      const at = snapshot === -1 ? admitted.length : snapshot
      return { ...decision, messages: [...admitted.slice(0, at), ...notices, ...admitted.slice(at)] }
    })
    const current = this.#records.get(record.topicId)
    if (current?.title.source === 'user' && this.#ctx.sessionTitle.get(agent.session)?.title !== current.title.text) this.#pinTitle(agent.session, current.title.text)
  }

  #pinTitle(session: Session, title: string): void {
    try {
      this.#ctx.sessionTitle.rename(session, title)
    } catch (error: unknown) {
      this.#ctx.logger.warn('could not pin the title of Topic %s: %s', session.id, error)
    }
  }

  /** Locate the quotes of one user message: prepared drafts, feature providers, then a bounded source search. */
  async #claim(record: TopicRecord, message: UserMessage, quotes: readonly string[], signal: AbortSignal): Promise<EvidenceClaim[]> {
    const claims: EvidenceClaim[] = []
    const claimed = new Set<number>()
    const add = (claim: EvidenceClaim): void => {
      if (claimed.has(claim.quote) || claim.quote < 0 || claim.quote >= quotes.length) return
      claimed.add(claim.quote)
      claims.push(claim)
    }
    quotes.forEach((quote, index) => {
      const key = project(quote).text
      for (const pending of this.#pending.get(record.topicId)?.values() ?? []) {
        if (pending.key === key && pending.evidence !== undefined) {
          add({ quote: index, record: pending.evidence, location: chatLocation(pending.evidence) })
          return
        }
      }
    })
    for (const feature of this.#features) {
      if (feature.evidence === undefined || claimed.size === quotes.length) continue
      try {
        for (const claim of await feature.evidence.claim({ topicId: record.topicId, sourceId: record.sourceId, message, quotes, claimed, signal })) add(claim)
      } catch (error: unknown) {
        if (signal.aborted) throw error
        this.#ctx.logger.warn('feature %s could not locate quotes in Topic %s: %s', feature.name, record.topicId, error)
      }
    }
    const rest = quotes.flatMap((_quote, index) => (claimed.has(index) ? [] : [index]))
    if (rest.length > 0) {
      const opened = await this.#openSource(record.sourceId, signal)
      try {
        for (const index of rest) {
          const evidence = await resolveChatEvidence(opened.log, quotes[index] as string, undefined, signal)
          if (evidence !== undefined) add({ quote: index, record: evidence, location: chatLocation(evidence) })
        }
      } catch (error: unknown) {
        if (signal.aborted) throw error
        this.#ctx.logger.warn('could not search the source of Topic %s: %s', record.topicId, error)
      } finally {
        opened.release()
      }
    }
    return claims.sort((a, b) => a.quote - b.quote)
  }

  /** Resolve wire evidence for a draft. */
  async #prepareEvidence(
    topicId: string,
    sourceId: string,
    evidence: EvidenceInput,
    peer: PeerScope | undefined,
    signal: AbortSignal,
  ): Promise<{ evidenceId: string; draft: { quote: string; summary?: string } }> {
    if (evidence.kind === 'chat') {
      const opened = await this.#openSource(sourceId, signal)
      let located: ChatEvidence | undefined
      try {
        located = await resolveChatEvidence(opened.log, evidence.text, evidence.messageId, signal)
      } finally {
        opened.release()
      }
      const evidenceId = randomUUID()
      this.#remember({ evidenceId, topicId, text: evidence.text, key: project(evidence.text).text, evidence: located })
      return { evidenceId, draft: { quote: evidence.text } }
    }
    for (const feature of this.#features) {
      if (feature.evidence?.kind !== evidence.kind) continue
      const prepared = await feature.evidence.prepare({ topicId, sourceId, input: evidence, peer, signal })
      return { evidenceId: prepared.evidenceId, draft: { quote: prepared.quote, ...prepared.summary === undefined ? {} : { summary: prepared.summary } } }
    }
    throw new Error(`No Citer feature prepares ${evidence.kind} evidence`)
  }

  #remember(pending: PendingEvidence): void {
    const bucket = this.#pending.get(pending.topicId) ?? new Map<string, PendingEvidence>()
    bucket.set(pending.evidenceId, pending)
    if (bucket.size > PENDING_PER_TOPIC) bucket.delete(bucket.keys().next().value!)
    this.#pending.delete(pending.topicId)
    this.#pending.set(pending.topicId, bucket)
    if (this.#pending.size > PENDING_TOPICS) this.#pending.delete(this.#pending.keys().next().value!)
  }

  /** Open a source conversation for bounded reads: the live Session, else a host observation of the stored log. */
  async #openSource(sourceId: string, signal: AbortSignal): Promise<OpenedSource> {
    const id = SessionId(sourceId)
    const live = this.#ctx.sessions.get(id)
    if (live !== undefined) {
      return { log: sessionLog(live), release: () => undefined }
    }
    const observation = await this.#ctx.sessionQuery.observeSession(id, { signal, projectionMode: 'none' })
    const data = observation.data
    const log: SourceLog = {
      length: data.seq,
      read: (from, to) => data.readEvents(SessionLogOffset(from), SessionLogOffset(to)),
    }
    return { log, release: () => { observation[Symbol.dispose]() } }
  }

  /** `tokenUsage` is an optional plugin's projection, not a static dependency of this bundle. */
  #withUsage(record: TopicRecord, session: Session, unchangedTurns = false): TopicRecord {
    const projections = this.#ctx.sessionProjections
    const keys = ['tokenUsage'] as unknown as Parameters<typeof projections.getProjections>[1]
    return withTokenUsage(record, projections.getProjections(session, keys), unchangedTurns)
  }

  /** Fold one appended event of a resident Topic into its row and the features. */
  #appended(session: Session, event: SessionEvent): void {
    const topicId = session.id as string
    if (!this.#resident.has(topicId)) return
    for (const feature of this.#features) {
      try {
        feature.fold?.appended(topicId, event)
      } catch (error: unknown) {
        this.#ctx.logger.warn('feature %s failed to fold an event of Topic %s: %s', feature.name, topicId, error)
      }
    }
    const record = this.#records.get(topicId)
    if (record === undefined) return
    switch (event.type) {
      case 'session/title': {
        const kind = event.data.source.kind
        if (record.title.source === 'user' || kind === 'fallback' || event.data.title === record.title.text) return
        this.#background(this.#write({ ...record, title: { text: event.data.title, source: kind === 'user' ? 'user' : 'provider' } }), topicId)
        return
      }
      case 'user/message': {
        const quote = this.#firstQuote.get(topicId)?.append(event)
        if (event.data.source.kind === 'user') this.#background(this.#touch(topicId, quote), topicId)
        else if (quote !== undefined) {
          this.#firstQuote.delete(topicId)
          this.#background(this.#write({ ...record, quote }), topicId)
        }
        return
      }
      case 'turn/start':
        this.#setLive(topicId, { attention: false })
        return
      case 'turn/end': {
        const reason = event.data.reason.kind
        this.#background(this.#write({ ...this.#withUsage(record, session), turns: event.data.turn, usedAt: record.usedAt ?? record.updatedAt,
          updatedAt: Math.max(Date.now(), record.updatedAt) }), topicId)
        this.#setLive(topicId, { attention: reason !== 'completed' && reason !== 'aborted' })
        return
      }
      case 'model/selection':
        this.#background(this.#modelAvailable(event.data).then((available) => {
          this.#setLive(topicId, { modelSelectionRequired: !available })
        }), topicId)
        return
      default:
    }
  }

  #background(work: Promise<void>, topicId: string): void {
    work.catch((error: unknown) => { this.#ctx.logger.warn('updating Topic %s failed: %s', topicId, error) })
  }

  /** Remove a Topic's log directory, its assets, then its record and marker, leaving the receipt. */
  async #purge(record: TopicRecord): Promise<void> {
    // Both explicit deletion and startup recovery come here after eviction. Hooks are idempotent: on failure
    // leave the durable marker intact for retry and never sign a receipt while a feature still owns data.
    for (const feature of this.#features) await feature.deleting?.(record.topicId)
    await this.#removeLog(record.topicId)
    await rm(this.assetsDir(record.topicId), { recursive: true, force: true })
    await this.#store.finishDeleting(record, Date.now())
  }

  /** Remove the log directory of one Topic, only when the backend places it inside Citer's topics root. */
  async #removeLog(topicId: string): Promise<void> {
    const stat = await this.#ctx.sessionPersistence.stat(SessionId(topicId))
    const location = stat?.location
    if (location === undefined) return
    const dir = dirname(location.path)
    const inside = relative(topicsRoot(this.root), dir)
    if (inside === '' || inside.startsWith('..') || isAbsolute(inside) || inside.split(sep).length !== 2) {
      throw new Error(`refusing to delete ${dir}: not a Topic directory under ${topicsRoot(this.root)}`)
    }
    await rm(dir, { recursive: true, force: true })
  }
}

/**
 * Bounded reads over a live Session.
 * @param session - the live source Session.
 * @returns its log windows; the length is read at each call.
 */
function sessionLog(session: Session): SourceLog {
  return {
    get length() { return session.seq },
    read: (from, to) => session.readEvents(SessionLogOffset(from), SessionLogOffset(to)),
  }
}
