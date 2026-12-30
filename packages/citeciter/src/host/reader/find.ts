/**
 * Find documents for `citer_open` by words of their title or file name, in one call, in this order of trust: paths the
 * source conversation names, the library, the Topic's working folder, and the folders of files that conversation
 * touched outside it. Folders are walked by name only and within fixed limits, so a search never scans a disk.
 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, opendir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { readerFormat, type ReaderFormat, type ReaderRow } from '../../shared/reader.ts'
import { hiddenRoots, projectFolders } from '../code/material.ts'
import { messageText, type SourceLog } from '../evidence.ts'
import { within } from '../workspace/snapshot.ts'

/** Events read from the end of the source conversation, in pages, yielding between them. */
export const SOURCE_WINDOW = 4000
const PAGE = 250
/** Entries a folder walk may look at, and how long all walks may take together. */
export const WALK_ENTRIES = 20_000
export const WALK_MS = 2000
const SKIP = /^(?:node_modules|\.git|__pycache__|venv|\.venv|dist|build|target|coverage)$/iu
const FILE_TOOLS = new Set(['read', 'write', 'edit', 'multi_edit', 'apply_patch', 'glob', 'grep', 'ls', 'list'])

export type Origin = 'named' | 'library' | 'workspace' | 'project' | 'folder'
const TRUST: Record<Origin, number> = { folder: 0, named: 1, library: 2, workspace: 3, project: 4 }
const FORMAT: Record<ReaderFormat, number> = { pdf: 0, markdown: 1, text: 2 }

/** One candidate document. Library hits carry their edition; file hits their path. */
export interface Found {
  readonly title: string
  readonly origin: Origin
  readonly format: ReaderFormat
  readonly size: number
  readonly date: number
  readonly path?: string
  readonly library?: { readonly documentId: string; readonly revision: string; readonly pages?: number }
  score: number
  /** Other names of the same bytes. */
  readonly same: string[]
}

/** What the source conversation says about files: document paths it names, and every path its file tools used. */
export interface SourceFacts { readonly documents: string[]; readonly touched: string[] }

