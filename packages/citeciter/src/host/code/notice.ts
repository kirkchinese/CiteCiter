/** Only a committed notice can make frozen changes model-visible. Never use an unlogged prompt variable. */
import type { Context } from '@deepseek-ai/cordis'
import type { ContextFormed, UserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { CodeFile, CodeMaterial } from '../../shared/code.ts'
import { sourceMessageOf, type SourceLog } from '../evidence.ts'
import { notice, withNotices } from '../notices.ts'
import { sensitive } from '../sensitive.ts'
import { prose, type Frozen, type Row } from './material.ts'

export const CODE_PROMPT = [
  'The user wants to understand a code change. The change-set note after their message holds the files, the hunks with real line numbers, the request that led to it and the agent\'s closing words. Teach it with code_lecture, not in chat.',
  '1. Overview first, at once, from that note and without reading files: before and after in the user\'s terms, then the plan, one title per logical change. No code in the overview. Group hunks that serve one purpose; skip formatting and generated files and say so. For a change of up to about 10 lines skip the overview and send one part.',
  '2. One part per change, causes before consequences, not in file order: what went wrong before, what the new lines do, what would break without them. Copy the reason into why from the request, the answer or read_source_session; when nothing states it, leave why out and never invent one. Point at the line you talk about with look. note is what to remember about it, at most 12 Chinese characters or 6 words, not a repetition of say. Never read code aloud symbol by symbol. draw only what the code cannot show: timing, data flow, states.',
  '3. Effects last: search callers and readers of what changed with grep, then list places as check or ok, each with a real path:line and a name on that line. If nothing else is affected, say that in one beat. The last beat of the lecture is the one doubt a careful reviewer would raise about this change, if there is a real one (a cost, an edge case, a missing test), as your own judgement and not as the agent\'s reason; if there is none, leave it out.',
  '3-8 beats per part, at most two short spoken sentences per beat. Do not paste code into say, note or chat. When done, reply in chat with one short sentence that adds nothing new; the lecture plays on the blackboard, not above in the chat.',
].join('\n')

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'citeciter-code': { kind: 'citeciter-code'; materialId: string } & ContextFormed
    'citeciter-source': { kind: 'citeciter-source' } & ContextFormed
  }
}

/**
 * Characters of the note, as the stored manifest allows (`z.string().max(96 * 1024)` counts characters, so old notes
 * measured in bytes still read). It is sent once per Topic, with the lecture's whole material.
 */
const MAX_NOTICE = 96 * 1024
/** Characters for the names of the files, so a change of hundreds of files leaves room for code. */
const NAMES_CHARS = 54_000
/** Characters of the request and of the closing words; read_source_session brings a longer message whole. */
const MESSAGE_CHARS = 4000

/** The first `limit` characters of `text` and then `more`, never half a surrogate pair. */
function excerpt(text: string, limit: number, more = '…'): string {
  if (text.length <= limit) return text
  return `${text.slice(0, Math.max(0, limit - more.length)).replace(/[\uD800-\uDBFF]$/u, '')}${more}`
}

/** The changes event may come just before or just after turn/end. Scan only a bounded window for that turn. */
export async function conversation(log: SourceLog, origin: CodeMaterial['origin'], signal: AbortSignal): Promise<string[]> {
  if (origin.kind !== 'turn') return []
  let request = '', answer = '', entered = false
  const floor = Math.max(0, origin.seq - 1024)
  outer: for (let end = Math.min(log.length, origin.seq + 8); end > floor; end -= 64) {
    signal.throwIfAborted()
    const events = await log.read(Math.max(floor, end - 64), end)
    for (let i = events.length - 1; i >= 0; i--) {
      const event = events[i]!
      if (event.type === 'turn/start' && event.data.turn === origin.turn) { entered = true; break outer }
      if (event.type === 'turn/end' && event.data.turn < origin.turn) break outer
      if (event.type === 'assistant/message' && event.data.turn !== origin.turn) continue
      if (event.type === 'user/message' && event.seq > origin.seq) continue
      const msg = sourceMessageOf(event)
      if (!msg || sensitive(msg.text)) continue
      const line = `(seq ${event.seq}): ${excerpt(msg.text, MESSAGE_CHARS, ` … [cut; the whole message: read_source_session({"fromSeq":${event.seq},"throughSeq":${event.seq}})]`)}`
      if (msg.role === 'user') request = `Request ${line}`
      else if (!answer) answer = `Answer ${line}`
    }
  }
  return [entered ? request : '', answer].filter(Boolean)
}

export function inHunk(row: Row, hunk: CodeFile['hunks'][number]): boolean {
  const [start, count] = row.kind === 'remove' ? hunk.old : hunk.new
  const number = row.kind === 'remove' ? row.old : row.new
  return number !== undefined && number >= start && number < start + count
}

type Hunk = CodeFile['hunks'][number]

/** Names of the hunks that did not fit, by file: `a.ts: h3 10-30, h9 (deleted lines 40-44); b.ts: h12 5-9`, then how many more. */
function leftOut(skipped: readonly { readonly path: string; readonly hunk: Hunk }[]): string {
  let list = '', shown = 0, current: string | undefined
  for (const { path, hunk } of skipped) {
    const [start, count] = hunk.new[1] ? hunk.new : hunk.old
    const lines = `${start}-${start + Math.max(0, count - 1)}`
    const next = `${path === current ? ', ' : `${current === undefined ? '' : '; '}${path}: `}${hunk.id} ${hunk.new[1] ? lines : `(deleted lines ${lines})`}`
    if (list.length + next.length > 3500) break
    list += next
    current = path
    shown++
  }
  return shown < skipped.length ? `${list}; and ${skipped.length - shown} more` : list
}

