import { useCallback, useLayoutEffect, useRef, type UIEvent } from 'react'

interface ReadingPosition { top: number, follow: boolean, anchor?: string, offset?: number }

interface TranscriptBinding {
  readonly node: HTMLDivElement
  readonly reconcile: () => void
  readonly scroll: () => void
  readonly dispose: () => void
}

function capture(node: HTMLDivElement): ReadingPosition {
  // Direct children are in vertical order; only the starter and trailing notices lack an id.
  const top = node.scrollTop
  let low = 0
  let high = node.children.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const row = node.children[mid] as HTMLElement
    if (row.offsetTop + row.offsetHeight > top + 1) high = mid
    else low = mid + 1
  }
  let child = node.children[low] as HTMLElement | undefined
  while (child !== undefined && !child.hasAttribute('data-citeciter-message')) child = node.children[++low] as HTMLElement | undefined
  const anchor = child?.getAttribute('data-citeciter-message')
  return { top: node.scrollTop, follow: node.scrollHeight - node.scrollTop - node.clientHeight < 80,
    ...(anchor == null || child === undefined ? {} : { anchor, offset: (node.scrollTop - child.offsetTop) / Math.max(1, child.offsetHeight) }),
  }
}

function restore(node: HTMLDivElement, position: ReadingPosition | undefined, anchors: ReadonlyMap<string, HTMLElement>): void {
  if (position?.follow !== false) { node.scrollTop = node.scrollHeight; return }
  const child = position.anchor === undefined ? undefined : anchors.get(position.anchor)
  node.scrollTop = child === undefined ? position.top
    : child.offsetTop + (position.offset ?? 0) * child.offsetHeight
}

/** Observe the transcript and its messages: a loaded image can change scrollHeight without resizing the scroll container. */
export function bindTranscript(node: HTMLDivElement, read: () => ReadingPosition | undefined, write: (value: ReadingPosition) => void): TranscriptBinding {
  const anchors = new Map<string, HTMLElement>()
  let height = 0
  let width = 0
  let contentHeight = 0
  let restoredTop = -1
  const changed = () => height !== node.clientHeight || width !== node.clientWidth || contentHeight !== node.scrollHeight
  const reconcile = () => {
    restore(node, read(), anchors)
    height = node.clientHeight
    width = node.clientWidth
    contentHeight = node.scrollHeight
    restoredTop = node.scrollTop
  }
  const resize = new ResizeObserver(reconcile)
  const observe = (child: Node) => {
    if (!(child instanceof HTMLElement)) return
    const id = child.getAttribute('data-citeciter-message')
    if (id !== null) anchors.set(id, child)
    resize.observe(child)
  }
  const mutations = new MutationObserver(records => {
    for (const record of records) {
      for (const child of record.removedNodes) {
        if (!(child instanceof HTMLElement)) continue
        const id = child.getAttribute('data-citeciter-message')
        if (id !== null && anchors.get(id) === child) anchors.delete(id)
        resize.unobserve(child)
      }
      record.addedNodes.forEach(observe)
    }
    reconcile()
  })
  resize.observe(node)
  mutations.observe(node, { childList: true })
  for (const child of node.children) observe(child)
  reconcile()
  return {
    node,
    reconcile,
    scroll() {
      // Reflow and programmatic restoration also emit scroll events. Neither is a reader choosing an older message.
      if (changed()) { reconcile(); return }
      if (Math.abs(node.scrollTop - restoredTop) < 1) return
      write(capture(node))
      restoredTop = node.scrollTop
    },
    dispose() { resize.disconnect(); mutations.disconnect(); anchors.clear() },
  }
}

/** Keep each Topic's reading position across portal moves, image loading, view changes and close/reopen. Follow new output only while the reader is near the end. */
export function useTranscriptPosition(topicId: string, revision: unknown) {
  const positions = useRef(new Map<string, ReadingPosition>())
  const binding = useRef<TranscriptBinding | null>(null)
  const currentTopic = useRef(topicId)
  currentTopic.current = topicId
  const ref = useCallback((node: HTMLDivElement | null) => {
    binding.current?.dispose()
    binding.current = null
    if (node !== null) {
      if (!positions.current.has(topicId)) positions.current.set(topicId, { top: 0, follow: true })
      binding.current = bindTranscript(node, () => positions.current.get(topicId), value => positions.current.set(topicId, value))
    }
  }, [topicId])
  const onScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    if (event.currentTarget === binding.current?.node) binding.current.scroll()
  }, [])
  useLayoutEffect(() => {
    binding.current?.reconcile()
  }, [topicId, revision])
  /** Call after a manual submission is accepted. A late receipt must not scroll another Topic. */
  const followLatest = useCallback(() => {
    positions.current.set(topicId, { top: 0, follow: true })
    if (currentTopic.current === topicId) binding.current?.reconcile()
  }, [topicId])
  const beforePrepend = (trigger: HTMLElement) => {
    const node = binding.current?.node
    if (node === undefined) return
    positions.current.set(topicId, { ...capture(node), follow: false })
    if (trigger === node.ownerDocument.activeElement) node.focus({ preventScroll: true })
  }
  return { ref, onScroll, followLatest, beforePrepend }
}
