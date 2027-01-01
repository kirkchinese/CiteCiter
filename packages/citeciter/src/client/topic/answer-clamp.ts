/**
 * A drag in a Topic that starts or ends just outside an answer (in the gap above its first line, on its action row or
 * usage line, in the composer) gives DSH a selection that leaves the answer's text source, and DSH then shows no
 * selection pill at all. Citer moves such an end to the answer's first or last text position before DSH reads the
 * selection, when the selection touches exactly one answer. Everything else stays as DSH has it.
 */

/** Where one end of a selection lies: inside text source `inside`, or in the gap before source `gap` (after all: the count). */
export type SelectionEnd = { readonly inside: number } | { readonly gap: number }

/** Which end moves to which edge of source `source`. */
export interface ClampPlan {
  readonly source: number
  readonly anchor?: 'start' | 'end' | undefined
  readonly focus?: 'start' | 'end' | undefined
}

/** Position on one axis: gap g is 2g, source i is 2i + 1. */
const coordinate = (end: SelectionEnd): number => 'inside' in end ? 2 * end.inside + 1 : 2 * end.gap

/**
 * The pure rule.
 * @param anchor - where the selection started.
 * @param focus - where it ends now.
 * @param answers - per source in document order, whether it is an answer (not the user's own message).
 * @returns what to move, or `undefined` when the selection touches no answer, more than one source, or already lies inside.
 */
export function clampPlan(anchor: SelectionEnd, focus: SelectionEnd, answers: readonly boolean[]): ClampPlan | undefined {
  const a = coordinate(anchor), f = coordinate(focus)
  const low = Math.min(a, f), high = Math.max(a, f)
  const touched: number[] = []
  for (let i = 0; i < answers.length; i++) if (low <= 2 * i + 1 && 2 * i + 1 <= high) touched.push(i)
  if (touched.length !== 1) return undefined
  const source = touched[0]!
  if (!answers[source]) return undefined
  const edge = (end: SelectionEnd, at: number): 'start' | 'end' | undefined => 'inside' in end ? undefined : at < 2 * source + 1 ? 'start' : 'end'
  const plan = { source, anchor: edge(anchor, a), focus: edge(focus, f) }
  return plan.anchor === undefined && plan.focus === undefined ? undefined : plan
}

/** KaTeX's visible half (`.katex-html`) is `aria-hidden` too, and an answer may end with a formula. */
const SKIP = '[data-text-interaction-exclude], button, .katex-mathml, [aria-hidden="true"]:not(.katex-html), [hidden]'

/** First or last visible text position of a source. */
function edgeOf(source: Element, at: 'start' | 'end'): [Node, number] | undefined {
  const walker = source.ownerDocument.createTreeWalker(source, NodeFilter.SHOW_TEXT)
  let found: [Node, number] | undefined
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = (node as Text).data
    if (text.trim() === '' || node.parentElement?.closest(SKIP)) continue
    if (at === 'start') return [node, text.length - text.trimStart().length]
    found = [node, text.trimEnd().length]
  }
  return found
}

/**
 * Apply the rule to the page's selection inside one Topic container.
 * @param selection - the document selection, right after a pointer gesture in `root`.
 * @param root - Citer's Topic container.
 * @returns whether the selection was moved.
 */
export function clampToAnswer(selection: Selection, root: Element): boolean {
  const { anchorNode, focusNode } = selection
  if (selection.rangeCount !== 1 || selection.isCollapsed || anchorNode === null || focusNode === null) return false
  if (!root.contains(anchorNode) || !root.contains(focusNode)) return false
  const sources = [...root.querySelectorAll('[data-text-interaction-source]')]
  const probe = root.ownerDocument.createRange()
  const where = (node: Node, offset: number): SelectionEnd => {
    let gap = 0
    for (const [i, source] of sources.entries()) {
      if (source.contains(node)) return { inside: i }
      probe.selectNode(source)
      if (probe.comparePoint(node, offset) > 0) gap = i + 1
    }
    return { gap }
  }
  const plan = clampPlan(where(anchorNode, selection.anchorOffset), where(focusNode, selection.focusOffset),
    sources.map(source => !source.hasAttribute('data-message-bubble')))
  if (plan === undefined) return false
  const source = sources[plan.source]!
  const anchor = plan.anchor === undefined ? [anchorNode, selection.anchorOffset] as const : edgeOf(source, plan.anchor)
  const focus = plan.focus === undefined ? [focusNode, selection.focusOffset] as const : edgeOf(source, plan.focus)
  if (anchor === undefined || focus === undefined) return false
  selection.setBaseAndExtent(anchor[0], anchor[1], focus[0], focus[1])
  return true
}
