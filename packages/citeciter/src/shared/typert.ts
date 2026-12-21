/**
 * Hand-written Typert descriptors of the `citeciter` Remote namespace, shared by the Host manifest (`../host/typert.ts`)
 * and the browser contribution (`../client/remote.ts`). Each method takes one JSON `input` parameter validated by a
 * strict codec, plus the cancellation signal; `METHODS` is the single list both faces and the Host class follow.
 */
import type { InvocationDescriptor } from '@deepseek-ai/dsh-typert-protocol'
import type { ZodType } from 'zod'
import {
  archiveInputSchema, attachFrameSchema, deliverInputSchema, deliverResultSchema, PACKAGE, prepareInputSchema,
  prepareResultSchema, deleteInputSchema, deleteResultSchema, renameInputSchema, SERVICE, topicInputSchema,
  topicResultSchema, topicsFrameSchema, topicsInputSchema,
} from './protocol.ts'

/** Every wire schema by its Typert type name (`<package>#<name>`). */
export const SCHEMAS = {
  TopicsInput: topicsInputSchema,
  TopicsFrame: topicsFrameSchema,
  PrepareInput: prepareInputSchema,
  PrepareResult: prepareResultSchema,
  TopicInput: topicInputSchema,
  AttachFrame: attachFrameSchema,
  DeliverInput: deliverInputSchema,
  DeliverResult: deliverResultSchema,
  RenameInput: renameInputSchema,
  ArchiveInput: archiveInputSchema,
  TopicResult: topicResultSchema,
  DeleteInput: deleteInputSchema,
  DeleteResult: deleteResultSchema,
} as const satisfies Record<string, ZodType>

/** Name of a registered wire schema. */
export type SchemaName = keyof typeof SCHEMAS

/** One Remote method: unary calls resolve once, streams yield frames until cancelled. */
export interface MethodSpec {
  readonly mode: 'unary' | 'stream'
  readonly input: SchemaName
  readonly result: SchemaName
}

/**
 * The `citeciter` namespace. The Host class in `../host/remote.ts` decorates exactly these methods. A name must not
 * collide with a member of the browser's Remote namespace service (`RESERVED_METHOD_NAMES`), or the client fails to
 * mount the namespace.
 */
export const METHODS = {
  topics: { mode: 'stream', input: 'TopicsInput', result: 'TopicsFrame' },
  prepare: { mode: 'unary', input: 'PrepareInput', result: 'PrepareResult' },
  attach: { mode: 'stream', input: 'TopicInput', result: 'AttachFrame' },
  deliver: { mode: 'unary', input: 'DeliverInput', result: 'DeliverResult' },
  rename: { mode: 'unary', input: 'RenameInput', result: 'TopicResult' },
  archive: { mode: 'unary', input: 'ArchiveInput', result: 'TopicResult' },
  delete: { mode: 'unary', input: 'DeleteInput', result: 'DeleteResult' },
} as const satisfies Record<string, MethodSpec>

/**
 * Members of `RemoteNamespaceService` and its Cordis `Service` base in `@deepseek-ai/dsh-api-gateway` 0.3.0-rc.4
 * (`REMOTE_NAMESPACE_FIELDS` and the prototype), which a method name must avoid.
 */
export const RESERVED_METHOD_NAMES: readonly string[] = [
  'ctx', 'empty', 'invokeRemote', 'methods', 'name', 'namespace', 'has', 'install', 'installDirect', 'installScoped',
  'remove', 'assertMethodAvailable', 'constructor', 'start', 'stop', 'fork', 'extend', 'config',
]

/** Name of a Remote method. */
export type MethodName = keyof typeof METHODS

/**
 * Strict codec whose parser factory returns the named schema.
 * @param name - registered schema name.
 * @returns the codec descriptor field.
 */
function strictCodec(name: SchemaName) {
  return { mode: 'strict' as const, typeSymbol: `${PACKAGE}#${name}`, create: () => SCHEMAS[name] }
}

/**
 * Build the invocation descriptor of one method.
 * @param method - method name inside the namespace.
 * @param spec - mode and schema names.
 * @returns the descriptor the Typert registry and the browser contribution read.
 */
function describe(method: MethodName, spec: MethodSpec): InvocationDescriptor {
  return {
    id: `${PACKAGE}#${SERVICE}/${method}`,
    service: SERVICE,
    namespace: SERVICE,
    method,
    ...spec.mode === 'stream' ? { mode: 'stream' as const } : {},
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: strictCodec(spec.input) }],
    cancellation: { parameter: 'signal' },
    result: strictCodec(spec.result),
  }
}

/** Descriptors of every method, in `METHODS` order. */
export const DESCRIPTORS: readonly InvocationDescriptor[] = Object.entries(METHODS)
  .map(([method, spec]) => describe(method as MethodName, spec))
