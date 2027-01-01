/**
 * Citer's entry points inside host surfaces: the selection pill (Ask Citer with its menu, 上黑板讲, Send back), the reply action
 * row (Explain, or Send back inside a Topic), the conversation header button and the document preview header action.
 * Components receive callbacks through their registration's `inject` and never look up services.
 */
import { useId, useMemo, useRef, type MouseEvent, type ReactNode } from 'react'
import type { SourceLinks } from './source-links.ts'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { entryEnabled } from '../entries.ts'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/client'
import type {} from '@deepseek-ai/dsh-message-quotes/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { AskOrigin, AskRequest } from '../controller.ts'
import { isTopicSession, replyText, type CiterPreset } from '../model.ts'
import { preloadWorkspace } from '../tabs.tsx'
import { Button, IconButton, Tooltip } from '../ui/buttons.tsx'
import { BookIcon, ChevronDownIcon, CiterIcon, ExplainIcon, SendBackIcon } from '../ui/icons.tsx'
import css from './actions.module.css'

import { quoted as clipQuote } from './quote.ts'

const quoted = (text: string, notify: (text: string) => void, t: PropsLocale<'citeciter'>['t']) => clipQuote(text, () => notify(t('notice.quoteCut')))

/** What the Ask menu captures when it opens. */
export interface AskMenuRequest {
  readonly origin: AskOrigin
  readonly text: string
  /** Clear the selection and close the pill once an entry ran. */
  readonly done: () => void
}

/** Verbs injected into the selection and reply entries. */
export interface EntryInjected {
  readonly hooks: { entries: ObservableSnapshot<unknown> }
  readonly registerAnchor: SourceLinks['register']
  ask(request: AskRequest): void
  openAskMenu(request: AskMenuRequest, point: { readonly x: number; readonly y: number }, opener: string): void
  sendBack(topicId: string, text: string): void
  /** The preset a reply's Explain action applies. */
  explainPreset(): CiterPreset | undefined
  notify(text: string): void
}

type SessionFacts = {
  readonly visible: boolean
  readonly origin: AskOrigin
}

/** Read whether Citer acts in this Session and where an Ask from it goes. */
function useSessionFacts(props: Pick<PropsRuntime<'conversation.chat.selection-actions'>, 'sessionId' | 'useSession' | 'useSessions'>): SessionFacts {
  const { sessionId, useSession, useSessions } = props
  const subagent = useSession(session => session.subagent !== null)
  const topic = useSessions(state => isTopicSession(state.byId[sessionId]))
  const side = useSessions(state => state.byId[sessionId]?.origin === 'side')
  const parentId = useSessions(state => state.byId[sessionId]?.parentId)
  return {
    // Side conversations of other plugins and subagents keep their own tools; Citer's Topics are side Sessions too.
    visible: !subagent && (topic || !side),
    origin: { sessionId, topic, parentId },
  }
}

/** Full props of the Ask Citer selection entry. */
export type AskActionProps = PropsRuntime<'conversation.chat.selection-actions'> & InjectFace<EntryInjected> & PropsLocale<'citeciter'>

/**
 * "Ask Citer" after Quote in the selection pill, with a chevron opening the preset menu, and 上黑板讲, which sends the
 * selection with a request for a board lecture at once; its tooltip says so.
 * @param props - pill callbacks, Session hooks and injected verbs.
 * @returns the pill buttons the settings show, or nothing where Citer does not act.
 */
