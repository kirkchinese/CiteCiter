/// <reference types="node" />
/** One native conversation per Topic: the seat the user sees owns it, and a new owner waits for the old one to unmount. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TopicSeats, type SeatPlace } from '../../src/client/topic/seats.ts'

/**
 * DSH's composer binding as both 0.3 and 0.4 ship it: one editor per Session, a mount binds it to its own element,
 * an unmount detaches it from whatever element holds it.
 */
class Composers {
  root: string | undefined
  readonly mounted = new Set<string>()
  mount(seat: string): void { this.mounted.add(seat); this.root = seat }
  unmount(seat: string): void { this.mounted.delete(seat); this.root = undefined }
}

/** Seats as the React hook drives them: report on mount and on visibility, render while `here`, hold while mounted. */
function page(seats: TopicSeats, composers: Composers) {
  const ids = new Map<string, object>()
  const holds = new Map<string, () => void>()
  const id = (name: string): object => { let seat = ids.get(name); if (!seat) ids.set(name, seat = {}); return seat }
  /** One render pass of every seat: unmounts first, then mounts, like one React commit; repeated until nothing changes. */
  const settle = (): void => {
    for (let round = 0; round < 6; round++) {
      const places = new Map<string, SeatPlace>([...ids].map(([name, seat]) => [name, seats.place('topic', seat)]))
      let changed = false
      for (const [name, place] of places) if (place !== 'here' && composers.mounted.has(name)) {
        composers.unmount(name); holds.get(name)?.(); holds.delete(name); changed = true
      }
      for (const [name, place] of places) if (place === 'here' && !composers.mounted.has(name)) {
        composers.mount(name); holds.set(name, seats.hold('topic', id(name))); changed = true
      }
      if (!changed) return
    }
    throw new Error('seats do not settle')
  }
  return {
    show(name: string, visible = true): void { seats.report('topic', id(name), visible); settle() },
    leave(name: string): void {
      if (composers.mounted.has(name)) { composers.unmount(name); holds.get(name)?.(); holds.delete(name) }
      seats.leave('topic', id(name)); ids.delete(name); settle()
    },
    place: (name: string): SeatPlace => seats.place('topic', id(name)),
    bring(name: string): void { seats.bring('topic', id(name)); settle() },
  }
}

test('the seat the user sees holds the editor: side, page, back, page again', () => {
  const composers = new Composers()
  const seats = page(new TopicSeats(), composers)
  seats.show('side')
  assert.equal(composers.root, 'side')
  // The page opens the Topic while the side tab stays mounted, hidden.
  seats.show('side', false)
  seats.show('page')
  assert.equal(composers.root, 'page')
  assert.deepEqual([...composers.mounted], ['page'], 'only one composer of the Topic is mounted')
  // Back to the conversation: the page stays mounted but hidden.
  seats.show('page', false)
  seats.show('side')
  assert.equal(composers.root, 'side')
  seats.show('side', false)
  seats.show('page')
  assert.equal(composers.root, 'page')
})

test('mount order does not matter, and a seat that is not ready yet takes nothing', () => {
  for (const order of [['page', 'side'], ['side', 'page']]) {
    const composers = new Composers()
    const seats = page(new TopicSeats(), composers)
    for (const name of order) seats.show(name, name === 'page')
    assert.equal(composers.root, 'page', order.join(' then '))
  }
  const composers = new Composers()
  const seats = page(new TopicSeats(), composers)
  seats.show('side', false)
  // The page's chunk is still loading: it has not reported, so the hidden side seat keeps the conversation.
  assert.equal(composers.root, 'side', 'never zero seats')
  seats.show('page')
  assert.equal(composers.root, 'page')
})

test('when every seat is hidden the last one seen keeps it, and leaving hands it on', () => {
  const composers = new Composers()
  const seats = page(new TopicSeats(), composers)
  seats.show('side')
  seats.show('separate')
  seats.show('side', false)
  assert.equal(composers.root, 'separate')
  seats.show('separate', false)
  assert.equal(composers.root, 'separate', 'hiding alone moves nothing, so the tab keeps its scroll position')
  seats.leave('separate')
  assert.equal(composers.root, 'side')
  seats.leave('side')
  assert.equal(composers.root, undefined)
})

test('a new owner waits until the old one has unmounted, so its own binding survives', () => {
  const seats = new TopicSeats()
  const a = {}, b = {}
  seats.report('topic', a, true)
  const release = seats.hold('topic', a)
  seats.report('topic', b, true)
  assert.equal(seats.place('topic', b), 'wait', 'a still renders')
  assert.equal(seats.place('topic', a), 'elsewhere')
  release()
  assert.equal(seats.place('topic', b), 'here')
})

test('two visible seats: the newer renders, the other says so and can take it back', () => {
  const composers = new Composers()
  const seats = page(new TopicSeats(), composers)
  seats.show('side')
  seats.show('page')
  assert.equal(seats.place('side'), 'elsewhere')
  assert.equal(composers.root, 'page')
  seats.bring('side')
  assert.equal(composers.root, 'side')
  assert.equal(seats.place('page'), 'elsewhere')
})

test('StrictMode remounts and repeated reports change nothing, and Topics stay apart', () => {
  const seats = new TopicSeats()
  const side = {}, page = {}
  let changes = 0
  seats.subscribe(() => { changes++ })
  seats.report('topic', page, true)
  seats.leave('topic', page)
  seats.report('topic', page, true)
  seats.report('topic', page, true)
  seats.report('topic', side, false)
  assert.equal(seats.place('topic', page), 'here')
  assert.equal(seats.place('topic', side), 'wait')
  seats.report('other', side, false)
  assert.equal(seats.place('other', side), 'here', 'a seat of another Topic is not blocked')
  assert.equal(changes, 5)
})
