/**
 * One voice at a time in this window: the board's narration, a reading under a Topic's answer, or DSH's own read-aloud.
 * The one started last wins, as between two readings of DSH. DSH's reader is reached through the ports its entries
 * inject (`topic/read-aloud.ts`), and followed only while one of Citer's voices speaks.
 */

/** DSH's read-aloud as Citer can reach it. */
export interface OutsideVoice {
  /** Stop DSH's reading and audition. */
  silence(): void
  /** @returns the disposer of a listener called when DSH starts a reading or an audition. */
  follow(started: () => void): () => void
}

let owner: { readonly key: object; readonly stop: () => void; unfollow?: (() => void) | undefined } | undefined
let outside: OutsideVoice | undefined

/**
 * Set the port to DSH's read-aloud, while its entries are registered.
 * @param port - the port.
 * @returns clears the port, unless a newer registration has replaced it.
 */
export function setOutsideVoice(port: OutsideVoice): () => void {
  outside = port
  return () => { if (outside === port) outside = undefined }
}

/**
 * Speak as `key`, silencing whatever spoke before; a claim by the current owner changes nothing.
 * @param key - the speaker, the same object for every claim it makes.
 * @param stop - silences the speaker when another one starts.
 */
export function claimVoice(key: object, stop: () => void): void {
  if (owner?.key === key) return
  const previous = owner
  const mine: NonNullable<typeof owner> = { key, stop }
  owner = mine
  previous?.unfollow?.()
  previous?.stop()
  outside?.silence()
  if (owner === mine) mine.unfollow = outside?.follow(() => { if (owner === mine) { releaseVoice(key); stop() } })
}

/**
 * Stop being the speaker, when `key` fell silent by itself.
 * @param key - the speaker.
 */
export function releaseVoice(key: object): void {
  if (owner?.key !== key) return
  owner.unfollow?.()
  owner = undefined
}
