/**
 * Lessons this window asked for with 上黑板讲 that have not begun, so the Topic can say how long that takes and the board
 * opens for them. It loads with a click, a Topic or a lecture, never with the entry script.
 */
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'

/** One lesson on its way. */
export interface Lesson {
  /** When the Host took the request (ms). */
  readonly at: number
  /** Whether the board opens by itself (`boardAutoOpen`). */
  readonly opens: boolean
}

/** A Topic whose run this window has not seen after this time (ms) will show none: the lesson ended out of sight. */
const UNSEEN_MS = 10_000

let current: ReadonlyMap<string, Lesson> = new Map()
const listeners = new Set<() => void>()
const set = (next: ReadonlyMap<string, Lesson>): void => {
  current = next
  for (const listener of [...listeners]) listener()
}

/** The lessons on their way, by Topic. */
export const lessons: ObservableSnapshot<ReadonlyMap<string, Lesson>> = {
  getSnapshot: () => current,
  subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
}

/** The Host took the request; the model prepares. */
export function lessonAsked(topicId: string, opens: boolean, at = Date.now()): void {
  set(new Map(current).set(topicId, { at, opens }))
}

/**
 * The lesson began, or its run ended without one.
 * @returns whether one was on its way.
 */
export function lessonOver(topicId: string): boolean {
  const next = new Map(current)
  if (!next.delete(topicId)) return false
  set(next)
  return true
}

/**
 * Whether a Topic that does not run now has nothing left to wait for. Right after the click its run may still be on the way.
 * @param ran - this seat saw it run since the click.
 */
export function lessonLost(lesson: Lesson, ran: boolean, now = Date.now()): boolean {
  return ran || now - lesson.at > UNSEEN_MS
}
