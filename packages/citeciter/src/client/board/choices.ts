/** How the answers of one question stand in the card, measured instead of guessed: the card's width and the font are the reader's. */

/** What the fit needs of the row of choices; the style of `data-columns` makes equal columns of it. */
export interface ChoiceRow {
  readonly offsetHeight: number
  readonly children: ArrayLike<unknown>
  readonly dataset: Record<string, string | undefined>
}

/**
 * Short answers share one row at their own widths. Anything that needs more goes into equal columns, unless the
 * columns would be the taller card: every row of it is taken from the board above.
 */
export function fitChoices(row: ChoiceRow): void {
  delete row.dataset.columns
  const own = row.offsetHeight
  const first = row.children[0] as HTMLElement | undefined, last = row.children[row.children.length - 1] as HTMLElement | undefined
  if (first === undefined || last === undefined || last.offsetTop < first.offsetTop + first.offsetHeight) return
  row.dataset.columns = ''
  if (row.offsetHeight > own) delete row.dataset.columns
}
