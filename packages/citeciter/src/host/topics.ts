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
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId, SessionLogOffset, type Session, type SessionEvent } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-data'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-session-store'
import type {} from '@deepseek-ai/dsh-session-title'
import { RemoteError, type PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type {
  ArchiveInput, DeleteInput, DeleteResult, DeliverInput, DeliverResult, EvidenceInput, PrepareInput, PrepareResult,
  RenameInput, TopicResult, TopicSummary,
} from '../shared/protocol.ts'
import { fileStem, TopicRows, TopicStore, type TopicRecord } from './catalog.ts'
import type { CodeChanges, CodeChangesInput, CodeFileBody, CodeMaterial, ExplainInput, ExplainResult } from '../shared/code.ts'
import type { PaperRunEntry } from '../shared/paper.ts'
import { documentName } from '../shared/reader.ts'
import { createHighlight } from './code/highlight.ts'
import { logSet, recoverMoves } from './code/log-set.ts'
import { changesForPicker, freeze, turnSet, type ChangeSet } from './code/material.ts'
import { codeNotice, conversation, installCodeNotice, installNotice } from './code/notice.ts'
import { FrozenCode } from './code/source.ts'
import { MaterialStore } from './code/store.ts'
import { briefing } from './workspace/briefing.ts'
import { identity } from './workspace/snapshot.ts'
import { FirstQuote, restoreCatalogFacts, sameTopicDefaults, withLastModel, withTokenUsage } from './catalog-facts.ts'
import { topicAgentOptions, topicAgentSetup, type PermissionPresets, type TopicModel, type TopicPermission } from './composition.ts'
import {
  chatLocation, evidenceNotice, messageText, project, quotesOf, resolveChatEvidence, resolveTopicEvidence, type ChatEvidence, type SourceLog,
  type TopicEvidence,
} from './evidence.ts'
import type { EvidenceClaim, PaperRunRow, TopicDecoration, TopicFeature, TopicHost, TopicLease } from './feature.ts'
import { withNotices } from './notices.ts'
import { TopicResidency } from './residency.ts'
import { parseTopicModel, topicsRoot, type Config } from './settings.ts'
import type { HostSessionData } from './persistence.ts'
import { createTopicData, openTopicData, type TopicForkHost, type TopicSessionData } from './topic-session-data.ts'
import { recoverKinds, recoverRuns, saveKind } from './topic-kind.ts'
import { excerptTitle, messageTitle, poorTitle } from './topic-title.ts'
import { readSourceTool, type OpenedSource } from './tools/read-source.ts'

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
  readonly evidence: ChatEvidence | TopicEvidence | undefined
}

/** Most prepared chat quotes remembered per Topic. */
const PENDING_PER_TOPIC = 32
/** Bound the number of warm quote buckets; evicted drafts still resolve by bounded source search on submission. */
const PENDING_TOPICS = 16
/** A scheduled message opens its turn within this time after the Topic was restored for it. */
const DELIVERY_HOLD_MS = 10_000
const READ_ONLY: TopicPermission = { sandbox: 'read-only' }
/** In place of the briefing, for a Topic made beside no conversation. */
const ALONE = { text: 'This Topic stands alone: the user opened it on Citer\'s own page, beside no conversation, so there is no source conversation to read; documents, files and the web are still at hand.',
  source: { kind: 'citeciter-source' as const, form: 'notice' as const, summary: 'No source conversation' } }

/** The projections of a closed source conversation Citer reads, as DSH's client sees them (0.3.0-rc.4). */
interface RecordedDefaults {
  readonly modelSelection?: { readonly next: { readonly provider: string; readonly model: string; readonly reasoningEffort?: string } | null }
  readonly permissions?: { readonly currentValue: string }
}

/** The parts of optional host services Citer uses (0.3.0-rc.4). */
interface OptionalServices {
  readonly subagents: { capacityOf(agent: Agent): { readonly running: number }; drainDescendants(agents: readonly Agent[]): Promise<void> }
  readonly jobs: { list(session: SessionId): readonly { readonly owner?: string; readonly status: string }[] }
  readonly permissionPresets: PermissionPresets
  /** Where DSH keeps the whole text of a long tool result; Citer only asks whether it is there. */
  readonly spillStore: object
}

declare module '@deepseek-ai/cordis' {
  interface Events {
    /** `@deepseek-ai/dsh-schedule` asks who can activate the Session a due task targets. */
    'schedule/resolve-agent'(sessionId: SessionId, next: () => Promise<Agent>): Promise<Agent>
  }
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** `@deepseek-ai/dsh-schedule`: a due task targets an archived conversation. */
    'schedule/target-archived': { readonly sessionId: SessionId }
  }
}

/** What a code lecture starts with; its material is stored already. */
interface CodeStart {
  readonly title: string
  readonly message: string
  readonly cwd: string
  readonly code: NonNullable<TopicRecord['code']>
}

