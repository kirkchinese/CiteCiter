/** Reader-only controls live with the lazy viewer, not the workspace entry. */
import { useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import type { ReadingPlace } from '@citeciter/reader'
import { Button, IconButton, Tooltip, type Portal } from '../ui/controls.tsx'
import { BookIcon, ChevronDownIcon, Glyph, PlusIcon, SendBackIcon } from '../ui/icons.tsx'
import { BackIcon, CheckIcon, SearchIcon } from '../topic/icons.tsx'
import type { ReaderT } from './locale.ts'
import css from './page.module.css'

export function CloseIcon() { return <Glyph><path d="M4 4l8 8m0-8-8 8" /></Glyph> }
export function DeleteIcon() { return <Glyph><path d="M2 4h12M6 4V2.3h4V4M3.5 4l.6 9.2a1 1 0 0 0 1 .9h5.8a1 1 0 0 0 1-.9l.6-9.2M6.6 6.6v5m2.8-5v5" /></Glyph> }
export function DocumentIcon() { return <Glyph><path d="M9.3 1.6H4A1.4 1.4 0 0 0 2.6 3v10A1.4 1.4 0 0 0 4 14.4h8a1.4 1.4 0 0 0 1.4-1.4V5.7zM9 2v4h4M5.5 8.5h5m-5 2.7h3.3" /></Glyph> }
function AreaIcon() { return <Glyph><path d="M1.8 5V2h3m6 0h3v3m0 6v3h-3m-6 0h-3v-3M1.8 8H2m12 0h.2M8 2h.2M8 14h.2" /></Glyph> }
export function HighlightIcon() { return <Glyph><path d="m3.3 9.3 4 3.9 7-7L10.4 2l-7.1 7.3Zm1 1.1-2 2V14H4l2-2M8.8 14h5" /></Glyph> }
function NoteIcon() { return <Glyph><path d="M9 2H3.8A1.8 1.8 0 0 0 2 3.8v8.4A1.8 1.8 0 0 0 3.8 14h8.4a1.8 1.8 0 0 0 1.8-1.8V8m-1.5-6.6L6 8l-.6 2.7 2.6-.8 6.5-6.5z" /></Glyph> }
function QuoteIcon() { return <Glyph><path d="M2 4h4.5v4.5c0 2.6-1.3 3.6-3.4 4.1M2 4v4.5h4M9.5 4H14v4.5c0 2.6-1.3 3.6-3.4 4.1M9.5 4v4.5h4" /></Glyph> }
function CodeIcon() { return <Glyph><path d="M5.5 4 1.8 8l3.7 4m5-8 3.7 4-3.7 4M9.2 2.8 6.8 13.2" /></Glyph> }
function ChatIcon() { return <Glyph><path d="M2.5 4.2c0-1 .8-1.7 1.7-1.7h7.6c1 0 1.7.8 1.7 1.7v5c0 1-.8 1.7-1.7 1.7H7l-3 2.6v-2.6h0c-.9 0-1.5-.7-1.5-1.7z" /></Glyph> }
const more = <Glyph><path strokeWidth="2.4" d="M3 8h.01M8 8h.01M13 8h.01" /></Glyph>
const outline = <Glyph><path d="M2.3 3.5h.4M2.3 8h.4m-.4 4.5h.4M6 3.5h8M6 8h8m-8 4.5h8" /></Glyph>
const fit = <Glyph><path d="M1.5 3v10m13-10v10M4 8h8m-6-2.3L3.7 8 6 10.3m4-4.6L12.3 8 10 10.3" /></Glyph>
const minus = <Glyph><path d="M3 8h10" /></Glyph>
const rotate = <Glyph><path d="M13.5 6A5.8 5.8 0 1 0 13 11M13.5 2.5V6H10" /></Glyph>

interface Common { t: ReaderT; portal: Portal }
/** One row of a header menu; `selected` makes it a checkable row. */
export interface MenuItem { label: string; icon: ReactNode; action(): void; selected?: boolean }
type Item = MenuItem

/** Arrow keys, Home and End move between a menu's visible rows, as in DSH's menus; Escape is the popover's own. */
function menuKeys(event: KeyboardEvent<HTMLElement>) {
  const keys: Record<string, (index: number, count: number) => number> = { ArrowDown: (i, n) => (i + 1) % n, ArrowUp: (i, n) => (i - 1 + n) % n, Home: () => 0, End: (_i, n) => n - 1 }
  const move = keys[event.key]
  if (!move) return
  event.preventDefault()
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')].filter(b => b.offsetWidth)
  if (rows.length) rows[move(rows.indexOf(event.target as HTMLButtonElement), rows.length)]?.focus()
}

/** Native popovers handle dismissal and Escape without installing page-level listeners. */
function Actions({ label, items, portal, target }: { label: string; items: Item[]; portal: Portal; target?: string }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return <>
    <Tooltip label={label} portal={portal} side={target ? 'top' : 'bottom'}>
      <Button ref={trigger} size="sm" className={target ? css.target : css.more} popoverTarget={id} aria-haspopup="menu" aria-expanded={open} aria-label={label}
        data-citer-more={target ? undefined : ''}>
        {target ? <><span>{target}</span><ChevronDownIcon /></> : more}
      </Button>
    </Tooltip>
    <div id={id} role="menu" className={css.menu} popover="auto" aria-label={label}
      onBeforeToggle={event => {
        if (event.newState !== 'open' || !trigger.current) return
        const rect = trigger.current.getBoundingClientRect(), style = event.currentTarget.style
        if (target) { style.left = `${rect.left}px`; style.bottom = `${window.innerHeight - rect.top + 4}px` }
        else { style.right = `${window.innerWidth - rect.right}px`; style.top = `${rect.bottom + 4}px` }
      }} onToggle={event => {
        setOpen(event.newState === 'open')
        if (event.newState === 'open') [...event.currentTarget.querySelectorAll('button')].find(b => b.offsetWidth)?.focus()
      }} onKeyDown={menuKeys}>
      {items.map(item => <button type="button" key={item.label}
        role={target ? 'menuitemradio' : item.selected === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.selected} onClick={e => {
          e.currentTarget.parentElement?.hidePopover(); item.action()
        }}>{item.icon}<span className={css.menuLabel}>{item.label}</span>{item.selected && <CheckIcon />}</button>)}
    </div>
  </>
}

export type Rail = 'outline' | 'find' | 'notes'

/** The conversation the reader belongs to, as its header shows it. */
export interface TopicLinkProps {
  /** The Topic's title, or the word for a new Topic. */
  title: string
  /** Its id; absent when the next question or run starts a new Topic. */
  topicId: string | undefined
  /** Show the Topic. */
  go(): void
  /** Other Topics of this source, most recent first. */
  choices: readonly { topicId: string; title: string }[]
  /** Belong to another Topic, or with `new` to the next new one. */
  choose(topicId: string): void
}

/**
 * A quiet button naming the reader's Topic: its label goes there, the chevron changes it. Without a Topic the label
 * opens the menu, since there is nowhere to go yet. `compact` keeps only the icon, for a narrow header.
 */
function TopicLink({ t, portal, link, compact }: Common & { link: TopicLinkProps; compact: boolean }) {
  const id = useId()
  const trigger = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const label = link.topicId ? t('topicGo', { title: link.title }) : t('topicNew')
  const pick = (event: { currentTarget: HTMLElement }, action: () => void) => {
    event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover(); action()
  }
  return <div ref={trigger} className={css.topic} role="group" aria-label={t('topicChange')} data-citer-topic-link="">
    <Tooltip label={label} portal={portal}>
      <Button size="sm" className={css.topicGo} aria-label={label} data-compact={compact ? '' : undefined}
        {...link.topicId ? { onClick: link.go } : { popoverTarget: id }}>
        <ChatIcon />{!compact && <span>{link.title}</span>}
      </Button>
    </Tooltip>
    <Tooltip label={t('topicChange')} portal={portal}>
      <Button size="sm" className={css.topicMenu} popoverTarget={id} aria-haspopup="menu" aria-expanded={open} aria-label={t('topicChange')}>
        <ChevronDownIcon />
      </Button>
    </Tooltip>
    <div id={id} role="menu" className={css.menu} popover="auto" aria-label={t('topicChange')}
      onBeforeToggle={event => {
        if (event.newState !== 'open' || !trigger.current) return
        const rect = trigger.current.getBoundingClientRect(), style = event.currentTarget.style
        style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 268))}px`; style.top = `${rect.bottom + 4}px`
      }} onToggle={event => {
        setOpen(event.newState === 'open')
        if (event.newState === 'open') event.currentTarget.querySelector<HTMLElement>('button[aria-checked=true], button')?.focus()
      }} onKeyDown={menuKeys}>
      {link.choices.map(row => <button type="button" key={row.topicId} role="menuitemradio" aria-checked={row.topicId === link.topicId}
        onClick={event => pick(event, () => link.choose(row.topicId))}>
        <ChatIcon /><span className={css.menuLabel}>{row.title}</span>{row.topicId === link.topicId && <CheckIcon />}
      </button>)}
      <button type="button" role="menuitemradio" aria-checked={!link.topicId} onClick={event => pick(event, () => link.choose('new'))}>
        <PlusIcon /><span className={css.menuLabel}>{t('fresh')}</span>{!link.topicId && <CheckIcon />}
      </button>
    </div>
  </div>
}

interface HeaderProps extends Common {
  title: string; fixed: boolean; region: boolean; page: number; total: number | undefined
  field: RefObject<HTMLInputElement | null>; zoom: ReadingPlace['zoom']; rail: Rail | undefined
  setRail(value: Rail | undefined): void; setZoom(value: ReadingPlace['zoom']): void
  previous: (() => void) | undefined; library(): void; rotate(): void; area(): void; jump(e: FormEvent): void
  /** Paper view controls, between the title and the reading tools. */
  paper?: ReactNode
  /** Extra rows at the top of the ⋯ menu: they matter more than the folded tools. */
  extra?: readonly MenuItem[] | undefined
  /** The conversation the reader belongs to; absent in the library. */
  topic?: TopicLinkProps | undefined
  /** A header too narrow for both: the document's title gets the room and the Topic button keeps only its icon, its title in the tooltip. */
  narrow?: boolean
}

/**
 * What the header gives up, in this order, while its controls do not fit its own width. Each step keeps the previous
 * ones; 返回, the paper switches, the page field and ⋯ never go. Everything folded stays reachable from ⋯.
 */
const FOLDS = ['status', 'zoom', 'areaIcon', 'rails', 'find', 'area', 'topic', 'title', 'wrap'] as const
type Fold = typeof FOLDS[number]

/**
 * Measures instead of guessing breakpoints, because the paper controls change with language, font size and run state.
 * A ResizeObserver on the header's own parts restarts the fit; layout effects then fold step by step before paint.
 * `wrapped` tells of parts that moved to a second row, which leaves no overflow to measure.
 */
function useFold<S extends string>(parts: readonly RefObject<HTMLElement | null>[], header: RefObject<HTMLElement | null>, watch: unknown, steps: readonly S[],
  wrapped?: () => boolean) {
  const [fit, setFit] = useState({ fold: 0, round: 0 })
  useLayoutEffect(() => {
    const element = header.current
    if (element && fit.fold < steps.length && (element.scrollWidth > element.clientWidth || wrapped?.())) setFit({ fold: fit.fold + 1, round: fit.round })
  }, [fit])
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setFit(old => ({ fold: 0, round: old.round + 1 })))
    for (const part of [header, ...parts]) if (part.current) observer.observe(part.current)
    return () => observer.disconnect()
  }, [watch])
  return (step: S) => fit.fold > steps.indexOf(step)
}

export function ReaderHeader(props: HeaderProps) {
  const { t, portal, region, fixed, title, field, zoom, rail, setRail, setZoom } = props
  const header = useRef<HTMLElement>(null), paperPart = useRef<HTMLDivElement>(null), tools = useRef<HTMLDivElement>(null)
  const folded = useFold<Fold>([paperPart, tools], header, !!props.paper, FOLDS)
  const railButton = (key: Rail, icon: ReactNode): Item => ({ label: t(key), icon, selected: rail === key,
    action: () => setRail(rail === key ? undefined : key) })
  const contents = railButton('outline', outline)
  const notes = railButton('notes', <NoteIcon />)
  const search = railButton('find', <SearchIcon />)
  const zooms: Item[] = [
    { icon: minus, label: t('zoomOut'), action: () => setZoom(Math.max(0.25, (zoom === 'fit' ? 1 : zoom) - 0.25)) },
    { icon: zoom === 'fit' ? <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>1:1</span> : fit,
      label: zoom === 'fit' ? t('actual') : t('fit'), action: () => setZoom(zoom === 'fit' ? 1 : 'fit') },
    { icon: <PlusIcon />, label: t('zoomIn'), action: () => setZoom(Math.min(5, (zoom === 'fit' ? 1 : zoom) + 0.25)) },
  ]
  const area = t('area')
  const choices: Item[] = [...props.extra ?? []]
  if (folded('rails')) choices.push(contents)
  if (folded('find')) choices.push(search)
  if (folded('rails')) choices.push(notes)
  if (props.previous) choices.push({ label: t('previous'), icon: <SendBackIcon />, action: props.previous })
  if (fixed && folded('zoom')) choices.push(...zooms)
  if (fixed && folded('area')) choices.push({ label: t('areaFull'), icon: <AreaIcon />, selected: region, action: props.area })
  if (fixed) choices.push({ label: t('rotate'), icon: rotate, action: props.rotate })
  const railTool = (item: Item, key: Rail) => <IconButton key={key} label={item.label} portal={portal} icon={item.icon}
    aria-pressed={rail === key} onClick={item.action} />
  return <header ref={header} className={css.header} data-citer-reader-bar=""
    data-quiet={folded('status') ? '' : undefined} data-wrap={folded('wrap') ? '' : undefined}>
    <IconButton portal={portal} label={folded('title') ? t('libraryTitle', { title }) : t('library')} icon={<BackIcon />} onClick={props.library} />
    {!folded('title') && <Tooltip portal={portal} label={title}><strong className={css.title} tabIndex={0}>{title}</strong></Tooltip>}
    {props.topic && <TopicLink t={t} portal={portal} link={props.topic} compact={!!props.narrow || folded('topic')} />}
    {props.paper && <div ref={paperPart} className={css.paper}>{props.paper}</div>}
    <div ref={tools} className={css.tools}>
      {!folded('rails') && railTool(contents, 'outline')}
      {!folded('find') && railTool(search, 'find')}
      {!folded('rails') && railTool(notes, 'notes')}
      <form className={css.jump} onSubmit={props.jump}>
        <input ref={field} aria-label={fixed ? t('page') : t('line')} placeholder={String(props.page)} autoComplete="off" />
        <span>/ {props.total ?? '…'}</span>
      </form>
      {fixed && !folded('zoom') && <div className={css.zoom}>{zooms.map(item =>
        <IconButton label={item.label} portal={portal} icon={item.icon} key={item.label} onClick={item.action} />)}</div>}
      {fixed && !folded('area') && <Tooltip label={t('areaFull')} portal={portal}>
        <Button size="sm" className={css.area} data-icon={folded('areaIcon') ? '' : undefined} aria-label={t('areaFull')} aria-pressed={region} onClick={props.area}>
          <AreaIcon /><span>{area}</span>
        </Button></Tooltip>}
      <Actions portal={portal} label={t('more')} items={choices} />
    </div>
  </header>
}

/**
 * What the stage's bar gives up, in this order, while it does not fit: the long run line, its row, the tools (they stay
 * in ⋯), the words of the page's stage switch; at last the modes take a row of their own.
 */
const STAGE_FOLDS = ['status', 'wrap', 'zoom', 'rails', 'icons', 'rows'] as const

interface StageHeaderProps extends Common {
  /** The page's stage switch, at the start. */
  leading?: ReactNode
  /** 原文 | 重点 | 代码对照, in the middle. */
  modes?: ReactNode
  /** What a run is doing or how it ended; on a second row when the bar has no room for it. */
  status?: ReactNode
  fixed: boolean; region: boolean; page: number; total: number | undefined
  field: RefObject<HTMLInputElement | null>; zoom: ReadingPlace['zoom']; rail: Rail | undefined
  setRail(value: Rail | undefined): void; setZoom(value: ReadingPlace['zoom']): void
  previous: (() => void) | undefined; rotate(): void; area(): void; jump(e: FormEvent): void
  /** Rows at the top of ⋯, such as 再标一段. */
  extra?: readonly MenuItem[] | undefined
}

/**
 * The reader's one bar on the page's stage: the document belongs to the Topic around it, so it has no way back to the
 * library, no file name and no Topic chooser. 框选, 批注 and 适宽 live in ⋯.
 */
export function StageHeader(props: StageHeaderProps) {
  const { t, portal, region, fixed, field, zoom, rail, setRail, setZoom } = props
  const header = useRef<HTMLElement>(null), middle = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null), tools = useRef<HTMLDivElement>(null)
  // The run line may take a second row; tools that would follow it there fold instead.
  const wrapped = () => {
    const first = header.current?.firstElementChild as HTMLElement | null | undefined, last = tools.current
    return !!first && !!last && last.offsetTop >= first.offsetTop + first.offsetHeight
  }
  const folded = useFold([middle, line, tools], header, `${!!props.modes} ${!!props.status}`, STAGE_FOLDS, wrapped)
  const railItem = (key: Rail, icon: ReactNode): Item => ({ label: t(key), icon, selected: rail === key, action: () => setRail(rail === key ? undefined : key) })
  const contents = railItem('outline', outline), search = railItem('find', <SearchIcon />)
  const step = (by: number) => setZoom(Math.min(5, Math.max(0.25, (zoom === 'fit' ? 1 : zoom) + by)))
  const zooms: Item[] = [{ icon: minus, label: t('zoomOut'), action: () => step(-0.25) }, { icon: <PlusIcon />, label: t('zoomIn'), action: () => step(0.25) }]
  const choices: Item[] = [...props.extra ?? []]
  if (folded('rails')) choices.push(contents, search)
  choices.push(railItem('notes', <NoteIcon />))
  if (fixed) {
    if (folded('zoom')) choices.push(...zooms)
    choices.push({ icon: fit, label: t('fit'), selected: zoom === 'fit', action: () => setZoom(zoom === 'fit' ? 1 : 'fit') },
      { label: t('areaFull'), icon: <AreaIcon />, selected: region, action: props.area })
  }
  if (props.previous) choices.push({ label: t('previous'), icon: <SendBackIcon />, action: props.previous })
  if (fixed) choices.push({ label: t('rotate'), icon: rotate, action: props.rotate })
  const tool = (item: Item, key: string, pressed?: boolean) => <IconButton key={key} label={item.label} portal={portal} icon={item.icon}
    aria-pressed={pressed} onClick={item.action} />
  return <header ref={header} className={css.header} data-citer-reader-bar="" data-stage="" data-quiet={folded('status') ? '' : undefined}
    data-line-below={props.status && folded('wrap') ? '' : undefined} data-icons={folded('icons') ? '' : undefined} data-wrap={folded('rows') ? '' : undefined}>
    {props.leading}
    <span className={css.grow} />
    <div ref={middle} className={css.paper}>{props.modes}</div>
    {props.status && <div ref={line} className={css.runLine}>{props.status}</div>}
    <span className={css.grow} />
    <div ref={tools} className={css.tools}>
      {!folded('rails') && <>{tool(contents, 'outline', rail === 'outline')}{tool(search, 'find', rail === 'find')}</>}
      <form className={css.jump} onSubmit={props.jump}>
        <input ref={field} aria-label={fixed ? t('page') : t('line')} placeholder={String(props.page)} autoComplete="off" />
        <span>/ {props.total ?? '…'}</span>
      </form>
      {fixed && !folded('zoom') && zooms.map(item => tool(item, item.label))}
      <Actions portal={portal} label={t('more')} items={choices} />
    </div>
  </header>
}

interface SelectionProps extends Common {
  working: boolean; pending: boolean
  note: string; setNote(note: string): void; act(action: 'ask' | 'teach' | 'quote' | 'highlight'): void
  /** Offer 上黑板讲, which sends at once. */
  teach: boolean
  /** Collect the selection as a passage for 对照代码; absent when the source has no working folder. */
  code?: (() => void) | undefined
  /** The reader's Topic, the same as in the header: a draft goes there, and choosing here changes it there too. */
  topic: TopicLinkProps
}

export function SelectionActions({ portal, t, working, pending, act, note, setNote, teach, code, topic }: SelectionProps) {
  const [editing, setEditing] = useState(false)
  return <>
    <div className={css.selectionBar} data-citer-selection-actions="">
      <Actions portal={portal} target={topic.title} label={`${t('to')}: ${topic.title}`} items={[
        ...topic.choices.slice(0, 4).map(row => ({ label: row.title, icon: <ChatIcon />, selected: row.topicId === topic.topicId,
          action: () => topic.choose(row.topicId) })),
        { label: t('fresh'), icon: <PlusIcon />, selected: !topic.topicId, action: () => topic.choose('new') },
      ]} />
      <Button size="sm" variant="primary" disabled={working || pending} onClick={() => act('ask')}>{t('ask')}</Button>
      {teach && <Tooltip portal={portal} label={t('teachTip')} side="top"><Button size="sm" variant="outline" disabled={working || pending}
        onClick={() => act('teach')}>{t('teach')}</Button></Tooltip>}
      <div className={css.actions}>
        <Tooltip portal={portal} label={t('quote')} side="top"><Button size="sm" aria-label={t('quote')} disabled={working || pending}
          onClick={() => act('quote')}><QuoteIcon /><span>{t('quote')}</span></Button></Tooltip>
        <Tooltip portal={portal} label={t('highlight')} side="top"><Button size="sm" aria-label={t('highlight')} disabled={working}
          onClick={() => act('highlight')}><HighlightIcon /><span>{t('highlight')}</span></Button></Tooltip>
        <Tooltip portal={portal} label={t('addNote')} side="top"><Button size="sm" aria-label={t('note')} aria-expanded={editing}
          disabled={working} onClick={() => setEditing(!editing)}><NoteIcon /><span>{t('note')}</span></Button></Tooltip>
        {code && <Tooltip portal={portal} label={t('pickCode')} side="top"><Button size="sm" aria-label={t('pickCode')} disabled={working || pending}
          onClick={code}><CodeIcon /><span>{t('pickCode')}</span></Button></Tooltip>}
      </div>
    </div>
    {editing && <form className={css.note} onSubmit={e => { e.preventDefault(); if (note.trim()) act('highlight') }}>
      <input autoFocus className={css.field} aria-label={t('note')} placeholder={t('addNote')} value={note} onChange={e => setNote(e.target.value)} />
      <Button size="sm" type="submit" variant="outline" disabled={working || !note.trim()}>{t('saveNote')}</Button>
    </form>}
  </>
}

export function ReaderStatus({ t, error, retry, message, reason, children }: { t: ReaderT; error?: boolean; retry?: (() => void) | undefined;
  message?: string; reason?: string | undefined; children?: ReactNode }) {
  return <div className={css.status} role={error ? 'alert' : 'status'}>
    <div className={css.symbol}><BookIcon /></div>
    <strong>{error ? t('errorTitle') : message ?? t('opening')}</strong>
    {error && <p>{reason ?? t('failed')}</p>}
    {retry && <Button size="sm" variant="outline" onClick={retry}>{t('retry')}</Button>}
    {children}
  </div>
}
