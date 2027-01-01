/**
 * Identities every wire module shares. Feature wire modules (`reader.ts`, `board*.ts`) import these and never
 * `protocol.ts`, because `protocol.ts` imports their evidence schemas and the reverse import would be a cycle.
 */
import { z } from 'zod'

/** npm package that owns the Remote methods, the client bundle and the Typert type symbols. */
export const PACKAGE = '@kirkchinese/dsh-citeciter'

/** Cordis service key and Remote namespace of the Citer Host. */
export const SERVICE = 'citeciter'

/** A DSH Session id (Topic or source) at the wire boundary: no path separators or control characters. */
export const sessionIdSchema = z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u)
