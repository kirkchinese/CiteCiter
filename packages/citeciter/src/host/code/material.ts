/** Freeze only the selected comparison. No model text, storage paths or client-supplied hunks are trusted. */
import { randomUUID } from 'node:crypto'
import { lstat, open, realpath } from 'node:fs/promises'
import { basename, extname, isAbsolute, relative, resolve, sep } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import type { WorkspaceChanges, WorkspaceDiffHunk, WorkspaceFileDiff } from '@deepseek-ai/dsh-workspace-changes'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { ChangedFile, CodeChanges, CodeFile, CodeFileBody, CodeMaterial, CodeOmission, CodeOrigin } from '../../shared/code.ts'
import { sensitive } from '../sensitive.ts'
import { FILE_BYTES, privatePath, validPath } from '../workspace/git.ts'
import { normalized, within } from '../workspace/snapshot.ts'

export const DISK_LIMIT = 8 * 1024 * 1024
export const FULL_LINES = 5000
export type Row = CodeFileBody['rows'][number]
export type TextDiff = Extract<WorkspaceFileDiff, { kind: 'text' }>
export interface ChangeSet {
  root: string
  origin: CodeOrigin
  files: (ChangedFile & { from?: string })[]
  total: number
  added: number
  deleted: number
  diff(index: number, signal: AbortSignal): Promise<WorkspaceFileDiff | undefined>
}
export interface Frozen { material: CodeMaterial; bodies: Map<string, CodeFileBody> }
export type Highlight = ((lang: string, rows: Row[], signal: AbortSignal) => Promise<void>) & { close?(): Promise<void> }

/** Preserve display spelling while comparing aliases of the same file on case-insensitive volumes. */
export function pathKey(path: string): string {
  if (process.platform === 'win32') return path.toLowerCase().replace(/[ .]+(?=\/|$)/gu, '')
  return process.platform === 'darwin' ? path.normalize('NFC').toLowerCase() : path
}

const langs: Record<string, string> = {
  ts: 'typescript', cts: 'typescript', mts: 'typescript', tsx: 'tsx', js: 'javascript', cjs: 'javascript', mjs: 'javascript', jsx: 'jsx',
  json: 'json', py: 'python', java: 'java', c: 'c', h: 'c', cc: 'cpp', cpp: 'cpp', hpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust',
  kt: 'kotlin', swift: 'swift', php: 'php', rb: 'ruby', sh: 'shellscript', bash: 'shellscript', ps1: 'powershell', sql: 'sql', html: 'html',
  css: 'css', scss: 'scss', vue: 'vue', svelte: 'svelte', yaml: 'yaml', yml: 'yaml', toml: 'toml', xml: 'xml', md: 'markdown', lua: 'lua',
  dart: 'dart', r: 'r', m: 'matlab', tex: 'latex',
}

export function language(path: string): string {
  const ext = extname(path).slice(1).toLowerCase()
  return /^dockerfile(?:\.|$)/iu.test(basename(path)) ? 'dockerfile' : Object.hasOwn(langs, ext) ? langs[ext]! : 'text'
}

export function generated(path: string, lines: number): boolean {
  return lines > 2000 || /(?:\.min\.[^/]+|\.map|\.lock|(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.ya?ml|bun\.lockb|composer\.lock))$/iu.test(path)
}

/** An authorized local file is regular, single-link, below the real cwd and at the same relative location. */
export async function localText(root: string, path: string, signal: AbortSignal, max = FILE_BYTES): Promise<{ text?: string; omitted?: CodeOmission; sensitiveBody?: true }> {
  if (!validPath(path) || privatePath(path) || !isAbsolute(root)) return { omitted: 'protected' }
  signal.throwIfAborted()
  try {
    const base = await realpath(root), full = resolve(base, path)
    if (!within(base, full) || relative(full, await realpath(full)) !== '') return { omitted: 'protected' }
    const info = await lstat(full)
    if (!info.isFile() || info.nlink !== 1) return { omitted: 'protected' }
    if (info.size > max) return { omitted: 'oversized' }
    const handle = await open(full, 'r')
    try {
      const current = await handle.stat()
      if (current.ino !== info.ino || current.dev !== info.dev || current.size !== info.size || current.nlink !== 1 || !current.isFile()) return { omitted: 'protected' }
      const buffer = Buffer.alloc(info.size)
      if ((await handle.read(buffer, 0, info.size, 0)).bytesRead !== info.size) return { omitted: 'unavailable' }
      const text = normalized(buffer)
      if (text === undefined) return { omitted: 'binary' }
      return sensitive(text, path) ? { omitted: 'protected', sensitiveBody: true } : { text }
    } finally { await handle.close() }
  } catch (error) {
    signal.throwIfAborted()
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? {} : { omitted: 'unavailable' }
  }
}

