/**
 * One lit place per Topic on the page: the mark or card under the pointer lights the answer's links to the same
 * passage, and a link under the pointer lights its mark and card. The host draws the transcript, so links are only read
 * and lit by one rule in Citer's own conversation box; nothing listens outside it.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type PointerEvent, type RefObject } from 'react'
import type { Anchor } from '@citeciter/reader'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { citationIdOf, linkRule, samePlace } from './places.ts'

/** The lit place and who lit it; `opened` when a click on a mark or card just opened it. */
export interface Hot { readonly anchor: Anchor; readonly from: 'reader' | 'link'; readonly opened: boolean }

/** Committed citations of the Topic by id; absent ids are unknown to it. */
export type ResolveCitations = (ids: string[]) => Promise<readonly { citationId: string; anchor: Anchor }[]>

const SCOPE = '[data-citeciter-page-chat]'
const LIT = 'background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent); border-radius: var(--dsw-radius-xs, 4px); '
  + 'box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);'

/**
 * The lit place of one Topic.
 * @param resolve - the Topic's citations by id; asked only for ids not seen yet.
 */
export function placeLinks(resolve: ResolveCitations) {
  const hot = createSnapshotStore<Hot | undefined>(undefined)
  const known = new Map<string, Anchor>()
  /** Ids asked for once; an id the Topic never committed is not asked again. */
  const asked = new Set<string>()
  /** The link the pointer or focus is on, so a late answer for a link already left changes nothing. */
  let over: string | undefined
  async function learn(ids: readonly string[]): Promise<void> {
    const missing = ids.filter(id => !known.has(id) && !asked.has(id))
    for (const id of missing) asked.add(id)
    const batches: string[][] = []
    for (let i = 0; i < missing.length; i += 10) batches.push(missing.slice(i, i + 10))
    try {
      for (const rows of await Promise.all(batches.map(resolve))) for (const row of rows) known.set(row.citationId, row.anchor)
    } catch (error: unknown) {
      // A failed call is asked again by the next hover.
      for (const id of missing) asked.delete(id)
      throw error
    }
  }
  const idOf = (target: EventTarget | null): string | undefined =>
    target instanceof Element ? citationIdOf(target.closest('a[href]')?.getAttribute('href') ?? null) : undefined
  function enter(target: EventTarget | null): void {
    const id = idOf(target)
    if (id === undefined || id === over) return
    over = id
    learn([id]).then(() => {
      const anchor = known.get(id)
      if (over === id && anchor !== undefined) hot.set({ anchor, from: 'link', opened: false })
    }).catch((_unknownCitation: unknown) => undefined)
  }
  function leave(target: EventTarget | null, next: EventTarget | null): void {
    const id = idOf(target)
    if (id === undefined || idOf(next) === id) return
    over = undefined
    if (hot.getSnapshot()?.from === 'link') hot.set(undefined)
  }
  return {
    hot, known, learn,
    /** The reader's `onPlace`. */
    report(anchor: Anchor | undefined, opened: boolean): void {
      if (anchor !== undefined) hot.set({ anchor, from: 'reader', opened })
      else if (hot.getSnapshot()?.from === 'reader') hot.set(undefined)
    },
    /** Handlers for Citer's own conversation box. */
    events: {
      onPointerOver: (event: PointerEvent<HTMLElement>) => { enter(event.target) },
      onPointerOut: (event: PointerEvent<HTMLElement>) => { leave(event.target, event.relatedTarget) },
      onFocus: (event: FocusEvent<HTMLElement>) => { enter(event.target) },
      onBlur: (event: FocusEvent<HTMLElement>) => { leave(event.target, event.relatedTarget) },
    },
  }
}
export type PlaceLinks = ReturnType<typeof placeLinks>

/**
 * The rule that lights the links of the lit place; a click that opened a mark brings its first link into view. `root` is
 * the transcript without this rule: it is observed, and a rule inside it would count as a change of the transcript.
 */
export function LitLinks({ places, root }: { places: PlaceLinks; root: RefObject<HTMLElement | null> }) {
  const hot = useSyncExternalStore(places.hot.subscribe, places.hot.getSnapshot)
  const [ids, setIds] = useState<readonly string[]>([])
  // The citation ids of the transcript, read again only after the conversation box changed.
  const present = useRef<readonly string[] | undefined>(undefined)
  useEffect(() => {
    const box = root.current
    if (box === null) return
    const observer = new MutationObserver(() => { present.current = undefined })
    observer.observe(box, { childList: true, subtree: true, characterData: true })
    return () => { observer.disconnect() }
  }, [root])
  useEffect(() => {
    const box = root.current
    if (hot === undefined || box === null) { setIds([]); return }
    let live = true
    const links = present.current ??= [...new Set([...box.querySelectorAll('a[href*="cite.invalid"]')].flatMap(link => citationIdOf(link.getAttribute('href')) ?? []))]
    places.learn(links).catch((_unavailable: unknown) => undefined).then(() => {
      if (!live) return
      const lit = links.filter(id => { const anchor = places.known.get(id); return anchor !== undefined && samePlace(anchor, hot.anchor) })
      setIds(lit)
      if (hot.opened && lit[0] !== undefined) box.querySelector(`a[href$="cite.invalid/${lit[0]}" i]`)?.scrollIntoView({ block: 'nearest' })
    })
    return () => { live = false }
  }, [hot, places, root])
  return ids.length ? <style>{linkRule(SCOPE, ids, LIT)}</style> : null
}
