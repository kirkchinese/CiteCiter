/**
 * Header controls of the paper view: 原文 | 重点, the run status and the 看重点 panel. Nothing runs until Start; the panel
 * asks for an estimate only while it is open.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../ui/buttons.tsx'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { defaultRange, sectionPages, rowAt, type Row } from './layout.ts'
import css from './paper.module.css'

export interface Estimate { tokens: number; pagesWithoutText: number; model?: { provider: string; model: string } | undefined }
export type StartResult = 'started' | 'no-text' | 'model-unavailable' | 'too-many' | 'failed'
type Choice = 'page' | 'section' | 'pages' | 'all'
/** Pages one run may read; the Host refuses more with `too-many`. */
export const RUN_PAGES = 40

export interface BarProps {
  t: ReaderT
  set: PaperSet | undefined
  /** A set exists but is hidden. */
  hiddenSet: PaperSet | undefined
  showing: boolean
  setShowing(value: boolean): void
  page: number
  pageCount: number
  rows: readonly Row[]
  estimate(pages: [number, number], signal: AbortSignal): Promise<Estimate>
  start(pages: [number, number]): Promise<StartResult>
  stop(topicId: string): void
  hide(topicId: string, hidden: boolean): void
  remove(topicId: string): Promise<void>
  /** Readable model name. */
  modelName(model: { provider: string; model: string }): string
}

