/**
 * The `citeciter` Remote service. Only `remote.ts` files hold decorators, so unit tests never import them; each method
 * delegates to a plain module. {@link TopicRemote} declares the Topic core methods; a feature adds its methods with a
 * mixin in its own `remote.ts` and is wired by one line in {@link CiteciterRemote}. Typert records the `@Remote`
 * markers of the whole class chain on the final prototype, so mixin methods are served like the core's. The method
 * list matches `METHODS` in `../shared/typert.ts`.
 */
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import {
  SERVICE, type ArchiveInput, type AttachFrame, type DeleteInput, type DeleteResult, type DeliverInput, type DeliverResult,
  type PrepareInput, type PrepareResult, type RenameInput, type TopicInput, type TopicResult, type TopicsFrame,
  type TopicsInput,
} from '../shared/protocol.ts'
import { withBoard } from './board/remote.ts'
import type { CodeChangesInput, ExplainInput } from '../shared/code.ts'
import { CODE_PROMPT } from './code/notice.ts'
import { optionFeature } from './composition.ts'
import { excludeTopics } from './exclusions.ts'
import type { TopicFeature, TopicHost } from './feature.ts'
import { withMigration } from './migration/remote.ts'
import { withProfile } from './profile/remote.ts'
import { withNotes } from './notes/remote.ts'
import { withReader } from './reader/remote.ts'
import { withReadAloud } from './read-aloud/remote.ts'
import { withReasoning } from './reasoning/remote.ts'
import type { Config } from './settings.ts'
import { withTeacher } from './teacher/remote.ts'
import { TopicDeletionError, TopicRuntime, type RuntimeConfig } from './topics.ts'
import { workspaceFeature } from './workspace/feature.ts'

/**
 * Resolve when `signal` aborts.
 * @param signal - a lifetime.
 * @returns a promise that settles on abort.
 */
function aborted(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) resolve()
    else signal.addEventListener('abort', () => { resolve() }, { once: true })
  })
}

/** The Topic core of the Remote service; features extend it with mixins. */
export class TopicRemote extends TypertRemoteService {
  static inject = ['agents', 'sessions', 'sessionData', 'sessionPersistence', 'sessionQuery', 'sessionTitle', 'sessionProjections', 'agentDefaultModel', 'llm']

  /** The Topic runtime as features use it. */
  protected readonly topicHost: TopicHost
  /** Validated row configuration. */
  protected readonly config: Config
  /** The Topic runtime; a TS-private field, because Remote methods run on the Cordis service proxy, where `#` fields are unreachable. */
  private readonly runtime: TopicRuntime

  /**
   * @param ctx - context inside Citer's private persistence domain.
   * @param config - validated row configuration, with the host root's `sessionData` from the host entry.
   */
  constructor(ctx: Context, config: RuntimeConfig) {
    super(ctx, SERVICE)
    this.config = config
    this.runtime = new TopicRuntime(ctx, config)
    this.topicHost = this.runtime
    ctx.effect(() => () => this.runtime.close(), 'citeciter: resident Topics')
    const runtime = this.runtime
    excludeTopics(ctx, sessionId => runtime.ofTopic(sessionId))
    this.feature(optionFeature(config))
    this.feature(workspaceFeature(ctx, config))
    this.feature({ name: 'code', prompt: CODE_PROMPT, applies: record => record.code !== undefined })
  }

  private codeOwner(signal: AbortSignal): void {
    signal.throwIfAborted()
    if (this.ctx.invocation?.peer?.principal.kind !== 'owner') throw new Error('Code lecture access denied')
  }

  @Remote('codeChanges')
  codeChanges(input: CodeChangesInput, signal: AbortSignal) {
    this.codeOwner(signal)
    return this.runtime.codeChanges(input, signal)
  }

  @Remote('explainChanges')
  explainChanges(input: ExplainInput, signal: AbortSignal) {
    this.codeOwner(signal)
    return this.runtime.explainChanges(input, signal)
  }

  @Remote('codeFile')
  codeFile(input: { topicId: string; file: string }, signal: AbortSignal) {
    this.codeOwner(signal)
    return this.runtime.codeFile(input.topicId, input.file)
  }

  /**
   * Register a feature's contribution to every Topic for the life of this service.
   * @param feature - the contribution.
   */
  protected feature(feature: TopicFeature): void {
    this.ctx.effect(() => this.runtime.register(feature), `citeciter: feature ${feature.name}`)
  }

  /**
   * Topic list of one source Session.
   * @param input - source and archive filter.
   * @param signal - stream lifetime.
   * @yields a baseline, then one frame per change.
   */
  @Remote({ name: 'topics', mode: 'stream' })
  async *topics(input: TopicsInput, signal: AbortSignal): AsyncGenerator<TopicsFrame> {
    await this.runtime.ready()
    yield* this.runtime.rows.follow(input, signal)
  }

  /** Find or create the Topic a draft goes to and prepare its quote; never sends. */
  @Remote('prepare')
  prepare(input: PrepareInput, signal: AbortSignal): Promise<PrepareResult> {
    return this.runtime.prepare(input, this.ctx.invocation?.peer, signal)
  }

  /**
   * Residency lease: the Topic agent stays resident while the stream is open, and is restored when cold.
   * @param input - the Topic to hold.
   * @param signal - lease lifetime; closing the stream releases the lease.
   * @yields `ready` once the agent is resident; the stream ends when the Topic is deleted.
   */
  @Remote({ name: 'attach', mode: 'stream' })
  async *attach(input: TopicInput, signal: AbortSignal): AsyncGenerator<AttachFrame> {
    const lease = await this.runtime.acquire(input.topicId, signal)
    try {
      yield { type: 'ready', topicId: input.topicId, restored: lease.restored }
      await aborted(AbortSignal.any([signal, lease.revoked]))
    } finally {
      lease.release()
    }
  }

  /** Run an explicit preset action with direct-send delivery in a Topic. */
  @Remote('deliver')
  deliver(input: DeliverInput, signal: AbortSignal): Promise<DeliverResult> {
    return this.runtime.deliver(input, signal)
  }

  /** Rename a Topic. */
  @Remote('rename')
  rename(input: RenameInput, _signal: AbortSignal): Promise<TopicResult> {
    return this.runtime.rename(input)
  }

  /** Archive or restore a Topic. */
  @Remote('archive')
  archive(input: ArchiveInput, _signal: AbortSignal): Promise<TopicResult> {
    return this.runtime.archive(input)
  }

  /** Delete a Topic's Citer-owned files. */
  @Remote('delete')
  async delete(input: DeleteInput, _signal: AbortSignal): Promise<DeleteResult> {
    try {
      return await this.runtime.delete(input)
    } catch (error: unknown) {
      if (error instanceof TopicDeletionError) return { deleted: false, state: error.state }
      throw error
    }
  }
}

/** Constructor a feature mixin extends. */
export type TopicRemoteClass = (new (...args: any[]) => TopicRemote) & { readonly inject: readonly string[] }

/** The served class: the Topic core plus one mixin per feature. */
export const CiteciterRemote = withReadAloud(withReasoning(withNotes(withProfile(withTeacher(withBoard(withMigration(withReader(TopicRemote))))))))
