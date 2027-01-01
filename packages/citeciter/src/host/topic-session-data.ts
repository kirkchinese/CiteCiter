/**
 * Host adaptation: Topic Session data. Events stay in memory and are stored through one write handle of Citer's
 * private JSONL backend, while state reads go to the HOST `sessionData` service the data is bound to, so every
 * host-registered State and projection serves the Topic. Mirrors `@deepseek-ai/dsh-session-data-persisted`
 * (`createData`/`openWrite`, `flush`/`close`, `fork`). Only a fork stores through the host root, because its child is
 * an ordinary conversation; it takes the host service as code outside Citer's domain sees it, since the same service
 * called from inside the domain stores through Citer's backend.
 */
import { HarnessError } from '@deepseek-ai/dsh-error'
import { buildSessionHeader, checkSessionLog, interruptedTurnClosers } from '@deepseek-ai/dsh-session'
import type { CheckSessionLogResult, SessionEvent, SessionHeaderMeta, SessionId } from '@deepseek-ai/dsh-session'
import { buildForkCreation, ReadonlyArraySessionData, SESSION_DATA_SERVICE_UNAVAILABLE } from '@deepseek-ai/dsh-session-data'
import type { SessionData, SessionDataService, SessionForkOptions } from '@deepseek-ai/dsh-session-data'
import type { SessionHandle, SessionPersistence } from '@deepseek-ai/dsh-session-persistence'

/** Where a branch of a Topic goes, and where its failure is told. */
export interface TopicForkHost {
  /** The host `sessionData` service bound outside Citer's persistence domain, if it is loaded. */
  sessionData(): SessionDataService | undefined
  /**
   * The stored working directory of a conversation, if it can be read. DSH attaches a branch to the Workspace of the
   * Topic's conversation only when the branch's cwd is that Workspace's folder, and a Topic's own cwd can differ (a
   * working directory changed before the Topic, an old Topic converted from alpha.3).
   */
  cwdOf(sessionId: SessionId): Promise<string | undefined>
  /** Host log for a failed fork, which DSH's client drops without a word. */
  warn(message: string): void
}

/** Writable Topic data owning one write handle of Citer's backend. */
export class TopicSessionData extends ReadonlyArraySessionData implements SessionData {
  readonly #handle: SessionHandle
  #storedCount: number
  #queue: Promise<void> = Promise.resolve()
  #closing: Promise<void> | undefined
  readonly #host: TopicForkHost

  /**
   * @param log - validated log; the data takes ownership of `log.events`.
   * @param service - the HOST `sessionData` service whose State Map serves this data.
   * @param handle - owned write handle of Citer's backend, released by {@link close}.
   * @param storedCount - number of leading events the handle already stores.
   * @param host - where a fork goes.
   */
  constructor(log: CheckSessionLogResult, service: SessionDataService, handle: SessionHandle, storedCount: number, host: TopicForkHost) {
    super(log, service)
    this.#handle = handle
    this.#storedCount = storedCount
    this.#host = host
  }

  protected override get writable(): boolean {
    return true
  }

