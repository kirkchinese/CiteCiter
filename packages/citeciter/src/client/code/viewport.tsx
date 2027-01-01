import { memo, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { CodeLine, CodeLook, CodeSide } from '@citeciter/lecture-engine'
import type { CodeFile } from '../../shared/code.ts'
import type { CodeEditorProps } from './contract.ts'
import { Explanation } from './card.tsx'
import { diffRows, lineSpans, selectionOf, shotRows, type Diff, type Selection } from './diff.ts'
import { mapBands, placeCard, ROW } from './geometry.ts'
import { useSize } from './size.ts'
import css from './editor.module.css'

/** A manual selection belongs to the frozen file, not the current shot. Only explicit jumps move the viewport. */
export interface Visit {
  key: string
  side?: CodeSide
  line?: number
  selection?: Selection
  jump?: boolean
}

const OVERSCAN = 6

export interface ViewProps {
  player: CodeEditorProps
  file: CodeFile
  lines: readonly CodeLine[]
  narrow: boolean
  visit: Visit | null
  browse(visit: Visit): void
  next: RefObject<(() => void) | null>
}

const Cell = memo(function Cell({ line, side, dim, ring, cols, selected, gap }: {
  line: CodeLine | undefined
  side: CodeSide
  dim: boolean
  ring: 'one' | 'start' | 'middle' | 'end' | undefined
  cols: CodeLook['cols']
  selected: boolean
  gap: boolean
}) {
  if (!line) return <div aria-hidden="true" className={gap ? css.gap : css.filler} />
  const number = line[side] ?? line.new ?? line.old
  return <div className={css.row} data-line={number} data-side={side} data-kind={line.kind}
    data-dim={dim || undefined} data-ring={ring} data-selected={selected || undefined}>
    <div className={css.source}>
      {lineSpans(line, cols).map((span, i) => <span key={i} data-token={span.token}
        data-changed={span.changed || undefined} data-look={span.underlined || undefined}>{span.text}</span>)}
    </div>
  </div>
})

/** Compress the map once per file or resize; moving the viewport only translates the thumb. */
function Minimap({ diff, height, top, label, go }: { diff: Diff; height: number; top: number; label: string; go(top: number): void }) {
  const { scale, drawing } = useMemo(() => {
    const { scale, bands, thickness } = mapBands(diff.rows, height)
    const paths = { plain: '', add: '', remove: '' }
    for (const { y, width, add, remove } of bands) {
      const line = `M4 ${y + 1}h${width}`
      if (add) paths.add += `${line}M78 ${y + 1}h3`
      if (remove) paths.remove += `${add ? '' : line}M0 ${y + 1}h3`
      if (!add && !remove) paths.plain += line
    }
    return { scale, drawing: <svg aria-hidden="true" viewBox={`0 0 81 ${height}`} preserveAspectRatio="none" strokeWidth={thickness}>
      <path d={paths.plain} stroke="currentColor" opacity=".35" />
      <path d={paths.add} stroke="var(--added-ink)" />
      <path d={paths.remove} stroke="var(--removed-ink)" />
    </svg> }
  }, [diff, height])
  const thumb = Math.min(height, height * scale / ROW)
  return <div className={css.map} title={label} onPointerDown={event => {
    event.currentTarget.setPointerCapture(event.pointerId)
    go((event.clientY - event.currentTarget.getBoundingClientRect().top) * ROW / scale - height / 2)
  }} onPointerMove={event => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) go(event.nativeEvent.offsetY * ROW / scale - height / 2)
  }}>
    {drawing}<div style={{ top: top * scale / ROW, height: thumb }} />
  </div>
}

