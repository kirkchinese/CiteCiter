/**
 * Host adaptation: Topic Session data. Events stay in memory and are stored through one write handle of Citer's
 * private JSONL backend, while state reads go to the HOST `sessionData` service the data is bound to, so every
 * host-registered State and projection serves the Topic. Mirrors `@deepseek-ai/dsh-session-data-persisted`
 * (`createData`/`openWrite`, `flush`/`close`) without its fork, which would store through the host root.
 */
import { HarnessError } from '@deepseek-ai/dsh-error'
import { buildSessionHeader, checkSessionLog, interruptedTurnClosers } from '@deepseek-ai/dsh-session'
import type { CheckSessionLogResult, SessionEvent, SessionHeaderMeta, SessionId } from '@deepseek-ai/dsh-session'
import { ReadonlyArraySessionData, SESSION_DATA_SERVICE_UNAVAILABLE } from '@deepseek-ai/dsh-session-data'
import type { SessionData, SessionDataService, SessionForkOptions } from '@deepseek-ai/dsh-session-data'
import type { SessionHandle, SessionPersistence } from '@deepseek-ai/dsh-session-persistence'

/** Writable Topic data owning one write handle of Citer's backend. */
export class TopicSessionData extends ReadonlyArraySessionData implements SessionData {
  readonly #handle: SessionHandle
  #storedCount: number
  #queue: Promise<void> = Promise.resolve()
  #closing: Promise<void> | undefined

  /**
   * @param log - validated log; the data takes ownership of `log.events`.
   * @param service - the HOST `sessionData` service whose State Map serves this data.
   * @param handle - owned write handle of Citer's backend, released by {@link close}.
   * @param storedCount - number of leading events the handle already stores.
   */
  constructor(log: CheckSessionLogResult, service: SessionDataService, handle: SessionHandle, storedCount: number) {
    super(log, service)
    this.#handle = handle
    this.#storedCount = storedCount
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

  /** Topics never fork through the host `sessionData` service: its `create` would store in the host root. */
  override fork(_childId: SessionId, _options: SessionForkOptions): Promise<SessionData> {
    return Promise.reject(new HarnessError(`Topic "${this.header.id}" does not fork`, SESSION_DATA_SERVICE_UNAVAILABLE))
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
 * @returns writable data owning the write handle.
 */
export async function createTopicData(
  persistence: SessionPersistence,
  service: SessionDataService,
  id: SessionId,
  meta: SessionHeaderMeta,
): Promise<TopicSessionData> {
  const header = buildSessionHeader(id, meta)
  const log = checkSessionLog(id, header, undefined, undefined, 'snapshot')
  const handle = await persistence.create(log.header, { inheritedEventCount: log.inheritedEventCount })
  return new TopicSessionData(log, service, handle, 0)
}

/**
 * Open a stored Topic for writing: read it, close an interrupted final turn, and store the closers.
 * @param persistence - Citer's backend.
 * @param service - the host `sessionData` service.
 * @param id - stored Topic Session id.
 * @param signal - optional cancellation.
 * @returns writable data owning the write handle, its events (owned by the data; read them, never change them),
 *   and the number of closers written.
 */
export async function openTopicData(
  persistence: SessionPersistence,
  service: SessionDataService,
  id: SessionId,
  signal?: AbortSignal,
): Promise<{ data: TopicSessionData; events: readonly SessionEvent[]; closers: number }> {
  const handle = await persistence.open(id, 'write', signal === undefined ? {} : { signal })
  try {
    const read = await handle.read(0, undefined, signal === undefined ? {} : { signal })
    signal?.throwIfAborted()
    const closers = interruptedTurnClosers(read.events)
    const log = checkSessionLog(id, structuredClone(handle.header), [...read.events, ...closers], handle.inheritedEventCount, read.eventState)
    if (closers.length > 0) await handle.append(closers)
    return { data: new TopicSessionData(log, service, handle, log.events.length), events: log.events, closers: closers.length }
  } catch (error: unknown) {
    await handle.close().catch((_closeError: unknown) => {
      // The open failure stays primary when releasing the write handle fails too.
    })
    throw error
  }
}
