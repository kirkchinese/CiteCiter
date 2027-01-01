/** Every surface defaults on independently, including in partially upgraded settings. */
export const ENTRY_KEYS = ['selection', 'teach', 'reply', 'changes', 'header', 'panel', 'file'] as const
export type EntryKey = typeof ENTRY_KEYS[number]
export type EntryFlags = Record<EntryKey, boolean>

export function entryEnabled(value: unknown, key: EntryKey): boolean {
  if (typeof value !== 'object' || value === null) return true
  const stored = (value as Record<string, unknown>)[key]
  // Who hid 问 Citer in an earlier version wanted nothing of Citer in the selection bar; 上黑板讲 stays away until he shows it.
  return key === 'teach' && typeof stored !== 'boolean' ? entryEnabled(value, 'selection') : stored !== false
}

export function readEntries(value: unknown): EntryFlags {
  return Object.fromEntries(ENTRY_KEYS.map(key => [key, entryEnabled(value, key)])) as EntryFlags
}
