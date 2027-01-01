/**
 * Workspace previews survive a page reload. Their resource address holds only a random id, and DSH restores the tab by
 * address, so the id's source and path are kept in this browser's storage: the latest few, read field by field.
 */

const KEY = 'citeciter.reader.workspaces'
/** Previews kept; older ones open as "cannot open" after a reload, as all did before. */
export const KEPT_WORKSPACES = 24

type Entry = { address: string; sourceId: string; path: string }

function read(store: Pick<Storage, 'getItem'>): Entry[] {
  let raw: unknown
  try { raw = JSON.parse(store.getItem(KEY) ?? '[]') } catch (_corrupt: unknown) { return [] }
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return []
    const { address, sourceId, path } = item as Record<string, unknown>
    return typeof address === 'string' && typeof sourceId === 'string' && typeof path === 'string' ? [{ address, sourceId, path }] : []
  })
}

/**
 * Keep a preview's path for its address, newest last.
 * @param store - the browser's storage; absent where it is blocked.
 */
export function rememberWorkspace(store: Pick<Storage, 'getItem' | 'setItem'> | undefined, address: string, input: { sourceId: string; path: string }): void {
  if (!store) return
  const kept = read(store).filter(item => item.address !== address)
  kept.push({ address, sourceId: input.sourceId, path: input.path })
  try { store.setItem(KEY, JSON.stringify(kept.slice(-KEPT_WORKSPACES))) } catch (_quota: unknown) { /* QuotaExceededError: the preview stays in page memory only. */ }
}

/**
 * The preview kept for an address, only within the source it was opened from.
 * @returns the reader input, or `undefined` when none was kept.
 */
export function restoreWorkspace(store: Pick<Storage, 'getItem'> | undefined, address: string, sourceId: string): { sourceId: string; path: string } | undefined {
  const found = store && read(store).find(item => item.address === address && item.sourceId === sourceId)
  return found ? { sourceId, path: found.path } : undefined
}
