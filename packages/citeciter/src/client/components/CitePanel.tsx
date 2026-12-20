import { t, useLocale } from '../i18n.ts'
import { ToolRow } from './ToolMessage.tsx'
import { ContextRow } from './ContextRow.tsx'
import { RetryRow, TurnErrorRow } from './TurnStatusRows.tsx'
import { TopicUsage } from './TopicUsage.tsx'
import { useCompactNavigation } from '../compact-navigation.ts'
import { useTranscriptPosition } from '../transcript-position.ts'
import { TopicHeader } from './TopicHeader.tsx'
import { UserMessageBody } from './UserMessageBody.tsx'
import type { NativeComposer, DeliveryMode } from '../native-composer.ts'
import { EMPTY_DRAFT_VIEW, type DraftController, type DraftSnapshot } from '../draft-controller.ts'
import { MessageAttachments } from './MessageAttachments.tsx'
import { FileAttachments } from './FileAttachments.tsx'
import { FileDropHint } from './FileDropHint.tsx'
import { useFileDrop } from '../file-drop.ts'
import { NativeQueue } from './NativeQueue.tsx'
import { NativeInteraction } from './NativeInteraction.tsx'
import type { InteractionSnapshot } from '../host-ui-adapter.ts'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-store'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import type { CiteOverlaySnapshot } from '../types.ts'
import type { SelectionSurfaces } from '../wheel-gesture.ts'
import type { FileOpener } from '../native-file-link.ts'
import type { CompanionSnapshot } from '../companion-controller.ts'
import type { CompanionActions, DocumentActions, OverlayActions, TeacherActions } from '../view-actions.ts'
import { TeacherNotice } from './TeacherNotice.tsx'
import type { DocumentLibrarySnapshot } from '../document-library.ts'
import { LibraryDocument } from './LibraryDocument.tsx'
import type { ListPage, ListRequest } from './TopicNavigation.tsx'
import {
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Button,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { INITIAL_COMPANION_SNAPSHOT, type CompanionPhase } from '../companion-controller.ts'
import type { PendingQuestion, TopicMessage } from '../../topic.ts'
import { parseNextQuestions } from '../prompt.ts'
import { transcriptRows } from './transcript-rows.ts'
import { sourceSetupHint } from '../topic-presentation.ts'
import mascotUrl from '../assets/citeciter-mascot.png'
import { CiterPet } from './CiterPet.tsx'
import { TopicQuestions } from './TopicQuestions.tsx'
import { OverlayPortal } from './OverlayPortal.tsx'
import { RichAnswer } from './RichAnswer.tsx'
import { ReasoningDisclosure } from './ReasoningDisclosure.tsx'
import css from './CiteCiter.module.css'
import { en as panelEn, zh as panelZh } from '../locales/panel.ts'
import { usePanelDrag } from '../panel-drag.ts'
import { findContainingFrame, observeTabHeight, useHostDock } from '../host-dock.ts'
import { projectLearningCards } from '../../learning.ts'
import { serializeDraftReferences } from '../draft-references.ts'
import { withLearningRoute } from '../learning-route.ts'
import { ReferenceAttachments } from './ReferenceAttachments.tsx'
import { LearningRoute } from './LearningRoute.tsx'
import { LearningCards } from './LearningCards.tsx'
import { TopicComposer } from './TopicComposer.tsx'
import { TopicNavigation, TopicRow } from './TopicNavigation.tsx'
import { TopicTitle } from './TopicTitle.tsx'
import learningCss from './LearningWorkspace.module.css'
import { headOf } from '../../text-units.ts'

const EMPTY_QUESTIONS: readonly PendingQuestion[] = []

/** Header status appears only while something is happening or needs attention. */
const phaseLabel = (): Record<CompanionPhase, string | null> => ({
  idle: null,
  creating: t('panel.phase.creating'),
  ready: null,
  running: t('panel.phase.running'),
  stopping: t('panel.phase.stopping'),
  stopped: t('panel.phase.stopped'),
  error: t('panel.phase.error'),
})

function compactPreview(text: string, limit = 120): string {
  const compact = text.replaceAll(/\s+/g, ' ').trim()
  return compact.length > limit ? headOf(compact, limit) + '…' : compact
}

function localizedNotice(text: string): string {
  const keys = ['panel.notice.deletedElsewhere', 'panel.notice.deleted', 'panel.notice.cleanup', 'panel.notice.stopRequested', 'panel.error.noSourceModel', 'panel.error.sourceSessionUnsaved'] as const
  for (const key of keys) if (text === panelZh[key] || text === panelEn[key]) return t(key)
  return text
}

function friendlyFailure(text: string): string {
  const hint = sourceSetupHint(text)
  if (hint !== undefined) return t(hint)
  const known: Readonly<Record<string, Parameters<typeof t>[0]>> = {
    '这个 Topic 的模型在当前 DSH 中不可用。草稿已保留，请在模型菜单中选择可用模型后发送。': 'panel.error.modelSelectionRequired',
    'Citer 来源存储不可用': 'panel.error.sourceUnavailable',
    'Citer 来源目录不可用': 'panel.error.sourceDirectoryUnavailable',
  }
  const key = known[text]
  return key === undefined ? text.replaceAll(/https?:\/\/[^\s)]+/gu, t('panel.error.modelAddress')) : t(key)
}


