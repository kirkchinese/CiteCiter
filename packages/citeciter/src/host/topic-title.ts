/** Titles of new Topics, taken from their excerpt (product rule 11). */
import { project } from './evidence.ts'

/** Longest excerpt title, in display columns (a wide CJK character counts two). */
const TITLE_COLUMNS = 80

/** Wide characters: Hangul, CJK, compatibility forms, fullwidth forms. */
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u

/**
 * Title of a new Topic from its excerpt: the first non-blank line with Markdown markers dropped, at most 40 CJK or
 * 80 Latin characters.
 * @param text - the quoted text.
 * @returns the title, possibly empty.
 */
export function excerptTitle(text: string): string {
  const line = project(text.split(/\r?\n/u).find(candidate => candidate.trim() !== '') ?? '').text
  let columns = 0
  let end = 0
  for (const char of line) {
    const width = WIDE.test(char) ? 2 : 1
    if (columns + width > TITLE_COLUMNS) return `${line.slice(0, end).trimEnd()}…`
    columns += width
    end += char.length
  }
  return line
}
