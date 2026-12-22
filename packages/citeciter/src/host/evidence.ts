/**
 * Evidence of quotes. Pure functions: decoding the quotes of a sent message (the composer sends a quote as Markdown
 * blockquote lines, DSH `message-quotes` rule), locating rendered-text quotes in raw Markdown, the bounded newest-first
 * search over the source log, and the evidence notice the Topic model receives after the user message.
 */
import { createHash, randomUUID } from 'node:crypto'
import type { ContextFormed, MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { EvidenceClaim, EvidenceRecord } from './feature.ts'

/** Source kind of the evidence notice Citer adds after a user message with quotes. */
export const EVIDENCE_SOURCE = 'citeciter-evidence'

/** One evidence record as logged, with the index of the quote it locates. */
export type LoggedEvidence = EvidenceRecord & { readonly quote: number }

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'citeciter-evidence': {
      kind: 'citeciter-evidence'
      /** The user message whose quotes the records locate. */
      messageId: string
      records: readonly LoggedEvidence[]
    } & ContextFormed
  }
}

/**
 * Text of the `text` blocks of a message, joined by blank lines.
 * @param content - message content blocks.
 * @returns the plain text.
 */
export function messageText(content: readonly { readonly type: string }[]): string {
  const parts: string[] = []
  for (const block of content) {
    if (block.type === 'text' && 'text' in block && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n\n')
}

/**
 * Decoded blockquotes of a text, in order: consecutive lines marked with `>` (up to three leading spaces), markers
 * removed, blank quotes skipped.
 * @param text - message text.
 * @returns the quotes.
 */
export function quotesOf(text: string): string[] {
  const quotes: string[] = []
  for (const match of text.matchAll(/^ {0,3}>[^\r\n]*(?:\r?\n {0,3}>[^\r\n]*)*/gmu)) {
    const quote = match[0].replace(/\r\n?/gu, '\n').replace(/^ {0,3}>[ \t]?/gmu, '').replace(/\s+$/u, '')
    if (quote.trim() !== '') quotes.push(quote)
  }
  return quotes
}

/** Raw text with its comparable projection: `text[i]` came from `raw[map[i]]`. */
interface Projection {
  readonly text: string
  readonly map: readonly number[]
}

/**
 * Project Markdown to the text a reader sees: markup characters and link targets dropped, whitespace collapsed.
 * @param raw - raw Markdown or plain text.
 * @returns the projection with its index map into `raw`.
 */
export function project(raw: string): Projection {
  const skip = new Uint8Array(raw.length)
  // Link and image targets: keep the label, drop `](target)`.
  for (const match of raw.matchAll(/\]\([^)\s]*(?:\s+"[^"]*")?\)/gu)) skip.fill(1, match.index, match.index + match[0].length)
  // Line-leading markup: headings, quotes, list bullets and ordered markers, table pipes are handled below.
  for (const match of raw.matchAll(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d{1,9}[.)][ \t]+)+/gmu)) skip.fill(1, match.index, match.index + match[0].length)
  const text: string[] = []
  const map: number[] = []
  let space = true
  for (let index = 0; index < raw.length; index++) {
    if (skip[index] === 1) continue
    const char = raw[index] as string
    if ('*_`~[]!|<>'.includes(char)) continue
    if (/\s/u.test(char)) {
      if (!space) {
        text.push(' ')
        map.push(index)
        space = true
      }
      continue
    }
    text.push(char)
    map.push(index)
    space = false
  }
  if (text.at(-1) === ' ') {
    text.pop()
    map.pop()
  }
  return { text: text.join(''), map }
}

/** A located quote: offsets into the raw text, end exclusive. */
export interface TextSpan {
  readonly start: number
  readonly end: number
}

/**
 * Locate a quote copied from rendered text inside raw Markdown.
 * @param raw - the raw message text.
 * @param quote - the quote as the user sent it.
 * @returns the first raw span whose projection equals the quote's, or `undefined`.
 */
export function locate(raw: string, quote: string): TextSpan | undefined {
  const needle = project(quote).text
  if (needle.length === 0) return undefined
  const haystack = project(raw)
  const at = haystack.text.indexOf(needle)
  if (at < 0) return undefined
  const start = haystack.map[at] as number
  const end = (haystack.map[at + needle.length - 1] as number) + 1
  return { start, end }
}

/**
 * Short content hash of a quoted span, so a reader can check the source still says the same.
 * @param text - the raw span.
 * @returns the first 16 hex digits of its SHA-256.
 */
export function spanHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

/** Readable message of one source event: who wrote it and its text. */
export interface SourceMessage {
  readonly seq: number
  readonly role: 'user' | 'assistant'
  readonly messageId: string
  readonly text: string
}

/**
 * The human or assistant message an event carries, as the chat shows it.
 * @param event - one source event.
 * @returns the message, or `undefined` for events the chat does not show as text.
 */
export function sourceMessageOf(event: SessionEvent): SourceMessage | undefined {
  if (event.type === 'user/message') {
    if (event.data.source.kind !== 'user') return undefined
    const text = messageText(event.data.content)
    return text === '' ? undefined : { seq: event.seq, role: 'user', messageId: event.data.id, text }
  }
  if (event.type === 'assistant/message') {
    const message = event.data.message
    const text = messageText(message.content)
    return text === '' ? undefined : { seq: event.seq, role: 'assistant', messageId: message.id, text }
  }
  return undefined
}

/** A source log read in bounded windows. */
export interface SourceLog {
  /** Number of events; the next event's seq. */
  readonly length: number
  /**
   * Read a half-open window of events.
   * @param from - first seq.
   * @param to - seq after the last.
   * @returns the events in order.
   */
  read(from: number, to: number): Promise<readonly SessionEvent[]>
}

/** Bounds of one newest-first search. */
export interface SearchBounds {
  /** Events per read. */
  readonly page: number
  /** Most events examined. */
  readonly maxEvents: number
}

/** Default bounds: at most 4096 events, read 128 at a time. */
export const SEARCH_BOUNDS: SearchBounds = { page: 128, maxEvents: 4096 }

/**
 * Walk a source log newest first in bounded pages.
 * @param log - the source log.
 * @param signal - cancellation.
 * @param bounds - page size and event cap.
 * @yields events from the newest backwards.
 */
export async function* newestFirst(log: SourceLog, signal: AbortSignal, bounds: SearchBounds = SEARCH_BOUNDS): AsyncGenerator<SessionEvent> {
  const floor = Math.max(0, log.length - bounds.maxEvents)
  for (let to = log.length; to > floor; to -= bounds.page) {
    signal.throwIfAborted()
    const events = await log.read(Math.max(floor, to - bounds.page), to)
    for (let index = events.length - 1; index >= 0; index--) yield events[index] as SessionEvent
  }
}

/** Where a chat quote was found. */
export interface ChatEvidence extends EvidenceRecord {
  readonly kind: 'chat'
  /** Older notices only carry the source event sequence. */
  readonly messageId?: string
  readonly seq: number
  readonly role: 'user' | 'assistant'
  readonly start: number
  readonly end: number
  readonly hash: string
}

/**
 * Resolve chat evidence by bounded literal search in the source log, newest message first. When the client named the
 * message, that message is tried first.
 * @param log - the source log.
 * @param quote - the quoted text.
 * @param messageId - the message the selection came from, when known.
 * @param signal - cancellation.
 * @param bounds - search bounds.
 * @returns the location, or `undefined` when the quote is not in the searched window.
 */
export async function resolveChatEvidence(
  log: SourceLog,
  quote: string,
  messageId: string | undefined,
  signal: AbortSignal,
  bounds: SearchBounds = SEARCH_BOUNDS,
): Promise<ChatEvidence | undefined> {
  let fallback: ChatEvidence | undefined
  for await (const event of newestFirst(log, signal, bounds)) {
    const message = sourceMessageOf(event)
    if (message === undefined) continue
    const span = locate(message.text, quote)
    if (span === undefined) continue
    const found: ChatEvidence = {
      kind: 'chat', seq: message.seq, messageId: message.messageId, role: message.role, start: span.start, end: span.end,
      hash: spanHash(message.text.slice(span.start, span.end)),
    }
    if (messageId === undefined || message.messageId === messageId) return found
    fallback ??= found
  }
  return fallback
}

/**
 * Model-facing line of a chat location.
 * @param evidence - the location.
 * @returns one line.
 */
export function chatLocation(evidence: ChatEvidence): string {
  return `source conversation, ${evidence.role} message at seq ${evidence.seq}, characters ${evidence.start}-${evidence.end} (sha256 ${evidence.hash})`
}

/**
 * The evidence notice for one user message: one line per quote, then the structured records in its source.
 * @param messageId - the user message the notice follows.
 * @param quotes - the message's quotes.
 * @param claims - located quotes.
 * @returns the notice message, committed as a non-user `user/message` and reconstructable from the log.
 */
export function evidenceNotice(messageId: string, quotes: readonly string[], claims: readonly EvidenceClaim[]): UserMessage {
  const byQuote = new Map(claims.map(claim => [claim.quote, claim]))
  const lines = quotes.map((_quote, index) => {
    const claim = byQuote.get(index)
    return `- Quote ${index + 1}: ${claim === undefined ? 'not located in the source conversation; treat it as unverified' : claim.location}`
  })
  const located = claims.length
  const text = [
    'Citer evidence for the quotes in the user message above:',
    ...lines,
    claims.some(claim => claim.record.kind === 'chat') ? 'Use read_source_session with aroundSeq to read the surrounding conversation.' : '',
  ].filter(line => line !== '').join('\n')
  return {
    id: randomUUID() as MessageId,
    role: 'user',
    content: [{ type: 'text', text }],
    source: {
      kind: EVIDENCE_SOURCE,
      form: 'notice',
      summary: `${located} of ${quotes.length} quote${quotes.length === 1 ? '' : 's'} located`,
      messageId,
      records: claims.map(claim => ({ ...claim.record, quote: claim.quote })),
    },
  }
}

/**
 * Evidence records of a logged evidence notice.
 * @param event - any Topic log event.
 * @returns the records, or `undefined` when the event is not an evidence notice.
 */
export function evidenceRecordsOf(event: SessionEvent): readonly LoggedEvidence[] | undefined {
  if (event.type !== 'user/message' || event.data.source.kind !== EVIDENCE_SOURCE) return undefined
  const records = (event.data.source as { records?: unknown }).records
  return Array.isArray(records) ? records as LoggedEvidence[] : []
}
