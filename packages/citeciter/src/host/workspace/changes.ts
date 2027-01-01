/** Compare the sparse overlays with committed blobs, then attach the Host's live turn attribution. */
import { lstat } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import type { WorkspaceChanges, WorkspaceFileDiff } from '@deepseek-ai/dsh-workspace-changes'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { sensitive } from '../profile/store.ts'
import { privatePath, validPath, type Git } from './git.ts'
import { identity, normalized, within, type Entry, type Snapshot } from './snapshot.ts'

export interface Change {
  path: string
  kind: string
  author: string
  added?: number
  deleted?: number
  patch?: string
  unavailable?: string
  live?: (signal: AbortSignal) => Promise<WorkspaceFileDiff | undefined>
  post?: string
  whole?: boolean
  verify?: (signal: AbortSignal) => Promise<void>
}

export interface Report { changes: Change[]; warning?: string }
export interface Recorded { id: SessionId; seq: number; own: boolean }
const OMITTED = 'name only: protected, binary, oversized or outside the comparison budget'
const OUTSIDE = 'outside this conversation'
/** DSH keeps 50 000 characters of a tool result inline and cuts the middle out of a longer one; a tool answer stays below. */
const TOOL_CHARS = 45_000
/** The notice comes with every user message, so its size is paid each time; workspace_changes brings the rest. */
const NOTICE_CHARS = 12_000
const NOTICE_FILES = 40
/** Paths one workspace_changes call takes, so its live comparisons finish within the check's deadline. */
export const PATHS_PER_CALL = 12

/**
 * The lines of `text` that fit in `max` characters, then the sentence `rest` makes from the number of lines kept.
 * When not even the first line after `head` header lines fits, it is cut inside and counts as kept, so the next call moves on.
 */
function cut(text: string, max: number, rest: (kept: number, total: number) => string, head = 0): string {
  if (text.length <= max) return text
  const lines = text.split('\n')
  const room = Math.max(200, max - 300)
  let used = 0, kept = 0
  while (kept < lines.length && used + lines[kept]!.length + 1 <= room) used += lines[kept++]!.length + 1
  const shown = lines.slice(0, kept)
  if (kept <= head && kept < lines.length) {
    const line = lines[kept++]!, first = line.slice(0, Math.max(0, room - used)).replace(/[\uD800-\uDBFF]$/u, '')
    shown.push(`${first} … (line cut, ${line.length - first.length} characters not shown)`)
  }
  return `${shown.join('\n')}\n${rest(kept, lines.length)}`
}

function version(head: string, path: string): string { return `${head}:${path}` }

function side(path: string, entry: Entry | undefined, head: string, committed: Map<string, Buffer | null>): string | null | undefined {
  if (privatePath(path)) return undefined
  if (entry) return entry.kind === 'deleted' ? null : entry.text && sensitive(entry.text, path) ? undefined : entry.text
  if (!head) return null
  const bytes = committed.get(version(head, path))
  if (bytes === null) return null
  if (!bytes) return undefined
  const text = normalized(bytes)
  return text && sensitive(text, path) ? undefined : text
}

/** Bound expensive edit scripts as well as the presentation. Normalize CRLF before comparing. */
async function compare(path: string, before: string | null, after: string | null): Promise<Change | undefined> {
  if (before === after) return
  const change: Change = { path, author: OUTSIDE, kind: before === null ? 'added' : after === null ? 'deleted' : 'modified' }
  const { structuredPatch, formatPatch } = await import('diff')
  const patch = structuredPatch(before === null ? '/dev/null' : `a/${path}`, after === null ? '/dev/null' : `b/${path}`,
    before ?? '', after ?? '', undefined, undefined, { context: 3, timeout: 30, maxEditLength: 2048 })
  if (!patch) return { ...change, unavailable: 'too many changes to show line by line' }
  let added = 0, deleted = 0
  for (const hunk of patch.hunks) for (const row of hunk.lines) {
    if (row.startsWith('+')) added++
    if (row.startsWith('-')) deleted++
  }
  const post = (after ?? '').trimEnd()
  return { ...change, added, deleted, patch: formatPatch(patch), post: identity(post),
    whole: !post || post.split('\n').length === added }
}

