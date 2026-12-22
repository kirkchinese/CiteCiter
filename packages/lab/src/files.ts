/**
 * File snapshots for proving that a scenario left files untouched, such as a source Session's log while its Topics
 * ran: size and SHA-256 of every file below the given roots.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** Size and content hash of one file. */
export interface FileState {
  readonly size: number
  readonly sha256: string
}

/**
 * Snapshot every file below the roots; missing roots contribute nothing.
 * @param roots - directories or files.
 * @returns state by absolute path.
 */
export async function snapshotFiles(roots: readonly string[]): Promise<Map<string, FileState>> {
  const states = new Map<string, FileState>()
  const visit = async (path: string): Promise<void> => {
    try {
      const info = await stat(path)
      if (info.isDirectory()) {
        for (const name of await readdir(path)) await visit(join(path, name))
        return
      }
      states.set(path, { size: info.size, sha256: createHash('sha256').update(await readFile(path)).digest('hex') })
    } catch (error: unknown) {
      // A file renamed or removed while listing (such as an atomic write's temporary file) is not part of the state.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  for (const root of roots) if (existsSync(root)) await visit(root)
  return states
}

/** Files that appeared, disappeared or changed between two snapshots. */
export interface SnapshotDiff {
  readonly added: string[]
  readonly removed: string[]
  readonly changed: string[]
}

/**
 * Compare two snapshots.
 * @param before - earlier snapshot.
 * @param after - later snapshot.
 * @returns the differences, each list sorted.
 */
export function diffSnapshots(before: ReadonlyMap<string, FileState>, after: ReadonlyMap<string, FileState>): SnapshotDiff {
  const added = [...after.keys()].filter(path => !before.has(path)).sort()
  const removed = [...before.keys()].filter(path => !after.has(path)).sort()
  const changed = [...after].filter(([path, state]) => {
    const previous = before.get(path)
    return previous !== undefined && (previous.size !== state.size || previous.sha256 !== state.sha256)
  }).map(([path]) => path).sort()
  return { added, removed, changed }
}
