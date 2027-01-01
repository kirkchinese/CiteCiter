/** A restart loses DSH's comparison, but not the applied hunks in successful file-tool results. */
import { realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { applyHunks, parsePatch, type PatchOperation } from '@deepseek-ai/dsh-fs-patch'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { CodeOmission } from '../../shared/code.ts'
import type { SourceLog } from '../evidence.ts'
import { secretAt } from '../sensitive.ts'
import { FILE_BYTES, privatePath } from '../workspace/git.ts'
import { codePath, DISK_LIMIT, FULL_LINES, lineOf, localText, splitLines, type ChangeSet, type TextDiff } from './material.ts'

const MAX_EVENTS = 20_000
const PAGE = 64
type Call = { name: string; args: string }
type Hunk = { path: string; oldText: string | null; newText: string }
type Change = { before: string | null; after: string | null; from?: string }
interface History { here: Change[]; later: Change[]; omitted?: CodeOmission }

function relativePath(root: string, raw: unknown): string | undefined {
  return typeof raw === 'string' ? codePath(root, raw) : undefined
}

/** DSH lists outside files by their real place; a model may have written them through a linked home folder. */
async function canonical(root: string, path: string): Promise<string> {
  if (!/^(?:[a-z]:)?\//iu.test(path)) return path
  try { return codePath(root, join(await realpath(dirname(path)), basename(path))) ?? path } catch (_folderGone) { return path }
}

function isHunk(value: unknown): value is Hunk {
  const row = value as Partial<Hunk> | null
  return typeof row?.path === 'string' && (row.oldText === null || typeof row.oldText === 'string') && typeof row.newText === 'string'
}

function argumentsOf(call: Call): { content?: unknown; input?: unknown; file_path?: unknown } {
  try { return JSON.parse(call.args) ?? {} } catch (_invalidArguments) { return {} }
}

function operationsOf(call: Call): PatchOperation[] {
  const { input } = argumentsOf(call)
  if (typeof input !== 'string') return []
  try { return parsePatch(input) } catch (_unsupportedPatch) { return [] }
}

/** DSH records updates as three-line-context cards. Only creations need text from the matching call. */
function changesOf(root: string, call: Call, metadata: unknown, add: (path: string, change: Change) => void): void {
  const meta = metadata as { path?: unknown; operation?: unknown; diffs?: unknown; stopped?: unknown } | undefined
  if (call.name === 'write' && meta?.operation === 'create') {
    const args = argumentsOf(call)
    const path = relativePath(root, meta.path ?? args.file_path)
    if (path && typeof args.content === 'string') add(path, { before: null, after: args.content })
    return
  }
  if (!Array.isArray(meta?.diffs) || !meta.diffs.every(isHunk)) return
  const ops = call.name === 'apply_patch' ? operationsOf(call) : []
  const removed = new Map<string, string>()
  const deletions = new Set(ops.filter(op => op.kind === 'delete' || (op.kind === 'update' && op.moveTo))
    .map(op => relativePath(root, op.path)))
  const changed = new Set<string>()
  for (const diff of meta.diffs) {
    const path = relativePath(root, diff.path)
    if (!path) continue
    changed.add(path)
    if (deletions.has(path) && diff.newText === '' && diff.oldText !== null) {
      removed.set(path, diff.oldText)
      add(path, { before: diff.oldText, after: null })
    } else add(path, { before: diff.oldText ?? '', after: diff.newText })
  }
  // A stopped patch may have skipped a declared creation. Only its recorded effects are evidence.
  if (meta.stopped !== false) return
  for (const op of ops) {
    const path = relativePath(root, op.path)
    if (!path) continue
    if (op.kind === 'add' && !changed.has(path)) add(path, { before: null, after: op.content })
    if (op.kind !== 'update' || !op.moveTo || privatePath(path)) continue
    const target = relativePath(root, op.moveTo), before = removed.get(path)
    if (!target || before === undefined || changed.has(target)) continue
    const moved = applyHunks(before, op.hunks)
    if (moved.ok) add(target, { before: null, after: moved.after, ...(moved.after === before ? { from: path } : {}) })
  }
}

/** Each event is read at most once: find this turn backwards, then follow later writes to its paths forwards. */
async function histories(log: SourceLog, seq: number, root: string, signal: AbortSignal) {
  const end = log.length, floor = Math.max(0, end - MAX_EVENTS)
  if (!Number.isSafeInteger(seq) || seq < floor || seq >= end) return
  const turnEvents: SessionEvent[] = []
  let turn = 0, found = false
  for (let to = seq + 1; !found && to > floor; to -= PAGE) {
    signal.throwIfAborted()
    const page = await log.read(Math.max(floor, to - PAGE), to)
    for (let i = page.length - 1; i >= 0; i--) {
      const event = page[i]!
      if (!turn) {
        if (event.seq !== seq || event.type !== 'workspace/changes') return
        turn = event.data.turn
      } else if (event.type === 'turn/start' && event.data.turn === turn) { found = true; break }
      else if ((event.type === 'tool/call' || event.type === 'tool/result') && event.data.turn === turn) turnEvents.push(event)
    }
  }
  if (!found) return
  const files = new Map<string, History>()
  const calls = new Map<string, Call>()
  let bytes = 0
  const fold = (event: SessionEvent) => {
    if (event.type === 'tool/call' && ['edit', 'write', 'apply_patch'].includes(event.data.name)) {
      const { name, callId, arguments: args } = event.data
      calls.set(callId, { name, args: name === 'edit' || args.length > DISK_LIMIT ? '' : args })
      if (calls.size > 256) calls.delete(calls.keys().next().value!)
    }
    if (event.type !== 'tool/result') return
    const { message, error, meta, turn: at } = event.data
    const call = calls.get(message.toolCallId)
    if (!call || !calls.delete(message.toolCallId) || message.isError || error || at < turn) return
    changesOf(root, call, meta, (path, change) => {
      let file = files.get(path)
      if (!file) {
        if (at !== turn || files.size >= 500) return
        file = { here: [], later: [] }
        files.set(path, file)
      }
      if (file.omitted) return
      if (privatePath(path)) { file.omitted = 'private'; return }
      bytes += (change.before?.length ?? 0) + (change.after?.length ?? 0)
      if (bytes > 2 * DISK_LIMIT || file.here.length + file.later.length >= 512) { file.omitted = 'limit'; return }
      const edits = at === turn ? file.here : file.later
      edits.push({ ...change, before: change.before?.replaceAll('\r\n', '\n') ?? null, after: change.after?.replaceAll('\r\n', '\n') ?? null })
    })
  }
  for (let i = turnEvents.length - 1; i >= 0; i--) fold(turnEvents[i]!)
  if (!files.size) return
  for (let from = seq + 1; from < end; from += PAGE) {
    signal.throwIfAborted()
    for (const event of await log.read(from, Math.min(end, from + PAGE))) fold(event)
    await setImmediate(undefined, { signal })
  }
  return { turn, files }
}

/** `null` means the file was absent; `undefined` means the location or prior text is not provable. */
function undo(text: string | null, edits: Change[]): string | null | undefined {
  for (let i = edits.length - 1; i >= 0; i--) {
    const { before, after } = edits[i]!
    if (before === null || after === null || after === '') {
      if (text !== after) return
      text = before
    } else {
      if (text === null) return
      const start = text.indexOf(after), end = start + after.length
      if (start < 0 || text.lastIndexOf(after) !== start) return
      if ((start && text[start - 1] !== '\n') || (end < text.length && text[end] !== '\n')) return
      text = text.slice(0, start) + before + text.slice(end)
    }
    if (text !== null && text.length > FILE_BYTES) return
  }
  return text
}

async function rebuild(root: string, path: string, file: History, signal: AbortSignal, from?: string): Promise<TextDiff | CodeOmission | { secret: number } | undefined> {
  if (file.omitted) return file.omitted
  const local = await localText(root, path, signal)
  if (local.omitted) return local.line ? { secret: local.line } : local.omitted
  const current = local.text ?? null
  let after = undo(current, file.later)
  let before = after === undefined ? undefined : undo(after, file.here)
  if (before === undefined && file.later.length) {
    after = current
    before = undo(after, file.here)
  }
  if (before === undefined || after === undefined) return current === null ? 'missing' : 'unavailable'
  if (before === after) return
  for (const text of [before, after]) {
    if (!text) continue
    if (Buffer.byteLength(text) > FILE_BYTES) return 'oversized'
    if (text.includes('\0') || text.includes('\uFFFD')) return 'binary'
    const at = secretAt(text, path)
    if (at !== undefined) return { secret: lineOf(text, at) }
  }
  if (from && before === null && after) {
    const lines = splitLines(after)
    if (lines.length > FULL_LINES) return 'limit'
    return { kind: 'text', path, display: path, before: true, after: true, coarse: false, hunks: [
      { oldStart: 1, oldLines: lines.length, newStart: 1, newLines: lines.length, lines: lines.map(line => ` ${line}`) },
    ] }
  }
  const { structuredPatch } = await import('diff')
  const patch = structuredPatch('', '', before ?? '', after ?? '', undefined, undefined, { context: 3, timeout: 30 })
  if (!patch || patch.hunks.length > 2000) return 'limit'
  const hunks = patch.hunks.map(hunk => ({ ...hunk, oldStart: Math.max(1, hunk.oldStart), newStart: Math.max(1, hunk.newStart),
    lines: hunk.lines.filter(line => !line.startsWith('\\')) }))
  if (!hunks.length) return
  return { kind: 'text', path, display: path, before: before !== null, after: after !== null, coarse: false, hunks }
}

/** Fallback for one forgotten turn. No shell output, guessed edit location or changes from a different turn. */
export async function logSet(log: SourceLog, requested: { seq: number }, root: string, signal: AbortSignal): Promise<ChangeSet | undefined> {
  signal.throwIfAborted()
  if (!isAbsolute(root)) return
  const { seq } = requested
  const history = await histories(log, seq, root, signal)
  if (!history) return
  const diffs = new Map<number, TextDiff>()
  const set: ChangeSet = {
    root, origin: { kind: 'turn', turn: history.turn, seq, rebuilt: true }, files: [], total: 0, added: 0, deleted: 0,
    async diff(index, signal) { signal.throwIfAborted(); return diffs.get(index) },
  }
  let size = 0, index = -1
  const moves = new Map<string, string>()
  for (const [target, file] of history.files) {
    const from = file.here[0]?.from, prior = from && history.files.get(from)
    if (from && prior && !prior.omitted && prior.here.length === 1 && file.here.length === 1) moves.set(target, from)
  }
  const moved = new Set(moves.values())
  for (const [path, file] of history.files) {
    index++ // Keep file indexes stable even when a net-zero edit drops out of the comparison.
    if (moved.has(path)) continue
    await setImmediate(undefined, { signal })
    const from = moves.get(path)
    const real = await canonical(root, path)
    const diff = await rebuild(root, real, file, signal, from)
    if (diff === undefined) continue
    let added = 0, deleted = 0
    if (typeof diff !== 'string' && 'kind' in diff) {
      for (const hunk of diff.hunks) for (const line of hunk.lines) {
        size += line.length
        if (line.startsWith('+')) added++
        if (line.startsWith('-')) deleted++
      }
      if (size <= DISK_LIMIT) diffs.set(index, diff)
    }
    const omitted = typeof diff === 'string' ? diff : 'secret' in diff ? 'secret' : size > DISK_LIMIT ? 'limit' : undefined
    set.files.push({ index, path: real, added, deleted, omitted, ...(typeof diff !== 'string' && 'secret' in diff ? { line: diff.secret } : {}), ...(from ? { from } : {}) })
    set.added += added
    set.deleted += deleted
  }
  set.total = set.files.length
  return set.total ? set : undefined
}

/** DSH's live comparison can collapse an exact move to +0/-0 without its old path. Keep the live indexes. */
export function recoverMoves(live: ChangeSet, rebuilt: ChangeSet | undefined): ChangeSet {
  const moves = new Map<number, number>()
  const files = live.files.map(file => {
    if (file.omitted || file.added || file.deleted) return file
    const target = rebuilt?.files.find(item => item.path === file.path && item.from && !item.omitted)
    if (!target) return { ...file, omitted: 'unavailable' as const }
    moves.set(file.index, target.index)
    return { ...file, from: target.from! }
  })
  return { ...live, files, diff(index, signal) {
    const target = moves.get(index)
    return target === undefined ? live.diff(index, signal) : rebuilt!.diff(target, signal)
  } }
}