export function AskAction(props: AskActionProps) {
  const { readText, clearSelection, dismiss, ask, openAskMenu, notify, t } = props
  const facts = useSessionFacts(props)
  const opener = useId()
  const portal = props.useDocumentPortal()
  const asks = props.useEntries(value => entryEnabled(value, 'selection'))
  const teaches = props.useEntries(value => entryEnabled(value, 'teach'))
  if (!facts.visible) return null
  const read = (): string | undefined => {
    const text = readText()
    if (text === null || text.trim() === '') {
      dismiss()
      return undefined
    }
    return quoted(text, notify, t)
  }
  const keep = (event: { preventDefault(): void }): void => { event.preventDefault() }
  const button = (label: string, teach?: true) => (
    <button type="button" className={css.pillAction} onPointerEnter={preloadWorkspace} onFocus={preloadWorkspace} onPointerDown={keep} onClick={() => {
      const text = read()
      if (text === undefined) return
      ask({ origin: facts.origin, text, teach })
      clearSelection()
      dismiss()
    }}>
      {label}
    </button>
  )
  return (
    <>
      {asks && <>
        {button(t('ask.button'))}
        <button
          type="button"
          className={`${css.pillAction} ${css.pillChevron}`}
          aria-label={t('ask.more')}
          aria-haspopup="menu"
          onPointerDown={keep}
          onClick={(event: MouseEvent<HTMLButtonElement>) => {
            const text = read()
            if (text === undefined) return
            const rect = event.currentTarget.getBoundingClientRect()
            openAskMenu({ origin: facts.origin, text, done: () => { clearSelection(); dismiss() } }, { x: rect.left, y: rect.bottom + 4 }, opener)
          }}
        >
          <ChevronDownIcon />
        </button>
      </>}
      {teaches && <Tooltip label={t('teach.tip')} portal={portal} side="top">{button(t('teach.button'), true)}</Tooltip>}
    </>
  )
}

/**
 * "Send back" in the selection pill of a Topic: the selection becomes a quote in the main conversation's composer.
 * @param props - pill callbacks, Session hooks and injected verbs.
 * @returns the button inside Topics only.
 */
export function SendBackSelection(props: AskActionProps) {
  const { readText, clearSelection, dismiss, sendBack, notify, sessionId, useSessions, t } = props
  const topic = useSessions(state => isTopicSession(state.byId[sessionId]))
  if (!topic) return null
  return (
    <button type="button" className={css.pillAction} onPointerDown={(event) => { event.preventDefault() }} onClick={() => {
      const text = readText()
      if (text === null || text.trim() === '') {
        dismiss()
        return
      }
      sendBack(sessionId, quoted(text, notify, t))
      clearSelection()
      dismiss()
    }}>
      {t('sendBack.button')}
    </button>
  )
}

/** Full props of the reply action entry. */
export type ReplyActionProps = PropsRuntime<'conversation.chat.assistant-actions'> & InjectFace<EntryInjected> & PropsLocale<'citeciter'>

/** The ref lives exactly as long as this action. A jump never looks up or edits host DOM. */
export function SourceAnchor({ sessionId, messageId, registerAnchor, children, t }: PropsLocale<'citeciter'> & {
  sessionId: string; messageId: string; registerAnchor: SourceLinks['register']; children?: ReactNode
}) {
  const label = useRef<HTMLSpanElement>(null)
  const user = children === undefined
  const mount = useMemo(() => {
    let remove: (() => void) | undefined
    let fade: Animation | undefined
    return (node: HTMLSpanElement | null): void => {
      remove?.()
      fade?.cancel()
      if (node === null) return
      remove = registerAnchor(sessionId, messageId, reason => {
        node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
        node.focus({ preventScroll: true })
        const status = label.current
        if (status === null) return
        fade?.cancel()
        status.textContent = t(reason ? 'source.reason' : user ? 'source.question' : 'source.answer')
        const reduced = node.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches === true
        fade = status.animate([{ opacity: 1 }, { opacity: 1, offset: .94 }, { opacity: reduced ? 1 : 0 }], { duration: 3000 })
        fade.onfinish = () => { status.textContent = '' }
      })
    }
  }, [sessionId, messageId, registerAnchor, user, t])
  return <span ref={mount} tabIndex={-1} className={user ? css.userAnchor : css.replyAnchor}>
    {children}<span ref={label} role="status" aria-atomic="true" className={css.jumpLabel} />
  </span>
}

/**
 * One finalized reply's Citer action: Explain in the main conversation, Send back inside a Topic.
 * @param props - the reply's message id, Session and Chat hooks, injected verbs.
 * @returns an icon button in the reply's action row.
 */
