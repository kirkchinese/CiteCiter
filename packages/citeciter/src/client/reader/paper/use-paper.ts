/**
 * Sets of marks for one open document: followed from the Host, never polled; starts and stops only on a click.
 * Per kind every page shows the newest run that covers it (`visible.ts`), from any conversation. The user can put a
 * run away, show one run alone, or show the original page; a run a click starts always shows.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PaperHeader, PaperSet } from '../../../shared/paper.ts'
import type { ReaderClient } from '../client.ts'
import type { Plan, StartResult } from './bar.tsx'
import type { CodeRequest, Folders } from './code-start.tsx'
import { applyFrame } from './layout.ts'
import { readChoices, writeChoices, type Choices } from './choices.ts'
import { ALL, present, visible } from './visible.ts'
import { linksRun } from '../topic-choice.ts'
import { newId } from '../../new-id.ts'

type Kind = PaperSet['kind']

/**
 * `edition` is what the handle shows now. Saving a workspace preview can turn the same handle into another edition, and
 * the Host filters frames by edition, so the follow restarts with it.
 * `link` is the reader's link only while it may still take a run (`linkedTopic`).
 * `retry` runs a call with the reader's newest handle, opening the document again when the Host lost the handle.
 */
export function usePaper(client: ReaderClient, handle: string, sourceId: string, enabled: boolean, edition: { documentId: string; revision: string },
  link: string | undefined, retry: <T>(run: (handle: string) => Promise<T>) => Promise<T> = run => run(handle)) {
  const [sets, setSets] = useState<PaperSet[]>([])
  const [available, setAvailable] = useState(false)
  const [chosen, setChoice] = useState<Choices>(() => readChoices(edition.documentId))
  const [folders, setFolders] = useState<Folders>({ root: null, folders: [], code: false })
  /** The Topic the Host would write into for this document (design 3.4); `null` a new one. */
  const [topic, setTopic] = useState<{ topicId: string; title: string } | null>(null)
  /** A run the Host accepted for an edition this page does not show. */
  const [lost, setLost] = useState<string>()
  const { documentId, revision } = edition
  // Only a change is written: the first render holds what was read.
  const kept = useRef(chosen)
  useEffect(() => {
    if (kept.current === chosen) return
    kept.current = chosen
    writeChoices(documentId, chosen)
  }, [chosen, documentId])
  const choice = useMemo(() => ({ notes: present(chosen.notes, sets), code: present(chosen.code, sets) }), [chosen, sets])
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController(), { signal } = controller
    client.follow('paperFollow', { handle, sourceId }, signal, frame => {
      setAvailable(true)
      if (frame.type === 'topic') setTopic(frame.topic)
      else setSets(old => applyFrame(old, frame))
    }).catch((_unavailable: unknown) => { if (!signal.aborted) setAvailable(false) })
    // Once per open document: whether the source's folder or the document's repository has code decides if 对照代码 is offered.
    client.paper('paperFolders', { sourceId, handle }, signal).then(value => { if (!signal.aborted) setFolders(value) })
      .catch((_noWorkspace: unknown) => undefined)
    return () => controller.abort()
  }, [client, handle, sourceId, enabled, documentId, revision])
  const marks = useMemo(() => visible(sets, 'notes', choice.notes), [sets, choice.notes])
  const code = useMemo(() => visible(sets, 'code', choice.code), [sets, choice.code])
  const listed = useMemo(() => [...sets].sort((a, b) => b.createdAt - a.createdAt), [sets])
  const groups = useMemo(() => ({ notes: listed.filter(set => set.kind === 'notes'), code: listed.filter(set => set.kind === 'code') }), [listed])
  /** The Topic a start writes into: the user's or model's link, else the Host's choice, else a new Topic. */
  const topicId = link === 'new' ? undefined : link ?? topic?.topicId
  const target = useMemo(() => topicId === undefined ? 'new' as const : { topicId }, [topicId])
  const plan = useCallback(async (range: [number, number], signal: AbortSignal): Promise<Plan> =>
    retry(current => client.paper('paperPlan', { handle: current, pages: range, ...topicId && { topicId } }, signal)), [client, retry, topicId])
  const planCode = useCallback(async (request: CodeRequest, signal: AbortSignal): Promise<Plan> =>
    retry(current => client.paper('paperPlan', { handle: current, kind: 'code', ...request, ...topicId && { topicId } }, signal)), [client, retry, topicId])
  /**
   * `saved` is the edition after a workspace preview was saved for the run; the run belongs to it. The reader belongs to
   * the Topic the run went to from then on, so a run started in a new Topic links the reader there; a run of another
   * conversation that was already writing only shows (`linksRun`).
   */
  const start = useCallback(async (range: [number, number], language: 'zh' | 'en', saved: { documentId: string; revision: string }, code?: CodeRequest): Promise<StartResult> => {
    const kind: Kind = code ? 'code' : 'notes'
    const requestId = newId()
    const result = await retry(current => client.paper('paperStart', { requestId, handle: current, sourceId, kind, target,
      language, ...code, pages: range }))
    if (!result.accepted) return result.reason
    if (linksRun(result, sourceId)) client.links.set(sourceId, saved.documentId, result.topicId)
    const set: PaperHeader | undefined = result.set
    // An accepted run is never invisible: one this page cannot show is said, with the way to its Topic.
    if (!set || set.documentId !== saved.documentId || set.revision !== saved.revision) { setLost(result.topicId); return 'started' }
    setLost(undefined)
    // The stream may lag behind the answer; a set it already sent is newer than this one.
    setSets(old => old.some(item => item.id === set.id) ? old : [...old, { ...set, notes: [], pairs: [] }])
    // Show the run the click started or found, even when runs were put away or one was shown alone.
    setChoice(old => ({ ...old, [kind]: { hidden: without(old[kind].hidden, result.id), off: false } }))
    return 'started'
  }, [client, retry, sourceId, target])
  const stop = useCallback((id: string) => {
    const set = sets.find(item => item.id === id)
    if (set) void client.paper('paperStop', { topicId: set.topicId, id }).catch((_ended: unknown) => undefined)
  }, [client, sets])
  /** Puts a run away or brings it back; bringing one back also leaves 只看这组 and the original page. */
  const toggle = useCallback((kind: Kind, id: string, show: boolean) => setChoice(old => {
    const was = old[kind]
    return { ...old, [kind]: show ? { hidden: without(was.hidden, id), solo: was.solo === id ? id : undefined, off: false }
      : { ...was, hidden: new Set(was.hidden).add(id), solo: was.solo === id ? undefined : was.solo } }
  }), [])
  /** Shows one run alone, or with `undefined` every run again. */
  const solo = useCallback((kind: Kind, id: string | undefined) => setChoice(old => ({ ...old,
    [kind]: id === undefined ? { ...old[kind], solo: undefined, off: false } : { hidden: without(old[kind].hidden, id), solo: id, off: false } })), [])
  /** 原文 shows the original page; 重点 brings the runs back, every run if all were put away. */
  const original = useCallback((kind: Kind, off: boolean) => setChoice(old => {
    const was = old[kind], back = sets.some(set => set.kind === kind && !was.hidden.has(set.id) && (was.solo === undefined || was.solo === set.id))
    return { ...old, [kind]: off ? { ...was, off } : back ? { ...was, off } : ALL }
  }), [sets])
  const remove = useCallback(async (id: string) => {
    const set = sets.find(item => item.id === id)
    // The pages it owned fall back to the next newest run that covers them.
    if (set) await client.paper('paperRemove', { topicId: set.topicId, id })
  }, [client, sets])
  return { available, marks, code, choice, folders, topic, topicId, groups, lost, dismissLost: () => setLost(undefined),
    plan, planCode, start, stop, toggle, solo, original, remove }
}

function without(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (!set.has(id)) return set
  const next = new Set(set)
  next.delete(id)
  return next
}
