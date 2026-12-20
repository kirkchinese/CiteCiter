import type { TopicMessage } from '../../topic.ts'
import { isTopicMessageVisible } from '../topic-presentation.ts'

type Tool = Extract<TopicMessage, { role: 'tool' }>
const EMPTY: readonly Tool[] = []
const PAGE_SIZE = 60

function rowId(message: TopicMessage) {
  return message.role === 'assistant' ? message.renderKey ?? message.id : message.id
}

/** Reuse keyed React elements for immutable messages. A tool also depends on its ordered children,
 * which may arrive or change independently. Recreate this projector when render inputs change. */
export function transcriptRows<Row>(render: (message: TopicMessage, children: readonly Tool[]) => Row) {
  const cache = new WeakMap<TopicMessage, { children: readonly Tool[], row: Row }>()
  // An absent boundary opens the latest page; null means the entire history was revealed.
  function page(messages: readonly TopicMessage[], allContext: boolean, first?: string | null) {
    const tools = new Map<string, Tool[] | undefined>()
    for (const message of messages) {
      if (message.role === 'tool') tools.set(message.id, undefined)
    }
    for (const message of messages) {
      if (message.role !== 'tool' || message.parentCallId === undefined || !tools.has(message.parentCallId)) continue
      const siblings = tools.get(message.parentCallId)
      if (siblings === undefined) tools.set(message.parentCallId, [message])
      else siblings.push(message)
    }
    const visible: TopicMessage[] = []
    const options = { allContext }
    let boundary = 0
    for (const message of messages) {
      // Keep the same start across appends, even if a context filter hides that row.
      if (first != null && rowId(message) === first) boundary = visible.length
      if (message.role === 'tool' && message.parentCallId !== undefined && tools.has(message.parentCallId)) continue
      if ((message.role !== 'context' && cache.has(message)) || isTopicMessageVisible(message, options)) visible.push(message)
    }
    const latest = Math.max(0, visible.length - PAGE_SIZE)
    const start = first === undefined ? latest : Math.min(boundary, latest)
    const rows: Row[] = []
    for (let i = start; i < visible.length; i++) {
      const message = visible[i]!
      const children = message.role === 'tool' ? tools.get(message.id) ?? EMPTY : EMPTY
      const cached = cache.get(message)
      if (cached !== undefined && (children === cached.children ||
        (children.length === cached.children.length && children.every((child, i) => child === cached.children[i])))) {
        rows.push(cached.row)
        continue
      }
      const row = render(message, children)
      cache.set(message, { children, row })
      rows.push(row)
    }
    return { rows, hidden: start, first: start === 0 ? null : rowId(visible[start]!),
      earlier: start <= PAGE_SIZE ? null : rowId(visible[start - PAGE_SIZE]!) }
  }
  const project = (messages: readonly TopicMessage[], allContext: boolean) => page(messages, allContext, null).rows
  project.page = page
  return project
}