export const FAILURES = { 'no-text': 'start_noText', 'model-unavailable': 'start_noModel', 'too-many': 'runLimit', failed: 'start_failed' } as const
export const fits = (pages: [number, number] | undefined) => !!pages && pages[1] - pages[0] < RUN_PAGES
/** An estimate shows two significant digits; more would claim a precision it does not have. */
export function roundTokens(n: number): number {
  if (n < 100) return n
  const step = 10 ** (Math.floor(Math.log10(n)) - 1)
  return Math.round(n / step) * step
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

export function PaperBar(props: BarProps) {
  const { t, set, hiddenSet, showing, setShowing } = props
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<Choice>('section')
  const [estimate, setEstimate] = useState<Estimate | 'busy' | 'failed'>()
  const [problem, setProblem] = useState<StartResult>()
  const [confirm, setConfirm] = useState(false)
  const [starting, setStarting] = useState(false)
  const options = ranges(props.rows, props.page, props.pageCount)
  const [from, setFrom] = useState(String(props.page))
  const [to, setTo] = useState(String(Math.min(props.pageCount, props.page + 4)))
  const custom: [number, number] | undefined = Number.isInteger(+from) && Number.isInteger(+to) && +from >= 1 && +to >= +from && +to <= props.pageCount
    ? [+from, +to] : undefined
  const choices: Record<Choice, [number, number] | undefined> = { page: options.page, section: options.section, pages: custom, all: options.all }
  const picked = choice === 'section' && !fits(options.section) ? 'page' : choice
  const pages = choices[picked] ?? options.page
  const allowed = fits(choices[picked])
  useEffect(() => {
    if (!open || !allowed) return
    const controller = new AbortController()
    setEstimate('busy')
    props.estimate(pages, controller.signal).then(value => { if (!controller.signal.aborted) setEstimate(value) })
      .catch((_unavailable: unknown) => { if (!controller.signal.aborted) setEstimate('failed') })
    return () => controller.abort()
  }, [open, pages[0], pages[1], allowed])
  const writing = set?.state === 'writing'
  const total = set ? set.pages[1] - set.pages[0] + 1 : 0
  const done = set?.done.length ?? 0
  const range = (value: [number, number]) => value[0] === value[1] ? t('pageOne', { n: value[0] }) : t('pageRange', { a: value[0], b: value[1] })
  const model = estimate && typeof estimate === 'object' ? estimate.model : undefined
  async function go() {
    setStarting(true); setProblem(undefined)
    const result = await props.start(pages).catch((_failed: unknown) => 'failed' as const)
    setStarting(false)
    if (result === 'started') { panel.current?.hidePopover(); setShowing(true) }
    else setProblem(result)
  }
  const shown = set ?? hiddenSet
  return <div className={css.bar} data-citer-paper-bar="">
    {shown && <div className={css.segment} role="group">
      <button type="button" aria-pressed={!showing || !set} onClick={() => { if (set) setShowing(false); }}>{t('paperOriginal')}</button>
      <button type="button" aria-pressed={showing && !!set} onClick={() => { if (!set && hiddenSet) props.hide(hiddenSet.topicId, false); setShowing(true) }}>{t('paperMarks')}</button>
    </div>}
    {writing ? <>
      <span className={css.status} role="status">{t('running', { done, total })}</span>
      <progress className={css.progress} max={total} value={done} aria-hidden="true" />
      <Button size="sm" variant="outline" onClick={() => props.stop(set.topicId)}>{t('stop')}</Button>
    </> : <>
      {set && set.state !== 'ready' && <span className={css.status} role="status">{t(set.state === 'stopped' ? 'stopped' : 'runFailed', { done, total })}</span>}
      {set?.state === 'ready' && !set.notes.length && <span className={css.status} role="status">{t('noMarks')}</span>}
      <Button ref={trigger} size="sm" popoverTarget={id} aria-haspopup="dialog" aria-expanded={open}>{t('paperRun')}</Button>
    </>}
    <div ref={panel} id={id} role="dialog" aria-label={t('runTitle')} className={css.panel} popover="auto"
      onBeforeToggle={event => {
        if (event.newState !== 'open' || !trigger.current) return
        setFrom(String(props.page)); setTo(String(Math.min(props.pageCount, props.page + 4)))
        const rect = trigger.current.getBoundingClientRect(), style = event.currentTarget.style
        style.right = `${Math.max(8, window.innerWidth - rect.right)}px`; style.top = `${rect.bottom + 6}px`
      }} onToggle={event => { setOpen(event.newState === 'open'); if (event.newState !== 'open') { setConfirm(false); setProblem(undefined) } }}>
      <strong>{t('runTitle')}</strong>
      {(['page', 'section', 'pages', 'all'] as const).map(key => {
        if (key === 'section' && !options.section) return null
        if (key === 'all' && !fits(options.all)) return null
        const label = t(key === 'page' ? 'runPage' : key === 'section' ? 'runSection' : key === 'pages' ? 'runPages' : 'runAll')
        return <label key={key} className={css.choice} data-disabled={key === 'section' && !fits(options.section)}>
          <input type="radio" name={id} checked={picked === key} disabled={key === 'section' && !fits(options.section)} onChange={() => setChoice(key)} />
          <span>{label}
            {key === 'pages' ? <span className={css.span} onClick={() => setChoice('pages')}>
              <input aria-label={t('fromPage')} inputMode="numeric" value={from} onChange={e => setFrom(e.target.value.trim())} />–
              <input aria-label={t('toPage')} inputMode="numeric" value={to} onChange={e => setTo(e.target.value.trim())} />
            </span> : <small>{key === 'section' && options.title ? `${options.title} · ` : ''}{range(choices[key]!)}</small>}
          </span>
        </label>
      })}
      {(!fits(options.all) || !allowed) && <p className={css.hint}>{t('runLimit')}</p>}
      <div className={css.facts} aria-live="polite">
        {estimate === 'busy' || estimate === undefined ? <p>{t('estimating')}</p> : estimate === 'failed' ? <p>{t('start_failed')}</p> : <>
          <p>{range(pages)} · {t('tokens', { n: roundTokens(estimate.tokens).toLocaleString() })}</p>
          {estimate.pagesWithoutText > 0 && <p>{estimate.pagesWithoutText === 1 ? t('noTextPage') : t('noTextPages', { n: estimate.pagesWithoutText })}</p>}
          <p>{model ? t('modelName', { name: props.modelName(model) }) : t('noModel')}</p>
        </>}
      </div>
      {problem && problem !== 'started' && <p className={css.problem} role="alert">{t(FAILURES[problem])}</p>}
      {confirm && shown ? <>
        <p className={css.problem}>{t('deleteConfirm')}</p>
        <div className={css.panelActions}>
          <span />
          <Button size="sm" onClick={() => setConfirm(false)}>{t('cancel')}</Button>
          <Button size="sm" variant="danger" onClick={() => { void props.remove(shown.topicId).finally(() => panel.current?.hidePopover()) }}>{t('remove')}</Button>
        </div>
      </> : <div className={css.panelActions}>
        {shown ? <span>
          <Button size="sm" onClick={() => { props.hide(shown.topicId, !!set); panel.current?.hidePopover() }}>{t(set ? 'hideSet' : 'showSet')}</Button>
          <Button size="sm" onClick={() => setConfirm(true)}>{t('deleteSet')}</Button>
        </span> : <span />}
        <Button size="sm" variant="primary" disabled={starting || !model || writing || !allowed} onClick={() => void go()}>{t('start')}</Button>
      </div>}
    </div>
  </div>
}
