/**
 * The `topic` resource route (`dsh-resource://citeciter/topic/<id>`): hold the Host residency lease (`attach`), then
 * retain the resident Session for the tab. The lease is a reconnecting stream; each generation re-establishes
 * residency after a carrier loss or a Host restart. Verified in a real host by the S0 spike.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { RemoteStreamItem } from '@deepseek-ai/dsh-api-gateway/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { parseTopicAddress } from '../shared/addresses.ts'
import type { AttachFrame } from '../shared/protocol.ts'
import type { NewCallWatch } from './new-calls.ts'
import { resourceFailure, type CiteciterRouteOpen } from './resources.ts'
import { carrierLost, failureText } from './streams.ts'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    /** Topic tabs; a Session retained under this source is a Citer Topic. */
    citeciter: unknown
    /** Short holds of a source conversation while Citer puts a quote in its composer. */
    citeciterSource: unknown
  }
}

/**
 * Resolve once the Client Session list carries `id`, which `sessions.retain` requires.
 * @param ctx - Client context injecting `sessions`.
 * @param id - Topic Session id.
 * @param signal - optional cancellation; resolves `false` on abort.
 * @returns whether the Session is listed.
 */
export function sessionListed(ctx: Context, id: SessionId, signal?: AbortSignal): Promise<boolean> {
  const { list } = ctx.sessions
  if (list.getSnapshot().byId[id] !== undefined) return Promise.resolve(true)
  return new Promise((resolve) => {
    const finish = (value: boolean): void => {
      unsubscribe()
      signal?.removeEventListener('abort', aborted)
      resolve(value)
    }
    const aborted = (): void => { finish(false) }
    const unsubscribe = list.subscribe(() => {
      if (list.getSnapshot().byId[id] !== undefined) finish(true)
    })
    signal?.addEventListener('abort', aborted, { once: true })
  })
}

/**
 * Reopen a follow DSH gave up with `session/not-found`: after a carrier loss it can reach the Host before the lease
 * restored the Topic, and stays failed while a reference lives. A new reference runs `open()` again, once per lease
 * generation, so a repeated failure waits for the next one.
 * @returns `generation()` for every later lease generation, and `dispose()`.
 */
export function followKeeper(ctx: Context, reference: SessionReference, signal: AbortSignal): { generation(): void; dispose(): void } {
  const session = reference.binding.session
  let generation = 0
  let tried = -1
  const reopen = (): void => {
    const { openState, openError } = session.getSnapshot()
    if (signal.aborted || openState !== 'error' || (openError as { code?: unknown } | null)?.code !== 'session/not-found' || tried === generation) return
    tried = generation
    void ctx.sessions.using(reference.sessionId, { source: 'citeciter', facets: { conversation: true }, signal }, held => held.ready)
      .catch((_reopenFailed: unknown) => { /* The next lease generation tries again. */ })
  }
  return {
    generation() { generation++; reopen() },
    dispose: session.subscribe(reopen),
  }
}

/**
 * Route of Topic addresses: lease first, then retain; a failure is always a frame.
 * @param ctx - Client context injecting `remote.citeciter` and `sessions`.
 * @param calls - loads the watcher of the Topic's new calls, which watches while the lease holds the Topic.
 * @returns the route to register for the `topic` kind.
 */
export function topicRoute(ctx: Context, calls?: () => Promise<NewCallWatch>): CiteciterRouteOpen<'topic'> {
  return async function* openTopic(address, { signal }) {
    const topicId = parseTopicAddress(address)
    if (topicId === undefined) {
      yield resourceFailure(`citeciter: invalid Topic address "${address}"`)
      return
    }
    if (signal.aborted) return
    const id = topicId as SessionId
    // Loads while the lease attaches, so the watcher takes the first window of the Topic as its history.
    const watcher = calls?.()
    const lease = ctx.remote.$stream<AttachFrame>({
      name: `citeciter lease ${topicId}`,
      open: generationSignal => ctx.remote.citeciter.attach({ topicId }, generationSignal),
      ended: () => carrierLost('citeciter lease ended'),
    })
    const onAbort = (): void => { void lease.dispose() }
    signal.addEventListener('abort', onAbort, { once: true })
    const frames = lease[Symbol.asyncIterator]()
    let reference: SessionReference | undefined
    let keeper: ReturnType<typeof followKeeper> | undefined
    let unwatch: (() => void) | undefined
    let ended = false
    try {
      let first: IteratorResult<RemoteStreamItem<AttachFrame>>
      try {
        first = await frames.next()
      } catch (error: unknown) {
        yield resourceFailure(`citeciter: Topic unavailable: ${failureText(error)}`)
        return
      }
      if (first.done === true || signal.aborted) return
      first.value.accept()
      if (!(await sessionListed(ctx, id, signal))) return
      reference = ctx.sessions.retain(id, { source: 'citeciter', facets: { conversation: true }, signal })
      keeper = followKeeper(ctx, reference, signal)
      const { binding } = reference
      void watcher?.then((watch) => { if (!ended) unwatch = watch.watch(topicId, binding) })
        .catch((_unloaded: unknown) => { /* Without the chunk nothing opens by itself; the rows still do. */ })
      yield { ok: true, value: reference }
      // Later generations follow a carrier loss; accepting them keeps the lease reconnecting.
      for (;;) {
        const next = await frames.next()
        if (next.done === true || signal.aborted) break
        next.value.accept()
        keeper.generation()
      }
    } catch (error: unknown) {
      if (!signal.aborted) yield resourceFailure(`citeciter: Topic lease failed: ${failureText(error)}`)
    } finally {
      ended = true
      signal.removeEventListener('abort', onAbort)
      unwatch?.()
      keeper?.dispose()
      reference?.release()
      await lease.dispose()
    }
  }
}
