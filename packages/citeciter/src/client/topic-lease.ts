/**
 * Topic tab resources (`dsh-resource://citeciter/topic/<id>`): hold the Host residency lease (`attach`), then retain
 * the resident Session for the tab. The lease is a reconnecting stream; each generation re-establishes residency after
 * a carrier loss or a Host restart. Verified in a real host by the S0 spike.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { RemoteStreamItem } from '@deepseek-ai/dsh-api-gateway/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { parseTopicAddress, RESOURCE_PROTOCOL } from '../shared/addresses.ts'
import type { AttachFrame } from '../shared/protocol.ts'
import { carrierLost, failureText } from './streams.ts'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    citeciter: unknown
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface ResourceProtocolMap {
    citeciter: SessionReference
  }
}

function failure(message: string): { readonly ok: false; readonly error: RemoteError<'gateway/internal'> } {
  return { ok: false, error: new RemoteError('gateway/internal', message, {}) }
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
 * Resource provider of Topic addresses.
 * @param ctx - Client context injecting `remote.citeciter` and `sessions`.
 * @returns the provider to register with `ctx.resources`.
 */
export function topicResourceProvider(ctx: Context): ResourceProvider<'citeciter'> {
  return {
    protocol: RESOURCE_PROTOCOL,
    async *open(address, { signal }) {
      const topicId = parseTopicAddress(address)
      if (topicId === undefined) {
        yield failure(`citeciter: invalid Topic address "${address}"`)
        return
      }
      if (signal.aborted) return
      const id = topicId as SessionId
      const lease = ctx.remote.$stream<AttachFrame>({
        name: `citeciter lease ${topicId}`,
        open: generationSignal => ctx.remote.citeciter.attach({ topicId }, generationSignal),
        ended: () => carrierLost('citeciter lease ended'),
      })
      const onAbort = (): void => { void lease.dispose() }
      signal.addEventListener('abort', onAbort, { once: true })
      const frames = lease[Symbol.asyncIterator]()
      let reference: SessionReference | undefined
      try {
        let first: IteratorResult<RemoteStreamItem<AttachFrame>>
        try {
          first = await frames.next()
        } catch (error: unknown) {
          yield failure(`citeciter: Topic unavailable: ${failureText(error)}`)
          return
        }
        if (first.done === true || signal.aborted) return
        first.value.accept()
        if (!(await sessionListed(ctx, id, signal))) return
        reference = ctx.sessions.retain(id, { source: 'citeciter', facets: { conversation: true }, signal })
        yield { ok: true, value: reference }
        // Later generations follow a carrier loss; accepting them keeps the lease reconnecting.
        for (;;) {
          const next = await frames.next()
          if (next.done === true || signal.aborted) break
          next.value.accept()
        }
      } catch (error: unknown) {
        if (!signal.aborted) yield failure(`citeciter: Topic lease failed: ${failureText(error)}`)
      } finally {
        signal.removeEventListener('abort', onAbort)
        reference?.release()
        await lease.dispose()
      }
    },
  }
}
