import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Heights } from './layout.ts'
import { canUpgradeSigns, sameRevision } from './anchor.ts'
import type { Anchor, Edition, ReadingPlace, Unit } from './model.ts'

export type ReaderTarget = { revision: number } & ({ anchor: Anchor } | { place: ReadingPlace } | { unit: Unit; yFraction?: number })
export interface ReaderProps {
  edition: Edition
  /** Increment revision for repeated jumps to the same page or block. */
  target?: ReaderTarget
  onSelection?(anchor: Anchor): void
  onError?(error: Error): void
  onFind?(): void
  onPlace?(place: ReadingPlace): void
  onVisible?(unit: Unit): void
  ariaLabel?: string
}
export function asError(error: unknown): Error { return error instanceof Error ? error : new Error(String(error)) }

/** Copy and modifier key releases must not re-emit a still-active selection. */
export function useSelectionEmitter(callback: ReaderProps['onSelection']) {
  const last = useRef<string | undefined>(undefined)
  return (selection?: Anchor) => {
    const key = selection && JSON.stringify(selection)
    if (last.current === key) return
    last.current = key
    if (selection) callback?.(selection)
  }
}

export function destination({ edition, target }: ReaderProps) {
  if (!target) return
  if ('anchor' in target) {
    const a = target.anchor
    if (!sameRevision(a, edition) || (a.projectionId !== edition.projectionId && !canUpgradeSigns(a, edition))) return
    const p = a.parts[0]!
    return { unit: p.kind === 'page' ? p.page : p.unit, anchor: a, yFraction: 0 }
  }
  if ('place' in target) return sameRevision(target.place, edition) ? target.place : undefined
  return target
}

/** Event-driven viewport. No animation loop, idle polls, or progressive mounting of predecessors. */
export function useRows(props: ReaderProps, count: number, estimate: number, max: number, overscan: number,
  target: number, fraction: number, toUnit: (index: number) => Unit, zoom: ReadingPlace['zoom'], rotation: ReadingPlace['rotation'],
  identity?: object, locateOffset?: (root: HTMLElement, index: number) => number | undefined) {
  const scroller = useRef<HTMLDivElement>(null)
  const heights = useMemo(() => new Heights(count, estimate), [count, estimate, identity])
  const latest = useRef({ props, toUnit, zoom, rotation, locateOffset })
  latest.current = { props, toUnit, zoom, rotation, locateOffset }
  const [viewport, setViewport] = useState({ y: 0, width: 0, height: 0 })
  const [pin, setPin] = useState<number>()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const wasScrolled = useRef(false)
  const sync = useCallback(() => {
    const node = scroller.current!
    setViewport({ y: node.scrollTop, width: node.clientWidth, height: node.clientHeight })
  }, [])
  const save = useCallback(() => {
    clearTimeout(timer.current)
    if (!wasScrolled.current) return
    wasScrolled.current = false
    const { props, toUnit, zoom, rotation, locateOffset } = latest.current
    const { documentId, revision, rendition } = props.edition
    const node = scroller.current
    const y = node?.scrollTop ?? 0
    // The page that counts as read is the one `current` names: after a jump, rounding leaves the last pixel of the page before.
    const index = heights.at(y + (props.edition.layout === 'fixed' ? Math.min(64, (node?.clientHeight ?? 0) / 4) : 0))
    const yFraction = Math.max(0, Math.min(1, (y - heights.top(index)) / heights.height(index)))
    const offset = node ? locateOffset?.(node, index) : undefined
    props.onPlace?.({ documentId, revision, rendition, unit: toUnit(index), offset, yFraction, zoom, rotation, updatedAt: Date.now() })
  }, [heights])
  useLayoutEffect(() => {
    const node = scroller.current!
    const observer = new ResizeObserver(sync)
    observer.observe(node)
    sync()
    const hide = () => { if (document.hidden) save() }
    document.addEventListener('visibilitychange', hide)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', hide); save() }
  }, [sync, save])
  const move = useCallback((index: number, yFraction: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= count || !Number.isFinite(yFraction)) return
    scroller.current!.scrollTop = heights.top(index) + heights.height(index) * yFraction
    sync()
  }, [count, heights, sync])
  useLayoutEffect(() => {
    if (props.target && target < 0) { latest.current.props.onError?.(new Error('Invalid or stale destination')); return }
    setPin(undefined)
    if (target >= 0) move(target, fraction)
  }, [props.target?.revision, move])
  const measure = useCallback((index: number, height: number) => {
    const node = scroller.current
    if (!node || !height) return
    const i = heights.at(node.scrollTop)
    const fraction = (node.scrollTop - heights.top(i)) / heights.height(i)
    if (!heights.set(index, height)) return
    if (index <= i) node.scrollTop = heights.top(i) + fraction * heights.height(i)
    sync()
  }, [heights, sync])
  const first = heights.at(viewport.y), last = heights.at(viewport.y + viewport.height)
  const current = heights.at(viewport.y + Math.min(64, viewport.height / 4))
  useEffect(() => { latest.current.props.onVisible?.(latest.current.toUnit(current)) }, [current])
  const start = Math.max(0, first - Math.min(overscan, Math.max(0, max - (last - first + 1))))
  const end = Math.min(count, last + overscan + 1, start + max)
  const rows = Array.from({ length: end - start }, (_, i) => start + i)
  if (pin !== undefined && !rows.includes(pin)) {
    if (pin < start) rows.unshift(pin)
    else rows.push(pin)
  }
  function scroll() {
    sync(); wasScrolled.current = true
    clearTimeout(timer.current); timer.current = setTimeout(save, 750)
  }
  function key(event: KeyboardEvent) {
    if (props.onFind && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault(); event.stopPropagation(); props.onFind()
    }
  }
  return { scroller, heights, rows, first, last, current, width: viewport.width, height: viewport.height,
    measure, sync, move, scroll, key, setPin }
}
