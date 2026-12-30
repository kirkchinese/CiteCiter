/**
 * 展开 / 收起 under a long user message of a Topic. The button only says whether the message is folded
 * (`data-citeciter-fold`); Citer's stylesheet then limits DSH's bubble in the same Chat row, so no DSH component is replaced.
 */
import { useLayoutEffect, useRef, useState } from 'react'
import type { PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { createFoldMemory, userText } from './user-fold-lines.ts'
import css from './user-fold.module.css'

const en = { 'fold.expand': 'Expand', 'fold.collapse': 'Collapse' }
const zh: typeof en = { 'fold.expand': '展开', 'fold.collapse': '收起' }

/** Strings of the fold button (`citeciterFold`), loaded with its chunk. */
export const dictionaries = { en, zh }

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { citeciterFold: keyof typeof en }
}

/** Props of the fold button: the user-actions owner props, the Chat hook and the chunk's locale loader. */
export type UserFoldProps = PropsRuntime<'conversation.chat.user-actions'> & {
  locale(value: typeof dictionaries): TranslateNS<'citeciterFold' | 'citeciter'>
}

/** Lives as long as the page: lengths read once and the messages opened by hand. */
const memory = createFoldMemory()

/**
 * The fold control of one user message; new long messages start folded.
 * @param props - the message's Session and id, the Chat hook and the locale loader.
 * @returns the text button, or nothing for a short message.
 */
export default function UserFold({ sessionId, messageId, useChat, locale }: UserFoldProps) {
  const t = locale(dictionaries)
  // The node store is a stable live reader: selecting it never re-renders.
  const nodes = useChat(snapshot => snapshot.nodes)
  const key = `${sessionId}\n${messageId}`
  const long = memory.long(key, () => userText(nodes.values(), messageId))
  const [open, setOpen] = useState(() => memory.opened(key))
  const button = useRef<HTMLButtonElement>(null)
  const folded = useRef(false)
  useLayoutEffect(() => {
    if (!folded.current) return
    folded.current = false
    // Folding a long message moves this button up; keep it on screen.
    button.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [open])
  if (long !== true) return null
  return <button
    ref={button}
    type="button"
    className={css.toggle}
    aria-expanded={open}
    data-citeciter-fold={open ? 'open' : 'folded'}
    onClick={() => {
      memory.setOpened(key, !open)
      folded.current = open
      setOpen(!open)
    }}
  >
    {t(open ? 'fold.collapse' : 'fold.expand')}
  </button>
}
