/**
 * Fixed locations of the isolated Citer lab. The lab never touches the user's own DSH home: every command checks
 * {@link assertIsolatedHome}, and only the host listening on {@link LAB_PORT} is ever started or stopped.
 * Override the locations with `CITER_LAB_DIR` (lab root) and `CITER_LAB_DSH` (DSH CLI).
 */
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The only port a lab host uses. */
export const LAB_PORT = 56420

/** Lab root: DSH home, host log and browser profile. */
export const labDir = resolve(process.env.CITER_LAB_DIR ?? 'E:\\dsh-citer-lab')

/** Isolated DSH home of the lab host. */
export const labHome = join(labDir, 'home')

/** Output of the running lab host; its first `dsh web:` line carries the page URL with a fresh token. */
export const labLog = join(labDir, 'web.log')

/** Persistent Edge profile, so sidebar layouts survive page reloads. */
export const browserProfile = join(labDir, 'browser-profile')

/** DSH CLI of the installed desktop runtime. */
export const dshCli = resolve(process.env.CITER_LAB_DSH ?? 'D:\\DSH\\resources\\runtime\\cli\\bin\\dsh.cmd')

/** DSH profile the lab installs plugins into. */
export const PROFILE = 'web'

/** Package the lab installs. */
export const PLUGIN = '@kirkchinese/dsh-citeciter'

/** Repository root. */
export const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))

/** Plugin package directory. */
export const pluginDir = join(repoRoot, 'packages', 'citeciter')

/** Screenshots, reports and packed tarballs (ignored by Git). */
export const artifactsDir = fileURLToPath(new URL('../.artifacts/', import.meta.url))

/** Citer's data root inside the lab home (see the plugin's `cordis.patch.yml`). */
export const citerRoot = join(labHome, 'citeciter', 'v1')

/** Host session logs inside the lab home. */
export const hostSessions = join(labHome, 'sessions')

/** Refuse to run when the lab home is the user's own DSH home. */
export function assertIsolatedHome(): void {
  const own = [process.env.DSH_HOME ?? '', join(homedir(), '.dsh')].filter(path => path !== '').map(path => resolve(path).toLowerCase())
  if (own.includes(resolve(labHome).toLowerCase())) throw new Error(`lab home ${labHome} is the user's DSH home; set CITER_LAB_DIR to an isolated directory`)
}