/** One native scroll surface for both columns. Only the window plus a small overscan is committed to the DOM. */
export function Viewport({ player, file, lines, narrow, visit, browse, next }: ViewProps) {
  const pane = useSize<HTMLDivElement>()
  const card = useSize<HTMLDivElement>()
  const scroll = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [manualTop, setTop] = useState(0)
  const expected = useRef({ left: 0, top: 0 })
  const split = !narrow && file.status !== 'unchanged'
  const diff = useMemo(() => diffRows(lines, split), [lines, split])
  const { moment, t } = player
  const shot = !visit && moment?.shot?.file === file.key ? moment.shot : undefined
  const focus = shot && shotRows(diff, shot)
  const selection = shot?.look && selectionOf(diff, file, shot.look)
  const at = visit?.line !== undefined ? diff.index[visit.side ?? 'new'].get(visit.line) : undefined
  const anchor = at ?? focus?.target?.first ?? diff.changes[0] ?? 0
  const center = (height: number) => Math.max(0, anchor - Math.floor(height / (3 * ROW))) * ROW
  const full = pane.height
  const firstY = anchor * ROW - center(full)
  const lastY = ((focus?.target?.last ?? anchor) + 1) * ROW - center(full)
  const placement = placeCard(full, card.height, firstY, lastY, narrow || !focus?.target)
  const show = !visit && moment !== null
  const height = Math.max(1, full - (show && placement.dock ? card.height : 0))
  const goal = center(height)
  const side = focus?.side ?? 'new'
  const width = pane.width - (narrow ? 0 : 70)
  const beat = moment?.beat
  const follow = !visit || !!visit.jump
  const top = follow ? goal : manualTop
  const jump = visit?.jump ? visit : undefined
  useLayoutEffect(() => {
    const node = scroll.current
    if (!node || !follow || width <= 0 || !full) return
    const delta = node.scrollTop - goal
    // Measure only on reveal. Character counts alone would miss long lines with tabs or wide glyphs.
    const word = content.current?.querySelector<HTMLElement>('[data-look]')
    const horizontal = word ? word.offsetLeft + node.scrollLeft - width / (split ? 4 : 2) : 0
    node.scrollTop = goal
    node.scrollLeft = Math.max(0, horizontal)
    expected.current = { left: node.scrollLeft, top: node.scrollTop }
    node.style.setProperty('--offset', `${-node.scrollLeft}px`)
    setTop(node.scrollTop)
    if (player.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Move the small rendered window, not thousands of intermediate rows when a beat jumps across a file.
    const offset = Math.max(-20, Math.min(20, -delta))
    const animation = content.current?.animate([{ opacity: .55, transform: `translateY(${offset}px)` },
      { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' })
    return () => { animation?.cancel() }
  }, [follow, jump, goal, beat, width, full, split, player.motion])

  const select = (line: CodeLine, side: CodeSide, jump: boolean) => {
    const number = line[side]
    if (number === undefined) return
    const selection = selectionOf(diff, file, { side, from: number, to: number })
    if (selection) browse({ key: file.key, line: number, side, jump, selection })
  }
  useLayoutEffect(() => {
    next.current = () => {
      const from = at ?? (visit ? Math.floor(top / ROW) : focus?.target?.first ?? -1)
      const index = diff.changes.find(i => i > from) ?? diff.changes[0]
      const row = index === undefined ? undefined : diff.rows[index]
      if (row?.new) select(row.new, 'new', true)
      else if (row?.old) select(row.old, 'old', true)
    }
    return () => { next.current = null }
  })

  const start = Math.max(0, Math.floor(top / ROW) - OVERSCAN)
  const end = Math.ceil((top + height) / ROW) + OVERSCAN
  const visible = diff.rows.slice(start, end)
  function column(columnSide: CodeSide) {
    return <div className={css.column} key={columnSide}>
      {visible.map((row, i) => {
        const index = start + i
        const line = split ? row[columnSide] : row.new ?? row.old
        const cellSide = split ? columnSide : line?.kind === 'remove' ? 'old' : line?.kind === 'context' ? side : 'new'
        const lit = focus?.lit
        const look = focus?.look
        const ring = !look || cellSide !== side || index < look.first || index > look.last ? undefined
          : look.first === look.last ? 'one' : index === look.first ? 'start' : index === look.last ? 'end' : 'middle'
        const dim = !!lit && (index < lit.first || index > lit.last || (!!shot && shot.state !== 'diff' && cellSide !== shot.state && !ring))
        return <Cell key={index} side={cellSide} line={line} gap={!row.new && !row.old} dim={dim} ring={ring}
          selected={at === index && (!split || cellSide === visit?.side)} cols={ring ? shot?.look?.cols : undefined} />
      })}
    </div>
  }
  const atLeft = side === 'old' && split
  const pin = atLeft ? width * .27 : split ? width * .73 : width / 2
  const cardLeft = Math.max(8, Math.min(width - card.width - 8, pin - card.width * (atLeft ? .23 : .77)))
  return <div ref={pane.ref} className={css.viewport}>
    <div className={css.body} style={{ height }}>
      <div ref={scroll} className={css.scroll} tabIndex={0} role="region" aria-label={file.path} data-code-scroll=""
        onScroll={event => {
          const node = event.currentTarget
          const { scrollTop: y, scrollLeft: x } = node
          if (x === expected.current.left && y === expected.current.top) return
          if (x !== expected.current.left) node.style.setProperty('--offset', `${-x}px`)
          expected.current = { left: x, top: y }
          const move = () => {
            setTop(y)
            if (follow) browse({ key: file.key })
          }
          // A scrollbar drag can land completely outside the window. Commit that jump before the next paint.
          if (Math.abs(y - top) >= OVERSCAN * ROW) flushSync(move)
          else move()
        }} onClick={event => {
          if (event.currentTarget.ownerDocument.getSelection()?.isCollapsed === false) {
            if (!visit) browse({ key: file.key })
            return
          }
          const row = (event.target as Element).closest<HTMLElement>('[data-line]')
          if (!row) return
          const side = row.dataset.side === 'old' ? 'old' : 'new'
          const index = diff.index[side].get(Number(row.dataset.line))
          const line = index !== undefined && diff.rows[index]?.[side]
          if (line) select(line, side, false)
        }}>
        <div className={css.paper} style={{ height: diff.rows.length * ROW + Math.ceil(height * .75),
          width: `max(100%, calc(${diff.columns}ch + 90px${split ? ' + 50%' : ''}))`, paddingTop: start * ROW }}>
          <div className={css.columns} ref={content}>
            {split && column('old')}{column('new')}
          </div>
        </div>
      </div>
      {!narrow && height > 1 && <Minimap diff={diff} height={height} top={top} label={t('minimap')} go={y => {
        if (scroll.current) scroll.current.scrollTop = Math.max(0, y)
      }} />}
    </div>
    {show && !placement.dock && <div className={css.connector} style={{ left: pin,
      top: placement.above ? placement.y + card.height : placement.line, height: 28 }} data-above={placement.above || undefined} />}
    <div className={css.card} ref={card.ref} hidden={!show} data-code-card="" data-dock={placement.dock || undefined}
      style={placement.dock ? undefined : { left: cardLeft, top: placement.y }}>
      {show && <Explanation player={player} selection={selection} />}
    </div>
  </div>
}
