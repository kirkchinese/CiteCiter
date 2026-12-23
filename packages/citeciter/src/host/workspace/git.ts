/** Read-only Git plumbing. No shell, private staging, clean filters, index refresh or lazy object fetch. */
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import type { SubprocessRuntime } from '@deepseek-ai/dsh-subprocess'

export const FILE_BYTES = 2 * 1024 * 1024
const OUTPUT = 8 * 1024 * 1024
export const OID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u

export class CheckFailure extends Error {}
export class LostBaseline extends CheckFailure {}

/** Only Git's own credential-scrubbed subprocess service receives these overrides. */
function environment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const name of Object.keys(process.env)) if (/^GIT_/iu.test(name)) env[name] = undefined
  return { ...env, GIT_CONFIG_COUNT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0',
    GIT_LITERAL_PATHSPECS: '1', GIT_NO_REPLACE_OBJECTS: '1', LC_ALL: 'C' }
}

/** Log and model paths are repository-relative, not pathspecs, filesystem aliases or revision expressions. */
export function validPath(path: string): boolean {
  return path.length > 0 && path.length <= 4096 && !/[\u0000-\u001f\u007f\ufffd\\:]/u.test(path)
    && path.split('/').every(segment => segment !== '' && segment !== '.' && segment !== '..' && segment.toLowerCase() !== '.git')
}

export function privatePath(path: string): boolean {
  return path.split('/').some(part => /^(?:\.env.*|.*\.(?:pem|key|pfx|p12)|id_.*|\.npmrc|\.netrc|\.ssh|\.gnupg|\.aws|credentials(?:\.json)?)$/iu.test(part))
}

export interface Status { head: string; dirty: Map<string, string> }

/** Porcelain v2 with --no-renames: moves are a deletion and an addition, so no destination can inherit a secret. */
export function parseStatus(text: string): Status {
  const dirty = new Map<string, string>()
  let head: string | undefined
  for (const row of text.split('\0')) {
    if (row.startsWith('# branch.oid ')) head = row.slice(13)
    else if (row.startsWith('? ')) dirty.set(row.slice(2), '?')
    else if (row.startsWith('1 ') || row.startsWith('u ')) {
      const fields = row.split(' ')
      const path = fields.slice(row[0] === '1' ? 8 : 10).join(' ')
      dirty.set(path, `${fields[2]}:${fields[5]}:${fields[7]}`)
    } else if (row && !row.startsWith('# ')) throw new CheckFailure('Unrecognized Git status; workspace not compared.')
  }
  if (!head || (!OID.test(head) && head !== '(initial)')) throw new CheckFailure('Cannot identify the repository HEAD.')
  return { head: head === '(initial)' ? '' : head, dirty }
}

export class Git {
  readonly #runtime: Pick<SubprocessRuntime, 'resolveExecutable' | 'spawn'>
  #executable?: string

