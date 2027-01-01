/**
 * Marks on one page and their cards in the margin. The layer lives inside the viewer's page box, so it scrolls, zooms
 * and rotates with the page without any work of its own; only mounted pages have a layer.
 */
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { rotateBox, type Box } from '@citeciter/reader'
import { Button } from '../../ui/buttons.tsx'
import { IconButton } from '../../ui/buttons.tsx'
import { Glyph } from '../../ui/icons.tsx'
import type { PaperNote } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { badgeSpots, columnEdge, displayBoxes, dotOffsets, markPort, ownPaint, pageMarks, stack, toneOf, wire } from './layout.ts'
import css from './paper.module.css'

export interface CardActions {
  /** Open a card; `reveal` scrolls its mark into view when it is not visible. */
  activate(id: string | undefined): void
  ask(note: PaperNote): void
  keep(note: PaperNote): void
  explain(note: PaperNote): void
}

export interface CardContext {
  t: ReaderT
  render(text: string): ReactNode
  actions: CardActions
  kept: ReadonlySet<string>
  busy: boolean
}

/** `MID` is the middle of a card's first line, where its wire arrives; `ROW` the height of a one-line collapsed card. */
const MID = 21, ROW = 58, GAP = 8, COUNTER = 28, SPACE = 24, EDGE = 16

/** Scroll a mark into view only when it is outside the viewport, so a click on a visible pair never moves the page. */
export function reveal(from: Element, id: string) {
  const mark = from.closest('[data-paper-layer]')?.querySelector(`[data-mark="${CSS.escape(id)}"]`)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  mark?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: still ? 'instant' : 'smooth' })
}

/**
 * The note under a point of a page, found among this layer's own mark boxes. Where marks overlap, `current` stays
 * while it is under the point; with `cycle` the next one comes back instead, so repeated clicks reach each of them.
 */
export function markAt(target: EventTarget | null, x: number, y: number, current?: string, cycle = false): string | undefined {
  const page = target instanceof Element ? target.closest('[data-page]') : null
  if (!page) return undefined
  const hits: string[] = []
  // The mark that paints the point comes first, then the others whose place covers it.
  for (const box of ['[data-paint]', '[data-note]'].flatMap(name => [...page.querySelectorAll<HTMLElement>(`[data-paper-layer] ${name}`)])) {
    const r = box.getBoundingClientRect()
    const id = box.dataset.paint ?? box.dataset.note
    if (id && !hits.includes(id) && x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 2 && y <= r.bottom + 3) hits.push(id)
  }
  const at = current === undefined ? -1 : hits.indexOf(current)
  return at < 0 ? hits[0] : hits[cycle ? (at + 1) % hits.length : at]
}

export function CardBody({ note, context }: { note: PaperNote; context: CardContext }) {
  const { t, actions, kept, busy } = context
  return <div className={css.body}>
    <div className={css.text}>{context.render(note.text)}</div>
    {(note.verify || note.place.certainty === 'estimated') && <p className={css.flag}>
      {[note.verify && t('verify'), note.place.certainty === 'estimated' && t('estimated')].filter(Boolean).join(' · ')}
    </p>}
    <div className={css.actions}>
      <Button size="sm" disabled={busy} onClick={() => actions.ask(note)}>{t('askThis')}</Button>
      <Button size="sm" disabled={busy || kept.has(note.id)} onClick={() => actions.keep(note)}>{t(kept.has(note.id) ? 'keptNote' : 'keepNote')}</Button>
      <Button size="sm" disabled={busy} onClick={() => actions.explain(note)}>{t('explainBoard')}</Button>
    </div>
  </div>
}

/**
 * A card at a fixed height in the margin. Titles wrap to two lines, so every card measures itself once it mounts and
 * again only when its size changes; cards exist only for mounted pages.
 */
