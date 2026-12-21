/**
 * Pack the plugin as npm would publish it and install the tarball into the lab profile. The lab host must be stopped:
 * DSH reads a package manifest when its Loader entry starts, and two writers on one profile corrupt it.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { artifactsDir, assertIsolatedHome, dshCli, labHome, PLUGIN, pluginDir, PROFILE } from './env.ts'
import { labProcesses } from './host.ts'
import { quote, run } from './run.ts'

/** What was installed. */
export interface InstallResult {
  readonly tarball: string
  readonly version: string
  /** SHA-256 of the installed `lib/client.js`, equal to the local build. */
  readonly clientSha256: string
}

async function sha256(file: string): Promise<string> {
  return createHash('sha256').update(await readFile(file)).digest('hex')
}

/** Directory of an installed package in the lab profile. */
export function installedDir(name: string): string {
  return join(labHome, 'profiles', PROFILE, 'node_modules', ...name.split('/'))
}

/**
 * Run the DSH CLI against the lab home.
 * @param args - CLI arguments, already quoted where needed.
 * @returns exit status and output.
 */
export function dsh(args: string): { status: number; output: string } {
  assertIsolatedHome()
  return run(`${quote(dshCli)} ${args}`, { labHome: true })
}

/**
 * Pack and install the plugin.
 * @param options - `build` rebuilds `lib/` first; `remove` uninstalls other packages (such as old spikes) first.
 * @returns the installed tarball, version and client hash.
 */
export async function installPlugin(options: { build?: boolean; remove?: readonly string[] } = {}): Promise<InstallResult> {
  assertIsolatedHome()
  if (labProcesses().length > 0) throw new Error('stop the lab host before installing')
  if (options.build === true) {
    const built = run('pnpm run build', { cwd: pluginDir })
    if (built.status !== 0) throw new Error(`build failed:\n${built.output}`)
  }
  const destination = join(artifactsDir, 'packs', new Date().toISOString().replace(/[:.]/gu, '-'))
  await mkdir(destination, { recursive: true })
  const packed = run(`pnpm pack --pack-destination ${quote(destination)}`, { cwd: pluginDir })
  if (packed.status !== 0) throw new Error(`pnpm pack failed:\n${packed.output}`)
  const tarball = (await readdir(destination)).find(name => name.endsWith('.tgz'))
  if (tarball === undefined) throw new Error(`pnpm pack wrote no tarball to ${destination}`)
  const tarballPath = join(destination, tarball)
  for (const name of options.remove ?? []) dsh(`plugin --profile ${PROFILE} remove ${name}`)
  if (existsSync(installedDir(PLUGIN))) dsh(`plugin --profile ${PROFILE} remove ${PLUGIN}`)
  const added = dsh(`plugin --profile ${PROFILE} add ${quote(`file:${tarballPath.replaceAll('\\', '/')}`)}`)
  if (added.status !== 0) throw new Error(`dsh plugin add failed:\n${added.output}`)
  const installed = JSON.parse(await readFile(join(installedDir(PLUGIN), 'package.json'), 'utf8')) as { version: string }
  const clientSha256 = await sha256(join(installedDir(PLUGIN), 'lib', 'client.js'))
  if (clientSha256 !== await sha256(join(pluginDir, 'lib', 'client.js'))) throw new Error('the installed lib/client.js differs from the local build')
  return { tarball: tarballPath, version: installed.version, clientSha256 }
}
