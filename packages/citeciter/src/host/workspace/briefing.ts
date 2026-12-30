/**
 * Where the user came from, told to the model with the first message of a Topic: the folders the source conversation
 * worked in with their branches, and the files it changed last by absolute path. Two repositories often hold a file of
 * the same name, and a model that has to guess explains the wrong one.
 */
import { access, readFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { projectFolders } from '../code/material.ts'
import type { SourceLog } from '../evidence.ts'
import { within } from './snapshot.ts'

/** Newest events of the source looked at, in pages, yielding between them. */
const WINDOW = 4000
const PAGE = 250
const WRITES = new Set(['write', 'edit', 'multi_edit', 'apply_patch'])
const PATHS = ['file_path', 'path', 'workdir'] as const

/** `calls`: seq range of the edit calls of the turn that changed files last, from the message that made the first one. */
interface Facts { turns: number; touched: string[]; changed: string[]; changedTurn: number | undefined; calls: [number, number] | undefined }

/** Paths a tool call names, relative ones from the working folder. */
function pathsOf(name: string, json: string, cwd: string): string[] {
  let args: Record<string, unknown>
  try { args = JSON.parse(json) as Record<string, unknown> } catch (_partialArguments) { return [] }
  const found = PATHS.flatMap(key => typeof args[key] === 'string' ? [args[key]] : [])
  if (name === 'apply_patch' && typeof args.input === 'string') {
    for (const match of args.input.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gmu)) found.push(match[1]!.trim())
  }
  return found.filter(path => path && path.length <= 4096).map(path => resolve(cwd, path))
}

async function factsOf(log: SourceLog, cwd: string, signal: AbortSignal): Promise<Facts> {
  const touched = new Set<string>(), changed = new Set<string>(), failed = new Set<string>(), edits = new Set<string>()
  let turns = 0, changedTurn: number | undefined, calls: [number, number] | undefined
  const visit = (event: SessionEvent) => {
    if (event.type === 'turn/start') turns = Math.max(turns, event.data.turn)
    else if (event.type === 'tool/result') { if (event.data.message.isError) failed.add(event.data.message.toolCallId) }
    else if (event.type === 'assistant/message') {
      // A read shows the arguments with the message that carries the calls, which stands before their own events.
      if (calls && event.data.message.content.some(block => block.type === 'tool-call' && edits.has(block.id))) calls = [Math.min(calls[0], event.seq), calls[1]]
    }
    else if (event.type === 'tool/call' && !failed.has(event.data.callId)) {
      const paths = pathsOf(event.data.name, event.data.arguments, cwd)
      for (const path of paths) if (touched.size < 400) touched.add(path)
      if (!paths.length || !WRITES.has(event.data.name)) return
      changedTurn ??= event.data.turn
      if (event.data.turn !== changedTurn) return
      for (const path of paths) changed.add(path)
      edits.add(event.data.callId)
      calls = [Math.min(calls?.[0] ?? event.seq, event.seq), Math.max(calls?.[1] ?? event.seq, event.seq)]
    }
  }
  const start = Math.max(0, log.length - WINDOW)
  for (let to = log.length; to > start; to -= PAGE) {
    signal.throwIfAborted()
    const events = await log.read(Math.max(start, to - PAGE), to)
    for (let i = events.length - 1; i >= 0; i--) visit(events[i]!)
    await setImmediate()
  }
  return { turns, touched: [...touched], changed: [...changed], changedTurn, calls }
}

/** `git, branch main` of a folder that is a repository or lies in one; empty elsewhere. */
async function branchOf(folder: string): Promise<string> {
  for (let dir = folder; ; dir = dirname(dir)) {
    try {
      const mark = join(dir, '.git')
      const link = /^gitdir:\s*(.+)$/mu.exec(await readFile(mark, 'utf8').catch((_folder: unknown) => ''))?.[1]
      const head = (await readFile(join(link ? resolve(dir, link.trim()) : mark, 'HEAD'), 'utf8')).trim()
      return `git, ${head.startsWith('ref: refs/heads/') ? `branch ${head.slice(16)}` : `at ${head.slice(0, 12)}`}`
    } catch (_noRepositoryHere) { /* Look in the parent. */ }
    if (dirname(dir) === dir) return ''
  }
}

const slash = (path: string) => path.replaceAll('\\', '/')

/**
 * The briefing of a new Topic.
 * @param source - log, title and working folder of the source conversation.
 * @returns at most about 2 KB of model-facing text.
 */
export async function briefing(source: { readonly log: SourceLog; readonly title: string | undefined; readonly cwd: string }, signal: AbortSignal): Promise<string> {
  const { log, title, cwd } = source
  const { turns, touched, changed, changedTurn, calls } = await factsOf(log, cwd, signal)
  const others = (await projectFolders(cwd, touched.filter(path => !within(cwd, path)).map(slash))).slice(0, 6)
  const place = async (folder: string) => { const branch = await branchOf(folder); return `${folder}${branch && ` (${branch})`}` }
  const lines = [`Source conversation${title?.trim() ? ` ${JSON.stringify(title.trim().slice(0, 200))}` : ''}: ${turns} turn${turns === 1 ? '' : 's'}, seq 0–${Math.max(0, log.length - 1)}. It works in ${await place(cwd)}.`]
  if (others.length) lines.push(`It also worked in: ${(await Promise.all(others.map(place))).join('; ')}.`)
  if (changed.length) {
    const more = changed.length - 20
    // Twenty, because each is looked for in the other folders on disk; the edit calls name the rest.
    const rest = more > 0 && calls ? ` and ${more} more, named in its edit calls: read_source_session({"fromSeq":${calls[0]},"throughSeq":${calls[1]},"detail":"full"})` : ''
    lines.push(`Files it changed last, in turn ${changedTurn}: ${changed.slice(0, 20).join(', ')}${rest}. Changes made by commands are not listed.`)
    const twins: string[] = []
    for (const path of changed.slice(0, 20)) {
      for (const folder of [cwd, ...others]) {
        const own = [cwd, ...others].find(root => within(root, path))
        const twin = join(folder, own ? relative(own, path) : basename(path))
        if (twin === path || (own && within(own, folder)) || !isAbsolute(twin)) continue
        if (await access(twin).then(() => true, () => false)) twins.push(twin)
      }
    }
    if (twins.length) lines.push(`Files of the same name lie elsewhere and are not meant: ${twins.slice(0, 5).join(', ')}. Use full paths.`)
  }
  return lines.join('\n')
}
