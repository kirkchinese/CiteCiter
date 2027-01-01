/**
 * Renames that survive Windows' short sharing locks. A virus scanner or indexer can hold a path for a moment right
 * after it was written, and the rename then fails although nothing is wrong. DSH's `dsh-atomic-write` retries the same
 * way but does not sync the content to disk, which the Topic catalog and its deletion markers need.
 */
import { rename } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const SHARING_ERRORS: ReadonlySet<unknown> = new Set(['EPERM', 'EBUSY', 'EACCES'])

/** Waits of 15, 30, … 480 ms: about one second in total. */
const RETRIES = 6

/**
 * Rename a file or directory whose own handles are closed. Windows sharing errors are retried briefly; every other
 * error, and a lock that does not clear, reports the first error.
 * @param from - existing path.
 * @param to - target path.
 * @param signal - stops waiting; omitted where the write must finish.
 * @param move - rename implementation, replaced in tests.
 * @param platform - operating system, replaced in tests.
 */
export async function movePath(from: string, to: string, signal?: AbortSignal, move: typeof rename = rename,
  platform: NodeJS.Platform = process.platform): Promise<void> {
  let first: unknown
  for (let attempt = 0; ; attempt += 1) {
    signal?.throwIfAborted()
    try {
      await move(from, to)
      return
    } catch (error: unknown) {
      first ??= error
      if (platform !== 'win32' || attempt >= RETRIES || !SHARING_ERRORS.has((error as NodeJS.ErrnoException | null)?.code)) throw first
      await delay(15 * 2 ** attempt, undefined, { signal })
    }
  }
}