function AssistantTurn({
  message,
  disabled,
  onQuestion,
  reportParseError,
}: {
  readonly message: Extract<TopicMessage, { role: 'assistant' }>
  readonly disabled: boolean
  readonly onQuestion: (question: string) => void
  readonly reportParseError: (messageId: string) => void
}) {
  useLocale()
  const parsed = useMemo(
    () => parseNextQuestions(message.text, message.streaming),
    [message.streaming, message.text],
  )
  useEffect(() => {
    if (!message.streaming && parsed.invalid) reportParseError(message.id)
  }, [message.id, message.streaming, parsed.invalid, reportParseError])
  return (
    <article className={css.assistantTurn} data-citeciter-message={message.renderKey ?? message.id} data-row={parsed.text === '' ? 'process' : undefined}>
      {message.reasoning !== null && message.reasoning.trim() !== '' && (
        <ReasoningDisclosure text={message.reasoning} active={message.streaming && message.text === ''} />
      )}
      {parsed.text !== '' && <RichAnswer text={parsed.text} streaming={message.streaming} />}
      {!message.streaming && parsed.questions.length === 3 && (
        <fieldset className={css.nextQuestions}>
          <legend>{t('panel.nextQuestions')}</legend>
          {parsed.questions.map((question) => (
            <button
              type="button"
              key={question}
              disabled={disabled}
              onClick={() => onQuestion(question)}
            >
              {question}
            </button>
          ))}
        </fieldset>
      )}
    </article>
  )
}

export interface CitePanelProps {
  readonly drafts: Omit<DraftController, 'getSnapshot' | 'subscribe' | 'dispose'>
  readonly useDrafts: SnapshotSelectorHook<DraftSnapshot>
  readonly nativeComposer: NativeComposer
  readonly useCompanion: SnapshotSelectorHook<CompanionSnapshot>
  readonly useOverlay: SnapshotSelectorHook<CiteOverlaySnapshot>
  readonly useInteractions: SnapshotSelectorHook<InteractionSnapshot>
  readonly useSubmission: SnapshotSelectorHook<DeliveryMode>
  readonly bus: OverlayActions
  readonly companion: CompanionActions
  readonly closePanel: () => void
  /** Citer's documents: the library list and opening documents in the sidebar or this panel. */
  readonly documents: DocumentActions
  /** Teacher mode's offer, shown at the top while Citer is open. */
  readonly teacher: TeacherActions
  readonly useLibrary: SnapshotSelectorHook<DocumentLibrarySnapshot>
  readonly reportParseError: (messageId: string) => void
  /** Host standard prop: the session list, used to show source titles on reference chips. */
  readonly useSessions?: UseSessions
  /** Makes text selected in the transcript a Citer action source that continues this Topic. */
  readonly registerSurface?: SelectionSurfaces['register']
  /** Opens a source-workspace file in DSH's right sidebar. */
  readonly openFile?: FileOpener
  /**
   * `tab` renders inside a DSH right-sidebar tab, which owns placement, size, splitting,
   * floating and closing; `overlay` is Citer's own dock for hosts without that sidebar.
   */
  readonly host?: 'overlay' | 'tab'
  /** In a sidebar tab: whether the tab is on screen. */
  readonly tabVisible?: boolean
}

/** Text selected inside the transcript element, or null. */
function transcriptSelection(transcript: HTMLElement): string | null {
  const selection = window.getSelection()
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return null
  if (!transcript.contains(selection.getRangeAt(0).commonAncestorContainer)) return null
  const text = selection.toString().trim()
  return text === '' ? null : headOf(text, 32_000)
}

/**
 * Render the independent Topic workspace on the right edge of the shell.
 * @param props - shared panel bus, Topic controller, and host callbacks.
 * @returns the responsive Topic dock and its dialogs, or null while closed.
 */
