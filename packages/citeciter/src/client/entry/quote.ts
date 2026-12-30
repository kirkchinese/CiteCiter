/** Longest quote `prepare` accepts: a quote is part of the user's message, paid again with every later request of the Topic. */
export const MAX_QUOTE = 20_000

/**
 * The text as quoted: its first MAX_QUOTE characters, and a notice to the user when that is not all of it.
 * The Topic still reaches the rest, because the quote's evidence names the conversation it comes from.
 * @param cut - called once when the text was longer.
 */
export function quoted(text: string, cut: () => void): string {
  if (text.length <= MAX_QUOTE) return text
  cut()
  return text.slice(0, MAX_QUOTE).replace(/[\uD800-\uDBFF]$/u, '')
}
