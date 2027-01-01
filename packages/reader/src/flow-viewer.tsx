import { createElement, memo, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import type { Nodes } from 'mdast'
import { decodeString } from 'micromark-util-decode-string'
import { anchor, flowSelection } from './anchor.ts'
import type { FlowBlock, FlowBook } from './flow.ts'
import type { Anchor, Flow, Span } from './model.ts'
import { asError, destination, useRows, useSelectionEmitter, type ReaderProps } from './window.ts'
import { boundary } from './text.ts'

export interface FlowViewerProps extends ReaderProps {
  book: FlowBook
  /** Keep this callback stable to avoid re-typesetting. Use a bounded renderer with no trusted commands or network. */
  renderMath?(tex: string, display: boolean): ReactNode
}

/** Only render an allowlisted tree. Never run raw HTML or request embedded URLs. */
function markup(block: FlowBlock, renderMath: FlowViewerProps['renderMath'], highlights: Span[]) {
  function leaf(start: number, end: number, value: ReactNode, atomic = false): ReactNode {
    const match = highlights.find(s => s.start < end && s.end > start)
    if (match) {
      if (atomic || typeof value !== 'string') value = <mark>{value}</mark>
      else {
        const a = Math.max(match.start - start, 0), b = Math.min(end, match.end) - start
        value = <>{value.slice(0, a)}<mark>{value.slice(a, b)}</mark>{value.slice(b)}</>
      }
    }
    return <span key={start} data-start={start} data-end={end} data-atom={atomic || undefined}>{value}</span>
  }
  function node(n: Nodes, depth: number): ReactNode {
    const start = n.position!.start.offset! - block.absoluteStart
    const end = n.position!.end.offset! - block.absoluteStart
    const raw = block.text.slice(start, end)
    const literal = () => leaf(start, end, raw)
    if (depth > 48) return literal()
    const children = () => 'children' in n ? n.children.map(child => node(child, depth + 1)) : null
    switch (n.type) {
      case 'heading': return createElement(`h${n.depth}`, { key: start }, children())
      case 'paragraph': return <p key={start}>{children()}</p>
      case 'strong': return <strong key={start}>{children()}</strong>
      case 'emphasis': return <em key={start}>{children()}</em>
      case 'delete': return <del key={start}>{children()}</del>
      case 'blockquote': return <blockquote key={start}>{children()}</blockquote>
      case 'list': return n.ordered ? <ol key={start} start={n.start ?? 1}>{children()}</ol> : <ul key={start}>{children()}</ul>
      case 'listItem': return <li key={start}>{n.checked != null && <input type="checkbox" disabled checked={n.checked} />}{children()}</li>
      case 'table': return <table key={start}><tbody>{children()}</tbody></table>
      case 'tableRow': return <tr key={start}>{children()}</tr>
      case 'tableCell': return <td key={start}>{children()}</td>
      case 'thematicBreak': return <hr key={start} />
      case 'break': return <br key={start} />
      case 'link': case 'linkReference': case 'footnoteDefinition': return <span key={start}>{children()}</span>
      case 'image': case 'imageReference': {
        const at = raw.indexOf(n.alt ?? '', 2)
        return n.alt && at === 2 ? leaf(start + at, start + at + n.alt.length, n.alt) : null
      }
      case 'definition': return null
      case 'inlineMath': case 'math': {
        const display = n.type === 'math'
        let value: ReactNode = <code>{n.value}</code>
        if (renderMath && n.value.length <= 4096) {
          try { value = renderMath(n.value, display) } catch (invalidMath) { /* Keep escaped TeX. */ }
        }
        return leaf(start, end, value, true)
      }
      case 'inlineCode': case 'code': {
        const skip = n.type === 'inlineCode' ? /^`+/u.exec(raw)?.[0].length ?? 0 : /^(?:`{3,}|~{3,})[^\r\n]*(?:\r\n?|\n)/u.exec(raw)?.[0].length ?? 0
        const at = raw.indexOf(n.value, skip)
        const content = at < 0 ? literal() : leaf(start + at, start + at + n.value.length, n.value)
        return n.type === 'code' ? <pre key={start}><code>{content}</code></pre> : <code key={start}>{content}</code>
      }
      case 'text': {
        if (raw === n.value) return literal()
        const leaves: ReactNode[] = []
        let cursor = 0, decoded = ''
        for (const m of raw.matchAll(/\\[!-/:-@[-`{-~]|&(?:#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/giu)) {
          const value = decodeString(m[0])
          if (m.index > cursor) leaves.push(leaf(start + cursor, start + m.index, raw.slice(cursor, m.index)))
          leaves.push(leaf(start + m.index, start + m.index + m[0].length, value, true))
          decoded += raw.slice(cursor, m.index) + value
          cursor = m.index + m[0].length
        }
        if (decoded + raw.slice(cursor) !== n.value) return literal()
        if (cursor < raw.length) leaves.push(leaf(start + cursor, end, raw.slice(cursor)))
        return leaves
      }
      default: return literal()
    }
  }
  return block.node ? node(block.node, 0) : leaf(0, block.text.length, block.text)
}

const Row = memo(function Row({ book, index, top, measure, renderMath, highlight, pin }: {
  book: FlowBook; index: number; top: number; measure(index: number, h: number): void
  renderMath: FlowViewerProps['renderMath']; highlight: Anchor | undefined; pin(index: number): void
}) {
  const el = useRef<HTMLDivElement>(null)
  const block = useMemo(() => book.block(index), [book, index])
  const content = useMemo(() => markup(block, renderMath,
    highlight?.parts.flatMap(p => p.kind === 'flow' && p.unit === block.unit ? [p.quote] : []) ?? []), [block, renderMath, highlight])
  useLayoutEffect(() => {
    const row = el.current!
    const observer = new ResizeObserver(() => measure(index, row.getBoundingClientRect().height))
    observer.observe(row)
    measure(index, row.getBoundingClientRect().height)
    return () => observer.disconnect()
  }, [index, measure])
  return <div ref={el} data-row={index} data-unit={block.unit} data-line={block.line} style={{ top }}
    onPointerDown={() => pin(index)} className={block.node ? 'cr-block' : 'cr-line'}>{content}</div>
})

function select(root: HTMLElement, range: Range, book: FlowBook): Flow[] {
  const parts: Flow[] = []
  function offset(leaf: HTMLElement, end: boolean) {
    const node = end ? range.endContainer : range.startContainer
    if (leaf.dataset.atom || !leaf.contains(node)) return Number(end ? leaf.dataset.end : leaf.dataset.start)
    const prefix = new Range()
    prefix.selectNodeContents(leaf)
    prefix.setEnd(node, end ? range.endOffset : range.startOffset)
    return Number(leaf.dataset.start) + prefix.toString().length
  }
  let prior: number | undefined
  for (const row of root.querySelectorAll<HTMLElement>('[data-row]')) {
    if (!range.intersectsNode(row)) continue
    const i = Number(row.dataset.row)
    if (prior !== undefined && prior + 1 !== i) throw new Error('Selection exceeds visible window')
    prior = i
    const block = book.block(i)
    const spans: Span[] = []
    for (const leaf of row.querySelectorAll<HTMLElement>('[data-start]')) {
      if (!range.intersectsNode(leaf)) continue
      const start = offset(leaf, false), end = offset(leaf, true)
      if (start >= end) continue
      spans.push({ start, end })
    }
    const part = flowSelection(block, spans)
    if (part) parts.push(part)
  }
  return parts
}

function caretAt(leaf: HTMLElement, local: number): DOMRect {
  if (leaf.dataset.atom) return leaf.getBoundingClientRect()
  const walker = document.createTreeWalker(leaf, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent!.length
    if (local > length) { local -= length; continue }
    const range = new Range()
    range.setStart(node, local); range.collapse(true)
    return range.getClientRects()[0] ?? leaf.getBoundingClientRect()
  }
  return leaf.getBoundingClientRect()
}

/** Called only on debounced save, not per scroll. Find the first visible source offset even in a wrapped paragraph. */
function visibleOffset(root: HTMLElement, index: number): number | undefined {
  const top = root.getBoundingClientRect().top
  for (const leaf of root.querySelectorAll<HTMLElement>(`[data-row="${index}"] [data-start]`)) {
    if (leaf.getBoundingClientRect().bottom <= top) continue
    const start = Number(leaf.dataset.start)
    if (leaf.dataset.atom || leaf.getBoundingClientRect().top >= top) return start
    const text = leaf.textContent!
    let lo = 0, hi = Math.max(0, text.length - 1)
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (caretAt(leaf, mid).bottom > top) hi = mid
      else lo = mid + 1
    }
    return start + (boundary(text, lo) ? lo : lo - 1)
  }
  return undefined
}

/** Fixed-size virtual window with exact original-source offsets for every selectable leaf, including math. */
export function FlowViewer(props: FlowViewerProps) {
  const { book } = props
  const dest = destination(props)
  const index = typeof dest?.unit === 'string' ? book.index(dest.unit) : -1
  const highlight = dest && 'anchor' in dest ? dest.anchor : undefined
  const text = book.format === 'text' || book.fallback
  const state = useRows(props, book.length, text ? 24 : 60, text ? 300 : 100, text ? 10 : 4, index, dest?.yFraction ?? 0,
    i => book.unit(i), 'fit', 0, book, visibleOffset)
  const emit = useSelectionEmitter(props.onSelection)
  function capture() {
    state.setPin(undefined)
    const selection = window.getSelection(), root = state.scroller.current
    if (!root || selection?.isCollapsed || !selection?.rangeCount) return emit()
    const range = selection.getRangeAt(0)
    if (!root.contains(range.commonAncestorContainer)) return
    try {
      const parts = select(root, range, book)
      if (parts.length) emit(anchor(props.edition, parts))
    } catch (error) { props.onError?.(asError(error)) }
  }
  const revealed = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    const root = state.scroller.current!
    if (props.target?.revision === revealed.current) return
    if (!highlight && dest && 'offset' in dest && dest.offset !== undefined) {
      for (const leaf of root.querySelectorAll<HTMLElement>(`[data-row="${index}"] [data-start]`)) {
        const start = Number(leaf.dataset.start)
        if (start > dest.offset || Number(leaf.dataset.end) <= dest.offset) continue
        root.scrollTop += caretAt(leaf, dest.offset - start).top - root.getBoundingClientRect().top
        revealed.current = props.target?.revision
        break
      }
      return
    }
    if (!highlight) return
    const mark = root.querySelector('mark')
    if (!mark) return
    const delta = mark.getBoundingClientRect().top - root.getBoundingClientRect().top
    if (delta > root.clientHeight * 0.8 || delta < 0) root.scrollTop += delta - root.clientHeight / 3
    revealed.current = props.target?.revision
  })
  return <div ref={state.scroller} className="cr-reader cr-flow" tabIndex={0} role="region" aria-label={props.ariaLabel ?? props.edition.title}
    onScroll={state.scroll} onKeyDown={state.key} onPointerUp={capture} onKeyUp={capture} onPointerCancel={() => state.setPin(undefined)}>
    {book.fallback && <span role="status" className="cr-warning">Markdown size limit · source view</span>}
    <div className="cr-track" style={{ height: state.heights.top(book.length) }}>
      {state.rows.map(i => <Row key={i} book={book} index={i} top={state.heights.top(i)} highlight={highlight} renderMath={props.renderMath}
        measure={state.measure} pin={state.setPin} />)}
    </div>
  </div>
}