/** Where an absolute or home path may begin. */
const PATH_START = /[A-Za-z]:[\\/]|~[\\/]|\//gu
/** A document extension that ends an unquoted path. */
const PATH_END = /\.(?:pdf|md|markdown|txt)(?=$|[\s"'`<>)\]},.;:，。；：）])/giu
/** Characters an unquoted path never holds. */
const PATH_STOP = /[\s"'`<>|*?]/gu
const QUOTE_OPEN = /["'`“‘「]/gu
/** Characters a quoted path never holds; the first one after the path must close it. */
const QUOTE_STOP = /["'`”’」\r\n]/gu
const CLOSERS = new Set(['"', "'", '`', '”', '’', '」'])
const DOC_EXT = /\.(?:pdf|md|markdown|txt)$/iu
const MAX_PATH = 4096

/** The first match of a global pattern at or after `from`; a cached later match is reused, so ascending calls stay linear. */
function scanner(pattern: RegExp, text: string) {
  let found: RegExpExecArray | null | undefined, asked = -1
  return (from: number) => {
    if (found === undefined || (found !== null && found.index < from) || (found === null && from < asked)) {
      pattern.lastIndex = from; found = pattern.exec(text)
    }
    asked = from
    return found
  }
}
function startAt(text: string, i: number): number {
  const c = text[i]
  if (c === '/') return 1
  if ((c === '~') && (text[i + 1] === '/' || text[i + 1] === '\\')) return 2
  return /[A-Za-z]/u.test(c ?? '') && text[i + 1] === ':' && (text[i + 2] === '/' || text[i + 2] === '\\') ? 3 : 0
}

/**
 * Document paths written in a text, in one pass whose work grows with the text: a quoted path may hold spaces and ends
 * at its closing quote; an unquoted one runs from its first possible start to the first document extension before a space.
 */
export function writtenPaths(text: string): string[] {
  const paths: string[] = []
  const open = scanner(QUOTE_OPEN, text), quoteStop = scanner(QUOTE_STOP, text)
  for (let q = open(0); q; ) {
    const from = q.index + 1, prefix = startAt(text, from)
    let resume = from
    const stop = prefix ? quoteStop(from) : null
    if (stop && CLOSERS.has(stop[0])) {
      const ext = DOC_EXT.exec(text.slice(Math.max(from, stop.index - 9), stop.index))
      const middle = stop.index - (ext?.[0].length ?? 0) - from - prefix
      if (ext && middle >= 1 && middle <= 1000) {
        paths.push(text.slice(from, stop.index))
        // The next quote is searched after the closing one, as one regular expression pass would.
        resume = stop.index + 1
      }
    }
    q = open(resume)
  }
  const start = scanner(PATH_START, text), end = scanner(PATH_END, text), stops = scanner(PATH_STOP, text)
  for (let s = start(0); s; ) {
    const stop = stops(s.index)?.index ?? text.length
    const e = end(s.index + s[0].length)
    if (e && e.index < stop) {
      const last = e.index + e[0].length
      if (last - s.index <= MAX_PATH) paths.push(text.slice(s.index, last))
      s = start(last)
    } else {
      // No later start in this run of path characters reaches an extension either.
      s = start(stop)
    }
  }
  return paths
}

function expand(path: string): string {
  const home = path.startsWith('~/') || path.startsWith('~\\') ? join(homedir(), path.slice(2)) : path
  return resolve(home)
}

/** Paths from one event: file tool arguments, and document paths written in messages. */
function eventPaths(event: SessionEvent, documents: string[], touched: string[]) {
  if (event.type === 'tool/call' && FILE_TOOLS.has(event.data.name)) {
    try {
      const args = JSON.parse(event.data.arguments) as Record<string, unknown>
      for (const key of ['file_path', 'path', 'filePath']) {
        const value = args[key]
        if (typeof value === 'string' && value.length <= 4096 && (isAbsolute(value) || value.startsWith('~'))) {
          touched.push(expand(value))
          if (readerFormat(value)) documents.push(expand(value))
        }
      }
    } catch (_badArguments) { /* A call whose arguments are not JSON names no file. */ }
    return
  }
  if (event.type !== 'user/message' && event.type !== 'assistant/message') return
  const content = event.type === 'user/message' ? event.data.content : event.data.message.content
  const text = messageText(content)
  if (text.length > 200_000) return
  for (const path of writtenPaths(text)) documents.push(expand(path))
}

/**
 * Read at most {@link SOURCE_WINDOW} events from the end of the source conversation, newest first.
 * @returns named document paths and touched paths, newest first, without repeats.
 */
export async function sourceFacts(log: SourceLog, signal: AbortSignal): Promise<SourceFacts> {
  const documents: string[] = [], touched: string[] = []
  const end = log.length, start = Math.max(0, end - SOURCE_WINDOW)
  for (let to = end; to > start; to -= PAGE) {
    signal.throwIfAborted()
    const events = await log.read(Math.max(start, to - PAGE), to)
    for (let i = events.length - 1; i >= 0; i--) eventPaths(events[i]!, documents, touched)
    await setImmediate()
  }
  return { documents: [...new Set(documents)].slice(0, 200), touched: [...new Set(touched)].slice(0, 400) }
}

/** Words of a query: whitespace and punctuation split; a CJK run is one word. */
export function words(query: string): string[] {
  return [...new Set(query.toLowerCase().normalize('NFKC').split(/[\s,.;:!?，。；：！？、"'“”‘’()[\]（）《》<>/\\_-]+/u).filter(w => w.length > 0))].slice(0, 12)
}

function scoreOf(name: string, terms: readonly string[]) {
  const text = name.toLowerCase().normalize('NFKC')
  return terms.reduce((n, term) => n + (text.includes(term) ? 1 : 0), 0)
}

const hidden = () => hiddenRoots()

/** A path is offered when it is an ordinary readable document, also through links and junctions. */
async function fileFound(path: string, origin: Origin, terms: readonly string[]): Promise<Found | undefined> {
  const format = readerFormat(path)
  if (!format) return undefined
  const info = await lstat(path).catch((_missing: unknown) => undefined)
  if (!info?.isFile() || !info.size) return undefined
  const real = await realpath(path).catch((_missing: unknown) => undefined)
  if (!real) return undefined
  const title = basename(path)
  return { title, origin, format, size: info.size, date: info.mtimeMs, path, score: scoreOf(title, terms), same: [] }
}

interface Walk { entries: number; deadline: number; cut: boolean }

/**
 * Documents under one folder by name: no links that lead out, no hidden or build folders. A walk that starts above DSH's
 * home does not enter it, because its sessions and plugin files would bury the documents; a folder named inside it is
 * listed like any other.
 */
async function walk(root: string, origin: Origin, terms: readonly string[], depth: number, budget: Walk, signal: AbortSignal, found: Found[]) {
  const base = await realpath(root).catch((_missing: unknown) => undefined)
  if (!base) return
  const homeAbove = !hidden().some(dir => within(dir, base))
  const queue: { dir: string; level: number }[] = [{ dir: base, level: 0 }]
  while (queue.length) {
    signal.throwIfAborted()
    const { dir, level } = queue.shift()!
    const children = await opendir(dir).catch((_unreadable: unknown) => undefined)
    if (!children) continue
    for await (const entry of children) {
      if (++budget.entries > WALK_ENTRIES || Date.now() > budget.deadline) { budget.cut = true; await children.close().catch(() => undefined); return }
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (level + 1 < depth && !SKIP.test(entry.name) && !(homeAbove && hidden().some(dir => within(dir, path)))) queue.push({ dir: path, level: level + 1 })
      } else if (entry.isFile() && readerFormat(entry.name)) {
        const score = scoreOf(entry.name, terms)
        if (terms.length && !score) continue
        const hit = await fileFound(path, origin, terms)
        if (hit) found.push(hit)
      }
    }
    if (queue.length % 64 === 0) await setImmediate()
  }
}

async function digestOf(path: string, signal: AbortSignal): Promise<string | undefined> {
  const hash = createHash('sha256')
  try {
    for await (const chunk of createReadStream(path, { signal })) hash.update(chunk as Buffer)
    return hash.digest('hex')
  } catch (_unreadable) { signal.throwIfAborted(); return undefined }
}

/** Equal bytes count once: equal size first, then the digest; a library hit already knows its digest. */
async function unique(found: Found[], signal: AbortSignal): Promise<Found[]> {
  const kept: Found[] = []
  const digests = new Map<Found, string | undefined>()
  const digest = async (hit: Found) => {
    if (hit.library) return hit.library.revision
    if (!digests.has(hit)) digests.set(hit, hit.path && hit.size <= 64 * 1024 * 1024 ? await digestOf(hit.path, signal) : undefined)
    return digests.get(hit)
  }
  for (const hit of found) {
    let twin: Found | undefined
    for (const other of kept) {
      if (other.size !== hit.size || other.format !== hit.format) continue
      if (hit.path && other.path && hit.path === other.path) { twin = other; break }
      const [a, b] = [await digest(other), await digest(hit)]
      if (a && a === b) { twin = other; break }
    }
    if (twin) { if (hit.path && !twin.same.includes(hit.path) && hit.path !== twin.path) twin.same.push(hit.path) }
    else kept.push(hit)
  }
  return kept
}

function rank(a: Found, b: Found) {
  return b.score - a.score || TRUST[a.origin] - TRUST[b.origin] || FORMAT[a.format] - FORMAT[b.format] || b.date - a.date
}

/** The name without a version or copy mark, so `x_v1.pdf` and `x_v2.pdf` read as versions of one document. */
function stem(title: string) {
  return title.toLowerCase().replace(/\.[a-z]+$/u, '').replace(/(?:[\s_-]*(?:v\d+|\(\d+\)|副本|copy|final|最终版?))+$/iu, '').trim()
}

export interface FindInput {
  readonly query?: string | undefined
  /** A folder to list (depth 2) instead of the places below. */
  readonly folder?: string | undefined
  readonly library: readonly ReaderRow[]
  readonly workspace?: string | undefined
  readonly source?: SourceFacts | undefined
}

export interface FindResult {
  /** The one clear best hit, if any. */
  readonly best?: Found
  /** Ranked hits, at most eight, the best first. */
  readonly hits: Found[]
  /** Places that were looked in, for a "nothing found" sentence. */
  readonly looked: string[]
  readonly cut: boolean
}

/**
 * Search the places of {@link FindInput} for documents whose title or file name holds the query's words.
 * @returns the hits; `best` when one clearly wins (alone, more words, or the newest version of one name).
 */
export async function findDocuments(input: FindInput, signal: AbortSignal): Promise<FindResult> {
  const terms = words(input.query ?? '')
  const budget: Walk = { entries: 0, deadline: Date.now() + WALK_MS, cut: false }
  const found: Found[] = [], looked: string[] = []
  if (input.folder) {
    looked.push(input.folder)
    await walk(input.folder, 'folder', terms, 2, budget, signal, found)
  } else {
    if (input.source?.documents.length) {
      looked.push('paths named in the source conversation')
      for (const path of input.source.documents) {
        const hit = await fileFound(path, 'named', terms)
        if (hit && (!terms.length || hit.score)) found.push(hit)
      }
    }
    looked.push('the library')
    for (const row of input.library) {
      const { edition } = row
      if (!Object.hasOwn(FORMAT, edition.format)) continue
      const score = terms.length ? Math.max(scoreOf(edition.title, terms), scoreOf(`${row.folder ?? ''} ${edition.title}`, terms)) : 0
      if (terms.length && !score) continue
      found.push({ title: edition.title, origin: 'library', format: edition.format as ReaderFormat, size: edition.bytes, date: row.readAt ?? edition.importedAt,
        library: { documentId: edition.documentId, revision: edition.revision, ...(edition.pageCount && { pages: edition.pageCount }) }, score, same: [] })
    }
    if (terms.length && input.workspace) {
      looked.push(input.workspace)
      await walk(input.workspace, 'workspace', terms, 6, budget, signal, found)
    }
    if (terms.length && input.source?.touched.length && input.workspace) {
      const touched = input.source.touched.map(path => path.replaceAll('\\', '/'))
      for (const folder of await projectFolders(input.workspace, touched)) {
        looked.push(folder)
        await walk(folder, 'project', terms, 6, budget, signal, found)
      }
    }
  }
  const hits = await unique(found.sort(rank), signal)
  const top = hits[0], next = hits[1]
  const versions = !!top && hits.filter(h => h.score === top.score).every(h => stem(h.title) === stem(top.title))
  const best = top && (!next || top.score > next.score || (terms.length > 0 && versions)) ? top : undefined
  return { ...(best && { best }), hits: hits.slice(0, 8), looked, cut: budget.cut }
}

/** The folder a `file` argument names, also through links and junctions. */
export async function folderOf(path: string): Promise<string | undefined> {
  const info = await lstat(path).catch((_missing: unknown) => undefined)
  return info?.isDirectory() ? path : undefined
}