/** A turn is pinned by the announced event sequence, never by whichever turn is newest on click. */
export function turnSet(service: WorkspaceChanges | undefined, id: SessionId, seq: number): ChangeSet | undefined {
  const summary = service?.summary(id, seq)
  if (!service || !summary) return
  const { cwd: root, total, added, deleted, turn } = summary
  const files = summary.files.slice(0, 500).map((item, index): ChangedFile => {
    const full = resolve(root, item.path)
    const path = relative(root, full).split(sep).join('/')
    const safe = validPath(path) && within(root, full)
    const omitted = !safe || privatePath(path) ? 'protected' : item.binary ? 'binary' : item.oversized ? 'oversized' : undefined
    return { index, path: safe ? path : item.display.slice(0, 4096) || '(outside workspace)', added: item.added, deleted: item.deleted, omitted }
  })
  return { root, origin: { kind: 'turn', turn, seq }, files, total, added, deleted, diff: (index, signal) => service.diff(id, seq, index, signal) }
}

/** Test both unprefixed sides. A removed credential is just as private as an added one. */
function blocked(diff: TextDiff, path: string): CodeOmission | undefined {
  for (const hunk of diff.hunks) {
    for (const skip of ['+', '-']) {
      const side = hunk.lines.filter(line => !line.startsWith(skip)).map(line => line.slice(1)).join('\n')
      if (sensitive(side, path)) return 'protected'
    }
    if (hunk.lines.some(line => line.length > 20_001)) return 'oversized'
  }
  return undefined
}

async function inspectFile(set: ChangeSet, entry: ChangedFile, signal: AbortSignal): Promise<{ omitted?: CodeOmission; diff?: TextDiff; current?: string | undefined }> {
  if (entry.omitted && entry.omitted !== 'generated') return { omitted: entry.omitted }
  if (privatePath(entry.path) || !validPath(entry.path)) return { omitted: 'protected' }
  const diff = await set.diff(entry.index, signal)
  if (!diff) return { omitted: 'unavailable' }
  if (diff.kind !== 'text') return { omitted: diff.kind }
  const omitted = blocked(diff, entry.path)
  if (omitted) return { omitted }
  const local = await localText(set.root, entry.path, signal)
  // Only the surrounding file is sensitive. The individually checked hunks are safe, never this file's full text.
  if (local.sensitiveBody) return { diff }
  if (local.omitted) return { omitted: local.omitted }
  return { diff, current: local.text }
}

/** The picker sees no file contents. Repeat checks when the user actually sends, never trust stale picker state. */
export async function changesForPicker(set: ChangeSet | undefined, signal: AbortSignal): Promise<CodeChanges> {
  if (!set) return { state: 'gone' }
  const { origin, total, added, deleted } = set
  const files: ChangedFile[] = []
  for (let i = 0; i < set.files.length; i += 4) {
    signal.throwIfAborted()
    const batch = await Promise.all(set.files.slice(i, i + 4).map(async entry => {
      const { index, path, added, deleted } = entry
      const { omitted } = await inspectFile(set, entry, signal)
      return { index, path, added, deleted, omitted: omitted ?? (generated(path, added + deleted) ? 'generated' as const : undefined) }
    }))
    files.push(...batch)
    await setImmediate(undefined, { signal })
  }
  return { state: 'ready', origin, total, added, deleted, files }
}

