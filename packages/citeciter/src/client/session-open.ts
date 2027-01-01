/** Whether Citer may ask DSH to show a conversation. Pure, so tests can read the rule. */

/** The part of DSH's Workspace feed (`ctx.workspaces`) `openable` reads; untyped, because no installed type package declares it. */
export interface WorkspaceFeed { list: { getSnapshot(): WorkspaceList } }

/** Archive state of DSH's Workspace feed. */
export interface WorkspaceList { state?: string; phase?: string; archivedSessionIds: readonly string[] }

/**
 * The check DSH's own callers make before `uiWorkspace.openSession` (`sessionLinkState`): DSH selects any id, and an
 * archived one leaves the main view blank with no message. Membership comes from `ids`, the Host's list.
 * @returns `ok`, `archived`, or `no` (missing, still loading, or no Workspace feed to ask).
 */
export function openable(id: string, sessions: { ids: readonly string[]; phase?: string }, workspaces: WorkspaceList | undefined): 'ok' | 'archived' | 'no' {
  if (!workspaces || workspaces.state === 'error' || sessions.phase === 'pending' || workspaces.phase === 'pending') return 'no'
  if (workspaces.archivedSessionIds.includes(id)) return 'archived'
  return sessions.ids.includes(id) ? 'ok' : 'no'
}
