/**
 * The `board_lecture` row in a Topic transcript: what the call wrote and a Play action that opens the board at it.
 * A row that renders while the model still writes its lecture opens the board right away; `new-calls.ts` opens it for
 * the call however late the row renders, and the board entry opens it once per call.
 */
import { useEffect, useRef } from 'react'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { RetainedSummary } from '../host-seams.ts'
import { Button } from '../ui/controls.tsx'
import { BoardIcon } from '../ui/icons.tsx'
import css from './card.module.css'
import { lectureCardModel, sceneTitle, type LectureCardModel } from './board-model.ts'
import type { BoardAnchor } from './board-placement.ts'

/** What the card registration injects. */
export interface LectureCardInjected {
  readonly tool?: string
  /**
   * Open the board of a Topic in its source's sidebar.
   * @param sourceId - the source conversation.
   * @param topicId - the Topic.
   * @param callId - play from this call's first step; omitted when the board opens for a lecture being written.
   * @param anchor - where the Topic shows, so a board too narrow to read can float beside it.
   */
  open(sourceId: string, topicId: string, callId?: string, anchor?: BoardAnchor): void
  /** Open and play a lecture new for this window; see `BoardEntry.autoOpen`. */
  autoOpen(sourceId: string, topicId: string, callId: string, anchor?: BoardAnchor): void
  isTopic(summary: RetainedSummary | undefined): boolean
}

type LectureCardProps = ToolCallViewProps & PropsLocale<'citeciterBoard'> & InjectFace<LectureCardInjected>

/**
 * Text of durable result blocks.
 * @param content - result content.
 * @returns the joined text blocks.
 */
function textOf(content: readonly { readonly type: string; readonly text?: string }[]): string {
  return content.flatMap(block => block.type === 'text' && typeof block.text === 'string' ? [block.text] : []).join('\n')
}

/**
 * Lecture card.
 * @param props - keyed toolview payload, the board settings and the open action.
 * @returns the row.
 */
export default function LectureCard(props: LectureCardProps) {
  const { sessionId, callId, useSessions, open, autoOpen, isTopic, t } = props
  const topic = useSessions(state => isTopic(state.byId[sessionId]))
  const sourceId = useSessions(state => state.byId[sessionId]?.parentId)
  const live = props.phase !== 'result'
  const root = useRef<HTMLDivElement>(null)
  /** The row's own box: its left edge and width are the Topic's. */
  const anchor = (): BoardAnchor | undefined => {
    const rect = root.current?.getBoundingClientRect()
    return rect === undefined || rect.width === 0 ? undefined : { left: rect.left, width: rect.width }
  }

  useEffect(() => {
    if (live && topic && sourceId !== undefined) autoOpen(sourceId, sessionId, callId, anchor())
  }, [live, topic, sourceId, sessionId, callId, autoOpen])

  let model: LectureCardModel
  if (props.phase === 'result') {
    const block = props.block
    model = lectureCardModel({
      text: textOf(block.content as readonly { type: string; text?: string }[]),
      isError: block.isError,
      interrupted: block.error?.code === 'interrupted',
      meta: block.meta,
    }, block.call?.argsRaw ?? '')
  } else {
    model = { state: 'writing', scene: '', accepted: 0, total: 0, message: '' }
  }

  const scene = sceneTitle(model.scene) ?? t('untitled')
  const summary = model.state === 'writing'
    ? t('cardWriting')
    : model.state === 'stopped'
      ? t('cardStopped')
      : model.state === 'error'
        ? t('cardFailed')
        : model.state === 'partial'
          ? t('cardPartial', { scene, accepted: model.accepted, total: model.total })
          : t('cardSteps', { scene, count: model.accepted })
  const playable = topic && sourceId !== undefined && (model.state === 'ok' || model.state === 'partial' || model.state === 'writing')
  return (
    <div ref={root} className={css.card} data-tool={props.tool} data-state={model.state}>
      <span className={css.icon} aria-hidden="true"><BoardIcon /></span>
      <span className={css.title}>{t('card')}</span>
      <span className={css.separator} aria-hidden="true" />
      <span className={css.summary} title={model.state === 'error' ? model.message : summary}>{summary.replace(/^ · /u, '')}</span>
      {playable && (
        <Button variant="outline" size="sm" className={css.play} onClick={() => { open(sourceId, sessionId, model.state === 'writing' ? undefined : props.callId, anchor()) }}>
          {t('cardPlay')}
        </Button>
      )}
    </div>
  )
}