/** Resolve both sides only for paths that differ. Unchanged dirty files cost no Git object reads. */
export async function compareSnapshots(git: Git, root: string, prev: Snapshot, next: Snapshot, excluded: readonly string[], signal: AbortSignal): Promise<Change[]> {
  const old = new Map(prev.files.map(entry => [entry.path, entry]))
  const current = new Map(next.files.map(entry => [entry.path, entry]))
  const candidates = new Set(await git.committed(root, prev.head, next.head, signal))
  for (const [path, entry] of old) if (current.get(path)?.stamp !== entry.stamp) candidates.add(path)
  for (const [path, entry] of current) if (old.get(path)?.stamp !== entry.stamp) candidates.add(path)
  const paths = [...candidates].filter(path => validPath(path) && !excluded.some(dir => within(dir, resolve(root, path))))
  const keys = new Set<string>()
  for (const path of paths.slice(0, 1024)) {
    if (privatePath(path)) continue
    if (!old.has(path) && prev.head) keys.add(version(prev.head, path))
    if (!current.has(path) && next.head) keys.add(version(next.head, path))
  }
  const blobs = await git.versions(root, [...keys], signal)
  const result: Change[] = []
  let yieldAt = performance.now() + 24
  for (const path of paths) {
    if (performance.now() >= yieldAt) {
      await setImmediate(undefined, { signal })
      yieldAt = performance.now() + 24
    }
    signal.throwIfAborted()
    const a = old.get(path), b = current.get(path)
    const before = side(path, a, prev.head, blobs), after = side(path, b, next.head, blobs)
    if (a && !b && after === null && await lstat(join(root, path)).then(() => true, () => false)) {
      result.push({ path, kind: 'now ignored', author: OUTSIDE, unavailable: 'not compared after becoming ignored' })
    } else if (before === undefined || after === undefined) {
      const kind = a?.kind === 'submodule' || b?.kind === 'submodule' ? 'submodule' : before === null || !a && b?.stamp.endsWith(':?') ? 'added' : after === null || b?.kind === 'deleted' ? 'deleted' : 'changed'
      result.push({ path, kind, author: OUTSIDE, unavailable: OMITTED })
    } else {
      const change = await compare(path, before, after)
      if (change) result.push(change)
    }
  }
  return result
}