export function ReplyAction(props: ReplyActionProps) {
  const { messageId, useChat, useDocumentPortal, ask, sendBack, explainPreset, notify, t } = props
  const facts = useSessionFacts(props)
  // The node store is a stable live reader: selecting it never re-renders, and the click reads the reply.
  const nodes = useChat(snapshot => snapshot.nodes)
  const portal = useDocumentPortal()
  const enabled = props.useEntries(value => entryEnabled(value, 'reply'))
  if (!facts.visible) return null
  const text = (): string | undefined => {
    const found = replyText(nodes.values(), messageId)
    if (found === undefined) notify(t('notice.noReply'))
    return found === undefined ? undefined : quoted(found, notify, t)
  }
  if (facts.origin.topic) {
    return (
      <IconButton look="message" label={t('sendBack.action')} icon={<SendBackIcon />} portal={portal} tooltipSide="top" onClick={() => {
        const found = text()
        if (found !== undefined) sendBack(facts.origin.sessionId, found)
      }} />
    )
  }
  return (
    <SourceAnchor sessionId={props.sessionId} messageId={messageId} registerAnchor={props.registerAnchor} t={t}>
      {enabled && <IconButton look="message" label={t('explain.action')} icon={<ExplainIcon />} portal={portal} tooltipSide="top"
        onPointerEnter={preloadWorkspace} onFocus={preloadWorkspace} onClick={() => {
        const found = text()
        if (found !== undefined) ask({ origin: facts.origin, text: found, messageId, preset: explainPreset() })
      }} />}
    </SourceAnchor>
  )
}

/** Verb of the header button. */
export interface HeaderInjected {
  readonly hooks: EntryInjected['hooks']
  openHome(sourceId: string): void
}

/** Full props of the header button. */
export type HeaderButtonProps = PropsRuntime<'conversation.session.header.utilities'> & InjectFace<HeaderInjected> & PropsLocale<'citeciter'>

/**
 * Conversation header button opening the Citer home tab of this conversation.
 * @param props - Session hooks and the injected verb.
 * @returns a toolbar icon button, hidden in subagent Sessions and Topics.
 */
export function HeaderButton({ sessionId, useSession, useSessions, useEntries, useDocumentPortal, openHome, t }: HeaderButtonProps) {
  const subagent = useSession(session => session.subagent !== null)
  const topic = useSessions(state => isTopicSession(state.byId[sessionId]))
  const portal = useDocumentPortal()
  const enabled = useEntries(value => entryEnabled(value, 'header'))
  if (subagent || topic || !enabled) return null
  return <IconButton label={t('header.open')} icon={<CiterIcon />} portal={portal} onPointerEnter={preloadWorkspace}
    onFocus={preloadWorkspace} onClick={() => { openHome(sessionId) }} />
}

/** Verbs of the document preview action. */
export interface DocumentActionInjected {
  readonly hooks: EntryInjected['hooks']
  canRead(path: string): boolean
  openWorkspace(sourceId: string, path: string): void
}

/** Full props of the document preview header action. */
export type ReadActionProps = PropsRuntime<'sidebar.right.tab.document.actions'> & InjectFace<DocumentActionInjected> & PropsLocale<'citeciter'>

/**
 * "Read with Citer" in a document preview's header, for files the reader supports. It carries its words: as an icon among
 * the host's icons new users did not find the way into the reader.
 * @param props - the previewed file's path and the injected reader verbs.
 * @returns a small text button, or nothing.
 */
export function ReadAction({ absolutePath, sessionId, useEntries, canRead, openWorkspace, t }: ReadActionProps) {
  const enabled = useEntries(value => entryEnabled(value, 'file'))
  if (!enabled || !canRead(absolutePath)) return null
  return <Button size="sm" icon={<BookIcon />} className={css.read} onClick={() => { openWorkspace(sessionId, absolutePath) }}>{t('reader.open')}</Button>
}