export function Card({ id, number, tone, title, label, y, left, width, open, hot, activate, size, extra, children, aria }: {
  id: string; number: number; tone: string; title: string; label: ReactNode; y: number; left: number; width: number
  open: boolean; hot: boolean; activate(id: string): void; size(id: string, height: number): void; extra?: ReactNode; children?: ReactNode
  aria: string
}) {
  const root = useRef<HTMLElement>(null)
  /** An opened card waits to be shown whole until it has its final height and place; his own scrolling ends the wait. */
  const pending = useRef(false)
  const show = () => { if (pending.current) root.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }) }
  useLayoutEffect(() => {
    const node = root.current!
    const observer = new ResizeObserver(() => { size(id, node.offsetHeight); show() })
    observer.observe(node)
    return () => observer.disconnect()
  }, [id, size])
  useEffect(() => {
    pending.current = open
    if (!open) return
    show()
    const area = root.current?.closest('[data-citer-reader]')
    const stop = () => { pending.current = false }
    const own = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const
    for (const name of own) area?.addEventListener(name, stop, { once: true, passive: true })
    return () => { for (const name of own) area?.removeEventListener(name, stop) }
  }, [open])
  return <article ref={root} className={css.card} data-card={id} data-tone={tone} data-open={open} data-hot={hot}
    style={{ top: y, left, width }} aria-label={aria} onTransitionEnd={event => { if (event.target === event.currentTarget && event.propertyName === 'top') show() }}>
    <div className={css.headRow}>
      <button type="button" className={css.head} aria-expanded={open} onClick={e => { activate(id); reveal(e.currentTarget, id) }}>
        <span className={css.number}>{number}</span>
        <span className={css.headText}><span className={css.title}>{title}</span><span className={css.meta}>{label}</span></span>
      </button>
      {extra}
    </div>
    {open && children}
  </article>
}

function NoteCard({ note, number, context, ...place }: { note: PaperNote; number: number; context: CardContext; y: number; left: number
  width: number; open: boolean; hot: boolean; size(id: string, height: number): void }) {
  return <Card id={note.id} number={number} tone={toneOf(note.kind)} title={note.title} {...place} activate={context.actions.activate}
    label={context.t(`kind_${note.kind}`)} aria={context.t('markLabel', { n: number, title: note.title })}>
    <CardBody note={note} context={context} />
  </Card>
}
/** Narrow readers: the open card below the page, with the way to the neighbouring marks. */
export function Sheet({ tone, title, label, children, number, t, step, close, closeLabel, away, back }: {
  tone: string; title: string; label: ReactNode; children: ReactNode
  number: number; t: ReaderT; step(direction: 1 | -1): void; close(): void; closeLabel: string
  /** Page label when the mark is off screen; a tap goes back to it. */
  away: string | undefined; back(): void
}) {
  return <section className={css.sheet} data-tone={tone} aria-label={t('markLabel', { n: number, title })}>
    <div className={css.head}>
      <span className={css.number}>{number}</span><span className={css.title}>{title}</span>
      {label}
      {away && <Button size="sm" variant="outline" onClick={back}>{away}</Button>}
      <span className={css.sheetNav}>
        <IconButton label={t('previousMark')} icon={<Glyph><path d="m4 10 4-4 4 4" /></Glyph>} onClick={() => step(-1)} />
        <IconButton label={t('nextMark')} icon={<Glyph><path d="m4 6 4 4 4-4" /></Glyph>} onClick={() => step(1)} />
        <IconButton label={closeLabel} icon={<Glyph><path d="M4 4l8 8m0-8-8 8" /></Glyph>} onClick={close} />
      </span>
    </div>
    {children}
  </section>
}

/** One marked place of a page, already in display pixels. */
export interface MarginItem {
  id: string
  number: number
  /** Lower stays longer on a crowded page; the open card never hides. */
  weight: number
  tone: string
  /** Highlight boxes with their own tone each, so parts of one formula can differ. */
  marks: { boxes: Box[]; tone: string; estimated?: boolean }[]
  port: [number, number]
  /** False for a mark that continues from the previous page: no card here. */
  owned: boolean
}

