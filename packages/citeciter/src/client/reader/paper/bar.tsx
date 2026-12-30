/**
 * Header controls of the paper view: 原文 | 重点, the run status and the 看重点 panel. Nothing runs until Start; the panel
 * asks which model would read only while it is open. Once a set has marks the big 看重点 button leaves the header and the page
 * opens the same panel from ⋯ as 再标一段, so the button cannot crowd out the reading tools.
 */
import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { Button, IconButton } from '../../ui/buttons.tsx'
import { Glyph } from '../../ui/icons.tsx'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { defaultRange, sectionPages, rowAt, type Row } from './layout.ts'
import { Groups } from './groups.tsx'
import type { Choice as Shown, Visible } from './visible.ts'
import { planLine, tokenCount } from './words.ts'
import css from './paper.module.css'

/** What a start would do: the model that reads, and chosen pages without text (among the first 40). */
export interface Plan { pagesWithoutText: number; model?: { provider: string; model: string } | undefined }
export type StartResult = 'started' | 'no-text' | 'model-unavailable' | 'failed' | 'workspace-unavailable' | 'running' | 'archived' | 'gone'
/** The Topic a start writes into, as both panels name it. */
export interface RunWhere {
  /** Its title; `undefined` for a new Topic named after the document. */
  title: string | undefined
  /** It is answering right now, so a start would be refused. */
  busy: boolean
  /** Start in a new Topic instead; absent when it already is one. */
  useNew: (() => void) | undefined
}
type Choice = 'page' | 'section' | 'pages' | 'all'

export interface BarProps {
  t: ReaderT
  /** What the pages show now; its count is the counter of the bar. */
  view: Visible
  choice: Shown
  /** 原文 with `true`, 重点 with `false`. */
  original(off: boolean): void
  page: number
  pageCount: number
  rows: readonly Row[]
  plan(pages: [number, number], signal: AbortSignal): Promise<Plan>
  start(pages: [number, number]): Promise<StartResult>
  stop(id: string): void
  /** Opens the run's Topic in its own conversation. */
  open(set: PaperSet): void
  remove(id: string): Promise<void>
  /** Readable model name. */
  modelName(model: { provider: string; model: string }): string
  /** The run panel, so ⋯ can open it once the header no longer shows 看重点. */
  panelRef?: RefObject<HTMLDivElement | null>
  /** Every notes set, newest first, listed in the panel with its own 显示/隐藏 and 删除. */
  groups: readonly PaperSet[]
  toggle(id: string, show: boolean): void
  solo(id: string | undefined): void
  where: RunWhere
}

export const FAILURES = { 'no-text': 'start_noText', 'model-unavailable': 'start_noModel', failed: 'start_failed',
  'workspace-unavailable': 'start_noWorkspace', running: 'start_running', archived: 'start_archived', gone: 'start_gone' } as const
/** None of the chosen pages has text, so the Host would refuse the start with `no-text`. */
export const textless = (plan: Plan | 'busy' | 'failed' | undefined, pages: [number, number]) =>
  typeof plan === 'object' && plan.pagesWithoutText > pages[1] - pages[0]

/** One line naming the conversation a start writes into, with the way to a new one, and why it cannot start now. */
export function Where({ t, where }: { t: ReaderT; where: RunWhere }) {
  return <>
    <p className={css.where} data-citer-where="">
      <span>{where.title === undefined ? t('runWhereNew') : t('runWhere', { title: where.title })}</span>
      {where.useNew && <button type="button" className={css.linkButton} onClick={where.useNew}>{t('runUseNew')}</button>}
    </p>
    {where.busy && where.title !== undefined && <p className={css.hint} role="status">{t('runTopicBusy', { title: where.title })}</p>}
  </>
}

