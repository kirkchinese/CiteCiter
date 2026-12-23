/** Extra checks for the two code-reading modes; the Host still owns authorization and executes the tools. */
import { realpath } from 'node:fs/promises'
import { resolve, win32 } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { CodeMaterial } from '../../shared/code.ts'
import { ambiguous, rootForms } from '../profile/vault.ts'
import { sensitive } from '../sensitive.ts'
import { privatePath } from '../workspace/git.ts'
import { within } from '../workspace/snapshot.ts'
import { pathKey } from './material.ts'

const denied = 'This file is protected. Omit it from the explanation.'
const privateKey = /-----BEGIN [^\n]*PRIVATE KEY/iu
const redaction = '[protected line]'
const key = (root: string, path: string) => pathKey(resolve(root, path).replaceAll('\\', '/'))

/** DSH renders content and presentation meta from the returned structured value, not the earlier display text. */
export function protectCodeReads(ctx: Context, topicId: string, root: string, material?: CodeMaterial, workspace = root, privateRoots: string[] = []): void {
  const outside = `Only files inside this workspace can be read here: ${workspace}`
  const base = key(root, workspace), privateDirs = privateRoots.flatMap(rootForms).map(dir => key(root, dir))
  const changed = new Set(material?.files.filter(file => file.status !== 'unchanged').map(file => key(root, file.path)))
  const protectedFiles = new Set(material?.files.filter(file => file.omitted === 'protected').map(file => key(root, file.path)))
  const allowed = (path: string) => within(base, path) || changed.has(path)
  const hidden = (path: string) => privatePath(path) || protectedFiles.has(path) || privateDirs.some(dir => within(dir, path))
  const canonical = (path: string) => realpath(path).then(p => key(root, p), (error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return path
    throw new Error(denied)
  })
  ctx.on('tools/execute', async (exec, next) => {
    const { name, agent, signal } = exec
    if (agent?.session.id !== topicId || !['read', 'read_image', 'grep', 'glob'].includes(name)) return next()
    const input = exec.arguments as { file_path?: string; path?: string; pattern?: string }
    const cwd = ctx.get('workingDirectory')?.get(agent.session) ?? root
    const path = input.file_path ?? input.path ?? '.', target = key(cwd, path)
    if (exec.host || ambiguous(path) || hidden(target)) throw new Error(denied)
    if (!allowed(target) || (name === 'glob' && input.pattern && (win32.isAbsolute(input.pattern) || input.pattern.split(/[\\/]/u).includes('..')))) throw new Error(outside)
    // Links are valid project dependencies, but never a route into the Host's private files.
    const actual = await canonical(target)
    if (hidden(actual)) throw new Error(denied)
    const result = await next()
    if (result.isError) return result
    if (name === 'glob' || name === 'grep') {
      const value = result.value as { root: string; paths: string[]; matches: { path: string; line: string; lineNumber: number }[]; incomplete?: string }
      const files = [...new Set(name === 'glob' ? value.paths : value.matches.map(match => match.path))]
      const visible = new Set<string>()
      for (let i = 0; i < files.length; i += 32) {
        signal?.throwIfAborted()
        await Promise.all(files.slice(i, i + 32).map(async file => {
          const full = key(cwd, file)
          if (!ambiguous(file) && allowed(full) && !hidden(full) && !hidden(await canonical(full))) visible.add(file)
        }))
      }
      if (name === 'glob') return { ...result, value: { ...value, paths: value.paths.filter(path => visible.has(path)) } }
      const matches = value.matches.filter(match => visible.has(match.path)).map(match => sensitive(match.line, match.path) ? { ...match, line: redaction } : match)
      return { ...result, value: { ...value, matches } }
    }
    const value = result.value as { path: string; lines: { number: number; text: string }[]; offset: number; totalLines: number }
    if (!value.path || ambiguous(value.path)) throw new Error(denied)
    const returned = key(cwd, value.path)
    if (hidden(returned)) throw new Error(denied)
    if (returned !== actual && !allowed(returned)) throw new Error(outside)
    if (name === 'read_image') return result // Not offered in code modes; never reinterpret a binary as text.
    if (value.lines.some(line => privateKey.test(line.text))) throw new Error(denied)
    // A window can start in the middle of a PEM block. Check the authorized target, not the model's path.
    if (value.offset !== 1 || value.lines.length < value.totalLines) {
      const fs = ctx.get('fs')
      if (!fs) throw new Error(denied)
      const target = await fs.resolve(value.path, { cwd: root, signal })
      let tail = ''
      for await (const chunk of await fs.streamText(target, signal)) {
        if (privateKey.test(tail + chunk)) throw new Error(denied)
        tail = chunk.slice(-128)
      }
    }
    const lines = value.lines.map(line => sensitive(line.text, value.path) ? { ...line, text: redaction } : line)
    return { ...result, value: { ...value, lines } }
  })
}
