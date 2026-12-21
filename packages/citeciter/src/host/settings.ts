/** Host configuration of the Citer row (see `cordis.patch.yml`). */
import { join } from 'node:path'
import z from '@deepseek-ai/schemastery'

/** Validated row configuration. */
export interface Config {
  /** Citer's data root, `$DSH_HOME/citeciter/v1` from the bundle patch. Citer owns everything below it. */
  readonly root: string
  /** How long a Topic agent stays resident after its last tab closed and no turn runs; 0 disposes it at once. */
  readonly residencyGraceMs: number
}

/** Loader schema of the Citer row. */
export const Config: z<Config> = z.object({
  root: z.string().required().description('Citer data root; Topic logs live in its topics folder.'),
  residencyGraceMs: z.natural().default(30_000).description('Milliseconds a Topic stays resident after its last tab closed.'),
})

/**
 * Root of the private Topic JSONL backend.
 * @param root - Citer's data root.
 * @returns `<root>/topics`.
 */
export function topicsRoot(root: string): string {
  return join(root, 'topics')
}