export function CitePanel({ nativeComposer, drafts, useDrafts, useCompanion, useOverlay, useInteractions, useSubmission, useSessions, bus, companion, closePanel, documents, teacher, useLibrary, reportParseError, registerSurface, openFile, host = 'overlay', tabVisible = true }: CitePanelProps) {
  const locale = useLocale()
  const overlay = useOverlay(value => value)
  const inTab = host === 'tab'
  const open = inTab ? tabVisible : overlay.panelOpen && overlay.host === 'overlay'
  // DSH keeps the overlay mounted even when a sidebar tab owns the transcript.
  const snapshot = useCompanion(value => open ? value : INITIAL_COMPANION_SNAPSHOT)
  const sessionRows = useSessions?.(value => open ? value.byId : undefined)
  const sourceTitle = useCallback((sessionId: string) => sessionRows?.[sessionId as SessionId]?.displayTitle, [sessionRows])
  const pendingInteraction = useInteractions(value => snapshot.active === null ? undefined : value.get(snapshot.active.topic.sessionId as SessionId))
  const draftKey = snapshot.active?.topic.sessionId ?? snapshot.sourceSessionId ?? 'new'
  const draft = useDrafts(value => value[draftKey] ?? EMPTY_DRAFT_VIEW)
  const question = draft.content.text
  const runDraft = useCallback((operation: Promise<unknown>) => { void operation.catch(error => setAttachmentError(String(error))) }, [])
  const setQuestion = (value: string) => runDraft(drafts.setText(draftKey, value))
  const defaultDelivery = useSubmission(value => value)
  const [deliveryOverride, setDeliveryOverride] = useState<{ key: string, base: DeliveryMode, mode: DeliveryMode } | null>(null)
  const delivery = deliveryOverride !== null && deliveryOverride.key === draftKey && deliveryOverride.base === defaultDelivery ? deliveryOverride.mode : defaultDelivery
  const setDelivery = (mode: DeliveryMode) => setDeliveryOverride({ key: draftKey, base: defaultDelivery, mode })
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const consumedSeeds = useRef(new Set<string>())
  const [views, setViews] = useState<Record<string, 'explain' | 'cards'>>({})
  const cards = useMemo(() => projectLearningCards(snapshot.active?.messages ?? []), [snapshot.active?.messages])
  // Without DSH's right sidebar, a library document opens here, as a page beside the conversation.
  const panelDocument = host === 'tab' ? null : overlay.document
  const panelDocumentTitle = useLibrary(value => panelDocument === null ? undefined : value.documents.find(document => document.documentId === panelDocument.documentId)?.title)
  const [documentShown, setDocumentShown] = useState(false)
  useEffect(() => { if (panelDocument !== null) setDocumentShown(true) }, [panelDocument?.revision])
  const panelDocumentDeleted = useLibrary(value => panelDocument !== null && value.deleted.includes(panelDocument.documentId))
  useEffect(() => { if (panelDocumentDeleted) { setDocumentShown(false); bus.closeDocument() } }, [panelDocumentDeleted, bus])
  // The card tab exists only once a Topic has cards.
  const view: 'explain' | 'cards' | 'document' = documentShown && panelDocument !== null ? 'document' : cards.cards.length === 0 ? 'explain' : views[draftKey] ?? 'explain'
  const setView = (next: 'explain' | 'cards') => { setDocumentShown(false); setViews(current => ({ ...current, [draftKey]: next })) }
  const [listRequest, setListRequest] = useState<ListRequest | undefined>(undefined)
  const documentInput = useRef<HTMLInputElement>(null)
  const importing = useLibrary(value => value.importing)
  const libraryError = useLibrary(value => value.error)
  const [renameRequest, setRenameRequest] = useState(0)
  // Every logged context row is listed by default; the Topic menu can narrow the list to notices.
  const [allContext, setAllContext] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState<{ readonly sessionId: string, readonly title: string } | null>(null)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [widthPercent, setWidthPercent] = useState(snapshot.settings.panelWidthPercent)
  const dockWidthPercent = widthPercent
  const resizeOrigin = useRef<{ x: number, width: number, frameWidth: number } | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const transcript = useTranscriptPosition(draftKey, snapshot.active?.messages)
  const [transcriptNode, setTranscriptNode] = useState<HTMLDivElement | null>(null)
  const transcriptRef = useCallback((node: HTMLDivElement | null) => { transcript.ref(node); setTranscriptNode(node) }, [transcript.ref])
  const modalReturnFocusRef = useRef<HTMLElement | null>(null)
  const active = snapshot.active
  const activeTopicId = active?.topic.sessionId
  const activeSourceId = active?.topic.sourceSessionId
  // A Topic asked from a document names it and the line, and can open it there again.
  const citationEntry = active?.topic.citation?.entry
  const citedDocument = citationEntry?.kind === 'document-range' && active?.documentTitle !== undefined
    ? { documentId: citationEntry.documentId, offset: citationEntry.startOffset, title: active.documentTitle, line: active.documentLine }
    : null
  // Topic tools run in the source Session's workspace, so its root resolves their paths.
  useEffect(() => {
    if (transcriptNode === null || registerSurface === undefined || activeTopicId === undefined || activeSourceId === undefined) return
    return registerSurface(transcriptNode, () => {
      const text = transcriptSelection(transcriptNode)
      return text === null ? null : { kind: 'topic', sourceSessionId: activeSourceId as SessionId, topicSessionId: activeTopicId, displayText: text }
    })
  }, [transcriptNode, registerSurface, activeTopicId, activeSourceId])
  const addFiles = (batch: readonly File[]) => {
    if (active === null) return
    const key = active.topic.sessionId
    void drafts.addFiles(key, batch).then(() => {
      setAttachmentError(null)
    }).catch(error => setAttachmentError(String(error)))
  }
  const canDropFiles = active !== null && active.topic.modelConfig !== undefined
  const fileDrop = useFileDrop(open, canDropFiles, addFiles)
  const canAsk = active?.topic.modelSelectionRequired !== true && (snapshot.phase === 'ready' || snapshot.phase === 'stopped' || snapshot.phase === 'error' || snapshot.phase === 'running')
  const dock = useHostDock(panelRef, open && !inTab, widthPercent, overlay.presentation === 'floating', overlay.activation)
  const compact = !inTab && dock?.mode === 'page'
  const suspended = !inTab && dock?.mode === 'suspended'
  const floating = !inTab && overlay.presentation === 'floating' && !compact && !suspended
  useCompactNavigation(panelRef, open && compact)
  const drag = usePanelDrag(panelRef, floating, bus.setPresentation)
  const floatPosition = drag.position
  const docked = !floating && dock?.mode === 'columns'
  const composerVisible = open && (inTab || floating || docked || compact)
  const composerFolded = false

  useEffect(() => {
    if (inTab && open && panelRef.current !== null) return observeTabHeight(panelRef.current)
  }, [inTab, open])
  useEffect(() => open ? companion.retainVisible() : undefined, [companion, open])
  useEffect(() => { if (active !== null) void drafts.ensure(active.topic.sessionId).catch(() => { /* Draft controller exposes the load error. */ }) }, [drafts, active?.topic.sessionId])

  useEffect(() => setWidthPercent(snapshot.settings.panelWidthPercent), [snapshot.settings.panelWidthPercent])
  useEffect(() => {
    setDeleteTarget(null)
    setDeleteConfirmation('')
    setDeleteError(null)
  }, [snapshot.sourceSessionId])
  useEffect(() => {
    if (deleteTarget !== null && deleteTarget.sessionId !== active?.topic.sessionId) {
      setDeleteTarget(null)
      setDeleteConfirmation('')
    }
  }, [active?.topic.sessionId, deleteTarget])
  useEffect(() => {
    const citation = overlay.boardCitation
    if (!composerVisible || !draft.ready || citation === null || active?.topic.sessionId !== citation.topicSessionId) return
    let cancelled = false
    const focusOrigin = document.activeElement
    void drafts.append(citation.topicSessionId, '', [{ id: `board-${citation.id}`, kind: 'board', label: '板书引用', content: citation.prompt }]).then(() => {
      setViews(current => ({ ...current, [citation.topicSessionId]: 'explain' }))
      bus.clearBoardCitation(citation.id)
      if (!cancelled && document.activeElement === focusOrigin) composerRef.current?.focus()
    }).catch(error => setAttachmentError(String(error)))
    return () => { cancelled = true }
  }, [active?.topic.sessionId, bus, overlay.boardCitation, drafts, composerVisible, draft.ready])
  useEffect(() => {
    // A reopened dock first measures its host while its body is hidden. Focus
    // only after that layout is committed, never from an earlier animation frame.
    if (!composerVisible || !draft.ready) return
    let cancelled = false
    const focusOrigin = document.activeElement
    for (const seed of snapshot.composeSeeds) {
      if (active?.topic.sessionId !== seed.sessionId || consumedSeeds.current.has(seed.id)) continue
      consumedSeeds.current.add(seed.id)
      void drafts.append(seed.sessionId, seed.question, seed.references).then(() => {
        companion.consumeComposeSeed(seed.id)
        if (!cancelled && document.activeElement === focusOrigin) composerRef.current?.focus()
      }).catch(error => { consumedSeeds.current.delete(seed.id); setAttachmentError(String(error)) })
    }
    return () => { cancelled = true }
  }, [snapshot.composeSeeds, active?.topic.sessionId, companion, drafts, composerVisible, draft.ready])
  const modalTitle = deleteTarget !== null ? t('panel.delete.title') : null
  useEffect(() => {
    if (modalTitle === null) return
    const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')]
      .find((element) => element.getAttribute('aria-label') === modalTitle)
    if (dialog === undefined) return
    const appRoot = document.getElementById('root')
    const rootWasInert = appRoot?.hasAttribute('inert') ?? false
    const rootAriaHidden = appRoot?.getAttribute('aria-hidden') ?? null
    appRoot?.setAttribute('inert', '')
    appRoot?.setAttribute('aria-hidden', 'true')
    const focusable = () => [...dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.offsetParent !== null)
    const frame = requestAnimationFrame(() => {
      if (!dialog.contains(document.activeElement)) focusable()[0]?.focus()
    })
    const trapFocus = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const candidates = focusable()
      const first = candidates[0]
      const last = candidates.at(-1)
      if (first === undefined || last === undefined) return
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    dialog.addEventListener('keydown', trapFocus)
    const returnFocus = modalReturnFocusRef.current
    return () => {
      cancelAnimationFrame(frame)
      dialog.removeEventListener('keydown', trapFocus)
      if (appRoot !== null) {
        appRoot.toggleAttribute('inert', rootWasInert)
        if (rootAriaHidden === null) appRoot.removeAttribute('aria-hidden')
        else appRoot.setAttribute('aria-hidden', rootAriaHidden)
      }
      requestAnimationFrame(() => {
        if (returnFocus?.isConnected === true) returnFocus.focus()
        else panelRef.current?.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])')?.focus()
      })
    }
  }, [modalTitle])

  const addQuestion = useCallback((value: string) => {
    runDraft(drafts.append(draftKey, value, []))
    composerRef.current?.focus()
  }, [draftKey, drafts, runDraft])
  const load = nativeComposer.attachment
  const projectRows = useMemo(() => {
    const openTopicFile = openFile === undefined || activeSourceId === undefined ? undefined
      : (path: string, line?: number) => openFile(activeSourceId, path, line)
    return transcriptRows((message, children) => {
      if (message.role === 'tool') {
        return <ToolRow key={message.id} message={message} childCalls={children} sessionId={draftKey} load={load} openFile={openTopicFile} />
      }
      if (message.role === 'user') return (
        <article key={message.id} className={css.userTurn} data-citeciter-message={message.id} aria-label={t('panel.userMessage')}>
          <MessageAttachments sessionId={draftKey} attachments={message.attachments ?? []} load={load} />
          <UserMessageBody text={message.text} questionReply={message.questionReply} sourceTitle={sourceTitle} stageClassName={learningCss.questionDetails} />
        </article>
      )
      if (message.role === 'error') return <TurnErrorRow key={message.id} message={message} friendly={friendlyFailure} />
      if (message.role === 'retry') return <RetryRow key={message.id} message={message} friendly={friendlyFailure} />
      if (message.role === 'context') return <ContextRow key={message.id} message={message} />
      return (
        <AssistantTurn
          key={message.renderKey ?? message.id}
          message={message}
          disabled={!canAsk}
          onQuestion={addQuestion}
          reportParseError={reportParseError}
        />
      )
    })
  }, [activeSourceId, addQuestion, canAsk, draftKey, load, locale, openFile, reportParseError, sourceTitle])
  const messages = active?.messages
  const boundaries = useRef(new Map<string, string | null>())
  const [pageRevision, setPageRevision] = useState(0)
  const page = useMemo(() => messages === undefined || view !== 'explain' ? null
    : projectRows.page(messages, allContext, boundaries.current.get(draftKey)),
    [messages, view, projectRows, allContext, draftKey, pageRevision])
  useLayoutEffect(() => {
    if (page?.rows.length) boundaries.current.set(draftKey, page.first)
  }, [draftKey, page])
  const reveal = (trigger: HTMLElement, first: string | null) => {
    transcript.beforePrepend(trigger)
    boundaries.current.set(draftKey, first)
    setPageRevision(value => value + 1)
  }

  if (!open) return null

  // The projected turn already retains the failure details and retry context.
  // Keep standalone action errors visible, but announce an identical failure only once.
  const transcriptError = snapshot.error !== null && !messages?.some(message =>
    message.role === 'error' && message.text === snapshot.error) ? snapshot.error : null

  const submit = (event: FormEvent, mode: DeliveryMode = delivery, retry = false) => {
    event.preventDefault()
    if (!canAsk || !draft.ready || draft.sending || snapshot.modelRouteSaving || snapshot.reasoningEffortSaving) return
    const value = question.trim()
    if (!retry && value === '' && draft.content.references.length === 0 && draft.content.files.length === 0) return
    runDraft(drafts.submit(draftKey, (content, files, requestId) => companion.ask(
      withLearningRoute(serializeDraftReferences(content.text, content.references), snapshot.settings.learningRoute ?? false),
      files.map(file => file.id), mode, requestId, draftKey,
    ), retry).then(sent => { if (sent) transcript.followLatest() }))
  }
  const newTopicDisabled = snapshot.phase === 'creating' || snapshot.sourceSessionId === null
  const blankSource = snapshot.sourceSessionId === null || sessionRows?.[snapshot.sourceSessionId as SessionId]?.blank === true
  const openNewTopic = () => { setDocumentShown(false); void companion.createFree('') }
  const openTopic = (id: string) => { setDocumentShown(false); void companion.openTopic(id) }
  const openList = (page: ListPage) => setListRequest(current => ({ page, revision: (current?.revision ?? 0) + 1 }))

  const requestDelete = () => {
    if (active === null) return
    modalReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDeleteTarget({ sessionId: active.topic.sessionId, title: active.topic.title })
    setDeleteConfirmation('')
    setDeleteError(null)
  }
  const confirmDelete = async () => {
    if (
      deleteTarget === null
      || deleteConfirmation !== deleteTarget.sessionId
      || snapshot.deleting
    ) return
    setDeleteError(null)
    if (await companion.deleteTopic(deleteConfirmation) === false) {
      setDeleteError(t('panel.error.deleteFailed'))
    } else drafts.forget(deleteConfirmation)
  }
  const updateWidth = (next: number) => {
    const value = Math.max(28, Math.min(55, Math.round(next)))
    setWidthPercent(value)
    void companion.setSetting('panelWidthPercent', value)
  }
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    resizeOrigin.current = {
      x: event.clientX,
      width: widthPercent,
      frameWidth: findContainingFrame(panelRef.current)?.getBoundingClientRect().width ?? window.innerWidth,
    }
  }
  const moveResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = resizeOrigin.current
    if (origin === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    setWidthPercent(Math.max(28, Math.min(55, Math.round(
      origin.width + (origin.x - event.clientX) / origin.frameWidth * 100,
    ))))
  }
  const endResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = resizeOrigin.current
    if (origin === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    resizeOrigin.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
    updateWidth(origin.width + (origin.x - event.clientX) / origin.frameWidth * 100)
  }
  const resizeKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    updateWidth(widthPercent + (event.key === 'ArrowLeft' ? 1 : -1))
  }

  const recent = snapshot.topics.slice(0, 4).filter(topic => topic.sessionId !== activeTopicId).slice(0, 3)
  const start = () => <div className={css.emptyState}>
    <div className={css.startPage}>
      <img className={css.emptyMascot} src={mascotUrl} alt="" />
      <h2>{t('panel.empty.title')}</h2>
      <p>{t(active === null && blankSource && snapshot.settings.defaultCiterModel == null ? 'panel.empty.firstStep' : 'panel.empty.description')}</p>
      <div className={css.emptyActions}>
        {active === null
          ? <Button variant="primary" size="sm" disabled={newTopicDisabled} onClick={openNewTopic}>{t('panel.newTopic')}</Button>
          : <Button variant="primary" size="sm" onClick={() => composerRef.current?.focus()}>{t('panel.empty.write')}</Button>}
        <Button variant="outline" size="sm" disabled={importing} onClick={() => documentInput.current?.click()}>{importing ? t('settings.reader.importing') : t('settings.reader.openFile')}</Button>
        <Button variant="outline" size="sm" onClick={() => openList('documents')}>{t('panel.empty.library')}</Button>
      </div>
      {libraryError !== null && <div className={css.panelError} role="alert">{libraryError}</div>}
      {snapshot.phase === 'creating' && <div className={css.loadingCard}>{t('panel.phase.creating')}</div>}
      {snapshot.error !== null && <div className={css.panelError} role="alert">{friendlyFailure(snapshot.error)}</div>}
      {recent.length > 0 && <div className={css.recent}>
        <div className={css.recentHeading}>
          <strong>{snapshot.includeArchived ? t('panel.nav.archived') : t('panel.empty.recent')}</strong>
          <button type="button" onClick={() => openList('topics')}>{t('panel.empty.all')} ›</button>
        </div>
        {recent.map(topic => <TopicRow key={topic.sessionId} topic={topic} onOpen={openTopic} />)}
      </div>}
    </div>
  </div>
  const firstTurn = active !== null && active.messages.length === 0
  const hasExcerpt = draft.content.references.some(reference => reference.kind === 'excerpt')
  const blankTopic = firstTurn && !active.topic.archived && snapshot.phase === 'ready' && active.topic.citation === null && snapshot.draftQuote === null
  const quote = active?.topic.citation?.displayText ?? snapshot.draftQuote
  const body = (
    <>
    {snapshot.topicsStatus === 'error' && <p className={css.panelError} role="alert">{t('panel.error.topics')}{snapshot.topicsError === null ? null : friendlyFailure(snapshot.topicsError)}</p>}
    {snapshot.notice !== null && <div className={css.panelNotice} role="status">{localizedNotice(snapshot.notice)}</div>}
    {overlay.teacher !== null && <TeacherNotice suggestion={overlay.teacher} actions={teacher} variant="bar" />}

    <input ref={documentInput} type="file" hidden accept=".md,.markdown,.txt,text/plain,text/markdown" onChange={(event) => {
      const input = event.currentTarget
      const file = input.files?.[0]
      input.value = ''
      if (file !== undefined) void documents.importFile(file)
    }} />
    {active === null && snapshot.draftQuote === null && view !== 'document' ? (
      start()
    ) : (
      <>
        {/* One line: what the Topic cites, and for a document where it comes from. */}
        {quote !== null && <details className={css.contextBar}>
          <summary>
            <span className={css.contextQuote}>{firstTurn && quote === active.topic.title ? t('panel.empty.showQuote') : t('panel.quote') + compactPreview(quote, 70)}</span>
            {citedDocument !== null && <span className={css.contextSource}>
              <span>{citedDocument.line === undefined ? citedDocument.title : t('settings.reader.citedAt', { title: citedDocument.title, line: citedDocument.line })}</span>
              <button type="button" onClick={(event) => { event.preventDefault(); documents.open(citedDocument.documentId, citedDocument.offset) }}>{t('settings.reader.open')}</button>
            </span>}
          </summary>
          <blockquote>{quote}</blockquote>
        </details>}
        {active !== null && !active.topic.sourceAvailable && <p className={css.panelNotice} role="status">{t('panel.sourceUnavailable')}</p>}

        <LearningRoute enabled={snapshot.settings.learningRoute ?? false} messages={active?.messages ?? []} />

        {(cards.cards.length > 0 || panelDocument !== null) && <div className={css.views} role="tablist" aria-label={t('panel.content')}>
          <button type="button" role="tab" aria-selected={view === 'explain'} onClick={() => setView('explain')}>{t('panel.conversation')}</button>
          {cards.cards.length > 0 && <button type="button" role="tab" aria-selected={view === 'cards'} onClick={() => setView('cards')}>{t('panel.cardsCount', { count: cards.cards.length })}</button>}
          {panelDocument !== null && <span className={css.documentTab}>
            <button type="button" role="tab" aria-selected={view === 'document'} title={panelDocumentTitle} onClick={() => setDocumentShown(true)}>{panelDocumentTitle ?? t('settings.reader.title')}</button>
            <button type="button" className={css.documentClose} aria-label={t('settings.reader.close')} title={t('settings.reader.close')} onClick={() => { setDocumentShown(false); bus.closeDocument() }}>×</button>
          </span>}
        </div>}
        {view === 'document' && panelDocument !== null && <div className={css.documentPane}>
          <LibraryDocument documentId={panelDocument.documentId} focus={panelDocument.offset === undefined ? undefined : { offset: panelDocument.offset, revision: panelDocument.revision }}
            library={documents} registerSurface={registerSurface ?? (() => () => {})} sourceSessionId={() => snapshot.sourceSessionId} />
        </div>}

        {view === 'explain' && (blankTopic ? start() : <div ref={transcriptRef} className={css.transcript} tabIndex={-1} aria-live="polite" onScroll={transcript.onScroll}>
          {firstTurn && !active.topic.archived && hasExcerpt && snapshot.phase === 'ready' && draft.ready && !draft.pending && !draft.sending && question.trim() === '' && <fieldset className={css.nextQuestions}>
            <legend>{t('panel.empty.draft')}</legend>
            {(['panel.empty.explain', 'panel.empty.example'] as const).map(key => <button type="button" key={key} onClick={() => addQuestion(t(key))}>{t(key)}</button>)}
          </fieldset>}
          {page !== null && page.hidden > 0 && <div className={css.earlierMessages} onMouseDown={event => event.preventDefault()}>
            <Button size="sm" variant="outline" onClick={event => reveal(event.currentTarget, page.earlier)}>{t('transcript.earlier')}</Button>
            {page.earlier !== null && <Button size="sm" variant="outline" onClick={event => reveal(event.currentTarget, null)}>{t('transcript.showAll')}</Button>}
          </div>}
          {page?.rows}
          {snapshot.phase === 'creating' && <div className={css.loadingCard}>{t('panel.phase.creating')}</div>}
          {transcriptError !== null && (
            <p className={css.panelError} data-citeciter-error role="alert">{friendlyFailure(transcriptError)}</p>
          )}
        </div>)}
        {view === 'cards' && active !== null && <div className={learningCss.content}><LearningCards key={active.topic.sessionId}
          projection={cards} recall={snapshot.settings.activeRecall ?? false}
          setRecall={value => { void companion.setSetting('activeRecall', value) }} disabled={snapshot.settingsSaveStatus === 'saving'}
          topicTitle={active.topic.title} topicId={active.topic.sessionId}
          source={active.topic.citation?.displayText ?? t('panel.freeDiscussion')} onRevise={() => {
            addQuestion(t('panel.cards.revisePrompt'))
            setView('explain')
            requestAnimationFrame(() => composerRef.current?.focus())
          }}
        /></div>}
        {view !== 'explain' && snapshot.error !== null && <p className={css.panelError} role="alert">{friendlyFailure(snapshot.error)}</p>}


        {active !== null && <NativeQueue sessionId={active.topic.sessionId} native={nativeComposer} />}
        {pendingInteraction !== undefined && <NativeInteraction key={pendingInteraction.key} pending={pendingInteraction} messages={active?.messages ?? []} />}
        <TopicQuestions sessionId={active?.topic.sessionId ?? ''} native={nativeComposer}
          pending={active?.pendingQuestions ?? (active?.pendingQuestion == null ? EMPTY_QUESTIONS : [active.pendingQuestion])}>
            <TopicComposer permission={active?.topic.permission ?? 'read-only'} onPermission={mode => { void companion.setPermission(mode) }} delivery={delivery} onDelivery={setDelivery}
              onFiles={addFiles} question={question} route={draft.ready ? active?.topic.modelConfig : undefined} providers={snapshot.providers}
              phase={snapshot.phase} canSend={canAsk && draft.ready && !draft.sending && !draft.pending && active !== null && (question.trim() !== '' || draft.content.references.length > 0 || draft.content.files.length > 0)}
              routeSaving={snapshot.modelRouteSaving || snapshot.reasoningEffortSaving}
              folded={composerFolded} inputRef={composerRef} onQuestion={setQuestion} onSubmit={submit}
              onComposition={value => drafts.setComposing(draftKey, value)}
              placeholder={t(firstTurn ? hasExcerpt ? 'panel.placeholder.excerpt' : 'panel.placeholder.new' : 'panel.placeholder')}
              attachments={<>
                {active?.topic.modelSelectionRequired === true && <p role="status">{t('panel.error.modelSelectionRequired')}</p>}
                {(attachmentError || draft.error) && <p role="alert">{attachmentError || draft.error}</p>}
                {draft.pending && !draft.sending && <p role="status">{t('panel.draft.pending')}<button type="button" onClick={() => runDraft(drafts.reconcile(draftKey))}>{t('panel.draft.reconcile')}</button><button type="button" onClick={event => submit(event, delivery, true)}>{t('panel.draft.retrySend')}</button></p>}
                {!draft.ready && draft.error && <button type="button" onClick={() => runDraft(drafts.ensure(draftKey))}>{t('panel.draft.reload')}</button>}
                {draft.missing.map(file => <button type="button" key={file.id} onClick={() => runDraft(drafts.removeFile(draftKey, file.id))}>{t('panel.draft.removeMissing', { name: file.name })}</button>)}
                <FileAttachments native={nativeComposer} sessionId={draftKey} files={draft.files} remove={id => runDraft(drafts.removeFile(draftKey, id))} />
                <ReferenceAttachments references={draft.content.references} sourceTitle={sourceTitle} onRemove={id => runDraft(drafts.removeReference(draftKey, id))} />
              </>}
              onExpand={() => {
                requestAnimationFrame(() => composerRef.current?.focus())
              }}
              onStop={() => { void companion.stop() }}
              onModel={(provider, model) => { void companion.setModelRoute(provider, model) }}
              onReasoning={effort => { void companion.setReasoningEffort(effort) }}
            />
        </TopicQuestions>
        {/* Like DSH's footer under its composer: this Topic's own token usage. */}
        {active?.usage !== undefined && <div className={css.usageBar}><TopicUsage usage={active.usage} /></div>}
      </>
    )}
    </>
  )
  const deleteModal = (
    <Modal
      open={deleteTarget !== null}
      onClose={() => {
        if (!snapshot.deleting) setDeleteTarget(null)
      }}
      closeLabel={t('common.close')}
      title={t('panel.delete.title')}
      {...deleteTarget === null ? {} : {
        description: t('panel.delete.description', { title: deleteTarget.title }),
      }}
      footer={(
        <>
          <Button variant="outline" disabled={snapshot.deleting} onClick={() => setDeleteTarget(null)}>{t('common.cancel')}</Button>
          <Button
            variant="outline"
            className={css.deleteAction}
            disabled={deleteTarget === null || deleteConfirmation !== deleteTarget.sessionId || snapshot.deleting}
            onClick={() => { void confirmDelete() }}
          >
            {snapshot.deleting ? t('panel.delete.deleting') : t('panel.delete.confirm')}
          </Button>
        </>
      )}
    >
      {deleteTarget !== null && (
        <div className={css.deleteForm}>
          <code>{deleteTarget.sessionId}</code>
          <input
            autoFocus
            value={deleteConfirmation}
            disabled={snapshot.deleting}
            aria-label={t('panel.delete.input')}
            placeholder={t('panel.delete.placeholder')}
            onChange={(event) => setDeleteConfirmation(event.currentTarget.value)}
          />
          {deleteError !== null && <div className={css.modalError} role="alert">{friendlyFailure(snapshot.error ?? deleteError)}</div>}
        </div>
      )}
    </Modal>
  )

  const workspace = (
    <section className={css.learningWorkspace}>
      <TopicHeader compact={compact} onBack={closePanel} onClose={inTab ? undefined : closePanel} onDrag={inTab ? undefined : drag.start} status={phaseLabel()[snapshot.phase]}
        title={active === null ? <strong>Citer</strong> : <TopicTitle id={active.topic.sessionId} title={active.topic.title} onRename={companion.rename} renameRequest={renameRequest} />}>
        <TopicNavigation topics={snapshot.topics} activeId={active?.topic.sessionId} archived={snapshot.includeArchived}
          useLibrary={useLibrary} documents={documents} listRequest={listRequest}
          onOpen={openTopic} onNew={openNewTopic} newDisabled={newTopicDisabled} onArchiveView={companion.setIncludeArchived}
          menu={{
            topic: active === null ? undefined : { archived: active.topic.archived },
            busy: snapshot.archiving || snapshot.deleting,
            learningRoute: snapshot.settings.learningRoute ?? false,
            allContext,
            onAllContext: setAllContext,
            onRename: () => setRenameRequest(value => value + 1),
            onLearningRoute: value => { void companion.setSetting('learningRoute', value) },
            onReader: () => openList('documents'),
            onArchive: archived => { void companion.archive(archived) },
            onDelete: requestDelete,
          }}
        />
      </TopicHeader>
      {body}
    </section>
  )

  if (inTab) return (
    <>
      <section ref={panelRef} className={css.tabPanel} data-citeciter-panel data-arrangement="tab" aria-label="Citer" {...fileDrop.handlers}>
        {fileDrop.active && <FileDropHint enabled={canDropFiles} title={active?.topic.title} />}
        {workspace}
      </section>
      {deleteModal}
    </>
  )

  return (
    <>
      {suspended && <CiterPet attention={false} onOpen={() => bus.setPanelOpen(true)} />}
      {drag.dockTarget && <OverlayPortal><div className={css.dockTarget} aria-label={t('panel.dock.drop')} /></OverlayPortal>}
      <OverlayPortal inline={!floating}>
      <aside
      ref={panelRef}
      className={`${css.dock} ${floating ? css.floating : ''}`}
      style={{
        width: floating ? undefined : dock?.width,
        height: floating ? undefined : dock?.height,
        top: floating ? undefined : dock?.top,
        ...(floating && floatPosition !== null ? { left: floatPosition.left, top: floatPosition.top, right: 'auto' } : {}),
        '--citeciter-panel-width': `${dockWidthPercent}vw`,
      } as CSSProperties}
      data-citeciter-panel
      {...fileDrop.handlers}
      data-arrangement={floating ? 'floating' : dock?.mode ?? 'unsupported'}
      aria-hidden={suspended || undefined}
      aria-label="Citer"
    >
      {fileDrop.active && <FileDropHint enabled={canDropFiles} title={active?.topic.title} />}
      {docked && !floating && (
        <div
          className={css.resizeHandle}
          role="separator"
          aria-label={t('panel.dock.resize')}
          aria-orientation="vertical"
          aria-valuemin={28}
          aria-valuemax={55}
          aria-valuenow={widthPercent}
          tabIndex={0}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={() => { resizeOrigin.current = null }}
          onKeyDown={resizeKey}
        />
      )}
      {!floating && dock === null && <p className={css.layoutNotice} role="status">{t('panel.dock.unsupported')}</p>}

      <div className={css.dockBody}>
        {workspace}
      </div>
      </aside>
      </OverlayPortal>

      {!floating && <OverlayPortal><div className={css.fullscreenNotice} role="status">{t('panel.dock.fullscreen')}<button type="button" onClick={() => bus.setPresentation('floating')}>{t('panel.dock.floating')}</button></div></OverlayPortal>}

      {deleteModal}
    </>
  )
}