interface MarginProps {
  angle: number
  width: number
  height: number
  /** With trimmed paper margins: the full page's top left relative to the shown box, and the shown width. */
  origin?: [number, number] | undefined
  visible?: number | undefined
  /** Called once per layer with the page's text extent, so the reader can choose a margin crop. */
  onText?: ((text: Box, width: number) => void) | undefined
  text?: Box | undefined
  columns?: readonly Box[] | undefined
  items: readonly MarginItem[]
  active: string | undefined
  hovered: string | undefined
  gutter: number
  pending?: 'waiting' | 'skipped' | undefined
  t: ReaderT
  more(ids: string[]): void
  card(item: MarginItem, place: { y: number; left: number; width: number; open: boolean; hot: boolean; size(id: string, height: number): void }): ReactNode
}

/** Marks, margin dots or numbers, wires and cards of one page. Pure function of its props. */
export function Margin({ angle, width, height, origin, visible, onText, text, columns, items, active, hovered, gutter, pending, t, more, card }: MarginProps) {
  useEffect(() => { if (text) onText?.(text, width) }, [text, width, onText])
  // Layer coordinates stay those of the full page; `right` is where the shown paper ends.
  const right = visible === undefined ? width : visible - (origin?.[0] ?? 0)
  // A transform would isolate the layer and break the blend, so every element is shifted by the origin instead.
  const ox = origin?.[0] ?? 0, oy = origin?.[1] ?? 0
  const [sizes, setSizes] = useState<Record<string, number>>({})
  const size = useMemo(() => (id: string, value: number) => setSizes(old => old[id] === value ? old : { ...old, [id]: value }), [])
  const compact = gutter <= 0
  const owned = items.filter(item => item.owned)
  const layout = compact ? undefined : stack(owned.map(item => ({
    id: item.id, want: item.port[1] - MID, rank: item.id === active ? -1 : item.weight,
    height: sizes[item.id] ?? (item.id === active ? 168 : ROW),
  })), GAP, height - GAP, GAP, COUNTER)
  const left = right + SPACE, cardWidth = Math.max(160, gutter - SPACE - EDGE)
  // Without the text extent, the widest mark or most of the page stands in for the right edge of the print.
  const edge = Math.min(width - 4, 8 + (text ? rotateBox(text, angle)[2] * width : Math.max(width * 0.86, ...items.map(item => item.port[0]))))
  const blocks = useMemo(() => displayBoxes(columns ?? [], angle, width, height), [columns, angle, width, height])
  const places = owned.map(item => columnEdge(item.port, blocks, edge - 8, right))
  const offsets = dotOffsets(owned.map((item, i) => [places[i]!.edge, item.port[1]]), compact ? 20 : 7, compact ? 12 : 4)
  // A number beside the mark stands where no wire can run: narrow readers, or a column with another one to its right.
  const numbered = owned.flatMap((item, i) => compact || !places[i]!.wire ? [{ item, place: places[i]! }] : [])
  const spots = badgeSpots(numbered.map(({ item, place }) => ({ edge: place.edge, room: place.room, y: item.port[1] })), right)
  const badges = numbered.map(({ item }, i) => ({ ...item, ...spots[i]! }))
  const state = (id: string) => id === active ? 'active' : id === hovered ? 'hot' : undefined
  const paint = useMemo(() => ownPaint(items, [active, hovered]), [items, active, hovered])
  const at = (box: Box) => ({ left: box[0] + ox, top: box[1] + oy, width: box[2] - box[0], height: box[3] - box[1] })
  return <div className={css.layer} data-paper-layer="" data-angle={angle}>
    {pending && <span className={css.pending} data-on-page={compact} style={compact ? { right: 8, top: 8 } : { left: left + ox + 12, top: 12 }} role="status">
      {t(pending === 'waiting' ? 'pageWaiting' : 'pageSkipped')}</span>}
    {/* Where marks overlap, each keeps its whole place for pointing and scrolling, and only one of them paints. */}
    {items.map(item => item.marks.map((mark, m) => mark.boxes.map((box, i) => <i key={`${item.id}:${m}:${i}`} className={css.hit} data-note={item.id}
      data-mark={m === 0 && i === 0 ? item.id : undefined} style={at(box)} />)))}
    {items.map(item => paint.get(item.id)!.map((boxes, m) => boxes.map((box, i) => <i key={`${item.id}:${m}:${i}:paint`} className={css.mark} data-paint={item.id}
      data-tone={item.marks[m]!.tone} data-estimated={item.marks[m]!.estimated || undefined} data-state={state(item.id)} style={at(box)} />)))}
    {badges.map(({ id, number, x, y, size, tight, tone }) => <span key={id} className={css.badge} data-note={id} data-tone={tone}
      data-state={state(id)} data-tight={tight || undefined}
      style={{ left: x + ox, top: y + oy, width: size, height: size, fontSize: size * 0.61, lineHeight: `${size}px` }}>{number}</span>)}
    {layout && <>
      <svg className={css.wires} width={right + gutter} height={height} style={{ left: ox, top: oy }} aria-hidden="true">
        {layout.placed.map(({ id, y }) => {
          const index = owned.findIndex(item => item.id === id), item = owned[index]!
          if (!places[index]!.wire) return null
          const from: [number, number] = [Math.max(places[index]!.edge + 8, item.port[0] + 6) + offsets[index]!, item.port[1]], to: [number, number] = [left, y + MID]
          return <g key={id} data-tone={item.tone} data-state={state(id)}>
            <path d={wire(from, to)} /><circle cx={from[0]} cy={from[1]} r={3} /><circle cx={to[0]} cy={to[1]} r={2.5} />
          </g>
        })}
      </svg>
      {layout.placed.map(({ id, y }) => {
        const item = owned.find(entry => entry.id === id)!
        return <Fragment key={id}>{card(item, { y: y + oy, left: left + ox, width: cardWidth, open: id === active, hot: id === hovered, size })}</Fragment>
      })}
      {layout.hidden.length > 0 && <button type="button" className={css.counter} style={{ top: layout.counter + GAP + oy, left: left + ox, width: cardWidth }}
        onClick={() => more(layout.hidden)}>{t('moreMarks', { n: layout.hidden.length })}</button>}
    </>}
  </div>
}

