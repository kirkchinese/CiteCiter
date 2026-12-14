import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ToolEvidenceProjection } from '../evidence-text.ts'
import type { PanelPresentation } from '../actions.ts'
import type { TeacherSuggestion } from '../topic.ts'

/** One right-click selection inside a rendered assistant model call. */
export interface AssistantCiteSelection {
  readonly entryId: 'citeciter.entry.assistant'
  readonly sourceSessionId: SessionId
  readonly displayText: string
  readonly sourceHintText?: string
  readonly kind: 'assistant-step'
  readonly anchorKey: string
  readonly startOffset: number
  readonly endOffset: number
  readonly prefixText: string
  readonly suffixText: string
  readonly x: number
  readonly y: number
}

/** One right-click whole-card selection on a committed tool result. */
export interface ToolCiteSelection {
  readonly entryId: 'citeciter.entry.tool'
  readonly sourceSessionId: SessionId
  readonly displayText: string
  readonly kind: 'tool-result'
  readonly callId: string
  readonly projection: ToolEvidenceProjection
  readonly anchorKey: string
  readonly x: number
  readonly y: number
}

/** One validated selection claimed by a CiteCiter client entry point. */
export type CiteSelection = AssistantCiteSelection | ToolCiteSelection

/** One explicit request to append a blackboard reference to the Topic composer. */
export interface BoardCitationRequest {
  readonly id: string
  readonly topicSessionId: string
  readonly prompt: string
}

export interface CiteOverlaySnapshot {
  /** Visible: the docked overlay is open, or the right-sidebar tab is on screen. */
  readonly panelOpen: boolean
  /** Where the workspace lives: DSH's right sidebar, or Citer's own overlay. */
  readonly host: 'overlay' | 'tab'
  /** Whether the host offers DSH's right sidebar, so the user can choose between the two. */
  readonly sidebarAvailable: boolean
  /** Explicit navigation request, including reopening a temporarily covered panel. */
  readonly activation: number
  readonly presentation: PanelPresentation
  readonly boardCitation: BoardCitationRequest | null
  /** The library document Citer's own panel shows, when documents cannot open in the sidebar. */
  readonly document: PanelDocument | null
  /** Teacher mode's latest unanswered point worth learning. */
  readonly teacher: TeacherSuggestion | null
}

/** A document shown in Citer's own panel; `revision` changes on every request to show it. */
export interface PanelDocument {
  readonly documentId: string
  readonly offset?: number
  readonly revision: number
}

/** Saved DSH tabs start at navigation revision zero. Only a live open (including the guide)
 * can mount the workspace or hand it off to the standalone panel. */
export function panelTabMode(revision: number, visible: boolean, standalone: boolean): 'close' | 'hidden' | 'overlay' | 'tab' {
  if (revision === 0) return 'close'
  if (!visible) return 'hidden'
  return standalone ? 'overlay' : 'tab'
}

/** Observable panel presentation and board-citation requests; gestures have their own controller. */
export class CiteBus {
  private snapshot: CiteOverlaySnapshot = { panelOpen: false, host: 'overlay', sidebarAvailable: false, activation: 0, presentation: 'side', boardCitation: null, document: null, teacher: null }
  private readonly listeners = new Set<() => void>()

  /** @param reportListenerError - contains one failed browser subscriber. */
  constructor(private readonly reportListenerError: (error: unknown) => void) {}

  /** @returns stable overlay snapshot. */
  getSnapshot = (): CiteOverlaySnapshot => this.snapshot

  /** @param listener - observer. @returns disposer. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Offer one point worth learning; a newer one replaces an unanswered older one. */
  offerTeacher(suggestion: TeacherSuggestion): void {
    this.snapshot = { ...this.snapshot, teacher: suggestion }
    this.notify()
  }

  /** Withdraw the offered point, after it was explained or dismissed. */
  dismissTeacher(): void {
    if (this.snapshot.teacher === null) return
    this.snapshot = { ...this.snapshot, teacher: null }
    this.notify()
  }

  /** Open or close the independent companion dock. */
  setPanelOpen(panelOpen: boolean): void {
    if (!panelOpen && !this.snapshot.panelOpen) return
    this.snapshot = { ...this.snapshot, panelOpen, activation: this.snapshot.activation + (panelOpen ? 1 : 0) }
    this.notify()
  }

  private visibleTabs = 0

  /**
   * Count one Citer sidebar tab on screen. Several can be (split panes, a floating copy); Citer
   * stays open until the last of them is hidden or closed.
   * @returns release, idempotent.
   */
  holdTabVisible(): () => void {
    this.visibleTabs += 1
    this.setPanelOpen(true)
    let released = false
    return () => {
      if (released) return
      released = true
      this.visibleTabs -= 1
      if (this.visibleTabs === 0) this.setPanelOpen(false)
    }
  }

  /** Show a library document in Citer's own panel, scrolled to `offset` when given. */
  showDocument(documentId: string, offset?: number): void {
    const revision = (this.snapshot.document?.revision ?? 0) + 1
    this.snapshot = { ...this.snapshot, document: { documentId, ...(offset === undefined ? {} : { offset }), revision } }
    this.notify()
  }

  /** Close the document shown in Citer's own panel. */
  closeDocument(): void {
    if (this.snapshot.document === null) return
    this.snapshot = { ...this.snapshot, document: null }
    this.notify()
  }

  /** Record whether the host offers DSH's right sidebar. */
  setSidebarAvailable(sidebarAvailable: boolean): void {
    if (this.snapshot.sidebarAvailable === sidebarAvailable) return
    this.snapshot = { ...this.snapshot, sidebarAvailable }
    this.notify()
  }

  /** Move the workspace between Citer's overlay and DSH's right sidebar; the overlay closes when the sidebar takes over. */
  setHost(host: CiteOverlaySnapshot['host']): void {
    if (this.snapshot.host === host) return
    this.snapshot = { ...this.snapshot, host, panelOpen: false }
    this.notify()
  }

  /** Change only the current workspace presentation, keeping its Topic and drafts. */
  setPresentation(presentation: PanelPresentation): void {
    if (this.snapshot.presentation === presentation) return
    this.snapshot = { ...this.snapshot, presentation }
    this.notify()
  }

  /**
   * Queue one user-requested board reference for the matching Topic composer.
   * @param topicSessionId - Topic that owns the referenced board.
   * @param prompt - composer text derived from the selected board element.
   */
  requestBoardCitation(topicSessionId: string, prompt: string): void {
    this.snapshot = {
      ...this.snapshot,
      boardCitation: { id: crypto.randomUUID(), topicSessionId, prompt },
    }
    this.notify()
  }

  /**
   * Clear the citation only when the matching consumer handled it.
   * @param id - exact request identity, unique across windows and draft restoration.
   */
  clearBoardCitation(id: string): void {
    if (this.snapshot.boardCitation?.id !== id) return
    this.snapshot = { ...this.snapshot, boardCitation: null }
    this.notify()
  }

  private notify(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener()
      } catch (error) {
        this.reportListenerError(error)
      }
    }
  }
}
