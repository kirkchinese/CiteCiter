/** A Citer stream folded into React state while the page is visible; closed when hidden or unmounted. */
import { useEffect, useState } from 'react'
import type { RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import type { PageServices } from '../contract.ts'
import { failureText } from '../../streams.ts'

/** What a view renders from one stream. */
export interface Feed<S> {
  readonly state: S
  /** Why the stream ended for good, when it did. */
  readonly failure: string | undefined
}

/**
 * Follow one stream while `visible`; the last state stays on screen while hidden and a new baseline replaces it.
 * @param services - the page's services.
 * @param name - diagnostic stream name.
 * @param open - open one generation of the stream.
 * @param initial - state before the first baseline.
 * @param fold - apply one frame; a frame of type `baseline` is accepted for the generation.
 * @param visible - whether the page is on screen.
 * @returns the folded state.
 */
export function useFeed<F extends { readonly type: string }, S>(
  services: PageServices, name: string, open: (signal: AbortSignal) => RemoteStreamHandle<F, never>,
  initial: S, fold: (state: S, frame: F) => S, visible: boolean,
): Feed<S> {
  const [feed, setFeed] = useState<Feed<S>>({ state: initial, failure: undefined })
  useEffect(() => {
    if (!visible) return undefined
    const stream = services.stream(name, open)
    let alive = true
    void (async () => {
      try {
        for await (const item of stream) {
          if (!alive) return
          if (item.value.type === 'baseline') item.accept()
          setFeed(current => ({ state: fold(current.state, item.value), failure: undefined }))
        }
      } catch (error: unknown) {
        if (alive) setFeed(current => ({ ...current, failure: failureText(error) }))
      }
    })()
    return () => {
      alive = false
      void stream.dispose()
    }
    // `open` and `fold` are module-level functions of the caller; the stream depends only on visibility.
  }, [services, name, visible])
  return feed
}
