/** Serialize transformations, not stale form snapshots. A rejected write leaves the confirmed base untouched. */
export function editQueue<T>(read: () => T, write: (next: T) => Promise<boolean>) {
  let pending = Promise.resolve()
  return (change: (current: T) => T): Promise<boolean> => {
    const result = pending.then(() => write(change(read())))
    pending = result.then(() => undefined, () => undefined)
    return result
  }
}
