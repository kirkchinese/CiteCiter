import type { Context } from '@deepseek-ai/cordis'
import { sessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { fileAddressFor } from '@deepseek-ai/dsh-util-workspace-path'

/** Use the same address and line parameter as DSH Chat, resolved against the source, not the hidden Topic. */
export function openFile(ctx: Context, source: string, path: string, line: number): void {
  const id = source as SessionId
  const address = fileAddressFor(id, sessionDirectory(ctx.sessions, id), path)
  ctx.sidebarRight.openResourceIn(id, address, { params: { line } })
}
