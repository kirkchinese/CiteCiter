/**
 * Extension seam of the Topic runtime. A Citer feature (board, reader, teacher) contributes to every Topic agent
 * through one {@link TopicFeature}, registered from its Remote mixin with `this.feature(...)` (see `remote.ts`), and
 * reaches the runtime through {@link TopicHost}. This module has no decorators, so feature modules and tests may
 * import it.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type { CodeSource } from '@citeciter/lecture-engine'
import type { CodeMaterial, CodeFileBody } from '../shared/code.ts'
import type { PaperRunEntry } from '../shared/paper.ts'
import type { DeliverResult, TopicSummary } from '../shared/protocol.ts'
import type { TopicRecord } from './catalog.ts'
import type { OpenedSource } from './tools/read-source.ts'

/** A JSON value as stored in a Topic log. */
export type JsonValue = string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue }

/**
 * Structured evidence persisted in the Topic log inside one evidence notice (`source.records`). `kind` names the
 * provider (`chat`, `document`, ...). Keep it small (at most 2 KiB as JSON): it is stored once per quoted message.
 */
export interface EvidenceRecord {
  readonly kind: string
  readonly [field: string]: JsonValue
}

/** What a feature sees of one Topic agent while it is set up. */
export interface TopicAgentInfo {
  readonly topicId: string
  readonly sourceId: string
  /** Working directory of the source conversation, also the Topic header's `cwd`. */
  readonly sourceCwd: string
  /** Whether the Topic was created just now; `false` when it was restored from Citer's root. */
  readonly fresh: boolean
  /** The Topic agent; its Session is `agent.session`. */
  readonly agent: Agent
}

/** Request to turn wire evidence into a draft quote. */
export interface EvidencePrepareRequest<Input> {
  readonly topicId: string
  readonly sourceId: string
  /** Validated wire input of the provider's `kind`. */
  readonly input: Input
  /** Peer of the `prepare` call, for handles bound to their caller. */
  readonly peer: PeerScope | undefined
  readonly signal: AbortSignal
}

/** Draft text a provider computed for `prepare`; the client inserts `quote` as a composer quote. */
export interface PreparedEvidence {
  readonly evidenceId: string
  readonly quote: string
  /** Readable label the composer shows instead of the quote text. */
  readonly summary?: string
}

/** Request to locate the quotes of one user message about to enter a Topic step. */
export interface EvidenceClaimRequest {
  readonly topicId: string
  readonly sourceId: string
  /** The raw user message (content blocks as sent); quotes are Markdown blockquote lines in its text blocks. */
  readonly message: UserMessage
  /** Decoded quotes of `message` in order, without their `>` markers (DSH `quoteTextOf` rule). */
  readonly quotes: readonly string[]
  /** Indexes into `quotes` that an earlier provider already claimed. */
  readonly claimed: ReadonlySet<number>
  readonly signal: AbortSignal
}

/** One located quote. */
export interface EvidenceClaim {
  /** Index into {@link EvidenceClaimRequest.quotes}. */
  readonly quote: number
  readonly record: EvidenceRecord
  /** One model-facing line naming where the quote comes from (at most 300 characters). */
  readonly location: string
  /** The region the user framed; the notice carries it, so the model sees at once what was asked about. */
  readonly picture?: { readonly data: Buffer; readonly mediaType: 'image/png'; readonly name: string }
}

/** Evidence of one `kind`: drafts for `prepare`, and locations for the quotes the user actually sent. */
export interface EvidenceProvider<Input = unknown> {
  /** Matches the `kind` of the wire evidence this provider prepares and of the records it claims. */
  readonly kind: string
  /** Compute the draft for `prepare`. Never calls a model. */
  prepare(request: EvidencePrepareRequest<Input>): Promise<PreparedEvidence>
  /**
   * Locate quotes of a user message. Runs inside the Topic's `agent/pre-step`, so keep it bounded and observe
   * `signal`; unclaimed quotes go to the next provider and are reported as unlocated at the end.
   */
  claim(request: EvidenceClaimRequest): readonly EvidenceClaim[] | Promise<readonly EvidenceClaim[]>
}

/**
 * Folds over a Topic's own log, so feature state is rebuilt from the log after a restart. Both callbacks are
 * synchronous and must stay O(event).
 */
export interface TopicLogFold {
  /** The Topic became resident: its whole log in order, once per residency, before any feature `setup`. */
  readonly restored: (topicId: string, events: readonly SessionEvent[]) => void
  /** One event was appended to a resident Topic. */
  readonly appended: (topicId: string, event: SessionEvent) => void
  /** The Topic agent was disposed; per-residency state may be dropped. */
  readonly released?: (topicId: string) => void
}

/** One feature's contribution to every Topic. Every field is optional except `name`. */
export interface TopicFeature {
  /** Which Topics get its tools, prompt section, folds and deletion hook; absent: every Topic. */
  readonly applies?: (record: TopicRecord) => boolean
  /** Short name for logs and errors. */
  readonly name: string
  /**
   * Model-facing guidance appended to the Topic persona, which every request carries. Keep it short; what one tool needs
   * belongs in its description.
   */
  readonly prompt?: string
  /** Per-agent setup after Citer's composition: register tools and agent-scoped listeners on `agentCtx`. */
  readonly setup?: (agentCtx: Context, topic: TopicAgentInfo) => void | Promise<void>
  /** Evidence provider for wire evidence of its `kind`. */
  readonly evidence?: EvidenceProvider
  /** Log folds of this feature. */
  readonly fold?: TopicLogFold
  /** The Topic is being deleted (its agent is disposed); drop feature state kept outside `assets/<topicId>/`. */
  readonly deleting?: (topicId: string) => void | Promise<void>
}

