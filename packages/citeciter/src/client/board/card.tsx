/**
 * The `board_lecture` row in a Topic transcript: what the call wrote and a Play action that opens the board at it.
 * While the model is still writing a lecture, the row opens the board once (the `boardAutoOpen` setting).
 */
import { useEffect, useRef } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { RetainedSummary } from '../host-seams.ts'
import { Button } from '../ui/controls.tsx'
import { BoardIcon } from '../ui/icons.tsx'
import css from './card.module.css'
import { lectureCardModel, sceneTitle, type LectureCardModel } from './board-model.ts'
import type { BoardAnchor } from './board-placement.ts'
import type { BoardSettings } from './board-settings.ts'

/** What the card registration injects. */
export interface LectureCardInjected {
  readonly tool?: string
  readonly hooks: { readonly settings: ObservableSnapshot<BoardSettings> }
  /**
   * Open the board of a Topic in its source's sidebar.
   * @param sourceId - the source conversation.
   * @param topicId - the Topic.
   * @param callId - play from this call's first step; omitted when the board opens for a lecture being written.
   * @param anchor - where the Topic shows, so a board too narrow to read can float beside it.
   */
  open(sourceId: string, topicId: string, callId?: string, anchor?: BoardAnchor): void
  /** Whether a lecture of this Topic already opened the board recently, and record that it does now. */
  claimAutoOpen(topicId: string): boolean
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
  const { sessionId, useSessions, useSettings, open, claimAutoOpen, isTopic, t } = props
  const topic = useSessions(state => isTopic(state.byId[sessionId]))
  const sourceId = useSessions(state => state.byId[sessionId]?.parentId)
  const autoOpen = useSettings((settings: BoardSettings) => settings.boardAutoOpen)
  const live = props.phase !== 'result'
  const root = useRef<HTMLDivElement>(null)
  /** The row's own box: its left edge and width are the Topic's. */
  const anchor = (): BoardAnchor | undefined => {
    const rect = root.current?.getBoundingClientRect()
    return rect === undefined || rect.width === 0 ? undefined : { left: rect.left, width: rect.width }
  }

  useEffect(() => {
    if (!live || !topic || sourceId === undefined || !autoOpen) return
    if (claimAutoOpen(sessionId)) open(sourceId, sessionId, undefined, anchor())
  }, [live, topic, sourceId, autoOpen, sessionId, open, claimAutoOpen])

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
        ? t('cardFailed', { message: model.message })
        : model.state === 'partial'
          ? t('cardPartial', { scene, accepted: model.accepted, total: model.total })
          : t('cardSteps', { scene, count: model.accepted })
  const playable = topic && sourceId !== undefined && (model.state === 'ok' || model.state === 'partial' || model.state === 'writing')
  return (
    <div ref={root} className={css.card} data-tool={props.tool} data-state={model.state}>
      <span className={css.icon} aria-hidden="true"><BoardIcon /></span>
      <span className={css.title}>{t('card')}</span>
      <span className={css.separator} aria-hidden="true" />
      <span className={css.summary} title={summary}>{summary.replace(/^ · /u, '')}</span>
      {playable && (
        <Button variant="outline" size="sm" className={css.play} onClick={() => { open(sourceId, sessionId, model.state === 'writing' ? undefined : props.callId, anchor()) }}>
          {t('cardPlay')}
        </Button>
      )}
    </div>
  )
}
