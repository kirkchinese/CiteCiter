/** One native conversation per Topic in a page; see {@link TopicSeats}. */

/** Where a seat stands with its Topic's native conversation: render it, wait for another seat to let go, or say it is open elsewhere. */
export type SeatPlace = 'here' | 'wait' | 'elsewhere'

/**
 * Which seat renders a Topic's native conversation (page, workspace tab, separate tab). DSH binds a Session's one
 * composer editor to the composer that mounted last, and a composer left without it still takes typing that never
 * reaches the draft. So one seat per Topic renders it: the newest one the user sees, else the newest one he saw.
 * A new owner waits until the previous one has unmounted, because an unmounting composer detaches the editor from
 * whichever composer holds it. The answer depends only on what the seats reported, never on mount order.
 */
export class TopicSeats {
  readonly #seats = new Map<string, Map<object, { visible: boolean; seen: number }>>()
  readonly #holders = new Map<string, object>()
  readonly #listeners = new Set<() => void>()
  #clock = 0

  /** Called after every change of any Topic's seats; a seat reads its own {@link place} again. */
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  /** A seat that could render the Topic now; `visible` says whether the user sees it. */
  report(topicId: string, seat: object, visible: boolean): void {
    let seats = this.#seats.get(topicId)
    if (seats === undefined) this.#seats.set(topicId, seats = new Map())
    const before = seats.get(seat)
    if (before !== undefined && before.visible === visible) return
    seats.set(seat, { visible, seen: visible ? ++this.#clock : before?.seen ?? 0 })
    this.#changed()
  }

  /** Take the conversation into a seat the user sees while another visible seat holds it. */
  bring(topicId: string, seat: object): void {
    const entry = this.#seats.get(topicId)?.get(seat)
    if (entry === undefined) return
    entry.seen = ++this.#clock
    this.#changed()
  }

  /** The seat can no longer render the Topic: unmounted, or its Session is gone. */
  leave(topicId: string, seat: object): void {
    const seats = this.#seats.get(topicId)
    if (seats?.delete(seat) !== true) return
    if (seats.size === 0) this.#seats.delete(topicId)
    this.#changed()
  }

  /** Mark the seat whose native conversation is mounted; the returned function unmarks it. */
  hold(topicId: string, seat: object): () => void {
    this.#holders.set(topicId, seat)
    this.#changed()
    return () => {
      if (this.#holders.get(topicId) !== seat) return
      this.#holders.delete(topicId)
      this.#changed()
    }
  }

  place(topicId: string, seat: object): SeatPlace {
    const seats = this.#seats.get(topicId)
    const mine = seats?.get(seat)
    if (seats === undefined || mine === undefined) return 'wait'
    let owner: object | undefined, best: { visible: boolean; seen: number } | undefined
    for (const [candidate, entry] of seats) {
      if (best === undefined || (entry.visible && !best.visible) || (entry.visible === best.visible && entry.seen > best.seen)) {
        owner = candidate
        best = entry
      }
    }
    if (owner !== seat) return mine.visible && best!.visible ? 'elsewhere' : 'wait'
    const holder = this.#holders.get(topicId)
    return holder === undefined || holder === seat ? 'here' : 'wait'
  }

  /** Whether a seat of the Topic is on screen in this window. */
  shown(topicId: string): boolean {
    for (const entry of this.#seats.get(topicId)?.values() ?? []) if (entry.visible) return true
    return false
  }

  #changed(): void {
    for (const listener of [...this.#listeners]) listener()
  }
}
