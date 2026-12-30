/** Routes dropped files to the composer of their side, and marks the Topic's side while files are dragged. */
import { useEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { routeDrops, type DragSide, type DropRoute } from './drop-route.ts'
import type { TopicWords } from './locale.ts'
import css from './topic.module.css'

/** Distance of the mark from the Topic's edges and its height, CSS pixels; it covers the message box. */
const INSET = 12, HEIGHT = 128

/**
 * Mounted together with the Topic's native composer.
 * @param props.box - the Topic's box beside a conversation; `undefined` on Citer's page, whose whole window is the Topic's.
 * @param props.visible - whether the Topic shows; a hidden one keeps its composer, which then takes nothing.
 */
export function DropZone({ box, visible, title, Portal, t, topicId, sourceId, blocks }: {
  box: RefObject<HTMLElement | null> | undefined; visible: boolean; title: string; t: TopicWords
  Portal: ComponentType<{ children: ReactNode }>
} & Pick<DropRoute, 'blocks'> & { topicId: string; sourceId: string }) {
  const [drag, setDrag] = useState<DragSide>()
  const shown = useRef(visible)
  useEffect(() => { shown.current = visible }, [visible])
  useEffect(() => routeDrops(window, {
    topicId: topicId as SessionId, sourceId: sourceId as SessionId, blocks, flush: flushSync, report: setDrag,
    side({ clientX, clientY }) {
      if (!shown.current) return 'out'
      if (box === undefined) return 'in'
      const area = box.current?.getBoundingClientRect()
      return area !== undefined && clientX >= area.left && clientX < area.right && clientY >= area.top && clientY < area.bottom ? 'in' : 'out'
    },
  }), [topicId, sourceId, blocks, box])
  const area = drag === undefined || !visible ? undefined : box?.current?.getBoundingClientRect()
  if (area === undefined || area.width === 0) return null
  return <Portal>
    <div className={css.drop} data-over={drag === 'in'} role="status"
      style={{ left: area.left + INSET, top: area.bottom - HEIGHT - INSET, width: area.width - 2 * INSET, height: HEIGHT }}>
      {t(drag === 'in' ? 'topic.dropNow' : 'topic.dropHere', { title })}
    </div>
  </Portal>
}
