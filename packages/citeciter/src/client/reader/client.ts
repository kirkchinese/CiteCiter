import type { Context } from '@deepseek-ai/cordis'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { TabId } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { z } from 'zod'
import type { PAPER_METHODS, PAPER_SCHEMAS, PaperFrame } from '../../shared/paper.ts'
import { RESOURCE_PROTOCOL } from '../../shared/addresses.ts'
import type { ReaderInput, ReaderMethod, ReaderOpenMeta, ReaderResult } from '../../shared/reader.ts'
import { bytesOf } from '../binary.ts'
import type { PanelRect } from '../board/board-placement.ts'
import type { SyncedFields } from '../controller.ts'
import { entryEnabled } from '../entries.ts'
import type { CiterClientHost, TopicDraftRequest } from '../host-seams.ts'
import type {} from '../remote.ts'
import { carrierLost } from '../streams.ts'
import type { ReaderEntry } from './index.tsx'
import { autoOpen } from './placement.ts'

type EventName = 'library' | 'readerFollow'
type Unary = Exclude<ReaderMethod, EventName>
type PaperUnary = Exclude<keyof typeof PAPER_METHODS, 'paperFollow'>
type PaperIn<K extends keyof typeof PAPER_METHODS> = z.infer<(typeof PAPER_SCHEMAS)[(typeof PAPER_METHODS)[K]['input']]>
type PaperOut<K extends keyof typeof PAPER_METHODS> = z.infer<(typeof PAPER_SCHEMAS)[(typeof PAPER_METHODS)[K]['result']]>

async function value<T>(pending: Promise<RemoteResult<T>>): Promise<T> {
  const result = await pending
  if (!result.ok) throw result.error
  return result.value
}

/**
 * The Topic each open document belongs to, by source and document, as the user or the model chose it in this window.
 * Without an entry the Host's choice (the `topic` frame of `paperFollow`) applies.
 */
export interface TopicLinks {
  get(sourceId: string, documentId: string): string | undefined
  set(sourceId: string, documentId: string, topicId: string): void
  /** Drop every link to a deleted Topic; the readers it held say so once (`lost`) until a new link is set. */
  forget(topicId: string): void
  /** The deleted Topic this document's link went with, if it did. */
  lost(sourceId: string, documentId: string): string | undefined
  subscribe(listener: () => void): () => void
}

