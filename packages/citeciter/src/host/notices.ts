/**
 * Notices Citer adds behind the user's own message. Each is a committed message of its own source kind, so the Topic log
 * alone rebuilds everything the model saw.
 */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { MessageId, UserMessage } from '@deepseek-ai/dsh-llm'

/** One notice: the row it shows as, and the text and pictures the model gets. */
export function notice(source: UserMessage['source'], text: string, pictures: readonly ImageAttachmentRef[] = []): UserMessage {
  return { id: randomUUID() as MessageId, role: 'user', source, content: [{ type: 'text', text }, ...pictures.map(attachment => ({ type: 'image' as const, attachment }))] }
}

/**
 * Add notices to every step that brings a user message: after the input and before DSH's context snapshots, like the
 * host's own model-switch notice.
 * @param make - the notices of one step, none when there is nothing to say.
 */
export function withNotices(ctx: Context, make: (messages: readonly UserMessage[], signal: AbortSignal) => readonly UserMessage[] | Promise<readonly UserMessage[]>): void {
  ctx.on('agent/pre-step', async ({ signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted || !decision.messages.some(message => message.source.kind === 'user')) return decision
    const notices = await make(decision.messages, signal)
    if (!notices.length || signal.aborted) return decision
    const messages = [...decision.messages]
    const at = messages.findIndex(message => 'form' in message.source && message.source.form === 'snapshot')
    messages.splice(at < 0 ? messages.length : at, 0, ...notices)
    return { ...decision, messages }
  })
}
