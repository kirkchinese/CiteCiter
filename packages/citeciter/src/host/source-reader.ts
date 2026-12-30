/**
 * Reads of a source conversation for the Topic model: Markdown with one heading per message and its event seq. Nothing
 * that was asked for is shortened here. DSH has a rule for every long tool result already: it shows the beginning and
 * the end and keeps the whole text in a file the model can read and search. A smaller limit of ours only hid text.
 */
import { setImmediate } from 'node:timers/promises'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { locate, messageText, newestFirst, SEARCH_BOUNDS, type SearchBounds, type SourceLog } from './evidence.ts'

/**
 * Characters of a window around one place. It stays below the size from which DSH shows only the beginning and the end
 * of a result (12 500 tokens of 4 characters), because there the place asked for would be missing.
 */
export const WINDOW_CHARS = 45_000

/** Characters of one range or of the whole conversation: a bound for memory, not for the model. */
export const RANGE_CHARS = 4_000_000

/**
 * Longest line in characters. The rest of a long answer is read and searched in a file, where DSH's `grep` cuts a line at
 * 2000 bytes, 666 Chinese characters, and `read` at 2000 characters: a paragraph in one line would hide the words it was
 * found for. The answer says when lines were wrapped, and `locate` finds a quote across such a break.
 */
const LINE_CHARS = 600
/** Where a longer line breaks: after a space or Chinese punctuation, else after other punctuation, else at the limit. */
const BREAK = /[^]{400,600}?[\s、。，．；：？！…”’）」』】》〉](?=[^])|[^]{400,600}?[\p{Pe}\p{Po}](?=[^])|[^]{600}(?=[^])/gu
const wrap = (text: string): string => text.split('\n').map(line => line.length <= LINE_CHARS ? line : line.replace(BREAK, '$&\n')).join('\n')

/** Events read per page. */
const PAGE = 256

/** Input of one read. Without a range and an anchor it is the whole conversation. */
export interface SourceReadRequest {
  /** First seq to show. */
  readonly fromSeq?: number | undefined
  /** Last seq to show. */
  readonly throughSeq?: number | undefined
  /** Center the window on one seq, or on the newest message containing a text. */
  readonly around?: { readonly seq: number } | { readonly text: string } | undefined
  /** `compact` (default): every message whole, one line for the tool calls in between; `full` adds arguments, results and reasoning. */
  readonly detail?: 'compact' | 'full' | undefined
}

/** What the host offers one read: bounds other than the usual ones, and the saved copies of attachments. */
export interface SourceReadLimits {
  /** Most characters of a range. */
  readonly range?: number | undefined
  readonly search?: SearchBounds | undefined
  /** Path of the copy DSH keeps of a picture or file, or `undefined` when it has none to read. */
  readonly pathOf?: PathOf | undefined
}

/** An attachment block of a message: a picture or a file. */
export type Attached = Extract<ContentBlock, { readonly type: 'image' | 'file' }>
type PathOf = (block: Attached) => string | undefined

/** What one event contributes: text under its own heading, and tool calls that share a line with their neighbours. */
interface Piece {
  readonly text?: string
  /** Whether a long line of the text was wrapped. */
  readonly wrapped?: boolean
  readonly tools: readonly string[]
  readonly failed: boolean
}

/** A tool call's arguments with one line per field and multi-line values as they are, so a patch or a file stays readable. */
function argumentsText(json: string): string {
  let fields: unknown
  try { fields = JSON.parse(json) } catch (_partialArguments: unknown) { return json }
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) return json
  return Object.entries(fields).map(([key, value]) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    return `${key}:${text.includes('\n') ? '\n' : ' '}${text}`
  }).join('\n')
}

/** Pictures and files of a message by the copies DSH keeps: text cannot show them, and the model opens them with DSH's own tools. */
function attached(content: readonly ContentBlock[], pathOf: PathOf | undefined): string {
  return content.flatMap(block => {
    if (block.type !== 'image' && block.type !== 'file') return []
    const { name } = block.attachment, path = pathOf?.(block)
    return [`[${block.type === 'image' ? 'picture' : 'file'}${name === undefined ? '' : ` ${JSON.stringify(name)}`}: ${path ?? 'its saved copy cannot be read here'}]`]
  }).join('\n')
}
/** How to open what {@link attached} names; said once per answer. */
const OPEN_ATTACHED = 'See a picture with read_image and a file with read, by the path beside it.'

function section(seq: number, role: string, ...parts: readonly string[]): { readonly text: string; readonly wrapped: boolean } {
  const text = parts.filter(part => part !== '').join('\n'), shown = wrap(text)
  return { text: `### #${seq} ${role}\n${shown}`, wrapped: shown !== text }
}

/**
 * Who speaks in a `user/message`, by the source kind DSH logs: the person, or something that takes part in the
 * conversation. Every other kind is context that DSH or a plugin adds to a request; only `full` shows it.
 */
const SPEAKERS: Readonly<Record<string, string>> = {
  user: 'user', 'user-question-reply': 'user', schedule: 'scheduled message', goal: 'goal',
  'agent-message': 'other agent', 'subagent-settled': 'other agent', 'team-message': 'other agent',
}

