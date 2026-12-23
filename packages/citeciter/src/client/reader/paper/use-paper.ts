/** Sets of marks for one open document: followed from the Host, never polled; starts and stops only on a click. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderClient } from '../client.ts'
import type { Estimate, StartResult } from './bar.tsx'
import type { CodeRequest, Folders } from './code-start.tsx'
import { applyFrame, byPage, newest, pairsByPage } from './layout.ts'

export function usePaper(client: ReaderClient, handle: string, sourceId: string, enabled: boolean) {
  const [sets, setSets] = useState<PaperSet[]>([])
  const [available, setAvailable] = useState(false)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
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
  const current = newest(sets, 'notes', hidden)
  const hiddenSet = current ? undefined : newest(sets, 'notes', new Set())
  const notes = current?.notes
  const pages = useMemo(() => byPage(notes ?? []), [notes])
  const code = newest(sets, 'code', hidden)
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
      setHidden(new Set())
      return 'started'
    }
    return result.reason
  }, [client, handle, sourceId])
  const stop = useCallback((topicId: string) => {
    void client.paper('paperStop', { topicId }).catch((_ended: unknown) => undefined)
  }, [client])
  const hide = useCallback((topicId: string, value: boolean) => setHidden(old => {
    const next = new Set(old)
    if (value) next.add(topicId)
    else next.delete(topicId)
    return next
  }), [])
  const remove = useCallback((topicId: string) => client.removeTopic(topicId), [client])
  return { available, current, hiddenSet, pages, code, pairPages, folders, estimate, estimateCode, start, stop, hide, remove }
}
