/**
 * Citer resource addresses, `dsh-resource://citeciter/<kind>/…`. The resource model admits one provider per protocol,
 * so Citer registers a single provider and routes each address by its first path segment to the module that owns the
 * kind: Topic leases here, documents in the reader, boards in the board module.
 */
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ResourceOpenContext, ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import type { RemoteError, RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import { RESOURCE_PROTOCOL } from '../shared/addresses.ts'

/** Value of each resource kind. A feature module adds its kind by declaration merging on this interface. */
export interface CiteciterResourceMap {
  topic: SessionReference
}

/** A resource kind, the first path segment of a Citer address. */
export type CiteciterResourceKind = Extract<keyof CiteciterResourceMap, string>

/** What `useResource<'citeciter'>(address).value` holds: the kind and that kind's value. */
export type CiteciterResource = {
  [K in CiteciterResourceKind]: { readonly kind: K; readonly value: CiteciterResourceMap[K] }
}[CiteciterResourceKind]

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface ResourceProtocolMap {
    citeciter: CiteciterResource
  }
}

/** Frame stream of one routed address, with the same contract as `ResourceProvider.open`. */
export type CiteciterRouteOpen<K extends CiteciterResourceKind> =
  (address: string, ctx: ResourceOpenContext) => AsyncIterable<RemoteResult<CiteciterResourceMap[K]>>

/** The protocol provider and the routes behind it. */
export interface CiteciterResources {
  /**
   * Serve every address of one kind. An address whose kind has no route yet stays `loading` until the route arrives.
   * @param kind - first path segment, such as `doc`.
   * @param open - frame stream of one address of that kind.
   * @returns disposer for the caller's `ctx.effect`.
   * @throws when the kind already has a route.
   */
  route<K extends CiteciterResourceKind>(kind: K, open: CiteciterRouteOpen<K>): () => void
  /** The single `citeciter` provider to register with `ctx.resources`. */
  readonly provider: ResourceProvider<'citeciter'>
}

/** Kinds the address grammar defines; any other first segment is an invalid address, not a missing route. */
const KNOWN_KINDS: ReadonlySet<string> = new Set(['topic', 'board', 'doc'])

const PREFIX = `dsh-resource://${RESOURCE_PROTOCOL}/`

/** Tab kind of a Topic's board (contracts §1); the board module registers the type. */
export const BOARD_TAB_KIND = 'citeciter-board'

/**
 * Address of a Topic's board tab.
 * @param topicId - the Topic Session id.
 * @returns `dsh-resource://citeciter/board/<encoded id>`.
 */
export function topicBoardAddress(topicId: string): string {
  return `${PREFIX}board/${encodeURIComponent(topicId)}`
}

/**
 * Read the kind of a Citer address.
 * @param address - any resource address.
 * @returns the first path segment when it is a known kind, else `undefined`.
 */
export function resourceKindOf(address: string): string | undefined {
  if (!address.startsWith(PREFIX)) return undefined
  const rest = address.slice(PREFIX.length)
  const end = rest.indexOf('/')
  const kind = end < 0 ? rest : rest.slice(0, end)
  return KNOWN_KINDS.has(kind) ? kind : undefined
}

/**
 * A failure frame of the Citer protocol.
 * @param message - diagnostic text shown by the tab's failure state.
 * @returns the frame.
 */
export async function resourceFailure(message: string): Promise<{ readonly ok: false; readonly error: RemoteError<'gateway/internal'> }> {
  // Keep the protocol's error machinery off the startup path. Every caller is an async resource generator.
  const { RemoteError } = await import('@deepseek-ai/dsh-typert-protocol')
  return { ok: false, error: new RemoteError('gateway/internal', message, {}) }
}

/** Route functions with their kinds erased, so one map holds them all. */
type AnyRoute = (address: string, ctx: ResourceOpenContext) => AsyncIterable<RemoteResult<unknown>>

/**
 * Create the provider and its route table.
 * @returns the provider with its `route` registration.
 */
export function createCiteciterResources(): CiteciterResources {
  const routes = new Map<string, AnyRoute>()
  const waiters = new Map<string, Set<() => void>>()

  /** Resolve with the route of `kind` once it exists, or `undefined` when `signal` aborts first. */
  function routeOf(kind: string, signal: AbortSignal): Promise<AnyRoute | undefined> {
    const present = routes.get(kind)
    if (present !== undefined || signal.aborted) return Promise.resolve(present)
    return new Promise((resolve) => {
      const waiting = waiters.get(kind) ?? new Set<() => void>()
      waiters.set(kind, waiting)
      const settle = (): void => {
        waiting.delete(settle)
        signal.removeEventListener('abort', settle)
        resolve(routes.get(kind))
      }
      waiting.add(settle)
      signal.addEventListener('abort', settle, { once: true })
    })
  }

  const provider: ResourceProvider<'citeciter'> = {
    protocol: RESOURCE_PROTOCOL,
    async *open(address, ctx) {
      const kind = resourceKindOf(address)
      if (kind === undefined) {
        yield resourceFailure(`citeciter: unknown resource address "${address}"`)
        return
      }
      const route = await routeOf(kind, ctx.signal)
      if (route === undefined || ctx.signal.aborted) return
      for await (const frame of route(address, ctx)) {
        // The route of `kind` yields that kind's value; the cast re-attaches the kind the map erased.
        yield frame.ok ? { ok: true, value: { kind, value: frame.value } as CiteciterResource } : frame
        if (ctx.signal.aborted) return
      }
    },
  }

  return {
    provider,
    route(kind, open) {
      if (routes.has(kind)) throw new Error(`citeciter: resource kind "${kind}" already has a route`)
      const erased = open as AnyRoute
      routes.set(kind, erased)
      for (const settle of [...waiters.get(kind) ?? []]) settle()
      return () => {
        if (routes.get(kind) === erased) routes.delete(kind)
      }
    },
  }
}
