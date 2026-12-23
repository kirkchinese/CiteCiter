/** One native Markdown seat. Never render the raw payload in a Topic, even for malformed or incomplete answers. */
import { createContext, useContext } from 'react'
import type { HocShare, PropsRuntime, SlotMap } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicView } from './topic-bar.tsx'
import { InsertIcon } from './icons.tsx'
import { questionsOf } from './questions.ts'
import css from './follow-ups.module.css'

export type FenceProps = PropsRuntime<'conversation.chat.markdown.fence'> & HocShare<SlotMap['conversation.chat.markdown.fence']>
export const TopicContext = createContext<TopicView | null>(null)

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
