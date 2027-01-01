/**
 * Names of the reader tabs DSH may restore. A document opens, and tells its name, only once its tab is shown; without
 * these every restored tab says "Reader" until it is clicked.
 */

const KEY = 'citeciter.reader.names'
/** Names kept; an older tab says "Reader" until it is shown. */
export const KEPT_NAMES = 60

type Store = Pick<Storage, 'getItem' | 'setItem'> | undefined

/** The window's storage, or none where the browser refuses it. */
export function storage(): Storage | undefined {
  try { return window.localStorage } catch (_blocked: unknown) { return undefined }
}

/** The kept names by tab address, newest last. */
export function storedNames(store: Store): Map<string, string> {
  try {
    const rows: unknown = JSON.parse(store?.getItem(KEY) ?? '[]')
    return new Map(Array.isArray(rows) ? rows.filter((row): row is [string, string] => typeof row?.[0] === 'string' && typeof row[1] === 'string') : [])
  } catch (_corrupt: unknown) { return new Map() }
}

/** Keep a tab's name, or drop it without a title. Reads again first, because other windows write the same list. */
export function storeName(store: Store, address: string, title?: string): void {
  const names = storedNames(store)
  names.delete(address)
  if (title) names.set(address, title)
  try { store?.setItem(KEY, JSON.stringify([...names].slice(-KEPT_NAMES))) } catch (_quota: unknown) { /* QuotaExceededError: only this window knows the name. */ }
}