/** The rules and the file names come first; only complete hunks go into the remaining budget. */
export function codeNotice({ material, bodies }: Frozen, context: string[]): string {
  const { origin, total, added, deleted, files } = material
  const title = origin.kind === 'turn' ? `turn ${origin.turn}` : origin.kind === 'commit' ? `commit ${origin.commit}: ${origin.subject}` : 'uncommitted work'
  const lines = [`Change set of ${title}: ${total} file${total === 1 ? '' : 's'}, +${added} -${deleted}. Line numbers are real; h1… are hunks.`, ...context]
  if (origin.kind === 'turn' && origin.rebuilt) lines.push('Rebuilt from the edit calls of the conversation; changes made by commands are missing.')
  if (material.folders) lines.push(`Paths outside the working folder ${material.folders[0]} are absolute. The change lies in these folders: ${material.folders.join(' · ')}.`)
  else if (files.some(file => /^(?:[a-z]:)?\//iu.test(file.path))) lines.push('Paths outside the working folder are absolute.')
  if (files.some(file => bodies.has(file.key) && prose(file.path))) {
    lines.push('Some files are documents. For them teach what the text now says and why: the claims, decisions and structure that changed, not wording or markup line by line. Point at the paragraph with look. Their effects are other files that cite or rely on the changed statements.')
  }
  if (files.some(file => file.omitted === 'unselected')) lines.push('The user left the unselected files out: do not read, show or check them; at most name them.')
  if (total > files.length) lines.push(`${total - files.length} further files omitted by the source.`)
  // A name is an identifier the model copies, so it stays whole; with hundreds of files the last ones are only counted.
  const names: string[] = []
  let room = NAMES_CHARS
  for (const file of files) {
    const details = file.omitted ? `${file.omitted}, not shown` : file.hunks.map(h => h.id).join(', ')
    const name = file.from ? `${file.from} → ${file.path}` : file.path
    const text = `${excerpt(name, 2048)} ${file.status} +${file.added} -${file.deleted} (${details})${file.body === 'hunks' ? ' (hunks only)' : ''}`
    if (names.length && text.length > room) break
    names.push(text)
    room -= text.length + 3
  }
  lines.push(`Files: ${names.join(' · ')}${names.length < files.length ? ` · and ${files.length - names.length} more, too many to name here` : ''}`)
  let size = lines.join('\n').length
  const skipped: { path: string; hunk: Hunk }[] = []
  for (const file of files) {
    const body = bodies.get(file.key)
    if (!body) continue
    let cursor = 0
    for (const hunk of file.hunks) {
      const parts = [`${hunk.id} ${file.path} ${file.lang}`]
      while (cursor < body.rows.length && !inHunk(body.rows[cursor]!, hunk)) cursor++
      while (cursor < body.rows.length && inHunk(body.rows[cursor]!, hunk)) {
        const row = body.rows[cursor++]!
        const sign = row.kind === 'add' ? '+' : row.kind === 'remove' ? '-' : ' '
        parts.push(`${sign} ${row.new ?? row.old}  ${row.text}`)
      }
      const chunk = parts.join('\n')
      if (size + chunk.length + 1 > MAX_NOTICE - 4096) {
        skipped.push({ path: file.path, hunk })
        continue
      }
      size += chunk.length + 1
      lines.push(chunk)
    }
  }
  if (skipped.length) lines.push(`${skipped.length} hunks do not fit into this note: ${leftOut(skipped)}. Read the lines you need with read ` +
    '(the files may have changed since), or leave a hunk out and say so; never guess one.')
  return excerpt(lines.join('\n'), MAX_NOTICE)
}

/**
 * A note the model must have in its context once: it follows the user's first message, and a later one when compaction
 * removed it.
 * @param kind - the note's source kind; one Topic has at most one note of a kind.
 * @param make - the text and the row it shows as, or nothing when there is nothing to say.
 */
export function installNotice(ctx: Context, history: readonly SessionEvent[], topicId: string, kind: UserMessage['source']['kind'],
  make: (signal: AbortSignal) => Promise<{ readonly text: string; readonly source: UserMessage['source'] } | undefined>): void {
  let committed: number | undefined
  const fold = (event: SessionEvent) => {
    const op = event.surfaceOp
    if (committed !== undefined && op && op !== 'append' && op.startSeq <= committed && committed <= op.endSeq) committed = undefined
    if (event.type === 'user/message' && event.data.source.kind === kind) committed = event.seq
  }
  for (const event of history) fold(event)
  ctx.on('session/event', (session, event) => { if (session.id === topicId) fold(event) })
  withNotices(ctx, async (_messages, signal) => {
    const note = committed === undefined ? await make(signal) : undefined
    return note ? [notice(note.source, note.text)] : []
  })
}

export function installCodeNotice(ctx: Context, history: readonly SessionEvent[], materialId: string, text: string, topicId: string): void {
  installNotice(ctx, history, topicId, 'citeciter-code', async () => ({ text, source: { kind: 'citeciter-code', form: 'notice', summary: 'Frozen change set', materialId } }))
}
