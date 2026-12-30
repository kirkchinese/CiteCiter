/** One native Markdown seat. Never render the raw payload in a Topic, even for malformed or incomplete answers. */
import { createContext, useContext } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { HocShare, PropsRuntime, SlotMap } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicView } from './topic-bar.tsx'
import { InsertIcon } from './icons.tsx'
import { questionsOf } from './questions.ts'
import css from './follow-ups.module.css'

export type FenceProps = PropsRuntime<'conversation.chat.markdown.fence'> & HocShare<SlotMap['conversation.chat.markdown.fence']>
export const TopicContext = createContext<TopicView | null>(null)
/** Whether the Topic's conversation is still blank; its starters then stand where the chips would. */
export const Blank = createContext(false)

/**
 * Above a Topic's composer: the page's chips, and after a click on a chip, a starter or a follow-up the word that its
 * text waits below and was not sent. Every conversation renders this entry; it draws only in the Topic it belongs to.
 */
function TopicDock({ sessionId, useInput }: Pick<PropsRuntime<'conversation.input.dock'>, 'sessionId' | 'useInput'>) {
  const view = useContext(TopicContext)
  const blank = useContext(Blank)
  const own = view?.topicId === sessionId ? view : undefined
  const waiting = useInput(input => own?.filled !== undefined && input.draft.includes(own.filled))
  const chips = blank ? undefined : own?.chips
  if (own === undefined || (!waiting && !chips?.items.length)) return null
  return <div className={css.dock} data-text-interaction-exclude="">
    {waiting && <p role="status" data-citeciter-filled="">{own.t('topic.filled')}</p>}
    {!!chips?.items.length && <div className={css.chips} role="group" aria-label={chips.label} data-citeciter-chips="">
      {chips.items.map(chip => <button type="button" key={chip.key} onClick={() => { own.starter(chip.prompt) }}>{chip.label}</button>)}
    </div>}
  </div>
}

/** Registered when the chunk loads, for every Topic seat; the entry script stays small. */
export function registerDock(slots: Context['slots']): void {
  slots.inject('conversation.input.dock', () => slots.register({ name: 'conversation.input.dock', id: 'citeciter.dock', order: 1 }, TopicDock))
}

export function FollowUps(props: FenceProps) {
  const view = useContext(TopicContext)
  if (!view || view.topicId !== props.sessionId) return <>{props.children}</>
  if (!view.followUps || props.streaming || props.meta?.trim()) return null
  const questions = questionsOf(props.code)
  if (!questions.length) return null
  return <div className={css.questions} data-citeciter-follow-ups="" data-text-interaction-exclude=""
    role="group" aria-label={view.t('settings.followUps')}>
    {questions.map(question => <button type="button" key={question} onClick={() => { view.starter(question) }}>
      <span>{question}</span><InsertIcon />
    </button>)}
  </div>
}
