/**
 * Starting 对照代码: which passages, which folder, what it costs and which model. Nothing is sent before 开始; the
 * estimate is asked only while the panel is open.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../../ui/buttons.tsx'
import type { ReaderT } from '../locale.ts'
import { FAILURES, fits, placePanel, ranges, type Estimate, type StartResult } from './bar.tsx'
import { tokenLine } from './words.ts'
import type { Row } from './layout.ts'
import css from './paper.module.css'

/** A passage picked in the reader, validated by the Host. */
export interface Picked { selectionId: string; label: string; page: number }
export interface CodeRequest { pages: [number, number]; selections?: string[]; folder?: string }
export interface Folders { root: string | null; folders: string[] }
type Choice = 'section' | 'pages' | 'picked'

export interface CodeStartProps {
  t: ReaderT
  id: string
  page: number
  pageCount: number
  rows: readonly Row[]
  folders: Folders
  picked: readonly Picked[]
  clearPicked(): void
  estimate(request: CodeRequest, signal: AbortSignal): Promise<Estimate>
  start(request: CodeRequest): Promise<StartResult>
  modelName(model: { provider: string; model: string }): string
  /** Where the panel opens: below this element's bottom right. */
  anchor(): Element | null
  /** The comparisons so far, each with its own 显示/隐藏 and 删除. */
  children?: ReactNode
}

export function CodeStart(props: CodeStartProps) {
  const { t, picked, folders } = props
  const [open, setOpen] = useState(false)
  const options = ranges(props.rows, props.page, props.pageCount)
  const [choice, setChoice] = useState<Choice>(picked.length ? 'picked' : 'section')
  const [from, setFrom] = useState(String(props.page))
  const [to, setTo] = useState(String(props.page))
  const [folder, setFolder] = useState('')
  const [estimate, setEstimate] = useState<Estimate | 'busy' | 'failed'>()
  const [problem, setProblem] = useState<StartResult>()
  const [starting, setStarting] = useState(false)
  const custom: [number, number] | undefined = Number.isInteger(+from) && Number.isInteger(+to) && +from >= 1 && +to >= +from && +to <= props.pageCount
    ? [+from, +to] : undefined
  const picks = picked.length ? picked : undefined
  const pickPages = picks ? [Math.min(...picks.map(pick => pick.page)), Math.max(...picks.map(pick => pick.page))] as [number, number] : undefined
  const selected: Choice = choice === 'picked' && !picks ? 'section' : choice === 'section' && !fits(options.section) ? 'pages' : choice
  const pages = selected === 'picked' ? pickPages! : selected === 'section' ? options.section! : custom ?? options.page
  const allowed = selected === 'picked' || (selected === 'pages' ? !!custom && fits(custom) : fits(pages))
  const request: CodeRequest = { pages, ...(selected === 'picked' && { selections: picks!.map(pick => pick.selectionId) }), ...(folder && { folder }) }
  const key = JSON.stringify(request)
  useEffect(() => {
    if (!open || !allowed) return
    const controller = new AbortController()
    setEstimate('busy')
    props.estimate(request, controller.signal).then(value => { if (!controller.signal.aborted) setEstimate(value) })
      .catch((_unavailable: unknown) => { if (!controller.signal.aborted) setEstimate('failed') })
    return () => controller.abort()
  }, [open, allowed, key])
  const model = estimate && typeof estimate === 'object' ? estimate.model : undefined
  const range = (value: [number, number]) => value[0] === value[1] ? t('pageOne', { n: value[0] }) : t('pageRange', { a: value[0], b: value[1] })
  return <div id={props.id} role="dialog" aria-label={t('codeTitle')} className={css.panel} popover="auto"
    onBeforeToggle={event => {
      if (event.newState !== 'open') return
      const rect = props.anchor()?.getBoundingClientRect()
      // Open from the left edge of the button towards the empty code column, never over the page.
      if (rect) placePanel(event.currentTarget.style, rect, 'left')
      if (picked.length) setChoice('picked')
      setFrom(String(props.page)); setTo(String(props.page))
    }} onToggle={event => { setOpen(event.newState === 'open'); if (event.newState !== 'open') setProblem(undefined) }}>
    <strong>{t('codeTitle')}</strong>
    {picks && <label className={css.choice}>
      <input type="radio" name={props.id} checked={selected === 'picked'} onChange={() => setChoice('picked')} />
      <span>{t('pickedCount', { n: picks.length })}<small>{picks.map(pick => pick.label).join(' · ')}</small></span>
    </label>}
    {options.section && <label className={css.choice} data-disabled={!fits(options.section)}>
      <input type="radio" name={props.id} checked={selected === 'section'} disabled={!fits(options.section)} onChange={() => setChoice('section')} />
      <span>{t('runSection')}<small>{options.title ? `${options.title} · ` : ''}{range(options.section)}</small></span>
    </label>}
    <label className={css.choice}>
      <input type="radio" name={props.id} checked={selected === 'pages'} onChange={() => setChoice('pages')} />
      <span>{t('runPages')}<span className={css.span} onClick={() => setChoice('pages')}>
        <input aria-label={t('fromPage')} inputMode="numeric" value={from} onChange={e => setFrom(e.target.value.trim())} />–
        <input aria-label={t('toPage')} inputMode="numeric" value={to} onChange={e => setTo(e.target.value.trim())} />
      </span></span>
    </label>
    {!allowed && <p className={css.hint}>{t('runLimit')}</p>}
    <label className={css.folder}>
      <span>{t('codeFolder')}</span>
      <select value={folder} onChange={e => setFolder(e.target.value)}>
        <option value="">{folders.root ?? t('workspace')}</option>
        {folders.folders.map(path => <option key={path} value={path}>{path}</option>)}
      </select>
    </label>
    <div className={css.facts} aria-live="polite">
      {!allowed ? null : estimate === 'busy' || estimate === undefined ? <p>{t('estimating')}</p> : estimate === 'failed' ? <p>{t('start_failed')}</p> : <>
        <p>{selected === 'picked' ? t('pickedCount', { n: picks!.length }) : range(pages)} · {tokenLine(t, estimate, 'code')}</p>
        <p>{model ? t('modelName', { name: props.modelName(model) }) : t('noModel')}</p>
      </>}
      <p>{t('codeReads')}</p>
    </div>
    {problem && problem !== 'started' && <p className={css.problem} role="alert">{t(FAILURES[problem])}</p>}
    <div className={css.panelActions}>
      {picks ? <Button size="sm" onClick={props.clearPicked}>{t('clearPicked')}</Button> : <span />}
      <Button size="sm" variant="primary" disabled={starting || !model || !allowed} onClick={() => {
        setStarting(true); setProblem(undefined)
        void props.start(request).catch((_failed: unknown) => 'failed' as const).then(result => {
          setStarting(false)
          if (result === 'started') { props.clearPicked(); document.getElementById(props.id)?.hidePopover() }
          else setProblem(result)
        })
      }}>{t('codeStart')}</Button>
    </div>
    {props.children}
  </div>
}
