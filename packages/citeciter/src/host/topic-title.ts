/**
 * Local Topic titles (product rule 11): what the user quoted, else his first message, cut to a readable title. They
 * stand until the user names the Topic or the host's title model writes one, and they never call a model.
 */
import { quotesOf } from './evidence.ts'

/** Longest local title, in display columns (a wide CJK character counts two). */
const TITLE_COLUMNS = 48

/** Wide characters: Hangul, CJK, compatibility forms, fullwidth forms. */
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u

/** Leading tokens that name a thing instead of saying something: Session ids, UUIDs, hashes, URLs and paths. */
const NOISE = [
  /^(?:session-)?[0-9a-f]{8}(?:-[0-9a-f]{1,12}){0,4}(?!\w)/iu,
  /^[0-9a-f]{16,}(?!\w)/iu,
  /^[a-z][a-z0-9+.-]*:\/\/\S+/iu,
  /^(?:~|\.{1,2}|[a-z]:)?[\\/]\S*/iu,
  /^[\w.@-]+(?:[\\/][\w.@-]+){2,}[\\/]?/u,
  /^[\w.@-]+[\\/][\w.@-]+\.\w{1,8}\b/u,
]

/** Separators left behind a stripped token. */
const SEPARATORS = /^[\s:：,，;；、.。|\-—–()（）]+/u

/** Header line of a reader quote (`reader/evidence.ts`): citation id, document alias, location, then the document title. */
const CITATION = /^\s*\[cite:C[\w-]{16}\] doc="D[\da-f]{8}" · [^·\n]+ · /u

/**
 * A shell line: a prompt sign, a tool name with any argument, or a command that is also an English word ("make",
 * "go", "cat") followed by an option or a file argument.
 */
const COMMAND = /^(?:\$\s|#!|(?:sudo|git|pnpm|npm|npx|yarn|deno|python3?|pip3?|docker|kubectl|cargo|dsh|pwsh|powershell|curl|wget|ssh|scp|mkdir)\s+\S|(?:node|bun|uv|cd|ls|cat|rm|mv|cp|make|go|bash|sh)\s+(?:-|\S*[./\\=~]))/u

function columns(text: string): number {
  let width = 0
  for (const char of text) width += WIDE.test(char) ? 2 : 1
  return width
}

/** HTML a model or a page writes into Markdown; any other word in angle brackets, such as `List<String>`, is text. */
const TAG = /<\/?(?:a|b|br|code|del|details|div|em|font|h[1-6]|hr|i|img|kbd|li|mark|ol|p|small|span|strong|sub|summary|sup|table|td|th|tr|u|ul)(?:\s+[\w-]+="[^"]*")*\s*\/?>/gu

/** Emphasis and HTML of a line outside its code spans. */
function unmarked(text: string): string {
  return text
    .replace(TAG, '')
    .replace(/<(https?:\/\/[^\s<>]+)>/gu, '$1')
    .replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/gu, '$2')
    .replace(/(?<![\w)*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w(*])/gu, '$1')
    .replace(/(?<![\p{L}\p{N}_])_(?=\S)([^_]*[^\s_])_(?![\p{L}\p{N}_])/gu, '$1')
    // Half a pair, where the quote began or ended inside the bold words; `2**3` has both sides.
    .replace(/(?<![\w)])\*\*|\*\*(?![\w(])/gu, '')
}

/**
 * A line of Markdown as a reader sees it. Only what is markup goes: the signs of formulas and code stay, because
 * "ε0" for "ε>0" or "n = 1" for "n != 1" says something else. `project()` drops them all, which is right for finding
 * a quote and wrong for showing it.
 */
