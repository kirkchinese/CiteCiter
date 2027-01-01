/**
 * Host adaptation: DSH's `workspaceFiles` service across its two shapes. DSH 0.3 scopes carry one `workspaceRoot`
 * and take a path relative to it; DSH 0.4 scopes carry `roots[] { host, rootDir }` and take `{ path, hostId? }` with
 * an absolute path. The shape of the returned scope decides, never a version number.
 */
import { isAbsolute, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-workspace-files'
import { SessionId } from '@deepseek-ai/dsh-session'

/** The host service, as `ctx.inject(['workspaceFiles'])` hands it over. */
export type WorkspaceFilesApi = NonNullable<Context['workspaceFiles']>
type Scope = NonNullable<Awaited<ReturnType<WorkspaceFilesApi['scopeOf']>>>
/** File identity, version and size, the same on both shapes. */
export type WorkspaceStat = Awaited<ReturnType<WorkspaceFilesApi['stat']>>
/** One byte window of a file, with its stat. */
export type WorkspaceBytes = Awaited<ReturnType<WorkspaceFilesApi['readBytes']>>

/** The fields both shapes may carry, read without trusting either. */
interface ScopeShape {
  readonly workspaceRoot?: unknown
  readonly roots?: readonly { readonly host?: { readonly kind?: unknown }; readonly rootDir?: unknown }[]
}

/**
 * The local directory a Session's relative paths resolve against.
 * @returns the absolute root, or undefined for a Session that only runs on a remote execution host.
 */
export function localRoot(scope: Scope): string | undefined {
  const shape = scope as ScopeShape
  const root = Array.isArray(shape.roots)
    ? shape.roots.find(binding => binding.host?.kind === 'local')?.rootDir
    : shape.workspaceRoot
  return typeof root === 'string' && isAbsolute(root) ? root : undefined
}

/** One file of a Session's filesystem, bound to the path it resolved to. */
export interface WorkspaceFile {
  /** The local root of the Session, if it has one. */
  readonly root: string | undefined
  stat(signal: AbortSignal): Promise<WorkspaceStat>
  readBytes(range: { readonly offset: number; readonly length: number }, signal: AbortSignal): Promise<WorkspaceBytes>
}

/**
 * Resolve the scope of a Session and bind one path to it. A relative path resolves against the local root, as DSH 0.3
 * does itself.
 * @returns undefined when no live or stored Session has that id.
 * @throws when a relative path has no local root to resolve against.
 */
export async function workspaceFile(api: WorkspaceFilesApi, sessionId: string, path: string, signal: AbortSignal): Promise<WorkspaceFile | undefined> {
  const scope = await api.scopeOf(SessionId(sessionId), signal)
  if (!scope) return undefined
  const root = localRoot(scope)
  let location: unknown = path
  if (Array.isArray((scope as ScopeShape).roots)) {
    if (isAbsolute(path)) location = { path }
    else if (root !== undefined) location = { path: resolve(root, path) }
    else throw new Error('This conversation has no local folder; give the absolute path of the file')
  }
  // One cast per call: 0.3 types the location as a string, 0.4 as `WorkspaceLocation`.
  const where = location as never
  return {
    root,
    stat: signal => api.stat(scope, where, signal),
    readBytes: (range, signal) => api.readBytes(scope, where, { range }, signal),
  }
}
