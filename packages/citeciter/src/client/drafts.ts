/** A browser-local hint, never a second draft store. Only the native editor owns restorable content. */
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TopicSummary } from '../shared/protocol.ts'

/** Absent means unknown, null means observed empty. An attachment-only draft has an empty preview string. */
export type DraftMarker = string | null
const KEY = 'citeciter.draft.v1.'
const LIMIT = 128
const PREVIEW = 80

export function draftMarker(input: Pick<InputState, 'draft' | 'attachmentIds' | 'phase' | 'occurrences'>): DraftMarker {
  const text = input.draft.trim()
  if (text !== '') return text.slice(0, PREVIEW).replace(/[\uD800-\uDBFF]$/u, '').replace(/\s+/gu, ' ')
  return input.attachmentIds.length === 0 && input.occurrences.length === 0 && input.phase === 'plain' ? null : ''
}

/** Only native, untitled and explicitly empty Topics can stand in for a new one. */
export function reusableTopic(rows: readonly TopicSummary[], markers: DraftReader): string | undefined {
  return rows.find(row => row.topicId.startsWith('session-') && !row.archived && !row.attention && !row.running
    && row.turns === 0 && row.quote === undefined && row.document === undefined && row.lecture === undefined
    && row.titleSource === 'excerpt' && !row.title.trim() && markers.get(row.topicId) === null)?.topicId
}

type DraftReader = Pick<ReadonlyMap<string, DraftMarker>, 'get'>
type StorageFace = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Updated by mounted native inputs only, never by browsing DSH storage or retaining closed Topics. */
export function createDraftIndex(storage?: StorageFace) {
  const previews = new Map<string, DraftMarker>()
  const listeners = new Set<() => void>()
  const get = (id: string): DraftMarker | undefined => {
    if (!storage) return previews.get(id)
    try {
      const flag = storage.getItem(KEY + id)
      if (flag === 'empty') return null
      if (flag === 'draft') return previews.get(id) ?? ''
    } catch (_storageUnavailable: unknown) {
      // Never infer emptiness from a stale in-memory hint when shared storage cannot be read.
    }
    return undefined
  }
  let reader = { get }
  const state: ObservableSnapshot<DraftReader> = {
    getSnapshot: () => reader,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
  return {
    state,
    note(topicId: string, marker: DraftMarker | undefined): void {
      if (marker !== undefined && previews.get(topicId) === marker && get(topicId) === marker) return
      previews.delete(topicId)
      if (marker !== undefined && (!storage || marker !== null)) previews.set(topicId, marker)
      if (previews.size > LIMIT) previews.delete(previews.keys().next().value!)
      try {
        if (marker === undefined) storage?.removeItem(KEY + topicId)
        else {
          const flag = marker === null ? 'empty' : 'draft'
          if (storage && storage.getItem(KEY + topicId) !== flag) storage.setItem(KEY + topicId, flag)
        }
      } catch (_storageUnavailable: unknown) {
        // The native draft is independent of our hint and remains available in its editor.
      }
      reader = { get }
      for (const listener of listeners) listener()
    },
  }
}

export type DraftIndex = ReturnType<typeof createDraftIndex>
