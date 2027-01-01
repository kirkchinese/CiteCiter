/** When a lecture new for this window opens the board by itself; loaded with the first new lecture, outside the entry. */
import { lessonOver } from '../lessons.ts'
import type { MountedBoard } from './board-client.ts'

/** A board opens by itself at most once per Topic in this window in this time (ms), so a closed board stays closed. A click on 上黑板讲 asks for the board anew. */
export const AUTO_OPEN_QUIET_MS = 10 * 60_000

/**
 * What a lecture call new for this window does.
 * @param input.enabled - the `boardAutoOpen` setting.
 * @param input.shown - the Topic is on screen in this window.
 * @param input.topicId - the Topic of the call.
 * @param input.boards - the boards mounted in this window; `visible` says whether the student sees one.
 * @param input.last - when a lecture of this Topic last opened the board by itself.
 * @param input.now - the time now.
 * @returns `skip`; `play` for a board of the Topic on screen; `open` to open it, or to bring its hidden tab to the front, and play.
 */
export function autoOpenDecision(input: {
  enabled: boolean
  shown: boolean
  topicId: string
  boards: Iterable<MountedBoard>
  last: number | undefined
  now: number
}): 'skip' | 'play' | 'open' {
  if (!input.enabled || !input.shown) return 'skip'
  let own: MountedBoard | undefined
  for (const board of input.boards) {
    // What another board plays is what the student listens to now.
    if (board.topicId !== input.topicId && board.playing) return 'skip'
    if (board.topicId === input.topicId && !own?.visible) own = board
  }
  // In a narrow pane the board is a tab behind the Topic, where the question was typed; it is open, so no quiet time applies.
  if (own !== undefined) return own.visible ? 'play' : 'open'
  return input.last !== undefined && input.now - input.last < AUTO_OPEN_QUIET_MS ? 'skip' : 'open'
}

/** What the board entry lends the rule: this window's record of opened lectures and its own verbs. */
export interface AutoOpenSeat {
  /** Calls that already asked to open a board in this window. */
  readonly claimed: Set<string>
  /** When a lecture last opened each Topic's board by itself. */
  readonly opened: Map<string, number>
  readonly settings: { getSnapshot(): { readonly boardAutoOpen: boolean } }
  /** The boards mounted in this window. */
  readonly client: { readonly boards: Iterable<MountedBoard> }
  /** Whether a Topic is on screen in this window. */
  readonly topics: { shown(topicId: string): boolean }
  /** Ask the Topic's board to play the call; `fresh` lets a board that plays go on. */
  request(topicId: string, callId: string, fresh: boolean): void
  /** Open or reveal the Topic's board. */
  place(sourceId: string, topicId: string, anchor: { left: number; width: number } | undefined): void
}

/**
 * Open and play a lecture call new for this window, once per call (`BoardEntry.autoOpen`).
 * @param seat - the board entry's record and verbs.
 * @param sourceId - the source conversation.
 * @param topicId - the Topic.
 * @param callId - the lecture call.
 * @param anchor - the Topic's box when the caller knows it.
 */
export function autoOpenBoard(seat: AutoOpenSeat, sourceId: string, topicId: string, callId: string, anchor?: { left: number; width: number }): void {
  if (seat.claimed.has(callId)) return
  seat.claimed.add(callId)
  const now = Date.now()
  const asked = lessonOver(topicId)
  const decision = autoOpenDecision({ enabled: seat.settings.getSnapshot().boardAutoOpen, shown: anchor === undefined ? seat.topics.shown(topicId) : anchor.width > 0,
    topicId, boards: seat.client.boards, last: asked ? undefined : seat.opened.get(topicId), now })
  if (decision === 'skip') return
  seat.request(topicId, callId, true)
  if (decision === 'play') return
  seat.opened.set(topicId, now)
  seat.place(sourceId, topicId, anchor)
}
