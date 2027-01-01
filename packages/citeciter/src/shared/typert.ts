/**
 * Hand-written Typert descriptors of the `citeciter` Remote namespace, shared by the Host manifest (`../host/typert.ts`)
 * and the browser contribution (`../client/remote.ts`). Each method takes one JSON `input` parameter validated by a
 * strict codec, plus the cancellation signal. `SCHEMAS` and `METHODS` aggregate the Topic core lists and one list per
 * feature (`reader.ts`, ...); a feature adds its lists to the two spreads below and its decorated methods through a
 * Host mixin (`../host/remote.ts`).
 */
import type { InvocationDescriptor, TypertCodec } from '@deepseek-ai/dsh-typert-protocol'
import type { ZodType } from 'zod'
import { PACKAGE, SERVICE } from './ids.ts'
import {
  archiveInputSchema, attachFrameSchema, deleteInputSchema, deleteResultSchema, deliverInputSchema,
  deliverResultSchema, prepareInputSchema, prepareResultSchema, renameInputSchema, topicInputSchema,
  topicResultSchema, topicsFrameSchema, topicsInputSchema,
} from './protocol.ts'
import { BOARD_METHODS, BOARD_SCHEMAS } from './board.ts'
import { CODE_METHODS, CODE_SCHEMAS } from './code.ts'
import { PAPER_METHODS, PAPER_SCHEMAS } from './paper.ts'
import { NOTES_METHODS, NOTES_SCHEMAS } from './notes.ts'
import { READER_METHODS, READER_SCHEMAS } from './reader.ts'
import { READ_ALOUD_METHODS, READ_ALOUD_SCHEMAS } from './read-aloud.ts'
import { REASONING_METHODS, REASONING_SCHEMAS } from './reasoning.ts'
import { MIGRATION_METHODS, MIGRATION_SCHEMAS } from './migration.ts'
import { PROFILE_METHODS, PROFILE_SCHEMAS } from './profile.ts'
import type { MethodSpec } from './remote-spec.ts'
import { TEACHER_METHODS, TEACHER_SCHEMAS } from './teacher.ts'

export type { MethodSpec } from './remote-spec.ts'