function plain(raw: string): string {
  let line = raw
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>(?![\d=])[ \t]?|[-*+][ \t]+|\d{1,9}[.)][ \t]+)+/u, '')
    .replace(/!?\[([^\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)/gu, '$1')
  // A table row has spaces inside its outer bars, |f(x)−L| has none.
  if (/^\s*\|\s.*\s\|\s*$/u.test(line)) line = line.trim().slice(1, -1).replace(/\s\|(?=\s)/gu, ' ')
  return line.split(/(`+[^`]+`+)/u).map((part, i) => i % 2 === 1 ? part.replaceAll('`', '') : unmarked(part)).join('').replace(/\s+/gu, ' ').trim()
}

/** The prefix of `text` that fits in `limit` columns. */
function fit(text: string, limit: number): string {
  let width = 0
  let end = 0
  for (const char of text) {
    width += WIDE.test(char) ? 2 : 1
    if (width > limit) break
    end += char.length
  }
  return text.slice(0, end)
}

/** Cut a line at its first sentence, then at a clause or word break, so the title reads as a phrase. */
function cut(line: string): string {
  // The factorial of "n! grows" ends no sentence.
  const sentence = /[。！？?；;]|(?<=\p{L}{2})!|\.(?=\s|$)/u.exec(line)
  let text = line
  if (sentence !== null && columns(line.slice(0, sentence.index)) >= 4) text = line.slice(0, sentence.index + (/[!?！？]/u.test(sentence[0]) ? 1 : 0))
  text = text.trim()
  if (columns(text) <= TITLE_COLUMNS) return text
  const head = fit(text, TITLE_COLUMNS - 1)
  const breaks = [...head.matchAll(/[，,、：:）)]|\s/gu)].map(match => match.index).filter(index => columns(head.slice(0, index)) >= TITLE_COLUMNS / 2)
  const end = breaks.at(-1)
  return `${(end === undefined ? head : head.slice(0, end)).trimEnd()}…`
}

/** Strip leading noise tokens; `noise` collects them for the last resort. */
function strip(line: string, noise: string[]): string {
  let rest = line
  for (;;) {
    const match = NOISE.map(pattern => pattern.exec(rest)).find(found => found !== null)
    if (!match) return rest
    noise.push(match[0])
    rest = rest.slice(match[0].length).replace(SEPARATORS, '')
  }
}

/** A short name for a noise token: the host of a URL, the last path segment, or the head of an id. */
function shortName(token: string): string {
  const url = /^[a-z][a-z0-9+.-]*:\/\/([^/\s]+)/iu.exec(token)
  if (url) return url[1] as string
  if (!/[\\/]/u.test(token)) return token.length > 16 ? `${token.slice(0, 16)}…` : token
  return token.split(/[\\/]/u).filter(Boolean).at(-1) ?? token
}

/**
 * A readable title from free text: the first line that says something, without Markdown markers, code blocks, shell
 * commands or leading ids, paths and URLs, cut at its first sentence and at most 24 CJK or 48 Latin columns.
 * @param text - a quote or a message.
 * @returns the title; empty only for blank text.
 */
export function excerptTitle(text: string): string {
  const noise: string[] = []
  let fenced = false
  let command: string | undefined
  let cited: string | undefined
  for (const raw of text.split(/\r?\n/u)) {
    if (/^\s*(?:```|~~~)/u.test(raw)) {
      fenced = !fenced
      continue
    }
    if (fenced || raw.trim() === '') continue
    // The quoted words follow the header; the header's document title is only the last resort.
    if (CITATION.test(raw)) {
      cited ??= plain(raw.replace(CITATION, ''))
      continue
    }
    const line = plain(raw)
    if (COMMAND.test(line.trimStart())) {
      command ??= line.trim()
      continue
    }
    const rest = strip(line, noise)
    if (/\p{L}/u.test(rest)) return cut(rest)
  }
  if (cited) return cut(cited)
  const token = noise[0]
  if (token !== undefined) return cut(shortName(token))
  return command === undefined ? '' : cut(command)
}

/**
 * The local title of a Topic from its first message: the first quote the user sent, else the message itself.
 * @param text - text of the first user message.
 * @returns the title; empty only for blank text.
 */
export function messageTitle(text: string): string {
  const quote = quotesOf(text)[0]
  const quoted = quote === undefined ? '' : excerptTitle(quote)
  return quoted || excerptTitle(text.replace(/^ {0,3}>.*$/gmu, ''))
}

/**
 * Whether a local title should be replaced by a better local one: it is empty or only an id, a path or a URL.
 * @param title - a stored excerpt title.
 * @returns `true` when the title names nothing a reader can use.
 */
export function poorTitle(title: string): boolean {
  const noise: string[] = []
  return !/\p{L}/u.test(strip(title.trim(), noise)) && !(noise.length === 0 && title.trim() !== '')
}
