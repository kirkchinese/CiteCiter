/**
 * 上黑板讲: one click sends a passage with the request for a board lecture, from a conversation, a Topic or the reader.
 * It loads with its first use, words included, so the entry script carries only the button.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SyncedFields } from './controller.ts'
import type { TopicDraftRequest, TopicDraftResult } from './host-seams.ts'
import { lessonAsked } from './lessons.ts'

export { dictionaries } from './teach-locale.ts'

/** What the controller lends the click. */
export interface TeachDeps {
  readonly ctx: Context
  readonly t: TranslateNS<'citeciter' | 'citeciterTeach'>
  readonly config: SyncedFields
  notify(text: string): void
  /** Show the Topic and wait until its conversation is open, so the lecture is new to this window and its board opens. */
  open(sourceId: string, topicId: string): Promise<boolean>
  draft(request: TopicDraftRequest): Promise<TopicDraftResult>
}

/**
 * Send once, never again by itself (product rule 2). What the Host refuses goes into the composer, so nothing is lost.
 * @param deps - the controller's parts.
 * @param request - the prepared Topic and the quote; its `prompt` is this module's.
 * @returns whether it reached the Topic, sent or as a draft; if not, or if that is unknown, the user has been told.
 */
export async function teach({ ctx, t, config, notify, open, draft }: TeachDeps, request: TopicDraftRequest): Promise<boolean> {
  const { sourceId, topicId, quote } = request
  if (!await open(sourceId, topicId)) {
    notify(t('notice.unavailable'))
    return false
  }
  // Someone who asked for no questions gets none from this button either.
  const prompt = t(config.questions?.get() === 'none' ? 'teach.promptNoQuiz' : 'teach.prompt')
  const result = await ctx.remote.citeciter.deliver({ topicId, prompt, text: quote }).catch((_lost: unknown) => undefined)
  if (!result?.ok) {
    notify(t('teach.unsure'))
    return false
  }
  if (result.value.accepted) {
    lessonAsked(topicId, config.boardAutoOpen?.get() !== false)
    return true
  }
  const drafted = await draft({ ...request, prompt })
  notify(t(drafted.ok ? result.value.reason === 'running' ? 'teach.running' : 'teach.unavailable'
    : drafted.reason === 'refused' ? 'notice.refused' : 'notice.unavailable'))
  return drafted.ok
}
