/**
 * Which user messages of a Topic fold: an estimate from the text alone, because Citer never measures DSH's bubble.
 * The estimate assumes the widest seat, so a message folded in the large page is long in the side tab too.
 */

/** A message estimated at more lines than this folds. */
export const FOLD_LINES = 12

/** Width units of one line of the widest bubble: a CJK character counts two, any other character one. */
const LINE_UNITS = 72

/** Width units of one character: wide scripts, full-width forms and emoji take two. */
function units(char: string): number {
  return (char.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1
}

/** DSH's quote rule (dsh-message-quotes): up to three spaces, then `>`. */
const QUOTE_LINE = /^ {0,3}>/u

/**
 * Estimated visual lines of a user message as DSH shows it.
 * A run of quote lines counts one line, because DSH shows a sent quote as one shortened line, and blank lines beside it count none.
 * @param text - the message text, quotes included.
 * @returns the estimated number of lines in the widest seat.
 */
export function visualLines(text: string): number {
  const lines = text.replace(/\r\n?/gu, '\n').split('\n')
  let total = 0
  let quote = false
  for (const line of lines) {
    if (QUOTE_LINE.test(line)) {
      if (!quote) total += 1
      quote = true
      continue
    }
    if (line.trim() === '') {
      // Blank lines right after a quote fold into its separator; elsewhere each one shows.
      if (quote) continue
      total += 1
      continue
    }
    quote = false
    let width = 0
    for (const char of line) width += units(char)
    total += Math.max(1, Math.ceil(width / LINE_UNITS))
  }
  return total
}

/**
 * Text of one durable user message in a Chat node list.
 * @param nodes - the Chat snapshot's nodes, as DSH's Chat source lists them.
 * @param messageId - the message the action row belongs to.
 * @returns its joined text blocks, or `undefined` when the node is not listed.
 */
export function userText(nodes: Iterable<unknown>, messageId: string): string | undefined {
  for (const node of nodes) {
    if (typeof node !== 'object' || node === null) continue
    const { kind, data } = node as { readonly kind?: unknown; readonly data?: unknown }
    if (kind !== 'user' || typeof data !== 'object' || data === null) continue
    const record = data as { readonly messageId?: unknown; readonly content?: unknown }
    if (record.messageId !== messageId || !Array.isArray(record.content)) continue
    let text = ''
    for (const block of record.content as readonly unknown[]) {
      const part = block as { readonly type?: unknown; readonly text?: unknown } | null
      if (part?.type === 'text' && typeof part.text === 'string') text += part.text
    }
    return text
  }
  return undefined
}

/** What the page remembers while it is open: each message's length, once read, and the messages opened by hand. */
export interface FoldMemory {
  /** Whether the message folds; `undefined` while its node is not listed yet. */
  long(key: string, read: () => string | undefined): boolean | undefined
  opened(key: string): boolean
  setOpened(key: string, open: boolean): void
}

/** Create the page's memory; nothing of it is stored. */
export function createFoldMemory(): FoldMemory {
  const lengths = new Map<string, boolean>()
  const open = new Set<string>()
  return {
    long(key, read) {
      const known = lengths.get(key)
      if (known !== undefined) return known
      const text = read()
      if (text === undefined) return undefined
      const long = visualLines(text) > FOLD_LINES
      lengths.set(key, long)
      return long
    },
    opened: key => open.has(key),
    setOpened(key, value) {
      if (value) open.add(key)
      else open.delete(key)
    },
  }
}
