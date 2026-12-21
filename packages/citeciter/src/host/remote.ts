/**
 * The `citeciter` Remote service. This is the only module with decorators, so unit tests never import it; each method
 * delegates to a plain module. The method list matches `METHODS` in `../shared/typert.ts`.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { AgentHandle } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-data'
import type {} from '@deepseek-ai/dsh-session-persistence'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import {
  SERVICE, type ArchiveInput, type AttachFrame, type DeliverInput, type DeliverResult, type PrepareInput,
  type PrepareResult, type DeleteInput, type DeleteResult, type RenameInput, type TopicInput, type TopicResult,
  type TopicsFrame, type TopicsInput,
} from '../shared/protocol.ts'
import type { Config } from './config.ts'
import { TopicResidency } from './residency.ts'
import { topicAgentOptions, topicAgentSetup } from './topic-agent.ts'
import { TopicCatalog } from './topic-catalog.ts'
import { openTopicData } from './topic-session-data.ts'

/**
 * Reject a method the Topic runtime has not implemented yet.
 * @param method - method name.
 * @returns a rejected promise.
 */
function notImplemented(method: string): Promise<never> {
  return Promise.reject(new Error(`citeciter.${method} is not implemented`))
}

/**
 * Resolve when `signal` aborts.
 * @param signal - stream lifetime.
 * @returns a promise that settles on abort.
 */
function aborted(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) resolve()
    else signal.addEventListener('abort', () => { resolve() }, { once: true })
  })
}

/** Remote service owning every Topic agent this Host instance restores. */
export class CiteciterRemote extends TypertRemoteService {
  static inject = ['agents', 'sessionData', 'sessionPersistence', 'agentPresets', 'agentDefaultModel']

  private readonly catalog = new TopicCatalog()
  private readonly residency: TopicResidency<AgentHandle>

  /**
   * @param ctx - context inside the private persistence domain.
   * @param config - validated row configuration.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, SERVICE)
    this.residency = new TopicResidency<AgentHandle>({
      start: (topicId, signal) => this.restore(topicId, signal),
      stop: (_topicId, handle) => handle.dispose(),
      running: handle => handle.agent.status === 'running',
      schedule: (callback, delayMs) => {
        const timer = setTimeout(callback, delayMs)
        timer.unref()
        return () => { clearTimeout(timer) }
      },
      stopFailed: (topicId, error) => { ctx.logger.warn('disposing Topic %s failed: %s', topicId, error) },
    }, config.residencyGraceMs)
    ctx.effect(() => () => this.residency.close(), 'citeciter: resident Topics')
  }

  /**
   * Topic list of one source Session.
   * @param input - source and archive filter.
   * @param signal - stream lifetime.
   * @yields a baseline, then one frame per change.
   */
  @Remote({ name: 'topics', mode: 'stream' })
  async *topics(input: TopicsInput, signal: AbortSignal): AsyncGenerator<TopicsFrame> {
    yield* this.catalog.follow(input, signal)
  }

  /** Find or create the Topic a draft goes to. */
  @Remote('prepare')
  prepare(_input: PrepareInput, _signal: AbortSignal): Promise<PrepareResult> {
    return notImplemented('prepare')
  }

  /**
   * Residency lease: the Topic agent stays resident while the stream is open, and is restored when cold.
   * @param input - the Topic to hold.
   * @param signal - lease lifetime; closing the stream releases the lease.
   * @yields `ready` once the agent is resident.
   */
  @Remote({ name: 'attach', mode: 'stream' })
  async *attach(input: TopicInput, signal: AbortSignal): AsyncGenerator<AttachFrame> {
    const lease = await this.residency.acquire(input.topicId, signal)
    try {
      yield { type: 'ready', topicId: input.topicId, restored: lease.restored }
      await aborted(signal)
    } finally {
      lease.release()
    }
  }

  /** Run an explicit preset action in a Topic. */
  @Remote('deliver')
  deliver(_input: DeliverInput, _signal: AbortSignal): Promise<DeliverResult> {
    return notImplemented('deliver')
  }

  /** Rename a Topic. */
  @Remote('rename')
  rename(_input: RenameInput, _signal: AbortSignal): Promise<TopicResult> {
    return notImplemented('rename')
  }

  /** Archive or restore a Topic. */
  @Remote('archive')
  archive(_input: ArchiveInput, _signal: AbortSignal): Promise<TopicResult> {
    return notImplemented('archive')
  }

  /** Delete a Topic's Citer-owned files. */
  @Remote('delete')
  delete(_input: DeleteInput, _signal: AbortSignal): Promise<DeleteResult> {
    return notImplemented('delete')
  }

  /** Restore a cold Topic from Citer's root onto the host runtime. */
  private async restore(topicId: string, signal: AbortSignal): Promise<AgentHandle> {
    const id = SessionId(topicId)
    const { data } = await openTopicData(this.ctx.sessionPersistence, this.ctx.sessionData, id, signal)
    try {
      return await this.ctx.agents.createFromData(data, {
        mode: 'restore',
        agentOptions: topicAgentOptions(this.ctx),
        setup: topicAgentSetup(this.ctx, { fresh: false, statusChanged: () => { this.residency.statusChanged(topicId) } }),
      })
    } catch (error: unknown) {
      await data.close().catch((_closeFailed: unknown) => {
        // The restore failure stays primary when releasing the write handle fails too.
      })
      throw error
    }
  }
}
