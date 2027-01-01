/**
 * Where the page is. The page unmounts whenever DSH shows another panel, so its place lives here, outside React. Only
 * the view's ids persist (never a title or text). Loads with the shell.
 */
import type { StageAsk } from '../host-seams.ts'
import type { PageView } from './contract.ts'

/** A one-shot place on the stage (a page, an anchor, the comparison), consumed once per `seq`. */
export interface StageRequest extends StageAsk {
  readonly seq: number
}

export interface PagePlace {
  readonly view: PageView
  readonly request: StageRequest | undefined
  /** Grows when a draft goes into the shown Topic's composer: its conversation must be on screen. */
  readonly talk: number
}

const KEY = 'citeciter.page'
const HOME: PageView = { kind: 'home' }

/** A persisted view, read field by field; anything else is home. */
export function readView(raw: string | null | undefined): PageView {
  let value: unknown
  try { value = JSON.parse(raw ?? 'null') } catch (_corrupt: unknown) { return HOME }
  if (typeof value !== 'object' || value === null) return HOME
  const v = value as Record<string, unknown>
  if (v.kind === 'profile') return { kind: 'profile' }
  if (v.kind !== 'topic' || typeof v.sourceId !== 'string' || typeof v.topicId !== 'string') return HOME
  const stage = v.stage === 'document' || v.stage === 'board' || v.stage === 'code' ? v.stage : undefined
  const d = v.document as Record<string, unknown> | null | undefined
  const document = typeof d?.documentId === 'string' && typeof d.revision === 'string' ? { documentId: d.documentId, revision: d.revision } : undefined
  return { kind: 'topic', sourceId: v.sourceId, topicId: v.topicId, stage, document }
}

/**
 * Create the store.
 * @param storage - the window's storage, or none where the browser refuses it.
 * @returns the observable place and its verbs.
 */
export function createPageStore(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  let read: string | null | undefined
  try { read = storage?.getItem(KEY) } catch (_blocked: unknown) { read = undefined }
  let place: PagePlace = { view: readView(read), request: undefined, talk: 0 }
  let seq = 0
  const listeners = new Set<() => void>()
  const set = (next: Partial<PagePlace>): void => {
    place = { ...place, ...next }
    for (const listener of [...listeners]) listener()
  }
  return {
    getSnapshot: (): PagePlace => place,
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    /** Show a view; remembered across reloads. */
    go(view: PageView): void {
      try { storage?.setItem(KEY, JSON.stringify(view)) } catch (_full: unknown) { /* the view still shows */ }
      set({ view })
    },
    /** Jump the stage to a place; the stage handles each `seq` once. */
    ask(request: StageAsk): void { set({ request: { ...request, seq: ++seq } }) },
    /** Bring the conversation of the shown Topic on screen. */
    talk(): void { set({ talk: place.talk + 1 }) },
  }
}

export type PageStore = ReturnType<typeof createPageStore>

/** What a want from outside the page becomes: the view to show, or `undefined` to keep the current one. */
export function wantedView(current: PageView, want: { sourceId: string; topicId?: string | undefined; stage?: StageAsk['stage'] | undefined;
  document?: StageAsk['document'] }): PageView | undefined {
  const same = current.kind === 'topic' && current.sourceId === want.sourceId ? current : undefined
  const topicId = want.topicId ?? (want.stage !== undefined ? same?.topicId : undefined)
  if (topicId === undefined) return want.stage === undefined ? { kind: 'home' } : undefined
  if (want.stage === undefined) return same?.topicId === topicId ? undefined : { kind: 'topic', sourceId: want.sourceId, topicId }
  const document = want.document ?? (same?.topicId === topicId ? same.document : undefined)
  return { kind: 'topic', sourceId: want.sourceId, topicId, stage: want.stage, document }
}
