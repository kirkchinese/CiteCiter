/**
 * Shadow another plugin's slot entry one priority lower, in the same cell, with the same `inject`, `locale`, id, key
 * and order, so the slot renders Citer's component in its place. The component receives everything the entry's own
 * would; Citer's changes apply inside a Topic only. The entry can come later, restart or go; the shadow follows the
 * slot's ledger and leaves with it.
 */
import type { Context } from '@deepseek-ai/cordis'

type Slots = Context['slots']
/** One entry of a slot's ledger. */
export type SlotEntry = ReturnType<Slots['entries']>[number]

/** The slots service without the per-slot contracts, because the entry, its component and its face come from another plugin. */
interface LooseSlots {
  register(options: object, component: unknown): () => void
  entries(slot: string): readonly SlotEntry[]
  subscribe(slot: string, listener: () => void): () => void
  inject(slot: string, callback: () => () => void): unknown
}

/**
 * @param entry - a ledger entry.
 * @returns whether it carries a component and an `inject` factory, which every shadowed entry has.
 */
export function shadowable(entry: SlotEntry): boolean {
  return typeof entry.inject === 'function' && (typeof entry.component === 'function' || (typeof entry.component === 'object' && entry.component !== null))
}

/**
 * Keep a shadow of the first entry `match` accepts, for the caller's lifetime.
 * @param slots - the Client plugin's slots service.
 * @param slot - the slot's name.
 * @param match - recognizes the entry to shadow.
 * @param wrap - Citer's component for the entry's component.
 * @param changed - told the shadowed entry whenever it changes, `undefined` while there is none.
 */
export function shadowEntry(typed: Slots, slot: string, match: (entry: SlotEntry) => boolean, wrap: (source: SlotEntry) => unknown,
  changed?: (source: SlotEntry | undefined) => void): void {
  const slots = typed as unknown as LooseSlots
  slots.inject(slot, () => {
    let mine: { source: SlotEntry; component: unknown; dispose: () => void } | undefined
    let syncing = false, again = false
    const drop = (): void => { const dispose = mine?.dispose; mine = undefined; dispose?.(); changed?.(undefined) }
    const sync = (): void => {
      // Registering notifies the ledger's listeners again; that pass runs after this one.
      if (syncing) { again = true; return }
      syncing = true
      // Bounded, so an entry the ledger stores differently than registered cannot make this loop.
      let passes = 0
      try {
        do {
          again = false
          const entries = slots.entries(slot)
          const source = entries.find(entry => shadowable(entry) && match(entry))
          if (mine !== undefined && (mine.source !== source || !entries.some(entry => entry.component === mine?.component))) drop()
          if (mine !== undefined || source === undefined) continue
          const component = wrap(source)
          const { id, key, order, label, priority } = source.options
          try {
            const dispose = slots.register({ name: slot, priority: (priority ?? 0) - 1, inject: source.inject,
              ...id === undefined ? {} : { id }, ...key === undefined ? {} : { key }, ...order === undefined ? {} : { order },
              ...label === undefined ? {} : { label }, ...source.locale === undefined ? {} : { locale: source.locale } }, component)
            mine = { source, component, dispose }
            changed?.(source)
          } catch (_occupied: unknown) {
            // Another plugin holds the cell below the entry; the Topic keeps the entry's own component.
          }
        } while (again && ++passes < 4)
      } finally { syncing = false }
    }
    const unsubscribe = slots.subscribe(slot, sync)
    sync()
    return () => { unsubscribe(); drop() }
  })
}
