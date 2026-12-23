/**
 * Sets of marks for one open document: followed from the Host, never polled; starts and stops only on a click.
 * Per kind the reader shows the newest set until the user picks one. Hiding or deleting the shown set shows the original
 * page and never another set by itself, so a later 删除 cannot reach a set the user did not choose.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderClient } from '../client.ts'
import type { Estimate, StartResult } from './bar.tsx'
import type { CodeRequest, Folders } from './code-start.tsx'
import { applyFrame, byPage, newest, pairsByPage } from './layout.ts'

type Kind = PaperSet['kind']
/** `id` undefined follows the newest set; `hidden` shows the original page. */
interface Choice { id?: string | undefined; hidden: boolean }
const NEWEST: Choice = { hidden: false }

export function usePaper(client: ReaderClient, handle: string, sourceId: string, enabled: boolean) {
  const [sets, setSets] = useState<PaperSet[]>([])
  const [available, setAvailable] = useState(false)
  const [choice, setChoice] = useState<Record<Kind, Choice>>({ notes: NEWEST, code: NEWEST })
  const [folders, setFolders] = useState<Folders>({ root: null, folders: [] })
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController(), { signal } = controller
    client.follow('paperFollow', { handle, sourceId }, signal, frame => {
      setAvailable(true)
      setSets(old => applyFrame(old, frame))
    }).catch((_unavailable: unknown) => { if (!signal.aborted) setAvailable(false) })
    // Once per open document: whether the source has a working folder decides if 对照代码 is offered.
    client.paper('paperFolders', { sourceId }, signal).then(value => { if (!signal.aborted) setFolders(value) })
      .catch((_noWorkspace: unknown) => undefined)
    return () => controller.abort()
  }, [client, handle, sourceId, enabled])
  const none: ReadonlySet<string> = new Set()
  const pick = (kind: Kind) => {
    const { id, hidden } = choice[kind]
    const chosen = id === undefined ? newest(sets, kind, none) : sets.find(set => set.topicId === id)
    return hidden ? undefined : chosen
  }
  const current = pick('notes')
  /** What 重点 brings back while the original page shows: the set last chosen, else the newest. */
  const hiddenSet = current ? undefined : sets.find(set => set.topicId === choice.notes.id) ?? newest(sets, 'notes', none)
  const notes = current?.notes
  const pages = useMemo(() => byPage(notes ?? []), [notes])
  const code = pick('code')
  const listed = useMemo(() => [...sets].sort((a, b) => b.createdAt - a.createdAt), [sets])
  const groups = { notes: listed.filter(set => set.kind === 'notes'), code: listed.filter(set => set.kind === 'code') }
  const pairs = code?.pairs
  const pairPages = useMemo(() => pairsByPage(pairs ?? []), [pairs])
  const estimate = useCallback(async (range: [number, number], signal: AbortSignal): Promise<Estimate> =>
    client.paper('paperEstimate', { handle, pages: range }, signal), [client, handle])
  const estimateCode = useCallback(async (request: CodeRequest, signal: AbortSignal): Promise<Estimate> =>
    client.paper('paperEstimate', { handle, kind: 'code', ...request }, signal), [client, handle])
  /** `opened` is the handle of the saved edition: a workspace preview is saved to the library before a run. */
  const start = useCallback(async (range: [number, number], language: 'zh' | 'en', opened = handle, code?: CodeRequest): Promise<StartResult> => {
    const result = await client.paper('paperStart', { requestId: crypto.randomUUID(), handle: opened, sourceId, kind: code ? 'code' : 'notes',
      language, ...code, pages: range })
    if (result.accepted) {
      // A new set may arrive after a hidden older one; showing is what the click asked for.
      setChoice(old => ({ ...old, [code ? 'code' : 'notes']: NEWEST }))
      return 'started'
    }
    return result.reason
  }, [client, handle, sourceId])
  const stop = useCallback((topicId: string) => {
    void client.paper('paperStop', { topicId }).catch((_ended: unknown) => undefined)
  }, [client])
  /** Shows one set of a kind, or with `null` the original page. */
  const view = useCallback((kind: Kind, topicId: string | null) => setChoice(old => ({ ...old,
    [kind]: topicId === null ? { id: old[kind].id ?? newest(sets, kind, none)?.topicId, hidden: true } : { id: topicId, hidden: false } })), [sets])
  const remove = useCallback(async (topicId: string) => {
    const set = sets.find(item => item.topicId === topicId)
    // Deleting the set on screen leaves the original page; the next set is the user's choice.
    if (set && pick(set.kind)?.topicId === topicId) setChoice(old => ({ ...old, [set.kind]: { id: topicId, hidden: true } }))
    await client.removeTopic(topicId)
  }, [client, sets, choice])
  return { available, current, hiddenSet, pages, code, pairPages, folders, groups, estimate, estimateCode, start, stop, view, remove }
}
