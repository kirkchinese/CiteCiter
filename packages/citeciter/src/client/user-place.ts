/**
 * Where the user is working: the selection and the focused element. A draft that lands late (its Topic had to open first)
 * must not take either from someone who selected or started typing elsewhere since the click, because DSH's composer
 * focuses itself on every insert and his new selection, and with it DSH's selection pill, would vanish.
 */

/** The selection and focus at one moment. */
export interface UserPlace {
  readonly range: Range | undefined
  readonly active: Element | null
}

/** The parts of `Document` read here; tests pass a fake. */
export type PlaceDocument = Pick<Document, 'getSelection' | 'activeElement' | 'body'>

/**
 * Read the selection and focus now.
 * @param doc - the page document.
 * @returns a copy of the first non-collapsed range, and the focused element.
 */
export function placeOf(doc: PlaceDocument): UserPlace {
  const selection = doc.getSelection()
  const range = selection !== null && selection.rangeCount > 0 && !selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : undefined
  return { range, active: doc.activeElement }
}

const same = (a: Range, b: Range): boolean => a.startContainer === b.startContainer && a.startOffset === b.startOffset
  && a.endContainer === b.endContainer && a.endOffset === b.endOffset

const editable = (element: Element | null): boolean => element !== null && ((element as HTMLElement).isContentEditable === true
  || element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.tagName === 'SELECT')

/**
 * Whether the user started something else since `before`: a new selection, or focus in another field.
 * @param before - the place at the click.
 * @param now - the place at landing.
 * @returns the place to give back after the insert, or `undefined` when the draft may take focus.
 */
export function busySince(before: UserPlace, now: UserPlace): UserPlace | undefined {
  const selected = now.range !== undefined && (before.range === undefined || !same(before.range, now.range))
  const typing = editable(now.active) && now.active !== before.active
  return selected || typing ? now : undefined
}

/**
 * Give the user back his selection and focus after an insert moved them.
 * @param doc - the page document.
 * @param place - what `busySince` returned.
 */
export function restorePlace(doc: PlaceDocument, place: UserPlace): void {
  const active = place.active as HTMLElement | null
  if (active !== null && active !== doc.body) { if (doc.activeElement !== active) active.focus({ preventScroll: true }) }
  else (doc.activeElement as HTMLElement | null)?.blur?.()
  if (place.range === undefined) return
  const selection = doc.getSelection()
  if (selection === null) return
  selection.removeAllRanges()
  selection.addRange(place.range)
}