/** Wire schemas of the Topic core. */
const TOPIC_SCHEMAS = {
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

/** Remote methods of the Topic core. */
const TOPIC_METHODS = {
  topics: { mode: 'stream', input: 'TopicsInput', result: 'TopicsFrame' },
  prepare: { mode: 'unary', input: 'PrepareInput', result: 'PrepareResult' },
  attach: { mode: 'stream', input: 'TopicInput', result: 'AttachFrame' },
  deliver: { mode: 'unary', input: 'DeliverInput', result: 'DeliverResult' },
  rename: { mode: 'unary', input: 'RenameInput', result: 'TopicResult' },
  archive: { mode: 'unary', input: 'ArchiveInput', result: 'TopicResult' },
  delete: { mode: 'unary', input: 'DeleteInput', result: 'DeleteResult' },
} as const satisfies Record<string, MethodSpec>

/** Every wire schema by its Typert type name (`<package>#<name>`). */
export const SCHEMAS = {
  ...TOPIC_SCHEMAS, ...READER_SCHEMAS, ...BOARD_SCHEMAS, ...TEACHER_SCHEMAS, ...MIGRATION_SCHEMAS, ...PROFILE_SCHEMAS,
  ...CODE_SCHEMAS, ...PAPER_SCHEMAS, ...NOTES_SCHEMAS, ...REASONING_SCHEMAS, ...READ_ALOUD_SCHEMAS,
} as const satisfies Record<string, ZodType>

/** Name of a registered wire schema. */
export type SchemaName = keyof typeof SCHEMAS

/** A method whose schema names resolve in {@link SCHEMAS}. */
type CheckedSpec = MethodSpec & { readonly input: SchemaName; readonly result: SchemaName }

/**
 * The `citeciter` namespace. The Host class composed in `../host/remote.ts` decorates exactly these methods. A name
 * must not collide with a member of the browser's Remote namespace service (`RESERVED_METHOD_NAMES`), or the client
 * fails to mount the namespace.
 */
export const METHODS = {
  ...TOPIC_METHODS, ...READER_METHODS, ...BOARD_METHODS, ...TEACHER_METHODS, ...MIGRATION_METHODS, ...PROFILE_METHODS,
  ...CODE_METHODS, ...PAPER_METHODS, ...NOTES_METHODS, ...REASONING_METHODS, ...READ_ALOUD_METHODS,
} as const satisfies Record<string, CheckedSpec>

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
 * Reject a name that two lists declare, because a later spread would silently replace the earlier entry.
 * @param kind - `schema` or `method`, for the message.
 * @param lists - the lists spread into one aggregate.
 */
function assertDisjoint(kind: string, lists: readonly object[]): void {
  const seen = new Set<string>()
  for (const name of lists.flatMap(list => Object.keys(list))) {
    if (seen.has(name)) throw new Error(`citeciter: ${kind} "${name}" is declared twice`)
    seen.add(name)
  }
}

assertDisjoint('schema', [TOPIC_SCHEMAS, READER_SCHEMAS, BOARD_SCHEMAS, TEACHER_SCHEMAS, MIGRATION_SCHEMAS, PROFILE_SCHEMAS, CODE_SCHEMAS, PAPER_SCHEMAS, NOTES_SCHEMAS, REASONING_SCHEMAS, READ_ALOUD_SCHEMAS])
assertDisjoint('method', [TOPIC_METHODS, READER_METHODS, BOARD_METHODS, TEACHER_METHODS, MIGRATION_METHODS, PROFILE_METHODS, CODE_METHODS, PAPER_METHODS, NOTES_METHODS, REASONING_METHODS, READ_ALOUD_METHODS])
for (const name of Object.keys(METHODS)) {
  if (RESERVED_METHOD_NAMES.includes(name)) throw new Error(`citeciter: method "${name}" collides with the Remote namespace service`)
}

/**
 * Strict codec whose parser factory returns the named schema.
 * @param name - registered schema name.
 * @returns the codec descriptor field.
 */
function strictCodec(name: SchemaName) {
  return { mode: 'strict' as const, typeSymbol: `${PACKAGE}#${name}`, create: () => SCHEMAS[name] }
}

/**
 * Result codec of one method. A `bytes` result travels as one Typert byte attachment under a `data` field: the
 * rc.4 browser carrier cannot restore a placeholder at the result root.
 * @param spec - the method.
 * @returns the codec descriptor field.
 */
function resultCodec(spec: CheckedSpec): TypertCodec {
  const codec = strictCodec(spec.result)
  if (spec.bytes !== true) return codec
  const schema = SCHEMAS[spec.result]
  return {
    ...codec,
    encode: (value, writeBytes) => ({ data: writeBytes(schema.parse(value) as Uint8Array, ['data']) }),
    // DSH 0.4.1 hands browser code a Blob where earlier hosts gave the Uint8Array; callers read it with `bytesOf`.
    decode: (value) => {
      const data = (value as { data?: unknown } | null)?.data
      return typeof Blob !== 'undefined' && data instanceof Blob ? data : schema.parse(data)
    },
  }
}

/**
 * Build the invocation descriptor of one method.
 * @param method - method name inside the namespace.
 * @param spec - mode and schema names.
 * @returns the descriptor the Typert registry and the browser contribution read.
 */
function describe(method: MethodName, spec: CheckedSpec): InvocationDescriptor {
  return {
    id: `${PACKAGE}#${SERVICE}/${method}`,
    service: SERVICE,
    namespace: SERVICE,
    method,
    ...spec.mode === 'stream' ? { mode: 'stream' as const } : {},
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: strictCodec(spec.input) }],
    cancellation: { parameter: 'signal' },
    result: resultCodec(spec),
  }
}

/** Descriptors of every method, in `METHODS` order. */
export const DESCRIPTORS: readonly InvocationDescriptor[] = Object.entries(METHODS)
  .map(([method, spec]) => describe(method as MethodName, spec))
