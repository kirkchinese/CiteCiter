/**
 * One dropped file, one composer. DSH hands a pasted file to one composer of the page but a dropped one to every mounted
 * composer, so a Topic beside a conversation took the file as well, even behind another tab. Here the side of the drop
 * decides, and the other composer refuses for the length of that one event through DSH's own composer blocks.
 */
import type { ComposerBlocks } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Whether a file drag is over the Topic or elsewhere in the window. */
export type DragSide = 'in' | 'out'

/** What the seat of a Topic lends the route. */
export interface DropRoute {
  readonly topicId: SessionId
  /** The conversation the Topic belongs to, whose composer may stand beside it. */
  readonly sourceId: SessionId
  readonly blocks: Pick<ComposerBlocks, 'set' | 'storeFor'>
  /** The side of a pointer position; a Topic that does not show is never `in`. */
  side(at: { readonly clientX: number; readonly clientY: number }): DragSide
  /** Render a change at once, before the event reaches DSH's listeners on the document (`flushSync`). */
  flush(change: () => void): void
  /** The side while files are dragged over the window; `undefined` once the drag ended. */
  report(side: DragSide | undefined): void
}

/** File drags from outside, and a picture dragged from a transcript, which DSH takes only over a composer. */
const FROM_OUTSIDE = 'Files', FROM_TRANSCRIPT = 'application/x-dsh-file'
const carries = (event: DragEvent, kind: string): boolean => event.dataTransfer?.types.includes(kind) === true

/**
 * Follow the file drags of a window for one mounted Topic composer.
 * @param view - the Topic's window; its capturing listeners run before DSH's.
 * @param route - the Topic, its source and the seat's callbacks.
 * @returns the disposer.
 */
export function routeDrops(view: Pick<Window, 'addEventListener' | 'removeEventListener' | 'setTimeout'>, route: DropRoute): () => void {
  const over = (event: DragEvent): void => { if (carries(event, FROM_OUTSIDE)) route.report(route.side(event)) }
  // The drag left the window or was cancelled. Browsers that never name the related target are put right by the next dragover.
  const leave = (event: DragEvent): void => { if (event.relatedTarget === null) route.report(undefined) }
  const end = (): void => { route.report(undefined) }
  const drop = (event: DragEvent): void => {
    route.report(undefined)
    if (!carries(event, FROM_OUTSIDE) && !carries(event, FROM_TRANSCRIPT)) return
    const refusing = route.side(event) === 'in' ? route.sourceId : route.topicId
    // A composer another feature blocks refuses already, and its reason stays.
    if (route.blocks.storeFor(refusing).getSnapshot() !== undefined) return
    // Lifted within the same event, so the empty reason is never painted.
    route.flush(() => { route.blocks.set(refusing, { reason: '' }) })
    const lift = (): void => {
      if (!lifts.delete(lift)) return
      view.removeEventListener('drop', lift)
      route.blocks.set(refusing, undefined)
    }
    lifts.add(lift)
    // Bubbling on the window comes after DSH's listeners on the document; the timer covers a drop that never gets there.
    view.addEventListener('drop', lift)
    view.setTimeout(lift)
  }
  const lifts = new Set<() => void>()
  view.addEventListener('dragover', over, true)
  view.addEventListener('dragleave', leave, true)
  view.addEventListener('dragend', end, true)
  view.addEventListener('drop', drop, true)
  return () => {
    view.removeEventListener('dragover', over, true)
    view.removeEventListener('dragleave', leave, true)
    view.removeEventListener('dragend', end, true)
    view.removeEventListener('drop', drop, true)
    for (const lift of [...lifts]) lift()
  }
}
