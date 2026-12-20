interface PollTarget {
  show(): void
  hide(): void
  running(): boolean
  generation(): number | undefined
  refreshActive(generation: number): Promise<void>
  refreshTopics(): Promise<void>
  fail(error: unknown, generation: number): void
}

/** All mounted surfaces share one timer or one in-flight read, never both. */
export function createCompanionPoll(
  page: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> | undefined,
  target: PollTarget,
) {
  const consumers = new Set<() => void>()
  let disposed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let busy = false
  let remaining = 6
  const awake = () => consumers.size > 0 && !page?.hidden

  function schedule() {
    if (!awake() || busy || timer !== undefined) return
    timer = setTimeout(tick, target.running() ? 250 : 700)
  }

  async function tick() {
    timer = undefined
    if (!awake() || busy) return
    busy = true
    const generation = target.generation()
    try {
      if (generation === undefined) return
      await target.refreshActive(generation)
      if (awake() && generation === target.generation() && --remaining <= 0) {
        remaining = 6
        await target.refreshTopics()
      }
    } catch (error) {
      if (generation !== undefined) target.fail(error, generation)
    } finally {
      busy = false
      schedule()
    }
  }

  function cancel() {
    clearTimeout(timer)
    timer = undefined
  }

  function visibilityChanged() {
    cancel()
    if (!awake()) return
    // A read already in flight can satisfy the resume without another get.
    remaining = 1
    if (!busy) void tick()
  }
  page?.addEventListener('visibilitychange', visibilityChanged)

  return {
    get visible() { return consumers.size > 0 },
    retainVisible() {
      if (disposed) return () => {}
      const release = () => {
        if (!consumers.delete(release) || consumers.size > 0) return
        cancel()
        target.hide()
      }
      consumers.add(release)
      if (consumers.size === 1) {
        remaining = 6
        target.show()
        schedule()
      }
      return release
    },
    dispose() {
      disposed = true
      consumers.clear()
      cancel()
      page?.removeEventListener('visibilitychange', visibilityChanged)
    },
  }
}
