import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { fileAddressFor } from '@deepseek-ai/dsh-util-workspace-path'

/** A string value by key, from projection values whose keys this compilation does not declare. */
function projected(values: unknown, key: string): string | undefined {
  const value: unknown = typeof values === 'object' && values !== null ? Reflect.get(values, key) : undefined
  return typeof value === 'string' ? value : undefined
}

/**
 * The directory a conversation works in, as the browser knows it: the retained Session's projection, else its list row's
 * projection, else its original folder. DSH 0.3 and 0.4 name this helper differently, so it reads what both expose.
 */
function directoryOf(ctx: Context, id: SessionId): string | undefined {
  const live: unknown = ctx.sessions.binding(id)?.session.projections.faceOf('workingDirectory').getSnapshot()
  if (typeof live === 'string') return live
  const list = ctx.sessions.list.getSnapshot()
  const row = Object.hasOwn(list.byId, id) ? list.byId[id] : undefined
  return projected(row?.projectionValues, 'workingDirectory') ?? row?.cwd
}

/** Use the same address and line parameter as DSH Chat, resolved against the source, not the hidden Topic. */
export function openFile(ctx: Context, source: string, path: string, line: number): void {
  const id = source as SessionId
  const address = fileAddressFor(id, directoryOf(ctx, id), path)
  ctx.sidebarRight.openResourceIn(id, address, { params: { line } })
}
