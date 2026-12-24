/**
 * Keep inline formulas with the punctuation that touches them. A rendered formula is an atomic inline box, and
 * Chromium may break a line right before or after one whatever the characters around it say (a word joiner does not
 * help), so `；` or `）` would start a line alone. Only a no-wrap box around the formula and that punctuation holds.
 */

/** Punctuation that must not start a line after a formula. */
export const CLOSING: ReadonlySet<string> = new Set([...'，。；：、！？）】」』”’》,.;:!?)'])
/** Punctuation that must not end a line before a formula. */
export const OPENING: ReadonlySet<string> = new Set([...'（【「『“‘《('])

/** How many characters at one end of `text` belong to `set`. */
export function touching(text: string, set: ReadonlySet<string>, fromEnd: boolean): number {
  let n = 0
  while (n < text.length && set.has(text[fromEnd ? text.length - 1 - n : n]!)) n++
  return n
}

/**
 * Wrap each inline KaTeX formula under `root` together with the punctuation touching it in a `<span class>` that
 * does not wrap. Text stays text, so selection and copy see exactly the characters they saw before. The caller owns
 * `root` and must remount its content instead of updating it, because the wrapped nodes are no longer where React
 * put them.
 */
export function glueFormulas(root: Element, className: string): void {
  for (const formula of root.querySelectorAll('.katex')) {
    if (formula.closest('.katex-display') || formula.parentElement?.classList.contains(className)) continue
    const before = formula.previousSibling, after = formula.nextSibling
    const open = before instanceof Text ? touching(before.data, OPENING, true) : 0
    const close = after instanceof Text ? touching(after.data, CLOSING, false) : 0
    if (!open && !close) continue
    const glue = root.ownerDocument.createElement('span')
    glue.className = className
    formula.before(glue)
    if (open) glue.append((before as Text).splitText((before as Text).length - open))
    glue.append(formula)
    if (close) { (after as Text).splitText(close); glue.append(after!) }
  }
}