/** DSH's question card: what was asked and what the user chose belong to the conversation, although both are logged as a tool call. */
const QUESTION_TOOL = 'ask_user_question'
const ANSWERS = /^\{"answers":\[/u

/** What an event says in the conversation and who says it; tool calls, results and added context say nothing. */
function said(event: SessionEvent, pathOf?: PathOf): { readonly role: string; readonly text: string } | undefined {
  if (event.type === 'user/message') {
    const role = SPEAKERS[event.data.source.kind]
    return role === undefined ? undefined : { role, text: [messageText(event.data.content), attached(event.data.content, pathOf)].filter(part => part !== '').join('\n') }
  }
  if (event.type === 'assistant/message') {
    const { content } = event.data.message
    const asked = content.flatMap(block => block.type === 'tool-call' && block.name === QUESTION_TOOL ? [`Asked the user:\n${argumentsText(block.arguments)}`] : [])
    return { role: 'assistant', text: [messageText(content), ...asked].filter(part => part !== '').join('\n') }
  }
  if (event.type === 'tool/result') {
    const text = messageText(event.data.message.content)
    return ANSWERS.test(text) ? { role: 'user', text: `Answered: ${text}` } : undefined
  }
  return undefined
}

/** What the read shows of one event, or `undefined` for events it skips. */
function pieceOf(event: SessionEvent, detail: 'compact' | 'full', pathOf: PathOf | undefined): Piece | undefined {
  if (detail === 'compact') {
    const { role, text } = said(event, pathOf) ?? { role: '', text: '' }
    const tools = event.type !== 'assistant/message' ? []
      : event.data.message.content.flatMap(block => block.type === 'tool-call' && block.name !== QUESTION_TOOL ? [block.name] : [])
    const failed = event.type === 'tool/result' && event.data.message.isError === true
    return text === '' && tools.length === 0 && !failed ? undefined : { ...text !== '' && section(event.seq, role, text), tools, failed }
  }
  if (event.type === 'user/message') {
    const text = messageText(event.data.content), files = attached(event.data.content, pathOf)
    return text === '' && files === '' ? undefined
      : { ...section(event.seq, SPEAKERS[event.data.source.kind] ?? `context (${event.data.source.kind})`, text, files), tools: [], failed: false }
  }
  if (event.type === 'assistant/message') {
    const parts = event.data.message.content.map(block => block.type === 'text' ? block.text
      : block.type === 'tool-call' ? `Tool call \`${block.name}\`:\n${argumentsText(block.arguments)}`
        : block.type === 'reasoning' && 'text' in block && typeof block.text === 'string' && block.text !== '' ? `Reasoning:\n${block.text}` : '')
    return parts.every(part => part === '') ? undefined : { ...section(event.seq, 'assistant', ...parts), tools: [], failed: false }
  }
  if (event.type === 'tool/result') {
    const failed = event.data.message.isError === true
    const { content } = event.data.message
    return { ...section(event.seq, `tool ${failed ? 'error' : 'result'}`, messageText(content), attached(content, pathOf)), tools: [], failed }
  }
  return undefined
}

/**
 * Read a part of the source as Markdown.
 * @param log - the source log.
 * @param request - range, anchor and detail.
 * @param signal - cancellation.
 * @param limits - bounds other than the usual ones.
 * @returns the Markdown answer. When a bound ended the read, it names the seq to go on from.
 */
export async function readSource(log: SourceLog, request: SourceReadRequest, signal: AbortSignal, limits: SourceReadLimits = {}): Promise<string> {
  const detail = request.detail ?? 'compact'
  const last = log.length - 1
  if (last < 0) return 'The source conversation is empty.'
  let anchor: number | undefined
  if (request.around !== undefined) {
    if ('seq' in request.around) anchor = request.around.seq
    else {
      const text = request.around.text, bounds = limits.search ?? SEARCH_BOUNDS
      for await (const event of newestFirst(log, signal, bounds)) {
        if (locate(said(event)?.text ?? '', text) !== undefined) {
          anchor = event.seq
          break
        }
      }
      if (anchor === undefined) {
        return `No message in seq ${Math.max(0, log.length - bounds.maxEvents)}-${last} contains that text. Tool calls and results are not searched: read with detail "full" for them.`
      }
    }
    if (anchor < 0 || anchor > last) return `Seq ${anchor} is outside the source conversation (seq 0-${last}).`
  }
  const through = Math.min(last, request.throughSeq ?? last)
  const from = Math.max(0, request.fromSeq ?? 0)
  if (from > through) return `Nothing to read: fromSeq ${from} is after throughSeq ${through} (the conversation ends at seq ${last}).`
  if (anchor !== undefined && (anchor < from || anchor > through)) return `Seq ${anchor} is outside the requested range ${from}-${through}.`
  const window = new SourceWindow(log, detail, signal, limits.pathOf)
  const range = limits.range ?? RANGE_CHARS
  if (anchor !== undefined) {
    // Half the budget for the anchor and what follows, the rest for what precedes it.
    await window.forward(anchor, through, WINDOW_CHARS / 2)
    await window.backward(anchor - 1, from, WINDOW_CHARS)
  } else if (request.fromSeq !== undefined) {
    await window.forward(from, through, range)
  } else {
    // Without a start the newest events win when not everything fits.
    await window.backward(through, from, range)
  }
  const { lowest, highest } = window.extent(anchor ?? through)
  const notes: string[] = []
  if (window.named) notes.push(OPEN_ATTACHED)
  if (lowest > 0) notes.push(`Earlier events exist: read with throughSeq: ${lowest - 1}.`)
  if (highest < last) notes.push(`Later events exist: read with fromSeq: ${highest + 1}.`)
  return [
    `Source conversation, seq ${lowest}-${highest} of 0-${last} (${detail}${window.wrapped ? `; lines over ${LINE_CHARS} characters are wrapped` : ''}).`,
    window.markdown() || '(No messages in this range.)',
    ...notes,
  ].join('\n\n')
}

/** Pieces gathered under one budget of characters, with the seq range they cover. */
class SourceWindow {
  readonly #log: SourceLog
  readonly #detail: 'compact' | 'full'
  readonly #signal: AbortSignal
  readonly #pathOf: PathOf
  readonly #pieces = new Map<number, Piece>()
  #used = 0
  #lowest = Number.POSITIVE_INFINITY
  #highest = Number.NEGATIVE_INFINITY
  /** Whether a long line was wrapped anywhere. */
  wrapped = false
  /** Whether the path of a picture or file was named. */
  named = false

  constructor(log: SourceLog, detail: 'compact' | 'full', signal: AbortSignal, pathOf: PathOf | undefined) {
    this.#log = log
    this.#detail = detail
    this.#signal = signal
    this.#pathOf = block => {
      const path = pathOf?.(block)
      this.named ||= path !== undefined
      return path
    }
  }

  /** Read forward from `start` through `end` while the total stays within `budget` characters. */
  async forward(start: number, end: number, budget: number): Promise<void> {
    for (let page = start; page <= end; page += PAGE) {
      for (const event of await this.#page(page, Math.min(end + 1, page + PAGE))) if (!this.#take(event, budget)) return
    }
  }

  /** Read backward from `start` down to `end` while the total stays within `budget` characters. */
  async backward(start: number, end: number, budget: number): Promise<void> {
    for (let page = start + 1; page > end; page -= PAGE) {
      const events = await this.#page(Math.max(end, page - PAGE), page)
      for (let index = events.length - 1; index >= 0; index--) if (!this.#take(events[index] as SessionEvent, budget)) return
    }
  }

  /** A live log answers from memory, so a long read gives the host a turn between pages. */
  async #page(from: number, to: number): Promise<readonly SessionEvent[]> {
    this.#signal.throwIfAborted()
    if (this.#pieces.size > 0) await setImmediate()
    return this.#log.read(from, to)
  }

  /** Covered seq range; `fallback` when nothing was examined. */
  extent(fallback: number): { lowest: number; highest: number } {
    return this.#lowest > this.#highest ? { lowest: fallback, highest: fallback } : { lowest: this.#lowest, highest: this.#highest }
  }

  /** The pieces in seq order; tool calls between two texts become one line. */
  markdown(): string {
    const out: string[] = []
    let run: { from: number; to: number; names: Map<string, number>; failed: number } | undefined
    const flush = (): void => {
      if (run === undefined) return
      const names = [...run.names].map(([name, n]) => n === 1 ? name : `${name} ×${n}`)
      out.push(`(Tools, #${run.from}${run.to === run.from ? '' : `-${run.to}`}: ${[...names, ...run.failed === 0 ? [] : [`${run.failed} failed`]].join(', ')})`)
      run = undefined
    }
    for (const [seq, piece] of [...this.#pieces].sort(([a], [b]) => a - b)) {
      if (piece.text !== undefined) {
        flush()
        out.push(piece.text)
      }
      if (piece.text !== undefined && piece.tools.length === 0) continue
      run ??= { from: seq, to: seq, names: new Map(), failed: 0 }
      run.to = seq
      for (const name of piece.tools) run.names.set(name, (run.names.get(name) ?? 0) + 1)
      if (piece.failed) run.failed++
    }
    flush()
    return out.join('\n\n')
  }

  /** Add one event; `false` once the budget is spent (the event is not covered). The first piece always fits, however long. */
  #take(event: SessionEvent, budget: number): boolean {
    const piece = pieceOf(event, this.#detail, this.#pathOf)
    if (piece !== undefined) {
      // As `markdown` writes it: a blank line after each part, and at most 44 characters around the tool names of one.
      const size = (piece.text === undefined ? 0 : piece.text.length + 2)
        + (piece.tools.length === 0 && !piece.failed ? 0 : piece.tools.reduce((sum, name) => sum + name.length + 2, 44))
      if (this.#pieces.size > 0 && this.#used + size > budget) return false
      this.#pieces.set(event.seq, piece)
      this.#used += size
      this.wrapped ||= piece.wrapped === true
    }
    this.#lowest = Math.min(this.#lowest, event.seq)
    this.#highest = Math.max(this.#highest, event.seq)
    return true
  }
}