/** Row configuration and what the host entry adds outside its schema. */
export interface RuntimeConfig extends Config {
  /** The host `sessionData` service of the host root, for branches of a Topic; absent in tests without a host. */
  readonly hostSessionData?: HostSessionData
}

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
  /** Background updates still running, per Topic; closing and deleting wait for them, so no write outlives either. */
  readonly #pendingWork = new Map<string, Set<Promise<void>>>()
  readonly #live = new Map<string, LiveState>()
  readonly #decorations = new Map<string, TopicDecoration>()
  readonly #features = new Set<TopicFeature>()
  readonly #activeFeatures = new Map<string, readonly TopicFeature[]>()
  readonly #code = new Map<string, { files: MaterialStore; source: FrozenCode }>()
  readonly #explaining = new Map<string, Promise<ExplainResult>>()
  /** The last `prepare` of each source: they run one after another, so two quick asks find the Topic the first one made. */
  readonly #preparing = new Map<string, Promise<void>>()
  /** Runs by edition (`documentId\nrevision`), then run id. */
  readonly #runs = new Map<string, Map<string, PaperRunRow>>()
  readonly #runKeys = new Map<string, Set<string>>()
  readonly #topicListeners = new Set<(topicId: string) => void>()
  readonly #pending = new Map<string, Map<string, PendingEvidence>>()
  /** Topics whose agent is starting or resident, for the log folds. */
  readonly #resident = new Set<string>()
  readonly #deleting = new Set<string>()
  /** Once marked, a record is available only to a deletion retry, never to ordinary Topic operations. */
  readonly #pendingDeletion = new Map<string, TopicRecord>()
  /** Permission found at creation, applied by the first restore of a new Topic. */
  readonly #permissions = new Map<string, TopicPermission>()
  readonly #residency: TopicResidency<AgentHandle>
  readonly #forkHost: TopicForkHost
  #loading: Promise<void> | undefined

  /**
   * @param ctx - the Remote service context inside Citer's persistence domain.
   * @param config - row configuration.
   */
  constructor(ctx: Context, config: RuntimeConfig) {
    this.#ctx = ctx
    this.#forkHost = {
      sessionData: () => config.hostSessionData?.(),
      cwdOf: async (id) => {
        const live = ctx.sessions.get(id)
        if (live) return live.header.cwd
        try {
          using observation = await ctx.sessionQuery.observeSession(id, { projectionMode: 'none' })
          return observation.header.cwd
        } catch (sourceGone: unknown) {
          ctx.logger.warn('a branch keeps the Topic\'s folder: its conversation %s is unreadable: %s', id, sourceGone)
          return undefined
        }
      },
      warn: (message) => { ctx.logger.warn(message) },
    }
    this.#config = config
    this.root = config.root
    this.#store = new TopicStore(config.root)
    this.#residency = new TopicResidency<AgentHandle>({
      start: (topicId, signal) => this.#restore(topicId, signal),
      stop: (topicId, handle) => this.#dispose(topicId, handle),
      running: handle => this.#working(handle.agent),
      schedule: (callback, delayMs) => {
        const timer = setTimeout(callback, delayMs)
        timer.unref()
        return () => { clearTimeout(timer) }
      },
      stopFailed: (topicId, error) => { ctx.logger.warn('disposing Topic %s failed: %s', topicId, error) },
    }, () => config.residencyGraceMs.get())
    ctx.on('session/event', (session, event) => { this.#appended(session, event) })
    // DSH does not find a closed Topic in its own store, so a task the user set for one would never arrive.
    ctx.on('schedule/resolve-agent', async (sessionId, next) => {
      await this.ready()
      const record = this.#records.get(sessionId)
      if (!record || this.#deleting.has(sessionId)) return next()
      // What DSH answers for its own archived conversations, so its task list shows the same reason.
      if (record.archivedAt !== null) throw new RemoteError('schedule/target-archived', `Topic ${sessionId} is archived`, { sessionId })
      const lease = await this.#residency.acquire(sessionId, AbortSignal.timeout(60_000))
      setTimeout(lease.release, DELIVERY_HOLD_MS).unref()
      return lease.handle.agent
    })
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

  /** Whether a live Session is a Topic or a subagent working for one; both stay out of uploads. */
  ofTopic(sessionId: string): boolean {
    const seen = new Set<string>()
    for (let id: string | undefined = sessionId; id !== undefined && !seen.has(id);) {
      if (this.isTopic(id)) return true
      seen.add(id)
      const header: Session['header'] | undefined = this.#ctx.sessions.get(SessionId(id))?.header
      id = header?.origin === 'subagent' ? header.parentSession : undefined
    }
    return false
  }

  #optional<K extends keyof OptionalServices>(name: K): OptionalServices[K] | undefined {
    return (this.#ctx as unknown as { get(name: string): OptionalServices[K] | undefined }).get(name)
  }

  /** A turn, a subagent or a background job of the Topic is going on. Closing its tab stops none of them, as in DSH. */
  #working(agent: Agent): boolean {
    if (agent.status === 'running') return true
    try {
      return (this.#optional('subagents')?.capacityOf(agent).running ?? 0) > 0
        || (this.#optional('jobs')?.list(agent.session.id) ?? []).some(job => job.owner === agent.session.id && job.status === 'running')
    } catch (_serviceStopping: unknown) {
      return false
    }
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
  async close(): Promise<void> {
    await Promise.allSettled(this.#explaining.values())
    await this.#residency.close()
    // Disposing agents can append a turn end, whose record write starts only now.
    while (this.#pendingWork.size) await Promise.all([...this.#pendingWork.values()].flatMap(set => [...set]))
  }

  // ---- TopicHost ----

  assetsDir(topicId: string): string {
    return join(this.root, 'assets', fileStem(topicId))
  }

  codeSource(topicId: string): FrozenCode | undefined {
    return this.#code.get(topicId)?.source
  }

  paperRuns(documentId: string, revision: string): readonly PaperRunRow[] {
    return [...this.#runs.get(`${documentId}\n${revision}`)?.values() ?? []].filter(row => !this.#deleting.has(row.topicId))
      .sort((a, b) => a.run.createdAt - b.run.createdAt)
  }

  topicRuns(topicId: string): readonly PaperRunEntry[] {
    const record = this.#deleting.has(topicId) ? undefined : this.#records.get(topicId)
    return record ? runsOf(record) : []
  }

  async addPaperRun(topicId: string, entry: PaperRunEntry): Promise<void> {
    await this.ready()
    const record = this.#require(topicId)
    if (record.code) throw new Error('A code lecture takes no runs')
    if (record.papers?.some(run => run.id === entry.id)) return
    await this.#write({ ...record, papers: [...record.papers ?? [], entry].slice(-1000) })
  }

  async removePaperRun(topicId: string, id: string): Promise<boolean> {
    await this.ready()
    const record = this.#require(topicId)
    if (record.paper && id === topicId) {
      // The kind file would bring the first run of an old paper Topic back at the next start.
      await rm(join(this.assetsDir(topicId), 'kind.json'), { force: true })
      const { paper: _removed, ...rest } = this.#require(topicId)
      await this.#write(rest)
      return true
    }
    if (!record.papers?.some(run => run.id === id)) return false
    await this.#write({ ...record, papers: record.papers.filter(run => run.id !== id) })
    return true
  }

  async sendMessage(topicId: string, message: { readonly id: string; readonly text: string }, signal: AbortSignal): Promise<DeliverResult> {
    await this.ready()
    if (this.#require(topicId).code) return { accepted: false, reason: 'unavailable' }
    return this.#send(topicId, message.text, signal, message.id)
  }

  async createTopic(sourceId: string, title: string, signal: AbortSignal): Promise<string> {
    await this.ready()
    if (this.isTopic(sourceId)) throw new Error('A Topic cannot be the source of another Topic')
    const id = `session-${randomUUID()}`
    await this.#create(id, sourceId, title, signal)
    return id
  }

  noteDocument(topicId: string, document: { readonly documentId: string; readonly revision: string; readonly title: string }): void {
    const record = this.#records.get(topicId)
    if (!record || record.code || this.#deleting.has(topicId)) return
    const old = record.document
    if (old?.documentId === document.documentId && old.revision === document.revision && old.title === document.title) return
    this.#background(this.#write({ ...record, document: { documentId: document.documentId, revision: document.revision, title: document.title.slice(0, 500) } }), topicId)
  }

  documentTopic(sourceId: string, documentId: string, revision: string, standalone = false): { topicId: string; title: string } | undefined {
    const marked = new Set(this.paperRuns(documentId, revision).filter(row => row.sourceId === sourceId).map(row => row.topicId))
    let best: TopicRecord | undefined
    for (const row of this.rows.list(sourceId, false)) {
      const record = this.#records.get(row.topicId)
      if (!record || record.code || row.deletionPending || this.#deleting.has(row.topicId) || !!record.standalone !== standalone) continue
      const touched = marked.has(row.topicId) || (record.document?.documentId === documentId && record.document.revision === revision)
      if (touched && (!best || (record.usedAt ?? record.updatedAt) > (best.usedAt ?? best.updatedAt))) best = record
    }
    return best && { topicId: best.topicId, title: rowTitle(best) }
  }

  openSource(sourceId: string, signal: AbortSignal): Promise<OpenedSource> {
    return this.#openSource(sourceId, signal)
  }

  onTopicChange(listener: (topicId: string) => void): () => void {
    this.#topicListeners.add(listener)
    return () => { this.#topicListeners.delete(listener) }
  }

  /** Keep the edition index equal to the record: drop the Topic's old entries, add its current runs. */
  #indexRuns(record: TopicRecord | undefined, topicId: string): void {
    for (const key of this.#runKeys.get(topicId) ?? []) {
      const rows = this.#runs.get(key)
      for (const [id, row] of rows ?? []) if (row.topicId === topicId) rows!.delete(id)
      if (!rows?.size) this.#runs.delete(key)
    }
    this.#runKeys.delete(topicId)
    if (!record) return
    const keys = new Set<string>()
    for (const run of runsOf(record)) {
      const key = `${run.documentId}\n${run.revision}`
      keys.add(key)
      const map = this.#runs.get(key) ?? new Map<string, PaperRunRow>()
      map.set(run.id, { topicId, sourceId: record.sourceId, run })
      this.#runs.set(key, map)
    }
    if (keys.size) this.#runKeys.set(topicId, keys)
  }

  async codeMaterial(topicId: string): Promise<CodeMaterial | undefined> {
    await this.ready()
    if (!this.#require(topicId).code) return undefined
    return this.codeSource(topicId)?.material ?? (await new MaterialStore(this.assetsDir(topicId)).load()).material
  }

  onCodeMaterial(topicId: string, callback: (material: CodeMaterial) => void): () => void {
    return this.#code.get(topicId)?.files.subscribe(callback) ?? (() => undefined)
  }

  async codeFile(topicId: string, key: string): Promise<CodeFileBody> {
    const material = await this.codeMaterial(topicId)
    if (!material) throw new Error('This Topic has no code material')
    return new MaterialStore(this.assetsDir(topicId)).body(material, key)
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

  async #changes(input: CodeChangesInput, signal: AbortSignal): Promise<ChangeSet | undefined> {
    await this.ready()
    signal.throwIfAborted()
    if (this.isTopic(input.sourceId)) throw new Error('A Topic is not a source conversation')
    const id = SessionId(input.sourceId)
    const source = this.#ctx.sessions.get(id)
    if (!source || source.header.origin === 'side' || source.header.origin === 'subagent' || this.#ctx.get('workingDirectory')?.host(source)) return
    if (input.origin.kind !== 'turn') return
    const live = turnSet(this.#ctx.get('workspaceChanges'), id, input.origin.seq)
    if (live && !live.files.some(file => !file.omitted && !file.added && !file.deleted)) return live
    const root = live?.root ?? this.#ctx.get('workingDirectory')?.get(source) ?? source.header.cwd
    if (!root) return
    const opened = await this.#openSource(input.sourceId, signal)
    try {
      const rebuilt = await logSet(opened.log, { seq: input.origin.seq }, root, signal)
      return live ? recoverMoves(live, rebuilt) : rebuilt
    } finally { opened.release() }
  }

  async codeChanges(input: CodeChangesInput, signal: AbortSignal): Promise<CodeChanges> {
    const result = await changesForPicker(await this.#changes(input, signal), signal)
    if (result.state === 'gone') return result
    const model = await this.topicModel(input.sourceId, signal)
    return model ? { ...result, model } : result
  }

  async topicModel(sourceId: string, signal: AbortSignal): Promise<{ provider: string; model: string } | undefined> {
    const model = this.#modelFor((await this.#source(sourceId, signal)).model)
    return model ? { provider: model.provider, model: model.model } : undefined
  }

  async currentModel(topicId: string, signal: AbortSignal): Promise<{ provider: string; model: string } | undefined> {
    const current = this.resident(topicId)?.model.current()
    if (current?.provider !== undefined && current.model !== undefined) return { provider: current.provider, model: current.model }
    const record = this.#records.get(topicId)
    const known = record?.lastModel ?? record?.model
    if (known) return { provider: known.provider, model: known.model }
    return record ? this.topicModel(record.sourceId, signal) : undefined
  }

  #modelFor(source: TopicModel | undefined): TopicModel | undefined {
    return parseTopicModel(this.#config.topicModel.get()) ?? source ?? this.#hostModel()
  }

  /** The model a new Topic records: the effort setting replaces the inherited effort only where the model offers it. */
  async #newTopicModel(source: TopicModel | undefined, signal: AbortSignal): Promise<TopicModel | undefined> {
    const model = this.#modelFor(source)
    const effort = this.#config.topicEffort.get()
    if (model === undefined || effort === 'inherit') return model
    return (await this.#efforts(model, signal)).includes(effort) ? { ...model, reasoningEffort: effort } : model
  }

  /** Effort ids the model's adapter offers; none when this DSH cannot say. */
  async #efforts(model: TopicModel, signal: AbortSignal): Promise<readonly string[]> {
    const llm = this.#ctx.llm as unknown as { resolveModelInfo?: (provider: string, model: string, signal?: AbortSignal) => Promise<{ reasoning?: { efforts?: readonly { id?: unknown }[] } }> }
    if (typeof llm.resolveModelInfo !== 'function') return []
    try {
      const info = await llm.resolveModelInfo(model.provider, model.model, signal)
      return (info.reasoning?.efforts ?? []).flatMap(effort => typeof effort.id === 'string' ? [effort.id] : [])
    } catch (error: unknown) {
      signal.throwIfAborted()
      this.#ctx.logger.warn('the reasoning efforts of %s/%s are unknown: %s', model.provider, model.model, error)
      return []
    }
  }

  /** Dedupe concurrent requests before any I/O. A deterministic opaque id also makes the deletion receipt effective. */
  explainChanges(input: ExplainInput, signal: AbortSignal): Promise<ExplainResult> {
    const hash = identity(`citer:code:${input.sourceId}:${input.requestId}`)
    const topicId = `session-${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
    const running = this.#explaining.get(topicId)
    if (running) return running
    const request = this.#explain(input, topicId, signal).finally(() => { this.#explaining.delete(topicId) })
    this.#explaining.set(topicId, request)
    return request
  }

  async #explain(input: ExplainInput, topicId: string, signal: AbortSignal): Promise<ExplainResult> {
    const { sourceId, requestId } = input
    await this.ready()
    if (this.isTopic(sourceId) || this.#deleting.has(topicId) || this.#pendingDeletion.has(topicId)) return { accepted: false, reason: 'gone' }
    const existing = this.#records.get(topicId)
    if (existing?.code?.requestId === requestId && existing.sourceId === sourceId) return { accepted: true, topicId }
    if (existing || await this.#store.receipt(topicId)) return { accepted: false, reason: 'gone' }
    const source = this.#ctx.sessions.get(SessionId(sourceId))
    if (!source || source.header.origin === 'subagent' || source.header.origin === 'side') return { accepted: false, reason: 'gone' }
    signal.throwIfAborted()
    let prepared: CodeStart | ExplainResult
    try {
      prepared = await this.#prepareCode(input, topicId, signal)
      if ('accepted' in prepared) return prepared
      await this.#create(topicId, sourceId, prepared.title, signal, { code: prepared.code }, prepared.cwd)
    } catch (error) {
      if (!this.#records.has(topicId)) await rm(this.assetsDir(topicId), { recursive: true, force: true })
      signal.throwIfAborted()
      this.#ctx.logger.warn('Could not prepare the code lecture %s: %s', topicId, error)
      return { accepted: false, reason: 'failed' }
    }
    try {
      const sent = await this.#send(topicId, prepared.message, signal)
      return sent.accepted ? { accepted: true, topicId } : { accepted: false, topicId, reason: sent.reason === 'unavailable' ? 'model-unavailable' : 'failed' }
    } catch (error) {
      this.#ctx.logger.warn('Check the code lecture %s before sending again: %s', topicId, error)
      return { accepted: false, topicId, reason: 'failed' }
    }
  }

  async #prepareCode(input: ExplainInput, topicId: string, signal: AbortSignal): Promise<CodeStart | ExplainResult> {
    const set = await this.#changes(input, signal)
    if (!set) return { accepted: false, reason: 'gone' }
    if (input.files && set.origin.kind === 'turn' && !!input.rebuilt !== !!set.origin.rebuilt) return { accepted: false, reason: 'changed' }
    const highlight = createHighlight(message => this.#ctx.logger.warn(message))
    const frozen = await freeze(set, input.files, signal, highlight).finally(highlight.close)
    if (!frozen.bodies.size) {
      const reasons = new Map<NonNullable<CodeMaterial['files'][number]['omitted']>, number>()
      for (const file of frozen.material.files) if (file.omitted && file.omitted !== 'unselected') reasons.set(file.omitted, (reasons.get(file.omitted) ?? 0) + 1)
      const omitted = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      return { accepted: false, reason: 'nothing', omitted }
    }
    const opened = await this.#openSource(input.sourceId, signal)
    let context: string[]
    try { context = await conversation(opened.log, set.origin, signal) } finally { opened.release() }
    const origin = set.origin
    const title = input.title ?? (origin.kind === 'turn' ? `讲讲第 ${origin.turn} 轮改动` : '讲讲这次改动')
    const store = new MaterialStore(this.assetsDir(topicId))
    await store.create(frozen, codeNotice(frozen, context), signal)
    const message = /[\u3400-\u9fff]/u.test(title) ? '请讲讲这次改动，说明原因和影响。' : 'Explain these changes, why they were made, and what they affect.'
    return { title, message, code: { origin, requestId: input.requestId }, cwd: set.root }
  }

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
   * @throws RemoteError `gateway/bad-request` with `details.issues[0].reason` `'archived'` or `'gone'` when a document
   * passage names a Topic that is archived (hidden from the tab bar) or deleted, so the reader can say why nothing was drafted.
   */
  prepare(input: PrepareInput, peer: PeerScope | undefined, signal: AbortSignal): Promise<PrepareResult> {
    // A named Topic makes no second one, so only calls that look for a Topic wait for each other.
    if (typeof input.target === 'object') return this.#prepare(input, peer, signal)
    const { sourceId } = input
    const before = this.#preparing.get(sourceId)
    const cancelled = new Promise<void>(resolve => { signal.addEventListener('abort', () => { resolve() }, { once: true }) })
    const result = Promise.race([before, cancelled]).then(() => this.#prepare(input, peer, signal))
    const settled = Promise.allSettled([before, result]).then(() => undefined)
    this.#preparing.set(sourceId, settled)
    void settled.then(() => { if (this.#preparing.get(sourceId) === settled) this.#preparing.delete(sourceId) })
    return result
  }

  async #prepare(input: PrepareInput, peer: PeerScope | undefined, signal: AbortSignal): Promise<PrepareResult> {
    await this.ready()
    signal.throwIfAborted()
    if (this.isTopic(input.sourceId)) throw new Error('A Topic cannot be the source of another Topic')
    let topicId: string | undefined
    if (typeof input.target === 'object') {
      if (input.evidence?.kind === 'document') {
        const named = this.#records.get(input.target.topicId)
        const refusal = !named || this.#deleting.has(named.topicId) || this.#pendingDeletion.has(named.topicId) ? 'gone'
          : named.archivedAt !== null ? 'archived' : undefined
        if (refusal) throw new RemoteError('gateway/bad-request', `Topic ${refusal}`, { issues: [{ reason: refusal }] })
      }
      const record = this.#require(input.target.topicId)
      if (record.sourceId !== input.sourceId) throw new Error(`Topic "${record.topicId}" belongs to another source`)
      topicId = record.topicId
    } else if (input.document) {
      if (input.target === 'active') topicId = this.documentTopic(input.sourceId, input.document.documentId, input.document.revision, input.standalone)?.topicId
    } else if (input.target === 'active') topicId = this.rows.active(input.sourceId)
    else if (input.blankCandidate && input.evidence === undefined && input.title === undefined) {
      const source = await this.#source(input.sourceId, signal)
      const model = await this.#newTopicModel(source.model, signal)
      const candidate = this.#records.get(input.blankCandidate)
      const agent = this.resident(input.blankCandidate)
      if (candidate && agent && agent.status !== 'running' && !this.#deleting.has(candidate.topicId)
        && candidate.sourceId === input.sourceId && candidate.sourceCwd === source.cwd && candidate.archivedAt === null
        && !candidate.code && !candidate.migratedFrom && !candidate.document && !candidate.lecture && !candidate.quote && candidate.turns === 0
        && candidate.standalone === input.standalone && candidate.title.source === 'excerpt' && !candidate.title.text.trim() && !this.rows.get(candidate.topicId)?.attention
        && sameTopicDefaults(model, source.permission.sandbox, agent.model.current(), this.#sandboxMode(agent.session))
        && (source.permission.preset === undefined || source.permission.preset === this.#optional('permissionPresets')?.current(agent.session))) topicId = candidate.topicId
    }
    const created = topicId === undefined
    const id = topicId ?? `session-${randomUUID()}`
    const evidence = input.evidence === undefined ? undefined : await this.#prepareEvidence(id, input.sourceId, input.evidence, peer, signal)
    if (created) {
      const title = input.title ?? (input.document ? documentName(input.document.title) : evidence === undefined ? '' : excerptTitle(evidence.draft.quote))
      await this.#create(id, input.sourceId, title, signal, { ...input.document && { document: input.document }, ...input.standalone && { standalone: true } })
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
   * Run a preset with direct-send delivery, or the request of 上黑板讲, in a Topic, through the same agent prompt path as
   * the composer. The send is never retried (product rule 2). The quote is `text`, or the chat quote `prepare` returned
   * for `evidenceId`.
   * @param input - Topic, preset or prompt, and quote.
   * @param signal - cancellation before the send.
   * @returns the request id, or why it was refused.
   */
  async deliver(input: DeliverInput, signal: AbortSignal): Promise<DeliverResult> {
    await this.ready()
    this.#require(input.topicId)
    // Of the presets, only one the user set to direct send may call the model (product rule 1).
    const preset = input.prompt === undefined ? (this.#config.presets.get() ?? []).find(candidate => candidate.id === input.preset) : undefined
    const prompt = input.prompt ?? (preset?.delivery === 'send' ? preset.prompt : undefined)
    if (prompt === undefined) return { accepted: false, reason: 'unknown-preset' }
    const pending = input.evidenceId === undefined ? undefined : this.#pending.get(input.topicId)?.get(input.evidenceId)
    const quote = input.text ?? (pending?.topicId === input.topicId ? pending.text : undefined)
    const text = [quote === undefined ? '' : quote.replace(/\r\n?/gu, '\n').split('\n').map(line => `> ${line}`).join('\n'), prompt]
      .filter(part => part.trim() !== '').join('\n\n')
    if (text === '') return { accepted: false, reason: 'unknown-preset' }
    return this.#send(input.topicId, text, signal)
  }

  async #send(topicId: string, text: string, signal: AbortSignal, messageId?: string): Promise<DeliverResult> {
    const lease = await this.#residency.acquire(topicId, signal)
    try {
      const agent = lease.handle.agent
      if (agent.status === 'running') return { accepted: false, reason: 'running' }
      const current = agent.model.current()
      if (current === undefined || !await this.#modelAvailable(current)) return { accepted: false, reason: 'unavailable' }
      signal.throwIfAborted()
      const requestId = randomUUID()
      agent.followup({
        id: (messageId ?? randomUUID()) as MessageId,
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
        await this.#settled(input.topicId)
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
    const records = await recoverKinds(this.root, this.#store, loaded.records, (topicId, event) => {
      if (event === 'code' || event === 'paper') this.#ctx.logger.info('Restored Topic %s: %s', topicId, event)
      else this.#ctx.logger.warn('Topic %s kind backup: %s', topicId, event)
    })
    const indexed = await recoverRuns(this.root, this.#store, records, (topicId, runs) => {
      this.#ctx.logger.info('Restored %d marks and comparisons of Topic %s', runs, topicId)
    })
    for (const record of indexed) {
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
    this.#indexRuns(record, topicId)
    this.rows.upsert({
      topicId,
      sourceId: record.sourceId,
      title: rowTitle(record),
      titleSource: record.title.source,
      archived: record.archivedAt !== null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      ...record.usedAt === undefined ? {} : { usedAt: record.usedAt },
      ...record.turns === undefined ? {} : { turns: record.turns },
      ...record.tokens === undefined ? {} : { tokens: record.tokens },
      ...record.quote === undefined ? {} : { quote: record.quote },
      ...record.lecture === undefined ? {} : { lecture: record.lecture },
      ...record.code === undefined ? {} : { code: record.code.origin },
      ...record.standalone && { standalone: true as const },
      running: live?.running ?? false,
      attention: live?.attention ?? false,
      ...live?.modelSelectionRequired === true ? { modelSelectionRequired: true } : {},
      ...record.document?.title === undefined ? {} : { document: { documentId: record.document.documentId, title: record.document.title,
        ...typeof record.document.revision === 'string' && { revision: record.document.revision } } },
      ...decoration,
    })
    for (const listener of this.#topicListeners) listener(topicId)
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
  async #touch(topicId: string, quote?: TopicRecord['quote'], title?: string): Promise<void> {
    const record = this.#records.get(topicId)
    if (record === undefined) return
    await this.#write({ ...record, ...quote === undefined ? {} : { quote }, ...title ? { title: { text: title, source: 'excerpt' as const } } : {},
      usedAt: this.#nextUse(record.sourceId), updatedAt: Math.max(Date.now(), record.updatedAt + 1) })
  }

  #forget(topicId: string): void {
    this.#indexRuns(undefined, topicId)
    this.#records.delete(topicId)
    this.#live.delete(topicId)
    this.#decorations.delete(topicId)
    this.#pending.delete(topicId)
    for (const listener of this.#topicListeners) listener(topicId)
  }

  /** Create the Topic's record; its first lease creates the log and starts the agent. */
  async #create(topicId: string, sourceId: string, title: string, signal: AbortSignal, facts: Pick<TopicRecord, 'code' | 'document' | 'standalone'> = {}, cwd?: string): Promise<void> {
    const source = await this.#source(sourceId, signal)
    const model = await this.#newTopicModel(source.model, signal)
    const available = model !== undefined && await this.#modelAvailable(model)
    signal.throwIfAborted()
    const now = Date.now()
    const record: TopicRecord = {
      version: 1, topicId, sourceId, sourceCwd: cwd || source.cwd, createdAt: now, updatedAt: now, archivedAt: null,
      ...facts,
      title: { text: title, source: 'excerpt' }, turns: 0, usedAt: this.#nextUse(sourceId),
      ...model === undefined ? {} : { model: { provider: model.provider, model: model.model, ...model.reasoningEffort === undefined ? {} : { reasoningEffort: model.reasoningEffort } } },
    }
    if (record.code) await saveKind(this.root, record)
    await this.#store.write(record)
    this.#records.set(topicId, record)
    this.#live.set(topicId, { running: false, attention: false, modelSelectionRequired: !available })
    this.#permissions.set(topicId, source.permission)
    this.#publish(topicId)
  }

  /** Working directory, current model and permission of a source conversation. A closed one is read for them once. */
  async #source(sourceId: string, signal: AbortSignal): Promise<{ cwd: string; model: TopicModel | undefined; permission: TopicPermission }> {
    const id = SessionId(sourceId)
    const live = this.#ctx.sessions.get(id)
    const working = live && this.#ctx.get('workingDirectory')
    let cwd = live && working && !working.host(live) ? working.get(live) : live?.header.cwd
    let recorded: RecordedDefaults = {}
    if (cwd === undefined) {
      // A log DSH cannot fold still names its folder.
      using observation = await this.#ctx.sessionQuery.observeSession(id, { signal })
        .catch((_unfoldable: unknown) => this.#ctx.sessionQuery.observeSession(id, { signal, projectionMode: 'none' }))
      cwd = observation.header.cwd
      recorded = (observation.projections?.values ?? {}) as RecordedDefaults
    }
    if (cwd === undefined || cwd === '') throw new Error(`Source conversation "${sourceId}" has no working directory`)
    const selection = this.#ctx.agents.get(id)?.model.current() ?? live?.requestHeader()?.config ?? recorded.modelSelection?.next ?? undefined
    const model = selection?.provider !== undefined && selection.model !== undefined
      ? { provider: selection.provider, model: selection.model, reasoningEffort: selection.reasoningEffort === undefined ? undefined : String(selection.reasoningEffort) }
      : undefined
    return { cwd, model, permission: this.#permissionOf(live, recorded.permissions?.currentValue) }
  }

  /** Permission a new Topic takes over from its source; read-only when the setting says so or the source's is unknown. */
  #permissionOf(live: Session | undefined, recorded: string | undefined): TopicPermission {
    if (this.#config.topicPermission.get() !== 'inherit') return READ_ONLY
    const presets = this.#optional('permissionPresets')
    try {
      const preset = live ? presets?.current(live) : recorded
      if (presets && preset !== undefined && preset !== 'custom') return { sandbox: presets.resolve(preset).sandbox, preset }
    } catch (error: unknown) {
      this.#ctx.logger.warn('the permission of a source conversation is unknown: %s', error)
    }
    return { sandbox: (live && this.#sandboxMode(live)) ?? 'read-only' }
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

  /** What a Topic is told about its source conversation. A closed one is not read for it: its log may be very large. */
  async #briefing(sourceId: string, signal: AbortSignal) {
    const source = this.#ctx.sessions.get(SessionId(sourceId))
    const cwd = source && (this.#ctx.get('workingDirectory')?.get(source) ?? source.header.cwd)
    if (!source || !cwd || this.#ctx.get('workingDirectory')?.host(source)) return undefined
    try {
      const text = await briefing({ log: sessionLog(source), title: this.#ctx.sessionTitle.get(source)?.title, cwd }, signal)
      return { text, source: { kind: 'citeciter-source' as const, form: 'notice' as const, summary: 'Source conversation' } }
    } catch (error: unknown) {
      signal.throwIfAborted()
      this.#ctx.logger.warn('No briefing about the source %s: %s', sourceId, error)
      return undefined
    }
  }

  /** Preset an open source conversation runs; a closed one is not read for it. */
  #sourcePreset(sourceId: string): string | undefined {
    const source = this.#ctx.sessions.get(SessionId(sourceId))
    return source && (this.#ctx.get('agentPresets')?.presetForSession(source) ?? undefined)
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
      data = await createTopicData(persistence, this.#ctx.sessionData, id, { cwd: record.sourceCwd, parentSession: SessionId(record.sourceId), origin: 'side' }, this.#forkHost)
    } else {
      ({ data, events } = await openTopicData(persistence, this.#ctx.sessionData, id, this.#forkHost, signal))
    }
    const fresh = events.length === 0
    // Remembered from the creation; after a host restart in between, the source is asked again.
    const permission = this.#permissions.get(topicId)
      ?? (fresh ? await this.#source(record.sourceId, signal).then(source => source.permission, (_sourceGone: unknown) => READ_ONLY) : READ_ONLY)
    const features = [...this.#features].filter(feature => feature.applies?.(record) !== false)
    this.#activeFeatures.set(topicId, features)
    this.#resident.add(topicId)
    try {
      if (record.code) {
        const files = new MaterialStore(this.assetsDir(topicId))
        const source = new FrozenCode(files, await files.load(), record.sourceCwd, signal => this.#openSource(record.sourceId, signal),
          createHighlight(message => this.#ctx.logger.warn(message)))
        this.#code.set(topicId, { files, source })
      }
      if (record.quote === undefined) this.#firstQuote.set(topicId, new FirstQuote())
      for (const feature of features) feature.fold?.restored(topicId, events)
      // A Topic without events starts as a new Session. A stored Topic passes no mode: DSH 0.3 reads that as a resume
      // and 0.4 rejects `restore`; both append the one end-seed marker of unseeded data. The cast keeps 0.3's types.
      const startMode = (fresh ? { mode: 'create' } : {}) as { readonly mode: 'create' | 'restore' }
      const handle = await this.#ctx.agents.createFromData(data, {
        ...startMode,
        agentOptions: topicAgentOptions(this.#ctx, record.model),
        signal,
        setup: topicAgentSetup({
          topicId,
          sourceId: record.sourceId,
          sourceCwd: record.sourceCwd,
          fresh,
          permission,
          model: record.model,
          preset: this.#sourcePreset(record.sourceId),
          core: (agentCtx) => {
            this.#core(agentCtx, record)
            installNotice(agentCtx, events, topicId, 'citeciter-source', async signal => record.standalone ? ALONE : this.#briefing(record.sourceId, signal))
            const source = this.codeSource(topicId)
            if (source) installCodeNotice(agentCtx, events, source.material.id, source.notice, topicId)
          },
          features,
          statusChanged: (agent) => {
            this.#setLive(topicId, { running: agent.status === 'running' })
            this.#residency.statusChanged(topicId)
          },
        }),
      })
      this.#permissions.delete(topicId)
      const currentRecord = this.#records.get(topicId)
      if (currentRecord !== undefined && !this.#deleting.has(topicId)) {
        const facts = restoreCatalogFacts(currentRecord, events, this.#ctx.agents.turnBoundaryOf(handle.agent.session))
        const restored = this.#restoredTitle(this.#withUsage(facts, handle.agent.session, currentRecord.turns === facts.turns), events, handle.agent.session)
        if (restored.quote !== undefined) this.#firstQuote.delete(topicId)
        if (restored !== currentRecord) this.#background(this.#write(restored), topicId)
        // A user title stays pinned in the host. A code lecture's preset title is pinned before its first message,
        // because the title model would only rephrase the preset prompt and spend a call on it.
        const { title } = restored
        if ((title.source === 'user' || (fresh && restored.code)) && title.text.trim() !== ''
          && this.#ctx.sessionTitle.get(handle.agent.session)?.title !== title.text) this.#pinTitle(handle.agent.session, title.text)
      }
      const current = handle.agent.model.current()
      this.#setLive(topicId, { running: handle.agent.status === 'running', modelSelectionRequired: current === undefined || !await this.#modelAvailable(current) })
      return handle
    } catch (error: unknown) {
      this.#resident.delete(topicId)
      this.#firstQuote.delete(topicId)
      for (const feature of features) feature.fold?.released?.(topicId)
      this.#activeFeatures.delete(topicId)
      await this.#code.get(topicId)?.source.close()
      this.#code.delete(topicId)
      await data.close().catch((_closeFailed: unknown) => {
        // The restore failure stays primary when releasing the write handle fails too.
      })
      throw error
    }
  }

  async #dispose(topicId: string, handle: AgentHandle): Promise<void> {
    try {
      // Deleting a Topic or closing the Host can find subagents at work; DSH leaves stopping them to the owner.
      await this.#optional('subagents')?.drainDescendants([handle.agent]).catch((error: unknown) => {
        this.#ctx.logger.warn('stopping the subagents of Topic %s failed: %s', topicId, error)
      })
      await handle.dispose()
    } finally {
      this.#resident.delete(topicId)
      this.#firstQuote.delete(topicId)
      for (const feature of this.#activeFeatures.get(topicId) ?? []) feature.fold?.released?.(topicId)
      this.#activeFeatures.delete(topicId)
      await this.#code.get(topicId)?.source.close()
      this.#code.delete(topicId)
      this.#setLive(topicId, { running: false })
    }
  }

  /** Citer's own registrations on a Topic agent: the source tool and quote evidence. */
  #core(agentCtx: Context, record: TopicRecord): void {
    if (!record.standalone) agentCtx.tools.register(readSourceTool(signal => this.#openSource(record.sourceId, signal), {
      keepsLongResults: () => this.#optional('spillStore') !== undefined,
      pathOf: block => {
        const store = agentCtx.get('attachments'), fs = agentCtx.get('fs')
        try {
          const path = block.type === 'image' ? store?.imageHostPath(block.attachment) : store?.fileHostPath(block.attachment)
          // The file tools may work in another place than the Host, as DSH's own picture handles take into account.
          return path === undefined || fs === undefined ? path : fs.processPathFromHostPath(path)
        } catch (_invalidReference: unknown) { return undefined }
      },
    }))
    withNotices(agentCtx, async (messages, signal) => {
      const notices: UserMessage[] = []
      for (const message of messages) {
        if (message.source.kind !== 'user') continue
        const quotes = quotesOf(messageText(message.content))
        if (quotes.length === 0) continue
        const claims = await this.#claim(record, message, quotes, signal)
        notices.push(evidenceNotice(message.id, quotes, claims, await this.#pictures(agentCtx, claims)))
      }
      return notices
    })
  }

  /** Keep the framed regions of quotes in DSH's store. Without one there, the quote's location still names the call that shows it. */
  async #pictures(agentCtx: Context, claims: readonly EvidenceClaim[]): Promise<Map<number, ImageAttachmentRef>> {
    const found = new Map<number, ImageAttachmentRef>()
    const store = agentCtx.get('attachments')
    for (const { quote, picture } of claims) {
      if (picture === undefined || store === undefined) continue
      try {
        const [attachment] = await store.saveImages([picture])
        if (attachment !== undefined) found.set(quote, attachment)
      } catch (error: unknown) {
        this.#ctx.logger.warn('the framed region of a quote could not be attached: %s', error)
      }
    }
    return found
  }

  #pinTitle(session: Session, title: string): void {
    try {
      this.#ctx.sessionTitle.rename(session, title)
    } catch (error: unknown) {
      this.#ctx.logger.warn('could not pin the title of Topic %s: %s', session.id, error)
    }
  }

  /**
   * Mend the title when a Topic opens: adopt a written or user title the fold missed, else replace an empty or poor
   * local title with one from the first quote or message. Reads only events the restore already holds.
   */
  #restoredTitle(record: TopicRecord, events: readonly SessionEvent[], session: Session): TopicRecord {
    if (record.title.source === 'user') return record
    const host = this.#ctx.sessionTitle.get(session)
    if (host !== undefined && host.source.kind !== 'fallback' && host.title !== record.title.text && !(host.source.kind === 'provider' && keepsPreset(record))) {
      return { ...record, title: { text: host.title, source: host.source.kind } }
    }
    if (record.title.source !== 'excerpt' || !poorTitle(record.title.text)) return record
    let title = record.quote === undefined ? '' : excerptTitle(record.quote.excerpt)
    for (const event of events) {
      if (title !== '') break
      if (event.type === 'user/message' && event.data.source.kind === 'user') title = messageTitle(messageText(event.data.content))
    }
    return title === '' || title === record.title.text ? record : { ...record, title: { text: title, source: 'excerpt' } }
  }

  /** Locate the quotes of one user message: prepared drafts, feature providers, the Topic itself, then a bounded source search. */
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
    // DSH's own quote button prepares nothing. The Topic's log is in memory; the source's may be large and on disk.
    const own = claimed.size < quotes.length ? this.#ctx.sessions.get(SessionId(record.topicId)) : undefined
    for (let index = 0; own !== undefined && index < quotes.length; index++) {
      if (claimed.has(index)) continue
      const evidence = await resolveTopicEvidence(sessionLog(own), quotes[index] as string, signal)
      if (evidence !== undefined) add({ quote: index, record: evidence, location: chatLocation(evidence) })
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
      let located: ChatEvidence | TopicEvidence | undefined
      if (evidence.own) {
        // Words of the Topic itself are not in the source, so searching a long source for them only delayed the quote.
        // Where they come from is known; the log in memory says whether he or the model wrote them.
        const topic = this.#ctx.sessions.get(SessionId(topicId))
        located = topic && await resolveTopicEvidence(sessionLog(topic), evidence.text, signal)
        located ??= { kind: 'topic' }
      } else {
        const opened = await this.#openSource(sourceId, signal)
        try {
          located = await resolveChatEvidence(opened.log, evidence.text, evidence.messageId, signal)
        } finally {
          opened.release()
        }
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
    for (const feature of this.#activeFeatures.get(topicId) ?? []) {
      try {
        feature.fold?.appended(topicId, event)
      } catch (error: unknown) {
        this.#ctx.logger.warn('feature %s failed to fold an event of Topic %s: %s', feature.name, topicId, error)
      }
    }
    const record = this.#records.get(topicId)
    if (record === undefined) return
    // A job that ends without waking its agent changes no status, so an unleased Topic is looked at again here.
    if ((event.type as string) === 'job/settled') setImmediate(() => { this.#residency.statusChanged(topicId) })
    switch (event.type) {
      case 'session/title': {
        const kind = event.data.source.kind
        // The host fallback is the first prompt cut at 40 bytes; Citer's local title already covers that moment.
        if (record.title.source === 'user' || kind === 'fallback' || event.data.title === record.title.text) return
        if (kind === 'provider' && keepsPreset(record)) return
        this.#background(this.#write({ ...record, title: { text: event.data.title, source: kind === 'user' ? 'user' : 'provider' } }), topicId)
        return
      }
      case 'user/message': {
        const quote = this.#firstQuote.get(topicId)?.append(event)
        if (event.data.source.kind === 'user') {
          // The first message names an untitled Topic at once, while its first turn runs.
          const title = record.title.source === 'excerpt' && poorTitle(record.title.text) ? messageTitle(messageText(event.data.content)) : ''
          this.#background(this.#touch(topicId, quote, title), topicId)
        } else if (quote !== undefined) {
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
        const source = this.codeSource(topicId)
        if (source) this.#background(source.releaseHighlight(), topicId)
        const facts = withLastModel(this.#withUsage(record, session), this.resident(topicId)?.model.current())
        this.#background(this.#write({ ...facts, turns: event.data.turn, usedAt: record.usedAt ?? record.updatedAt,
          updatedAt: Math.max(Date.now(), record.updatedAt) }), topicId)
        this.#setLive(topicId, { attention: reason !== 'completed' && reason !== 'aborted' })
        return
      }
      case 'model/selection': {
        // A choice made in the Topic names it on the panel while it is cold, even before its next turn.
        const chosen = withLastModel(record, event.data)
        if (chosen !== record) this.#background(this.#write(chosen), topicId)
        this.#background(this.#modelAvailable(event.data).then((available) => {
          this.#setLive(topicId, { modelSelectionRequired: !available })
        }), topicId)
        return
      }
      default:
    }
  }

  #background(work: Promise<void>, topicId: string): void {
    const set = this.#pendingWork.get(topicId) ?? new Set<Promise<void>>()
    this.#pendingWork.set(topicId, set)
    const tracked: Promise<void> = work.catch((error: unknown) => { this.#ctx.logger.warn('updating Topic %s failed: %s', topicId, error) })
      .finally(() => {
        set.delete(tracked)
        if (!set.size && this.#pendingWork.get(topicId) === set) this.#pendingWork.delete(topicId)
      })
    set.add(tracked)
  }

  /** Wait for a Topic's background updates, including ones they start; never rejects. */
  async #settled(topicId: string): Promise<void> {
    for (let set = this.#pendingWork.get(topicId); set?.size; set = this.#pendingWork.get(topicId)) await Promise.all([...set])
  }

  /** Remove a Topic's log directory, its assets, then its record and marker, leaving the receipt. */
  async #purge(record: TopicRecord): Promise<void> {
    // Both explicit deletion and startup recovery come here after eviction. Hooks are idempotent: on failure
    // leave the durable marker intact for retry and never sign a receipt while a feature still owns data.
    for (const feature of this.#features) if (feature.applies?.(record) !== false) await feature.deleting?.(record.topicId)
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

/** A code lecture keeps the title it was started with; a written title would rephrase the preset. */
function keepsPreset(record: TopicRecord): boolean {
  return record.code !== undefined
}

/**
 * Runs of a Topic, oldest first. Up to alpha.3 a run had a Topic of its own: that Topic is an ordinary one now, and its
 * first run has the Topic's id.
 */
function runsOf({ topicId, createdAt, paper, papers = [] }: TopicRecord): readonly PaperRunEntry[] {
  if (!paper) return papers
  const { kind, documentId, revision, pages, selectedPages } = paper
  return [{ id: topicId, kind, documentId, revision, pages, ...(selectedPages && { selectedPages }), createdAt }, ...papers]
}

/**
 * The title a row shows: an empty or poor local title of an older record gives way to its stored first quote, so a
 * list never reads a log (O(1) per row). Opening the Topic stores a mended title.
 * @param record - the catalog record.
 * @returns the title, empty only before anything was quoted or sent.
 */
export function rowTitle(record: TopicRecord): string {
  const { text, source } = record.title
  if (source !== 'excerpt' || record.quote === undefined || !poorTitle(text)) return text
  return excerptTitle(record.quote.excerpt) || text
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
