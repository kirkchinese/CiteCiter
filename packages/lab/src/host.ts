/**
 * Lab host control. A lab host is the DSH Web host started with `dsh web --no-open --port 56420` against the lab
 * home; nothing else is ever stopped. One host per DSH home: `start` refuses while a lab host runs or the port is taken.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { assertIsolatedHome, dshCli, LAB_PORT, labDir, labHome, labLog } from './env.ts'
import { powershell, quote } from './run.ts'

/** One running lab host process. */
export interface LabProcess {
  readonly pid: number
  readonly name: string
}

/**
 * The host processes serving the lab port. Only a DSH CLI `web --no-open --port 56420` command line matches; tool
 * runners whose command lines merely mention the port do not.
 * @returns the matching processes.
 */
export function labProcesses(): LabProcess[] {
  const script = [
    `$pattern = 'cli\\.js"?\\s+web\\s+--no-open\\s+--port\\s+${String(LAB_PORT)}(\\s|$)'`,
    'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match $pattern -and $_.Name -ne \'cmd.exe\' -and $_.Name -ne \'powershell.exe\' -and $_.Name -ne \'pwsh.exe\' } |',
    '  ForEach-Object { "$($_.ProcessId)`t$($_.Name)" }',
  ].join('\n')
  const output = powershell(script)
  if (output === '') return []
  return output.split(/\r?\n/u).map((line) => {
    const [pid, name] = line.split('\t')
    return { pid: Number(pid), name: name ?? '' }
  })
}

/**
 * Whether anything listens on the lab port.
 * @returns the listening process ids.
 */
export function portOwners(): number[] {
  const output = powershell(`Get-NetTCPConnection -LocalPort ${String(LAB_PORT)} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $_.OwningProcess }`)
  return output === '' ? [] : output.split(/\r?\n/u).map(Number)
}

/**
 * Page URL of the running lab host, read from its log. The token changes on every start.
 * @returns the URL, or `undefined` while the host has not printed it.
 */
export async function labUrl(): Promise<string | undefined> {
  if (!existsSync(labLog)) return undefined
  return /dsh web: (\S+)/u.exec(await readFile(labLog, 'utf8'))?.[1]
}

/**
 * Start the lab host in the background and wait for its URL.
 * @param timeoutMs - how long to wait for the host.
 * @returns the page URL.
 */
export async function startLab(timeoutMs = 120_000): Promise<string> {
  assertIsolatedHome()
  if (labProcesses().length > 0) throw new Error('a lab host is already running; stop it first')
  if (portOwners().length > 0) throw new Error(`port ${String(LAB_PORT)} is in use by another process`)
  await mkdir(labDir, { recursive: true })
  await writeFile(labLog, '')
  const command = `"${quote(dshCli)} web --no-open --port ${String(LAB_PORT)} > ${quote(labLog)} 2>&1"`
  const child = spawn('cmd.exe', ['/d', '/s', '/c', command], {
    env: { ...process.env, DSH_HOME: labHome },
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    windowsVerbatimArguments: true,
  })
  child.unref()
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const url = await labUrl()
    if (url !== undefined) return url
    await sleep(500)
  }
  throw new Error(`the lab host printed no URL within ${String(timeoutMs)} ms; see ${labLog}`)
}

/**
 * Stop every lab host process and wait until the port is free.
 * @returns the stopped process ids.
 */
export async function stopLab(): Promise<number[]> {
  const processes = labProcesses()
  for (const { pid } of processes) powershell(`& taskkill.exe /PID ${String(pid)} /T /F | Out-Null`)
  const deadline = Date.now() + 30_000
  while (portOwners().length > 0) {
    if (Date.now() > deadline) throw new Error(`port ${String(LAB_PORT)} is still in use after stopping the lab host`)
    await sleep(500)
  }
  return processes.map(process => process.pid)
}
