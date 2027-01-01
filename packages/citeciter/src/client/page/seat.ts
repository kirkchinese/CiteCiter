/**
 * The session whose folder, model and permission a Topic beside no conversation takes.
 *
 * DSH makes its first session on its own, but only while nothing else was opened: `uiWorkspace` drops that work for good
 * when the reader opens a panel such as Citer meanwhile. In a new home that left no session at all, and the first
 * question went nowhere. So when there is none, this asks DSH for one the way DSH does: its default folder if there is
 * no workspace, then that workspace's unused session, which DSH uses again for the reader's next new conversation.
 */

/** Part of a snapshot store. */
interface Readable<T> { getSnapshot(): T; subscribe(listener: () => void): () => void }
/** The part of DSH's Workspace list read here; untyped at its source, because no installed type package declares it. */
export interface SeatWorkspaces {
  readonly list: Readable<{ readonly phase?: string; readonly items: readonly { readonly workspaceId: string; readonly createdAt: string }[] }>
  /** Make or find the default Workspace; undefined when the home already holds others. */
  initializeDefault(signal?: AbortSignal): Promise<{ readonly workspaceId: string } | undefined>
}

/** What finding a seat needs. */
export interface SeatDeps {
  /** A session that serves already. */
  find(): string | undefined
  readonly sessions: Readable<{ readonly phase?: string }>
  workspaces(): SeatWorkspaces | undefined
  /** DSH's `uiWorkspace`: the unused session of a Workspace, made when there is none. It changes nothing on screen. */
  navigation(): { connectWorkspace(workspaceId: string): Promise<string> } | undefined
}

/** Found, or why not: DSH is still loading its lists, or there is no folder to work in. */
export type Seat = { readonly id: string } | { readonly missing: 'loading' | 'folder' }

/** Longest wait for DSH; after it the reader is told instead of watching a button that does nothing. */
const WAIT_MS = 20_000

/** Resolves when both lists have their first content; rejects with the signal. */
function loaded(deps: SeatDeps, workspaces: SeatWorkspaces, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stops: (() => void)[] = []
    const settle = (end: () => void) => (): void => {
      signal.removeEventListener('abort', gaveUp)
      for (const stop of stops.splice(0)) stop()
      end()
    }
    const gaveUp = settle(() => { reject(signal.reason as Error) })
    const ready = settle(resolve)
    const check = (): void => {
      if (deps.sessions.getSnapshot().phase !== 'pending' && workspaces.list.getSnapshot().phase !== 'pending') ready()
    }
    signal.addEventListener('abort', gaveUp, { once: true })
    stops.push(deps.sessions.subscribe(check), workspaces.list.subscribe(check))
    check()
  })
}

/** `work`, or the signal's rejection when that comes first: DSH's own calls here take no signal. */
function within<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const gaveUp = (): void => { reject(signal.reason as Error) }
    signal.addEventListener('abort', gaveUp, { once: true })
    void work.then(resolve, reject).finally(() => { signal.removeEventListener('abort', gaveUp) })
  })
}

/**
 * Build the finder of one page. Requests made at the same time share one attempt.
 * @param deps - DSH's lists and services.
 * @param waitMs - longest wait for DSH.
 * @returns the finder; it rejects with DSH's error when DSH refuses to make the session.
 */
export function createSeat(deps: SeatDeps, waitMs = WAIT_MS): () => Promise<Seat> {
  let running: Promise<Seat> | undefined
  const make = async (): Promise<Seat> => {
    const workspaces = deps.workspaces(), navigation = deps.navigation()
    if (workspaces === undefined || navigation === undefined) return { missing: 'folder' }
    const wait = new AbortController(), { signal } = wait
    const timer = setTimeout(() => { wait.abort() }, waitMs)
    try {
      await loaded(deps, workspaces, signal)
      const found = deps.find()
      if (found !== undefined) return { id: found }
      // As DSH picks one: the newest Workspace, since none has a session to go by.
      const newest = [...workspaces.list.getSnapshot().items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      const target = newest ?? await within(workspaces.initializeDefault(signal), signal)
      return target === undefined ? { missing: 'folder' } : { id: await within(navigation.connectWorkspace(target.workspaceId), signal) }
    } catch (error: unknown) {
      if (signal.aborted) return { missing: 'loading' }
      throw error
    } finally {
      clearTimeout(timer)
    }
  }
  return () => {
    const found = deps.find()
    if (found !== undefined) return Promise.resolve({ id: found })
    return running ??= make().finally(() => { running = undefined })
  }
}
