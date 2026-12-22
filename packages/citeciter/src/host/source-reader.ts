/**
 * Bounded reads of a source conversation for the Topic model. Reads go through {@link SourceLog} windows and never
 * load more than one page beyond what the answer shows; the output is Markdown with one heading per event seq, capped
 * at {@link SOURCE_READ_LIMIT} bytes, with a cursor to continue.
 */
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { locate, messageText, newestFirst, sourceMessageOf, type SearchBounds, type SourceLog } from './evidence.ts'

/** Largest answer of one read, in UTF-8 bytes. */
export const SOURCE_READ_LIMIT = 24 * 1024

/** Events read per page. */
const PAGE = 64

/** Longest message text shown in compact mode, in characters. */
const COMPACT_TEXT = 2000

/** Longest message text shown in full mode, in characters. */
const FULL_TEXT = 12_000

/** Longest tool argument or result shown in full mode, in characters. */
const FULL_TOOL_TEXT = 4000

/** Input of one read. */
export interface SourceReadRequest {
  /** First seq to show. */
  readonly fromSeq?: number | undefined
  /** Last seq to show. */
  readonly throughSeq?: number | undefined
  /** Center the window on one seq, or on the newest message containing a text. */
  readonly around?: { readonly seq: number } | { readonly text: string } | undefined
  /** `compact` (default) shows messages and one line per tool call; `full` adds tool arguments, results and reasoning. */
  readonly detail?: 'compact' | 'full' | undefined
}

/**
 * Cut a text to a length, marking the cut.
 * @param text - any text.
 * @param max - maximum characters kept.
 * @returns the text, or its head with an omission note.
 */
function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n… (${text.length - max} more characters)`
}

/**
 * Markdown of one event, or `undefined` for events the reader skips.
 * @param event - one source event.
 * @param detail - compact or full.
 * @returns the section text without a trailing newline.
 */
export function formatEvent(event: SessionEvent, detail: 'compact' | 'full'): string | undefined {
  const message = sourceMessageOf(event)
  if (message !== undefined) {
    const text = clip(message.text, detail === 'full' ? FULL_TEXT : COMPACT_TEXT)
    const lines = [`### #${event.seq} ${message.role}`, text]
    if (event.type === 'assistant/message') {
      for (const block of event.data.message.content) {
        if (block.type === 'tool-call') lines.push(detail === 'full' ? `Tool call \`${block.name}\`: ${clip(block.arguments, FULL_TOOL_TEXT)}` : `Tool call \`${block.name}\``)
        else if (block.type === 'reasoning' && detail === 'full' && 'text' in block && typeof block.text === 'string') lines.push(`Reasoning: ${clip(block.text, FULL_TOOL_TEXT)}`)
      }
    }
    return lines.join('\n')
  }
  if (event.type === 'assistant/message') {
    const calls = event.data.message.content.filter(block => block.type === 'tool-call')
    if (calls.length === 0) return undefined
    return [`### #${event.seq} assistant`, ...calls.map(block => (detail === 'full' ? `Tool call \`${block.name}\`: ${clip(block.arguments, FULL_TOOL_TEXT)}` : `Tool call \`${block.name}\``))].join('\n')
  }
  if (event.type === 'tool/result') {
    const text = messageText(event.data.message.content)
    const status = event.data.message.isError === true ? 'error' : 'result'
    if (detail === 'compact') return `### #${event.seq} tool ${status}\n(${text.length} characters)`
    return `### #${event.seq} tool ${status}\n${clip(text, FULL_TOOL_TEXT)}`
  }
  return undefined
}

/** UTF-8 byte length. */
function bytes(text: string): number {
  return Buffer.byteLength(text, 'utf8')
}

/**
 * Read a window of the source as Markdown.
 * @param log - the source log.
 * @param request - range, anchor and detail.
 * @param signal - cancellation.
 * @param bounds - bounds of a text search.
 * @returns the Markdown answer.
 */