/** Exported for tests. */
export function topicLinks(): TopicLinks {
  const links = new Map<string, string>()
  const lost = new Map<string, string>()
  const listeners = new Set<() => void>()
  const changed = () => { for (const listener of [...listeners]) listener() }
  return {
    get: (sourceId, documentId) => links.get(`${sourceId} ${documentId}`),
    set(sourceId, documentId, topicId) {
      const key = `${sourceId} ${documentId}`
      if (links.get(key) === topicId) return
      links.delete(key)
      lost.delete(key)
      links.set(key, topicId)
      // Bounded: a window that opened hundreds of documents keeps the latest links only.
      if (links.size > 200) links.delete(links.keys().next().value!)
      changed()
    },
    forget(topicId) {
      let any = false
      for (const [key, value] of links) if (value === topicId) { links.delete(key); lost.set(key, topicId); any = true }
      while (lost.size > 200) lost.delete(lost.keys().next().value!)
      if (any) changed()
    },
    lost: (sourceId, documentId) => lost.get(`${sourceId} ${documentId}`),
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
}

/** The only place reader requests touch Cordis; the page receives callbacks, not the context. */
export function makeClient(ctx: Context, host: CiterClientHost, config: SyncedFields) {
  const service = ctx.remote.citeciter
  const links = topicLinks()
  /** When a document last opened by itself, by `topicId documentId`. */
  const opened = new Map<string, number>()
  // Async, so that a method missing for a moment (the host reloads Citer) rejects: thrown from a React cleanup it would blank the page.
  async function call<K extends Unary>(method: K, input: ReaderInput<K>, signal?: AbortSignal) {
    const invoke = service[method] as (request: ReaderInput<K>, signal?: AbortSignal) => Promise<RemoteResult<ReaderResult<K>>>
    const result: unknown = await value(invoke.call(service, input, signal))
    // Byte results arrive as a Blob on DSH 0.4.1; the reader parses bytes.
    return (result instanceof Blob ? await bytesOf(result) : result) as ReaderResult<K>
  }
  async function paper<K extends PaperUnary>(method: K, input: PaperIn<K>, signal?: AbortSignal) {
    const invoke = service[method] as (request: PaperIn<K>, signal?: AbortSignal) => Promise<RemoteResult<PaperOut<K>>>
    return value(invoke.call(service, input, signal))
  }
  type FollowInput<K> = K extends EventName ? ReaderInput<K> : PaperIn<'paperFollow'>
  async function follow<K extends EventName | 'paperFollow'>(method: K, input: FollowInput<K>,
    signal: AbortSignal, frame: (value: K extends EventName ? ReaderResult<K> : PaperFrame) => void) {
    type Frame = K extends EventName ? ReaderResult<K> : PaperFrame
    signal.throwIfAborted()
    const stream = ctx.remote.$stream<Frame>({
      name: `citeciter ${method}`,
      open: signal => {
        const invoke = service[method] as unknown as (input: FollowInput<K>, signal: AbortSignal) =>
          import('@deepseek-ai/dsh-typert-protocol').RemoteStreamHandle<Frame, never>
        return invoke.call(service, input, signal)
      },
      ended: () => carrierLost('Reader stream ended'),
    })
    const close = () => { void stream.dispose() }
    signal.addEventListener('abort', close, { once: true })
    try {
      for await (const item of stream) {
        if (signal.aborted) break
        if (item.value.type === 'baseline' || item.value.type === 'ready') item.accept()
        frame(item.value)
      }
    } finally { signal.removeEventListener('abort', close); await stream.dispose() }
  }
  /** Find or create the passage's Topic and keep its evidence there; `target` true is a new Topic named after the document. */
  async function prepare(sourceId: string, validated: ReaderResult<'readerValidate'>, intent: 'ask' | 'quote',
    target: true | { topicId: string }, signal: AbortSignal, location: string): Promise<TopicDraftRequest> {
    const name = validated.title.split(/[\\/]/u).at(-1) || validated.title
    // The label is the quote's first line, in words a reader can follow.
    const label = `${name} · ${location}`.slice(0, 200)
    const { documentId, revision } = validated.anchor
    const prepared = await value(service.prepare({ sourceId, target: target === true ? 'new' : target,
      document: { documentId, revision, title: validated.title }, evidence: { kind: 'document', selectionId: validated.selectionId, intent, label } }, signal))
    if (!prepared.draft) throw new Error('Missing document draft')
    return { sourceId, topicId: prepared.topicId, quote: prepared.draft.quote, summary: { title: validated.title, label, body: validated.excerpt || location } }
  }
  /** Put a passage into the composer of its Topic. `prompt` follows the quote and is never sent. */
  async function draft(sourceId: string, validated: ReaderResult<'readerValidate'>, intent: 'ask' | 'quote',
    target: true | { topicId: string }, signal: AbortSignal, location: string, prompt?: string) {
    const request = await prepare(sourceId, validated, intent, target, signal, location)
    const result = await host.draft({ ...request, prompt })
    if (!result.ok) throw new Error('Draft unavailable')
    return request.topicId
  }
  /** Whether 上黑板讲 is on in the settings. */
  const teaching: ObservableSnapshot<boolean> = {
    getSnapshot: () => entryEnabled(config.entries?.get(), 'teach'),
    subscribe: listener => config.entries?.subscribe(listener) ?? (() => {}),
  }
  /** See `ReaderEntry.openBeside`. */
  function beside(entry: ReaderEntry, sourceId: string, topicId: string, meta: ReaderOpenMeta, anchor?: { left: number; width: number } | null, explicit?: boolean) {
    const address = `dsh-resource://${RESOURCE_PROTOCOL}/doc/${meta.documentId}/${meta.revision}`
    const open = ctx.sidebarRight.openTabs.getSnapshot().some(tab => tab.sessionId === sourceId && tab.contentId === address)
    const key = `${topicId} ${meta.documentId}`
    if (!explicit) {
      const setting = config.boardAutoOpen?.get()
      const now = Date.now()
      const decision = autoOpen({ enabled: setting !== false, visible: anchor === null || (!!anchor && anchor.width > 0), open, last: opened.get(key), now })
      if (decision === 'skip') return
      if (decision === 'open') opened.set(key, now)
    }
    links.set(sourceId, meta.documentId, topicId)
    entry.openDocument(sourceId, meta.documentId, meta.revision, meta.anchor, meta.title, { page: meta.page, topicId,
      ...!open && { beside: anchor && anchor.width > 0 ? anchor : null } })
  }
  /** Float a reader tab at a rectangle. */
  const float = (tabId: string, rect: PanelRect) => { ctx.sidebarRight.float(tabId as TabId, rect) }
  /**
   * See `ReaderEntry.openCitation`: an open reader turns to the passage and lights it up, a closed one opens beside the
   * Topic. An id the Topic never committed gets a short notice and nothing else, since a browser tab would only fail.
   */
  async function citation(entry: ReaderEntry, sourceId: string, topicId: string, citationId: string, anchor?: { left: number; width: number }) {
    let row
    try {
      row = (await call('readerCitations', { topicId, citationIds: [citationId] })).citations.find(item => item.citationId === citationId)
    } catch (_unavailable: unknown) { row = undefined }
    if (!row) { ctx.contextMenus.notify(ctx.locale.bind('citeciterReader')('citationUnknown'), false); return }
    const { documentId, revision } = row.anchor
    const name = row.title.split(/[\\/]/u).at(-1) || row.title
    const open = ctx.sidebarRight.openTabs.getSnapshot().some(tab => tab.sessionId === sourceId && tab.contentId === `dsh-resource://${RESOURCE_PROTOCOL}/doc/${documentId}/${revision}`)
    links.set(sourceId, documentId, topicId)
    entry.openDocument(sourceId, documentId, revision, row.anchor, name, { topicId,
      ...!open && { beside: anchor && anchor.width > 0 ? anchor : null } })
  }
  return { call, paper, follow, prepare, draft, teach: host.teach, teaching, links, beside, float, citation }
}
export type ReaderClient = ReturnType<typeof makeClient>
