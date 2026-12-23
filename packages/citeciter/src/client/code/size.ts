import { useLayoutEffect, useRef, useState } from 'react'

/** Observe the pane, not the browser: a docked tab can resize independently of its window. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const box = entry.borderBoxSize[0]
      const width = Math.round(box?.inlineSize ?? entry.contentRect.width)
      const height = Math.round(box?.blockSize ?? entry.contentRect.height)
      setSize(old => old.width === width && old.height === height ? old : { width, height })
    })
    observer.observe(node)
    return () => { observer.disconnect() }
  }, [])
  return { ref, ...size }
}