/** A held Topic agent. */
export interface TopicLease {
  readonly agent: Agent
  /** Release the lease; later calls do nothing. */
  readonly release: () => void
}

/** Feature-owned fields of a Topic row. */
export type TopicDecoration = Partial<Pick<TopicSummary, 'document' | 'lecture'>>

/** One run of the index with the Topic it belongs to. */
export interface PaperRunRow {
  readonly topicId: string
  readonly sourceId: string
  readonly run: PaperRunEntry
}

/** The Topic runtime as features use it. */
export interface TopicHost {
  /** Await the single catalog load before requesting cold Topic lists. */
  ready(): Promise<void>
  /** Runs of one edition from every Topic and source, oldest first. O(runs of it). */
  paperRuns(documentId: string, revision: string): readonly PaperRunRow[]
  /** Runs of one Topic, from its catalog record. */
  topicRuns(topicId: string): readonly PaperRunEntry[]
  /** Add a run to a Topic's record; durable before it resolves. An existing id is kept as it is. */
  addPaperRun(topicId: string, entry: PaperRunEntry): Promise<void>
  /** Drop a run from a Topic's record. @returns whether it was there. */
  removePaperRun(topicId: string, id: string): Promise<boolean>
  /**
   * Send one user message into a Topic through the composer's path. Never retried; refused with `running`
   * while the Topic answers. `id` lets a feature recognize its own message in `agent/pre-step`.
   */
  sendMessage(topicId: string, message: { readonly id: string; readonly text: string }, signal: AbortSignal): Promise<DeliverResult>
  /** Create a Topic of a source with a preset title, without sending anything. @returns its id. */
  createTopic(sourceId: string, title: string, signal: AbortSignal): Promise<string>
  /** Record the document last opened, asked about or marked in a Topic (its row names it). */
  noteDocument(topicId: string, document: { readonly documentId: string; readonly revision: string; readonly title: string }): void
  /**
   * The Topic of a source a document button uses when none is shown next to the document: the most recently
   * used one whose last document is this edition or that marked it. O(Topics of the source).
   */
  documentTopic(sourceId: string, documentId: string, revision: string, standalone?: boolean): { topicId: string; title: string } | undefined
  /** Open a source conversation's log for bounded reads (live Session or stored log); release it when done. */
  openSource(sourceId: string, signal: AbortSignal): Promise<OpenedSource>
  /** Called with the Topic id after any change of a Topic's record or row. @returns the disposer. */
  onTopicChange(listener: (topicId: string) => void): () => void
  /** Model a fresh Topic would inherit now, without creating the Topic. */
  topicModel(sourceId: string, signal: AbortSignal): Promise<{ provider: string; model: string } | undefined>
  /**
   * Model an existing Topic answers with: the resident agent's, else the one its last residency used, else the one it
   * was created with, else what a fresh Topic would inherit.
   */
  currentModel(topicId: string, signal: AbortSignal): Promise<{ provider: string; model: string } | undefined>
  /** Read only Citer's frozen material and its authorized file keys, never a path supplied by a client. */
  codeMaterial(topicId: string): Promise<CodeMaterial | undefined>
  codeFile(topicId: string, key: string): Promise<CodeFileBody>
  codeSource(topicId: string): CodeSource | undefined
  onCodeMaterial(topicId: string, callback: (material: CodeMaterial) => void): () => void
  /** Citer's data root, `$DSH_HOME/citeciter/v1`. */
  readonly root: string
  /**
   * Citer-owned asset directory of one Topic, removed with it.
   * @param topicId - Topic id.
   * @returns `<root>/assets/<topicId>`.
   */
  assetsDir(topicId: string): string
  /**
   * Catalog row of one Topic.
   * @param topicId - Topic id.
   * @returns the row, or `undefined` when the Topic is unknown or deleted.
   */
  topic(topicId: string): TopicSummary | undefined
  /**
   * Hold a Topic resident, restoring it when cold.
   * @param topicId - Topic id.
   * @param signal - aborting before the agent is resident rejects and holds nothing.
   * @returns the lease; release it when done.
   */
  lease(topicId: string, signal: AbortSignal): Promise<TopicLease>
  /**
   * Resident agent of a Topic, without restoring it.
   * @param topicId - Topic id.
   * @returns the agent, or `undefined` while cold.
   */
  resident(topicId: string): Agent | undefined
  /**
   * Set feature-owned fields of a Topic row and publish the row to `topics` followers. Lecture counts persist.
   * @param topicId - Topic id.
   * @param decoration - fields to set; `undefined` values clear a field.
   */
  decorate(topicId: string, decoration: TopicDecoration): void
  /**
   * Add a Topic whose log a migration already wrote under Citer's topics root. Never calls a model.
   * @param record - its catalog record.
   * @throws when the id is already a Topic, was deleted (a receipt exists), or is being deleted.
   */
  importTopic(record: TopicRecord): Promise<void>
}
