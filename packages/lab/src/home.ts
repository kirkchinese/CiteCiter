/**
 * A throw-away DSH home for one walk: its own folder below `CITER_LAB_DIR`, its own port, the packed plugin and the
 * scripted model installed, computer use off. DSH's temporary files go to the folder too, and only the process tree
 * this module started is ever stopped, never whatever listens on a port.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { powershell } from './run.ts'

/** Ports a walk may use; a walk takes the first free pair (host, then the page's proxy). */
const PORTS = [56481, 56482, 56483, 56484, 56485, 56486, 56487, 56488, 56489]

/** The DSH CLI of the Desktop app, used when neither `--dsh` nor `CITER_LAB_DSH` names another. */
export const DESKTOP_CLI = 'D:\\DSH\\resources\\runtime\\cli\\bin\\dsh.cmd'

const SCRIPT_MODEL = fileURLToPath(new URL('../script-model/', import.meta.url))

/** One throw-away home and the host serving it. */
export interface WalkHome {
  readonly dir: string
  readonly home: string
  /** `TEMP` and `TMP` of DSH, so its spilled tool results stay inside `dir`. */
  readonly tmp: string
  readonly cli: string
  readonly port: number
  /** Port of the page's proxy, so a walk can cut the page's sockets. */
  readonly proxyPort: number
  /** Folder DSH takes as the Documents folder, so its default workspace stays inside `dir`. */
  readonly documents: string
  readonly log: string
}

function cmd(line: string, env: NodeJS.ProcessEnv): { status: number; output: string } {
  const r = spawnSync('cmd.exe', ['/d', '/s', '/c', `"${line}"`], { encoding: 'utf8', env, windowsHide: true, windowsVerbatimArguments: true, maxBuffer: 1 << 26 })
  return { status: r.status ?? 1, output: `${r.stdout}${r.stderr}` }
}

function listening(port: number): number[] {
  const out = powershell(`Get-NetTCPConnection -LocalPort ${String(port)} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $_.OwningProcess }`)
  return out === '' ? [] : out.split(/\s+/u).map(Number)
}

/** Who owns a walk folder: the walk's process and the host it started; a later walk cleans up after a dead one. */
interface Owners {
  readonly walk: number
  readonly host?: number
  /** Left on purpose with `--keep`; never swept. */
  readonly kept?: boolean
}

const OWNERS = 'walk.json'

function owners(dir: string): Owners | undefined {
  const file = join(dir, OWNERS)
  if (!existsSync(file)) return undefined
  const data = JSON.parse(readFileSync(file, 'utf8')) as { walk?: unknown; host?: unknown; kept?: unknown }
  if (typeof data.walk !== 'number') return undefined
  return { walk: data.walk, ...typeof data.host === 'number' ? { host: data.host } : {}, ...data.kept === true ? { kept: true } : {} }
}

