/** Child process helpers for Windows commands (`.cmd` files need a shell since Node 24). */
import { spawnSync } from 'node:child_process'
import { labHome } from './env.ts'

/** Result of a finished command. */
export interface CommandResult {
  readonly status: number
  readonly output: string
}

/**
 * Run a command line through the shell and capture its output.
 * @param command - the complete command line, quoted by the caller.
 * @param options - working directory and whether DSH commands target the lab home.
 * @returns exit status and combined output.
 */
export function run(command: string, options: { cwd?: string; labHome?: boolean } = {}): CommandResult {
  const env = options.labHome === true ? { ...process.env, DSH_HOME: labHome } : process.env
  const result = spawnSync(command, { cwd: options.cwd, env, shell: true, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })
  if (result.error !== undefined) throw result.error
  return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}` }
}

/**
 * Run a PowerShell script and return its standard output.
 * @param script - script text.
 * @returns trimmed output.
 */
export function powershell(script: string): string {
  // An encoded command keeps quotes and regular expressions in the script away from command-line parsing.
  // Only terminating errors fail the call; an empty query result such as a free port is not an error.
  const wrapped = `$ProgressPreference = 'SilentlyContinue'\ntry {\n${script}\n} catch { [Console]::Error.WriteLine($_); exit 1 }\nexit 0`
  const encoded = Buffer.from(wrapped, 'utf16le').toString('base64')
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { encoding: 'utf8', windowsHide: true })
  if (result.error !== undefined) throw result.error
  if (result.status !== 0) throw new Error(`powershell failed: ${result.stderr}`)
  return result.stdout.trim()
}

/**
 * Quote a Windows path for a shell command line.
 * @param path - path without double quotes.
 * @returns the quoted path.
 */
export function quote(path: string): string {
  if (path.includes('"')) throw new Error(`cannot quote ${path}`)
  return `"${path}"`
}
