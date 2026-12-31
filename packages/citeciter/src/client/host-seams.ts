/**
 * The seam between Citer's composition root (`index.tsx`) and its feature modules (reader, board). A feature module
 * receives a {@link CiterClientHost} and returns its entry points; it never reaches into the root's internals.
 */
import type { CiteciterResources } from './resources.ts'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ModelDirectorySnapshot } from './model.ts'

/** Readable form of a quote in the composer; mirrors `QuoteSummary` of the host primitives. */
export interface TopicQuoteSummary {
  /** Short inline label shown instead of the exact text. */
  readonly label: string
  /** First popover line, such as a file path. */
  readonly title: string
  /** Secondary popover line, such as a page or line range. */
  readonly detail?: string | undefined
  /** Main text shown after the label and in full in the popover. */
  readonly body: string
}

/** A reference chip for the composer; mirrors `ReferenceInsert` of the host conversation contract. */
export interface TopicDraftReference {
  readonly source: string
  readonly ref: string
  readonly label: string
  readonly appearance?: 'session' | 'file' | 'folder' | undefined
  readonly clipboardText: string
}

/** A draft to place in a Topic's composer. Ids are plain Session id strings, as on the wire. */
export interface TopicDraftRequest {
  /** The source conversation whose right sidebar shows the Topic tab. */
  readonly sourceId: string
  /** The Topic, already prepared by the caller. */
  readonly topicId: string
  /** Exact quoted text; the sent message carries it as a Markdown blockquote. Empty when `prompt` is the whole draft. */
  readonly quote: string
  readonly summary?: TopicQuoteSummary | undefined
  readonly references?: readonly TopicDraftReference[] | undefined
  /** Editable text appended after the quote, such as a review instruction; it is never sent by Citer. */
  readonly prompt?: string | undefined
}

/** Outcome of {@link CiterClientHost.draft}. `refused`: the composer is busy sending; `unavailable`: no Topic tab could open. */
export type TopicDraftResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'unavailable' | 'refused' | 'aborted' }

/** Local retain counts of one Session, as the Session list rows carry them. */
export interface RetainedSummary {
  readonly retainedBy: Readonly<Partial<Record<string, number>>>
}

/** What the composition root offers feature modules. */
export interface CiterClientHost {
  /** Serve `dsh-resource://citeciter/<kind>/…` addresses of one kind; see {@link CiteciterResources.route}. */
  readonly routeResources: CiteciterResources['route']
  /**
   * Open or focus the Topic tab in the source's sidebar and put a quote in the Topic's composer. Never sends.
   * @param request - Topic, quote and optional references.
   * @returns whether the composer took the quote.
   */
  draft(request: TopicDraftRequest): Promise<TopicDraftResult>
  /**
   * 上黑板讲: show the Topic and send the quote with the request for a board lecture at once; what the Host refuses goes
   * into the composer instead.
   * @returns whether it reached the Topic; if not, or if that is unknown, the user has been told.
   */
  teach(request: TopicDraftRequest): Promise<boolean>
  /** Insert an attributed quote into the source composer. Never sends. */
  sendBack(topicId: string, text: string): Promise<void>
  /** Reveal the source message behind a checked reason. */
  openReason(sourceId: string, seq: number): Promise<void>
  /** Open the current workspace file in DSH's sidebar at a one-based line. */
  openFile(sourceId: string, path: string, line: number): void
  /** Open a Topic of a source conversation in Citer's tab. */
  openTopic(sourceId: string, topicId: string): void
  /** Called before either code surface renders. Both share one registration per lifetime. */
  registerCode(dictionaries: typeof import('./code/locale.ts').dictionaries): void
  /** Cached labels and the source composer's current selection. Never requests models. */
  modelGroups(sourceId: string): ObservableSnapshot<ModelDirectorySnapshot | undefined>
  /**
   * Whether a Session is a Citer Topic: Topic tabs retain their Session under the `citeciter` source.
   * @param summary - the Session's list row, from `useSessions(state => state.byId[id])`.
   * @returns true inside a Topic tab.
   */
  isTopicSession(summary: RetainedSummary | undefined): boolean
  /**
   * Ask the page "Citer" to show a document or board on its stage. Call it before opening a sidebar tab: while the page
   * is on screen DSH has no right sidebar.
   * @returns true when the page is on screen and took the request.
   */
  stage?(request: StageAsk): boolean
}

/** A document or board to show on the page's stage. `hint` is the reader's `ReaderHint` (page, anchor, comparison). */
export interface StageAsk {
  readonly sourceId: string
  readonly topicId?: string | undefined
  readonly stage: 'document' | 'board'
  readonly document?: { readonly documentId: string; readonly revision: string } | undefined
  /** Title of the document, which names the Topic when it opens a new one. */
  readonly title?: string | undefined
  readonly hint?: unknown
}