interface PageProps {
  number: number
  angle: number
  width: number
  height: number
  text?: Box | undefined
  columns?: readonly Box[] | undefined
  origin?: [number, number] | undefined
  visible?: number | undefined
  visibleHeight?: number | undefined
  onText?: ((text: Box, width: number) => void) | undefined
  notes: readonly PaperNote[] | undefined
  numbers: ReadonlyMap<string, number>
  active: string | undefined
  hovered: string | undefined
  /** Margin width for cards; 0 puts numbers on the marks and the open card in a sheet. */
  gutter: number
  /** Page inside the run's range that the model has not finished: `waiting` while it runs, `skipped` after. */
  pending?: 'waiting' | 'skipped' | undefined
  context: CardContext
  more(ids: string[]): void
}

/** Notes of one page as margin items. */
export const PaperPage = memo(function PaperPage({ number, notes, numbers, context, visibleHeight: _shown, ...rest }: PageProps) {
  const { angle, width, height } = rest
  const items = useMemo(() => pageMarks(notes, number, numbers).filter(mark => mark.boxes.length).map(mark => {
    const boxes = displayBoxes(mark.boxes, angle, width, height)
    return { id: mark.note.id, number: mark.number, weight: mark.note.weight, tone: toneOf(mark.note.kind), owned: mark.first, port: markPort(boxes),
      marks: [{ boxes, tone: toneOf(mark.note.kind), estimated: mark.note.place.certainty === 'estimated' }] }
  }), [notes, number, numbers, angle, width, height])
  const byId = useMemo(() => new Map(notes?.map(note => [note.id, note])), [notes])
  return <Margin {...rest} items={items} t={context.t} card={(item, place) =>
    <NoteCard note={byId.get(item.id)!} number={item.number} context={context} {...place} />} />
})