export function splitLines(text: string): string[] {
  if (!text) return []
  return (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n')
}

function rowsOf(hunk: WorkspaceDiffHunk): Row[] {
  let old = hunk.oldStart, next = hunk.newStart
  const rows: Row[] = []
  for (const raw of hunk.lines) {
    const text = raw.slice(1).replace(/\r$/u, '')
    if (raw[0] === '+') rows.push({ kind: 'add', new: next++, text })
    else if (raw[0] === '-') rows.push({ kind: 'remove', old: old++, text })
    else if (raw[0] === ' ') rows.push({ kind: 'context', old: old++, new: next++, text })
  }
  if (next - hunk.newStart !== hunk.newLines || old - hunk.oldStart !== hunk.oldLines) throw new Error('Incomplete code comparison')
  return rows
}

/** Keep the old/new line numbers from DSH. Never present a later edit as a row of the original hunk. */
export function reconstruct(diff: TextDiff, current?: string): { body: 'full' | 'hunks'; rows: Row[] } {
  const groups = diff.hunks.map(rowsOf)
  const partial = () => ({ body: 'hunks' as const, rows: groups.flat() })
  if (current === undefined && diff.after || current !== undefined && !diff.after) return partial()
  const lines = splitLines(current ?? '')
  if (lines.length > FULL_LINES || lines.some(line => line.length > 20_000)) return partial()
  const rows: Row[] = []
  let old = 1, next = 1
  const context = () => rows.push({ kind: 'context', old: old++, new: next, text: lines[next++ - 1]! })
  for (const [index, hunk] of diff.hunks.entries()) {
    const firstNew = hunk.newLines ? hunk.newStart : Math.max(1, hunk.newStart)
    if (firstNew < next || firstNew > lines.length + 1) return partial()
    while (next < firstNew) context()
    if (old !== Math.max(1, hunk.oldStart)) return partial()
    for (const row of groups[index]!) {
      if (row.new !== undefined && lines[next++ - 1] !== row.text) return partial()
      if (row.old !== undefined) old++
      rows.push(row)
    }
  }
  while (next <= lines.length) context()
  return old - 1 > FULL_LINES ? partial() : { body: 'full', rows }
}

/** Pair removed/added runs by row. jsdiff positions count UTF-16 units, just like CodeLine. */
export async function markWords(rows: Row[], signal: AbortSignal): Promise<void> {
  const { diffWordsWithSpace } = await import('diff')
  for (let i = 0; i < rows.length;) {
    const start = i
    if (rows[i]!.kind !== 'remove') { i++; continue }
    while (rows[i]?.kind === 'remove') i++
    const plus = i
    while (rows[i]?.kind === 'add') i++
    for (let j = 0; j < Math.min(plus - start, i - plus); j++) {
      const a = rows[start + j]!, b = rows[plus + j]!
      if (Math.max(a.text.length, b.text.length) > 2000) continue
      // Bound edit distance, not scheduling time: a busy Host must still mark the same word on replay.
      const changes = diffWordsWithSpace(a.text, b.text, { maxEditLength: 128 })
      if (!changes) continue
      const removed: [number, number][] = [], added: [number, number][] = []
      let x = 0, y = 0
      for (const part of changes) {
        if (part.removed) removed.push([x, x + part.value.length])
        else if (part.added) added.push([y, y + part.value.length])
        if (!part.added) x += part.value.length
        if (!part.removed) y += part.value.length
      }
      if (removed.length) a.marks = removed.slice(0, 64)
      if (added.length) b.marks = added.slice(0, 64)
      if (j % 20 === 0) await setImmediate(undefined, { signal })
    }
  }
}

/** At most 40 code files, 1,500 changed lines and 8 MiB including the manifest and any later additions. */
export async function freeze(set: ChangeSet, selection: readonly number[] | undefined, signal: AbortSignal, highlight?: Highlight): Promise<Frozen> {
  const { origin, total, added, deleted } = set
  const material: CodeMaterial = { id: randomUUID(), origin, total, added, deleted, files: [] }
  const selected = selection && new Set(selection)
  const bodies = new Map<string, CodeFileBody>()
  let bytes = 0, lines = 0, hunkId = 0
  for (const entry of set.files) {
    signal.throwIfAborted()
    const { index, path, from, added, deleted } = entry
    const key = `f${index + 1}`
    const file: CodeFile = { key, path, status: from ? 'renamed' : 'modified', added, deleted, lang: language(path), body: 'none', hunks: [], ...(from ? { from } : {}) }
    material.files.push(file)
    if (entry.omitted && entry.omitted !== 'generated') file.omitted = entry.omitted
    else if (selected && !selected.has(index)) file.omitted = 'unselected'
    else if (!selected && generated(path, added + deleted)) file.omitted = 'generated'
    else if (bodies.size >= 40 || lines + added + deleted > 1500) file.omitted = 'limit'
    if (file.omitted) continue
    const { diff, current, omitted } = await inspectFile(set, entry, signal)
    if (!diff) { file.omitted = omitted ?? 'unavailable'; continue }
    if (!diff.before) file.status = 'added'
    else if (!diff.after) file.status = 'deleted'
    const result = reconstruct(diff, current)
    if (!result.rows.length || result.rows.length > 40_000 || diff.hunks.length > 2000) { file.omitted = 'limit'; continue }
    await markWords(result.rows, signal)
    await highlight?.(file.lang, result.rows, signal)
    const body = { file: key, rows: result.rows }
    const size = Buffer.byteLength(JSON.stringify(body)) + 1
    if (bytes + size > DISK_LIMIT - 256 * 1024) { file.omitted = 'limit'; continue }
    bytes += size
    lines += added + deleted
    file.body = result.body
    for (const hunk of diff.hunks) file.hunks.push({ id: `h${++hunkId}`, old: [hunk.oldStart, hunk.oldLines], new: [hunk.newStart, hunk.newLines] })
    bodies.set(key, body)
  }
  return { material, bodies }
}
