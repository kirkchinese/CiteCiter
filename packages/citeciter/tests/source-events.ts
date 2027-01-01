/** Synthetic source events for the evidence and source-reader tests. */
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { SourceLog } from '../src/host/evidence.ts'

/** A user message event as the host logs it. */
export function userEvent(seq: number, text: string, id = `u${seq}`, kind = 'user'): SessionEvent {
  return { type: 'user/message', seq, time: seq, data: { id, role: 'user', content: [{ type: 'text', text }], source: { kind } } } as unknown as SessionEvent
}

/** An assistant message event, optionally with tool calls. */
export function assistantEvent(seq: number, text: string, calls: { name: string; arguments: string }[] = []): SessionEvent {
  const content = [...text === '' ? [] : [{ type: 'text', text }], ...calls.map((call, index) => ({ type: 'tool-call', id: `c${seq}-${index}`, ...call }))]
  return { type: 'assistant/message', seq, time: seq, data: { turn: 1, step: 1, message: { id: `a${seq}`, role: 'assistant', content, source: { kind: 'model' } }, stream: [] } } as unknown as SessionEvent
}

/** A log over an array that counts its reads. */
export function arrayLog(events: readonly SessionEvent[]): SourceLog & { reads: [number, number][] } {
  const reads: [number, number][] = []
  return {
    reads,
    length: events.length,
    read(from, to) {
      reads.push([from, to])
      return Promise.resolve(events.slice(from, to))
    },
  }
}