  constructor(runtime: Pick<SubprocessRuntime, 'resolveExecutable' | 'spawn'>) { this.#runtime = runtime }

  async #run(cwd: string, args: string[], signal: AbortSignal, stdin?: string, allowed = [0]): Promise<Buffer> {
    signal.throwIfAborted()
    if (!this.#executable) {
      try { this.#executable = await this.#runtime.resolveExecutable('git', undefined, signal) }
      catch (_noGit) { throw new CheckFailure('Git is unavailable; only live conversation changes can be reported.') }
    }
    const child = this.#runtime.spawn({
      argv: [this.#executable, '--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.splitIndex=false',
        '-c', 'core.untrackedCache=false', '-c', 'maintenance.auto=false', '-c', 'submodule.recurse=false', ...args],
      cwd, env: environment(), signal, graceMs: 100,
      stdio: { stdin: stdin ? { data: stdin } : 'ignore', stdout: 'pipe', stderr: { maxBytes: 2048 } },
    })
    const chunks: Buffer[] = []
    let size = 0
    const read = async () => {
      for await (const chunk of child.stdout!) {
        size += chunk.length
        if (size <= OUTPUT) chunks.push(chunk)
      }
    }
    const [outcome] = await Promise.all([child.done, read()])
    signal.throwIfAborted()
    if (size > OUTPUT) throw new CheckFailure('Workspace change listing exceeds the safety limit.')
    if (!allowed.includes(outcome.exitCode ?? -1)) {
      if (args[0] === 'diff-tree') throw new LostBaseline('Previous Git baseline unavailable; started a new baseline.')
      if (/not a git repository/iu.test(child.collected.stderr?.readFrom(0).text ?? '')) throw new CheckFailure('This folder is not a Git repository; only live conversation changes can be reported.')
      throw new CheckFailure('Git could not check this workspace.')
    }
    return Buffer.concat(chunks)
  }

  async status(cwd: string, signal: AbortSignal): Promise<Status & { root: string }> {
    if (process.platform === 'darwin' && !this.#executable) {
      // The developer-tools stub may otherwise open an installation dialog on a headless Host.
      const probe = this.#runtime.spawn({ argv: ['/usr/bin/xcode-select', '-p'], cwd: homedir(), signal, graceMs: 100,
        stdio: { stdin: 'ignore', stdout: { maxBytes: 512 }, stderr: { maxBytes: 512 } } })
      if ((await probe.done).exitCode !== 0) throw new CheckFailure('Git developer tools unavailable.')
    }
    const [top, names] = await Promise.all([
      this.#run(cwd, ['rev-parse', '--show-toplevel'], signal),
      this.#run(cwd, ['config', '--null', '--name-only', '--get-regexp', '^filter\\..*\\.(clean|process|required)$'], signal, undefined, [0, 1]),
    ])
    const root = resolve(cwd, top.toString().replace(/\r?\n$/u, ''))
    const filters = new Set(names.toString().split('\0').filter(Boolean).map(name => name.slice(0, name.lastIndexOf('.'))))
    const disable = [...filters].flatMap(key => ['-c', `${key}.clean=`, '-c', `${key}.process=`, '-c', `${key}.required=false`])
    const result = await this.#run(root, [...disable, 'status', '--porcelain=v2', '-z', '--branch', '--no-ahead-behind', '--no-renames', '--untracked-files=all', '--ignore-submodules=dirty'], signal)
    return { ...parseStatus(result.toString()), root }
  }

  /** A lost commit or garbage-collected baseline must not stop a user submission. */
  async committed(root: string, before: string, after: string, signal: AbortSignal): Promise<string[]> {
    if (before === after) return []
    if (!after) throw new LostBaseline('The repository no longer has a commit; started a new baseline.')
    const args = before ? ['diff-tree', '--no-commit-id', '--no-renames', '--name-only', '-r', '-z', before, after, '--'] : ['ls-tree', '--name-only', '-r', '-z', after]
    return (await this.#run(root, args, signal)).toString().split('\0').filter(Boolean)
  }

  /** Resolve sizes before reading any blob. Raw bytes are bounded even when a repository has binary data. */
  async versions(root: string, keys: string[], signal: AbortSignal): Promise<Map<string, Buffer | null>> {
    const versions = new Map<string, Buffer | null>()
    if (!keys.length) return versions
    const rows = (await this.#run(root, ['cat-file', '--batch-check'], signal, `${keys.join('\n')}\n`)).toString().split('\n')
    const blobs = new Map<string, string[]>()
    let budget = OUTPUT - 128 * 1024
    for (const [index, key] of keys.entries()) {
      const row = rows[index] ?? ''
      if (row.endsWith(' missing')) { versions.set(key, null); continue }
      const [oid, type, rawSize] = row.split(' ')
      const size = Number(rawSize)
      if (!oid || !OID.test(oid) || type !== 'blob' || !Number.isSafeInteger(size) || size > FILE_BYTES || size > budget) continue
      if (!blobs.has(oid)) { blobs.set(oid, []); budget -= size }
      blobs.get(oid)!.push(key)
    }
    if (!blobs.size) return versions
    const data = await this.#run(root, ['cat-file', '--batch'], signal, `${[...blobs.keys()].join('\n')}\n`)
    let offset = 0
    for (const [oid, paths] of blobs) {
      const line = data.indexOf(10, offset)
      const [actual, kind, rawSize] = data.toString('ascii', offset, line).split(' ')
      const size = Number(rawSize)
      if (actual !== oid || kind !== 'blob' || !Number.isSafeInteger(size) || line < offset || line + size >= data.length) throw new LostBaseline('Git blob unavailable; started a new baseline.')
      const bytes = data.subarray(line + 1, line + size + 1)
      for (const path of paths) versions.set(path, bytes)
      offset = line + size + 2
    }
    return versions
  }
}
