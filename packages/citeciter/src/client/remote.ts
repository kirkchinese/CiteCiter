/** Browser Typert contribution and the typed `ctx.remote.citeciter` namespace, both derived from `METHODS`. */
import type { RemoteResult, RemoteStreamHandle, TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type { z } from 'zod'
import { PACKAGE } from '../shared/protocol.ts'
import { DESCRIPTORS, type MethodName, type METHODS, type SCHEMAS } from '../shared/typert.ts'

type MethodInput<M extends MethodName> = z.infer<(typeof SCHEMAS)[(typeof METHODS)[M]['input']]>
type MethodResult<M extends MethodName> = z.infer<(typeof SCHEMAS)[(typeof METHODS)[M]['result']]>

/** Methods of `ctx.remote.citeciter`: streams return a handle, unary calls a result. */
export type CiteciterRemoteNamespace = {
  readonly [M in MethodName]: (typeof METHODS)[M]['mode'] extends 'stream'
    ? (input: MethodInput<M>, signal?: AbortSignal) => RemoteStreamHandle<MethodResult<M>, never>
    : (input: MethodInput<M>, signal?: AbortSignal) => Promise<RemoteResult<MethodResult<M>>>
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespaceMap {
    citeciter: CiteciterRemoteNamespace
  }
}

/** Mounted by the Client plugin with `ctx.remote.$mount`. */
export const TYPERT_REMOTE: TypertRemoteContribution = {
  package: PACKAGE,
  descriptors: DESCRIPTORS,
}