export function ranges(rows: readonly Row[], page: number, pageCount: number) {
  const section = defaultRange(rows, page, pageCount)
  const index = rowAt(rows, page, 1)
  return {
    page: [page, page] as [number, number],
    section: section.kind === 'section' ? sectionPages(rows, index, pageCount) : undefined,
    all: [1, pageCount] as [number, number],
    title: section.row?.title,
  }
}

/** Whether the header keeps 看重点 visible; once any run has marks it moves into ⋯ as 再标一段. */
export const runInHeader = (sets: readonly PaperSet[]) => !sets.some(set => set.kind === 'notes' && set.notes.length)

/** A writing run: which pages, how far, what it found and spent, and the way to stop it or follow it in its Topic. */
export function RunStatus({ t, set, stop, open }: { t: ReaderT; set: PaperSet; stop(id: string): void; open: ((set: PaperSet) => void) | undefined }) {
  const total = set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1
  const done = set.done.length, reading = set.reading ?? []
  // Every pair counts while running, "not found" ones too; 处对应 would contradict the summary shown afterwards.
  const found = set.kind === 'code' ? t('runResults', { n: set.pairs.length }) : t('groupNotes', { n: set.notes.length })
  const where = reading.length === 1 ? t('pageOne', { n: reading[0]! })
    : t('pageList', { list: reading.join(t('language') === 'en' ? ', ' : '、') })
  const starting = !reading.length && !done && !set.tokens
  const now = starting ? t('runStarting') : reading.length ? t('runReading', { pages: where }) : t('running', { done, total })
  const facts = starting ? [now]
    : [...reading.length ? [now] : [], t('running', { done, total }), found,
      ...set.tokens ? [t('runTokens', { n: tokenCount(t, set.tokens) })] : []]
  return <>
    <span className={css.status} role="status" data-citer-status="">{facts.join(' · ')}</span>
    {/* A narrow header folds the full line away; a run must still say what it is doing. */}
    <span className={css.status} data-citer-short="" aria-hidden="true">{now}{set.tokens ? ` · ${t('runTokens', { n: tokenCount(t, set.tokens) })}` : ''}</span>
    <progress className={css.progress} max={total} value={done} aria-hidden="true" data-citer-status="" />
    <Button size="sm" variant="outline" onClick={() => stop(set.id)}>{t('stop')}</Button>
    {open && <Button size="sm" variant="ghost" onClick={() => open(set)}>{t('openTopic')}</Button>}
  </>
}

/**
 * Places a 300 px popover panel next to the control that opened it, inside the viewport: below when there is room,
 * otherwise on the roomier side, scrolling within the space it gets. `align` is the edge shared with the control.
 */
