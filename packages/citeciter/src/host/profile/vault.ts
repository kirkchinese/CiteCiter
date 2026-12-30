/** Vault discovery is explicit and owner-only. The model reads notes through the ordinary DSH file tools. */
import { lstatSync, realpathSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export function obsidianFile(platform = process.platform, home = homedir(), env = process.env): string {
  const directory = platform === 'win32' ? env.APPDATA ?? join(home, 'AppData', 'Roaming')
    : platform === 'darwin' ? join(home, 'Library', 'Application Support') : env.XDG_CONFIG_HOME ?? join(home, '.config')
  return join(directory, 'obsidian', 'obsidian.json')
}

export function vaultPath(value: string): string {
  const path = value.trim()
  return isAbsolute(path) && path.length <= 1024 && !/[\u0000-\u001f]/u.test(path) ? resolve(path) : ''
}

/** Return paths only; neither vault contents nor Obsidian's other preferences leave the host. */
export async function vaultChoices(file = obsidianFile()): Promise<string[]> {
  try {
    const info = await stat(file)
    if (!info.isFile() || info.size > 1024 * 1024) return []
    const config = JSON.parse(await readFile(file, 'utf8')) as { vaults?: Record<string, unknown> }
    const paths = new Set<string>()
    for (const item of Object.values(config.vaults ?? {})) {
      if (item && typeof item === 'object' && 'path' in item && typeof item.path === 'string') {
        const path = vaultPath(item.path)
        if (path) paths.add(path)
      }
    }
    return [...paths]
  } catch (_missingOrMalformedRegistry) { return [] }
}

export function vaultPrompt(folder: string): string {
  const path = vaultPath(folder)
  if (!path) return ''
  return `The user's own notes are Markdown files in the Obsidian vault ${JSON.stringify(path)}. Search them (grep, glob, read) when the question is about a subject they may have studied or written down, not when it is about this code, a file or the conversation. Cite a note as [title](obsidian://open?path=URL-encoded-absolute-path). Change notes only when asked.`
}

/** Neither a drive root nor the Host's own data (including sibling Topic files) is a notes source. */
export async function validateVault(folder: string, profileDir: string, home = resolveDshHome()): Promise<void> {
  const path = vaultPath(folder)
  if (!path || ambiguous(folder) || folder.split(/[\\/]/u).includes('..') || !(await stat(path)).isDirectory()) throw new Error('Choose an existing vault folder')
  const vault = canonical(path)
  if (dirname(vault) === vault) throw new Error('A drive root cannot be a vault')
  for (const data of [dirname(profileDir), home]) {
    const real = canonical(data)
    if (contains(vault, real) || contains(real, vault)) throw new Error('Choose a folder separate from Harness and Citer data')
  }
}

function canonical(target: string): string {
  let parent = target
  const suffix: string[] = []
  for (;;) {
    const entry = lstatSync(parent, { throwIfNoEntry: false })
    if (entry) {
      if (entry.isFile() && entry.nlink !== 1) throw new Error('Ambiguous hard link')
      return join(realpathSync.native(parent), ...suffix.reverse())
    }
    if (dirname(parent) === parent) throw new Error('Unknown filesystem root')
    suffix.push(basename(parent))
    parent = dirname(parent)
  }
}

function contains(root: string, file: string): boolean {
  const offset = relative(root, file)
  return !isAbsolute(offset) && offset !== '..' && !offset.startsWith(`..${sep}`)
}

/** A protected folder by its configured path and its real place: it may have been moved behind a link. */
export function rootForms(root: string): string[] {
  const path = resolve(root)
  return [path, canonical(path)]
}

/** Reject special Windows namespaces, ADS, short names and ambiguous trailing characters before any I/O. */
export function ambiguous(path: string): boolean {
  if (!path || /[\u0000-\u001f]/u.test(path)) return true
  if (process.platform !== 'win32') return false
  const relativePart = path.replace(/^[a-z]:[\\/]/iu, '')
  return /^[\\/]/u.test(path) || relativePart.includes(':') || relativePart.split(/[\\/]/u).some(part =>
    part !== '.' && part !== '..' && (/[. ]$/u.test(part) || /~\d+(?:\.|$)/u.test(part)))
}