export async function readSource(log: SourceLog, request: SourceReadRequest, signal: AbortSignal, bounds?: SearchBounds): Promise<string> {
  const detail = request.detail ?? 'compact'
  const last = log.length - 1
  if (last < 0) return 'The source conversation is empty.'
  let anchor: number | undefined
  if (request.around !== undefined) {
    if ('seq' in request.around) anchor = request.around.seq
    else {
      const text = request.around.text
      for await (const event of newestFirst(log, signal, bounds)) {
        const message = sourceMessageOf(event)
        if (message !== undefined && locate(message.text, text) !== undefined) {
          anchor = event.seq
          break
        }
      }
      if (anchor === undefined) return `No message of the recent source conversation contains that text (searched back from seq ${last}).`
    }
    if (anchor < 0 || anchor > last) return `Seq ${anchor} is outside the source conversation (seq 0-${last}).`
  }
  const through = Math.min(last, request.throughSeq ?? last)
  const from = Math.max(0, request.fromSeq ?? 0)
  if (from > through) return `Nothing to read: fromSeq ${from} is after throughSeq ${through} (the conversation ends at seq ${last}).`
  if (anchor !== undefined && (anchor < from || anchor > through)) return `Seq ${anchor} is outside the requested range ${from}-${through}.`
  const window = new SourceWindow(log, detail, signal)
  if (anchor !== undefined) {
    // Half the budget for the anchor and what follows, the rest for what precedes it.
    await window.forward(anchor, through, (SOURCE_READ_LIMIT - 512) / 2)
    await window.backward(anchor - 1, from, SOURCE_READ_LIMIT - 512)
  } else if (request.fromSeq !== undefined) {
    await window.forward(from, through, SOURCE_READ_LIMIT - 512)
  } else {
    // Without a start, the newest events that fit.
    await window.backward(through, from, SOURCE_READ_LIMIT - 512)
  }
  const { lowest, highest } = window.extent(anchor ?? through)
  const notes: string[] = []
  if (lowest > 0) notes.push(`Earlier events exist: read with throughSeq: ${lowest - 1}.`)
  if (highest < last) notes.push(`Later events exist: read with fromSeq: ${highest + 1}.`)
  return [
    `Source conversation, seq ${lowest}-${highest} of 0-${last} (${detail}).`,
    window.markdown() || '(No messages in this range.)',
    ...notes,
  ].join('\n\n')
}

/** Sections gathered under one byte budget, with the seq range they cover. */
class SourceWindow {
  readonly #log: SourceLog
  readonly #detail: 'compact' | 'full'
  readonly #signal: AbortSignal
  readonly #sections = new Map<number, string>()
  #used = 0
  #lowest = Number.POSITIVE_INFINITY
  #highest = Number.NEGATIVE_INFINITY

  constructor(log: SourceLog, detail: 'compact' | 'full', signal: AbortSignal) {
    this.#log = log
    this.#detail = detail
    this.#signal = signal
  }

  /** Read forward from `start` through `end` while the total stays within `budget` bytes. */
  async forward(start: number, end: number, budget: number): Promise<void> {
    for (let page = start; page <= end; page += PAGE) {
      this.#signal.throwIfAborted()
      for (const event of await this.#log.read(page, Math.min(end + 1, page + PAGE))) {
        if (!this.#take(event, budget)) return
      }
    }
  }

  /** Read backward from `start` down to `end` while the total stays within `budget` bytes. */
  async backward(start: number, end: number, budget: number): Promise<void> {
    for (let page = start + 1; page > end; page -= PAGE) {
      this.#signal.throwIfAborted()
      const events = await this.#log.read(Math.max(end, page - PAGE), page)
      for (let index = events.length - 1; index >= 0; index--) {
        if (!this.#take(events[index] as SessionEvent, budget)) return
      }
    }
  }

  /** Covered seq range; `fallback` when nothing was examined. */
  extent(fallback: number): { lowest: number; highest: number } {
    return this.#lowest > this.#highest ? { lowest: fallback, highest: fallback } : { lowest: this.#lowest, highest: this.#highest }
  }

  /** The sections in seq order. */
  markdown(): string {
    return [...this.#sections.entries()].sort(([a], [b]) => a - b).map(([, section]) => section).join('\n\n')
  }

  /** Add one event; `false` once the budget is spent (the event is not covered). */
  #take(event: SessionEvent, budget: number): boolean {
    const section = formatEvent(event, this.#detail)
    if (section !== undefined) {
      const size = bytes(section) + 2
      if (this.#used + size > budget) return false
      this.#sections.set(event.seq, section)
      this.#used += size
    }
    this.#lowest = Math.min(this.#lowest, event.seq)
    this.#highest = Math.max(this.#highest, event.seq)
    return true
  }
}
