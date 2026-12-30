/**
 * Controller verbs that only run after a click on a menu, a dialog or a reply: renaming, archiving, deleting a Topic and
 * sending a reply back to the source. They load with their first use, so the entry script does not carry them.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { topicAddress } from '../shared/addresses.ts'
import type { TopicSummary } from '../shared/protocol.ts'
import type { DraftIndex } from './drafts.ts'
import { withoutFollowUps } from './follow-ups.ts'
import { attributedQuote } from './model.ts'
import { topicTitle } from './topic/title.ts'
import type { createWorkspaces } from './workspace.ts'

/** What the controller lends these verbs. */
export interface TopicActionsDeps {
  readonly ctx: Context
  readonly t: TranslateNS<'citeciter'>
  readonly drafts: DraftIndex
  readonly workspace: ReturnType<typeof createWorkspaces>
  notify(text: string, success?: boolean): void
  failed(error: unknown): void
  rowOf(sourceId: string, topicId: string): TopicSummary | undefined
}

/**
 * Release a reference once some other owner retains the same Session, so a quote put in a background conversation's
 * composer survives until that conversation is shown.
 * @param ctx - Client context injecting `sessions`.
 * @param reference - the held reference.
 */
function releaseWhenShared(ctx: Context, reference: SessionReference): void {
  const info = ctx.sessions.retainInfo(reference.sessionId)
  const check = (): boolean => {
    if (info.getSnapshot().referenceCount < 2) return false
    unsubscribe()
    reference.release()
    return true
  }
  const unsubscribe = info.subscribe(() => { check() })
  check()
}

/** See `CiterController.sendBack`. */
export async function sendBack({ ctx, t, notify, rowOf }: TopicActionsDeps, topicId: string, text: string): Promise<void> {
  const clean = withoutFollowUps(text)
  if (!clean.trim()) return notify(t('notice.noReply'))
  const session = ctx.sessions.list.getSnapshot().byId[topicId as SessionId]
  const sourceId = session?.parentId
  if (sourceId === undefined) {
    notify(t('notice.noSource'))
    return
  }
  let binding = ctx.sessions.binding(sourceId)
  let held: SessionReference | undefined
  if (binding === undefined) {
    held = ctx.sessions.retain(sourceId, { source: 'citeciterSource', connection: false })
    binding = held.binding
  }
  const input = ctx.conversation.input.for(binding.ctx)
  const row = rowOf(sourceId, topicId)
  const title = topicTitle(row, t('topic.untitled'))
  const ok = input.insertQuote(attributedQuote(title, clean, new Date()))
  if (held !== undefined) {
    if (ok) releaseWhenShared(ctx, held)
    else held.release()
  }
  if (!ok) {
    notify(t('notice.sendBackFailed'))
    return
  }
  if (held === undefined) input.focus()
  notify(t('notice.sentBack'), true)
}

/** See `CiterController.rename`. */
export async function rename({ ctx, failed }: TopicActionsDeps, topicId: string, title: string): Promise<boolean> {
  try {
    const result = await ctx.remote.citeciter.rename({ topicId, title })
    if (result.ok) return true
    failed(result.error)
  } catch (error: unknown) {
    failed(error)
  }
  return false
}

/** See `CiterController.setArchived`. */
export async function setArchived({ ctx, t, drafts, failed }: TopicActionsDeps, topic: Pick<TopicSummary, 'topicId'>, archived: boolean): Promise<void> {
  try {
    const result = await ctx.remote.citeciter.archive({ topicId: topic.topicId, archived })
    if (!result.ok) {
      failed(result.error)
      return
    }
    if (archived) drafts.note(topic.topicId, undefined)
    ctx.contextMenus.notify(t(archived ? 'notice.archived' : 'notice.restored'), true, archived
      ? {
          label: t('notice.undo'),
          failureLabel: t('notice.actionFailed', { message: '' }),
          run: async () => {
            const undo = await ctx.remote.citeciter.archive({ topicId: topic.topicId, archived: false })
            if (!undo.ok) throw undo.error
          },
        }
      : undefined)
  } catch (error: unknown) {
    failed(error)
  }
}

/** See `CiterController.remove`. */
export async function remove({ ctx, t, drafts, workspace, notify, failed }: TopicActionsDeps, topic: Pick<TopicSummary, 'sourceId' | 'topicId'>): Promise<boolean> {
  // Eviction ends the lease before the delete RPC resolves. Unmount its native provider first.
  const selection = workspace.get(topic.sourceId)
  const selected = selection.getSnapshot() === topic.topicId
  selection.clear(topic.topicId)
  let pending = false
  try {
    const result = await ctx.remote.citeciter.delete({ topicId: topic.topicId, confirm: topic.topicId })
    if (!result.ok) {
      failed(result.error)
      return false
    }
    if (!result.value.deleted) {
      if (result.value.state === 'intact') {
        if (selected && selection.getSnapshot() === undefined && workspace.isOpen(topic.sourceId)) {
          workspace.select(topic.sourceId, topic.topicId)
        }
        notify(t('notice.deleteIntact'))
        return false
      }
      pending = true
    }
  } catch (error: unknown) {
    failed(error)
    return false
  }
  const address = topicAddress(topic.topicId)
  drafts.note(topic.topicId, undefined)
  for (const tab of ctx.sidebarRight.tabsIn(topic.sourceId as SessionId)) {
    if (tab.contentId === address) ctx.sidebarRight.closeIn(topic.sourceId as SessionId, tab.id)
  }
  notify(t(pending ? 'notice.deletePending' : 'notice.deleted'), !pending)
  return true
}