/** Ignore any Host entry outside this root. If Git already compared this file, keep its full Topic-to-Topic delta. */
export function attribute(report: Report, root: string, service: WorkspaceChanges | undefined, events: Recorded[], excluded: readonly string[], signal: AbortSignal): void {
  if (!service) return
  const files = new Map(report.changes.map(change => [change.path, change]))
  const seen = new Set<string>()
  for (const { id, seq, own } of events) {
    signal.throwIfAborted()
    const summary = service.summary(id, seq)
    if (!summary) continue
    const key = `${id}:${summary.turn}`
    if (seen.has(key)) continue
    seen.add(key)
    for (const [index, file] of summary.files.entries()) {
      const full = resolve(summary.cwd, file.path)
      const path = relative(root, full).split(sep).join('/')
      if (!within(root, full) || !validPath(path) || excluded.some(dir => within(dir, full))) continue
      const author = `${own ? 'this Topic' : 'main conversation'}, turn ${summary.turn}`
      const matched = files.get(path)
      if (matched) {
        if (matched.author === OUTSIDE) {
          const uncertain = `${author} also touched this path; other edits possible`
          matched.author = uncertain
          if (!matched.unavailable && !privatePath(path) && !file.binary && !file.oversized && matched.patch) {
            matched.verify = async lifetime => {
              if (matched.author !== uncertain) return
              const diff = await service.diff(id, seq, index, lifetime)
              if (diff?.kind !== 'text' || diff.coarse || !matched.patch) return
              const actual = matched.patch.split('\n').filter(line => /^[+-]/u.test(line) && !/^[-+]{3} [ab]\//u.test(line))
              const expected = diff.hunks.flatMap(hunk => hunk.lines.filter(line => /^[+-]/u.test(line)))
              if (actual.length === expected.length && expected.every((line, i) => line === actual[i])) matched.author = author
              else {
                const current = new Set(actual)
                if (expected.some(line => line.startsWith('+') && !current.has(line))) matched.author = `${author}, and later changes outside`
              }
            }
          }
        }
        else if (!matched.author.includes(author) && matched.author.length < 150) matched.author += `; ${author}`
      } else {
        const row: Change = { path, kind: 'changed', author }
        if (privatePath(path) || file.binary || file.oversized) row.unavailable = OMITTED
        else {
          row.added = file.added; row.deleted = file.deleted
          row.live = lifetime => service.diff(id, seq, index, lifetime)
        }
        files.set(path, row)
      }
    }
  }
  report.changes = [...files.values()]
}

/** Resolve only bounded comparisons, never assume that a path touched by a turn contains only that turn's edits. */
export async function verifyAttribution(report: Report, signal: AbortSignal): Promise<void> {
  let budget = 8
  for (const row of report.changes) {
    const verify = row.verify
    delete row.verify
    if (!verify || --budget < 0) continue
    signal.throwIfAborted()
    try { await verify(signal) } catch (_comparisonUnavailable) { signal.throwIfAborted() }
  }
}

async function patchFor(change: Change, signal: AbortSignal): Promise<string> {
  if (change.unavailable) return `${change.path}: ${change.unavailable}`
  if (change.patch !== undefined) return change.patch
  const live = await change.live?.(signal)
  if (live?.kind !== 'text') return `${change.path}: comparison no longer available.`
  const lines = [`--- ${live.before ? `a/${change.path}` : '/dev/null'}`, `+++ ${live.after ? `b/${change.path}` : '/dev/null'}`]
  for (const hunk of live.hunks) {
    lines.push(`@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`)
    for (const line of hunk.lines) lines.push(line)
  }
  const text = lines.join('\n')
  return sensitive(text, change.path) ? `${change.path}: ${OMITTED}` : text
}

const call = (args: { paths?: string[]; from?: number }) => `workspace_changes(${JSON.stringify(args)})`

/**
 * Only exact names from this Topic's immutable turn report can be requested. Never consult a live path from the model.
 * Every cut names the call that brings the rest.
 * @param from - with no paths, the first file to list; with one path, the first line of its patch.
 * @param whole - DSH saves a long tool result to a file and names it, so the tool answer needs no cut of its own.
 */
export async function render(report: Report, mode: 'files' | 'diffs' | 'tool', requested: string[] = [], signal = new AbortController().signal, from = 0, whole = false): Promise<string> {
  const tool = mode === 'tool'
  const max = tool ? whole ? Infinity : TOOL_CHARS : NOTICE_CHARS
  const all = report.changes
  const rows = requested.length ? requested.map(path => {
    const item = all.find(change => change.path === path)
    if (!validPath(path) || !item) throw new Error('Use exact repository-relative names from this Topic’s changes.')
    return item
  }) : all
  if (!rows.length) return report.warning ?? 'No changes since the previous Topic message.'
  if (requested.length === 1 && from > 0) {
    const row = rows[0]!
    if (row.unavailable) return `${row.path}: ${row.unavailable}`
    const patch = (await patchFor(row, signal)).split('\n')
    if (from >= patch.length) return `The patch of ${row.path} has ${patch.length} lines; nothing comes after line ${from}.`
    return cut([`Patch of ${row.path}, from line ${from + 1} of ${patch.length}:`, ...patch.slice(from)].join('\n'), max,
      kept => `… [cut after line ${from + kept - 1} of ${patch.length}; the rest: ${call({ paths: [row.path], from: from + kept - 1 })}]`, 1)
  }
  const start = requested.length ? 0 : Math.min(from, rows.length)
  const lines = [`Files changed in the workspace since the user's previous message in this Topic: ${rows.length}. Read changed code again before you explain it, because what you read earlier may be out of date.`]
  if (report.warning) lines.push(report.warning)
  let size = lines.join('\n').length
  const listed: Change[] = []
  for (const row of rows.slice(start)) {
    const stats = row.added === undefined ? '' : ` +${row.added} -${row.deleted}`
    const line = `- ${row.kind} ${row.path}${stats} (${row.author})${row.unavailable ? ` — ${row.unavailable}` : ''}`
    if ((!tool && listed.length >= NOTICE_FILES) || size + line.length + 1 > max - 400) break
    lines.push(line); listed.push(row); size += line.length + 1
  }
  const left = rows.length - start - listed.length
  if (left > 0) lines.push(`… ${left} more files: ${call({ from: start + listed.length })} lists them.`)
  let text = lines.join('\n')
  if (mode === 'diffs' || requested.length) {
    const patched = listed.filter(row => !row.unavailable)
    for (const [i, row] of patched.entries()) {
      signal.throwIfAborted()
      const patch = await patchFor(row, signal)
      const room = max - text.length - 400
      if (patch.length + 2 <= room) { text += `\n\n${patch}`; continue }
      let later = patched.slice(i).map(item => item.path)
      if (i === 0 || room > 2000) {
        text += `\n\n${cut(patch, room, (kept, total) => `… [patch cut after line ${kept} of ${total}; the rest: ${call({ paths: [row.path], from: kept })}]`)}`
        later = later.slice(1)
      }
      if (later.length) text += `\n… [patches of ${later.length} more files not shown: ${call({ paths: later.slice(0, PATHS_PER_CALL) })}` +
        `${later.length > PATHS_PER_CALL ? `, then the next ${PATHS_PER_CALL}` : ''}]`
      break
    }
  }
  return tool ? text : `${text}\nworkspace_changes shows the diffs of these exact paths.`
}
