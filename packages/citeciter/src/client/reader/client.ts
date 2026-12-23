import type { Context } from '@deepseek-ai/cordis'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { z } from 'zod'
import type { PAPER_METHODS, PAPER_SCHEMAS, PaperFrame } from '../../shared/paper.ts'
import type { ReaderInput, ReaderMethod, ReaderResult } from '../../shared/reader.ts'
import type { CiterClientHost } from '../host-seams.ts'
import type {} from '../remote.ts'
import { carrierLost } from '../streams.ts'

type EventName = 'library' | 'readerFollow'
type Unary = Exclude<ReaderMethod, EventName>
type PaperUnary = Exclude<keyof typeof PAPER_METHODS, 'paperFollow'>
type PaperIn<K extends keyof typeof PAPER_METHODS> = z.infer<(typeof PAPER_SCHEMAS)[(typeof PAPER_METHODS)[K]['input']]>
type PaperOut<K extends keyof typeof PAPER_METHODS> = z.infer<(typeof PAPER_SCHEMAS)[(typeof PAPER_METHODS)[K]['result']]>

async function value<T>(pending: Promise<RemoteResult<T>>): Promise<T> {
  const result = await pending
  if (!result.ok) throw result.error
  return result.value
}

/** The only place reader requests touch Cordis; the page receives callbacks, not the context. */
export function makeClient(ctx: Context, host: CiterClientHost) {
  const service = ctx.remote.citeciter
  function call<K extends Unary>(method: K, input: ReaderInput<K>, signal?: AbortSignal) {
    const invoke = service[method] as (request: ReaderInput<K>, signal?: AbortSignal) => Promise<RemoteResult<ReaderResult<K>>>
    return value(invoke.call(service, input, signal))
  }
  function paper<K extends PaperUnary>(method: K, input: PaperIn<K>, signal?: AbortSignal) {
    const invoke = service[method] as (request: PaperIn<K>, signal?: AbortSignal) => Promise<RemoteResult<PaperOut<K>>>
    return value(invoke.call(service, input, signal))
  }
  type FollowInput<K> = K extends EventName ? ReaderInput<K> : PaperIn<'paperFollow'>
  async function follow<K extends EventName | 'paperFollow'>(method: K, input: FollowInput<K>,
    signal: AbortSignal, frame: (value: K extends EventName ? ReaderResult<K> : PaperFrame) => void) {
    type Frame = K extends EventName ? ReaderResult<K> : PaperFrame
    signal.throwIfAborted()
    const stream = ctx.remote.$stream<Frame>({
      name: `citeciter ${method}`,
      open: signal => {
        const invoke = service[method] as unknown as (input: FollowInput<K>, signal: AbortSignal) =>
          import('@deepseek-ai/dsh-typert-protocol').RemoteStreamHandle<Frame, never>
        return invoke.call(service, input, signal)
      },
      ended: () => carrierLost('Reader stream ended'),
    })
    const close = () => { void stream.dispose() }
    signal.addEventListener('abort', close, { once: true })
    try {
      for await (const item of stream) {
        if (signal.aborted) break
        if (item.value.type === 'baseline' || item.value.type === 'ready') item.accept()
        frame(item.value)
      }
    } finally { signal.removeEventListener('abort', close); await stream.dispose() }
  }
  /** `target`: true a new Topic, false the recent one, or a given Topic. `prompt` follows the quote and is never sent. */
  async function draft(sourceId: string, validated: ReaderResult<'readerValidate'>, intent: 'ask' | 'quote',
    target: boolean | { topicId: string }, signal: AbortSignal, location: string, prompt?: string) {
    const prepared = await value(service.prepare({ sourceId, target: target === true ? 'new' : target === false ? 'active' : target,
      title: validated.title, evidence: { kind: 'document', selectionId: validated.selectionId, intent } }, signal))
    if (!prepared.draft) throw new Error('Missing document draft')
    const { quote } = prepared.draft
    const result = await host.draft({ sourceId, topicId: prepared.topicId, quote, prompt,
      summary: { title: validated.title, label: `${validated.title} · ${location}`, body: validated.excerpt || location } })
    if (!result.ok) throw new Error('Draft unavailable')
  }
  /** Delete a paper Topic, and with it its marks. */
  async function removeTopic(topicId: string, signal?: AbortSignal) {
    const result = await value(service.delete({ topicId, confirm: topicId }, signal))
    if (!result.deleted) throw new Error('Topic not deleted')
  }
  return { call, paper, follow, draft, removeTopic }
}
export type ReaderClient = ReturnType<typeof makeClient>