export function placePanel(style: CSSStyleDeclaration, rect: DOMRect, align: 'left' | 'right') {
  const width = Math.min(300, window.innerWidth - 16)
  const left = align === 'left' ? rect.left : rect.right - width
  style.right = 'auto'; style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`
  const below = window.innerHeight - rect.bottom - 14, above = rect.top - 14
  if (below >= 320 || below >= above) { style.bottom = 'auto'; style.top = `${rect.bottom + 6}px`; style.maxHeight = `${below}px` }
  else { style.top = 'auto'; style.bottom = `${window.innerHeight - rect.top + 6}px`; style.maxHeight = `${above}px` }
}

/** The run panel: a popover under 看重点 or ⋯ in the side tab, a column beside the page on the page's stage. */
export type RunPanelProps = Omit<BarProps, 'original' | 'panelRef' | 'stop'> & {
  /** Beside the page: always open; `side` puts it away. Without it the panel is a popover. */
  side?: (() => void) | undefined
  id?: string | undefined
  panelRef?: RefObject<HTMLDivElement | null> | undefined
  /** The header button that opens the popover; without one it hangs under ⋯. */
  trigger?: RefObject<HTMLButtonElement | null> | undefined
  onOpen?: ((open: boolean) => void) | undefined
}

export function RunPanel(props: RunPanelProps) {
  const { t, view, side } = props
  const own = useRef<HTMLDivElement>(null)
  const panel = props.panelRef ?? own
  const [shown, setShown] = useState(false)
  const open = side !== undefined || shown
  const [choice, setChoice] = useState<Choice>('section')
  const [plan, setPlan] = useState<Plan | 'busy' | 'failed'>()
  const [problem, setProblem] = useState<StartResult>()
  const [starting, setStarting] = useState(false)
  const options = ranges(props.rows, props.page, props.pageCount)
  const [from, setFrom] = useState(String(props.page))
  const [to, setTo] = useState(String(Math.min(props.pageCount, props.page + 4)))
  const custom: [number, number] | undefined = Number.isInteger(+from) && Number.isInteger(+to) && +from >= 1 && +to >= +from && +to <= props.pageCount
    ? [+from, +to] : undefined
  const choices: Record<Choice, [number, number] | undefined> = { page: options.page, section: options.section, pages: custom, all: options.all }
  const picked = choice === 'section' && !options.section ? 'page' : choice
  const pages = choices[picked] ?? options.page
  const allowed = !!choices[picked]
  useEffect(() => {
    if (!open || !allowed) return
    const controller = new AbortController()
    setPlan('busy')
    props.plan(pages, controller.signal).then(value => { if (!controller.signal.aborted) setPlan(value) })
      .catch((_unavailable: unknown) => { if (!controller.signal.aborted) setPlan('failed') })
    return () => controller.abort()
  }, [open, pages[0], pages[1], allowed])
  const writing = props.groups.some(item => item.state === 'writing')
  const range = (value: [number, number]) => value[0] === value[1] ? t('pageOne', { n: value[0] }) : t('pageRange', { a: value[0], b: value[1] })
  const model = plan && typeof plan === 'object' ? plan.model : undefined
  async function go() {
    setStarting(true); setProblem(undefined)
    const result = await props.start(pages).catch((_failed: unknown) => 'failed' as const)
    setStarting(false)
    if (result !== 'started') setProblem(result)
    else if (side) side()
    else panel.current?.hidePopover()
  }
  const body = <>
    {(['page', 'section', 'pages', 'all'] as const).map(key => {
      if (key === 'section' && !options.section) return null
      const label = t(key === 'page' ? 'runPage' : key === 'section' ? 'runSection' : key === 'pages' ? 'runPages' : 'runAll')
      return <label key={key} className={css.choice}>
        <input type="radio" name={props.id ?? 'run'} checked={picked === key} onChange={() => setChoice(key)} />
        <span>{label}
          {key === 'pages' ? <span className={css.span} onClick={() => setChoice('pages')}>
            <input aria-label={t('fromPage')} inputMode="numeric" value={from} onChange={e => setFrom(e.target.value.trim())} />–
            <input aria-label={t('toPage')} inputMode="numeric" value={to} onChange={e => setTo(e.target.value.trim())} />
          </span> : <small>{key === 'section' && options.title ? `${options.title} · ` : ''}{range(choices[key]!)}</small>}
        </span>
      </label>
    })}
    <Where t={t} where={props.where} />
    <div className={css.facts} aria-live="polite">
      {plan === 'busy' || plan === undefined ? <p>{t('estimating')}</p> : plan === 'failed' ? <p>{t('start_failed')}</p> : <>
        <p>{model ? planLine(t, props.modelName(model), range(pages)) : t('noModel')}</p>
        {textless(plan, pages) ? <p className={css.hint}>{t('start_noText')}</p> : plan.pagesWithoutText > 0 && <p>{plan.pagesWithoutText === 1 ? t('noTextPage') : t('noTextPages', { n: plan.pagesWithoutText })}</p>}
      </>}
    </div>
    {problem && problem !== 'started' && <p className={css.problem} role="alert">{t(FAILURES[problem])}</p>}
    <div className={css.panelActions}>
      <span />
      <Button size="sm" variant="primary" disabled={starting || !model || writing || !allowed || props.where.busy || textless(plan, pages)} onClick={() => void go()}>{t(starting ? 'runStarting' : 'start')}</Button>
    </div>
    <Groups t={t} sets={props.groups} choice={props.choice} view={view} toggle={props.toggle} solo={props.solo} remove={props.remove} open={props.open} />
  </>
  if (side) return <section className={css.side} aria-label={t('runTitle')} data-citer-start="notes">
    <div className={css.sideHead}><strong>{t('runTitle')}</strong><IconButton label={t('close')} icon={<CloseGlyph />} onClick={side} /></div>
    <p className={css.about}>{t('runAbout')}</p>
    {body}
  </section>
  return <div ref={panel} id={props.id} role="dialog" aria-label={t('runTitle')} className={css.panel} popover="auto"
    onBeforeToggle={event => {
      // Without 看重点 in the header the panel hangs under ⋯, which ReaderHeader marks.
      const anchor = props.trigger?.current ?? event.currentTarget.closest('[data-citer-reader-bar]')?.querySelector('[data-citer-more]')
      if (event.newState !== 'open' || !anchor) return
      setFrom(String(props.page)); setTo(String(Math.min(props.pageCount, props.page + 4)))
      placePanel(event.currentTarget.style, anchor.getBoundingClientRect(), 'right')
    }} onToggle={event => {
      const opened = event.newState === 'open', element = event.currentTarget
      setShown(opened); props.onOpen?.(opened)
      if (!opened) setProblem(undefined)
      // Opened from ⋯ there is no invoker to return focus to, so the panel takes it and hands it back to ⋯.
      if (props.trigger?.current) return
      if (opened) element.querySelector<HTMLElement>('input:checked, input, button')?.focus()
      else if (!document.activeElement || document.activeElement === document.body)
        element.closest('[data-citer-reader-bar]')?.querySelector<HTMLElement>('[data-citer-more]')?.focus()
    }}>
    <strong>{t('runTitle')}</strong>
    {body}
  </div>
}

function CloseGlyph() { return <Glyph><path d="M4 4l8 8m0-8-8 8" /></Glyph> }

export function PaperBar(props: BarProps) {
  const { t, view } = props
  // The bar speaks for the newest run on screen; a writing run is followed even while put away, so it can be stopped.
  const set = view.newest
  const live = props.groups.find(item => item.state === 'writing')
  const showing = view.sets.length > 0
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const total = set ? set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1 : 0
  const done = set?.done.length ?? 0
  return <div className={css.bar} data-citer-paper-bar="">
    {props.groups.length > 0 && <div className={css.segment} role="group">
      <button type="button" aria-pressed={!showing} onClick={() => props.original(true)}>{t('paperOriginal')}</button>
      <button type="button" aria-pressed={showing} onClick={() => props.original(false)}>{t('paperMarks')}</button>
    </div>}
    {live ? <>
      <RunStatus t={t} set={live} stop={props.stop} open={props.open} />
    </> : <>
      {set && set.state !== 'ready' && <span className={css.status} role="status" data-citer-status="">{t(set.state === 'stopped' ? 'stopped' : 'runFailed', { done, total })}</span>}
      {set?.state === 'ready' && !view.notes.length && <span className={css.status} role="status" data-citer-status="">{t('noMarks')}</span>}
      {set?.state === 'ready' && view.notes.length > 0 && <span className={css.status} role="status" data-citer-status="">{t('groupNotes', { n: view.notes.length })}</span>}
      {runInHeader(props.groups) && <Button ref={trigger} size="sm" popoverTarget={id} aria-haspopup="dialog" aria-expanded={open}>{t('paperRun')}</Button>}
    </>}
    <RunPanel {...props} id={id} panelRef={props.panelRef} trigger={trigger} onOpen={setOpen} />
  </div>
}
