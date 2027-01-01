import type { Context } from '@deepseek-ai/cordis'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId, SessionSeq } from '@deepseek-ai/dsh-session/types'
import type { TopicSummary } from '../../shared/protocol.ts'
import { messageAt } from '../model.ts'

/** A Citer action can scroll its own anchor. The host exposes no chat-message focus request. */
export function sourceLinks(ctx: Context, t: TranslateNS<'citeciter'>) {
  const anchors = new Map<string, (reason: boolean) => void>()
  const key = (sessionId: string, id: string): string => `${sessionId}\n${id}`
  return {
    register(sessionId: string, id: string, reveal: (reason: boolean) => void): () => void {
      const address = key(sessionId, id)
      anchors.set(address, reveal)
      return () => { if (anchors.get(address) === reveal) anchors.delete(address) }
    },
    async jump(sourceId: SessionId, quote: Pick<NonNullable<TopicSummary['quote']>, 'messageId' | 'seq'>, reason = false): Promise<void> {
      const binding = ctx.sessions.binding(sourceId)
      const unavailable = (): void => { ctx.contextMenus.notify(t('notice.missingMessage'), false) }
      if (ctx.sidebarRight.mounted.getSnapshot() !== sourceId || binding === undefined) return unavailable()
      const find = (): ((reason: boolean) => void) | undefined => {
        const id = quote.messageId ?? (quote.seq === undefined ? undefined
          : messageAt(ctx.uiConversation.binding(binding).target('chat').getSnapshot()?.nodes.values() ?? [], quote.seq))
        return id === undefined ? undefined : anchors.get(key(sourceId, id))
      }
      if (find() === undefined && quote.seq !== undefined) {
        try {
          await binding.session.loadThrough(quote.seq as SessionSeq)
        } catch (_historyFailed: unknown) {
          return unavailable()
        }
      }
      if (ctx.sidebarRight.mounted.getSnapshot() !== sourceId) return unavailable()
      if (ctx.sidebarRight.isFullscreen()) {
        // The chat must show: keep the column open beside it. Narrow windows are fullscreen whenever expanded, where
        // DSH's exit collapses and stores `push`; collapse ourselves only if it still covers the chat.
        ctx.sidebarRight.exitFullscreen()
        if (ctx.sidebarRight.isFullscreen()) ctx.sidebarRight.toggleExpanded()
      }
      // History may have just been committed; wait only for this explicit jump's layout.
      requestAnimationFrame(() => {
        const reveal = find()
        if (reveal === undefined || ctx.sidebarRight.mounted.getSnapshot() !== sourceId) unavailable()
        else reveal(reason)
      })
    },
  }
}

export type SourceLinks = ReturnType<typeof sourceLinks>