  /**
   * Store the buffered prefix the handle has not received (construction and resume markers). The Agent Loop calls
   * this before store entry; later events reach the handle through the backend's `session/event` route.
   */
  override flush(): Promise<void> {
    return this.#serial(async () => {
      const suffix = this.events.slice(this.#storedCount)
      if (suffix.length > 0) await this.#handle.append(suffix)
      this.#storedCount += suffix.length
    })
  }

  override close(): Promise<void> {
    return this.#closing ??= this.#serial(() => this.#handle.close())
  }

  /**
   * DSH's "Branch into a new conversation" under a Topic answer: the child is an ordinary conversation in the host root,
   * as the button says. Its header keeps only the cwd of the Topic's conversation (no `side` origin, no
   * `parentSession`), and its whole history is written there, so it never reads Citer's root and survives without Citer.
   * A subagent that inherits the Topic's history comes this way too. Like every subagent of a Topic it is stored in the
   * host root with the lineage and folder DSH gave it, and the exclusions know it by that lineage.
   */
  override async fork(childId: SessionId, options: SessionForkOptions): Promise<SessionData> {
    try {
      const target = this.#host.sessionData()
      if (target === undefined) throw new HarnessError('the host sessionData service is not loaded', SESSION_DATA_SERVICE_UNAVAILABLE)
      const source = options.meta?.origin === 'subagent' ? undefined : this.header.parentSession
      const cwd = source === undefined ? undefined : await this.#host.cwdOf(source)
      const { header, options: creation } = buildForkCreation(this, childId, cwd === undefined ? options : { ...options, meta: { ...options.meta, cwd } })
      // Without `parentSource`: the parent is a Topic in Citer's root, which the host backend cannot read (DSH 0.4 reads
      // the shared prefix from the parent). The host then stores nothing at creation, and the agent's first flush writes
      // the whole seeded log, inherited marker included.
      const { parentSource: _readFromCiterRoot, ...stored } = creation
      return await target.create(header, stored)
    } catch (error: unknown) {
      this.#host.warn(`could not branch Topic ${this.header.id} at event ${options.at}: ${String(error)}`)
      throw error
    }
  }

  #serial(operation: () => Promise<void>): Promise<void> {
    const run = this.#queue.then(operation)
    this.#queue = run.then(() => undefined, () => undefined)
    return run
  }
}

/**
 * Create a new Topic log in Citer's root. The JSONL backend materializes it with the first stored event, so the
 * returned data must go straight to `createFromData({ mode: 'create' })`.
 * @param persistence - Citer's backend.
 * @param service - the host `sessionData` service.
 * @param id - new Topic Session id.
 * @param meta - header fields (cwd, parentSession, origin, agentPreset).
 * @param host - where a fork goes.
 * @returns writable data owning the write handle.
 */
export async function createTopicData(
  persistence: SessionPersistence,
  service: SessionDataService,
  id: SessionId,
  meta: SessionHeaderMeta,
  host: TopicForkHost,
): Promise<TopicSessionData> {
  const header = buildSessionHeader(id, meta)
  const log = checkSessionLog(id, header, undefined, undefined, 'snapshot')
  const handle = await persistence.create(log.header, { inheritedEventCount: log.inheritedEventCount })
  return new TopicSessionData(log, service, handle, 0, host)
}

/**
 * Open a stored Topic for writing: read it, close an interrupted final turn, and store the closers.
 * @param persistence - Citer's backend.
 * @param service - the host `sessionData` service.
 * @param id - stored Topic Session id.
 * @param host - where a fork goes.
 * @param signal - optional cancellation.
 * @returns writable data owning the write handle, its events (owned by the data; read them, never change them),
 *   and the number of closers written.
 */
export async function openTopicData(
  persistence: SessionPersistence,
  service: SessionDataService,
  id: SessionId,
  host: TopicForkHost,
  signal?: AbortSignal,
): Promise<{ data: TopicSessionData; events: readonly SessionEvent[]; closers: number }> {
  const handle = await persistence.open(id, 'write', signal === undefined ? {} : { signal })
  try {
    const read = await handle.read(0, undefined, signal === undefined ? {} : { signal })
    signal?.throwIfAborted()
    const closers = interruptedTurnClosers(read.events)
    const log = checkSessionLog(id, structuredClone(handle.header), [...read.events, ...closers], handle.inheritedEventCount, read.eventState)
    if (closers.length > 0) await handle.append(closers)
    return { data: new TopicSessionData(log, service, handle, log.events.length, host), events: log.events, closers: closers.length }
  } catch (error: unknown) {
    await handle.close().catch((_closeError: unknown) => {
      // The open failure stays primary when releasing the write handle fails too.
    })
    throw error
  }
}