function record(dir: string, owners: Owners): void {
  writeFileSync(join(dir, OWNERS), `${JSON.stringify(owners)}\n`)
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error: unknown) {
    // EPERM: the process exists but belongs to someone else; ESRCH: it is gone.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** A process and all its descendants, by parent process id. */
function tree(root: number): number[] {
  const parents = new Map<number, number[]>()
  for (const row of powershell('Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }').split(/\r?\n/u)) {
    const [pid, parent] = row.trim().split(' ').map(Number)
    if (pid === undefined || parent === undefined || pid === parent) continue
    parents.set(parent, [...parents.get(parent) ?? [], pid])
  }
  const out = [root]
  for (let i = 0; i < out.length; i++) out.push(...parents.get(out[i] ?? -1) ?? [])
  return out
}

/**
 * Make a new home and install the plugin and the scripted model into its `web` profile.
 * @param options - lab root, DSH CLI and the plugin tarball.
 * @returns the home, not yet started.
 */
export function createHome(options: { root: string; cli: string; plugin: string }): WalkHome {
  const stamp = new Date().toISOString().replace(/[-:]/gu, '').replace(/\..*$/u, '').replace('T', '-')
  const dir = resolve(options.root, `walk-${stamp}`)
  const home = join(dir, 'home')
  const own = [process.env.DSH_HOME ?? '', join(homedir(), '.dsh')].filter(Boolean).map(p => resolve(p).toLowerCase())
  if (own.some(p => p === home.toLowerCase() || home.toLowerCase().startsWith(`${p}\\`))) throw new Error(`refusing ${home}: it is a real DSH home`)
  if (existsSync(dir)) throw new Error(`${dir} exists already`)
  const free = PORTS.findIndex((port, i) => i + 1 < PORTS.length && listening(port).length === 0 && listening(PORTS[i + 1] ?? 0).length === 0)
  if (free < 0) throw new Error(`no free pair of ports in ${String(PORTS[0])}-${String(PORTS.at(-1))}`)
  const port = PORTS[free] ?? 0
  const documents = join(dir, 'documents')
  const tmp = join(dir, 'tmp')
  mkdirSync(home, { recursive: true })
  mkdirSync(documents, { recursive: true })
  mkdirSync(tmp, { recursive: true })
  record(dir, { walk: process.pid })
  // The scripted model loads only in a home with this file.
  writeFileSync(join(home, 'walk-home'), 'A throw-away home of `pnpm lab walk`; deleted when the walk ends.\n')
  const env = { ...process.env, DSH_HOME: home, TEMP: tmp, TMP: tmp }
  const packs = join(dir, 'packs')
  mkdirSync(join(packs, 'package'), { recursive: true })
  for (const name of ['package.json', 'index.js', 'scenes.mjs', 'cordis.patch.yml']) cpSync(join(SCRIPT_MODEL, name), join(packs, 'package', name))
  const model = join(packs, 'script-model.tgz')
  const tar = spawnSync('C:\\Windows\\System32\\tar.exe', ['-czf', model, '-C', packs, 'package'], { encoding: 'utf8' })
  if (tar.status !== 0) throw new Error(`tar failed: ${tar.stderr}`)
  const plugin = join(packs, 'citeciter.tgz')
  cpSync(resolve(options.plugin), plugin)
  for (const file of [model, plugin]) {
    const r = cmd(`"${options.cli}" plugin --profile web add file:${file.replaceAll('\\', '/')}`, env)
    if (r.status !== 0) throw new Error(`dsh plugin add ${file} failed:\n${r.output.slice(-1500)}`)
  }
  const patch = join(home, 'profiles', 'web', 'cordis.patch.yml')
  const kept = existsSync(patch) ? readFileSync(patch, 'utf8').replace(/^\[\]\s*$/mu, '').trimEnd() : ''
  const rows = [
    // No lab agent may see or control the desktop.
    '- id: ui-cua', '  name: "@deepseek-ai/dsh-cua"', '  disabled: true',
    '- id: cua-runtime', '  name: "@deepseek-ai/dsh-cua/runtime-group"', '  disabled: true',
    '- id: agent-default-model', '  name: "@deepseek-ai/dsh-agent-default-model"', '  config:', '    provider: scripted', '    model: script',
    // The preview notice was read; a later DSH with a newer notice shows it, and the walk closes it.
    '- id: ui-settings-general', '  name: "@deepseek-ai/dsh-client-ui-settings-general"', '  config:', '    welcomeNoticeVersion: 2026-09-28.1',
    '- id: workspace-controller', '  name: "@deepseek-ai/dsh-api-workspace-controller"', '  config:', `    documentsDirectory: '${documents}'`,
    '',
  ].join('\n')
  writeFileSync(patch, kept === '' ? rows : `${kept}\n${rows}`)
  return { dir, home, tmp, cli: options.cli, port, proxyPort: PORTS[free + 1] ?? 0, documents, log: join(dir, 'web.log') }
}

/**
 * The page address with its token, from the host's log.
 * @param home - the walk home.
 * @returns the address, or undefined before the host printed it.
 */
export function pageUrl(home: WalkHome): string | undefined {
  if (!existsSync(home.log)) return undefined
  return /dsh web: (\S+)/u.exec(readFileSync(home.log, 'utf8'))?.[1]
}

/**
 * Start the host and wait for its address. It runs in a hidden console, because DSH 0.4's CLI prints nothing when it
 * runs detached without one.
 * @param home - the walk home.
 * @returns the page address.
 */
export async function startHost(home: WalkHome): Promise<string> {
  if (listening(home.port).length > 0) throw new Error(`port ${String(home.port)} is taken`)
  writeFileSync(home.log, '')
  const line = `set DSH_HOME=${home.home}&& set TEMP=${home.tmp}&& set TMP=${home.tmp}&& "${home.cli}" web --no-open --port ${String(home.port)} > "${home.log}" 2>&1`
  const host = Number(powershell(`(Start-Process cmd.exe -PassThru -WindowStyle Hidden -ArgumentList '/d','/s','/c','"${line.replaceAll("'", "''")}"').Id`))
  record(home.dir, { walk: process.pid, host })
  const deadline = Date.now() + 120_000
  while (Date.now() < deadline) {
    const url = pageUrl(home)
    if (url !== undefined) return url
    await sleep(300)
  }
  throw new Error(`the host printed no address in 120 s; see ${home.log}`)
}

/**
 * Stop the process tree that {@link startHost} started for this home, when the root's command line still names the
 * home (else the host is gone and its id was reused), and wait until every process of the tree has exited.
 * @param home - the walk home.
 */
export async function stopHost(home: Pick<WalkHome, 'dir' | 'home'>): Promise<void> {
  const found = owners(home.dir)
  const host = found?.host
  if (found === undefined || host === undefined) return
  if (powershell(`(Get-CimInstance Win32_Process -Filter "ProcessId=${String(host)}").CommandLine`).includes(home.home)) {
    const pids = tree(host)
    spawnSync('taskkill.exe', ['/PID', String(host), '/T', '/F'], { windowsHide: true })
    const deadline = Date.now() + 30_000
    while (pids.some(alive)) {
      if (Date.now() > deadline) throw new Error(`processes ${pids.filter(alive).join(', ')} of the host still run after stopping`)
      await sleep(300)
    }
  }
  record(home.dir, { walk: found.walk })
}

/**
 * Record that a walk leaves its home on purpose, so later walks do not sweep it.
 * @param home - the walk home, still running.
 */
export function keepHome(home: WalkHome): void {
  record(home.dir, { ...owners(home.dir) ?? { walk: process.pid }, kept: true })
}

/**
 * Stop the host and delete the folder of every walk below `root` whose walk process is gone, as when a terminal was
 * closed or the walk was killed. Only folders named like a walk's and holding its owner record are touched.
 * @param root - the lab root.
 * @returns the folders deleted.
 */
export async function sweep(root: string): Promise<string[]> {
  if (!existsSync(root)) return []
  const swept: string[] = []
  for (const name of readdirSync(root)) {
    if (!/^walk-\d{8}-\d{6}$/u.test(name)) continue
    const dir = join(root, name)
    const found = owners(dir)
    if (found === undefined || found.kept === true || alive(found.walk)) continue
    await stopHost({ dir, home: join(dir, 'home') })
    await deleteHome({ dir })
    swept.push(dir)
  }
  return swept
}

/**
 * Delete the home's folder; files a dying process still holds get a few more tries.
 * @param home - the walk home, stopped.
 */
export async function deleteHome(home: Pick<WalkHome, 'dir'>): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      rmSync(home.dir, { recursive: true, force: true })
      return
    } catch (error: unknown) {
      if (i >= 10) throw error
      await sleep(1000)
    }
  }
}
