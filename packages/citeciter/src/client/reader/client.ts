import type { Context } from '@deepseek-ai/cordis'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ReaderInput, ReaderMethod, ReaderResult } from '../../shared/reader.ts'
import type { CiterClientHost } from '../host-seams.ts'
import type {} from '../remote.ts'
import { carrierLost } from '../streams.ts'

type EventName = 'library' | 'readerFollow'
type Unary = Exclude<ReaderMethod, EventName>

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
  async function follow<K extends EventName>(method: K, input: ReaderInput<K>, signal: AbortSignal,
    frame: (value: ReaderResult<K>) => void) {
    signal.throwIfAborted()
    const stream = ctx.remote.$stream<ReaderResult<K>>({
      name: `citeciter ${method}`,
      open: signal => {
        const invoke = service[method] as (input: ReaderInput<K>, signal: AbortSignal) =>
          import('@deepseek-ai/dsh-typert-protocol').RemoteStreamHandle<ReaderResult<K>, never>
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
  async function draft(sourceId: string, validated: ReaderResult<'readerValidate'>, intent: 'ask' | 'quote', fresh: boolean,
    signal: AbortSignal, location: string) {
    const prepared = await value(service.prepare({ sourceId, target: fresh ? 'new' : 'active', title: validated.title,
      evidence: { kind: 'document', selectionId: validated.selectionId, intent } }, signal))
    if (!prepared.draft) throw new Error('Missing document draft')
    const { quote } = prepared.draft
    const result = await host.draft({ sourceId, topicId: prepared.topicId, quote,
      summary: { title: validated.title, label: `${validated.title} · ${location}`, body: validated.excerpt || location } })
    if (!result.ok) throw new Error('Draft unavailable')
  }
  return { call, follow, draft }
}
export type ReaderClient = ReturnType<typeof makeClient>
