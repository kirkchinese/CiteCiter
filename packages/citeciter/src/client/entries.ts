/** Every surface defaults on independently, including in partially upgraded settings. */
export const ENTRY_KEYS = ['selection', 'reply', 'changes', 'header', 'panel', 'file'] as const
export type EntryKey = typeof ENTRY_KEYS[number]
export type EntryFlags = Record<EntryKey, boolean>

export function entryEnabled(value: unknown, key: EntryKey): boolean {
  return typeof value !== 'object' || value === null || (value as Record<string, unknown>)[key] !== false
}

export function readEntries(value: unknown): EntryFlags {
  return Object.fromEntries(ENTRY_KEYS.map(key => [key, entryEnabled(value, key)])) as EntryFlags
}
