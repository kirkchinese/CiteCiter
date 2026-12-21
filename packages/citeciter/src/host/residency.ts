/**
 * Residency of Topic agents. A Topic is resident while a lease holds it (an open tab's `attach` stream) or a turn
 * runs; otherwise it is disposed after a grace period and lives only in Citer's root until the next lease restores it.
 * The module is free of DSH imports: the Host supplies agent start/stop through {@link ResidencyDriver}.
 */

/** Operations the residency needs from the agent runtime. */
export interface ResidencyDriver<Handle> {
  /** Restore the agent of a cold Topic. Rejects when the Topic cannot be opened or `signal` aborts. */
  readonly start: (topicId: string, signal: AbortSignal) => Promise<Handle>
  /** Dispose a resident agent and resolve once it settled. */
  readonly stop: (topicId: string, handle: Handle) => Promise<void>
  /** Whether the agent runs a turn now. */
  readonly running: (handle: Handle) => boolean
  /** Arm a one-shot callback and return its canceller. */
  readonly schedule: (callback: () => void, delayMs: number) => () => void
  /** Report a failed stop; residency continues. */
  readonly stopFailed: (topicId: string, error: unknown) => void
}

/** One held lease. */
export interface ResidencyLease<Handle> {
  readonly handle: Handle
  /** Whether this lease restored a cold Topic. */
  readonly restored: boolean
  /** Release the lease; later calls do nothing. */
  readonly release: () => void
}

interface Entry<Handle> {
  handle: Handle | undefined
  starting: Promise<Handle> | undefined
  stopping: Promise<void> | undefined
  leases: number
  cancelGrace: (() => void) | undefined
}

/** Error of a lease requested after {@link TopicResidency.close}. */
export class ResidencyClosedError extends Error {
  override readonly name = 'ResidencyClosedError'
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

/** Lease-counted residency of every Topic agent one Host instance owns. */
export class TopicResidency<Handle> {
  readonly #driver: ResidencyDriver<Handle>
  readonly #graceMs: number
  readonly #entries = new Map<string, Entry<Handle>>()
  #closed = false

  /**
   * @param driver - agent operations.
   * @param graceMs - delay before an unleased, idle agent is disposed; 0 disposes at once.
   */
  constructor(driver: ResidencyDriver<Handle>, graceMs: number) {
    this.#driver = driver
    this.#graceMs = graceMs
  }

  /**
   * Hold a Topic resident, restoring it when cold. Concurrent leases share one restore.
   * @param topicId - Topic to hold.
   * @param signal - lease lifetime; an abort before the agent is resident rejects and holds nothing.
   * @returns the lease; release it when the holder goes away.
   */
  async acquire(topicId: string, signal: AbortSignal): Promise<ResidencyLease<Handle>> {
    if (this.#closed) throw new ResidencyClosedError('Topic residency is closed')
    const entry = this.#entry(topicId)
    entry.leases++
    this.#cancelGrace(entry)
    let released = false
    const release = (): void => {
      if (released) return
      released = true
      entry.leases--
      this.#settle(topicId, entry)
    }
    try {
      const { handle, restored } = await this.#resident(topicId, entry, signal)
      return { handle, restored, release }
    } catch (error: unknown) {
      release()
      throw error
    }
  }

  /**
   * Take over an agent created elsewhere (a new Topic); without a lease it is disposed after the grace period.
   * @param topicId - the new Topic.
   * @param handle - its resident agent.
   */
  adopt(topicId: string, handle: Handle): void {
    const entry = this.#entry(topicId)
    if (entry.handle !== undefined || entry.starting !== undefined) throw new Error(`Topic "${topicId}" is already resident`)
    entry.handle = handle
    this.#settle(topicId, entry)
  }

  /**
   * Re-evaluate one Topic after its agent started or finished a turn.
   * @param topicId - the Topic whose agent status changed.
   */
  statusChanged(topicId: string): void {
    const entry = this.#entries.get(topicId)
    if (entry !== undefined) this.#settle(topicId, entry)
  }

  /**
   * Resident agent of a Topic.
   * @param topicId - Topic id.
   * @returns the handle, or `undefined` while cold, starting or stopping.
   */
  get(topicId: string): Handle | undefined {
    return this.#entries.get(topicId)?.handle
  }

  /** Number of Topics with an entry (resident, starting, stopping or leased). */
  get size(): number {
    return this.#entries.size
  }

  /** Refuse new leases and dispose every resident agent. */
  async close(): Promise<void> {
    this.#closed = true
    await Promise.all([...this.#entries].map(async ([topicId, entry]) => {
      this.#cancelGrace(entry)
      if (entry.starting !== undefined) {
        await entry.starting.catch((_startFailed: unknown) => {
          // The lease that started it already received this failure.
        })
      }
      await this.#stop(topicId, entry)
      if (entry.stopping !== undefined) await entry.stopping
    }))
  }

  #entry(topicId: string): Entry<Handle> {
    let entry = this.#entries.get(topicId)
    if (entry === undefined) {
      entry = { handle: undefined, starting: undefined, stopping: undefined, leases: 0, cancelGrace: undefined }
      this.#entries.set(topicId, entry)
    }
    return entry
  }

  async #resident(topicId: string, entry: Entry<Handle>, signal: AbortSignal): Promise<{ handle: Handle; restored: boolean }> {
    for (;;) {
      signal.throwIfAborted()
      if (entry.stopping !== undefined) {
        await entry.stopping
        continue
      }
      if (entry.handle !== undefined) return { handle: entry.handle, restored: false }
      if (entry.starting !== undefined) {
        try {
          return { handle: await entry.starting, restored: false }
        } catch (error: unknown) {
          // Another lease's abort cancelled the shared restore; this lease is still wanted, so restore again.
          if (signal.aborted || !isAbort(error)) throw error
          continue
        }
      }
      const starting = this.#driver.start(topicId, signal)
      entry.starting = starting
      try {
        const handle = await starting
        entry.handle = handle
        return { handle, restored: true }
      } finally {
        if (entry.starting === starting) entry.starting = undefined
      }
    }
  }

  #cancelGrace(entry: Entry<Handle>): void {
    entry.cancelGrace?.()
    entry.cancelGrace = undefined
  }

  /** Dispose an unleased idle agent after the grace period, and forget an entry that holds nothing. */
  #settle(topicId: string, entry: Entry<Handle>): void {
    this.#cancelGrace(entry)
    if (entry.leases > 0 || entry.starting !== undefined || entry.stopping !== undefined) return
    const handle = entry.handle
    if (handle === undefined) {
      this.#entries.delete(topicId)
      return
    }
    if (this.#driver.running(handle)) return
    if (this.#graceMs === 0 || this.#closed) {
      void this.#stop(topicId, entry)
      return
    }
    entry.cancelGrace = this.#driver.schedule(() => {
      entry.cancelGrace = undefined
      if (entry.leases === 0 && entry.handle === handle && !this.#driver.running(handle)) void this.#stop(topicId, entry)
    }, this.#graceMs)
  }

  async #stop(topicId: string, entry: Entry<Handle>): Promise<void> {
    this.#cancelGrace(entry)
    const handle = entry.handle
    if (handle === undefined) return
    entry.handle = undefined
    const stopping = this.#driver.stop(topicId, handle).catch((error: unknown) => {
      this.#driver.stopFailed(topicId, error)
    })
    entry.stopping = stopping
    await stopping
    if (entry.stopping === stopping) entry.stopping = undefined
    if (entry.leases === 0 && entry.handle === undefined && entry.starting === undefined && this.#entries.get(topicId) === entry) {
      this.#entries.delete(topicId)
    }
  }
}
